# FlashBet - One-command startup
# Run from project root: .\start.ps1

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  FlashBet Protocol - Starting Up" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# Kill anything on port 3001 (backend WebSocket)
$p3001 = (Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue).OwningProcess
if ($p3001) {
    Stop-Process -Id $p3001 -Force -ErrorAction SilentlyContinue
    Write-Host "[cleanup] Killed old backend on port 3001" -ForegroundColor Yellow
}

# Kill anything on port 3000 (frontend)
$p3000 = (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue).OwningProcess
if ($p3000) {
    Stop-Process -Id $p3000 -Force -ErrorAction SilentlyContinue
    Write-Host "[cleanup] Killed old frontend on port 3000" -ForegroundColor Yellow
}

Start-Sleep -Seconds 1

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# Start backend in a new window
Write-Host "[backend] Starting backend..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\backend'; Write-Host 'FlashBet Backend' -ForegroundColor Cyan; node index.js" -WindowStyle Normal

Start-Sleep -Seconds 3

# Start frontend in a new window
Write-Host "[frontend] Starting frontend..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\frontend'; Write-Host 'FlashBet Frontend' -ForegroundColor Cyan; npm run dev" -WindowStyle Normal

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  Both services starting..." -ForegroundColor Cyan
Write-Host ""
Write-Host "  Backend  -> ws://localhost:3001" -ForegroundColor White
Write-Host "  Frontend -> http://localhost:3000" -ForegroundColor White
Write-Host ""
Write-Host "  Opening browser in 12 seconds..." -ForegroundColor Yellow
Write-Host "======================================" -ForegroundColor Cyan

Start-Sleep -Seconds 12

Start-Process "http://localhost:3000"
Write-Host ""
Write-Host "[done] Browser opened. Connect a wallet (NOT the oracle wallet)" -ForegroundColor Green
Write-Host "       Oracle wallet: 0x01CB1c38BB49E4392Ba160d414887Cae99794575" -ForegroundColor Red
Write-Host "       Use any OTHER MetaMask account to place bets." -ForegroundColor Green
Write-Host ""
