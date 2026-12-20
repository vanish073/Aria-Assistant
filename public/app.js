'use strict';

// ── State ─────────────────────────────────────────────────────────
let chatHistory   = [];
let isCopilotBusy = false;
let currentView   = 'emails';

// ── Clock ─────────────────────────────────────────────────────────
function tick() {
  const now = new Date();
  const el  = document.getElementById('clock');
  if (el) el.textContent = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
setInterval(tick, 1000);
tick();

// ── Safe API fetch ────────────────────────────────────────────────
async function api(path, opts = {}) {
  const r = await fetch(path, opts);
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new Error(body.error || `HTTP ${r.status}`);
  }
  return r.json();
}

// ── XSS-safe HTML escaping (all 5 chars) ─────────────────────────
function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ── User ──────────────────────────────────────────────────────────
let currentUserName = 'there';

async function loadUser() {
  try {
    const u = await api('/auth/me');
    currentUserName = u.name?.split(' ')[0] || u.email?.split('@')[0] || 'there';
    const el = document.getElementById('chip-user');
    if (el) el.textContent = u.name || u.email;
    injectGreeting();
  } catch {
    const el = document.getElementById('chip-user');
    if (el) el.textContent = 'Not signed in';
    injectGreeting();
  }
}

// ── Health ────────────────────────────────────────────────────────
async function loadHealth() {
  try {
    // Not api(): a degraded server answers 503 with a body we want to read
    const h  = await (await fetch('/health')).json();
    const el = document.getElementById('chip-health');
    if (!el) return;
    if (h.status === 'ok') {
      el.textContent = '● All systems ok';
      el.className   = 'chip ok';
    } else {
      el.textContent = '● Degraded';
      el.className   = 'chip err';
    }
    const model = document.getElementById('chip-model');
    if (model) model.textContent = `Groq · ${h.model || '—'}`;
  } catch {
    const el = document.getElementById('chip-health');
    if (el) { el.textContent = '● Offline'; el.className = 'chip err'; }
  }
}

// ── Metrics ───────────────────────────────────────────────────────
async function loadMetrics() {
  try {
    const d = await api('/api/analytics/overview');

    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

    const total = d.emails?.total ?? 0;
    set('m-emails',    total);
    set('m-emails-24h', `+${d.emails?.last_24h ?? 0} today`);
    set('m-meetings',  d.calendar?.ai_scheduled ?? 0);

    const tok = parseInt(d.tokens?.total_tokens || 0);
    set('m-tokens',  tok > 1000 ? `${(tok / 1000).toFixed(1)}k` : tok || '0');
    set('m-latency', d.tokens?.avg_latency_ms ? `${d.tokens.avg_latency_ms}ms` : '—');
    set('m-jobs',    d.jobs?.completed ?? 0);

    const fail = Number(d.jobs?.failed ?? 0);
    set('m-jobs-fail', fail ? `${fail} failed` : '');
    set('email-badge', total);

    // Update inbox score bar
    const triaged = d.emails?.triaged ?? 0;
    const pct     = total > 0 ? Math.round((triaged / total) * 100) : 0;
    const scoreEl = document.getElementById('inbox-score-val');
    const barEl   = document.getElementById('inbox-score-bar');
    if (scoreEl) scoreEl.textContent = `${pct}%`;
    if (barEl)   barEl.style.width   = `${pct}%`;

    updateDonut(d.emails);
    updateSummaryBar(d.emails);
  } catch (e) { console.error('[metrics]', e.message); }
}

