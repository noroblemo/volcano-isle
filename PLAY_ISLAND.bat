@echo off
setlocal enabledelayedexpansion
del "%~dp0server-error.txt" >nul 2>&1
start "Volcano Isle server" powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8123
set /a tries=0
:wait
if exist "%~dp0server-error.txt" (
  type "%~dp0server-error.txt"
  pause
  exit /b 1
)
powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8123/index.html' -TimeoutSec 1) | Out-Null; exit 0 } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 goto ready
set /a tries+=1
if !tries! LSS 15 (
  timeout /t 1 >nul
  goto wait
)
echo Server did not start. Try running serve.ps1 manually to see the error.
pause
exit /b 1
:ready
start "" http://127.0.0.1:8123/index.html
