# WaApi Auto-Start Script
# Jalankan dengan: powershell -ExecutionPolicy Bypass -File start-services.ps1

$sDir = "C:\Users\Setiaji\Documents\Project-Antigravity\WaApi"
Set-Location -Path $sDir
$nodeExe = "C:\nvm4w\nodejs\node.exe"
$cloudflaredExe = "$sDir\cloudflared.exe"

# Kill proses lama
Get-Process -Name "node","cloudflared" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

# Jalankan Node server menggunakan cmd /c dengan start untuk detach dari parent
$nodeArgs = "/c start /B `"WaApi`" `"$nodeExe`" `"$sDir\server.js`" > `"$sDir\wa-api.log`" 2>&1"
Start-Process "cmd.exe" -ArgumentList $nodeArgs -WindowStyle Hidden
Write-Host "Node.js WA-API started"

# Tunggu server ready
Start-Sleep -Seconds 7

# Jalankan cloudflared (DI-NONAKTIFKAN karena menggunakan Windows Service Cloudflare)
# $cfArgs = "/c start /B `"Cloudflared`" `"$cloudflaredExe`" tunnel --url http://localhost:3000 > `"$sDir\cloudflared.log`" 2>&1"
# Start-Process "cmd.exe" -ArgumentList $cfArgs -WindowStyle Hidden
# Write-Host "Cloudflared tunnel started"

Write-Host "All services launched successfully!"