// ── Donut chart (SVG) ─────────────────────────────────────────────
function updateDonut(emails = {}) {
  const canvas = document.getElementById('donut-canvas');
  if (!canvas) return;

  // Postgres COUNT() arrives as strings
  const total    = Number(emails.total   ?? 0);
  const urgent   = Number(emails.urgent  ?? 0);
  const meetings = Number(emails.meeting ?? 0);
  const pending  = Number(emails.pending ?? 0);
  const other    = Math.max(total - urgent - meetings, 0);

  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set('leg-urgent',  urgent);
  set('leg-meeting', meetings);
  set('leg-other',   other);
  set('leg-pending', pending);

  if (total === 0) { canvas.innerHTML = '<text x="50" y="56" text-anchor="middle" fill="#444" font-size="10" font-family="monospace">No data</text>'; return; }

  const segments = [
    { val: urgent,           color: '#e85555', label: 'Urgent' },
    { val: meetings,         color: '#4d87f5', label: 'Meeting' },
    { val: other,            color: '#27c992', label: 'Other' },
  ].filter(s => s.val > 0);

  const cx = 50, cy = 50, r = 36, stroke = 10;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  let arcs = segments.map(s => {
    const dash = (s.val / total) * circumference;
    const arc  = `<circle cx="${cx}" cy="${cy}" r="${r}"
      fill="none" stroke="${s.color}" stroke-width="${stroke}"
      stroke-dasharray="${dash} ${circumference - dash}"
      stroke-dashoffset="${-offset}"
      transform="rotate(-90 ${cx} ${cy})"/>`;
    offset += dash;
    return arc;
  }).join('');

  canvas.innerHTML = `
    ${arcs}
    <text x="${cx}" y="${cy - 5}" text-anchor="middle" fill="#fff" font-size="14" font-weight="700" font-family="monospace">${total}</text>
    <text x="${cx}" y="${cy + 10}" text-anchor="middle" fill="#555" font-size="8" font-family="monospace">EMAILS</text>`;
}

// ── Email list ────────────────────────────────────────────────────
const TAG_MAP = {
  urgent:     ['U', '#e85555', '#1a0505'],
  meeting:    ['M', '#4d87f5', '#050d1a'],
  newsletter: ['N', '#27c992', '#020f09'],
  info:       ['I', '#9270f0', '#0a0520'],
  action:     ['A', '#e8a020', '#150a00'],
  spam:       ['S', '#555',    '#111'],
};

function avatarBg(name = '') {
  const palette = ['#0d1a2e','#1a0d2e','#0d2e1a','#2e1a0d','#1a2e0d'];
  const fglist  = ['#4d87f5','#9270f0','#27c992','#e8a020','#60c060'];
  const i = (name.charCodeAt(0) || 0) % palette.length;
  return [palette[i], fglist[i]];
}

function initials(n = '') { return n.split(' ').map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || '?'; }

let emailFilter = '';
let emailsById  = new Map();
let inboxEmpty  = false;
let openEmailId = null; // the expanded row; kept open when the list refreshes

function setFilter(label) {
  emailFilter = label;
  loadEmails();
}

