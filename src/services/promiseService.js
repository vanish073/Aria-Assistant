'use strict';
const { google } = require('googleapis');
const { getAuthenticatedClient } = require('../lib/googleAuth');
const { query } = require('../db/postgres');
const { cleanBody, messageText, firstAddress } = require('../lib/emailText');
const { extractPromises, isAutomated } = require('../agents/promises');

const SENT_DAYS = 30;

async function save(userId, p) {
  await query(
    `INSERT INTO promises (user_id, gmail_message_id, gmail_thread_id, direction, person_name, person_address, subject, quote, due, made_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (user_id, gmail_message_id, quote) DO NOTHING`,
    [userId, p.messageId, p.threadId, p.direction, p.name?.slice(0, 255), p.address?.slice(0, 500), p.subject, p.quote, p.due, p.madeAt]
  );
}

/** Promises other people made to you, from mail already stored */
async function scanReceived(userId) {
  const { rows } = await query(
    `SELECT id, gmail_message_id, gmail_thread_id, from_name, from_address, subject, body_text, received_at, triage_label, signals
     FROM emails WHERE user_id = $1 AND NOT promises_scanned LIMIT 500`, [userId]);
  for (const e of rows) {
    const person = !e.signals?.bulk && !['newsletter', 'spam'].includes(e.triage_label) && !isAutomated(e.from_address);
    for (const p of person ? extractPromises(cleanBody(e.body_text, 6000), e.received_at) : []) {
      await save(userId, {
        ...p, direction: 'theirs', messageId: e.gmail_message_id, threadId: e.gmail_thread_id,
        name: e.from_name, address: e.from_address, subject: e.subject, madeAt: e.received_at
      });
    }
    await query('UPDATE emails SET promises_scanned = TRUE WHERE id = $1', [e.id]);
  }
}

/**
 * Promises you made, from sent mail. Each message is read once, checked by rules on this server
 * and dropped: only the promise sentence, who it was to and the message's IDs are stored.
 * Sent mail must never be passed to the AI, so keep promises out of the copilot's context.
 */
async function scanSent(userId, maxResults = 50) {
  const auth = await getAuthenticatedClient(userId);
  const gmail = google.gmail({ version: 'v1', auth });
  const me = ((await query('SELECT email FROM users WHERE id = $1', [userId])).rows[0]?.email || '').toLowerCase();

  const list = await gmail.users.messages.list({ userId: 'me', maxResults, q: `in:sent newer_than:${SENT_DAYS}d` });
  const ids = (list.data.messages || []).map(m => m.id);
  const seen = new Set((await query('SELECT gmail_message_id FROM sent_scans WHERE user_id = $1 AND gmail_message_id = ANY($2)', [userId, ids]))
    .rows.map(r => r.gmail_message_id));
  const fresh = ids.filter(id => !seen.has(id));

  const scan = async id => {
    const { data: msg } = await gmail.users.messages.get({ userId: 'me', id, format: 'full' });
    const header = name => msg.payload?.headers?.find(h => h.name.toLowerCase() === name)?.value || '';
    const to = firstAddress(header('to'));
    const madeAt = msg.internalDate ? new Date(Number(msg.internalDate)) : new Date();
    if (to.address && to.address.toLowerCase() !== me && !isAutomated(to.address)) {
      for (const p of extractPromises(cleanBody(messageText(msg.payload), 6000), madeAt)) {
        await save(userId, { ...p, direction: 'mine', messageId: id, threadId: msg.threadId, name: to.name, address: to.address, subject: header('subject'), madeAt });
      }
    }
    await query('INSERT INTO sent_scans (user_id, gmail_message_id, gmail_thread_id, sent_at) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
      [userId, id, msg.threadId, madeAt]);
  };
  for (let i = 0; i < fresh.length; i += 5) {
    const done = await Promise.allSettled(fresh.slice(i, i + 5).map(scan));
    for (const r of done) if (r.status === 'rejected') console.error('[Promises] Sent message skipped:', r.reason.message);
  }
  return { scanned: fresh.length };
}

/** Open promises. `moved_on` means the person who promised has written in that thread since. */
async function listPromises(userId, status = 'open') {
  const { rows } = await query(
    `SELECT p.id, p.direction, p.person_name, p.person_address, p.subject, p.quote, p.due, p.made_at, p.status, p.gmail_thread_id,
            CASE p.direction
              WHEN 'mine' THEN EXISTS (SELECT 1 FROM sent_scans s WHERE s.user_id = p.user_id AND s.gmail_thread_id = p.gmail_thread_id AND s.sent_at > p.made_at)
              ELSE EXISTS (SELECT 1 FROM emails e WHERE e.user_id = p.user_id AND e.gmail_thread_id = p.gmail_thread_id
                             AND e.from_address = p.person_address AND e.received_at > p.made_at)
            END AS moved_on
     FROM promises p WHERE p.user_id = $1 AND p.status = $2
     ORDER BY p.due ASC NULLS LAST, p.made_at DESC LIMIT 200`, [userId, status]);
  return rows;
}

module.exports = { scanReceived, scanSent, listPromises };
