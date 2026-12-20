/**
 * Goal-2027 backend (Google Apps Script).
 * Google Sheet "goal-2027 accounts": one row per user (no plain passwords).
 * Google Drive folder "goal-2027 data": one folder per user with planner data and pictures.
 * Deploy: Deploy > New deployment > Web app > Execute as "Me", access "Anyone".
 */
const COLS = ['email', 'salt', 'hash', 'fails', 'locks', 'lockedUntil', 'tokens', 'folderId', 'fileId', 'rev', 'updated'];
const MAX_DOC = 4 * 1000 * 1000;
const MAX_MAILS_PER_DAY = 60;

// Run this once from the editor to grant permissions and create the sheet and folder.
function setup() {
  sheet_();
  root_();
  logsBook_();
  MailApp.getRemainingDailyQuota();
  Logger.log('Ready. Now deploy as a Web app.');
}

function doGet() {
  return reply_({ ok: true, app: 'goal-2027' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    const req = JSON.parse(e.postData.contents);
    const handler = ACTIONS[req.action];
    if (!handler) fail_('bad', 'Unknown request.');
    return reply_(Object.assign({ ok: true }, handler(req)));
  } catch (err) {
    if (err.code) return reply_({ ok: false, error: err.code, message: err.message });
    console.error(err && err.stack || err);
    return reply_({ ok: false, error: 'server', message: 'Server error. Please try again.' });
  } finally {
    lock.releaseLock();
  }
}

const ACTIONS = {
  sendCode(req) {
    const email = email_(req.email);
    const user = find_(email);
    if (req.purpose === 'signup' && user) fail_('exists', 'This email already has an account. Please log in.');
    if (req.purpose === 'reset' && !user) fail_('none', 'No account for this email.');
    const cache = CacheService.getScriptCache();
    if (cache.get('wait:' + email)) fail_('wait', 'A code was just sent. Wait one minute.');

    const props = PropertiesService.getScriptProperties();
    const day = 'mails:' + new Date().toISOString().slice(0, 10);
    const sent = Number(props.getProperty(day) || 0);
    if (sent >= MAX_MAILS_PER_DAY) fail_('quota', 'Too many codes sent today. Try tomorrow.');

    const code = String(100000 + parseInt(random_().slice(0, 8), 16) % 900000);
    MailApp.sendEmail(email, 'Your Goal-2027 code: ' + code,
      'Your Goal-2027 verification code is ' + code + '.\nIt works for 10 minutes.\n\nIf you did not ask for it, ignore this mail.');
    props.setProperty(day, String(sent + 1));
    cache.put('code:' + email, JSON.stringify({ code: code, tries: 0, until: Date.now() + 600000 }), 600);
    cache.put('wait:' + email, '1', 60);
    return {};
  },

  signup(req) {
    const email = email_(req.email), pin = pin_(req.pin);
    if (find_(email)) fail_('exists', 'This email already has an account. Please log in.');
    useCode_(email, req.code);
    const folder = root_().createFolder(email);
    const salt = random_();
    const user = { row: 0, email: email, salt: salt, hash: hash_(pin, salt), fails: 0, locks: 0, lockedUntil: 0,
      tokens: '', folderId: folder.getId(), fileId: '', rev: 0, updated: new Date().toISOString() };
    const token = addToken_(user);
    write_(user);
    return { token: token, rev: 0 };
  },

  reset(req) {
    const email = email_(req.email), pin = pin_(req.pin);
    const user = find_(email);
    if (!user) fail_('none', 'No account for this email.');
    useCode_(email, req.code);
    user.salt = random_();
    user.hash = hash_(pin, user.salt);
    user.fails = user.locks = user.lockedUntil = 0;
    user.tokens = '';
    const token = addToken_(user);
    write_(user);
    return { token: token, rev: Number(user.rev) };
  },

  login(req) {
    const user = find_(email_(req.email));
    if (!user) fail_('none', 'No account for this email. Create one first.');
    checkPin_(user, pin_(req.pin));
    const token = addToken_(user);
    write_(user);
    return { token: token, rev: Number(user.rev) };
  },

  load(req) {
    const user = auth_(req);
    const rev = Number(user.rev);
    if (rev === req.rev || !user.fileId) return { rev: rev };
    return { rev: rev, doc: JSON.parse(DriveApp.getFileById(user.fileId).getBlob().getDataAsString()) };
  },

  save(req) {
    const user = auth_(req);
    const rev = Number(user.rev);
    if (req.base !== rev) {
      return { conflict: true, rev: rev, doc: JSON.parse(DriveApp.getFileById(user.fileId).getBlob().getDataAsString()) };
    }
    const text = JSON.stringify(req.doc);
    if (!req.doc || text.length > MAX_DOC) fail_('size', 'Planner data is too large to sync.');
    if (user.fileId) DriveApp.getFileById(user.fileId).setContent(text);
    else user.fileId = DriveApp.getFolderById(user.folderId).createFile('planner.json', text, 'application/json').getId();
    user.rev = rev + 1;
    user.updated = new Date().toISOString();
    write_(user);
    try { logRows_(user.email, req.doc); } catch (err) { console.error('log sheet: ' + err); }
    return { rev: rev + 1 };
  },

  putImage(req) {
    const user = auth_(req), name = imageName_(req.id);
    if (typeof req.data !== 'string' || req.data.indexOf('data:image/') !== 0 || req.data.length > 1500000) {
      fail_('size', 'Picture is not valid or too large.');
    }
    const folder = DriveApp.getFolderById(user.folderId);
    if (!folder.getFilesByName(name).hasNext()) folder.createFile(name, req.data, 'text/plain');
    return {};
  },

  getImage(req) {
    const user = auth_(req);
    const files = DriveApp.getFolderById(user.folderId).getFilesByName(imageName_(req.id));
    if (!files.hasNext()) fail_('none', 'Picture not found.');
    return { data: files.next().getBlob().getDataAsString() };
  },

  changePin(req) {
    const user = auth_(req);
    checkPin_(user, pin_(req.old));
    user.salt = random_();
    user.hash = hash_(pin_(req.pin), user.salt);
    user.tokens = '';
    const token = addToken_(user);
    write_(user);
    return { token: token };
  },

  deleteAccount(req) {
    const user = auth_(req);
    checkPin_(user, pin_(req.pin));
    DriveApp.getFolderById(user.folderId).setTrashed(true);
    try {
      const tab = logsBook_().getSheetByName(user.email);
      if (tab && logsBook_().getSheets().length > 1) logsBook_().deleteSheet(tab);
      else if (tab) tab.clear();
    } catch (err) { console.error('log sheet: ' + err); }
    sheet_().deleteRow(user.row);
    return {};
  }
};

/* ---------- helpers ---------- */
function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function fail_(code, message) {
  const err = new Error(message);
  err.code = code;
  throw err;
}
function email_(v) {
  const email = String(v || '').trim().toLowerCase();
  if (email.length > 100 || !/^[a-z0-9][a-z0-9._%+-]*@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) fail_('bad', 'Enter a valid email.');
  return email;
}
function pin_(v) {
  if (!/^\d{4}$/.test(String(v))) fail_('bad', 'Password must be exactly 4 digits.');
  return String(v);
}
function imageName_(id) {
  if (!/^[a-f0-9]{64}$/.test(String(id))) fail_('bad', 'Bad picture id.');
  return 'img-' + id + '.txt';
}
function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function random_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}
// A secret kept outside the sheet, so the sheet alone cannot be used to guess passwords.
function pepper_() {
  const props = PropertiesService.getScriptProperties();
  let value = props.getProperty('pepper');
  if (!value) {
    value = random_();
    props.setProperty('pepper', value);
  }
  return value;
}
function hash_(text, salt) {
  return hex_(Utilities.computeHmacSha256Signature(salt + ':' + text, pepper_()));
}