async function loadEmails() {
  const list = document.getElementById('left-list');
  if (!list || currentView !== 'emails') return;
  const filter = emailFilter;
  const stale  = () => currentView !== 'emails' || emailFilter !== filter;
  try {
    const data = await api(`/api/emails?limit=40${filter ? `&label=${encodeURIComponent(filter)}` : ''}`);
    if (stale()) return;
    const emails = data.emails || [];
    emailsById = new Map(emails.map(e => [e.id, e]));
    inboxEmpty = !filter && !emails.length;

    if (!emails.length) {
      list.innerHTML = filter
        ? `<div class="empty">No ${esc(filter)} emails.</div>`
        : '<div class="empty">No emails yet.<br>Click Sync to fetch your inbox.</div>';
      return;
    }

    list.innerHTML = emails.map(e => {
      const [bg, fg] = avatarBg(e.from_name || e.from_address || '');
      const [tagChar, tagFg, tagBg] = TAG_MAP[e.triage_label] || ['·', '#555', '#111'];
      const time = e.received_at
        ? new Date(e.received_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        : '';
      const isUrgent = e.triage_label === 'urgent';

      const pri = e.triage_priority ?? 5;
      const reasons = (e.priority_reasons || []).join(' · ');
      const isOpen = e.id === openEmailId;

      return `<div class="email-row${isUrgent ? ' urgent' : ''}" data-id="${esc(e.id)}" role="button" tabindex="0" aria-expanded="${isOpen}">
        <div class="pri p${pri <= 2 ? 'high' : pri <= 4 ? 'mid' : 'low'}" title="Priority ${esc(pri)} of 10. ${esc(reasons)}">P${esc(pri)}</div>
        <div class="email-av" style="background:${bg};color:${fg}">${esc(initials(e.from_name))}</div>
        <div class="email-body">
          <div class="email-top">
            <span class="email-from">${esc(e.from_name || e.from_address || '—')}</span>
            <span class="email-time">${esc(time)}</span>
          </div>
          <div class="email-subject">${esc(e.subject || '(no subject)')}</div>
          <div class="email-preview">${esc(e.triage_summary || e.snippet || '')}</div>
        </div>
        <div class="tag" title="${esc(e.triage_label || '')}" style="background:${tagBg};color:${tagFg}">${tagChar}</div>
      </div>${isOpen ? emailDetail(e) : ''}`;
    }).join('');
  } catch (e) {
    if (stale()) return;
    list.innerHTML = `<div class="empty err">${esc(e.message)}</div>`;
  }
}

function emailDetail(e) {
  const due   = e.deadline ? new Date(e.deadline).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '';
  const steps = (e.triage_actions || []).map(a => `<li>${esc(a)}</li>`).join('');
  return `<div class="email-detail" data-id="${esc(e.id)}">
    <div><b>Why P${esc(e.triage_priority ?? 5)}:</b> ${esc((e.priority_reasons || []).join(' · ') || 'Not judged yet')}</div>
    ${due ? `<div><b>Due:</b> ${esc(due)}</div>` : ''}
    ${steps ? `<div><b>Next steps:</b><ul>${steps}</ul></div>` : ''}
    <div class="msg-actions">
      <button class="action-btn" data-act="summarize">Summarize</button>
      <button class="action-btn schedule" data-act="schedule">Find a time</button>
      ${e.triage_label === 'urgent' ? '' : '<button class="action-btn" data-act="urgent">Mark urgent</button>'}
      <button class="action-btn archive" data-act="archive">Archive</button>
    </div>
  </div>`;
}

function toggleEmail(id) {
  openEmailId = openEmailId === id ? null : id;
  loadEmails();
}

async function emailAction(act, e) {
  if (act === 'summarize') return summarizeEmail(e);
  if (act === 'schedule') {
    return offerSlots({ title: (e.subject || 'Meeting').replace(/^(re|fwd?):\s*/i, ''), duration: 30, attendees: [e.from_address] });
  }
  return handleCopilotAction({ type: act === 'urgent' ? 'mark-urgent' : act, ids: [e.id] });
}

document.getElementById('left-list')?.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-act]');
  const e   = emailsById.get(ev.target.closest('[data-id]')?.dataset.id);
  if (!e) return;
  if (btn) emailAction(btn.dataset.act, e);
  else if (ev.target.closest('.email-row')) toggleEmail(e.id);
});
document.getElementById('left-list')?.addEventListener('keydown', ev => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList.contains('email-row')) {
    ev.preventDefault();
    toggleEmail(ev.target.dataset.id);
  }
});

function updateSummaryBar({ total = 0, urgent = 0, meeting = 0, pending = 0 } = {}) {
  const el = document.getElementById('ai-summary-text');
  if (el) el.textContent = Number(total)
    ? `${urgent} urgent · ${meeting} meeting request${Number(meeting) !== 1 ? 's' : ''} · ${pending} awaiting AI`
    : 'No emails — connect Gmail and sync.';
}

// ── Calendar ──────────────────────────────────────────────────────
const BAR_COLORS = ['#4d87f5','#e8a020','#e85555','#9270f0','#27c992'];

