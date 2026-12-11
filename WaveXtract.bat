@echo off
setlocal EnableDelayedExpansion

:: ============================================================================
:: WaveXtract — Portable Launcher
:: Works from the WaveXtract folder, from Desktop/Start Menu shortcuts,
:: from anywhere in PATH / Win+R, or even if copied to another folder.
:: ============================================================================

set "CONFIG_DIR=%LOCALAPPDATA%\WaveXtract"
set "CONFIG_FILE=%CONFIG_DIR%\install_dir.txt"
set "APP_DIR="

:: 1. Check if this launcher is inside the WaveXtract folder itself
set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"

if exist "%SCRIPT_DIR%\run.bat" if exist "%SCRIPT_DIR%\backend\app.py" (
    set "APP_DIR=%SCRIPT_DIR%"
    if not exist "%CONFIG_DIR%" mkdir "%CONFIG_DIR%" >nul 2>&1
    > "%CONFIG_FILE%" echo !APP_DIR!
)

:: 2. Otherwise check WAVEXTRACT_HOME environment variable
if not defined APP_DIR if defined WAVEXTRACT_HOME (
    if exist "%WAVEXTRACT_HOME%\run.bat" if exist "%WAVEXTRACT_HOME%\backend\app.py" (
        set "APP_DIR=%WAVEXTRACT_HOME%"
    )
)

:: 3. Otherwise look up the registered install directory
if not defined APP_DIR if exist "%CONFIG_FILE%" (
    set /p SAVED_DIR=<"%CONFIG_FILE%"
    if defined SAVED_DIR (
        if exist "!SAVED_DIR!\run.bat" if exist "!SAVED_DIR!\backend\app.py" (
            set "APP_DIR=!SAVED_DIR!"
        )
    )
)

:: 4. Not found — show helpful instructions
if not defined APP_DIR (
    echo.
    echo  ERROR: Could not locate the WaveXtract installation folder.
    echo.
    echo  To fix this, run either:
    echo    - install.bat inside your WaveXtract folder ^(adds Desktop shortcut ^& PATH^)
    echo    - WaveXtract.bat once from inside your WaveXtract folder
    echo.
    pause
    exit /b 1
)

cd /d "%APP_DIR%"
call "%APP_DIR%\run.bat" %*
endlocal
