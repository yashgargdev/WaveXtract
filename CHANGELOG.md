# Changelog

All notable changes to **WaveXtract** are documented in this file.

## [1.1.0] - 2026-12-11

### Added
- **Portable Launcher (`WaveXtract.bat`)** — Auto-detects the WaveXtract installation directory and remembers it in `%LOCALAPPDATA%\WaveXtract\install_dir.txt`, so it works from anywhere on your PC (including Desktop copies, shortcuts, or `WAVEXTRACT_HOME`).
- **One-Click Installer (`install.bat`)** — Registers the installation folder, adds WaveXtract to User `PATH` (run `WaveXtract` from any terminal or `Win+R`), and creates Desktop and Start Menu shortcuts.
- **Uninstaller (`uninstall.bat`)** — Cleanly removes shortcuts, PATH entries, and saved install config without touching downloaded files.
- **`--dev` Mode in `run.bat`** — Production launches run without file-watcher overhead; pass `--dev` for Uvicorn `--reload`.
- **MKVToolNix Auto-Detection** — `run.bat` automatically adds `C:\Program Files\MKVToolNix` to the session `PATH` if installed.

### Changed
- **Updated Python Dependencies**:
  - `fastapi>=0.166.0`
  - `uvicorn[standard]>=0.56.0`
  - `yt-dlp[default]>=2026.12.6` (adds `yt-dlp-ejs`, `mutagen`, `brotli`, `pycryptodomex`, `requests`, `certifi`)
  - `python-multipart>=0.0.34`
  - `pydantic>=2.14.4`
- **Modernized Backend APIs**:
  - Migrated FastAPI `@app.on_event` startup/shutdown hooks to the `lifespan` async context manager.
  - Replaced deprecated `asyncio.get_event_loop()` calls with `asyncio.get_running_loop()`.
  - Added thread-safe `threading.Lock` synchronization around SSE progress queues.
- **Frontend Loading**: Moved Google Fonts and Material Symbols from CSS `@import` into `<link rel="preconnect">` + `<link rel="stylesheet">` in `frontend/index.html`.
- **Updated Documentation**: Refreshed `README.md` and `CONTRIBUTING.md` with GitHub Release install steps, `winget` one-liners for FFmpeg/MKVToolNix, and `--dev` workflow.

### Fixed
- Removed hardcoded personal directory path from the old `WaveXTrack.bat` launcher.
- Fixed `run.bat` failing to find `requirements.txt` when launched from another working directory (e.g., Run as Administrator or via shortcut) by switching to `%~dp0` and invoking `venv\Scripts\python.exe` directly.
- Fixed fresh-clone startup error when `frontend/assets` did not exist yet, and updated `/favicon.ico` to return `204 No Content` when absent.
- Delayed automatic browser launch by 2 seconds in `run.bat` so the server is ready before the tab opens.

## [1.0.0] - Initial Release
- Initial release of WaveXtract with YouTube video/audio downloading, playlist support, Material You dark themes, sequential download queue with SSE progress, and persistent settings.