function checkPin_(user, pin) {
  const wait = Math.ceil((Number(user.lockedUntil) - Date.now()) / 60000);
  if (wait > 0) fail_('locked', 'Too many wrong tries. Wait ' + wait + ' minutes, or use "Forgot password".');
  if (hash_(pin, user.salt) === user.hash) {
    user.fails = user.locks = user.lockedUntil = 0;
    return;
  }
  user.fails = Number(user.fails) + 1;
  if (user.fails >= 5) {
    // 15 minutes, then 30, 60... up to one day.
    user.lockedUntil = Date.now() + Math.min(15 * Math.pow(2, Number(user.locks)), 1440) * 60000;
    user.locks = Number(user.locks) + 1;
    user.fails = 0;
  }
  write_(user);
  fail_('pin', 'Wrong password.');
}

function useCode_(email, code) {
  const cache = CacheService.getScriptCache();
  const saved = JSON.parse(cache.get('code:' + email) || 'null');
  if (!saved || saved.until < Date.now()) fail_('code', 'The code has expired. Ask for a new one.');
  if (saved.code !== String(code).trim()) {
    saved.tries += 1;
    if (saved.tries >= 5) cache.remove('code:' + email);
    else cache.put('code:' + email, JSON.stringify(saved), Math.ceil((saved.until - Date.now()) / 1000));
    fail_('code', 'Wrong code.');
  }
  cache.remove('code:' + email);
}

