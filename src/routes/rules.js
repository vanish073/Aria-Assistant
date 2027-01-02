'use strict';
const express = require('express');
const teach = require('../services/teachService');

const router = express.Router();

// GET /api/rules — what the user has taught Aria, with how many open emails each rule touches
router.get('/', async (req, res, next) => {
  try {
    const [rules, emails] = await Promise.all([teach.getRules(req.session.userId), teach.getOpenEmails(req.session.userId)]);
    res.json(rules.map(r => ({ ...r, matches: emails.filter(e => teach.ruleMatches(r, e)).length })));
  } catch (err) { next(err); }
});

// GET /api/rules/preview?scope=&value=&direction= — saves nothing
router.get('/preview', async (req, res, next) => {
  try {
    const { scope, direction } = req.query;
    const value = teach.validRule(scope, req.query.value);
    if (!value || !['more', 'less'].includes(direction)) return res.status(400).json({ error: 'That rule is not possible' });
    const [rules, emails] = await Promise.all([teach.getRules(req.session.userId), teach.getOpenEmails(req.session.userId)]);
    res.json(teach.previewRule({ rules, emails, scope, value, direction }));
  } catch (err) { next(err); }
});

// POST /api/rules { scope, value, points } — 0 points removes the rule
router.post('/', async (req, res, next) => {
  try {
    const { scope, points } = req.body;
    const value = teach.validRule(scope, req.body.value);
    if (!value || !Number.isInteger(points) || Math.abs(points) > teach.MAX) return res.status(400).json({ error: 'That rule is not possible' });
    res.json(await teach.setRule(req.session.userId, scope, value, points));
  } catch (err) { next(err); }
});

module.exports = router;
