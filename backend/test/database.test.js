const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openDatabase, SCHEMA_VERSION } = require('../database');
const { createApp } = require('../server');

test('SQLite creates the schema and keeps data after reopening', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pluto-db-'));
  const filename = path.join(directory, 'pluto.sqlite');
  t.after(() => {
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(directory);
  });
  let database = openDatabase({ filename });
  try {
    assert.equal(database.prepare('PRAGMA user_version').get().user_version, SCHEMA_VERSION);
    database.prepare('INSERT INTO tasks (title, due_date, due_time) VALUES (?, ?, ?)')
      .run('Study', '2026-12-24', '18:00');
    database.prepare('INSERT INTO reminders (title, due_time) VALUES (?, ?)').run('Lunch', '12:30');
  } finally { database.close(); }
  database = openDatabase({ filename });
  try {
    assert.equal(database.prepare('SELECT title FROM tasks').get().title, 'Study');
    assert.equal(database.prepare('SELECT title FROM reminders').get().title, 'Lunch');
  } finally { database.close(); }
});

test('database health reports the live SQLite connection', async t => {
  const database = openDatabase({ filename: ':memory:' });
  const server = createApp({ database }).listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    database.close();
  });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/database/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', database: 'sqlite', schemaVersion: SCHEMA_VERSION });
});

test('database health reports when no connection is available', async t => {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/database/health`);
  assert.equal(response.status, 503);
});
