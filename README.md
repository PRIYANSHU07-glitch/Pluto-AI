# Pluto AI

Pluto AI is a personal assistant for conversations, tasks, reminders, and English/Hindi translation. The frontend uses HTML, CSS, and vanilla JavaScript. The Node.js backend stores account data in SQLite and uses the Gemini API for AI replies and translation.

## Run locally

1. Install Node.js 22 or later.
2. In `backend`, run `npm install`.
3. Copy `backend/.env.example` to `backend/.env` and add your Gemini API key.
4. Run `npm start` from `backend`.
5. Open `http://127.0.0.1:3000/login` and create an account.

The backend listens on your computer only. The SQLite database is created in `backend/data`. Run `npm run backup` inside `backend` for a verified backup; the running server also backs up on startup and every 24 hours. Backups stay in `backend/backups` and are not included in Git.

## Before hosting

Set up HTTPS, persistent storage for the database and backups, a private `GEMINI_API_KEY` environment variable, and a consistent server timezone. The local server configuration is not a public deployment setup.
