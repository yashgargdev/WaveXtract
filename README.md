# 🎵 WaveXtract — YouTube Video & Audio Downloader

A powerful local-only desktop application for downloading YouTube videos and audio with full format/quality control, playlist support, and a premium **Material You** dark-theme UI.

Created by **[Yash Garg](https://github.com/yashgargdev)**.

[![GitHub Repo](https://img.shields.io/badge/GitHub-Repository-blue?logo=github&style=for-the-badge)](https://github.com/yashgargdev/WaveXtract)
[![GitHub Release](https://img.shields.io/github/v/release/yashgargdev/WaveXtract?style=for-the-badge&color=success)](https://github.com/yashgargdev/WaveXtract/releases)
![Python](https://img.shields.io/badge/Python-3.11+-blue?style=for-the-badge&logo=python)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

## ✨ Features

- 🎬 **Video Download** — MP4, MKV, MOV, WebM formats
- 🎵 **Audio Extraction** — MP3, M4A, FLAC, WAV, AAC, OGG formats
- 📊 **Quality Control** — 144p to 8K, 24-60 FPS
- 🔊 **Audio Quality** — 48kbps to 384kbps, Opus/AAC/AC-3
- 📋 **Playlist Support** — Download entire playlists, one at a time
- 📝 **Subtitles** — Embed subtitles into video files
- 🎨 **4 Premium Themes** — Forest, Obsidian, Slate, Crimson
- 📥 **Download Queue** — Sequential processing with real-time progress
- ⚡ **Error Handling** — Graceful fallbacks for unavailable formats

## 📋 Prerequisites

### Required
1. **Python 3.11+** — [Download from python.org](https://www.python.org/downloads/)
   - ✅ Check "Add Python to PATH" during installation
2. **FFmpeg** — Required for video merging and format conversion
   - Quick install via winget: `winget install Gyan.FFmpeg`
   - Or [Download FFmpeg](https://www.gyan.dev/ffmpeg/builds/) and add its `bin` folder to your system PATH

### Optional
- **MKVToolNix** — Enhanced MKV handling with multiple audio tracks
  - Quick install via winget: `winget install MoritzBunkus.MKVToolNix`
  - Or [Download MKVToolNix](https://mkvtoolnix.download/downloads.html)

## 🚀 Setup and Run Guide

Follow these steps to set up and run WaveXtract on your Windows machine:

### 1. Download or Clone
- **From GitHub Releases (Easiest):** Download the latest `.zip` from the [Releases](https://github.com/yashgargdev/WaveXtract/releases) page and extract it anywhere (e.g., `C:\Apps\WaveXtract`).
- **Or Clone with Git:**
  ```bash
  git clone https://github.com/yashgargdev/WaveXtract.git
  cd WaveXtract
  ```

### 2. Install & Run

#### Option A: Install to System — Run from Anywhere (Recommended)
Double-click **`install.bat`** inside the WaveXtract folder. This will:
- Register your WaveXtract installation folder automatically
- Add **WaveXtract** to your User `PATH` (so you can type `WaveXtract` in any terminal or `Win+R`)
- Create **Desktop** and **Start Menu** shortcuts
- Allow you to copy **`WaveXtract.bat`** anywhere on your PC and run it

To remove shortcuts and PATH entries later, run **`uninstall.bat`** (your downloads are never deleted).

#### Option B: Portable One-Click Launch
Double-click **`WaveXtract.bat`** (or **`run.bat`**) inside the project folder. It will automatically:
- Check for Python and FFmpeg installation
- Create a Python virtual environment (`venv`) if it doesn't exist
- Install and update all required dependencies (`requirements.txt`)
- Free up port `8811` if it is being blocked by a stale process
- Start the FastAPI backend server
- Open your default web browser to **`http://localhost:8811`**

*(Tip: Run `WaveXtract.bat --dev` if you want auto-reload enabled while developing.)*

#### Option B: Manual Setup
If you prefer to run it manually in your terminal:
```bash
# Create a virtual environment
python -m venv venv

# Activate the virtual environment
call venv\Scripts\activate.bat

# Install dependencies
pip install -r requirements.txt

# Start the server
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8811
```
After starting the server, manually open your browser and navigate to **`http://localhost:8811`**.

---

## 🎨 Themes

| Forest 🌿 | Obsidian 🖤 | Slate 🌫️ | Crimson 🔥 |
|-----------|------------|----------|-----------|
| `#9CB080` | `#E1DCC9` | `#DFD0B8` | `#E17564` |
| `#618764` | `#412D15` | `#948979` | `#BE3144` |
| `#2B5748` | `#1F150C` | `#393E46` | `#872341` |
| `#273338` | `#000000` | `#222831` | `#09122C` |

## 📁 Project Structure

```
WaveXtract/
├── backend/
│   ├── app.py           # FastAPI application
│   ├── routes.py        # API endpoints
│   ├── downloader.py    # yt-dlp download engine
│   ├── queue_manager.py # Sequential download queue
│   └── settings.py      # Persistent settings
├── frontend/
│   ├── index.html       # SPA shell
│   ├── css/
│   │   ├── tokens.css      # M3 design tokens & palettes
│   │   ├── components.css  # UI component styles
│   │   ├── layout.css      # Page layout
│   │   └── animations.css  # Micro-animations
│   └── js/
│       ├── app.js          # Main application logic
│       ├── api.js          # API client
│       ├── queue.js        # Queue UI management
│       └── components.js   # Reusable UI builders
├── downloads/           # Downloaded files (default)
├── requirements.txt
├── WaveXtract.bat       # Portable launcher (works from anywhere)
├── install.bat          # Adds Desktop/Start Menu shortcuts & PATH
├── uninstall.bat        # Removes shortcuts & PATH entry
├── run.bat              # Core startup script
├── CHANGELOG.md         # Version history
└── README.md
```

## 🤝 Contributing

Contributions are what make the open source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

Please review the [CONTRIBUTING.md](CONTRIBUTING.md) guide and adhere to our [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) when making a contribution.

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

## ⚠️ Disclaimer

This tool is intended for personal use only. Respect copyright laws and YouTube's Terms of Service. Only download content you have the right to download.
