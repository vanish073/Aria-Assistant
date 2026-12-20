'use strict';
const { query } = require('../db/postgres');
const { writeAudit } = require('../middleware/audit');
const { completeJson, TRIAGE_MODEL } = require('../lib/groq');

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

const LABELS = ['urgent', 'meeting', 'action', 'info', 'newsletter', 'spam'];

/** The model does not always stick to the schema; coerce its reply to what the DB expects */
function normaliseTriage(raw) {
  const t = raw && typeof raw === 'object' ? raw : {};
  const label = String(t.label || '').toLowerCase().trim();
  const priority = Math.round(Number(t.priority));
  return {
    ...t,
    label: LABELS.includes(label) ? label : 'info',
    priority: priority >= 1 && priority <= 10 ? priority : 5,
    summary: typeof t.summary === 'string' ? t.summary : '',
    actions: Array.isArray(t.actions) ? t.actions.filter(a => typeof a === 'string') : []
  };
}

// Groq's base limits for the default model are 10 requests and 8K tokens a minute.
// The slot is shared by all concurrent batches.
const MIN_GAP_MS = parseInt(process.env.GROQ_TRIAGE_DELAY_MS || '8000');
let nextSlot = 0;
async function waitForSlot() {
  const now = Date.now();
  const slot = Math.max(now, nextSlot);
  nextSlot = slot + MIN_GAP_MS;
  if (slot > now) await new Promise(r => setTimeout(r, slot - now));
}

/**
 * Triage a single email (a row from the emails table) using Groq
 */
async function triageEmail({ subject, from_address: fromAddress, from_name: fromName, snippet, body_text: bodyText }) {
  const start = Date.now();

  const userMessage = `
From: ${fromName || fromAddress} <${fromAddress}>
Subject: ${subject || '(no subject)'}
---
${(bodyText || snippet || '').substring(0, 2000)}
`.trim();

  const completion = await completeJson({
    model: TRIAGE_MODEL,
    maxTokens: 1024,
    temperature: 0.1,             // Low temp = consistent JSON output
    messages: [
      { role: 'system', content: TRIAGE_SYSTEM_PROMPT },
      { role: 'user',   content: userMessage }
    ]
  });

  const latencyMs = Date.now() - start;
  // Strip markdown fences as a safety fallback
  const rawText = (completion.choices[0]?.message?.content || '{}')
    .replace(/```json|```/g, '')
    .trim();

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = { label: 'info', priority: 5, summary: 'Could not parse AI response', actions: [] };
  }

  return {
    ...normaliseTriage(parsed),
    aiModel: completion.model || TRIAGE_MODEL,
    tokensUsed: completion.usage?.total_tokens || 0,
    latencyMs
  };
}

/**
 * Batch triage emails for a user (called by BullMQ worker)
 */
async function batchTriageEmails(userId, emailIds = []) {
  const results = { processed: 0, failed: 0, tokensUsed: 0 };

  for (const emailId of emailIds) {
    try {
      const emailRes = await query(
        'SELECT * FROM emails WHERE id = $1 AND user_id = $2',
        [emailId, userId]
      );
      if (!emailRes.rows.length) continue;
      // Skip anything already triaged or archived since the job was queued
      if (emailRes.rows[0].status !== 'pending') continue;

      await waitForSlot();
      const triage = await triageEmail(emailRes.rows[0]);

      await query(
        `UPDATE emails SET
          triage_label = $1, triage_priority = $2, triage_summary = $3,
          triage_actions = $4, ai_model = $5, ai_tokens_used = $6,
          ai_latency_ms = $7, status = 'triaged', processed_at = NOW()
         WHERE id = $8`,
        [
          triage.label, triage.priority, triage.summary,
          JSON.stringify(triage.actions),
          triage.aiModel, triage.tokensUsed, triage.latencyMs,
          emailId
        ]
      );

      results.processed++;
      results.tokensUsed += triage.tokensUsed || 0;
    } catch (err) {
      console.error(`[Triage] Failed email ${emailId}:`, err.message);
      results.failed++;
      if (err.status === 429) break; // out of quota: the rest would fail too
    }
  }

  await writeAudit({
    userId,
    actor: 'agent:email-triage',
    action: 'BATCH_TRIAGE',
    resourceType: 'email',
    details: results
  });

  // Report the job as failed. The emails stay pending, so the next sync queues them again.
  if (results.failed) {
    throw new Error(`Triage stopped or failed: ${results.processed} of ${emailIds.length} emails done`);
  }
  return results;
}

module.exports = { triageEmail, batchTriageEmails };
