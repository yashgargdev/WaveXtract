@echo off
:: Always run from the WaveXtract project directory (even if launched as Admin or from another folder)
cd /d "%~dp0"
:: Remember install path so WaveXtract.bat works even if copied elsewhere
set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
if not exist "%LOCALAPPDATA%\WaveXtract" mkdir "%LOCALAPPDATA%\WaveXtract" >nul 2>&1
> "%LOCALAPPDATA%\WaveXtract\install_dir.txt" echo %APP_DIR%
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
:: Also add MKVToolNix to session PATH if installed in default location
if exist "C:\Program Files\MKVToolNix\mkvmerge.exe" set "PATH=C:\Program Files\MKVToolNix;%PATH%"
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
venv\Scripts\python.exe -m pip install -r "%~dp0requirements.txt" --upgrade "yt-dlp[default]" --quiet --disable-pip-version-check
if errorlevel 1 (
    echo.
    echo  ERROR: Failed to install dependencies.
    echo  Try running: pip install -r requirements.txt --upgrade "yt-dlp[default]"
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

:: Open browser after a short delay so the server is ready
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://localhost:8811"

:: Start the server (pass --dev for auto-reload)
set "UVICORN_EXTRA="
if /i "%~1"=="--dev" set "UVICORN_EXTRA=--reload"
venv\Scripts\python.exe -m uvicorn backend.app:app --host 127.0.0.1 --port 8811 %UVICORN_EXTRA%

:: If server exits
echo.
echo  Server stopped.
pause
