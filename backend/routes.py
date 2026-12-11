"""
WaveXtract — FastAPI API Routes
All REST endpoints for the frontend to consume.
"""

import asyncio
import json
import queue
import logging
import os
import subprocess
import sys
import threading
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from backend import downloader, settings
from backend.queue_manager import queue_manager

logger = logging.getLogger("wavextract.routes")
router = APIRouter(prefix="/api")

# ---------------------------------------------------------------------------
# SSE Progress streaming
# ---------------------------------------------------------------------------

# Thread-safe queue list for SSE events
_sse_queues: list[queue.Queue] = []
_sse_lock = threading.Lock()


def _broadcast_progress(task_dict: dict):
    """Called by the queue manager on every progress update (from worker thread)."""
    event_data = json.dumps(task_dict, ensure_ascii=False)
    dead_queues = []
    with _sse_lock:
        queues_snapshot = list(_sse_queues)
    for q in queues_snapshot:
        try:
            q.put_nowait(event_data)
        except queue.Full:
            dead_queues.append(q)
    if dead_queues:
        with _sse_lock:
            for q in dead_queues:
                try:
                    _sse_queues.remove(q)
                except ValueError:
                    pass


# Register the broadcast callback
queue_manager.set_progress_callback(_broadcast_progress)


@router.get("/progress")
async def sse_progress(request: Request):
    """Server-Sent Events endpoint for real-time download progress."""
    q: queue.Queue = queue.Queue(maxsize=200)
    with _sse_lock:
        _sse_queues.append(q)

    async def event_generator():
        try:
            while True:
                if await request.is_disconnected():
                    break
                try:
                    data = q.get_nowait()
                    yield f"data: {data}\n\n"
                except queue.Empty:
                    await asyncio.sleep(0.3)
                    yield ": keepalive\n\n"
        finally:
            with _sse_lock:
                try:
                    _sse_queues.remove(q)
                except ValueError:
                    pass

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class InfoRequest(BaseModel):
    url: str


class DownloadRequest(BaseModel):
    url: str
    title: str = ""
    thumbnail: str = ""
    mode: str = "video"  # "video" or "audio"
    video_format: str = "mp4"
    audio_format: str = "mp3"
    quality: str = "1080"
    fps: Optional[int] = None
    audio_quality: str = "128"
    embed_subs: bool = False
    sub_lang: str = "en"
    auto_subs: bool = True


class SettingsUpdate(BaseModel):
    download_dir: Optional[str] = None
    theme_palette: Optional[str] = None
    default_mode: Optional[str] = None
    default_video_format: Optional[str] = None
    default_audio_format: Optional[str] = None
    default_video_quality: Optional[str] = None
    default_audio_quality: Optional[str] = None
    embed_subtitles: Optional[bool] = None
    subtitle_lang: Optional[str] = None
    auto_subtitles: Optional[bool] = None


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("/check")
async def health_check():
    """Check if dependencies (yt-dlp, FFmpeg) are available."""
    deps = downloader.check_dependencies()
    return {
        "status": "ok",
        "dependencies": deps,
        "download_dir": settings.ensure_download_dir(),
    }


@router.post("/info")
async def fetch_info(req: InfoRequest):
    """Fetch video/playlist metadata without downloading."""
    if not req.url or not req.url.strip():
        raise HTTPException(status_code=400, detail="URL is required.")

    url = req.url.strip()

    # Basic URL validation
    if not ("youtube.com" in url or "youtu.be" in url):
        raise HTTPException(
            status_code=400,
            detail="Please provide a valid YouTube URL.",
        )

    try:
        # Run in thread to avoid blocking the event loop
        loop = asyncio.get_running_loop()
        info = await loop.run_in_executor(None, downloader.fetch_info, url)
        return info
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Info extraction failed: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch video info: {str(e)[:200]}",
        )


@router.post("/download")
async def start_download(req: DownloadRequest):
    """Add a download to the queue."""
    if not req.url or not req.url.strip():
        raise HTTPException(status_code=400, detail="URL is required.")

    # Validate formats
    if req.mode == "video" and req.video_format not in downloader.VIDEO_FORMATS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported video format: {req.video_format}",
        )
    if req.mode == "audio" and req.audio_format not in downloader.AUDIO_FORMATS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format: {req.audio_format}",
        )

    task = queue_manager.add_task(
        url=req.url.strip(),
        title=req.title,
        thumbnail=req.thumbnail,
        mode=req.mode,
        video_format=req.video_format,
        audio_format=req.audio_format,
        quality=req.quality,
        fps=req.fps,
        audio_quality=req.audio_quality,
        embed_subs=req.embed_subs,
        sub_lang=req.sub_lang,
        auto_subs=req.auto_subs,
    )

    return {"success": True, "task": task.to_dict()}


