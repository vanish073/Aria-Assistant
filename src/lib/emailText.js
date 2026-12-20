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
function cleanBody(text, maxChars = 1200) {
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
    .replace(/\s*\n\s*\n\s*/g, '\n')
    .trim();

  return t.length > maxChars ? `${t.slice(0, maxChars)}…` : t;
}

module.exports = { cleanBody, htmlToText };