// Calendar and audit each appear in the middle column and as a left-panel view
async function loadCalendar(listId = 'calendar-list') {
  const list  = document.getElementById(listId);
  const stale = () => listId === 'left-list' && currentView !== 'calendar';
  if (!list) return;
  try {
    const events = await api('/api/calendar');
    if (stale()) return;
    if (!events.length) {
      list.innerHTML = '<div class="empty">No upcoming events.</div>';
      return;
    }
    list.innerHTML = events.slice(0, listId === 'left-list' ? undefined : 6).map((e, i) => {
      const t   = new Date(e.start_time).toLocaleString('en-IN', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
      const att = Array.isArray(e.attendees) ? e.attendees.length : 0;
      return `<div class="cal-row">
        <div class="cal-stripe" style="background:${BAR_COLORS[i % 5]}"></div>
        <div class="cal-info">
          <div class="cal-title">${esc(e.title)}</div>
          <div class="cal-meta">${esc(t)} · ${att} attendee${att !== 1 ? 's' : ''}${e.ai_scheduled ? ' · AI' : ''}</div>
        </div>
        <div class="cal-status ${esc(e.status)}">${esc(e.status)}</div>
      </div>`;
    }).join('');
  } catch (e) {
    list.innerHTML = `<div class="empty err">${esc(e.message)}</div>`;
  }
}

// ── Audit ─────────────────────────────────────────────────────────
const logColor = a => /FAIL|ERROR/.test(a) ? '#e85555' : /LOGIN|AUTH/.test(a) ? '#9270f0' : /TRIAGE|AI/.test(a) ? '#4d87f5' : /SYNC|CAL/.test(a) ? '#27c992' : '#e8a020';

async function loadAudit(listId = 'audit-list') {
  const list  = document.getElementById(listId);
  const stale = () => listId === 'left-list' && currentView !== 'audit';
  if (!list) return;
  try {
    const logs = await api(`/api/analytics/audit?limit=${listId === 'left-list' ? 100 : 25}`);
    if (stale()) return;
    if (!logs.length) { list.innerHTML = '<div class="empty">No activity yet.</div>'; return; }
    list.innerHTML = logs.map(l => {
      const t = new Date(l.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      return `<div class="log-row">
        <div class="log-dot" style="background:${logColor(l.action)}"></div>
        <div class="log-ts">${esc(t)}</div>
        <div class="log-msg"><span>${esc(l.actor)}</span> ${esc(l.action)}</div>
      </div>`;
    }).join('');
  } catch (e) {
    list.innerHTML = `<div class="empty err">${esc(e.message)}</div>`;
  }
}

// ── Jobs ──────────────────────────────────────────────────────────
const JOB_COLORS = { completed: '#27c992', failed: '#e85555', running: '#4d87f5' };

async function loadJobs() {
  const list  = document.getElementById('left-list');
  const stale = () => currentView !== 'jobs';
  if (!list) return;
  try {
    const jobs = await api('/api/jobs?limit=50');
    if (stale()) return;
    if (!jobs.length) { list.innerHTML = '<div class="empty">No jobs yet.</div>'; return; }
    list.innerHTML = jobs.map(j => {
      const t = j.started_at ? new Date(j.started_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '';
      const detail = j.error_message || (j.duration_ms != null ? `${(j.duration_ms / 1000).toFixed(1)}s` : '');
      return `<div class="log-row">
        <div class="log-dot" style="background:${JOB_COLORS[j.status] || '#e8a020'}"></div>
        <div class="log-ts">${esc(t)}</div>
        <div class="log-msg" title="${esc(detail)}"><span>${esc(j.job_type)}</span> ${esc(j.status)} ${esc(detail)}</div>
      </div>`;
    }).join('');
  } catch (e) {
    if (stale()) return;
    list.innerHTML = `<div class="empty err">${esc(e.message)}</div>`;
  }
}

// ── Sync ──────────────────────────────────────────────────────────
async function triggerSync() {
  const btn = document.getElementById('sync-btn');
  if (!btn) return;
  btn.textContent = '↻ Syncing…';
  btn.disabled    = true;
  try {
    const [mail, cal] = await Promise.allSettled([
      api('/api/emails/sync',   { method: 'POST' }),
      api('/api/calendar/sync', { method: 'POST' })
    ]);
    if (mail.status === 'rejected') appendAria(`Gmail sync failed: ${mail.reason.message}`);
    if (cal.status  === 'rejected') appendAria(`Calendar sync failed: ${cal.reason.message}`);
    await Promise.all([loadLeftPanel(), loadCalendar(), loadMetrics()]);
  } finally {
    btn.textContent = '↻ Sync';
    btn.disabled    = false;
  }
}

// ── View switch ───────────────────────────────────────────────────
function loadLeftPanel() {
  if (currentView === 'calendar') return loadCalendar('left-list');
  if (currentView === 'jobs')     return loadJobs();
  if (currentView === 'audit')    return loadAudit('left-list');
  return loadEmails();
}

function switchView(view, el) {
  currentView = view;
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (el) el.classList.add('active');
  const title = document.getElementById('left-title');
  if (title) title.textContent =
    view === 'emails' ? 'Email Triage' : view === 'calendar' ? 'Calendar' : view === 'jobs' ? 'Job Queue' : 'Audit Log';
  // Filter, score bar and AI summary only apply to emails
  document.querySelectorAll('.emails-only').forEach(n => { n.hidden = view !== 'emails'; });
  const list = document.getElementById('left-list');
  if (list) list.innerHTML = '<div class="empty">Loading…</div>';
  loadLeftPanel();
}

// ── ARIA Copilot ──────────────────────────────────────────────────
function injectGreeting() {
  const hour   = new Date().getHours();
  const period = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  const date   = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateEl = document.getElementById('copilot-date');
  if (dateEl) dateEl.textContent = date;
  appendAria(`Good ${period}, ${currentUserName}.\n\nI have access to your inbox, calendar, and activity log.\n\nAsk me to summarise your day, find urgent emails, or draft a reply.`);
}

function appendAria(text, actions = [], note = '') {
  const msgs = document.getElementById('copilot-messages');
  if (!msgs) return;

  const wrap   = document.createElement('div');
  wrap.className = 'msg-aria';

  const label  = document.createElement('div');
  label.className = 'msg-label';
  label.textContent = note ? `ARIA · ${note}` : 'ARIA';

  const bubble = document.createElement('div');
  bubble.className  = 'msg-aria-bubble';
  bubble.textContent = text;

  wrap.appendChild(label);
  wrap.appendChild(bubble);

  if (actions.length) {
    const row = document.createElement('div');
    row.className = 'msg-actions';
    actions.forEach(a => {
      const b       = document.createElement('button');
      b.className   = `action-btn ${a.type}`;
      b.textContent = a.label;
      b.addEventListener('click', () => {
        if (a.type === 'book') b.disabled = true; // a double click must not book twice
        handleCopilotAction(a);
      });
      row.appendChild(b);
    });
    wrap.appendChild(row);
  }

  msgs.appendChild(wrap);
  msgs.scrollTop = msgs.scrollHeight;
}

function appendUser(text) {
  const msgs = document.getElementById('copilot-messages');
  if (!msgs) return;
  const wrap = document.createElement('div');
  wrap.className = 'msg-user';
  wrap.innerHTML = `<div class="msg-user-bubble">${esc(text)}</div>`;
  msgs.appendChild(wrap);
  msgs.scrollTop = msgs.scrollHeight;
}

function showThinking() {
  const msgs = document.getElementById('copilot-messages');
  if (!msgs) return null;
  const el = document.createElement('div');
  el.className = 'msg-aria';
  el.id        = 'thinking';
  el.innerHTML = `<div class="msg-label">ARIA</div><div class="msg-thinking"><span></span><span></span><span></span></div>`;
  msgs.appendChild(el);
  msgs.scrollTop = msgs.scrollHeight;
  return el;
}

async function sendMessage() {
  const input = document.getElementById('copilot-input');
  const send  = document.getElementById('copilot-send');
  if (!input || !send) return;

  const msg = input.value.trim();
  if (!msg || isCopilotBusy) return;

  isCopilotBusy      = true;
  send.disabled      = true;
  input.disabled     = true;
  input.value        = '';

  appendUser(msg);
  showThinking();

  try {
    const res = await fetch('/api/copilot/chat', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ message: msg, history: chatHistory.slice(-10), timezone: TIMEZONE })
    });

    document.getElementById('thinking')?.remove();

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      appendAria(`Error: ${err.error || res.status}`);
    } else {
      const data = await res.json();
      appendAria(data.reply, data.actions || [], tokenNote(data));
      chatHistory.push({ role: 'user', content: msg });
      chatHistory.push({ role: 'assistant', content: data.reply });
      if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);
    }
  } catch (e) {
    document.getElementById('thinking')?.remove();
    appendAria('Network error — check the server is running.');
  } finally {
    isCopilotBusy  = false;
    send.disabled  = false;
    input.disabled = false;
    input.focus();
  }
}

