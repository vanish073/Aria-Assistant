'use strict';
const express = require('express');
const { query } = require('../db/postgres');
const { buildTasks, fitNow, planDay } = require('../services/planner');
const { listPromises } = require('../services/promiseService');
const { toInt, validTimezone } = require('../lib/validate');

const router = express.Router();

// GET /api/plan?tz=Asia/Kolkata&minutes=25 — the day plan, plus what fits in `minutes` from now
router.get('/', async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const timezone = validTimezone(req.query.tz);
    const now = new Date();
    const [emails, events, promises] = await Promise.all([
      query(
        `SELECT id, status, subject, from_name, from_address, snippet, body_text, triage_label, triage_priority, triage_summary,
                triage_actions, requires_response, deadline
         FROM emails WHERE user_id = $1 AND status NOT IN ('archived', 'actioned')
         ORDER BY triage_priority ASC, received_at DESC LIMIT 200`, [userId]),
      query(
        `SELECT id, title, start_time, end_time FROM calendar_events
         WHERE user_id = $1 AND status <> 'cancelled' AND end_time > NOW() - INTERVAL '24 hours' AND start_time < NOW() + INTERVAL '5 days'
         ORDER BY start_time`, [userId]),
      listPromises(userId)
    ]);
    const today = now.toLocaleDateString('en-CA', { timeZone: timezone });
    const tasks = buildTasks({ emails: emails.rows, promises, today });
    const minutes = toInt(req.query.minutes, 0, 480);
    res.json({
      ...planDay({ tasks, events: events.rows, now, timezone }),
      fit: minutes ? fitNow({ tasks, events: events.rows, minutes, now }) : null
    });
  } catch (err) { next(err); }
});

module.exports = router;
