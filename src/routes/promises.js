'use strict';
const express = require('express');
const { query } = require('../db/postgres');
const { listPromises } = require('../services/promiseService');
const { isUuid } = require('../lib/validate');

const router = express.Router();

// GET /api/promises — open promises, yours and other people's
router.get('/', async (req, res, next) => {
  try { res.json(await listPromises(req.session.userId)); } catch (err) { next(err); }
});

// PATCH /api/promises/:id { status } — kept, dismissed as not a promise, or reopened
router.patch('/:id', async (req, res, next) => {
  try {
    if (!['open', 'done', 'dismissed'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
    if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Promise not found' });
    const r = await query('UPDATE promises SET status = $1 WHERE id = $2 AND user_id = $3', [req.body.status, req.params.id, req.session.userId]);
    if (!r.rowCount) return res.status(404).json({ error: 'Promise not found' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

module.exports = router;
