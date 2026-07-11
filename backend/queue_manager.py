"""
WaveXtract — Download Queue Manager
Thread-safe sequential download queue that processes one item at a time.
"""

import uuid
import time
import logging
import threading
from typing import Optional, Callable
from dataclasses import dataclass, field, asdict
from enum import Enum
from collections import OrderedDict

from backend import downloader

logger = logging.getLogger("wavextract.queue")


class TaskStatus(str, Enum):
    QUEUED = "queued"
    FETCHING = "fetching"
    DOWNLOADING = "downloading"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


@dataclass
class DownloadTask:
    id: str
    url: str
    title: str = ""
    thumbnail: str = ""
    mode: str = "video"           # "video" or "audio"
    video_format: str = "mp4"
    audio_format: str = "mp3"
    quality: str = "1080"
    fps: Optional[int] = None
    audio_quality: str = "128"
    embed_subs: bool = False
    sub_lang: str = "en"
    auto_subs: bool = True
    # State
    status: TaskStatus = TaskStatus.QUEUED
    progress: float = 0.0
    progress_text: str = ""
    speed: str = ""
    eta: str = ""
    file_path: str = ""
    error: str = ""
    created_at: float = field(default_factory=time.time)
    completed_at: Optional[float] = None

    def to_dict(self) -> dict:
        d = asdict(self)
        d["status"] = self.status.value
        return d


