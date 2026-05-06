$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "============================================" -ForegroundColor Cyan
Write-Host " Enterprise AI Advisor - Development Startup" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

$backendPath = Join-Path $root "backend"
$frontendPath = Join-Path $root "frontend"

Write-Host "[1/3] Starting backend (FastAPI on port 8000)..." -ForegroundColor Green
Start-Process powershell -ArgumentList @(
  "-NoExit", "-Command",
  "Set-Location '$backendPath'; if (Test-Path '.venv\Scripts\Activate.ps1') { .\.venv\Scripts\Activate.ps1 } elseif (Test-Path 'venv\Scripts\Activate.ps1') { .\venv\Scripts\Activate.ps1 }; python -m uvicorn server:app --reload --host 0.0.0.0 --port 8000"
) -WindowStyle Hidden

Write-Host "[2/3] Waiting 3 seconds for backend to initialize..." -ForegroundColor Yellow
Start-Sleep -Seconds 3

Write-Host "[3/3] Starting frontend (React on port 3000)..." -ForegroundColor Green
Set-Location $frontendPath
npm start
