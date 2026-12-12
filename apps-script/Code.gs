/**
 * Order Tracker backend - paste this into Extensions > Apps Script
 * from inside your Google Sheet, then Deploy > New deployment > Web app.
 *
 * Execute as: Me      Who has access: Anyone
 *
 * Set SECRET below to any long random string and enter the same value in the app.
 *
 * Two tabs are used and created automatically:
 *   Customers - one row per person
 *   Orders    - one row per order, linked to a customer by customerId
 *               (customerName is filled in for readability in the sheet)
 */
const SECRET = 'CHANGE-ME-to-a-long-random-string';

const TABS = {
  Customers: ['id', 'createdAt', 'updatedAt'],
  Orders: ['id', 'createdAt', 'updatedAt', 'customerId', 'customerName'],
};

function doGet(e) {
  return handle_(() => {
    auth_(e.parameter.token);
    if (e.parameter.action !== 'list') throw new Error('Unknown action');
    return { customers: readAll_('Customers'), orders: readAll_('Orders') };
  });
}

function doPost(e) {
  return handle_(() => {
    const body = JSON.parse(e.postData.contents);
    auth_(body.token);
    if (!TABS[body.sheet]) throw new Error('Unknown sheet');
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (body.action === 'add') return { record: add_(body.sheet, body.record) };
      if (body.action === 'update') return { record: update_(body.sheet, body.record) };
      if (body.action === 'delete') return remove_(body.sheet, body.id);
      throw new Error('Unknown action');
    } finally {
      lock.releaseLock();
    }
  });
}

function handle_(fn) {
  let out;
  try {
    out = Object.assign({ ok: true }, fn());
  } catch (err) {
    out = { ok: false, error: String(err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function auth_(token) {
  if (!token || token !== SECRET) throw new Error('Invalid access token');
}

function sheet_(tab) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(tab);
  if (!sh) sh = ss.insertSheet(tab);
  if (sh.getLastColumn() === 0) {
    sh.getRange(1, 1, 1, TABS[tab].length).setValues([TABS[tab]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function headers_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
}

// Adds a column for any key the sheet doesn't have yet, so new app fields just work.
function ensureColumns_(sh, keys) {
  const headers = headers_(sh);
  const missing = keys.filter((k) => headers.indexOf(k) === -1);
  if (missing.length) {
    sh.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
  }
  return headers.concat(missing);
}

// Sheets turns date-looking text into real dates. Convert them back so the app
// always sees 'yyyy-MM-dd' for plain dates and ISO text for timestamps.
function cellOut_(v) {
  if (!(v instanceof Date)) return v;
  const tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  if (Utilities.formatDate(v, tz, 'HH:mm:ss') === '00:00:00') {
    return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  }
  return v.toISOString();
}

// All-digit text (phone numbers, zip codes) is stored as text so leading zeros
// and formatting survive. Numbers sent by the app (amounts) stay numbers.
function cellIn_(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' && /^\d+$/.test(v)) return "'" + v;
  return v;
}

function readAll_(tab) {
  const sh = sheet_(tab);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const headers = headers_(sh);
  const rows = sh.getRange(2, 1, last - 1, headers.length).getValues();
  return rows
    .map((r) => {
      const o = {};
      headers.forEach((h, i) => (o[h] = cellOut_(r[i])));
      return o;
    })
    .filter((o) => o.id !== '');
}

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function rowFrom_(headers, rec) {
  return headers.map((h) => cellIn_(rec[h]));
}

function customerName_(customerId) {
  const c = readAll_('Customers').filter((x) => String(x.id) === String(customerId))[0];
  if (!c) throw new Error('Customer not found');
  return [c.firstName, c.lastName].filter(String).join(' ');
}

function add_(tab, rec) {
  const sh = sheet_(tab);
  const now = new Date().toISOString();
  const out = Object.assign({}, rec, { id: Utilities.getUuid(), createdAt: now, updatedAt: now });
  if (tab === 'Orders') out.customerName = customerName_(out.customerId);
  const headers = ensureColumns_(sh, Object.keys(out));
  sh.appendRow(rowFrom_(headers, out));
  return out;
}

function update_(tab, rec) {
  const sh = sheet_(tab);
  const row = findRow_(sh, rec.id);
  if (row === -1) throw new Error('Record not found');
  const merged = Object.assign({}, rec);
  if (tab === 'Orders' && rec.customerId !== undefined) merged.customerName = customerName_(rec.customerId);
  const headers = ensureColumns_(sh, Object.keys(merged));
  const existing = sh.getRange(row, 1, 1, headers.length).getValues()[0];
  const out = {};
  headers.forEach((h, i) => (out[h] = cellOut_(existing[i])));
  Object.keys(merged).forEach((k) => {
    if (k !== 'id' && k !== 'createdAt') out[k] = merged[k];
  });
  out.updatedAt = new Date().toISOString();
  sh.getRange(row, 1, 1, headers.length).setValues([rowFrom_(headers, out)]);
  if (tab === 'Customers') syncOrderNames_(out.id, [out.firstName, out.lastName].filter(String).join(' '));
  return out;
}

// When a customer is renamed, refresh the customerName shown on their orders.
function syncOrderNames_(customerId, name) {
  const sh = sheet_('Orders');
  const last = sh.getLastRow();
  if (last < 2) return;
  const headers = ensureColumns_(sh, ['customerId', 'customerName']);
  const idCol = headers.indexOf('customerId') + 1;
  const nameCol = headers.indexOf('customerName') + 1;
  const ids = sh.getRange(2, idCol, last - 1, 1).getValues();
  const names = sh.getRange(2, nameCol, last - 1, 1).getValues();
  let changed = false;
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(customerId) && names[i][0] !== name) {
      names[i][0] = name;
      changed = true;
    }
  }
  if (changed) sh.getRange(2, nameCol, last - 1, 1).setValues(names);
}

function remove_(tab, id) {
  const sh = sheet_(tab);
  const row = findRow_(sh, id);
  if (row === -1) throw new Error('Record not found');
  if (tab === 'Customers') {
    const hasOrders = readAll_('Orders').some((o) => String(o.customerId) === String(id));
    if (hasOrders) throw new Error('This customer still has orders. Delete or reassign them first.');
  }
  sh.deleteRow(row);
  return {};
}
