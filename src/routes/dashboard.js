'use strict';
const fs = require('fs');
const express = require('express');
const path = require('path');

const router = express.Router();
const dist = path.join(__dirname, '..', '..', 'dist');

router.get('/', (req, res) => {
  const page = path.join(dist, req.session?.userId ? 'index.html' : 'landing.html');
  if (!fs.existsSync(page)) return res.status(503).type('text/plain').send('The web app is not built yet. Run "npm run build", then reload this page.');
  res.set('Cache-Control', 'no-store'); // the same address shows a different page after signing in
  res.sendFile(page);
});

module.exports = router;
