'use strict';

/** Reduce an HTML body to readable text (used when an email has no text/plain part) */
function htmlToText(html) {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

/**
 * Drop what the AI does not need to read: quoted replies, signatures, footers, long links.
 * Keeps the start of the message, which is where the request usually is.
 */
function cleanBody(text, maxChars = 1200, { paragraphs = false } = {}) {
  let t = (text || '').replace(/\r\n?/g, '\n');

  // Everything from the first reply header or signature marker onwards.
  // Skipped when nothing precedes it (e.g. a bare forward), so content is never lost.
  for (const marker of [/^On .{5,200}wrote:\s*$/m, /^-{2,}\s*Original Message\s*-{2,}/im, /^-- ?$/m]) {
    const at = t.search(marker);
    if (at > 0 && t.slice(0, at).trim()) t = t.slice(0, at);
  }

  t = t
    .split('\n')
    .filter(line => !/^\s*>/.test(line))
    .filter(line => !/unsubscribe|view (this email )?in (your )?browser|sent from my|manage (your )?preferences/i.test(line))
    .join('\n')
    .replace(/https?:\/\/([^\s/>)]+)[^\s>)]*/g, '$1') // keep only the domain
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*\n\s*/g, paragraphs ? '\n\n' : '\n') // blank lines only help human readers
    .trim();

  return t.length > maxChars ? `${t.slice(0, maxChars)}…` : t;
}

/** Text of a Gmail message payload, falling back to its HTML part */
function messageText(payload) {
  let text = '', html = '';
  const walk = part => {
    const data = part.body?.data && Buffer.from(part.body.data, 'base64').toString('utf8');
    if (data && part.mimeType === 'text/plain') text += data;
    if (data && part.mimeType === 'text/html') html += data;
    part.parts?.forEach(walk);
  };
  if (payload) walk(payload);
  return text.trim() ? text : htmlToText(html);
}

/** 'Priya Nair <priya@x.com>' -> { name, address } */
function parseAddress(value) {
  const m = /^(.*?)\s*<(.+?)>\s*$/.exec(value.trim());
  return m ? { name: m[1].replace(/"/g, '').trim(), address: m[2] } : { name: value.trim(), address: value.trim() };
}

/** First address of a To header; names may contain commas: '"Iyer, Meera" <m@x.com>, b@y.com' */
const firstAddress = header => parseAddress(header.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)[0]);

module.exports = { cleanBody, htmlToText, messageText, parseAddress, firstAddress };
