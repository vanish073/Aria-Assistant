'use strict';
const express = require('express');
const { query } = require('../db/postgres');
const { emailQueue, calendarQueue } = require('../jobs/queues');
const { requireRole } = require('../middleware/auth');
const { toInt, isUuid } = require('../lib/validate');

const router = express.Router();

// GET /api/jobs — recent job logs (admins see every user's)
router.get('/', async (req, res, next) => {
  try {
    const { status, type, limit } = req.query;
    const conditions = [];
    const params = [];
    let i = 1;

    if (req.session.role !== 'admin') { conditions.push(`user_id = $${i++}`); params.push(req.session.userId); }
    if (status) { conditions.push(`status = $${i++}`); params.push(status); }
    if (type) { conditions.push(`job_type = $${i++}`); params.push(type); }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await query(
      `SELECT id, job_id, job_name, job_type, status, started_at, completed_at,
              duration_ms, tokens_used, error_message, attempts
       FROM job_logs ${where}
       ORDER BY created_at DESC LIMIT $${i}`,
      [...params, toInt(limit, 50, 200)]
    );
    res.json(result.rows);
  } catch (err) { next(err); }
});

// GET /api/jobs/queue-stats — live BullMQ stats
router.get('/queue-stats', async (req, res, next) => {
  try {
    const [emailCounts, calCounts] = await Promise.all([
      emailQueue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
      calendarQueue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed')
    ]);
    res.json({
      emailTriage: emailCounts,
      calendarSync: calCounts
    });
  } catch (err) { next(err); }
});

// POST /api/jobs/trigger/email-sync — manual trigger (admin only)
router.post('/trigger/email-sync', requireRole('admin'), async (req, res, next) => {
  try {
    const { userId } = req.body;
    if (userId && !isUuid(userId)) return res.status(400).json({ error: 'Invalid userId' });
    const targetUser = userId || req.session.userId;
    const job = await emailQueue.add('manual_sync', { userId: targetUser, emailIds: [] });
    res.json({ ok: true, jobId: job.id });
  } catch (err) { next(err); }
});

module.exports = router;
