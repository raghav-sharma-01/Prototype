@echo off
cd /d "%~dp0"
if not exist backend\.env (copy backend\.env.example backend\.env & echo Paste your Gemini key, save, then close Notepad. & notepad backend\.env)
cd frontend
call npm install && call npm run build || (pause & exit /b 1)
cd ..\backend
if not exist .venv python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt || (pause & exit /b 1)
start "" http://localhost:8000
.venv\Scripts\python -m uvicorn main:app --port 8000
pause
