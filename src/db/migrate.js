'use strict';
const fs = require('fs');
const path = require('path');
const { query } = require('./postgres');

/** Bring the database up to config/init.sql. Safe to run on every boot. */
async function migrate() {
  // A new hosted database (Railway, Render) starts empty: create the tables first.
  // Every statement in init.sql uses IF NOT EXISTS or ON CONFLICT, so this is a no-op afterwards.
  await query(fs.readFileSync(path.join(__dirname, '..', '..', 'config', 'init.sql'), 'utf8'));
  await query(`
    ALTER TABLE emails
      ADD COLUMN IF NOT EXISTS priority_reasons JSONB DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS requires_response BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS deadline TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS signals JSONB DEFAULT '{}',
      ADD COLUMN IF NOT EXISTS detail_summary TEXT,
      ADD COLUMN IF NOT EXISTS promises_scanned BOOLEAN NOT NULL DEFAULT FALSE`);
  await query(`-- What the user taught Aria: points added to mail from a sender, a company or of one kind
CREATE TABLE IF NOT EXISTS priority_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope VARCHAR(20) NOT NULL,             -- sender | domain | label
  value VARCHAR(255) NOT NULL,
  points INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, scope, value)
);

-- Promises found in mail by rules. For sent mail only the sentence is kept, never the message.
CREATE TABLE IF NOT EXISTS promises (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gmail_message_id VARCHAR(255) NOT NULL,
  gmail_thread_id VARCHAR(255),
  direction VARCHAR(10) NOT NULL,         -- mine | theirs
  person_name VARCHAR(255),
  person_address VARCHAR(500),
  subject TEXT,
  quote VARCHAR(300) NOT NULL,
  due TIMESTAMPTZ,
  made_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open', -- open | done | dismissed
  UNIQUE(user_id, gmail_message_id, quote)
);

-- Sent messages already checked for promises, so each is read only once
CREATE TABLE IF NOT EXISTS sent_scans (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gmail_message_id VARCHAR(255) NOT NULL,
  gmail_thread_id VARCHAR(255),
  sent_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (user_id, gmail_message_id)
);`);
}

module.exports = { migrate };
