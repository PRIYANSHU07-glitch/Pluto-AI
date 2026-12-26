const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../js/tasks.js'), 'utf8');
const sample = { id: 123, title: 'Study', date: '2026-12-24', time: '18:00', priority: 'high', done: false, auto: true };

function setup({ storage = new Map(), remote = [], offline = false } = {}) {
  const calls = [];
  let nextId = 1000;
  class Element {
    constructor() { this.children = []; }
    replaceChildren(...children) { this.children = children; }
    append(child) { this.children.push(child); }
    addEventListener() {}
  }
  const elements = new Map();
  const document = {
    getElementById(id) { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); },
    createElement: () => new Element(), querySelector: () => null
  };
  const P = {
    storage: { get: (key, fallback) => storage.has(key) ? storage.get(key) : fallback, set: (key, value) => storage.set(key, value) },
    fmt: { iso: () => '2026-12-24', day: () => 'Today', time: value => value },
    esc: String, anim: { materialize() {}, animateTaskCards() {} }, toast() {}
  };
  const response = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });
  async function fetch(url, options) {
    calls.push([url, options.method]);
    if (offline) throw new Error('Offline');
    const body = options.body && JSON.parse(options.body);
    if (url === '/api/tasks/import') {
      for (const item of body.tasks) remote.push({ ...item, id: nextId++ });
      return response({ tasks: remote.slice() });
    }
    if (options.method === 'GET') return response({ tasks: remote.slice() });
    if (options.method === 'POST') {
      const task = { ...body, id: nextId++ };
      remote.push(task);
      return response({ task }, 201);
    }
    const id = Number(url.split('/').at(-1)), index = remote.findIndex(task => task.id === id);
    if (options.method === 'PUT') {
      remote[index] = { ...body, id };
      return response({ task: remote[index] });
    }
    if (options.method === 'DELETE') { remote.splice(index, 1); return response(null, 204); }
  }
  vm.runInNewContext(source, { window: { PLUTO: P, crypto: { randomUUID: () => 'browser-one' } }, document, fetch });
  return { tasks: P.tasks, calls, storage, remote };
}

test('saved browser tasks are imported once and subsequent loads use SQLite', async () => {
  const storage = new Map([['tasks', [sample]]]), remote = [];
  const first = setup({ storage, remote });
  assert.equal(await first.tasks.ready(), true);
  assert.equal(first.tasks.list()[0].title, 'Study');
  assert.equal(storage.get('tasksSqliteMigrated'), true);
  assert.equal(first.calls.filter(([url]) => url.endsWith('/import')).length, 1);
  const second = setup({ storage, remote });
  assert.equal(await second.tasks.ready(), true);
  assert.equal(second.calls.filter(([url]) => url.endsWith('/import')).length, 0);
  assert.equal(remote.length, 1);
});

test('offline mode keeps the browser copy and refuses unsaved changes', async () => {
  const storage = new Map([['tasks', [sample]]]);
  const { tasks } = setup({ storage, offline: true });
  assert.equal(await tasks.ready(), false);
  assert.equal(tasks.list()[0].title, 'Study');
  await assert.rejects(tasks.add({ ...sample, title: 'New' }), /offline/i);
  assert.equal(storage.get('tasks')[0].title, 'Study');
  assert.equal(storage.has('tasksSqliteMigrated'), false);
});

test('writes are serialized and the browser copy follows saved tasks', async () => {
  const { tasks, storage, remote } = setup();
  await tasks.ready();
  const [first, second] = await Promise.all([tasks.add({ ...sample, title: 'One' }), tasks.add({ ...sample, title: 'Two' })]);
  await tasks.update(first.id, { done: true });
  await tasks.remove(second.id);
  assert.equal(remote.length, 1);
  assert.equal(tasks.list()[0].done, true);
  assert.equal(storage.get('tasks')[0].title, 'One');
});
