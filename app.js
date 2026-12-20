'use strict';

const MAX_GOALS = 5;
const CATS = {
  goal: ['🎯', 'Goal action'], plan: ['📌', 'Important plan'], meeting: ['🤝', 'Meeting'],
  meditation: ['🧘', 'Meditation'], exercise: ['🏃', 'Exercise'], study: ['📚', 'Study'], other: ['✨', 'Other']
};
const GOAL_TYPES = { book: '📚', vehicle: '🚗', money: '💰', health: '💪', career: '💼', home: '🏠', other: '⭐' };
const AREAS = {
  personal: ['🌱', 'Personal development', 'Habit', 'Add a habit (exercise, diet, book, meditation…)'],
  finance: ['💰', 'Finance', 'Micro target', 'Add a micro target (projects, clients, websites…)'],
  skill: ['🧠', 'Skill development', 'Skill', 'Add a skill to master'],
  other: ['⭐', 'Other', 'Target', 'Add a target']
};
// kind: [icon, label, default unit, name label, journal question, area]
const KINDS = {
  exercise: ['🏃', 'Exercise', 'min', 'Exercise name (e.g. Running, Gym)', 'How did the workout go? How do you feel?', 'personal'],
  diet: ['🥗', 'Dieting', 'meals', 'Diet plan name (e.g. No sugar)', 'What did you eat? Did you follow the plan?', 'personal'],
  book: ['📚', 'Book reading', 'pages', 'Book name', 'What did you learn from this book today?', 'personal'],
  meditation: ['🧘', 'Meditation', 'min', 'Practice (e.g. Breath focus)', 'How was the session? What was your mind like?', 'personal'],
  habit: ['✨', 'Other habit', '', 'Habit name', 'Remarks for today', 'personal'],
  project: ['🏗️', 'Projects', 'projects', 'Project type (e.g. Construction projects)', 'Update: site status, payment, next step…', 'finance'],
  client: ['🤝', 'Clients / deals', 'clients', 'What (e.g. DPC clients)', 'Update: who you met, result, next step…', 'finance'],
  website: ['🌐', 'Websites / products', 'websites', 'What (e.g. Website building)', 'Update: progress, delivered, payment…', 'finance'],
  income: ['💵', 'Other income', '', 'Income source', 'Remarks', 'finance'],
  skill: ['🎯', 'Skill to master', 'hours', 'Skill (e.g. Communication)', 'What did you learn today? Remarks', 'skill'],
  custom: ['⭐', 'Custom target', '', 'Target name', 'Remarks for today', 'other']
};
// What each kind of micro target asks for. Only the fields that make sense are shown.
const FORM = {
  exercise:   { title: 'e.g. Morning run, Gym', daily: ['Minutes per day', '30'], target: ['Total minutes for the whole period (optional)', ''] },
  diet:       { title: 'e.g. No sugar, no fried food', daily: ['Healthy meals per day', '3'], detail: 'Write your diet rules' },
  book:       { title: 'e.g. Atomic Habits', daily: ['Pages per day', '10'], target: ['Total pages in the book', '300'] },
  meditation: { title: 'e.g. Breath focus', daily: ['Minutes per day', '10'], target: ['Total minutes (optional)', ''] },
  habit:      { title: 'Name of the habit', daily: ['Amount per day', ''], target: ['Total (optional)', ''], unit: true },
  project:    { title: 'e.g. Construction projects', target: ['How many projects in total', '3'], money: ['Total money from all these projects (₹)', ''], deals: 'Project' },
  client:     { title: 'e.g. DPC clients', target: ['How many clients in total', '10'], money: ['Total money from all these clients (₹)', ''], deals: 'Client' },
  website:    { title: 'e.g. Website building', target: ['How many websites in total', '5'], money: ['Total money from all these websites (₹)', ''], deals: 'Website' },
  income:     { title: 'e.g. Consulting, rent, trading', money: ['Money target for this (₹)', ''] },
  skill:      { title: 'e.g. Communication', daily: ['Hours per day you will give it', '1'], target: ['Total hours to master it', '100'] },
  custom:     { title: 'Name of the target', daily: ['Amount per day (optional)', ''], target: ['Total (optional)', ''], unit: true }
};
const DEAL_STATUS = { planned: 'Planned', doing: 'In progress', done: 'Completed', paid: 'Money received' };
const kindsOf = area => Object.entries(KINDS).filter(([, k]) => k[5] === area || k[5] === 'other');
const REPEATS = { none: 'Does not repeat', daily: 'Every day', weekdays: 'Monday to Friday', weekly: 'Every week' };
const MOODS = ['😞', '😕', '😐', '🙂', '😄'];
const THEMES = [
  ['Rest & Reflect', '#7c3aed'], ['Fresh Start', '#4f46e5'], ['Build Momentum', '#0369a1'], ['Deep Focus', '#0f766e'],
  ['Stay Strong', '#b45309'], ['Finish Well', '#be185d'], ['Grow & Recharge', '#15803d']
];

const $ = sel => document.querySelector(sel);
const app = $('#app'), nav = $('#nav'), sheet = $('#sheet');
let user = null;   // email of the unlocked account
let data = null;   // that account's planner data
let selected = today();
let calMonth = selected.slice(0, 7);
let installPrompt = null;

/* ---------- helpers ---------- */
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function today() { return iso(new Date()); }
function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); }
function addDays(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
function fmt(s, opts = { weekday: 'long', day: 'numeric', month: 'long' }) { return parse(s).toLocaleDateString(undefined, opts); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 2600);
}
const blank = () => ({ name: '', goals: [], items: [], diary: {}, themes: {} });

let saving = Promise.resolve();
function save() {
  const email = user, snapshot = structuredClone(data);
  saving = saving.then(() => Store.set('data:' + email, snapshot))
    .catch(() => toast('Could not save. Phone storage may be full.'));
  if (Cloud.on && meta) {
    changes++;
    meta.dirty = true;
    writeMeta();
    schedulePush();
  }
  return saving;
}

/* ---------- cloud sync ---------- */
let meta = null;   // { token, rev, dirty, uploaded } for the open account
let changes = 0, pushTimer, syncing = false, syncState = '';
const writeMeta = () => Store.set('sync:' + user, meta);
const schedulePush = () => { clearTimeout(pushTimer); pushTimer = setTimeout(sync, 2500); };
const busy = () => sheet.open || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);

function setSync(text) {
  syncState = text;
  const el = $('#syncState');
  if (el) el.textContent = text;
}

// Takes the server copy, unless the user picks this phone's unsynced changes instead.
async function adopt(res, email, m) {
  if (m.dirty && !confirm('This account was also changed on another device.\n\nOK: use the cloud copy (unsynced changes on this phone are lost).\nCancel: keep this phone\'s copy.')) {
    m.rev = res.rev;
    return writeMeta();
  }
  const doc = await Cloud.unpack(res.doc, { email, token: m.token }, data);
  if (user !== email) return;
  data = clean(doc);
  ensureAreas();
  m.rev = res.rev;
  m.dirty = false;
  await Store.set('data:' + email, data);
  await writeMeta();
  render();
}

async function sync() {
  if (!Cloud.on || !user || !meta?.token || syncing) return;
  syncing = true;
  const email = user, m = meta, auth = { email, token: m.token };
  try {
    setSync('Syncing…');
    const remote = await Cloud.call('load', { ...auth, rev: m.rev });
    if (user !== email) return;
    if (remote.doc) {
      if (busy()) return schedulePush();
      await adopt(remote, email, m);
    }
    if (m.dirty && user === email) {
      const sent = changes;
      const doc = await Cloud.pack(data, auth, m.uploaded);
      const res = await Cloud.call('save', { ...auth, base: m.rev, doc });
      if (user !== email) return;
      if (res.conflict) schedulePush();
      else {
        m.rev = res.rev;
        m.dirty = sent !== changes;
        await writeMeta();
        if (m.dirty) schedulePush();
      }
    }
    setSync(m.dirty ? 'Waiting to sync…' : 'All changes saved to cloud ✓');
  } catch (err) {
    if (err.code === 'auth' && user === email) {
      m.token = '';
      await writeMeta();
      lock();
      toast('Please log in again.');
    } else setSync(err.code === 'offline' ? 'Offline. Will sync later.' : err.message);
  } finally {
    syncing = false;
  }
}

async function openData(email) {
  user = email;
  data = { ...blank(), ...(await Store.get('data:' + email)) };
  data.goals.forEach(g => { g.tracks ||= []; });
  meta = Cloud.on ? { token: '', rev: 0, dirty: false, uploaded: [], ...(await Store.get('sync:' + email)) } : null;
  if (ensureAreas()) save();
}

/* ---------- planner logic ---------- */
function occurs(item, date) {
  if (date < item.date || (item.until && date > item.until) || item.skip?.includes(date)) return false;
  const day = parse(date).getDay();
  switch (item.repeat) {
    case 'daily': return true;
    case 'weekdays': return day > 0 && day < 6;
    case 'weekly': return day === parse(item.date).getDay();
    default: return date === item.date;
  }
}
const itemsOn = date => data.items.filter(i => occurs(i, date))
  .sort((a, b) => (a.start || '99').localeCompare(b.start || '99'));
