'use strict';
const express = require('express');
const { query } = require('../db/postgres');
const { syncCalendarEvents, createCalendarEvent, checkConflicts, getBusy, suggestSlots } = require('../services/calendarService');

const { parseRange, toInt, validTimezone, isEmail } = require('../lib/validate');

const router = express.Router();

// GET /api/calendar — upcoming events
router.get('/', async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const range = parseRange(from || Date.now(), to || Date.now() + 7 * 24 * 60 * 60 * 1000);
    if (!range) return res.status(400).json({ error: 'from and to must be valid dates, with from before to' });

    const result = await query(
      `SELECT id, google_event_id, title, description, location,
              start_time, end_time, attendees, google_meet_link, status, ai_scheduled
       FROM calendar_events
       WHERE user_id = $1 AND status <> 'cancelled' AND start_time >= $2 AND start_time <= $3
       ORDER BY start_time ASC`,
      [req.session.userId, range.start, range.end]
    );
    res.json(result.rows);
  } catch (err) { next(err); }
});

// POST /api/calendar/sync — sync from Google Calendar
router.post('/sync', async (req, res, next) => {
  try {
    const result = await syncCalendarEvents(req.session.userId);
    res.json({ ok: true, ...result });
  } catch (err) { next(err); }
});

// GET /api/calendar/availability?duration=30&days=7&attendees=a@x.com,b@y.com&tz=Asia/Kolkata
router.get('/availability', async (req, res, next) => {
  try {
    const attendees = String(req.query.attendees || '').split(',').map(s => s.trim()).filter(Boolean);
    if (attendees.length > 20 || !attendees.every(isEmail)) {
      return res.status(400).json({ error: 'attendees must be up to 20 email addresses' });
    }
    res.json(await suggestSlots(req.session.userId, {
      attendees,
      durationMin: Math.max(15, toInt(req.query.duration, 30, 480)),
      days: Math.max(1, toInt(req.query.days, 7, 30)),
      timezone: validTimezone(req.query.tz)
    }));
  } catch (err) { next(err); }
});

// POST /api/calendar/events — create event (emails an invite to every attendee)
router.post('/events', async (req, res, next) => {
  try {
    const { title, description, startTime, endTime, attendeeEmails } = req.body;
    if (!title || !startTime || !endTime) {
      return res.status(400).json({ error: 'title, startTime, endTime are required' });
    }
    if (!parseRange(startTime, endTime)) {
      return res.status(400).json({ error: 'startTime and endTime must be valid dates, with startTime first' });
    }

    const attendees = attendeeEmails || [];
    if (!Array.isArray(attendees) || attendees.length > 20 || !attendees.every(isEmail)) {
      return res.status(400).json({ error: 'attendeeEmails must be up to 20 email addresses' });
    }

    // Ask Google, not our copy: the calendar may have changed since the last sync
    const { busy } = await getBusy(req.session.userId, startTime, endTime);
    if (busy.length) return res.status(409).json({ error: 'You are no longer free at that time', conflicts: busy });

    const event = await createCalendarEvent(req.session.userId, {
      title, description, startTime, endTime, attendeeEmails: attendees
    });

    // Store locally
    await query(
      `INSERT INTO calendar_events
        (user_id, google_event_id, title, description, start_time, end_time,
         attendees, google_meet_link, ai_scheduled, synced_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,NOW())
       ON CONFLICT (user_id, google_event_id) DO UPDATE SET
         title = EXCLUDED.title,
         start_time = EXCLUDED.start_time,
         end_time = EXCLUDED.end_time,
         attendees = EXCLUDED.attendees,
         google_meet_link = EXCLUDED.google_meet_link,
         synced_at = NOW()`,
      [
        req.session.userId, event.id, title, description || null,
        new Date(startTime), new Date(endTime),
        JSON.stringify(attendees.map(e => ({ email: e }))),
        event.hangoutLink || null
      ]
    );

    res.status(201).json({ ok: true, event });
  } catch (err) { next(err); }
});

// GET /api/calendar/conflicts — check time slot
router.get('/conflicts', async (req, res, next) => {
  try {
    const { start, end } = req.query;
    if (!start || !end) return res.status(400).json({ error: 'start and end required' });
    if (!parseRange(start, end)) return res.status(400).json({ error: 'start and end must be valid dates, with start first' });
    const conflicts = await checkConflicts(req.session.userId, start, end);
    res.json({ hasConflict: conflicts.length > 0, conflicts });
  } catch (err) { next(err); }
});

module.exports = router;