class QueueManager:
    """
    Manages a sequential download queue.
    Downloads are processed one at a time in FIFO order.
    """

    def __init__(self):
        self._tasks: OrderedDict[str, DownloadTask] = OrderedDict()
        self._lock = threading.Lock()
        self._worker_thread: Optional[threading.Thread] = None
        self._running = False
        self._current_task_id: Optional[str] = None
        self._progress_callback: Optional[Callable] = None
        self._stop_event = threading.Event()

    def set_progress_callback(self, callback: Callable) -> None:
        """Set a callback that fires on every progress update. callback(task_dict)."""
        self._progress_callback = callback

    def add_task(
        self,
        url: str,
        title: str = "",
        thumbnail: str = "",
        mode: str = "video",
        video_format: str = "mp4",
        audio_format: str = "mp3",
        quality: str = "1080",
        fps: Optional[int] = None,
        audio_quality: str = "128",
        embed_subs: bool = False,
        sub_lang: str = "en",
        auto_subs: bool = True,
    ) -> DownloadTask:
        """Add a new download task to the queue."""
        task = DownloadTask(
            id=str(uuid.uuid4())[:8],
            url=url,
            title=title or url,
            thumbnail=thumbnail,
            mode=mode,
            video_format=video_format,
            audio_format=audio_format,
            quality=quality,
            fps=fps,
            audio_quality=audio_quality,
            embed_subs=embed_subs,
            sub_lang=sub_lang,
            auto_subs=auto_subs,
        )

        with self._lock:
            self._tasks[task.id] = task
            logger.info(f"Task added: {task.id} — {task.title}")

        # Auto-start the worker if not running
        self._ensure_worker_running()
        self._notify_progress(task)

        return task

    def cancel_task(self, task_id: str) -> bool:
        """Cancel a queued task. Cannot cancel a task that's currently downloading."""
        with self._lock:
            task = self._tasks.get(task_id)
            if not task:
                return False
            if task.status == TaskStatus.QUEUED:
                task.status = TaskStatus.CANCELLED
                self._notify_progress(task)
                return True
            # If it's currently downloading, we can't easily cancel yt-dlp mid-stream
            # but we can mark it for cancellation
            if task.status in (TaskStatus.DOWNLOADING, TaskStatus.FETCHING):
                task.status = TaskStatus.CANCELLED
                self._notify_progress(task)
                return True
        return False

    def remove_task(self, task_id: str) -> bool:
        """Remove a completed/failed/cancelled task from the queue."""
        with self._lock:
            task = self._tasks.get(task_id)
            if task and task.status in (
                TaskStatus.COMPLETED,
                TaskStatus.FAILED,
                TaskStatus.CANCELLED,
            ):
                del self._tasks[task_id]
                return True
        return False

    def clear_completed(self) -> int:
        """Remove all completed, failed, and cancelled tasks. Returns count removed."""
        with self._lock:
            to_remove = [
                tid
                for tid, t in self._tasks.items()
                if t.status
                in (TaskStatus.COMPLETED, TaskStatus.FAILED, TaskStatus.CANCELLED)
            ]
            for tid in to_remove:
                del self._tasks[tid]
            return len(to_remove)

    def get_all_tasks(self) -> list[dict]:
        """Get all tasks as a list of dicts."""
        with self._lock:
            return [t.to_dict() for t in self._tasks.values()]

    def get_task(self, task_id: str) -> Optional[dict]:
        """Get a single task by ID."""
        with self._lock:
            task = self._tasks.get(task_id)
            return task.to_dict() if task else None

    # ------------------------------------------------------------------
    # Worker
    # ------------------------------------------------------------------

    def _ensure_worker_running(self):
        """Start the background worker thread if it's not already running."""
        if self._worker_thread is None or not self._worker_thread.is_alive():
            self._stop_event.clear()
            self._worker_thread = threading.Thread(
                target=self._worker_loop, daemon=True, name="download-worker"
            )
            self._running = True
            self._worker_thread.start()

    def _worker_loop(self):
        """Main worker loop — processes tasks one at a time."""
        logger.info("Download worker started.")
        while self._running and not self._stop_event.is_set():
            task = self._get_next_queued_task()
            if task is None:
                # No more queued tasks — sleep briefly then check again
                time.sleep(0.5)
                # If still nothing, exit the loop
                task = self._get_next_queued_task()
                if task is None:
                    break
                continue

            self._process_task(task)

        self._running = False
        logger.info("Download worker stopped.")

    def _get_next_queued_task(self) -> Optional[DownloadTask]:
        """Get the next task with QUEUED status."""
        with self._lock:
            for task in self._tasks.values():
                if task.status == TaskStatus.QUEUED:
                    return task
        return None

    def _process_task(self, task: DownloadTask):
        """Process a single download task."""
        self._current_task_id = task.id

        with self._lock:
            task.status = TaskStatus.DOWNLOADING
            task.progress = 0.0
            task.progress_text = "Starting download..."

        self._notify_progress(task)

        def progress_hook(d: dict):
            """yt-dlp progress callback."""
            with self._lock:
                if task.status == TaskStatus.CANCELLED:
                    raise Exception("Download cancelled by user.")

                if d.get("status") == "downloading":
                    task.status = TaskStatus.DOWNLOADING
                    # Calculate progress percentage
                    total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                    downloaded = d.get("downloaded_bytes", 0)
                    if total > 0:
                        task.progress = round((downloaded / total) * 100, 1)
                    else:
                        task.progress = 0

                    # Format speed and ETA
                    speed = d.get("speed")
                    if speed:
                        if speed > 1_000_000:
                            task.speed = f"{speed / 1_000_000:.1f} MB/s"
                        elif speed > 1_000:
                            task.speed = f"{speed / 1_000:.1f} KB/s"
                        else:
                            task.speed = f"{speed:.0f} B/s"

                    eta = d.get("eta")
                    if eta:
                        mins, secs = divmod(int(eta), 60)
                        task.eta = f"{mins}:{secs:02d}"

                    task.progress_text = (
                        f"{task.progress}% • {task.speed} • ETA {task.eta}"
                    )

                elif d.get("status") == "finished":
                    task.status = TaskStatus.PROCESSING
                    task.progress = 99.0
                    task.progress_text = "Processing / converting..."

            self._notify_progress(task)

        try:
            if task.mode == "video":
                result = downloader.download_video(
                    url=task.url,
                    video_format=task.video_format,
                    quality=task.quality,
                    fps=task.fps,
                    embed_subs=task.embed_subs,
                    sub_lang=task.sub_lang,
                    auto_subs=task.auto_subs,
                    progress_hook=progress_hook,
                )
            else:
                result = downloader.download_audio(
                    url=task.url,
                    audio_format=task.audio_format,
                    quality=task.audio_quality,
                    progress_hook=progress_hook,
                )

            with self._lock:
                if task.status != TaskStatus.CANCELLED:
                    task.status = TaskStatus.COMPLETED
                    task.progress = 100.0
                    task.file_path = result.get("file_path", "")
                    task.progress_text = "Download complete!"
                    task.completed_at = time.time()

        except Exception as e:
            with self._lock:
                if task.status != TaskStatus.CANCELLED:
                    task.status = TaskStatus.FAILED
                    task.error = str(e)
                    task.progress_text = f"Failed: {str(e)[:100]}"
                    task.completed_at = time.time()
                    logger.error(f"Task {task.id} failed: {e}")

        self._notify_progress(task)
        self._current_task_id = None

    def _notify_progress(self, task: DownloadTask):
        """Fire the progress callback if set."""
        if self._progress_callback:
            try:
                self._progress_callback(task.to_dict())
            except Exception as e:
                logger.error(f"Progress callback error: {e}")

    def shutdown(self):
        """Stop the worker thread."""
        self._running = False
        self._stop_event.set()
        if self._worker_thread and self._worker_thread.is_alive():
            self._worker_thread.join(timeout=5)


# ---------------------------------------------------------------------------
# Singleton instance
# ---------------------------------------------------------------------------
queue_manager = QueueManager()