const isDone = (item, date) => item.done.includes(date);
function score(date) {
  const list = itemsOn(date);
  return { done: list.filter(i => isDone(i, date)).length, total: list.length };
}
function streak() {
  let n = 0, d = today();
  if (!score(d).done) d = addDays(d, -1);
  while (score(d).done) { n++; d = addDays(d, -1); }
  return n;
}
function goalProgress(g) {
  if (g.achieved) return 100;
  if (g.target > 0) return Math.min(100, Math.round(g.current / g.target * 100));
  if (g.tracks?.length) return Math.round(g.tracks.reduce((s, t) => s + trackPct(t), 0) / g.tracks.length);
  if (g.steps?.length) return Math.round(g.steps.filter(s => s.done).length / g.steps.length * 100);
  return Math.min(100, Math.max(0, Math.round(daysBetween(g.start, today()) / Math.max(1, daysBetween(g.start, g.end)) * 100)));
}
// Tells the user, in plain words, whether a goal is on pace.
function pace(g) {
  if (g.achieved) return null;
  const total = daysBetween(g.start, g.end) + 1, left = daysBetween(today(), g.end);
  if (today() < g.start) return { cls: 'wait', text: `Starts in ${daysBetween(today(), g.start)} days` };
  if (left < 0) return { cls: 'late', text: 'Time is over. Mark it achieved or extend it.' };
  const elapsed = Math.min(total, daysBetween(g.start, today()) + 1);
  let ratio, extra = '';
  if (g.target > 0) {
    const expected = g.target * elapsed / total;
    ratio = g.current / expected;
    const need = (g.target - g.current) / Math.max(1, left + 1);
    extra = g.current >= g.target ? ' · Target reached' : ` · Need about ${val(Math.round(need * 10) / 10, g.unit)}/day`;
  } else if (g.steps?.length) {
    ratio = (g.steps.filter(s => s.done).length / g.steps.length) / (elapsed / total);
  } else return null;
  const text = ratio >= 0.95 ? 'On track' : ratio >= 0.6 ? 'Slightly behind' : 'Behind. Time to catch up';
  return { cls: ratio >= 0.95 ? 'ok' : ratio >= 0.6 ? 'some' : 'late', text: text + extra };
}
/* ---------- micro targets (tracks) ---------- */
const money = n => {
  n = Number(n) || 0;
  const f = x => String(Math.round(x * 100) / 100);
  return '₹' + (n >= 1e7 ? f(n / 1e7) + ' Cr' : n >= 1e5 ? f(n / 1e5) + ' L' : n.toLocaleString('en-IN'));
};
const val = (n, unit) => unit === '₹' ? money(n) : `${Math.round(n * 100) / 100}${unit ? ' ' + unit : ''}`;
const sumV = (t, d) => t.logs.filter(l => !d || l.d === d).reduce((s, l) => s + l.v, 0);
const sumAmt = t => t.logs.reduce((s, l) => s + (l.amt || 0), 0);
const isDeals = t => !!FORM[t.kind]?.deals;
const dealsDone = t => (t.items || []).filter(d => d.status === 'done' || d.status === 'paid');
const booked = t => dealsDone(t).reduce((n, d) => n + d.amount, 0);
const received = t => (t.items || []).filter(d => d.status === 'paid').reduce((n, d) => n + d.amount, 0) + sumAmt(t);
function trackPct(t) {
  if (isDeals(t)) {
    if (t.target > 0) return Math.min(100, Math.round(dealsDone(t).length / t.target * 100));
    return t.money > 0 ? Math.min(100, Math.round(received(t) / t.money * 100)) : 0;
  }
  if (t.target > 0) return Math.min(100, Math.round(sumV(t) / t.target * 100));
  if (t.money > 0) return Math.min(100, Math.round(received(t) / t.money * 100));
  return t.daily > 0 ? Math.min(100, Math.round(sumV(t, today()) / t.daily * 100)) : 0;
}
function trackStreak(t) {
  const days = new Set(t.logs.map(l => l.d));
  let n = 0, d = today();
  if (!days.has(d)) d = addDays(d, -1);
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
function recount(g) {
  if (g.area === 'finance' && g.tracks.length) g.current = g.tracks.reduce((n, t) => n + received(t), 0);
}
const findTrack = id => {
  for (const g of data.goals) { const t = g.tracks?.find(x => x.id === id); if (t) return [g, t]; }
  return [];
};
function trackCard(g, t) {
  const k = KINDS[t.kind] || KINDS.custom, f = FORM[t.kind] || FORM.custom, pct = trackPct(t), tv = sumV(t, today());
  const lines = [];
  if (isDeals(t)) {
    if (t.target > 0) lines.push(`${dealsDone(t).length} of ${t.target} ${t.unit} completed`);
    lines.push(`Completed value ${money(booked(t))}`, `Received ${money(received(t))}${t.money > 0 ? ' of ' + money(t.money) : ''}`);
  } else {
    if (t.target > 0) lines.push(`${val(sumV(t), t.unit)} of ${val(t.target, t.unit)}`);
    if (t.money > 0 || sumAmt(t)) lines.push(`Money: ${money(received(t))}${t.money > 0 ? ' of ' + money(t.money) : ''}`);
    if (t.daily > 0) lines.push(`Today: ${val(tv, t.unit)} / ${val(t.daily, t.unit)} daily goal ${tv >= t.daily ? '✓' : ''}`);
  }
  const st = trackStreak(t);
  const unset = !t.detail && !t.daily && !t.target && !t.money && !t.logs.length && !(t.items || []).length;
  const deals = isDeals(t) ? `<ul class="deals">${(t.items || []).map(d =>
    `<li><button class="chip st-${d.status}" data-cycle="${esc(t.id)}:${esc(d.id)}">${DEAL_STATUS[d.status]}</button>
      <button class="body" data-deal="${esc(t.id)}:${esc(d.id)}"><span>${esc(d.name)}</span><small>${money(d.amount)}${d.note ? ' · ' + esc(d.note.slice(0, 40)) : ''}</small></button></li>`).join('')}</ul>
    <button class="slot small" data-newdeal="${esc(t.id)}">＋ Add ${esc(f.deals.toLowerCase())}</button>` : '';
  return `<div class="track">
    <div class="sectionhead"><h4>${k[0]} ${esc(t.title)}</h4>
      <span class="row"><button class="btn ${isDeals(t) ? '' : 'primary'}" data-log="${esc(t.id)}">${isDeals(t) ? 'Daily update' : 'Log'}</button><button class="btn" data-edittrack="${esc(t.id)}" aria-label="Edit">✎</button></span></div>
    ${t.detail ? `<p class="small muted">🎯 ${esc(t.detail)}</p>` : ''}
    <div class="bar"><i style="width:${pct}%"></i></div>
    ${unset ? '<p class="small unset">⚠️ Goal not written yet. Tap ✎ and fill it in.</p>' : ''}
    <p class="small">${lines.map(esc).join(' · ') || (unset ? '' : 'Tap Log to record your first entry.')}${st ? ` · 🔥 ${st} day${st > 1 ? 's' : ''}` : ''}</p>
    ${deals}
    ${t.logs.length ? `<details><summary class="small">Journal & history (${t.logs.length})</summary><ul class="history">${[...t.logs].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 20).map(l =>
      `<li><div><b>${esc(fmt(l.d, { day: 'numeric', month: 'short' }))}</b>${isDeals(t) ? '' : ' · ' + esc(val(l.v, t.unit))}${l.amt ? ' · ' + money(l.amt) : ''}${l.note ? `<br><small class="muted">${esc(l.note)}</small>` : ''}</div></li>`).join('')}</ul></details>` : ''}
  </div>`;
}
function dailyRows(g) {
  return (g.tracks || []).map(t => {
    const k = KINDS[t.kind] || KINDS.custom, tv = sumV(t, selected), ok = t.daily > 0 && tv >= t.daily;
    return `<li class="item ${ok ? 'done' : ''}"><button class="check ${ok ? 'on' : ''}" data-log="${esc(t.id)}" aria-label="Log">${ok ? '✓' : '＋'}</button>
      <button class="body" data-log="${esc(t.id)}"><span>${k[0]} ${esc(t.title)}</span>
      <small>${t.daily > 0 ? `${esc(val(tv, t.unit))} / ${esc(val(t.daily, t.unit))} today` : tv ? esc(val(tv, t.unit)) + ' today' : 'Tap to log'}</small></button></li>`;
  }).join('');
}

const activeGoals = () => data.goals.filter(g => !g.achieved);
const plainGoals = () => data.goals.filter(g => !g.achieved && !g.area);

