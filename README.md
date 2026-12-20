# ARIA — AI Executive Assistant

AI-powered email triage and calendar management built with Node.js, PostgreSQL, Redis, and Groq.

---

## What it does

- Connects to your Gmail and Google Calendar via OAuth
- Automatically triages emails: labels, priority score, one-line summary, suggested actions
- Syncs calendar events and can schedule meetings via AI
- Runs a background job queue (BullMQ) for async processing
- Dashboard to view triaged emails and upcoming events

---

## Tech stack

| | Local | Production |
|---|---|---|
| App server | Node.js | Railway or Render |
| Database | Docker (PostgreSQL) | Neon |
| Queue / cache | Docker (Redis) | Upstash |
| AI | Groq API | Groq API |
| Auth | Google OAuth | Google OAuth |

---

## Run it locally

You need Node.js 18+, Docker, a [Groq API key](https://console.groq.com/keys) and a Google OAuth client
with the Gmail and Calendar APIs enabled. Add `http://localhost:3000/auth/google/callback` as an
authorised redirect URI on that client.

```bash
npm ci
cp .env.example .env     # then fill in the blanks
npm run docker:up        # PostgreSQL (schema loads on first start) and Redis
npm run dev              # http://localhost:3000
```

For a hosted database, load the schema once with `psql "$DATABASE_URL" -f config/init.sql`.

### Groq limits

The default model is `openai/gpt-oss-20b`. Groq's docs list base limits for it of 10 requests a minute
and 100 a day (check yours at https://console.groq.com/settings/limits). Triage is paced to fit, so a large
inbox can take more than a day. Emails over the limit stay pending and are retried on later syncs.
If your limits are higher, lower `GROQ_TRIAGE_DELAY_MS`.
