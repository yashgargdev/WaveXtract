@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"

title WaveXtract — Uninstaller
color 0E

set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"
set "CONFIG_DIR=%LOCALAPPDATA%\WaveXtract"

echo.
echo  ╔══════════════════════════════════════════════════╗
echo  ║            WaveXtract — Uninstaller              ║
echo  ╚══════════════════════════════════════════════════╝
echo.

echo [1/3] Removing Desktop and Start Menu shortcuts...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'WaveXtract.lnk'; " ^
  "$startMenu = Join-Path ([Environment]::GetFolderPath('Programs')) 'WaveXtract.lnk'; " ^
  "foreach ($p in @($desktop, $startMenu)) { if (Test-Path $p) { Remove-Item $p -Force } }"
echo       OK

echo [2/3] Removing WaveXtract from User PATH...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = $env:APP_DIR; " ^
  "$current = [Environment]::GetEnvironmentVariable('Path', 'User'); " ^
  "if ($current) { " ^
  "  $parts = $current -split ';' | Where-Object { $_ -ne '' -and $_.TrimEnd('\') -ine $dir.TrimEnd('\') }; " ^
  "  [Environment]::SetEnvironmentVariable('Path', ($parts -join ';'), 'User') " ^
  "}"
echo       OK

echo [3/3] Removing saved install path...
if exist "%CONFIG_DIR%\install_dir.txt" del /q "%CONFIG_DIR%\install_dir.txt" >nul 2>&1
if exist "%CONFIG_DIR%" rmdir "%CONFIG_DIR%" >nul 2>&1
echo       OK

echo.
echo  WaveXtract shortcuts and PATH entry have been removed.
echo  Your downloaded files were NOT deleted.
echo.
pause
endlocal
