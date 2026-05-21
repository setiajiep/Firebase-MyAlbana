@echo off
setlocal

set "WAAPI_DIR=C:\Users\Setiaji\Documents\Project-Antigravity\WaApi"
set "NODE_EXE=C:\nvm4w\nodejs\node.exe"

:: Kill existing processes
taskkill /F /IM node.exe /T >nul 2>&1
taskkill /F /IM cloudflared.exe /T >nul 2>&1
ping -n 3 127.0.0.1 >nul

:: Start Node WA-API server in new minimized window (stays alive)
start "WA-API" /MIN "%NODE_EXE%" "%WAAPI_DIR%\server.js"

:: Wait for server to be ready
ping -n 10 127.0.0.1 >nul

:: Start cloudflared tunnel in new minimized window (stays alive)
start "Cloudflared" /MIN "%WAAPI_DIR%\cloudflared.exe" tunnel --url http://localhost:3000
