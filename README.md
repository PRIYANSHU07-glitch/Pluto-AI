# Pluto AI

Pluto AI is a personal assistant for conversations, tasks, reminders, and English/Hindi translation. The frontend uses HTML, CSS, and vanilla JavaScript. The Node.js backend stores account data in SQLite and uses the Gemini API for AI replies and translation.

## Run locally

1. Install Node.js 22 or later.
2. In `backend`, run `npm install`.
3. Copy `backend/.env.example` to `backend/.env` and add your Gemini API key.
4. Run `npm start` from `backend`.
5. Open `http://127.0.0.1:3000/login` and create an account.

The backend listens on your computer only. The SQLite database is created in `backend/data`. Run `npm run backup` inside `backend` for a verified backup; the running server also backs up on startup and every 24 hours. Backups stay in `backend/backups` and are not included in Git.

## Railway

Deploy the repository as a Node service with the repository root set to `/`. Use `npm install --prefix backend` for the build command and `node --experimental-sqlite backend/server.js` for the start command. Attach a persistent volume mounted at `/data` and set these service variables:

```text
HOST=0.0.0.0
TRUST_PROXY=1
PLUTO_DATABASE_PATH=/data/pluto.sqlite
PLUTO_BACKUP_DIR=/data/backups
GEMINI_API_KEY=<your private key>
```

Railway supplies `PORT` and HTTPS. Keep the API key in Railway Variables, never in Git. Visiting the service URL opens `/login`; a successful sign-in opens `/workspace`.

## Before public launch

Confirm persistent storage, the server timezone for scheduled reminders, and a backup copy outside the server volume. Test login, tasks, reminders, and Gemini on the hosted URL before sharing it.
