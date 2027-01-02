# Aria

Fits your email into your day. Aria reads your Gmail and Google Calendar, works out what needs you, and places it in the
gaps between meetings. Built with Node.js, PostgreSQL, Redis and Groq, with a React web app.

---

## What it does

- **Fit my day:** plans emails around your meetings, or picks the most important ones that fit in the minutes you have
- **Promises:** lists what you owe people and what they owe you, in the words it was promised
- **Teach Aria:** say an email should rank higher or lower, see which others would move, then apply or undo
- Light and dark themes: follows your device until you pick one
- Connects to your Gmail and Google Calendar via OAuth
- Triages emails: label, one-line summary, next steps, and a priority from P1 to P10 with the reasons shown
- Finds meeting slots that are free in your Google Calendar, and books one only after you confirm
- Chatbot that answers questions about your inbox and summarizes any email in one click
- Keeps working on rules alone when the AI quota runs out
- Runs a background job queue (BullMQ) for async processing

---

## Tech stack

| | Local | Production |
|---|---|---|
| Web app | React, TypeScript, Tailwind CSS, shadcn/ui (built by Vite) | Served by the app server |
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
npm run dev              # http://localhost:3000, rebuilds the web app as you edit
```

The server sends the built web app from `dist/`. For production, run `npm run build` first (Railway does this itself,
see `railway.toml`).

## The web app

`web/` holds two pages: the landing page for visitors (`web/src/landing`, turned into plain HTML at build time so it
shows before JavaScript loads) and the app for signed-in users (`web/src/app.tsx`).

- `web/src/styles.css`: every colour, size, radius and shadow, for light and dark. Change the look here, not in components.
- `web/src/components/ui`: shadcn/ui components, restyled for Aria
- `web/src/components/ribbon.tsx`: the day drawn to scale, used on Today, Calendar and the landing page
- `web/src/features`: one file per page, plus booking, Ask Aria and sync
- `web/src/lib/queries.ts`: every API call. Actions refresh what they affect and offer Undo

In the inbox, J and K move between emails, E marks one done, A archives it and B finds a meeting time.
Ctrl K (⌘K on a Mac) opens Ask Aria.

For a hosted database, load the schema once with `psql "$DATABASE_URL" -f config/init.sql`.

## How it decides

- **Priority** (`src/agents/priority.js`): the AI says what an email is; a points system decides how much it matters.
  Points come from the label, whether it needs a reply, its deadline, and whether you were only copied in, starred it,
  or got it from a mailing list. Deadlines are re-scored on every sync, so emails rise as they get closer.
- **Fit my day** (`src/services/planner.js`): minutes are estimated from an email's length and what it asks for. The most
  important tasks are placed first, in sittings of at most 45 minutes, in working hours. No AI call.
- **Promises** (`src/agents/promises.js`): rules look for clear first-person commitments ("I'll send it by Friday"), so some
  are missed. Sent mail from the last 30 days is checked on your server and never sent to the AI. Only the sentence, who it
  was to, the subject and message IDs are stored.
- **Teach Aria** (`src/services/teachService.js`): each correction adds or removes points for a sender, a company or a kind
  of mail. 10 points is one priority level.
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
npm run typecheck    # the web app's types
npm run bench        # free, no keys: writes bench/RESULTS.md
npm run bench:live   # needs GROQ_API_KEY, uses about 17 requests: writes bench/RESULTS-LIVE.md
npm run bench:agent  # needs GROQ_API_KEY and DATABASE_URL, uses about 40 requests: writes bench/RESULTS-AGENT.md
```

Token savings and scheduler checks are in [bench/RESULTS.md](bench/RESULTS.md). The emails are made up, so treat the
accuracy figures as a regression check, not a promise about your inbox.

`bench:agent` asks the chat agent and the older one-shot chat the same ten questions about a made-up mailbox, grades
both, and splits each answer's time into the AI service, Aria's own lookups and rate-limit waits. It adds a temporary
user to the database and deletes it at the end. Results: [bench/RESULTS-AGENT.md](bench/RESULTS-AGENT.md).

What the numbers say so far:

| | Result |
|---|---|
| Unit tests | 60, all passing; 70% of lines covered (agent 98%, planner 95%, priority, promises and scheduler 100%) |
| Old one-shot chat | 2 to 4 of 9 questions right across six runs, about 1,000 tokens and 1 s each |
| Chat agent | 9 of 9 right in the latest run, but 5 to 9 across six runs of earlier and current versions; 1 to 8 AI calls and about 2,000 to 13,000 tokens a question; median answer 5 s, and up to 50 s when it has to wait for Groq's per-minute limit |
| Quick questions such as “Summarize today” | Answered without AI: 0 tokens, under 0.5 s |
| Landing page | 189 kB to load (95 kB script, 72 kB font); main content shown in 0.8 s on a throttled phone; layout shift 0.04 |
| Day plan endpoint | About 16 ms one request at a time, about 100 ms with 10 at once (on a busy machine, so an upper bound) |

Scores swing between runs, and fixed patterns miss things: in the latest run a draft marked right called the following
Tuesday "tomorrow" (since fixed, and covered by unit tests only). The questions were also used to find and fix faults, so
expect less on your own mail. Check anything that matters against the email itself.

On Groq's free tier (100 requests and 200,000 tokens a day) that is roughly 30 agent questions a day, shared with email
triage.

---

### Groq limits

The default model is `openai/gpt-oss-20b`. Groq's docs list base limits for it of 10 requests a minute
and 100 a day (check yours at https://console.groq.com/settings/limits). Triage is paced to fit, so a large
inbox can take more than a day. Emails over the limit stay pending and are retried on later syncs.
If your limits are higher, lower `GROQ_TRIAGE_DELAY_MS`.