function quickSend(prompt) {
  const input = document.getElementById('copilot-input');
  if (input) input.value = prompt;
  sendMessage();
}

const TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

function tokenNote({ tokensUsed, cached }) {
  return cached ? 'saved summary, 0 tokens' : tokensUsed ? `${tokensUsed} tokens` : '0 tokens';
}

async function summarizeEmail(e) {
  if (isCopilotBusy) return;
  isCopilotBusy = true;
  appendUser(`Summarize: ${e.subject || '(no subject)'}`);
  showThinking();
  try {
    const data = await api(`/api/copilot/summarize/${encodeURIComponent(e.id)}`, { method: 'POST' });
    document.getElementById('thinking')?.remove();
    appendAria(data.summary, [], tokenNote(data));
    chatHistory.push({ role: 'user', content: `Summarize the email "${e.subject}"` }, { role: 'assistant', content: data.summary });
  } catch (err) {
    document.getElementById('thinking')?.remove();
    appendAria(`Could not summarize: ${err.message}`);
  } finally {
    isCopilotBusy = false;
  }
}

// ── Scheduling: show free slots, then book only after a second click ──
const slotTime = s => new Date(s).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

async function offerSlots({ title, duration = 30, attendees = [] }) {
  const who = attendees.length ? ` with ${attendees.join(', ')}` : '';
  showThinking();
  try {
    const params = new URLSearchParams({ duration, attendees: attendees.join(','), tz: TIMEZONE });
    const { slots, hidden } = await api(`/api/calendar/availability?${params}`);
    document.getElementById('thinking')?.remove();
    const caveat = hidden.length ? `\n\nI can't see the calendar of ${hidden.join(', ')}, so these are times when you are free.` : '';
    if (!slots.length) return appendAria(`No free ${duration}-minute slot in the next 7 days.${caveat}`);
    appendAria(`Free ${duration}-minute slots for "${title}"${who}:${caveat}`,
      slots.map(s => ({ type: 'pick-slot', label: slotTime(s.start), slot: s, title, attendees })));
  } catch (err) {
    document.getElementById('thinking')?.remove();
    appendAria(`Could not check your calendar: ${err.message}`);
  }
}

