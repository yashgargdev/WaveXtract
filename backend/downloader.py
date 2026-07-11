"""
WaveXtract — yt-dlp Download Engine
Handles video/audio downloading, format conversion, and metadata extraction.
"""

import os
import re
import shutil
import logging
from typing import Optional, Callable

import yt_dlp

from backend import settings

logger = logging.getLogger("wavextract.downloader")

# ---------------------------------------------------------------------------
# Supported formats & quality maps
# ---------------------------------------------------------------------------

VIDEO_FORMATS = ["mp4", "mkv", "mov", "webm"]
AUDIO_FORMATS = ["mp3", "m4a", "flac", "wav", "aac", "ogg"]

VIDEO_QUALITIES = [
    {"label": "Highest Quality Possible", "value": "best", "width": 99999, "height": 99999},
    {"label": "4320p (8K)", "value": "4320", "width": 7680, "height": 4320},
    {"label": "2160p (4K)", "value": "2160", "width": 3840, "height": 2160},
    {"label": "1440p (2K)", "value": "1440", "width": 2560, "height": 1440},
    {"label": "1080p (FHD)", "value": "1080", "width": 1920, "height": 1080},
    {"label": "720p (HD)", "value": "720", "width": 1280, "height": 720},
    {"label": "480p (SD)", "value": "480", "width": 854, "height": 480},
    {"label": "360p", "value": "360", "width": 640, "height": 360},
    {"label": "240p", "value": "240", "width": 426, "height": 240},
    {"label": "144p", "value": "144", "width": 256, "height": 144},
]

FRAME_RATES = [24, 25, 30, 48, 50, 60]

AUDIO_QUALITIES = [
    {"label": "384 kbps (Dolby AC-3)", "value": "384", "codec_note": "ac3"},
    {"label": "384 kbps AAC", "value": "384", "codec_note": "aac"},
    {"label": "320 kbps", "value": "320", "codec_note": ""},
    {"label": "256 kbps", "value": "256", "codec_note": ""},
    {"label": "192 kbps", "value": "192", "codec_note": ""},
    {"label": "128 kbps Opus", "value": "128", "codec_note": "opus"},
    {"label": "128 kbps AAC", "value": "128", "codec_note": "aac"},
    {"label": "96 kbps", "value": "96", "codec_note": ""},
    {"label": "64 kbps", "value": "64", "codec_note": ""},
    {"label": "48 kbps", "value": "48", "codec_note": ""},
    {"label": "Best Available", "value": "best", "codec_note": ""},
]


# ---------------------------------------------------------------------------
# Utility helpers
# ---------------------------------------------------------------------------

def check_dependencies() -> dict:
    """Check if required external tools are available."""
    result = {
        "yt_dlp": True,
        "yt_dlp_version": yt_dlp.version.__version__,
        "ffmpeg": shutil.which("ffmpeg") is not None,
        "ffprobe": shutil.which("ffprobe") is not None,
        "mkvmerge": shutil.which("mkvmerge") is not None,
    }
    return result


def _sanitize_filename(name: str) -> str:
    """Remove or replace characters that are invalid in Windows filenames."""
    # Replace problematic chars
    name = re.sub(r'[<>:"/\\|?*]', '_', name)
    # Trim whitespace and dots from ends
    name = name.strip(' .')
    # Limit length
    if len(name) > 200:
        name = name[:200]
    return name


# ---------------------------------------------------------------------------
# Info extraction (no download)
# ---------------------------------------------------------------------------

def fetch_info(url: str) -> dict:
    """
    Extract metadata for a URL without downloading.
    Returns structured info for single videos and playlists.
    """
    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "extract_flat": True,
        "ignoreerrors": True,
    }

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=False)

    if info is None:
        raise ValueError("Could not extract info from the provided URL.")

    return _parse_info(info)


def _parse_info(info: dict) -> dict:
    """Parse raw yt-dlp info dict into a clean structure."""
    result_type = info.get("_type", "video")

    if result_type == "playlist" or "entries" in info:
        # It's a playlist
        entries = info.get("entries", [])
        parsed_entries = []
        for entry in entries:
            if entry is None:
                continue
            parsed_entries.append(_parse_single_video(entry))

        return {
            "type": "playlist",
            "id": info.get("id", ""),
            "title": info.get("title", "Playlist"),
            "uploader": info.get("uploader", ""),
            "thumbnail": info.get("thumbnails", [{}])[-1].get("url", "") if info.get("thumbnails") else "",
            "entry_count": len(parsed_entries),
            "entries": parsed_entries,
        }
    else:
        # Single video
        return {
            "type": "video",
            "entries": [_parse_single_video(info)],
            "entry_count": 1,
            "title": info.get("title", ""),
        }


