#!/bin/sh
set -e
cd "$(dirname "$0")"
[ -f backend/.env ] || { cp backend/.env.example backend/.env; echo "Paste your key into backend/.env, then run again."; exit 1; }
(cd frontend && npm install && npm run build)
cd backend
[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
echo "Open http://localhost:8000"
.venv/bin/uvicorn main:app --port 8000