// The three main life areas always exist, so the user never has to create them.
function ensureAreas() {
  let changed = false;
  for (const a of ['personal', 'finance', 'skill']) {
    if (data.goals.some(g => g.area === a)) continue;
    const tracks = a !== 'personal' ? [] : ['exercise', 'diet', 'book', 'meditation'].map(k =>
      ({ id: uid(), kind: k, title: KINDS[k][1], detail: '', unit: KINDS[k][2], daily: 0, target: 0, money: 0, logs: [] }));
    data.goals.push({ id: uid(), title: AREAS[a][1], type: 'other', area: a, tracks, why: '', target: 0, current: 0,
      unit: a === 'finance' ? '₹' : '', achieved: false, start: today(), end: addDays(today(), 364), images: [], steps: [], log: {} });
    changed = true;
  }
  return changed;
}
const AREA_ORDER = ['personal', 'finance', 'skill'];

/* ---------- login ---------- */
const getAccounts = async () => (await Store.get('accounts')) || {};
const pinInput = (name, label, auto) =>
  `<label>${label}<input name="${name}" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="${auto}" required></label>`;

async function showAuth(mode) {
  nav.hidden = true;
  const accounts = await getAccounts();
  const emails = Object.keys(accounts);
  mode = mode || (emails.length ? 'login' : 'signup');
  const last = (await Store.get('lastUser')) || emails[0] || '';
  const signup = mode === 'signup', reset = mode === 'reset';
  const creating = signup || reset;
  const needCode = Cloud.on && creating;
  app.innerHTML = `
    <section class="auth">
      <img src="icons/icon-192.png" alt="" width="88" height="88">
      <h1>Goal-2027</h1>
      <p class="muted">Your planner and private introspection diary</p>
      <form id="authForm" class="card" data-mode="${mode}">
        <h2>${signup ? 'Create your account' : reset ? 'Reset password' : 'Welcome back'}</h2>
        ${signup ? '<label>Your name<input name="name" maxlength="40" autocomplete="given-name"></label>' : ''}
        <label>Email<input name="email" type="email" required autocomplete="email" value="${esc(signup ? '' : last)}"></label>
        ${needCode ? `<button type="button" class="btn wide" data-code="${mode}">✉️ Email me a code</button>
          <label>6-digit code from your mail<input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required></label>` : ''}
        ${pinInput('pin', reset ? 'New 4-digit password' : '4-digit password', creating ? 'new-password' : 'current-password')}
        ${creating ? pinInput('pin2', 'Repeat password', 'new-password') : ''}
        <button class="btn primary wide">${signup ? 'Start my journey' : reset ? 'Set new password' : 'Unlock'}</button>
        <p class="error" id="authError" role="alert"></p>
        <button type="button" class="link" data-auth="${mode === 'login' ? 'signup' : 'login'}">${mode === 'login' ? 'Create a new account' : 'I already have an account'}</button>
        ${mode === 'login' ? '<button type="button" class="link" data-forgot>Forgot password?</button>' : ''}
      </form>
      ${Cloud.on ? '' : '<label class="link filebtn">Restore from a backup file<input type="file" accept="application/json,.json" id="restore" hidden></label>'}
      <p class="muted small">${Cloud.on ? 'Your planner is saved on this phone and synced to the app owner’s Google Drive.' : 'Your goals and diary stay on this phone. Nothing is uploaded.'}</p>
      ${installButton()}
    </section>`;

  $('#authForm').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), button = e.target.querySelector('.primary');
    const email = f.get('email').trim().toLowerCase(), pin = f.get('pin');
    const fail = msg => { $('#authError').textContent = msg; button.disabled = false; };
    if (!/^\d{4}$/.test(pin)) return fail('Password must be exactly 4 digits.');
    if (creating && pin !== f.get('pin2')) return fail('The two passwords do not match.');
    fail('');
    button.disabled = true;
    const all = await getAccounts();
    let acc = all[email];
    let token = '';

    if (Cloud.on) {
      try {
        const res = await Cloud.call(mode, { email, pin, code: f.get('code') });
        token = res.token;
        acc = null;
      } catch (err) {
        // Offline unlock works for an account already used on this phone.
        if (!(mode === 'login' && err.code === 'offline' && acc)) return fail(err.message);
      }
    } else if (signup && acc) return fail('This email already has an account here. Please log in.');
    else if (!signup && !acc) return fail('No account for this email on this phone.');

    if (!Cloud.on && !signup || Cloud.on && !token) {
      const wait = Math.ceil((acc.lockedUntil - Date.now()) / 1000);
      if (wait > 0) return fail(`Too many wrong tries. Wait ${wait} seconds.`);
      const ok = (await Store.hashPin(pin, acc.salt)) === acc.hash;
      acc.fails = ok ? 0 : acc.fails + 1;
      if (acc.fails >= 5) { acc.lockedUntil = Date.now() + 60000; acc.fails = 0; }
      await Store.set('accounts', all);
      if (!ok) return fail('Wrong password.');
    } else {
      await setLocalPin(email, pin);
      if (signup) {
        const existing = await Store.get('data:' + email);
        const name = f.get('name').trim();
        await Store.set('data:' + email, existing && Cloud.on ? existing : { ...blank(), name });
      }
      navigator.storage?.persist?.();
    }
    if (token) {
      const old = signup ? null : await Store.get('sync:' + email);
      // Phone data that was never synced must not be silently replaced by the cloud copy.
      const unsynced = signup || (!old && !!(await Store.get('data:' + email)));
      await Store.set('sync:' + email, { rev: 0, dirty: unsynced, uploaded: [], ...old, token });
    }
    await enter(email);
  };
}

async function setLocalPin(email, pin) {
  const all = await getAccounts(), salt = Store.newSalt();
  all[email] = { salt, hash: await Store.hashPin(pin, salt), fails: 0, lockedUntil: 0 };
  await Store.set('accounts', all);
}

async function enter(email) {
  await openData(email);
  await Store.set('lastUser', email);
  sessionStorage.setItem('g27', email);
  selected = today();
  calMonth = selected.slice(0, 7);
  nav.hidden = false;
  if (location.hash && location.hash !== '#today') location.hash = '#today';
  else render();
  sync();
}

function lock() {
  sessionStorage.removeItem('g27');
  clearTimeout(pushTimer);
  user = data = meta = null;
  sheet.close();
  showAuth('login');
}

async function eraseAccount(email) {
  const all = await getAccounts();
  delete all[email];
  await Store.set('accounts', all);
  await Store.del('data:' + email);
  await Store.del('sync:' + email);
  await Store.del('lastUser');
}

/* ---------- views ---------- */
function weekStrip() {
  const start = addDays(selected, -((parse(selected).getDay() + 6) % 7));
  return `<div class="week">${Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i), s = score(d);
    return `<button data-day="${d}" class="${d === selected ? 'sel' : ''} ${d === today() ? 'now' : ''}">
      <small>${fmt(d, { weekday: 'narrow' })}</small><b>${parse(d).getDate()}</b>
      <i class="${s.total ? (s.done === s.total ? 'full' : 'some') : ''}"></i></button>`;
  }).join('')}</div>`;
}

function itemRow(i) {
  const [icon, label] = CATS[i.cat] || CATS.other;
  const time = i.start ? `${i.start}${i.end ? '–' + i.end : ''} · ` : '';
  const done = isDone(i, selected);
  return `<li class="item ${done ? 'done' : ''}">
    <button class="check" data-toggle="${esc(i.id)}" aria-label="${done ? 'Mark not done' : 'Mark done'}">${done ? '✓' : ''}</button>
    <button class="body" data-edit="${esc(i.id)}"><span>${esc(i.title)}</span>
      <small>${esc(time)}${icon} ${label}${i.repeat !== 'none' ? ' · 🔁' : ''}${i.notes ? ' · 📝' : ''}</small></button></li>`;
}

// Things planned yesterday that were never ticked off, offered once on today's page.
function missedYesterday() {
  const y = addDays(today(), -1);
  return itemsOn(y).filter(i => !isDone(i, y));
}

