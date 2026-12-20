'use strict';
/** The prompts ARIA used before batching and retrieval, copied unchanged as the point of comparison */

const TRIAGE_SYSTEM_PROMPT = `You are ARIA, an AI executive assistant specializing in email triage.
Analyze each email and return ONLY valid JSON with this exact structure:
{
  "label": "urgent|meeting|action|info|newsletter|spam",
  "priority": <integer 1-10, 1=highest>,
  "summary": "<one sentence summary>",
  "actions": ["<action1>", "<action2>"],
  "meeting_requested": <true|false>,
  "requires_response": <true|false>,
  "sentiment": "positive|neutral|negative|urgent"
}
No markdown, no explanation, only the JSON object.`;

function triageMessages({ subject, from_address: fromAddress, from_name: fromName, snippet, body_text: bodyText }) {
  const userMessage = `
From: ${fromName || fromAddress} <${fromAddress}>
Subject: ${subject || '(no subject)'}
---
${(bodyText || snippet || '').substring(0, 2000)}
`.trim();
  return [{ role: 'system', content: TRIAGE_SYSTEM_PROMPT }, { role: 'user', content: userMessage }];
}

function formatEmails(emails) {
  if (!emails.length) return 'No emails loaded yet.';
  return emails.map((e, i) => {
    const time = e.received_at ? new Date(e.received_at).toLocaleString() : 'unknown';
    const actions = (e.triage_actions || []).join(', ') || 'none'; // JSONB: already parsed by pg
    return `${i + 1}. ID: ${e.id} | FROM: ${e.from_name || e.from_address} | SUBJECT: ${e.subject || '(no subject)'} | LABEL: ${e.triage_label || 'pending'} | PRIORITY: ${e.triage_priority || '?'}/10 | SUMMARY: ${e.triage_summary || e.snippet || 'not triaged'} | ACTIONS: ${actions} | TIME: ${time}`;
  }).join('\n');
}

function formatCalendar(events) {
  if (!events.length) return 'No upcoming events in the next 7 days.';
  return events.map((e, i) => {
    const start = new Date(e.start_time).toLocaleString();
    const attendees = Array.isArray(e.attendees) ? e.attendees.length : 0;
    return `${i + 1}. TITLE: ${e.title} | TIME: ${start} | ATTENDEES: ${attendees} | STATUS: ${e.status}${e.ai_scheduled ? ' | AI-SCHEDULED' : ''}`;
  }).join('\n');
}

function formatActivity(audit) {
  if (!audit.length) return 'No recent activity.';
  return audit.map(a => `- ${new Date(a.created_at).toLocaleString()}: ${a.actor} ${a.action}`).join('\n');
}

function chatMessages({ ctx, userName, message, now, greeting = 'morning' }) {
  ctx = { ...ctx, emails: ctx.emails.slice(0, 30) };
  const systemPrompt = `You are ARIA, an AI executive assistant. You are concise, professional, and actionable.

CURRENT TIME: ${now}
USER: ${userName} (good ${greeting})

=== INBOX (${ctx.stats.total_emails || 0} total) ===
Urgent: ${ctx.stats.urgent || 0} | Meeting requests: ${ctx.stats.meeting_requests || 0} | Pending triage: ${ctx.stats.pending || 0} | Triaged: ${ctx.stats.triaged || 0}

EMAILS:
${formatEmails(ctx.emails)}

=== CALENDAR (next 7 days) ===
${formatCalendar(ctx.events)}

=== RECENT ACTIVITY ===
${formatActivity(ctx.audit)}

=== INSTRUCTIONS ===
- Be concise. Use bullet points for lists. 
- For counts/summaries, lead with the number.
- When the user asks to draft a reply, write a complete professional email.
- When suggesting actions, be specific (e.g. "Archive the 3 newsletters from X, Y, Z").
- Respond in plain text only. No markdown headers. No asterisks for bold.
- Always return valid JSON in this exact format:
{
  "reply": "your response text here",
  "actions": []
}

Actions (only include when genuinely useful; "ids" must be ID values copied from the EMAILS list):
- { "type": "archive", "label": "Archive newsletters", "ids": ["email_id"] }
- { "type": "draft-reply", "label": "Draft reply to X", "subject": "Re: ...", "body": "..." }
- { "type": "schedule", "label": "Schedule meeting", "title": "...", "time": "..." }
- { "type": "mark-urgent", "label": "Mark as urgent", "ids": ["email_id"] }

Keep actions array empty [] if no action is clearly warranted.`;
  return [{ role: 'system', content: systemPrompt }, { role: 'user', content: message }];
}

module.exports = { triageMessages, chatMessages };
