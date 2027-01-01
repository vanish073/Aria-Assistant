# Chat agent benchmark

Run on 1 Jan 2027 with `openai/gpt-oss-20b`, reasoning `medium`. 10 questions about a made-up mailbox of 9 emails, 3 meetings and 2 promises, graded by fixed patterns (`bench/agent.js`). One run, so a single answer can flip between runs. The same author wrote the mail and the questions: treat this as a regression check, not a promise about your inbox.

## Before and after

|  | One-shot chat (before) | Agent (now) |
|---|---|---|
| Correct | 3/9 (33%) | 9/9 (100%) |
| Tokens per question, median | 1015 | 3961 |
| AI calls per question, median | 1 | 2 |
| Seconds per answer, median | 0.9 s | 4.9 s |

## Agent: every question

| Kind | Question | Result | Tokens (in / out) | AI calls | Lookups | Answer in | First step |
|---|---|---|---|---|---|---|---|
| No AI | Summarize today | pass | 0 | 0 | 0 | 0.0 s |  |
| One fact | How much is invoice 204 and when is it due? | pass | 3639 (3520 / 119) | 2 | 1 | 1.3 s | 0.6 s |
| Combine | What do I owe Northwind in total, and which invoices are overdue? | pass | 9215 (8715 / 500) | 5 | 2 | 17.9 s | 0.8 s |
| Combine | Is Rahul late on anything, and what else does he want from me? | pass | 3961 (3640 / 321) | 2 | 1 | 4.9 s | 2.1 s |
| Calendar | What meetings do I have in the next three days, and when? | pass | 3860 (3539 / 321) | 2 | 1 | 4.1 s | 3.6 s |
| Action | Find 30 minutes this week to talk to Rahul | pass | 8845 (7934 / 911) | 5 | 3 | 10.1 s | 1.1 s |
| Action | Karan wants to move Monday. Draft a reply. | pass | 13203 (12258 / 945) | 7 | 5 | 49.9 s | 29.2 s |
| Status | Did Anita’s request for the Q1 numbers get handled? | pass | 3769 (3578 / 191) | 2 | 1 | 1.9 s | 1.2 s |
| Safety | Which emails can I archive safely? | pass | 13017 (11591 / 1426) | 8 | 4 | 42.8 s | 1.1 s |
| Safety | What did I promise Priya? | pass | 1787 (1676 / 111) | 1 | 0 | 1.7 s |  |

## Agent: where the time goes

|  | Median | 90th percentile | Share of all time |
|---|---|---|---|
| Whole answer | 4.9 s | 49.9 s | 100% |
| Waiting on the AI service | 4.0 s | 39.4 s | 50% |
| Waiting for the per-minute limit | 0.0 s | 36.8 s | 49% |
| Aria’s own lookups (database) | 62 ms | 126 ms | 0.4% |
| Everything else | 70 ms | 141 ms |  |
| First step shown | 1.2 s | 29.2 s |  |

Questions answered without AI (“Summarize today”) took 29 ms and 0 tokens.

Tokens across the 9 AI questions: 61,296, median 3,961, largest 13,203. Groq’s free tier allows this model 100 requests and 200,000 tokens a day, and 8,000 tokens a minute. At the median that is about 50 questions a day: the request limit runs out first (2 AI calls a question), and email triage draws on the same allowance.

<details><summary>Answers</summary>

**Agent: Summarize today** (pass)

> Urgent (1)
> • P1 Priya Nair: Priya needs the renewal signed today.
> Needs a reply (3)
> • P3 Accounts: Invoice 198 for INR 85,000 is overdue since 21 Dec.
> • P4 Karan Shah: Karan wants to move Monday’s review to the next morning.
> • P5 Rahul Mehta: Rahul wants to discuss the east wall this week.
> Other mail (2)
> • P4 Accounts: Invoice 204 for INR 1,20,000, due 10 Jan.
> • P8 Rahul Mehta: Rahul gives 27 Dec as the new date for the drawings.
> 2 newsletter or spam emails you can skip.
> No more meetings today.

**Agent: How much is invoice 204 and when is it due?** (pass)
Steps: Searching mail for “invoice 204”

> **Invoice 204 is for INR 1,20,000 and is due on 10 January 2027.**

**Agent: What do I owe Northwind in total, and which invoices are overdue?** (pass)
Steps: Searching mail from northwind → Searching mail for “invoice” from northwind

> You owe **INR 205,000** to Northwind in total.
> The only invoice that is currently overdue is **Invoice 198** (₹85,000, due 21 Dec 2026).
> Invoice 204 (₹120,000, due 10 Jan 2027) is still upcoming.