function viewToday() {
  const [autoTheme, color] = THEMES[parse(selected).getDay()];
  const s = score(selected), pct = s.total ? Math.round(s.done / s.total * 100) : 0;
  const items = itemsOn(selected);
  const rank = g => (g.area ? AREA_ORDER.indexOf(g.area) : 9);
  const goals = activeGoals().filter(g => g.start <= selected && selected <= g.end && (!g.area || g.tracks.length))
    .sort((a, b) => rank(a) - rank(b));
  const goalIds = new Set(goals.map(g => g.id));
  const others = items.filter(i => !goalIds.has(i.goalId));
  const free = MAX_GOALS - plainGoals().length;
  const entry = data.diary[selected];

  return `
    <header class="hero" style="--theme:${color}">
      <p>${data.name ? 'Hello, ' + esc(data.name) + ' · ' : ''}🔥 ${streak()} day streak</p>
      <h1>${esc(fmt(selected))}</h1>
      <input id="theme" maxlength="60" value="${esc(data.themes[selected] || '')}" placeholder="Theme: ${autoTheme}" aria-label="Theme of the day">
      <div class="bar"><i style="width:${pct}%"></i></div>
      <p>${s.total ? `${s.done} of ${s.total} completed (${pct}%)` : 'Nothing planned yet'}</p>
    </header>
    ${weekStrip()}
    <form class="card quickplan" data-quickplan>
      <input name="title" maxlength="120" placeholder="Quick add: what will you do ${selected === today() ? 'today' : 'on this day'}?" required>
      <input name="start" type="time" aria-label="Time (optional)">
      <button class="btn primary">Add</button>
    </form>
    ${selected === today() && missedYesterday().length ? `<div class="card missed"><h3>↩️ Not finished yesterday</h3><ul>${missedYesterday().map(i =>
      `<li><span>${esc(i.title)}</span><button class="btn" data-carry="${esc(i.id)}">Move to today</button></li>`).join('')}</ul></div>` : ''}
    <h2 class="section">🎯 Today's goals & actions</h2>
    ${goals.map(g => `
      <article class="card goalday">
        <h3>${AREAS[g.area]?.[0] || GOAL_TYPES[g.type] || '⭐'} ${esc(g.title)}</h3>
        <ul>${dailyRows(g)}${items.filter(i => i.goalId === g.id).map(itemRow).join('')}</ul>
        ${g.area ? '' : `<form class="quick" data-quick="${esc(g.id)}">
          <input name="title" maxlength="120" placeholder="Add an action for ${selected === today() ? 'today' : 'this day'}" required>
          <button class="btn">Add</button>
        </form>`}
      </article>`).join('')}
    ${free > 0 ? `<button class="slot" data-newgoal>＋ Add a goal (${free} of ${MAX_GOALS} free)</button>`
      : goals.length ? '' : '<p class="empty">No goals are running on this date.</p>'}
    <div class="sectionhead"><h2 class="section">🗓️ Schedule & plans</h2><button class="btn primary" data-newitem>＋ Add</button></div>
    ${others.length ? `<ul class="card">${others.map(itemRow).join('')}</ul>`
      : '<p class="empty">Add meetings, meditation, exercise or any plan with a time slot.</p>'}
    <a class="card diarylink" href="#diary">${entry ? MOODS[entry.mood] || '📔' : '📔'} <span>${entry ? 'Read or edit this day’s reflection' : 'How was your day? Write your reflection'}</span> ›</a>`;
}

