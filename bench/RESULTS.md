# ARIA benchmark

38 made-up emails with hand-written answers (`bench/dataset.js`). The same author wrote the rules and the emails, so expect lower accuracy on real mail. Input tokens are counted with the o200k_harmony tokenizer.

## Triage: tokens sent

| Version | Requests | Input tokens | Per email | Change | Emails a day at 100 requests |
|---|---|---|---|---|---|
| Before: one request per email | 38 | 8610 | 227 |  | 100 |
| + strip quotes, signatures, links | 38 | 6939 | 183 | 19% less | 100 |
| + rules handle obvious newsletters | 32 | 5843 | 154 | 32% less | 118 |
| **Now: + 5 emails per request** | 7 | 3244 | 85 | **62% less** | 542 |

## Chatbot: average input tokens per question

| Question type | Before | Now | Change |
|---|---|---|---|
| Quick buttons (summary, urgent, meetings, priorities, status) | 3258 | 0 | 100% less |
| Typed questions (10 samples) | 3263 | 975 | 70% less |

## Priority from rules alone (no AI, 0 tokens)

| Measure | Result |
|---|---|
| Correct label | 32/38 (84%) |
| Important emails ranked P1-P4 | 11/13 (85%) |
| Unimportant emails kept out of P1-P4 | 22/25 (88%) |
| Deadlines found | 5/7 (71%) |

<details><summary>Mistakes</summary>

| Email | Expected | Got |
|---|---|---|
| Contract lapses tonight | urgent, important | action, P1 |
| Please call us back today | urgent, important | meeting, P6 |
| Customer data exposed in public bucket | urgent, important | info, P8 |
| Feedback on onboarding doc | action, not important | action, P4 |
| Catch up next month | meeting, not important | meeting, P4 |
| Mailbox full - verify now | spam, not important | info, P8 |
| Rank #1 on Google guaranteed | spam, not important | info, P8 |
| Account notice | spam, not important | urgent, P3 |

</details>

## Scheduling: random calendars checked by brute force

| Measure | Result |
|---|---|
| Calendars tested (5 timezones, whole year) | 10,000 |
| Slots offered | 37,697 |
| Slots that clashed, or fell outside working hours | 0 |
| Times it said "nothing free" when a slot existed | 0 |
| Correctly reported as fully booked | 1,008 |
| Average time per search | 0.17 ms |

AI accuracy, output tokens and response times are not included: they need `npm run bench:live`.
