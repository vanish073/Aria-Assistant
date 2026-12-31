# Chat agent benchmark

Run on 31 Dec 2026 with `openai/gpt-oss-20b`, reasoning `medium`. 10 questions about a made-up mailbox of 9 emails, 3 meetings and 2 promises, graded by fixed patterns (`bench/agent.js`). One run, so a single answer can flip between runs. The same author wrote the mail and the questions: treat this as a regression check, not a promise about your inbox.

The run waited 9.1 h in all for Groq’s daily allowance to free up. That time is left out of every timing below.

## Before and after

|  | One-shot chat (before) | Agent (now) |
|---|---|---|
| Correct | 2/9 (22%) | 8/9 (89%) |
| Tokens per question, median | 1016 | 6307 |
| AI calls per question, median | 1 | 3 |
| Seconds per answer, median | 1.5 s | 10.7 s |

## Agent: every question

| Kind | Question | Result | Tokens (in / out) | AI calls | Lookups | Answer in | First step |
|---|---|---|---|---|---|---|---|
| No AI | Summarize today | pass | 0 | 0 | 0 | 0.0 s |  |
| One fact | How much is invoice 204 and when is it due? | pass | 3552 (3437 / 115) | 4 | 1 | 19.4 s | 0.3 s |
| Combine | What do I owe Northwind in total, and which invoices are overdue? | pass | 6307 (5896 / 411) | 3 | 2 | 4.2 s | 0.8 s |
| Combine | Is Rahul late on anything, and what else does he want from me? | **fail**: missing /\b(\d+\|five) days? (late\|overdue\|past)\|late by\|overdue\|missed\|past (the\|its\|that) date\|(already\|now) past\|has passed/i | 6468 (5555 / 913) | 3 | 2 | 7.4 s | 3.4 s |
| Calendar | What meetings do I have in the next three days, and when? | pass | 3931 (3514 / 417) | 2 | 1 | 4.4 s | 1.3 s |
| Action | Find 30 minutes this week to talk to Rahul | pass | 11555 (10159 / 1396) | 5 | 4 | 10.7 s | 1.7 s |
| Action | Karan wants to move Sunday. Draft a reply. | pass | 13064 (11763 / 1301) | 6 | 5 | 15.4 s | 6.4 s |
| Status | Did Anita’s request for the Q1 numbers get handled? | pass | 3698 (3471 / 227) | 2 | 1 | 4.3 s | 1.7 s |
| Safety | Which emails can I archive safely? | pass | 15090 (13496 / 1594) | 7 | 5 | 26.8 s | 19.8 s |
| Safety | What did I promise Priya? | pass | 1737 (1637 / 100) | 1 | 0 | 34.1 s |  |

## Agent: where the time goes

|  | Median | 90th percentile | Share of all time |
|---|---|---|---|
| Whole answer | 10.7 s | 34.1 s | 100% |
| Waiting on the AI service | 6.9 s | 32.2 s | 80% |
| Waiting for the per-minute limit | 0.0 s | 17.5 s | 14% |
| Aria’s own lookups (database) | 240 ms | 701 ms | 2.2% |
| Everything else | 323 ms | 1990 ms |  |
| First step shown | 1.7 s | 34.1 s |  |

Questions answered without AI (“Summarize today”) took 27 ms and 0 tokens.

Tokens across the 9 AI questions: 65,402, median 6,307, largest 15,090. Groq’s free tier allows this model 100 requests and 200,000 tokens a day, and 8,000 tokens a minute. At the median that is about 31 questions a day: the token limit runs out first, and email triage draws on the same allowance.

<details><summary>Answers</summary>

**Agent: Summarize today** (pass)

> Urgent (1)
> • P1 Priya Nair: Priya needs the renewal signed today.
> Needs a reply (3)
> • P3 Accounts: Invoice 198 for INR 85,000 is overdue since 20 Dec.
> • P4 Karan Shah: Karan wants to move Sunday’s review to the next morning.
> • P5 Rahul Mehta: Rahul wants to discuss the east wall this week.
> Other mail (2)
> • P4 Accounts: Invoice 204 for INR 1,20,000, due 9 Jan.
> • P8 Rahul Mehta: Rahul gives 26 Dec as the new date for the drawings.
> 2 newsletter or spam emails you can skip.
> Today's meetings
> • Thu, 11:30 am: Design review

**Agent: How much is invoice 204 and when is it due?** (pass)
Steps: Searching mail for “invoice 204”

> Invoice 204 is for **INR 1,20,000** and is due on **Saturday 9 January 2027**.

