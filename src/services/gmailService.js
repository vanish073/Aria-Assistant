'use strict';
const { google } = require('googleapis');
const { getAuthenticatedClient } = require('../lib/googleAuth');
const { query } = require('../db/postgres');
const { emailQueue } = require('../jobs/queues');
const { htmlToText, cleanBody } = require('../lib/emailText');
const { extractSignals, ruleTriage, judgePriority } = require('../agents/priority');

/** Deadlines get closer: re-score emails that have one, so they rise as the date approaches */
async function refreshPriorities(userId) {
  const { rows } = await query(
    `SELECT id, triage_label, requires_response, deadline, signals, triage_priority
     FROM emails WHERE user_id = $1 AND deadline IS NOT NULL AND status <> 'archived'`,
    [userId]
  );
  for (const e of rows) {
    const { priority, reasons } = judgePriority({
      label: e.triage_label, requiresResponse: e.requires_response, deadline: e.deadline, signals: e.signals || {}
    });
    if (priority === e.triage_priority) continue;
    await query('UPDATE emails SET triage_priority = $1, priority_reasons = $2 WHERE id = $3',
      [priority, JSON.stringify(reasons), e.id]);
  }
}

/**
 * Fetch recent emails from Gmail and store in DB
 */
async function syncGmailInbox(userId, maxResults = 50) {
  const auth = await getAuthenticatedClient(userId);
  const gmail = google.gmail({ version: 'v1', auth });

  // Get list of recent messages
  const listRes = await gmail.users.messages.list({
    userId: 'me',
    maxResults,
    q: 'in:inbox -category:promotions -category:social'
  });

  const messages = listRes.data.messages || [];
  let newEmails = 0;
  const userEmail = (await query('SELECT email FROM users WHERE id = $1', [userId])).rows[0]?.email;

  for (const { id: msgId } of messages) {
    try {
      // Check if already stored
      const exists = await query(
        'SELECT id FROM emails WHERE gmail_message_id = $1',
        [msgId]
      );
      if (exists.rows.length) continue;

      // Fetch full message
      const msgRes = await gmail.users.messages.get({
        userId: 'me',
        id: msgId,
        format: 'full'
      });
      const msg = msgRes.data;
      const headers = msg.payload?.headers || [];

      const getHeader = (name) =>
        headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      const subject = getHeader('Subject');
      const from = getHeader('From');

      // Parse from header: "Name <email>"
      const fromMatch = from.match(/^(.*?)\s*<(.+?)>$/);
      const fromName = fromMatch ? fromMatch[1].replace(/"/g, '').trim() : from;
      const fromAddress = fromMatch ? fromMatch[2] : from;

      // Get body text
      let bodyText = '';
      let bodyHtml = '';
      const extractText = (part) => {
        if (part.mimeType === 'text/plain' && part.body?.data) {
          bodyText += Buffer.from(part.body.data, 'base64').toString('utf8');
        }
        if (part.mimeType === 'text/html' && part.body?.data) {
          bodyHtml += Buffer.from(part.body.data, 'base64').toString('utf8');
        }
        if (part.parts) part.parts.forEach(extractText);
      };
      if (msg.payload) extractText(msg.payload);
      if (!bodyText.trim()) bodyText = htmlToText(bodyHtml);

      // Gmail's own receive time; the Date header is sender-supplied and can be malformed
      const receivedAt = msg.internalDate ? new Date(Number(msg.internalDate)) : new Date();

      // Rule-based triage now; the AI refines it later unless the rules are sure
      const signals = extractSignals({ headers, labelIds: msg.labelIds, userEmail });
      const first = ruleTriage({ subject, text: cleanBody(bodyText) || msg.snippet || '', signals, receivedAt });

      const insertRes = await query(
        `INSERT INTO emails
          (user_id, gmail_message_id, gmail_thread_id, from_address, from_name,
           subject, snippet, body_text, received_at, status, signals,
           triage_label, triage_priority, priority_reasons, requires_response, deadline, ai_model, processed_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         ON CONFLICT (gmail_message_id) DO NOTHING
         RETURNING id`,
        [
          userId, msgId, msg.threadId,
          fromAddress, fromName, subject,
          msg.snippet || '', bodyText.substring(0, 10000),
          receivedAt, first.confident ? 'triaged' : 'pending', JSON.stringify(signals),
          first.label, first.priority, JSON.stringify(first.reasons), first.requiresResponse, first.deadline,
          first.confident ? 'rules' : null, first.confident ? new Date() : null
        ]
      );

      newEmails += insertRes.rows.length;
    } catch (err) {
      console.error(`[Gmail] Error fetching message ${msgId}:`, err.message);
    }
  }

  await refreshPriorities(userId);

  // Queue everything still pending, not just new mail, so emails that failed
  // earlier (e.g. Groq quota ran out) are picked up again.
  const pending = await query(
    `SELECT id FROM emails WHERE user_id = $1 AND status = 'pending'
     ORDER BY received_at DESC LIMIT $2`,
    [userId, maxResults]
  );
  if (pending.rows.length) {
    await emailQueue.add('triage_batch', {
      userId,
      emailIds: pending.rows.map(r => r.id)
    }, {
      // One batch per user at a time: BullMQ ignores an add whose jobId still exists.
      // Finished jobs are removed so the next sync can queue again, which is also the retry.
      jobId: `triage-${userId}`,
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: true
    });
  }

  return { fetched: messages.length, newEmails };
}

module.exports = { syncGmailInbox };
