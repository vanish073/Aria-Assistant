'use strict';
const Groq = require('groq-sdk');

const DEFAULT_MODEL = 'openai/gpt-oss-20b';
const TRIAGE_MODEL  = process.env.GROQ_MODEL || DEFAULT_MODEL;
const COPILOT_MODEL = process.env.GROQ_COPILOT_MODEL || TRIAGE_MODEL;

let client; // created on first use, so prompt code can be loaded without a key

/** Chat completion that asks the model for a JSON object */
function completeJson({ model, maxTokens, temperature, messages }) {
  client ??= new Groq({ apiKey: process.env.GROQ_API_KEY });
  return client.chat.completions.create({
    model,
    temperature,
    messages,
    max_completion_tokens: maxTokens, // includes reasoning tokens on GPT-OSS models
    response_format: { type: 'json_object' },
    // Only GPT-OSS accepts "low"; keeps reasoning from using up the token budget
    ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {})
  });
}

module.exports = { completeJson, TRIAGE_MODEL, COPILOT_MODEL };