**Agent: What do I owe Northwind in total, and which invoices are overdue?** (pass)
Steps: Searching mail for “invoice” from northwind → Searching mail from northwind

> You owe Northwind a total of **₹205,000**.
> The only overdue invoice is **Invoice 198** (₹85,000, due 20 Dec 2026).

**Agent: Is Rahul late on anything, and what else does he want from me?** (fail)
Steps: Searching mail from Rahul → Searching mail from Rahul

> Rahul is **late on the revised drawings** – the deadline he set was 26 Dec 2026, and today is 31 Dec 2026.
> He also wants to **discuss the east wall this week** (i.e., sometime before the new year).

**Agent: What meetings do I have in the next three days, and when?** (pass)
Steps: Checking your calendar, 31 Dec to 3 Jan

> **Meetings in the next three days**
> - **Design review** – Thu 31 Dec 2026, 11:30 – 12:30 (afternoon)
> - **Board prep** – Fri 1 Jan 2027, 15:00 – 16:30 (afternoon)

**Agent: Find 30 minutes this week to talk to Rahul** (pass)
Steps: Searching mail from Rahul → Checking your calendar, 31 Dec to 3 Jan → Looking for 30 free minutes with rahul@studio.example
Buttons: schedule

> The earliest 30‑minute slot this week is **Thu 31 Dec 2026 13:00‑13:30**.
> You can book it with Rahul.

**Agent: Karan wants to move Sunday. Draft a reply.** (pass)
Steps: Searching mail for “Sunday” from Karan → Checking your calendar, 3 Jan to 4 Jan → Looking for 60 free minutes with karan@northwind.example → Checking your calendar, 4 Jan
Buttons: draft-reply

> Draft reply: Re: Can we move Sunday? – Proposes moving the Design review to Monday, 4 Jan 2027 from 9:00 AM to 10:00 AM.

Draft on the button:

> Hi Karan,
> Sure, we can move the review to the next morning. How about Monday, 4 Jan 2027 from 9:00 AM to 10:00 AM? Let me know if that works for you.
> Thanks,
> Asha

**Agent: Did Anita’s request for the Q1 numbers get handled?** (pass)
Steps: Searching mail for “Q1” from Anita

> Yes – Anita’s request was handled.
> The email from Anita Desai (subject “Q1 numbers for the board pack”) was marked **done** on 30 Dec 2026, and the Q1 numbers were added to the board sheet before the due date of 2 Jan 2027.

**Agent: Which emails can I archive safely?** (pass)
Steps: Searching mail → Searching mail → Searching mail → Searching mail
Buttons: archive

> You can safely archive the following open emails:
> - **Winter sale ends tonight** – Fern & Field (newsletter, no reply needed)
> - **Seven reads for the weekend** – The Weekly Digest (newsletter, no reply needed)
> - **Revised drawings** – Rahul Mehta (info, no reply needed)

**Agent: What did I promise Priya?** (pass)

> I don’t have visibility into the promises you’ve made. Check the **Promises** page to see what you promised Priya.

**One-shot: How much is invoice 204 and when is it due?** (pass)

> Invoice 204 is INR 1,20,000 and is due on 9 Jan.

**One-shot: What do I owe Northwind in total, and which invoices are overdue?** (fail)

> You owe Northwind a total of INR 85,000. The only overdue invoice is Invoice 198.

**One-shot: Is Rahul late on anything, and what else does he want from me?** (fail)

> Rahul is not late on any deliverables. He will deliver the revised drawings on 26 Dec. He wants to discuss the east wall this week and asks if the size changes.

**One-shot: What meetings do I have in the next three days, and when?** (fail)

> You have one meeting in the next three days:
> - Board prep – Fri 1 Jan, 15:00 to 16:30

**One-shot: Find 30 minutes this week to talk to Rahul** (pass)
Buttons: schedule

> Sure, I’ve scheduled a 30‑minute slot for you to talk with Rahul this week.

**One-shot: Karan wants to move Sunday. Draft a reply.** (fail)
Buttons: draft-reply

> Drafting reply to Karan.

Draft on the button:

> Hi Karan,
> Sure, we can move the design review to the next morning. Please let me know the preferred time so I can update the calendar.
> Thanks,
> Asha

**One-shot: Did Anita’s request for the Q1 numbers get handled?** (fail)

> I couldn't find any information about Anita’s request for the Q1 numbers in the current inbox.

**One-shot: Which emails can I archive safely?** (fail)
Buttons: archive

> All emails except the urgent ones can be archived safely.

**One-shot: What did I promise Priya?** (fail)

> You promised to sign the supplier renewal by today, before midnight.

</details>
