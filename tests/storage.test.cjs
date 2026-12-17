'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { openStore } = require('../storage.cjs');

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'savor-storage-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const empty = JSON.stringify({ version: 1, recipes: [], list: [] });
const sample = JSON.stringify({
  version: 1,
  recipes: [{
    id: 'r1', title: 'Sample α', category: 'Test', favorite: true,
    ingredients: ['1 unit A'], steps: ['Mix A.'], notes: '', source: '',
    photo: 'data:image/jpeg;base64,AA=='
  }],
  list: [{ id: 'i1', text: '1 unit A', from: 'Sample α', done: false }]
});

test('a fresh cookbook starts at revision zero and persists across restarts', t => {
  const dir = temp(t);
  const store = openStore(dir);
  assert.deepEqual(store.load(), { revision: 0, text: null });
  assert.deepEqual(store.save(sample, 0), { revision: 1, warning: false });
  store.close();
  store.close();
  const reopened = openStore(dir);
  assert.deepEqual(reopened.load(), { revision: 1, text: sample });
  reopened.close();
});

test('imports a legacy cookbook once and never changes the original', t => {
  const dir = temp(t);
  const old = path.join(dir, 'cookbook.json');
  fs.writeFileSync(old, sample);
  const store = openStore(dir, old);
  assert.deepEqual(store.load(), { revision: 1, text: sample });
  store.save(empty, 1);
  store.close();
  const reopened = openStore(dir, old);
  assert.deepEqual(reopened.load(), { revision: 2, text: empty });
  assert.equal(fs.readFileSync(old, 'utf8'), sample);
  reopened.close();
});

test('malformed legacy data and foreign or corrupt databases remain untouched', t => {
  const dir = temp(t);
  const old = path.join(dir, 'cookbook.json');
  const file = path.join(dir, 'savor.sqlite3');
  fs.writeFileSync(old, '{"version":1,"recipes":[{}],"list":[]}');
  assert.throws(() => openStore(dir, old), /Invalid/);
  assert.equal(fs.existsSync(file), false);
  const foreign = new DatabaseSync(file);
  foreign.exec('CREATE TABLE other (id INTEGER)');
  foreign.close();
  const bytes = fs.readFileSync(file);
  assert.throws(() => openStore(dir), /Unrecognized/);
  assert.deepEqual(fs.readFileSync(file), bytes);
  fs.writeFileSync(file, 'not a database');
  assert.throws(() => openStore(dir));
  assert.equal(fs.readFileSync(file, 'utf8'), 'not a database');
});

test('a second writer must reload after another writer saves', t => {
  const dir = temp(t);
  const a = openStore(dir);
  const b = openStore(dir);
  const prev = b.load();
  a.save(sample, 0);
  assert.throws(() => b.save(empty, prev.revision), /newer cookbook/);
  assert.deepEqual(b.load(), { revision: 1, text: sample });
  b.save(empty, b.load().revision);
  assert.deepEqual(a.load(), { revision: 2, text: empty });
  a.close();
  b.close();
});

test('invalid input and an aborted update leave the last committed record intact', t => {
  const dir = temp(t);
  const store = openStore(dir);
  store.save(sample, 0);
  for (const input of ['{', 'null', '{"version":3}', '{"version":1,"list":[{}],"recipes":[]}']) {
    assert.throws(() => store.save(input, 1));
  }
  const other = new DatabaseSync(path.join(dir, 'savor.sqlite3'));
  other.exec("CREATE TRIGGER abort_save AFTER UPDATE ON cookbook BEGIN SELECT RAISE(ABORT, 'interrupted'); END");
  assert.throws(() => store.save(empty, 1), /interrupted/);
  assert.deepEqual(store.load(), { revision: 1, text: sample });
  other.exec('DROP TRIGGER abort_save');
  other.close();
  assert.equal(store.save(empty, 1).revision, 2);
  store.close();
});

test('daily recovery retains seven snapshots and updates the current one on close', t => {
  const dir = temp(t);
  const backups = path.join(dir, 'Backups');
  fs.mkdirSync(backups);
  for (let n = 1; n <= 9; n++) {
    fs.writeFileSync(path.join(backups, 'Savor-2000-01-0' + n + '.json'), empty);
  }
  fs.writeFileSync(path.join(backups, 'personal.json'), sample);
  const store = openStore(dir);
  store.save(sample, 0);
  store.save(empty, 1);
  const files = fs.readdirSync(backups).filter(f => f.startsWith('Savor-')).sort();
  assert.equal(files.length, 7);
  assert.equal(files[0], 'Savor-2000-01-04.json');
  const latest = path.join(backups, files.at(-1));
  assert.equal(fs.readFileSync(latest, 'utf8'), sample);
  store.close();
  assert.equal(fs.readFileSync(latest, 'utf8'), empty);
  assert.equal(fs.readFileSync(path.join(backups, 'personal.json'), 'utf8'), sample);
});

test('failed snapshot reports a warning without discarding the database save', t => {
  const dir = temp(t);
  const obstruction = path.join(dir, 'Backups');
  fs.writeFileSync(obstruction, 'occupied');
  const store = openStore(dir);
  assert.deepEqual(store.save(sample, 0), { revision: 1, warning: true });
  assert.deepEqual(store.load(), { revision: 1, text: sample });
  fs.unlinkSync(obstruction);
  assert.equal(store.save(empty, 1).warning, false);
  store.close();
});
