# Practise with Margaret
Needs Python 3.10+, Node 18+, a Gemini API key (aistudio.google.com) and Chrome or Edge.

## Run
1. Windows: double-click `start.bat`. macOS/Linux: `./start.sh`.
2. On first run, paste your key into `backend/.env` (GEMINI_API_KEY=...).
3. Open http://localhost:8000. The page should say "Gemini is connected."

Sessions and reports are saved in `backend/sessions.db` on your computer.

## 3-minute demo video
- 0:00 What it is; start a session (Margaret speaks).
- 0:20 Rushed: "Come on, shower now, I haven't got all day." Meter drops.
- 0:50 Patient: "I'm sorry, Margaret. Are you feeling cold? Would a warm towel help?" Meter rises.
- 1:30 Offer a choice, then refer back to something said earlier (memory).
- 2:00 Get feedback.
- 2:30 New session: "I can't cope with this, please stop the exercise." She steps out of character.

Never commit backend/.env.
