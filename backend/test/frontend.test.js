const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server');

test('Express serves the Pluto page and its frontend files', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pluto-frontend-'));
  const files = ['index.html', 'style.css', 'js/agentService.js'];
  fs.mkdirSync(path.join(root, 'js'));
  for (const file of files) fs.writeFileSync(path.join(root, file), 'Pluto ' + file);

  const server = createApp({ frontendRoot: root, generateReply: async () => 'Hello' }).listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    for (const file of files) fs.unlinkSync(path.join(root, file));
    fs.rmdirSync(path.join(root, 'js'));
    fs.rmdirSync(root);
  });
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const [url, expected] of [['/', 'Pluto index.html'], ['/style.css', 'Pluto style.css'], ['/js/agentService.js', 'Pluto js/agentService.js']]) {
    const response = await fetch(base + url);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), expected);
  }
});
