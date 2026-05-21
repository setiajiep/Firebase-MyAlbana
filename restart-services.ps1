# WaApi Services Restart Utility
# Run this script in an Elevated (Administrator) PowerShell window.

$taskName = "WaApi-System-Startup"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "       Restarting WaApi Services          " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

# 1. Check for Administrator privileges
$isAdmin = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if (-not $isAdmin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "ERROR: This script must be run as Administrator!" -ForegroundColor Red
    Write-Host "Please open PowerShell as Administrator and run this script again." -ForegroundColor Yellow
    Exit
}

# 2. Stop the scheduled task if running
Write-Host "Stopping scheduled task '$taskName'..." -ForegroundColor Yellow
try {
    Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
    Write-Host "Scheduled task stopped." -ForegroundColor Green
} catch {
    Write-Host "Scheduled task not running or could not be stopped: $_" -ForegroundColor Gray
}

# 3. Extra check: kill any stray processes if needed
# (Note: start-services.ps1 also kills them, but running it here helps clean up immediately)
Write-Host "Ensuring all node and cloudflared processes are terminated..." -ForegroundColor Yellow
Get-Process -Name "node","cloudflared" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

# 4. Start the scheduled task to launch services as SYSTEM
Write-Host "Starting scheduled task '$taskName'..." -ForegroundColor Yellow
try {
    Start-ScheduledTask -TaskName $taskName
    Write-Host "Scheduled task triggered successfully!" -ForegroundColor Green
} catch {
    Write-Error "Failed to start scheduled task: $_"
    Exit
}

Write-Host "`nWaApi services restarted successfully under SYSTEM context." -ForegroundColor Green
Write-Host "Please wait a few seconds, then verify the status via http://localhost:3000" -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Cyan
