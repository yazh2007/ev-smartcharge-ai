@echo off
title EV SmartCharge AI - Smart City EV Analytics Server
echo ============================================================
echo   EV SmartCharge AI - Starting Backend, ML & Frontend
echo   URL: http://127.0.0.1:8000
echo ============================================================
cd /d "%~dp0"
if exist "venv\Scripts\python.exe" (
    venv\Scripts\python.exe run.py
) else (
    python run.py
)
pause
