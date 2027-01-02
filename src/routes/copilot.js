'use strict';
const express = require('express');
const { copilotChat, summarizeEmail } = require('../services/copilotService');
const { failure } = require('../services/agentService');
const { aiRateLimiter } = require('../middleware/rateLimit');
const { query } = require('../db/postgres');
const { isUuid, validTimezone } = require('../lib/validate');

const router = express.Router();

// Apply strict AI rate limit to this endpoint (20 req/min)
// Prevents a single user burning the entire Groq free tier
router.use(aiRateLimiter);

function sendError(res, err) {
  console.error('[Copilot] Error:', err.message);
  if (err.status === 401) {
    return res.status(503).json({ error: 'AI service not configured. Check GROQ_API_KEY.' });
  }
  if (err.status === 429) {
    return res.status(429).json({ error: failure(err) });
  }
  res.status(500).json({ error: 'Copilot error. Please try again.' });
}

// POST /api/copilot/summarize/:id — full summary of one email, cached after the first time
router.post('/summarize/:id', async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Email not found' });
    const result = await summarizeEmail(req.session.userId, req.params.id);
    if (!result) return res.status(404).json({ error: 'Email not found' });
    res.json(result);
  } catch (err) { sendError(res, err); }
});

function chatInput(req) {
  const { message, history = [] } = req.body;
  if (!message || typeof message !== 'string' || !message.trim()) return { error: 'message is required' };
  if (message.length > 1000) return { error: 'message too long (max 1000 chars)' };
  if (!Array.isArray(history) || history.length > 50) return { error: 'history must be an array of at most 50 turns' };
  return { message: message.trim(), history, timezone: validTimezone(req.body.timezone) };
}

async function firstName(userId) {
  const { rows: [user] } = await query('SELECT name, email FROM users WHERE id=$1', [userId]);
  return user?.name?.split(' ')[0] || user?.email?.split('@')[0] || 'there';
}

// POST /api/copilot/chat — the whole answer at once
router.post('/chat', async (req, res) => {
  try {
    const input = chatInput(req);
    if (input.error) return res.status(400).json({ error: input.error });
    const userId = req.session?.userId;
    res.json(await copilotChat(userId, await firstName(userId), input.message, input.history, input.timezone));
  } catch (err) {
    sendError(res, err);
  }
});

// POST /api/copilot/chat/stream — the same, as newline-separated JSON: each step as it starts
// and ends, then {"type":"done",...} or {"type":"error",...}. Closing the request stops the work.
router.post('/chat/stream', async (req, res) => {
  const input = chatInput(req);
  if (input.error) return res.status(400).json({ error: input.error });
  const userId = req.session?.userId;
  const stop = new AbortController();
  res.on('close', () => { if (!res.writableEnded) stop.abort(); });
  res.status(200).set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  const send = event => { if (res.writableEnded || stop.signal.aborted) return; res.write(`${JSON.stringify(event)}\n`); res.flush?.(); };
  try {
    const result = await copilotChat(userId, await firstName(userId), input.message, input.history, input.timezone, {
      signal: stop.signal,
      onStep: step => send({ type: 'step', ...step })
    });
    send({ type: 'done', ...result });
  } catch (err) {
    if (!err.stopped) {
      console.error('[Copilot] Error:', err.message);
      send({ type: 'error', error: failure(err) });
    }
  }
  if (!res.writableEnded) res.end();
});

module.exports = router;