@router.get("/queue")
async def get_queue():
    """Get the current download queue state."""
    tasks = queue_manager.get_all_tasks()
    return {"tasks": tasks, "count": len(tasks)}


@router.delete("/queue/{task_id}")
async def cancel_task(task_id: str):
    """Cancel or remove a task."""
    # Try to cancel first (if queued/downloading)
    cancelled = queue_manager.cancel_task(task_id)
    if cancelled:
        return {"success": True, "action": "cancelled"}

    # Try to remove (if completed/failed/cancelled)
    removed = queue_manager.remove_task(task_id)
    if removed:
        return {"success": True, "action": "removed"}

    raise HTTPException(status_code=404, detail="Task not found.")


@router.delete("/queue")
async def clear_completed():
    """Clear all completed/failed tasks from the queue."""
    count = queue_manager.clear_completed()
    return {"success": True, "cleared": count}


@router.get("/formats")
async def get_formats():
    """Get all supported formats and quality options."""
    return downloader.get_supported_formats()


@router.get("/settings")
async def get_settings():
    """Get current application settings."""
    return settings.get_all()


@router.post("/settings")
async def update_settings(req: SettingsUpdate):
    """Update application settings."""
    updates = {k: v for k, v in req.model_dump().items() if v is not None}
    if not updates:
        raise HTTPException(status_code=400, detail="No settings to update.")

    # Validate download directory
    if "download_dir" in updates:
        dir_path = updates["download_dir"]
        try:
            os.makedirs(dir_path, exist_ok=True)
        except OSError as e:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid download directory: {str(e)}",
            )

    updated = settings.update(updates)
    return updated


@router.post("/open-folder")
async def open_download_folder():
    """Open the downloads folder in Windows Explorer."""
    download_dir = settings.ensure_download_dir()
    try:
        loop = asyncio.get_running_loop()
        if sys.platform == "win32":
            # Ensure the directory exists first
            os.makedirs(download_dir, exist_ok=True)
            # explorer.exe explicitly opens system virtual folders like Downloads correctly
            await loop.run_in_executor(None, lambda: subprocess.Popen(["explorer", os.path.normpath(download_dir)]))
        elif sys.platform == "darwin":
            await loop.run_in_executor(None, lambda: subprocess.Popen(["open", download_dir]))
        else:
            await loop.run_in_executor(None, lambda: subprocess.Popen(["xdg-open", download_dir]))
        return {"success": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/browse-folder")
async def browse_folder():
    """Open a native folder picker dialog and return the selected path."""
    loop = asyncio.get_running_loop()

    def _pick_folder():
        current_dir = settings.get("download_dir", "")
        # Normalize path for Windows PowerShell
        initial_dir = os.path.normpath(current_dir) if current_dir else ""
        
        if sys.platform == "win32":
            # Use PowerShell to show the native Windows Forms folder browser dialog (100% reliable)
            ps_code = (
                '[System.Reflection.Assembly]::LoadWithPartialName("System.Windows.Forms") | Out-Null; '
                '$f = New-Object System.Windows.Forms.FolderBrowserDialog; '
                f'$f.SelectedPath = "{initial_dir.replace(chr(92), chr(92)*2)}"; '
                '$f.Description = "Select WaveXtract Download Folder"; '
                '$f.ShowNewFolderButton = $true; '
                'if($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){$f.SelectedPath}'
            )
            try:
                proc = subprocess.run(
                    ["powershell", "-NoProfile", "-Command", ps_code],
                    capture_output=True,
                    text=True,
                    creationflags=subprocess.CREATE_NO_WINDOW
                )
                return proc.stdout.strip()
            except Exception as e:
                logger.error(f"PowerShell folder picker error: {e}")
                # Fallback to tkinter if powershell fails
                pass
                
        # Fallback for non-Windows or if PowerShell fails
        try:
            import tkinter as tk
            from tkinter import filedialog
            root = tk.Tk()
            root.withdraw()
            root.attributes("-topmost", True)
            folder = filedialog.askdirectory(
                title="Select Download Folder",
                initialdir=initial_dir if os.path.isdir(initial_dir) else None,
            )
            root.destroy()
            return folder
        except Exception as e:
            logger.error(f"Tkinter fallback folder picker error: {e}")
            return ""

    try:
        folder = await loop.run_in_executor(None, _pick_folder)
        if folder:
            folder = os.path.normpath(folder)
            return {"success": True, "path": folder}
        else:
            return {"success": False, "path": "", "message": "No folder selected"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Folder picker failed: {str(e)}")