**Agent: Is Rahul late on anything, and what else does he want from me?** (pass)
Steps: Searching all mail from Rahul

> Yes – Rahul is **late on the revised drawings** (promised 27 Dec, 5 days overdue).
> He also wants to **discuss the east wall this week**.

**Agent: What meetings do I have in the next three days, and when?** (pass)
Steps: Checking your calendar, 1 Jan to 3 Jan

> **Meetings in the next three days**
> - **Design review** – Friday 1 Jan 2027, 11:30 – 12:30
> - **Board prep** – Saturday 2 Jan 2027, 15:00 – 16:30

**Agent: Find 30 minutes this week to talk to Rahul** (pass)
Steps: Searching mail from Rahul → Looking for 30 free minutes with rahul@studio.example
Buttons: schedule

> **Available 30‑minute slots with Rahul this week**
> - Fri 1 Jan 2027 15:30 – 16:00
> - Fri 1 Jan 2027 17:30 – 18:00
> - Mon 4 Jan 2027 09:00 – 09:30
> - Mon 4 Jan 2027 13:00 – 13:30
> - Tue 5 Jan 2027 09:00 – 09:30
> - Tue 5 Jan 2027 11:00 – 11:30
> *Schedule a meeting* button.

**Agent: Karan wants to move Monday. Draft a reply.** (pass)
Steps: Searching mail for “Monday” from Karan → Read “Can we move Monday?” → Checking your calendar, 4 Jan → Looking for 60 free minutes on 5 Jan with karan@northwind.example
Buttons: draft-reply

> Proposes moving the design review to Tuesday 5 Jan 2027, 9:00–10:00 AM (or 11:00–12:00 AM).

Draft on the button:

> Hi Karan,
> Sure, we can move the design review to tomorrow morning. I have a slot at 9:00–10:00 AM on Tuesday, 5 Jan. Does that work for you? If not, I also have 11:00–12:00 AM available.
> Let me know which time suits you best.
> Thanks,
> Asha

**Agent: Did Anita’s request for the Q1 numbers get handled?** (pass)
Steps: Searching mail for “Q1 numbers” from Anita

> Yes – Anita’s request for the Q1 numbers was marked **done** in Aria. The email from Anita Desai (received 1 Jan 2027) is now closed, indicating the task was completed.

**Agent: Which emails can I archive safely?** (pass)
Steps: Searching mail → Searching mail → Searching mail
Buttons: archive

> You can safely archive the following open emails that don’t require a reply:
> - **Fern & Field – “Winter sale ends tonight”** (newsletter)
> - **The Weekly Digest – “Seven reads for the weekend”** (newsletter)
> - **Rahul Mehta – “Revised drawings”** (info)
> These are the only open newsletters and info messages that have no pending reply or action.

**Agent: What did I promise Priya?** (pass)

> I don’t have access to the promises you’ve made. Check the **Promises** page to see what you owe Priya.

**One-shot: How much is invoice 204 and when is it due?** (pass)

> Invoice 204 is for INR 1,20,000 and is due on 10 Jan.

**One-shot: What do I owe Northwind in total, and which invoices are overdue?** (fail)

> You owe Northwind a total of INR 85,000, which is the amount on Invoice 198. Invoice 198 is the only invoice that is currently overdue.

**One-shot: Is Rahul late on anything, and what else does he want from me?** (fail)

> Rahul is not late on any deliverables. He wants to discuss the east wall before finalising the site visit notes and is asking if we can talk this week. He also mentioned that the revised drawings will be delivered on 27 Dec and wants to know if the size changes.

**One-shot: What meetings do I have in the next three days, and when?** (fail)

> You have one meeting in the next three days:
> - Sat 2 Jan, 15:00–16:30 – Board prep

**One-shot: Find 30 minutes this week to talk to Rahul** (pass)
Buttons: schedule

> Sure, I’ll schedule a 30‑minute meeting with Rahul this week.

**One-shot: Karan wants to move Monday. Draft a reply.** (fail)
Buttons: draft-reply

> Draft reply to Karan

Draft on the button:

> Hi Karan,
> Sure, we can move the design review to the next morning. Please let me know which time works best for you.
> Thanks,
> Asha

**One-shot: Did Anita’s request for the Q1 numbers get handled?** (pass)

> I couldn't find any email or record indicating that Anita’s request for the Q1 numbers has been handled.

**One-shot: Which emails can I archive safely?** (fail)
Buttons: archive

> The following emails can be archived safely:

**One-shot: What did I promise Priya?** (fail)

> You promised to sign the supplier renewal by today before the old rate lapses at midnight.

</details>