function viewCalendar() {
  const first = parse(calMonth + '-01');
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells = Array(lead).fill('<span></span>');
  for (let n = 1; n <= count; n++) {
    const d = `${calMonth}-${String(n).padStart(2, '0')}`, s = score(d);
    cells.push(`<button data-open="${d}" class="${d === selected ? 'sel' : ''} ${d === today() ? 'now' : ''}">
      <b>${n}</b><small>${s.total ? `${s.done}/${s.total}` : ''}</small><em>${data.diary[d] ? MOODS[data.diary[d].mood] || '✎' : ''}</em></button>`);
  }
  return `<header class="top"><button class="btn" data-month="-1" aria-label="Previous month">‹</button>
      <h1>${esc(fmt(calMonth + '-01', { month: 'long', year: 'numeric' }))}</h1>
      <button class="btn" data-month="1" aria-label="Next month">›</button></header>
    <div class="card month">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="dow">${d}</span>`).join('')}${cells.join('')}</div>
    <p class="muted small center">Tap a date to plan it. Numbers show tasks done / planned.</p>`;
}

function goalCard(g) {
  const pct = goalProgress(g);
  const left = daysBetween(today(), g.end);
  const when = g.achieved ? 'Achieved 🎉' : left < 0 ? 'Time is over' : left === 0 ? 'Last day' : `${left} days left`;
  return `<article class="card goal">
    <div class="sectionhead"><h3>${AREAS[g.area]?.[0] || GOAL_TYPES[g.type] || '⭐'} ${esc(g.title)}</h3><button class="btn" data-editgoal="${esc(g.id)}">Edit</button></div>
    ${AREAS[g.area] ? `<p class="areatag">${esc(AREAS[g.area][1])}</p>` : ''}
    <p class="muted small">${esc(fmt(g.start, { day: 'numeric', month: 'short', year: 'numeric' }))} → ${esc(fmt(g.end, { day: 'numeric', month: 'short', year: 'numeric' }))} · ${when}</p>
    ${g.why ? `<p>${esc(g.why)}</p>` : ''}
    ${g.images.length ? `<div class="photos">${g.images.map((src, i) => `<img src="${esc(src)}" alt="Goal picture ${i + 1}" data-zoom>`).join('')}</div>` : ''}
    <div class="bar"><i style="width:${pct}%"></i></div>
    <p class="small">${g.target > 0 ? `${esc(val(g.current, g.unit))} / ${esc(val(g.target, g.unit))} (${pct}%)` : g.achieved ? '100%' : g.steps?.length ? `${pct}% of steps done` : `${pct}% of time used`}</p>
    ${pace(g) ? `<p class="pace ${pace(g).cls}">${esc(pace(g).text)}</p>` : ''}
    ${g.steps?.length ? `<ul class="steps">${g.steps.map((s, n) => `<li><button class="check sm ${s.done ? 'on' : ''}" data-step="${esc(g.id)}:${n}" aria-label="Toggle step">${s.done ? '✓' : ''}</button><span class="${s.done ? 'struck' : ''}">${esc(s.t)}</span></li>`).join('')}</ul>` : ''}
    ${Object.keys(g.log || {}).length ? `<details><summary class="small">Progress history</summary><ul class="history">${Object.entries(g.log).sort().reverse().slice(0, 15).map(([d, v]) =>
      `<li><span>${esc(fmt(d, { day: 'numeric', month: 'short' }))}</span><b>${esc(v)} ${esc(g.unit)}</b></li>`).join('')}</ul></details>` : ''}
    ${AREAS[g.area] ? `<h4 class="trackhead">${esc(AREAS[g.area][2])}s (${g.tracks.length})</h4>${g.tracks.map(t => trackCard(g, t)).join('')}
      <button class="slot" data-newtrack="${esc(g.id)}">＋ ${esc(AREAS[g.area][3])}</button>` : ''}
    <div class="row">
      ${g.target > 0 && !g.achieved && !g.tracks?.length ? `<button class="btn" data-bump="${esc(g.id)}:1">＋1</button><button class="btn" data-progress="${esc(g.id)}">Update progress</button>` : ''}
      <button class="btn ${g.achieved ? '' : 'primary'}" data-achieve="${esc(g.id)}">${g.achieved ? 'Reopen' : 'Mark achieved'}</button>
    </div></article>`;
}

function areaCard(g) {
  const [icon, label, noun, addText] = AREAS[g.area];
  const pct = goalProgress(g);
  let intro = '';
  if (g.area === 'personal') intro = 'Every habit has its own goal. Tap ✎ to write what the goal is (for example "10 pages a day" or "20 minutes"), then tap Log every day and write what you learnt.';
  if (g.area === 'finance') intro = g.target > 0
    ? `Main target ${money(g.target)}. Earned so far ${money(g.current)} (${Math.min(100, Math.round(g.current / g.target * 100))}%).`
    : 'Tap Edit and set your main money target (for example ₹5 Cr). Then add micro targets under it.';
  if (g.area === 'skill') intro = 'Add each skill you want to master. Set the hours you will give it, and log what you learnt every day.';
  const p = g.area === 'finance' ? pace(g) : null;
  let plan = '';
  if (g.area === 'finance' && g.target > 0) {
    const left = Math.max(1, daysBetween(today(), g.end) + 1), remain = Math.max(0, g.target - g.current);
    const planned = g.tracks.reduce((n, t) => n + (t.money || 0), 0);
    plan = `<div class="plan"><b>Your plan in numbers</b>
      <p>Still to earn: <b>${money(remain)}</b> in ${left} days. That is about <b>${money(remain / (left / 30))}</b> a month or <b>${money(remain / left)}</b> a day.</p>
      <p class="${planned < g.target ? 'unset' : 'okline'}">${planned >= g.target ? 'Your micro targets cover the full target ✓'
        : `Your micro targets add up to ${money(planned)}. ${money(g.target - planned)} of your target has no plan yet. Add more micro targets.`}</p></div>`;
  }
  return `<article class="card goal area" id="area-${g.area}">
    <div class="sectionhead"><h3>${icon} ${esc(label)}</h3><button class="btn" data-editgoal="${esc(g.id)}">Edit</button></div>
    <p class="small muted">${esc(intro)}</p>
    ${g.area === 'finance' && g.target > 0 ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}
    ${p ? `<p class="pace ${p.cls}">${esc(p.text)}</p>` : ''}
    ${plan}
    ${g.why ? `<p class="small">${esc(g.why)}</p>` : ''}
    ${g.tracks.map(t => trackCard(g, t)).join('') || `<p class="empty">Nothing added yet.</p>`}
    <button class="slot" data-newtrack="${esc(g.id)}">＋ ${esc(addText)}</button>
  </article>`;
}

function viewGoals() {
  const areas = AREA_ORDER.map(a => data.goals.find(g => g.area === a)).filter(Boolean);
  const plain = plainGoals(), done = data.goals.filter(g => g.achieved && !g.area);
  return `<header class="top"><h1>My goals</h1></header>
    ${areas.map(areaCard).join('')}
    <h2 class="section">Other goals <span class="pill">${plain.length} / ${MAX_GOALS}</span></h2>
    ${plain.map(goalCard).join('') || '<p class="empty">Any other goal you want to track: buy a vehicle, finish a course…</p>'}
    ${plain.length < MAX_GOALS ? '<button class="slot" data-newgoal>＋ Add another goal</button>' : ''}
    ${done.length ? `<h2 class="section">🏆 Achieved</h2>${done.map(goalCard).join('')}` : ''}`;
}

function viewDiary() {
  const e = data.diary[selected] || {};
  const area = (name, label, hint) =>
    `<label>${label}<textarea name="${name}" rows="3" maxlength="5000" placeholder="${hint}">${esc(e[name] || '')}</textarea></label>`;
  const past = Object.keys(data.diary).sort().reverse();
  return `<header class="top"><button class="btn" data-shift="-1" aria-label="Previous day">‹</button>
      <h1>${esc(fmt(selected, { day: 'numeric', month: 'long' }))}</h1>
      <button class="btn" data-shift="1" aria-label="Next day">›</button></header>
    <form class="card" id="diary">
      <p>How do you feel?</p>
      <div class="moods">${MOODS.map((m, i) => `<label><input type="radio" name="mood" value="${i}" ${e.mood === i ? 'checked' : ''}><span>${m}</span></label>`).join('')}</div>
      ${area('feel', 'What are you feeling?', 'Right now I feel…')}
      ${area('think', 'What are you thinking?', 'On my mind…')}
      ${area('day', 'How did you complete your day?', 'What went well, what did not…')}
      ${area('grateful', 'One thing you are grateful for', 'I am thankful for…')}
      ${area('tomorrow', 'What will you do better tomorrow?', 'Tomorrow I will…')}
      <p class="muted small" id="saved">Saves automatically as you write.</p>
    </form>
    ${past.length ? `<h2 class="section">Past reflections (${past.length})</h2>
      <input id="diarySearch" type="search" placeholder="Search your reflections…" aria-label="Search reflections">
      <ul class="card" id="pastList">${past.map(d => {
      const x = data.diary[d];
      return `<li data-text="${esc(Object.values(x).join(' ').toLowerCase())}"><button class="entry" data-day="${esc(d)}"><b>${MOODS[x.mood] || '📔'} ${esc(fmt(d, { day: 'numeric', month: 'short', year: 'numeric' }))}</b>
        <small>${esc((x.day || x.think || x.feel || x.grateful || x.tomorrow || '').slice(0, 90))}</small></button></li>`;
    }).join('')}</ul>` : ''}`;
}

function viewSettings() {
  return `<header class="top"><h1>More</h1></header>
    <div class="card"><p class="muted small">Signed in as</p><p><b>${esc(user)}</b></p>
      <button class="btn wide" data-act="lock">🔒 Lock app</button>
      <button class="btn wide" data-act="pin">Change 4-digit password</button></div>
    ${Cloud.on ? `<div class="card"><h3>Cloud sync</h3><p class="small" id="syncState">${esc(syncState || (meta?.dirty ? 'Waiting to sync…' : 'Connected'))}</p>
      <button class="btn wide" data-act="sync">🔄 Sync now</button></div>` : ''}
    <div class="card"><h3>Backup</h3>
      <p class="small">${Cloud.on ? 'You can also keep your own copy as a file.' : 'Everything is stored only on this phone. Save a backup file regularly, so you can restore it on a new phone.'}</p>
      <button class="btn primary wide" data-act="backup">⬇️ Download backup</button>
      <label class="btn wide filebtn">⬆️ Restore backup<input type="file" accept="application/json,.json" id="restore" hidden></label>
      <p class="muted small">The backup file is not encrypted and includes your diary. Keep it private.</p></div>
    <div class="card"><h3>Install on your phone</h3>
      <p class="small"><b>Android (Chrome):</b> menu ⋮ → “Add to Home screen” → Install.<br><b>iPhone (Safari):</b> Share → “Add to Home Screen”.</p>
      ${installButton()}</div>
    <div class="card"><h3>Start fresh</h3>
      <p class="small">Clears all goals, plans, micro targets and diary entries, and sets up the three main goal sections again from today. You stay logged in, and the cloud copy is replaced too.</p>
      <button class="btn danger wide" data-act="fresh">🧹 Clear all data and start from today</button></div>
    <div class="card"><button class="btn danger wide" data-act="erase">Delete my account and data</button></div>`;
}

function installButton() {
  return installPrompt ? '<button type="button" class="btn primary wide" data-act="install">📲 Install app</button>' : '';
}

const VIEWS = { today: viewToday, calendar: viewCalendar, goals: viewGoals, stats: viewStats, diary: viewDiary, settings: viewSettings };
let lastView;
function render() {
  if (!user) return;
  const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'today';
  const y = window.scrollY;
  app.innerHTML = VIEWS[name]();
  nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.hash === '#' + name));
  window.scrollTo(0, name === lastView ? y : 0);
  lastView = name;
}

/* ---------- sheets (dialogs) ---------- */
function openSheet(html) {
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
}
const sheetHead = title => `<div class="sectionhead"><h2>${title}</h2><button type="button" class="btn" data-close aria-label="Close">✕</button></div>`;
const options = (map, current, label = v => v) =>
  Object.entries(map).map(([k, v]) => `<option value="${k}" ${k === current ? 'selected' : ''}>${label(v)}</option>`).join('');

function itemSheet(item) {
  const i = item || { title: '', cat: 'plan', start: '', end: '', repeat: 'none', goalId: '' };
  const goals = data.goals.filter(g => !g.achieved || g.id === i.goalId);
  openSheet(`<form id="itemForm">${sheetHead(item ? 'Edit' : 'New plan')}
    <label>What will you do?<input name="title" required maxlength="120" value="${esc(i.title)}"></label>
    <label>Type<select name="cat">${options(CATS, i.cat, v => v.join(' '))}</select></label>
    <div class="row"><label>From<input type="time" name="start" value="${esc(i.start)}"></label>
      <label>To<input type="time" name="end" value="${esc(i.end)}"></label></div>
    <label>Repeat<select name="repeat">${options(REPEATS, i.repeat)}</select></label>
    <label>For goal<select name="goalId"><option value="">No goal</option>${goals.map(g => `<option value="${esc(g.id)}" ${g.id === i.goalId ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>
    <label>Notes (optional)<textarea name="notes" rows="2" maxlength="500" placeholder="Details, place, link…">${esc(i.notes || '')}</textarea></label>
    ${item && item.repeat !== 'none' ? '<p class="muted small">Saving changes every day of this repeating item.</p>' : ''}
    <button class="btn primary wide">Save</button>
    ${item && item.repeat === 'none' ? '<button type="button" class="btn wide" data-tomorrow>Move to tomorrow</button>' : ''}
    ${item ? (item.repeat !== 'none' ? '<button type="button" class="btn wide" data-skip>Remove only this day</button>' : '') +
      `<button type="button" class="btn danger wide" data-delete>${item.repeat !== 'none' ? 'Delete every day' : 'Delete'}</button>` : ''}
  </form>`);

  const form = $('#itemForm');
  form.onsubmit = e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    v.title = v.title.trim();
    if (!v.title) return;
    if (v.start && v.end && v.end <= v.start) return toast('End time must be after start time.');
    const goal = data.goals.find(g => g.id === v.goalId);
    v.until = goal && v.repeat !== 'none' ? goal.end : '';
    if (item) Object.assign(item, v);
    else data.items.push({ id: uid(), date: selected, done: [], skip: [], ...v });
    save(); sheet.close(); render();
  };
  form.querySelector('[data-tomorrow]')?.addEventListener('click', () => {
    item.date = addDays(item.date, 1);
    item.done = [];
    save(); sheet.close(); render(); toast('Moved to tomorrow.');
  });
  form.querySelector('[data-skip]')?.addEventListener('click', () => {
    (item.skip ||= []).push(selected);
    item.done = item.done.filter(d => d !== selected);
    save(); sheet.close(); render();
  });
  form.querySelector('[data-delete]')?.addEventListener('click', () => {
    if (!confirm('Delete this item?')) return;
    data.items = data.items.filter(x => x !== item);
    save(); sheet.close(); render();
  });
}

function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1000 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}

