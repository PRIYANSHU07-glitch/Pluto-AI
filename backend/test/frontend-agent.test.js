const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../js/agentService.js'), 'utf8');

function setup(fetch) {
  const P = {
    fmt: {
      iso: () => '2026-12-22',
      day: () => 'Today',
      time: () => '8:00 PM'
    },
    lang: { detect: () => 'en' }
  };
  vm.runInNewContext(source, {
    window: { PLUTO: P, location: { protocol: 'http:' } },
    fetch, setTimeout, Promise
  });
  return P;
}

test('ordinary chat uses the backend and does not send task data', async () => {
  let request;
  const P = setup(async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ reply: 'A useful answer.' }) };
  });
  const result = await P.sendToAgent('What is a task in programming?', {
    lang: 'en', tasks: [{ title: 'Personal task' }]
  });
  assert.equal(request.url, '/api/agent');
  assert.deepEqual(JSON.parse(request.options.body), { message: 'What is a task in programming?' });
  assert.equal(result.reply, 'A useful answer.');
  assert.equal(result.tool, null);
  assert.equal(result.confidence, null);
});

test('explicit reminder commands still run locally', async () => {
  const P = setup(async () => { throw new Error('Unexpected backend request'); });
  const result = await P.sendToAgent('Remind me to study at 8 PM', { lang: 'en' });
  assert.equal(result.tool.name, 'create_reminder');
});

test('schedule and task commands stay local', async () => {
  const P = setup(async () => { throw new Error('Unexpected backend request'); });
  const schedule = await P.sendToAgent('What is my schedule?', { lang: 'en', tasks: [] });
  const task = await P.sendToAgent('Create a task for tomorrow', { lang: 'en' });
  assert.equal(schedule.intent, 'list_tasks');
  assert.equal(task.tool.name, 'create_task');
});

test('connection errors have a helpful message', async () => {
  const P = setup(async () => { throw new Error('Connection failed'); });
  await assert.rejects(P.sendToAgent('Hello', { lang: 'en' }), error =>
    error instanceof P.AgentRequestError && error.message.includes('backend'));
});