// Keeps the last 5 signed-in devices.
function addToken_(user) {
  const token = random_();
  const list = String(user.tokens).split(',').filter(String);
  list.push(hash_(token, user.email));
  user.tokens = list.slice(-5).join(',');
  return token;
}
function auth_(req) {
  const user = find_(email_(req.email));
  if (!user || String(user.tokens).split(',').indexOf(hash_(String(req.token), user.email)) < 0) {
    fail_('auth', 'Please log in again.');
  }
  return user;
}

function sheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('sheetId');
  if (id) return SpreadsheetApp.openById(id).getSheets()[0];
  const book = SpreadsheetApp.create('goal-2027 accounts');
  const sheet = book.getSheets()[0];
  sheet.getRange(1, 1, sheet.getMaxRows(), COLS.length).setNumberFormat('@');
  sheet.appendRow(COLS);
  props.setProperty('sheetId', book.getId());
  return sheet;
}
function root_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('folderId');
  if (id) return DriveApp.getFolderById(id);
  const folder = DriveApp.createFolder('goal-2027 data');
  props.setProperty('folderId', folder.getId());
  return folder;
}
function find_(email) {
  const rows = sheet_().getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (rows[i][0] === email) {
      const user = { row: i + 1 };
      COLS.forEach(function (name, c) { user[name] = rows[i][c]; });
      return user;
    }
  }
  return null;
}
function write_(user) {
  const sheet = sheet_();
  if (!user.row) user.row = sheet.getLastRow() + 1;
  sheet.getRange(user.row, 1, 1, COLS.length).setNumberFormat('@')
    .setValues([COLS.map(function (name) { return String(user[name]); })]);
}

/* ---------- readable log sheet: one tab per user, one row per daily log ---------- */
const LOG_HEAD = ['Date', 'Area', 'Goal', 'Micro target', 'Type', 'Amount', 'Unit', 'Money (Rs)', 'Note'];
function logsBook_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('logsId');
  if (id) return SpreadsheetApp.openById(id);
  const book = SpreadsheetApp.create('goal-2027 logs');
  props.setProperty('logsId', book.getId());
  return book;
}
function logRows_(email, doc) {
  const rows = [];
  (doc.goals || []).forEach(function (g) {
    (g.tracks || []).forEach(function (t) {
      (t.logs || []).forEach(function (l) {
        rows.push([String(l.d), String(g.area || ''), String(g.title || ''), String(t.title || ''), String(t.kind || ''),
          String(l.v), String(t.unit || ''), String(l.amt || 0), String(l.note || '')]);
      });
    });
  });
  rows.sort(function (a, b) { return a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0; });
  const book = logsBook_();
  let tab = book.getSheetByName(email);
  if (!tab) {
    tab = book.insertSheet(email);
    const first = book.getSheets()[0];
    if (first.getName() !== email && first.getLastRow() === 0 && book.getSheets().length > 1) book.deleteSheet(first);
  }
  tab.clear();
  const all = [LOG_HEAD].concat(rows);
  // Text format, so a note that starts with "=" is stored as text and never runs as a formula.
  tab.getRange(1, 1, all.length, LOG_HEAD.length).setNumberFormat('@').setValues(all);
  tab.setFrozenRows(1);
  tab.getRange(1, 1, 1, LOG_HEAD.length).setFontWeight('bold');
}
