@echo off
echo ============================================
echo  Enterprise AI Advisor - Development Startup
echo ============================================
echo.

set ROOT=%~dp0

echo [1/2] Starting backend (FastAPI on port 8000)...
start "Enterprise AI - Backend" cmd /k "cd /d %ROOT%backend && if exist .venv\Scripts\activate.bat call .venv\Scripts\activate.bat & if exist venv\Scripts\activate.bat call venv\Scripts\activate.bat & python -m uvicorn server:app --reload --host 0.0.0.0 --port 8000"

echo [2/2] Waiting 3 seconds for backend to initialize...
timeout /t 3 /nobreak >nul

echo [3/3] Starting frontend (React on port 3000)...
cd /d %ROOT%frontend
npm start