def _parse_single_video(info: dict) -> dict:
    """Parse a single video's info."""
    # Collect available qualities
    formats = info.get("formats", [])
    available_heights = set()
    available_fps = set()
    available_audio_bitrates = set()
    has_multiple_audio = False
    audio_tracks = []

    for fmt in formats:
        h = fmt.get("height")
        if h and fmt.get("vcodec", "none") != "none":
            available_heights.add(h)
        fps = fmt.get("fps")
        if fps:
            available_fps.add(int(fps))
        abr = fmt.get("abr")
        if abr and fmt.get("acodec", "none") != "none":
            available_audio_bitrates.add(int(abr))

        # Track audio languages
        lang = fmt.get("language")
        if lang and fmt.get("acodec", "none") != "none":
            track_info = {
                "lang": lang,
                "name": fmt.get("format_note", lang),
            }
            if track_info not in audio_tracks:
                audio_tracks.append(track_info)

    if len(audio_tracks) > 1:
        has_multiple_audio = True

    # Available subtitles
    subtitles = info.get("subtitles", {})
    auto_subs = info.get("automatic_captions", {})
    available_subs = list(subtitles.keys())
    available_auto_subs = list(auto_subs.keys())

    return {
        "id": info.get("id", ""),
        "title": info.get("title", "Unknown"),
        "duration": info.get("duration", 0),
        "duration_string": info.get("duration_string", ""),
        "uploader": info.get("uploader", ""),
        "thumbnail": info.get("thumbnail", ""),
        "url": info.get("webpage_url", info.get("url", "")),
        "available_heights": sorted(available_heights, reverse=True),
        "available_fps": sorted(available_fps),
        "available_audio_bitrates": sorted(available_audio_bitrates, reverse=True),
        "has_multiple_audio": has_multiple_audio,
        "audio_tracks": audio_tracks,
        "available_subtitles": available_subs,
        "available_auto_subtitles": available_auto_subs,
    }


# ---------------------------------------------------------------------------
# Download — Video
# ---------------------------------------------------------------------------

def download_video(
    url: str,
    video_format: str = "mp4",
    quality: str = "1080",
    fps: Optional[int] = None,
    embed_subs: bool = False,
    sub_lang: str = "en",
    auto_subs: bool = True,
    progress_hook: Optional[Callable] = None,
    download_dir: Optional[str] = None,
) -> dict:
    """
    Download a video with specified format and quality.
    Returns dict with file path and metadata.
    """
    if download_dir is None:
        download_dir = settings.ensure_download_dir()

    outtmpl = os.path.join(download_dir, "%(title)s [%(id)s].%(ext)s")

    # Build format selector
    format_selector = _build_video_format_selector(quality, fps)

    ydl_opts = {
        "format": format_selector,
        "outtmpl": outtmpl,
        "noplaylist": True,
        "ignoreerrors": False,
        "no_warnings": False,
        "quiet": True,
        "merge_output_format": video_format,
        "postprocessors": [],
        # Windows-safe filenames
        "restrictfilenames": False,
        "windowsfilenames": True,
    }

    # Subtitle handling
    if embed_subs:
        ydl_opts["writesubtitles"] = True
        ydl_opts["subtitleslangs"] = [sub_lang, "en"] if sub_lang != "en" else ["en"]
        if auto_subs:
            ydl_opts["writeautomaticsub"] = True
        # Embed subs into the container
        ydl_opts["postprocessors"].append({
            "key": "FFmpegEmbedSubtitle",
        })

    # For MKV, try to include all audio tracks
    if video_format == "mkv":
        # Use format that grabs all audio tracks
        ydl_opts["format"] = _build_mkv_format_selector(quality, fps)

    # Progress hook
    if progress_hook:
        ydl_opts["progress_hooks"] = [progress_hook]

    # FFmpeg post-processor for format conversion
    ydl_opts["postprocessors"].append({
        "key": "FFmpegVideoConvertor",
        "preferedformat": video_format,
    })

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)

        if info is None:
            raise ValueError("Download failed: could not extract video info.")

        # Determine the final filename
        final_path = ydl.prepare_filename(info)
        # Extension may have changed due to post-processing
        base, _ = os.path.splitext(final_path)
        final_path = f"{base}.{video_format}"

        # Try to find the actual file (yt-dlp may sanitize names differently)
        if not os.path.exists(final_path):
            # Search for any file matching the video ID
            video_id = info.get("id", "")
            for fname in os.listdir(download_dir):
                if video_id in fname and fname.endswith(f".{video_format}"):
                    final_path = os.path.join(download_dir, fname)
                    break

        return {
            "success": True,
            "file_path": final_path,
            "title": info.get("title", ""),
            "duration": info.get("duration", 0),
            "format": video_format,
        }

    except yt_dlp.utils.DownloadError as e:
        error_msg = str(e)
        # Check for common issues
        if "requested format not available" in error_msg.lower():
            error_msg = (
                f"The requested quality ({quality}p) is not available for this video. "
                f"Try a lower quality or 'Best Available'."
            )
        raise ValueError(error_msg)
    except Exception as e:
        raise ValueError(f"Download failed: {str(e)}")


