'use strict';
const { query } = require('./postgres');

/** Bring an existing database up to config/init.sql. Safe to run on every boot. */
async function migrate() {
  await query(`
    ALTER TABLE emails
      ADD COLUMN IF NOT EXISTS priority_reasons JSONB DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS requires_response BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS deadline TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS signals JSONB DEFAULT '{}',
      ADD COLUMN IF NOT EXISTS detail_summary TEXT`);
}

module.exports = { migrate };
