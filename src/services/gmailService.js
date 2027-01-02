'use strict';
const { google } = require('googleapis');
const { getAuthenticatedClient } = require('../lib/googleAuth');
const { query } = require('../db/postgres');
const { emailQueue } = require('../jobs/queues');
const { cleanBody, messageText, parseAddress } = require('../lib/emailText');
const { extractSignals, ruleTriage } = require('../agents/priority');
const { rescore } = require('./teachService');
const { scanReceived, scanSent } = require('./promiseService');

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

      const { name: fromName, address: fromAddress } = parseAddress(from);
      const bodyText = messageText(msg.payload);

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

  // Deadlines get closer and taught rules apply to new mail
  await rescore(userId);

  // Promises are an extra: a problem here must not stop the inbox from syncing
  for (const scan of [scanReceived, scanSent]) {
    try { await scan(userId); } catch (err) { console.error(`[Promises] ${scan.name} failed:`, err.message); }
  }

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
