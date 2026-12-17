'use strict';

// Only the desktop main process opens these files. A single row holds the same
// versioned document as a portable backup, including any embedded recipe photos.
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const APP_ID = 0x53565232; // SVR2

function validate(text) {
  if (typeof text !== 'string') throw Error('Expected cookbook text.');
  const data = JSON.parse(text);
  const string = s => typeof s === 'string';
  const lines = values => Array.isArray(values) && values.every(string);
  const validRows = (rows, valid) =>
    Array.isArray(rows) && rows.every(row => row && string(row.id) &&
      /^[a-zA-Z0-9-]{1,70}$/.test(row.id) && valid(row)) &&
    new Set(rows.map(row => row.id)).size === rows.length;
  if (data?.version !== 1 ||
      !validRows(data.recipes, r => string(r.title) && r.title.trim() &&
        string(r.category) && r.category.trim() && lines(r.ingredients) &&
        lines(r.steps) && string(r.notes) && string(r.source) &&
        typeof r.favorite === 'boolean' && (!r.photo || (string(r.photo) &&
          /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(r.photo)))) ||
      !validRows(data.list, i => string(i.text) && string(i.from) &&
        typeof i.done === 'boolean')) {
    throw Error('Invalid or unsupported cookbook.');
  }
  return text;
}

function localDay() {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map(n => String(n).padStart(2, '0')).join('-');
}

function snapshot(folder, day, text) {
  const dir = path.join(folder, 'Backups');
  fs.mkdirSync(dir, { recursive: true });
  const name = 'Savor-' + day + '.json';
  const tmp = path.join(dir, name + '.' + randomUUID() + '.tmp');
  try {
    fs.writeFileSync(tmp, text, { flag: 'wx', flush: true, mode: 0o600 });
    fs.renameSync(tmp, path.join(dir, name));
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  const others = fs.readdirSync(dir, { withFileTypes: true })
    .filter(f => f.isFile() && f.name !== name && /^Savor-\d{4}-\d{2}-\d{2}\.json$/.test(f.name))
    .map(f => f.name).sort().reverse();
  for (const old of others.slice(6)) fs.unlinkSync(path.join(dir, old));
}

function openStore(folder, legacyJsonPath) {
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, 'savor.sqlite3');
  const exists = fs.statSync(file, { throwIfNoEntry: false });
  // Read and validate the old file before creating a new database. An existing
  // database always takes precedence, even if the old file later changes.
  let legacy = null;
  if (!exists && legacyJsonPath && fs.statSync(legacyJsonPath, { throwIfNoEntry: false })) {
    legacy = validate(fs.readFileSync(legacyJsonPath, 'utf8').replace(/^\uFEFF/, ''));
  }
  const db = new DatabaseSync(file);
  let backedUpDay = '', closed = false;

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const value = work();
      db.exec('COMMIT');
      return value;
    } catch (err) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw err;
    }
  }

  function load() {
    const row = db.prepare('SELECT revision, document AS text FROM cookbook WHERE slot = 1').get();
    if (!row || !Number.isSafeInteger(row.revision) || row.revision < 0 ||
        (row.revision === 0) !== (row.text === null)) throw Error('Damaged cookbook database.');
    if (row.text !== null) validate(row.text);
    return { text: row.text, revision: row.revision };
  }

  // A recovery file failure never undoes or masks a committed database save.
  function recoveryWarning(text, refresh = false) {
    const day = localDay();
    if (text === null || (!refresh && backedUpDay === day)) return false;
    try {
      snapshot(folder, day, text);
      backedUpDay = day;
      return false;
    } catch {
      return true;
    }
  }

  function save(text, expectedRevision) {
    validate(text);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw Error('Invalid cookbook revision.');
    const revision = transaction(() => {
      const row = load();
      if (row.revision !== expectedRevision) {
        throw Error('A newer cookbook has already been saved. Reopen Savor before editing again.');
      }
      const result = db.prepare(
        'UPDATE cookbook SET document = ?, revision = revision + 1 WHERE slot = 1 AND revision = ?'
      ).run(text, expectedRevision);
      if (result.changes !== 1) throw Error('Cookbook update failed.');
      return expectedRevision + 1;
    });
    return { revision, warning: recoveryWarning(text) };
  }

  function close() {
    if (closed) return;
    try {
      return { warning: recoveryWarning(load().text, true) };
    } finally {
      db.close();
      closed = true;
    }
  }

  try {
    db.exec('PRAGMA busy_timeout = 3000; PRAGMA trusted_schema = OFF; PRAGMA synchronous = FULL');
    if (exists) {
      if (db.prepare('PRAGMA application_id').get().application_id !== APP_ID ||
          db.prepare('PRAGMA user_version').get().user_version !== 1) {
        throw Error('Unrecognized cookbook database or unsupported schema version.');
      }
      if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') {
        throw Error('Damaged cookbook database.');
      }
    } else {
      transaction(() => {
        db.exec(`
          PRAGMA application_id = ${APP_ID};
          PRAGMA user_version = 1;
          CREATE TABLE cookbook (
            slot INTEGER PRIMARY KEY CHECK (slot = 1),
            revision INTEGER NOT NULL CHECK (revision >= 0),
            document TEXT,
            CHECK ((document IS NULL) = (revision = 0))
          ) STRICT;
        `);
        db.prepare('INSERT INTO cookbook VALUES (1, ?, ?)').run(legacy === null ? 0 : 1, legacy);
      });
    }
    load();
    if (legacy !== null) recoveryWarning(legacy);
    return { load, save, close };
  } catch (err) {
    db.close();
    throw err;
  }
}

module.exports = { openStore };