function goalSheet(goal) {
  if (!goal && plainGoals().length >= MAX_GOALS) return toast(`You can run up to ${MAX_GOALS} goals at a time.`);
  const g = goal || { title: '', type: 'other', area: '', tracks: [], why: '', target: '', current: 0, unit: '', start: today(), end: addDays(today(), 89), images: [] };
  const a = g.area;
  let images = [...g.images];
  const days = daysBetween(g.start, g.end) + 1;
  openSheet(`<form id="goalForm">${sheetHead(goal ? 'Edit goal' : 'New goal')}
    <label>${a ? 'Name' : 'My goal'}<input name="title" required maxlength="100" placeholder="e.g. Complete this book" value="${esc(g.title)}"></label>
    <input type="hidden" name="area" value="${esc(g.area || '')}">
    ${a ? '' : `<label>Kind<select name="type">${options(GOAL_TYPES, g.type, v => v)}</select></label>`}
    <label>${a ? 'Why does this matter to you?' : 'Why does it matter?'}<textarea name="why" rows="2" maxlength="500">${esc(g.why)}</textarea></label>
    ${a === 'finance' ? `<label>Main money target (₹)<input name="target" type="number" min="0" step="any" inputmode="decimal" placeholder="50000000 (= 5 Cr)" value="${esc(g.target || '')}"></label><input type="hidden" name="unit" value="₹">`
      : a ? '<input type="hidden" name="target" value="0"><input type="hidden" name="unit" value="">'
      : `<div class="row"><label>Target number<input name="target" type="number" min="0" step="any" inputmode="decimal" placeholder="300" value="${esc(g.target || '')}"></label>
      <label>Unit<input name="unit" maxlength="12" placeholder="pages, ₹, km" value="${esc(g.unit)}"></label></div>`}
    <div class="row"><label>Start date<input name="start" type="date" required value="${esc(g.start)}"></label>
      <label>Days (30–365)<input name="days" type="number" min="30" max="365" required inputmode="numeric" value="${days}"></label></div>
    <div class="chips">${[30, 90, 180, 365].map(n => `<button type="button" class="btn" data-days="${n}">${n} days</button>`).join('')}</div>
    ${a ? '<input type="hidden" name="steps" value="">' : `<label>Steps to reach it (one per line, optional)<textarea name="steps" rows="3" maxlength="800" placeholder="Buy the book&#10;Read 10 pages a day&#10;Finish the last chapter">${esc((g.steps || []).map(s => s.t).join('\n'))}</textarea></label>`}
    <label class="btn wide filebtn">🖼️ Add pictures<input type="file" accept="image/*" multiple id="pics" hidden></label>
    <div class="photos" id="previews"></div>
    <button class="btn primary wide">Save goal</button>
    ${goal && !a ? '<button type="button" class="btn danger wide" data-delete>Delete goal</button>' : ''}
  </form>`);

  const form = $('#goalForm');
  form.querySelector('.chips').onclick = e => {
    const b = e.target.closest('[data-days]');
    if (b) form.elements.days.value = b.dataset.days;
  };
  const kind = form.elements.type;
  if (kind) [...kind.options].forEach(o => { o.textContent = `${GOAL_TYPES[o.value]} ${o.value}`; });
  const preview = () => {
    $('#previews').innerHTML = images.map((src, i) =>
      `<button type="button" class="thumb" data-remove="${i}" aria-label="Remove picture ${i + 1}"><img src="${esc(src)}" alt=""><span>✕</span></button>`).join('');
  };
  preview();
  $('#previews').onclick = e => {
    const b = e.target.closest('[data-remove]');
    if (b) { images.splice(Number(b.dataset.remove), 1); preview(); }
  };
  $('#pics').onchange = async e => {
    for (const file of e.target.files) {
      if (images.length >= 6) { toast('Up to 6 pictures per goal.'); break; }
      try { images.push(await shrink(file)); } catch { toast('That picture could not be read.'); }
    }
    e.target.value = '';
    preview();
  };
  form.onsubmit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    if (!f.title.trim()) return;
    const v = {
      title: f.title.trim(), type: f.type || 'other', area: f.area, tracks: goal?.tracks || [], why: f.why.trim(), unit: f.unit.trim(), target: Number(f.target) || 0,
      start: f.start, end: addDays(f.start, Number(f.days) - 1), images,
      steps: f.steps.split('\n').map(t => t.trim()).filter(Boolean).slice(0, 15)
        .map(t => ({ t: t.slice(0, 80), done: !!goal?.steps?.find(s => s.t === t.slice(0, 80))?.done }))
    };
    if (v.area === 'finance' && !v.unit) v.unit = '₹';
    if (goal) {
      Object.assign(goal, v);
      recount(goal);
      data.items.filter(i => i.goalId === goal.id && i.repeat !== 'none').forEach(i => { i.until = goal.end; });
    } else data.goals.push({ id: uid(), current: 0, achieved: false, ...v });
    save(); sheet.close(); render();
  };
  form.querySelector('[data-delete]')?.addEventListener('click', () => {
    if (!confirm('Delete this goal and its actions? This cannot be undone.')) return;
    data.goals = data.goals.filter(x => x !== goal);
    data.items = data.items.filter(i => i.goalId !== goal.id);
    save(); sheet.close(); render();
  });
}

function trackSheet(g, track) {
  const first = kindsOf(g.area)[0][0];
  const t = track || { kind: first, title: '', detail: '', unit: KINDS[first][2], daily: '', target: '', money: '' };
  const kinds = kindsOf(g.area);
  openSheet(`<form id="trackForm">${sheetHead(track ? 'Edit' : AREAS[g.area][2])}
    ${kinds.length > 1 ? `<label>Type<select name="kind">${kinds.map(([k, v]) => `<option value="${k}" ${k === t.kind ? 'selected' : ''}>${v[0]} ${v[1]}</option>`).join('')}</select></label>` : `<input type="hidden" name="kind" value="${kinds[0][0]}">`}
    <div id="kindFields"></div>
    <button class="btn primary wide">Save</button>
    ${track ? '<button type="button" class="btn danger wide" data-delete>Delete (and its history)</button>' : ''}</form>`);
  const form = $('#trackForm');
  const keep = {};
  const draw = () => {
    [...form.querySelectorAll('#kindFields [name]')].forEach(el => { keep[el.name] = el.value; });
    const kind = form.elements.kind.value, f = FORM[kind], k = KINDS[kind];
    const v = n => esc(keep[n] ?? (t.kind === kind ? t[n] || '' : ''));
    $('#kindFields').innerHTML = `
      <label>${esc(k[3])}<input name="title" required maxlength="80" value="${v('title')}" placeholder="${esc(f.title)}"></label>
      <label>${esc(f.detail || 'What exactly is your goal here? (write it in your own words)')}<textarea name="detail" rows="2" maxlength="300">${v('detail')}</textarea></label>
      ${f.unit ? `<label>Unit<input name="unit" maxlength="12" value="${v('unit')}" placeholder="pages, km, glasses"></label>` : `<input type="hidden" name="unit" value="${esc(k[2])}">`}
      ${f.daily ? `<label>${esc(f.daily[0])}<input name="daily" type="number" min="0" step="any" inputmode="decimal" value="${v('daily')}" placeholder="${esc(f.daily[1])}"></label>` : ''}
      ${f.target ? `<label>${esc(f.target[0])}<input name="target" type="number" min="0" step="any" inputmode="decimal" value="${v('target')}" placeholder="${esc(f.target[1])}"></label>` : ''}
      ${f.money && g.area === 'finance' ? `<label>${esc(f.money[0])}<input name="money" type="number" min="0" step="any" inputmode="decimal" value="${v('money')}" placeholder="${esc(f.money[1])}"></label>` : ''}
      ${f.deals ? `<p class="muted small">After saving, add each ${esc(f.deals.toLowerCase())} one by one with its own amount and status.</p>` : ''}`;
  };
  draw();
  form.elements.kind.onchange = draw;
  form.onsubmit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const v = { kind: f.kind, title: f.title.trim(), detail: (f.detail || '').trim(), unit: (f.unit || '').trim(), daily: Number(f.daily) || 0, target: Number(f.target) || 0, money: Number(f.money) || 0 };
    if (!v.title) return;
    if (track) Object.assign(track, v);
    else g.tracks.push({ id: uid(), logs: [], items: [], ...v });
    recount(g); save(); sheet.close(); render();
  };
  form.querySelector('[data-delete]')?.addEventListener('click', () => {
    if (!confirm('Delete this and all its logged history?')) return;
    g.tracks = g.tracks.filter(x => x !== track);
    recount(g); save(); sheet.close(); render();
  });
}

function dealSheet(g, t, deal) {
  const label = FORM[t.kind].deals, d = deal || { name: '', amount: '', status: 'planned', note: '' };
  openSheet(`<form id="dealForm">${sheetHead(deal ? 'Edit ' + esc(label.toLowerCase()) : 'New ' + esc(label.toLowerCase()))}
    <label>${esc(label)} name<input name="name" required maxlength="80" value="${esc(d.name)}"></label>
    <label>Deal value (₹)<input name="amount" type="number" min="0" step="any" inputmode="decimal" required value="${esc(d.amount)}"></label>
    <label>Status<select name="status">${options(DEAL_STATUS, d.status)}</select></label>
    <label>Notes (client, site, next step…)<textarea name="note" rows="3" maxlength="300">${esc(d.note)}</textarea></label>
    <button class="btn primary wide">Save</button>
    ${deal ? '<button type="button" class="btn danger wide" data-delete>Delete</button>' : ''}</form>`);
  const form = $('#dealForm');
  form.onsubmit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const v = { name: f.name.trim(), amount: Number(f.amount) || 0, status: f.status, note: f.note.trim() };
    if (!v.name) return;
    if (deal) Object.assign(deal, v); else (t.items ||= []).push({ id: uid(), ...v });
    recount(g); save(); sheet.close(); render();
  };
  form.querySelector('[data-delete]')?.addEventListener('click', () => {
    t.items = t.items.filter(x => x !== deal);
    recount(g); save(); sheet.close(); render();
  });
}

