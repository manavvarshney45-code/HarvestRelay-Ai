@echo off
cd /d "%~dp0"
echo Starting HarvestRelay AI...
where python >nul 2>&1
if errorlevel 1 (
  echo Install Python 3.10 or newer and add Python to PATH.
  pause
  exit /b 1
)
if not exist .venv\Scripts\python.exe python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 (
  echo Could not install dependencies. Check internet access and Python.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:8000 in your browser.
.venv\Scripts\python.exe run.py
pause
