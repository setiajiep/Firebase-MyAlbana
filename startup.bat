@echo off
:: WA-API Startup Script
:: Runs PM2 resurrect to restore all saved processes, then starts cloudflared tunnel

:: 1. Resurrect PM2 processes (wa-api server)
call C:\nvm4w\nodejs\pm2.cmd resurrect

:: 2. Wait 5 seconds for server to be ready
timeout /t 5 /nobreak > nul

:: 3. Start cloudflared tunnel to localhost:3000
start "" /B "C:\Users\Setiaji\Documents\Project-Antigravity\WaApi\cloudflared.exe" tunnel --url http://localhost:3000

echo WA-API and Cloudflare Tunnel started successfully!