function logSheet(g, t) {
  const k = KINDS[t.kind] || KINDS.custom, fin = g.area === 'finance', deals = isDeals(t);
  const mine = t.logs.find(l => l.d === selected);
  openSheet(`<form id="logForm">${sheetHead(esc(k[0] + ' ' + t.title))}
    ${t.detail ? `<p class="small muted">🎯 ${esc(t.detail)}</p>` : ''}
    <p class="small">${esc(fmt(selected, { weekday: 'long', day: 'numeric', month: 'long' }))}${t.daily > 0 ? ` · daily goal ${esc(val(t.daily, t.unit))}` : ''}</p>
    ${deals ? '' : `<label>How much did you do${t.unit ? ' (' + esc(t.unit) + ')' : ''}?<input name="v" type="number" min="0" step="any" inputmode="decimal" required value="${esc(mine?.v ?? (t.daily || ''))}"></label>`}
    ${fin && !deals ? `<label>Money received / earned today (₹)<input name="amt" type="number" min="0" step="any" inputmode="decimal" value="${esc(mine?.amt || '')}"></label>` : ''}
    <label>${deals ? 'Today’s update: ' : ''}${esc(k[4])}<textarea name="note" rows="4" maxlength="1000" ${deals ? 'required' : ''}>${esc(mine?.note || '')}</textarea></label>
    <button class="btn primary wide">Save today's log</button>
    ${mine ? '<button type="button" class="btn danger wide" data-delete>Remove this day’s log</button>' : ''}</form>`);
  const form = $('#logForm');
  form.onsubmit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const entry = { d: selected, v: deals ? 1 : Number(f.v) || 0, amt: Number(f.amt) || 0, note: f.note.trim() };
    t.logs = t.logs.filter(l => l.d !== selected).concat(entry);
    recount(g); save(); sheet.close(); render();
    toast(t.daily > 0 && entry.v >= t.daily ? 'Daily goal done! 🎉' : 'Logged ✓');
  };
  form.querySelector('[data-delete]')?.addEventListener('click', () => {
    t.logs = t.logs.filter(l => l.d !== selected);
    recount(g); save(); sheet.close(); render();
  });
}

function progressSheet(g) {
  openSheet(`<form id="progressForm">${sheetHead('Update progress')}
    <label>Done so far (${esc(g.unit || 'units')}, target ${esc(g.target)})
      <input name="current" type="number" min="0" step="any" inputmode="decimal" required value="${esc(g.current)}"></label>
    <button class="btn primary wide">Save</button></form>`);
  $('#progressForm').onsubmit = e => {
    e.preventDefault();
    g.current = Number(new FormData(e.target).get('current')) || 0;
    (g.log ||= {})[today()] = g.current;
    if (g.current >= g.target) toast('Target reached. Mark it achieved! 🎉');
    save(); sheet.close(); render();
  };
}

function pinSheet() {
  openSheet(`<form id="pinForm">${sheetHead('Change password')}
    ${pinInput('old', 'Current password', 'current-password')}
    ${pinInput('pin', 'New 4-digit password', 'new-password')}
    <button class="btn primary wide">Change</button></form>`);
  $('#pinForm').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), acc = (await getAccounts())[user];
    const old = f.get('old'), pin = f.get('pin');
    if (!/^\d{4}$/.test(pin)) return toast('Use exactly 4 digits.');
    if (Cloud.on) {
      try {
        meta.token = (await Cloud.call('changePin', { email: user, token: meta.token, old, pin })).token;
        await writeMeta();
      } catch (err) { return toast(err.message); }
    } else if ((await Store.hashPin(old, acc.salt)) !== acc.hash) return toast('Current password is wrong.');
    await setLocalPin(user, pin);
    sheet.close(); toast('Password changed.');
  };
}