async function bookSlot({ slot, title, attendees }) {
  try {
    await api('/api/calendar/events', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ title, startTime: slot.start, endTime: slot.end, attendeeEmails: attendees })
    });
    appendAria(`Booked "${title}" for ${slotTime(slot.start)}.${attendees.length ? ` Invite sent to ${attendees.join(', ')}.` : ''}`);
    loadCalendar();
    loadMetrics();
  } catch (err) {
    appendAria(`Not booked: ${err.message}`);
  }
}

async function handleCopilotAction(action) {
  if (action.type === 'schedule') return offerSlots(action);
  if (action.type === 'pick-slot') {
    const who = action.attendees.length ? ` and email an invite to ${action.attendees.join(', ')}` : '';
    return appendAria(`Book "${action.title}" for ${slotTime(action.slot.start)}${who}?`,
      [{ ...action, type: 'book', label: action.attendees.length ? 'Book and send invite' : 'Book it' }]);
  }
  if (action.type === 'book') return bookSlot(action);
  if (action.type === 'mark-urgent') {
    try {
      await Promise.all(action.ids.map(id => api(`/api/emails/${encodeURIComponent(id)}/urgent`, { method: 'POST' })));
      appendAria(`Marked ${action.ids.length} email${action.ids.length !== 1 ? 's' : ''} urgent.`);
      loadLeftPanel();
      loadMetrics();
    } catch {
      appendAria('Could not mark as urgent. Please try again.');
    }
    return;
  }

  if (action.type === 'draft-reply') {
    // Show the draft directly in chat, don't re-ask the copilot
    appendAria(`Draft reply:\n\nSubject: ${action.subject || ''}\n\n${action.body || ''}`);
  } else if (action.type === 'archive' && action.ids?.length) {
    // Actually call the API to archive emails
    try {
      await Promise.all(action.ids.map(id =>
        api(`/api/emails/${encodeURIComponent(id)}/status`, {
          method:  'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ status: 'archived' })
        })
      ));
      appendAria(`Archived ${action.ids.length} email${action.ids.length !== 1 ? 's' : ''}.`);
      loadLeftPanel();
      loadMetrics();
    } catch {
      appendAria('Could not archive — please try again.');
    }
  } else {
    quickSend(action.label);
  }
}

// ── Keyboard shortcuts ────────────────────────────────────────────
document.addEventListener('keydown', e => {
  if (e.target.id === 'copilot-input') {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
    e.preventDefault();
    document.getElementById('copilot-input')?.focus();
  }
});

// ── Boot ──────────────────────────────────────────────────────────
async function init() {
  await Promise.all([loadUser(), loadHealth(), loadMetrics(), loadEmails(), loadCalendar(), loadAudit()]);
  // First visit: fetch the inbox now instead of waiting for the next background sync
  if (inboxEmpty) {
    const list = document.getElementById('left-list');
    if (list && currentView === 'emails') list.innerHTML = '<div class="empty">Fetching your inbox…<br>This can take a minute.</div>';
    await triggerSync();
  }
}

init();
// Refresh data every 30s without blocking UI
setInterval(() => { loadMetrics(); loadAudit(); loadLeftPanel(); }, 30_000);
