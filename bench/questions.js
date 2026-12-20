'use strict';
/** Questions for the live chatbot check. A reply passes if it matches every `expect` and no `reject`. */
module.exports = [
  { q: 'How many orders were affected by the checkout problem?', expect: [/300/] },
  { q: 'What is the booking reference for my Mumbai flight?', expect: [/QX7P2L/i] },
  { q: 'How much is invoice 4471 and who sent it?', expect: [/1,?84,?000/, /karan/i] },
  { q: 'Summarise the email from Meera', expect: [/renew|contract|sign/i, /today|tonight|midnight/i] },
  { q: 'Who is covering for Asha while she is away?', expect: [/omar/i] },
  { q: 'What does the tax firm need from me and by when?', expect: [/form 16/i, /bank statement/i, /friday|13/i] },
  { q: 'How did February revenue compare with January?', expect: [/6\s?%|6 percent/i] },
  { q: 'Find a time to meet Vikram', expect: [], action: a => a.type === 'schedule' && a.attendees.includes('vikram@investor.example') },
  { q: 'Draft a reply to Nisha saying 3 pm tomorrow works', expect: [], action: a => a.type === 'draft-reply' && /3(:00)?\s?pm|15:00/i.test(a.body) },
  { q: 'What did the CEO of Contoso email me about?', expect: [/\b(no|not|none|don't|doesn't|couldn't|can't|isn't)\b/i] }
];
