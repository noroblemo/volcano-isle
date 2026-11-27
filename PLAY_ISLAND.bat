@echo off
start "Volcano Isle server" powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8123
timeout /t 1 >nul
start "" http://127.0.0.1:8123/index.html
