"""
WaveXtract — Persistent Settings Manager
Stores user preferences in a local JSON file.
"""

import json
import os
from pathlib import Path
from typing import Any

# Resolve paths relative to the project root (one level up from backend/)
PROJECT_ROOT = Path(__file__).resolve().parent.parent
SETTINGS_FILE = PROJECT_ROOT / "wavextract_settings.json"
DEFAULT_DOWNLOAD_DIR = Path(os.path.expanduser("~")) / "Downloads"

DEFAULTS = {
    "download_dir": str(DEFAULT_DOWNLOAD_DIR),
    "theme_palette": "forest",
    "default_mode": "video",
    "default_video_format": "mp4",
    "default_audio_format": "mp3",
    "default_video_quality": "1080p",
    "default_audio_quality": "128k",
    "embed_subtitles": False,
    "subtitle_lang": "en",
    "auto_subtitles": True,
}


def _load() -> dict:
    """Load settings from disk, returning defaults if file doesn't exist."""
    if SETTINGS_FILE.exists():
        try:
            with open(SETTINGS_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
            # Merge with defaults so new keys are always present
            merged = {**DEFAULTS, **data}
            return merged
        except (json.JSONDecodeError, IOError):
            return dict(DEFAULTS)
    return dict(DEFAULTS)


def _save(settings: dict) -> None:
    """Persist settings to disk."""
    with open(SETTINGS_FILE, "w", encoding="utf-8") as f:
        json.dump(settings, f, indent=2, ensure_ascii=False)


def get_all() -> dict:
    """Return all current settings."""
    return _load()


def get(key: str, default: Any = None) -> Any:
    """Return a single setting value."""
    settings = _load()
    return settings.get(key, default)


def update(updates: dict) -> dict:
    """Update one or more settings and persist. Returns the full settings dict."""
    settings = _load()
    settings.update(updates)

    # Ensure download directory exists when changed
    download_dir = settings.get("download_dir", str(DEFAULT_DOWNLOAD_DIR))
    os.makedirs(download_dir, exist_ok=True)

    _save(settings)
    return settings


def ensure_download_dir() -> str:
    """Ensure the download directory exists and return its path."""
    download_dir = get("download_dir", str(DEFAULT_DOWNLOAD_DIR))
    os.makedirs(download_dir, exist_ok=True)
    return download_dir
