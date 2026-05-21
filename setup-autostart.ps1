# WA-API Boot-Time Autostart Setup Script
# Run this script in an Elevated (Administrator) PowerShell window.

$sDir = "C:\Users\Setiaji\Documents\Project-Antigravity\WaApi"
$taskName = "WaApi-System-Startup"
$shortcutPath = "C:\Users\Setiaji\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\WaApi-Services.lnk"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "   Setting up WaApi Boot-Time Autostart   " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

# 1. Check for Administrator privileges
$isAdmin = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if (-not $isAdmin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Error "Error: This script must be run as Administrator! Please open PowerShell as Administrator and try again."
    Exit
}

# 2. Register Scheduled Task to run as SYSTEM at startup
Write-Host "Registering Scheduled Task '$taskName'..." -ForegroundColor Yellow
try {
    $action = New-ScheduledTaskAction -Execute "C:\Windows\System32\wscript.exe" -Argument "`"$sDir\start-services.vbs`""
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Days 365)
    
    # Register the task
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -User "SYSTEM" -RunLevel Highest -Force | Out-Null
    Write-Host "Successfully registered scheduled task!" -ForegroundColor Green
} catch {
    Write-Error "Failed to register scheduled task: $_"
    Exit
}

# 3. Remove old Startup folder shortcut to prevent double execution
if (Test-Path $shortcutPath) {
    Write-Host "Removing old Startup folder shortcut..." -ForegroundColor Yellow
    try {
        Remove-Item -Path $shortcutPath -Force
        Write-Host "Successfully removed old shortcut!" -ForegroundColor Green
    } catch {
        Write-Warning "Could not remove old shortcut: $_"
    }
} else {
    Write-Host "Old Startup folder shortcut not found (already clean)." -ForegroundColor Gray
}

# 4. Start the scheduled task immediately
Write-Host "Starting WaApi services via Scheduled Task..." -ForegroundColor Yellow
try {
    Start-ScheduledTask -TaskName $taskName
    Write-Host "Scheduled task triggered successfully!" -ForegroundColor Green
} catch {
    Write-Error "Failed to trigger scheduled task: $_"
    Exit
}

Write-Host "`nAll processes are now managed by Windows Task Scheduler (SYSTEM)." -ForegroundColor Green
Write-Host "You can verify the status via http://localhost:3000" -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Cyan
