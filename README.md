# ARIA — AI Executive Assistant

AI-powered email triage and calendar management built with Node.js, PostgreSQL, Redis, and Groq.

---

## What it does

- Connects to your Gmail and Google Calendar via OAuth
- Triages emails: label, one-line summary, next steps, and a priority from P1 to P10 with the reasons shown
- Finds meeting slots that are free in your Google Calendar, and books one only after you confirm
- Chatbot that answers questions about your inbox and summarizes any email in one click
- Keeps working on rules alone when the AI quota runs out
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

## How it decides

- **Priority** (`src/agents/priority.js`): the AI says what an email is; a points system decides how much it matters.
  Points come from the label, whether it needs a reply, its deadline, and whether you were only copied in, starred it,
  or got it from a mailing list. Deadlines are re-scored on every sync, so emails rise as they get closer.
- **Scheduling** (`src/services/availability.js`): weekdays, 9:00 to 18:00 in your timezone, with 10 minutes free either
  side of other events. Attendees' calendars are included when Google lets you see them; otherwise the app says so.
- **Chatbot** (`src/services/copilotService.js`): the quick buttons are answered from stored triage results with no AI call.
  Other questions send only the matching emails, not the whole inbox.

Email text is untrusted: the chatbot can only act on emails you have, and can only invite people who have emailed you
or whose address you typed.

---

## Benchmarks

```bash
npm test             # unit tests
npm run bench        # free, no keys: writes bench/RESULTS.md
npm run bench:live   # needs GROQ_API_KEY, uses about 17 requests: writes bench/RESULTS-LIVE.md
```

Token savings and scheduler checks are in [bench/RESULTS.md](bench/RESULTS.md). The emails are made up, so treat the
accuracy figures as a regression check, not a promise about your inbox.

---

### Groq limits

The default model is `openai/gpt-oss-20b`. Groq's docs list base limits for it of 10 requests a minute
and 100 a day (check yours at https://console.groq.com/settings/limits). Triage is paced to fit, so a large
inbox can take more than a day. Emails over the limit stay pending and are retried on later syncs.
If your limits are higher, lower `GROQ_TRIAGE_DELAY_MS`.
