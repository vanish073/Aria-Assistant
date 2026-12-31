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

/** Chat completion that may call tools. Used by the chat agent, which answers in plain text. */
function completeWithTools({ model, maxTokens, temperature, messages, tools, reasoning = 'low', signal }) {
  client ??= new Groq({ apiKey: process.env.GROQ_API_KEY });
  return client.chat.completions.create({
    model,
    temperature,
    messages,
    // Without tools the model has to answer in words
    ...(tools ? { tools, tool_choice: 'auto' } : {}),
    max_completion_tokens: maxTokens,
    ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: reasoning } : {})
  }, { signal, maxRetries: 0 }); // a stopped question cancels the request in flight. The agent retries itself, so the chat can say it is waiting
}

module.exports = { completeJson, completeWithTools, TRIAGE_MODEL, COPILOT_MODEL };
