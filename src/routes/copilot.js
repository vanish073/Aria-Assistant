'use strict';
const express = require('express');
const { copilotChat, summarizeEmail } = require('../services/copilotService');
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
    return res.status(429).json({ error: 'AI quota reached. Please wait a while. The quick buttons still work.' });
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

// POST /api/copilot/chat
router.post('/chat', async (req, res) => {
  try {
    const { message, history = [] } = req.body;
    const userId = req.session?.userId;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'message is required' });
    }
    if (message.length > 1000) {
      return res.status(400).json({ error: 'message too long (max 1000 chars)' });
    }
    if (!Array.isArray(history)) {
      return res.status(400).json({ error: 'history must be an array' });
    }

    const userRes  = await query('SELECT name, email FROM users WHERE id=$1', [userId]);
    const user     = userRes.rows[0];
    const userName = user?.name?.split(' ')[0] || user?.email?.split('@')[0] || 'there';

    const result = await copilotChat(userId, userName, message.trim(), history, validTimezone(req.body.timezone));

    res.json(result);
  } catch (err) {
    sendError(res, err);
  }
});

module.exports = router;
