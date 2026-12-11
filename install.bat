@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"

title WaveXtract — Installer
color 0A

set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
set "CONFIG_DIR=%LOCALAPPDATA%\WaveXtract"
set "CONFIG_FILE=%CONFIG_DIR%\install_dir.txt"

echo.
echo  ╔══════════════════════════════════════════════════╗
echo  ║             WaveXtract — Installer               ║
echo  ╚══════════════════════════════════════════════════╝
echo.
echo  Install folder: %APP_DIR%
echo.

:: Verify project files exist
if not exist "%APP_DIR%\run.bat" (
    echo  ERROR: run.bat not found in %APP_DIR%.
    echo  Please run install.bat from inside the WaveXtract folder.
    echo.
    pause
    exit /b 1
)

:: [1/3] Register installation directory
echo [1/3] Registering installation directory...
if not exist "%CONFIG_DIR%" mkdir "%CONFIG_DIR%" >nul 2>&1
> "%CONFIG_FILE%" echo %APP_DIR%
echo       OK

:: [2/3] Add WaveXtract folder to User PATH
echo [2/3] Adding WaveXtract to User PATH...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = $env:APP_DIR; " ^
  "$current = [Environment]::GetEnvironmentVariable('Path', 'User'); " ^
  "$parts = @(); if ($current) { $parts = $current -split ';' | Where-Object { $_ -ne '' } }; " ^
  "if ($parts -notcontains $dir) { " ^
  "  $newPath = ($parts + $dir) -join ';'; " ^
  "  [Environment]::SetEnvironmentVariable('Path', $newPath, 'User'); " ^
  "  Write-Output '      Added to User PATH.' " ^
  "} else { Write-Output '      Already in User PATH.' }"

:: [3/3] Create Desktop & Start Menu shortcuts
echo [3/3] Creating Desktop and Start Menu shortcuts...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell; " ^
  "$desktop = [Environment]::GetFolderPath('Desktop'); " ^
  "$startMenu = Join-Path ([Environment]::GetFolderPath('Programs')) 'WaveXtract.lnk'; " ^
  "foreach ($lnkPath in @((Join-Path $desktop 'WaveXtract.lnk'), $startMenu)) { " ^
  "  $sc = $ws.CreateShortcut($lnkPath); " ^
  "  $sc.TargetPath = Join-Path $env:APP_DIR 'WaveXtract.bat'; " ^
  "  $sc.WorkingDirectory = $env:APP_DIR; " ^
  "  $sc.Description = 'WaveXtract — YouTube Video & Audio Downloader'; " ^
  "  $sc.Save(); " ^
  "} " ^
  "Write-Output '      Shortcuts created.'"

echo.
echo  ╔══════════════════════════════════════════════════╗
echo  ║          WaveXtract installed!                   ║
echo  ║                                                  ║
echo  ║  You can now launch WaveXtract from:             ║
echo  ║   • Desktop shortcut (WaveXtract)                ║
echo  ║   • Start Menu (WaveXtract)                      ║
echo  ║   • Any terminal or Win+R: type "WaveXtract"     ║
echo  ║   • Copying WaveXtract.bat anywhere on your PC   ║
echo  ╚══════════════════════════════════════════════════╝
echo.
pause
endlocal
