const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { openDatabase, SCHEMA_VERSION } = require('../database');
const { createApp } = require('../server');

async function start(t) {
  const database = openDatabase({ filename: ':memory:' });
  const server = createApp({ database }).listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    database.close();
  });
  const base = `http://127.0.0.1:${server.address().port}/api/tasks`;
  return (suffix = '', method = 'GET', body) => fetch(base + suffix, {
    method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  });
}

const sample = { title: 'Study', date: '2026-12-24', time: '18:00', priority: 'high', done: false, auto: true };

test('tasks can be created, updated, listed and deleted', async t => {
  const call = await start(t);
  const created = await call('', 'POST', sample);
  assert.equal(created.status, 201);
  const { task } = await created.json();
  assert.deepEqual(task, { id: task.id, ...sample });
  const updated = await call('/' + task.id, 'PUT', { ...task, done: true });
  assert.equal((await updated.json()).task.done, true);
  assert.equal((await (await call()).json()).tasks[0].done, true);
  assert.equal((await call('/' + task.id, 'DELETE')).status, 204);
  assert.deepEqual((await (await call()).json()).tasks, []);
});

test('browser imports are repeatable and do not overwrite later edits', async t => {
  const call = await start(t);
  const legacy = { source: 'browser-one', tasks: [{ id: 1, ...sample }] };
  const first = await (await call('/import', 'POST', legacy)).json();
  const id = first.tasks[0].id;
  await call('/' + id, 'PUT', { ...sample, title: 'Edited' });
  const again = await (await call('/import', 'POST', legacy)).json();
  assert.equal(again.tasks.length, 1);
  assert.equal(again.tasks[0].title, 'Edited');
  const other = await (await call('/import', 'POST', { ...legacy, source: 'browser-two' })).json();
  assert.equal(other.tasks.length, 2);
});

test('invalid tasks and duplicate import IDs leave the database unchanged', async t => {
  const call = await start(t);
  assert.equal((await call('', 'POST', { ...sample, time: '99:00' })).status, 400);
  assert.equal((await call('/import', 'POST', { source: 'browser', tasks: [{ id: 1, ...sample }, { id: 1, ...sample }] })).status, 400);
  assert.deepEqual((await (await call()).json()).tasks, []);
  assert.equal((await call('/999', 'DELETE')).status, 404);
});

test('a version 1 database upgrades without losing existing tasks', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pluto-migration-'));
  const filename = path.join(directory, 'pluto.sqlite');
  t.after(() => { if (fs.existsSync(filename)) fs.unlinkSync(filename); fs.rmdirSync(directory); });
  const old = new DatabaseSync(filename);
  old.exec(`CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT NOT NULL,
    due_date TEXT NOT NULL DEFAULT '', due_time TEXT NOT NULL, priority TEXT NOT NULL DEFAULT 'medium',
    done INTEGER NOT NULL DEFAULT 0, automated INTEGER NOT NULL DEFAULT 0);
    INSERT INTO tasks (title, due_time) VALUES ('Existing task', '09:00'); PRAGMA user_version = 1;`);
  old.close();
  const database = openDatabase({ filename });
  try {
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, SCHEMA_VERSION);
    assert.equal(database.prepare('SELECT title FROM tasks').get().title, 'Existing task');
    assert.equal(database.prepare('SELECT legacy_key FROM tasks').get().legacy_key, null);
  } finally { database.close(); }
});