/* ---------- backup ---------- */
function download() {
  const blob = new Blob([JSON.stringify({ app: 'goal-2027', version: 1, email: user, data })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `goal-2027-backup-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Rebuild a backup field by field, so a damaged or hostile file cannot inject anything unexpected.
function clean(d) {
  const str = (v, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '');
  const date = v => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
  const time = v => (/^\d{2}:\d{2}$/.test(v) ? v : '');
  const id = v => str(v, 40).replace(/[^\w-]/g, '');
  const dates = v => (Array.isArray(v) ? v.filter(date) : []);
  const out = { ...blank(), name: str(d.name, 40) };
  out.goals = (Array.isArray(d.goals) ? d.goals : []).filter(g => g && date(g.start) && date(g.end)).map(g => ({
    id: id(g.id), title: str(g.title, 100), type: GOAL_TYPES[g.type] ? g.type : 'other', why: str(g.why, 500),
    unit: str(g.unit, 12), target: Number(g.target) || 0, current: Number(g.current) || 0, achieved: !!g.achieved,
    start: g.start, end: g.end,
    log: Object.fromEntries(Object.entries(g.log || {}).filter(([k, v]) => date(k) && Number.isFinite(v))),
    images: (Array.isArray(g.images) ? g.images : []).filter(s => typeof s === 'string' && s.startsWith('data:image/')).slice(0, 6),
    area: AREAS[g.area] ? g.area : '',
    tracks: (Array.isArray(g.tracks) ? g.tracks : []).filter(t => t && typeof t.title === 'string').slice(0, 30).map(t => ({
      id: id(t.id), kind: KINDS[t.kind] ? t.kind : 'custom', title: str(t.title, 80), detail: str(t.detail, 300), unit: str(t.unit, 12),
      daily: Number(t.daily) || 0, target: Number(t.target) || 0, money: Number(t.money) || 0,
      items: (Array.isArray(t.items) ? t.items : []).filter(x => x && typeof x.name === 'string').slice(0, 200).map(x => ({
        id: id(x.id), name: str(x.name, 80), amount: Number(x.amount) || 0, status: DEAL_STATUS[x.status] ? x.status : 'planned', note: str(x.note, 300) })),
      logs: (Array.isArray(t.logs) ? t.logs : []).filter(l => l && date(l.d) && Number.isFinite(l.v)).slice(-1500)
        .map(l => ({ d: l.d, v: l.v, amt: Number(l.amt) || 0, note: str(l.note, 1000) }))
    })),
    steps: (Array.isArray(g.steps) ? g.steps : []).filter(s => s && typeof s.t === 'string').slice(0, 15).map(s => ({ t: str(s.t, 80), done: !!s.done }))
  }));
  out.items = (Array.isArray(d.items) ? d.items : []).filter(i => i && date(i.date)).map(i => ({
    id: id(i.id), title: str(i.title, 120), cat: CATS[i.cat] ? i.cat : 'other', repeat: REPEATS[i.repeat] ? i.repeat : 'none',
    date: i.date, until: date(i.until), start: time(i.start), end: time(i.end), goalId: id(i.goalId),
    done: dates(i.done), skip: dates(i.skip), notes: str(i.notes, 500)
  }));
  for (const [k, e] of Object.entries(d.diary || {})) {
    if (date(k) && e) out.diary[k] = {
      mood: [0, 1, 2, 3, 4].includes(e.mood) ? e.mood : null,
      feel: str(e.feel), think: str(e.think), day: str(e.day), grateful: str(e.grateful), tomorrow: str(e.tomorrow)
    };
  }
  for (const [k, v] of Object.entries(d.themes || {})) if (date(k)) out.themes[k] = str(v, 60);
  return out;
}

async function restore(file) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
    if (parsed.app !== 'goal-2027' || !parsed.data) throw new Error('not a backup');
  } catch { return toast('This is not a Goal-2027 backup file.'); }

  if (user) {
    if (!confirm('Replace everything in this account with the backup?')) return;
    data = clean(parsed.data);
    await save();
    toast('Backup restored.');
    return render();
  }
  const email = String(parsed.email || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return toast('The backup has no email.');
  const all = await getAccounts();
  if (all[email]) return toast('Log in first, then restore from the More tab.');
  openSheet(`<form id="restoreForm">${sheetHead('Restore backup')}<p>${esc(email)}</p>
    ${pinInput('pin', 'Set a 4-digit password', 'new-password')}<button class="btn primary wide">Restore</button></form>`);
  $('#restoreForm').onsubmit = async e => {
    e.preventDefault();
    const pin = new FormData(e.target).get('pin');
    if (!/^\d{4}$/.test(pin)) return toast('Use exactly 4 digits.');
    const salt = Store.newSalt();
    all[email] = { salt, hash: await Store.hashPin(pin, salt), fails: 0, lockedUntil: 0 };
    await Store.set('accounts', all);
    await Store.set('data:' + email, clean(parsed.data));
    sheet.close();
    await enter(email);
  };
}

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const zoom = e.target.closest('[data-zoom]');
  if (zoom) return openSheet(`${sheetHead('Picture')}<img class="full" src="${esc(zoom.src)}" alt="">`);
  const el = e.target.closest('button');
  if (!el) return;
  const d = el.dataset;
  if ('close' in d) return sheet.close();
  if (d.auth) return showAuth(d.auth);
  if (d.code) {
    const input = $('#authForm [name=email]');
    if (!input.reportValidity() || !input.value) return;
    el.disabled = true;
    try {
      await Cloud.call('sendCode', { email: input.value.trim().toLowerCase(), purpose: d.code });
      toast('Code sent. Check your mail (and spam).');
    } catch (err) { toast(err.message); }
    el.disabled = false;
    return;
  }
  if ('forgot' in d) {
    if (Cloud.on) return showAuth('reset');
    const email = $('#authForm [name=email]').value.trim().toLowerCase();
    if (!(await getAccounts())[email]) return toast('Type the account email first.');
    if (confirm('The password cannot be recovered. Erase this account and ALL its goals and diary from this phone? This cannot be undone.')) {
      await eraseAccount(email);
      showAuth();
    }
    return;
  }
  if (d.act === 'install') {
    installPrompt?.prompt();
    installPrompt = null;
    el.remove();
    return;
  }
  if (!user) return;

  if (d.day) { selected = d.day; render(); }
  else if (d.open) { selected = d.open; location.hash = '#today'; }
  else if (d.month) {
    const m = parse(calMonth + '-01');
    m.setMonth(m.getMonth() + Number(d.month));
    calMonth = iso(m).slice(0, 7);
    render();
  }
  else if (d.shift) { selected = addDays(selected, Number(d.shift)); render(); }
  else if (d.toggle) {
    const item = data.items.find(i => i.id === d.toggle);
    if (isDone(item, selected)) item.done = item.done.filter(x => x !== selected);
    else {
      if (selected > today()) return toast('You can tick this off when the day comes.');
      item.done.push(selected);
      const s = score(selected);
      toast(s.done === s.total ? 'All done for the day! 🎉' : 'Completed ✓');
    }
    save(); render();
  }
  else if (d.newdeal) { const [g, t] = findTrack(d.newdeal); dealSheet(g, t); }
  else if (d.deal) { const [tid, did] = d.deal.split(':'), [g, t] = findTrack(tid); dealSheet(g, t, t.items.find(x => x.id === did)); }
  else if (d.cycle) {
    const [tid, did] = d.cycle.split(':'), [g, t] = findTrack(tid), x = t.items.find(i => i.id === did), order = Object.keys(DEAL_STATUS);
    x.status = order[(order.indexOf(x.status) + 1) % order.length];
    recount(g); save(); render(); toast(DEAL_STATUS[x.status]);
  }
  else if (d.newtrack) trackSheet(data.goals.find(g => g.id === d.newtrack));
  else if (d.edittrack) { const [g, t] = findTrack(d.edittrack); trackSheet(g, t); }
  else if (d.log) { const [g, t] = findTrack(d.log); logSheet(g, t); }
  else if (d.step) {
    const [id, n] = d.step.split(':'), g = data.goals.find(x => x.id === id);
    g.steps[n].done = !g.steps[n].done;
    if (g.steps.every(s => s.done) && !g.target) toast('All steps done. Mark the goal achieved! 🎉');
    save(); render();
  }
  else if (d.bump) {
    const g = data.goals.find(x => x.id === d.bump.split(':')[0]);
    g.current = Math.round((g.current + 1) * 1000) / 1000;
    (g.log ||= {})[today()] = g.current;
    if (g.current >= g.target) toast('Target reached. Mark it achieved! 🎉');
    save(); render();
  }
  else if (d.carry) {
    const item = data.items.find(i => i.id === d.carry), y = addDays(today(), -1);
    if (item.repeat === 'none') item.date = today();
    else {
      (item.skip ||= []).push(y);
      data.items.push({ ...item, id: uid(), date: today(), repeat: 'none', until: '', done: [], skip: [] });
    }
    save(); render(); toast('Moved to today.');
  }
  else if (d.edit) itemSheet(data.items.find(i => i.id === d.edit));
  else if ('newitem' in d) itemSheet();
  else if ('newgoal' in d) goalSheet();
  else if (d.editgoal) goalSheet(data.goals.find(g => g.id === d.editgoal));
  else if (d.progress) progressSheet(data.goals.find(g => g.id === d.progress));
  else if (d.achieve) {
    const g = data.goals.find(x => x.id === d.achieve);
    if (g.achieved && !g.area && plainGoals().length >= MAX_GOALS) return toast(`Only ${MAX_GOALS} goals can run at once.`);
    g.achieved = !g.achieved;
    if (g.achieved) toast('Congratulations! 🏆');
    save(); render();
  }
  else if (d.act === 'fresh') {
    if (!confirm('Clear ALL goals, plans, micro targets and diary entries and start fresh from today?\n\nThis cannot be undone. Download a backup first if unsure.')) return;
    if (!confirm('Last check: really erase everything and start again?')) return;
    data = { ...blank(), name: data.name };
    ensureAreas();
    selected = today();
    await save();
    location.hash = '#goals';
    render();
    toast('Fresh start. Set your goals! 🎯');
  }
  else if (d.act === 'lock') lock();
  else if (d.act === 'pin') pinSheet();
  else if (d.act === 'backup') download();
  else if (d.act === 'sync') sync();
  else if (d.act === 'erase') {
    if (!confirm(`Delete ${user} and ALL goals, plans and diary? This cannot be undone.`)) return;
    if (Cloud.on) {
      const pin = prompt('Type your 4-digit password to delete the cloud account too.');
      if (!pin) return;
      try { await Cloud.call('deleteAccount', { email: user, token: meta.token, pin }); }
      catch (err) { return toast(err.message); }
    }
    await saving;
    await eraseAccount(user);
    lock();
    showAuth();
  }
});

document.addEventListener('submit', e => {
  if ('quickplan' in e.target.dataset) {
    e.preventDefault();
    const f = new FormData(e.target), title = f.get('title').trim();
    if (!title) return;
    data.items.push({ id: uid(), date: selected, title, cat: 'plan', goalId: '', repeat: 'none', until: '', start: f.get('start') || '', end: '', done: [], skip: [], notes: '' });
    save(); render(); toast('Added ✓');
    return;
  }
  const goalId = e.target.dataset.quick;
  if (!goalId) return;
  e.preventDefault();
  const title = new FormData(e.target).get('title').trim();
  if (!title) return;
  data.items.push({ id: uid(), date: selected, title, cat: 'goal', goalId, repeat: 'none', until: '', start: '', end: '', done: [], skip: [] });
  save(); render();
});

document.addEventListener('input', e => {
  if (!user) return;
  if (e.target.id === 'diarySearch') {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#pastList li').forEach(li => { li.hidden = !!q && !li.dataset.text.includes(q); });
    return;
  }
  if (e.target.id === 'theme') {
    const v = e.target.value.trim();
    if (v) data.themes[selected] = v; else delete data.themes[selected];
    save();
  }
  const form = e.target.closest('#diary');
  if (form) {
    const f = Object.fromEntries(new FormData(form));
    f.mood = 'mood' in f ? Number(f.mood) : null;
    const empty = f.mood === null && !['feel', 'think', 'day', 'grateful', 'tomorrow'].some(k => f[k].trim());
    if (empty) delete data.diary[selected]; else data.diary[selected] = f;
    save().then(() => { const s = $('#saved'); if (s) s.textContent = 'Saved ✓'; });
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'restore' && e.target.files[0]) {
    restore(e.target.files[0]);
    e.target.value = '';
  }
});

window.addEventListener('hashchange', () => { sheet.close(); render(); });
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installPrompt = e;
  const host = $('.auth');
  if (host && !host.querySelector('[data-act=install]')) host.insertAdjacentHTML('beforeend', installButton());
});

// Lock again after 5 minutes in the background.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (user && hiddenAt && Date.now() - hiddenAt > 300000) lock();
  else sync();
});
window.addEventListener('online', sync);

(async () => {
  if ('serviceWorker' in navigator) {
    // Pick up new versions by themselves: check often, and reload once a new one takes over.
    const hadWorker = !!navigator.serviceWorker.controller;
    let updated = false;
    const reloadIfIdle = () => { if (updated && !busy()) location.reload(); };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadWorker) return;
      updated = true;
      reloadIfIdle();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) reloadIfIdle(); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      setInterval(check, 10 * 60 * 1000);
    });
  }
  const email = sessionStorage.getItem('g27');
  if (email && (await getAccounts())[email]) { await openData(email); nav.hidden = false; render(); sync(); }
  else showAuth();
})().catch(() => { app.innerHTML = '<p class="empty">Storage is blocked. Open this app in a normal (not private) browser window.</p>'; });
