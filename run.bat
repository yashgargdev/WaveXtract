@echo off
:: Use UTF-8 so the box-drawing characters below render correctly
chcp 65001 >nul
title WaveXtract — YouTube Downloader
color 0A
echo.
echo  ╔══════════════════════════════════════════════════╗
echo  ║           WaveXtract — YouTube Downloader        ║
echo  ║                   Starting up...                 ║
echo  ╚══════════════════════════════════════════════════╝
echo.

:: ─── Free Port 8811 ─────────────────────────────────────
echo Cleaning up port 8811...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8811" ^| findstr "LISTENING"') do (
    echo Found old instance running on PID %%a. Closing it...
    taskkill /F /PID %%a >nul 2>&1
)
echo       Port is ready!
echo.


:: ─── Check Python ───────────────────────────────────────
echo [1/4] Checking Python...
python --version >nul 2>&1
if errorlevel 1 (
    echo.
    echo  ERROR: Python is not installed or not in PATH.
    echo  Please install Python 3.11+ from https://www.python.org/downloads/
    echo  Make sure to check "Add Python to PATH" during installation.
    echo.
    pause
    exit /b 1
)
python --version
echo       OK
echo.

:: ─── Check FFmpeg ───────────────────────────────────────
echo [2/4] Checking FFmpeg...
ffmpeg -version >nul 2>&1
if not errorlevel 1 goto :ffmpeg_check_done
:: Not in PATH - look for a winget install (Gyan.FFmpeg) and add its bin folder
for /d %%d in ("%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg*") do (
    for /d %%b in ("%%d\ffmpeg-*") do (
        if exist "%%b\bin\ffmpeg.exe" set "PATH=%%b\bin;%PATH%"
    )
)
:ffmpeg_check_done
ffmpeg -version >nul 2>&1
if errorlevel 1 (
    echo.
    echo  WARNING: FFmpeg not found in PATH.
    echo  Video merging and format conversion may not work.
    echo  Download from: https://www.gyan.dev/ffmpeg/builds/
    echo  Add the bin folder to your system PATH.
    echo.
) else (
    echo       OK
)
echo.

:: ─── Setup Virtual Environment ──────────────────────────
echo [3/4] Setting up environment...
if not exist "venv" (
    echo       Creating virtual environment...
    python -m venv venv
    if errorlevel 1 (
        echo  ERROR: Failed to create virtual environment.
        pause
        exit /b 1
    )
)

:: Activate venv
call venv\Scripts\activate.bat

:: Install/update dependencies
echo       Installing dependencies...
pip install -r requirements.txt --upgrade yt-dlp --quiet --disable-pip-version-check
if errorlevel 1 (
    echo.
    echo  ERROR: Failed to install dependencies.
    echo  Try running: pip install -r requirements.txt --upgrade yt-dlp
    echo.
    pause
    exit /b 1
)
echo       OK
echo.

:: ─── Create assets directory ────────────────────────────
if not exist "frontend\assets" mkdir "frontend\assets"
if not exist "downloads" mkdir "downloads"

:: ─── Start Server ───────────────────────────────────────
echo [4/4] Starting WaveXtract server...
echo.
echo  ╔══════════════════════════════════════════════════╗
echo  ║                                                  ║
echo  ║   WaveXtract is running!                         ║
echo  ║                                                  ║
echo  ║   Open your browser to:                          ║
echo  ║   http://localhost:8811                           ║
echo  ║                                                  ║
echo  ║   Press Ctrl+C to stop the server.               ║
echo  ║                                                  ║
echo  ╚══════════════════════════════════════════════════╝
echo.

:: Open browser after a short delay
start "" "http://localhost:8811"

:: Start the server
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8811 --reload

:: If server exits
echo.
echo  Server stopped.
pause