def _build_video_format_selector(quality: str, fps: Optional[int] = None) -> str:
    """Build a yt-dlp format selector string for video downloads."""
    fps_filter = f"[fps<={fps}]" if fps else ""

    if quality == "best":
        return f"bestvideo{fps_filter}+bestaudio/best"

    return (
        f"bestvideo[height<={quality}]{fps_filter}+bestaudio/best[height<={quality}]/best"
    )


def _build_mkv_format_selector(quality: str, fps: Optional[int] = None) -> str:
    """Build format selector for MKV with multiple audio track support."""
    fps_filter = f"[fps<={fps}]" if fps else ""

    if quality == "best":
        return f"bestvideo{fps_filter}+bestaudio/best"

    return (
        f"bestvideo[height<={quality}]{fps_filter}+bestaudio/best[height<={quality}]/best"
    )


# ---------------------------------------------------------------------------
# Download — Audio
# ---------------------------------------------------------------------------

def download_audio(
    url: str,
    audio_format: str = "mp3",
    quality: str = "128",
    progress_hook: Optional[Callable] = None,
    download_dir: Optional[str] = None,
) -> dict:
    """
    Download and extract audio from a video.
    Returns dict with file path and metadata.
    """
    if download_dir is None:
        download_dir = settings.ensure_download_dir()

    outtmpl = os.path.join(download_dir, "%(title)s [%(id)s].%(ext)s")

    # Determine preferred quality value for ffmpeg
    audio_quality = quality if quality != "best" else "0"  # 0 = best in ffmpeg

    # Determine if thumbnail embedding is supported
    embed_thumbnail = audio_format in ["mp3", "m4a", "flac", "ogg"]

    ydl_opts = {
        "format": "bestaudio/best",
        "outtmpl": outtmpl,
        "noplaylist": True,
        "ignoreerrors": False,
        "quiet": True,
        "postprocessors": [{
            "key": "FFmpegExtractAudio",
            "preferredcodec": audio_format,
            "preferredquality": audio_quality,
        }],
        "restrictfilenames": False,
        "windowsfilenames": True,
    }

    if embed_thumbnail:
        ydl_opts["writethumbnail"] = True
        ydl_opts["postprocessor_args"] = {
            "thumbnailsconvertor+ffmpeg_o": ["-c:v", "mjpeg", "-vf", "crop=min(iw\\,ih):min(iw\\,ih)"],
        }
        ydl_opts["postprocessors"].append({
            "key": "EmbedThumbnail",
        })

    # Add metadata post-processor
    ydl_opts["postprocessors"].append({
        "key": "FFmpegMetadata",
    })

    if progress_hook:
        ydl_opts["progress_hooks"] = [progress_hook]

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)

        if info is None:
            raise ValueError("Download failed: could not extract audio info.")

        # Determine the final filename
        final_path = ydl.prepare_filename(info)
        base, _ = os.path.splitext(final_path)
        final_path = f"{base}.{audio_format}"

        if not os.path.exists(final_path):
            video_id = info.get("id", "")
            for fname in os.listdir(download_dir):
                if video_id in fname and fname.endswith(f".{audio_format}"):
                    final_path = os.path.join(download_dir, fname)
                    break

        return {
            "success": True,
            "file_path": final_path,
            "title": info.get("title", ""),
            "duration": info.get("duration", 0),
            "format": audio_format,
        }

    except yt_dlp.utils.DownloadError as e:
        error_msg = str(e)
        if "requested format not available" in error_msg.lower():
            error_msg = (
                f"The requested audio quality ({quality}kbps {audio_format}) is not available. "
                f"Try 'Best Available' or a different format."
            )
        raise ValueError(error_msg)
    except Exception as e:
        raise ValueError(f"Audio download failed: {str(e)}")


# ---------------------------------------------------------------------------
# Format support info
# ---------------------------------------------------------------------------

def get_supported_formats() -> dict:
    """Return all supported formats and quality options."""
    return {
        "video_formats": VIDEO_FORMATS,
        "audio_formats": AUDIO_FORMATS,
        "video_qualities": VIDEO_QUALITIES,
        "audio_qualities": AUDIO_QUALITIES,
        "frame_rates": FRAME_RATES,
    }
