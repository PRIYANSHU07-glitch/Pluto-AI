const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { createGeminiResponder } = require('../services/gemini');

async function post(t, generateReply, body) {
  const server = createApp({ generateReply }).listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  return fetch(`http://127.0.0.1:${server.address().port}/api/agent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body
  });
}

test('agent returns the generated reply', async t => {
  const response = await post(t, async message => `Hello, ${message}!`, '{"message":"  Priya  "}');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { reply: 'Hello, Priya!' });
});

test('agent rejects an empty message and invalid JSON', async t => {
  const empty = await post(t, async () => 'unused', '{"message":"  "}');
  assert.equal(empty.status, 400);
  const malformed = await post(t, async () => 'unused', '{');
  assert.equal(malformed.status, 400);
});

test('agent reports missing Gemini configuration', async t => {
  const response = await post(t, createGeminiResponder(), '{"message":"Hello"}');
  assert.equal(response.status, 503);
});

test('agent reports an upstream failure', async t => {
  const response = await post(t, async () => { throw new Error('Unavailable'); }, '{"message":"Hello"}');
  assert.equal(response.status, 502);
});

test('agent explains when Gemini is temporarily busy', async t => {
  const response = await post(t, async () => { throw Object.assign(new Error('Busy'), { status: 503 }); }, '{"message":"Hello"}');
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /temporarily busy/i);
});

test('agent keeps quota errors distinct from temporary demand', async t => {
  const response = await post(t, async () => { throw Object.assign(new Error('Quota'), { status: 429 }); }, '{"message":"Hello"}');
  assert.equal(response.status, 429);
  assert.match((await response.json()).error, /quota or rate limit/i);
});
