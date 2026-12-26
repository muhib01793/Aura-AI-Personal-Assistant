# AI Personal Assistant — Aura

A professional full-stack starter for a personal AI assistant with text chat, browser-based voice input/output, persistent conversation history, and a dark responsive dashboard.

## Stack
- Frontend: Next.js App Router, React, TypeScript, CSS, Lucide React
- Backend: Python 3.11+, FastAPI, SQLAlchemy 2, Pydantic
- AI: Google Gemini via the official `google-genai` SDK
- Database: PostgreSQL (SQLite can be used for quick local testing)
- Voice: Browser SpeechRecognition + SpeechSynthesis APIs

## Requirements
- Node.js 20+
- Python 3.11+
- PostgreSQL 15+ (optional for SQLite development)
- Gemini API key from Google AI Studio

## 1. Backend setup (Windows CMD)
```bat
cd backend
py -3.11 -m venv .venv
.venv\Scripts\activate
python -m pip install --upgrade pip
pip install -r requirements.txt
copy .env.example .env
```
Edit `backend\.env` and set `GEMINI_API_KEY`. For PostgreSQL, set `DATABASE_URL` to your database connection string. To start quickly without PostgreSQL, keep the SQLite URL shown in `.env.example`.

```bat
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
API docs: http://127.0.0.1:8000/docs

## 2. Frontend setup (second CMD window)
```bat
cd frontend
npm install
copy .env.example .env.local
npm run dev
```
Open http://localhost:3000.

## Features currently implemented
- Text chat connected to Gemini
- Conversation persistence in SQL database
- Conversation history list
- Rename and delete conversations
- Browser voice input where supported
- Browser text-to-speech playback
- Responsive dark dashboard
- Health endpoint and environment-based configuration

## Important
- Voice is browser-based, not continuous real-time streaming.
- Document upload/RAG, authentication, long-term semantic memory, multi-agent workflows, and background automation are not implemented in this starter. They are listed as future milestones rather than presented as working features.
- Never commit `.env`, API keys, database passwords, or user data.
