const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GoogleGenAI } = require('@google/genai');
const { createGeminiResponder, DEFAULT_MODEL } = require('../services/gemini');

test('Gemini adapter sends the message and returns text', async () => {
  let options, clientOptions;
  const reply = createGeminiResponder({
    apiKey: 'test-key',
    createClient: config => {
      clientOptions = config;
      return { models: { generateContent: async request => {
        options = request;
        return { text: '  Hello from Pluto.  ' };
      } } };
    }
  });
  assert.equal(await reply('Hello'), 'Hello from Pluto.');
  assert.deepEqual(clientOptions, { apiKey: 'test-key' });
  assert.equal(options.model, DEFAULT_MODEL);
  assert.equal(options.contents, 'Hello');
  assert.deepEqual(options.config.httpOptions.retryOptions.httpStatusCodes, [500, 502, 503, 504]);
  assert.equal(options.config.httpOptions.retryOptions.attempts, 3);
});

test('Gemini retries a temporary 503 and returns the recovered reply', async () => {
  let calls = 0;
  const reply = createGeminiResponder({
    apiKey: 'test-key',
    createClient: options => new GoogleGenAI({
      ...options,
      httpOptions: {
        fetch: async () => {
          calls++;
          const body = calls === 1
            ? { error: { code: 503, message: 'Model busy', status: 'UNAVAILABLE' } }
            : { candidates: [{ content: { role: 'model', parts: [{ text: 'Recovered.' }] }, finishReason: 'STOP' }] };
          return new Response(JSON.stringify(body), {
            status: calls === 1 ? 503 : 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      }
    })
  });
  assert.equal(await reply('Hello'), 'Recovered.');
  assert.equal(calls, 2);
});

test('Gemini does not retry a quota error', async () => {
  let calls = 0;
  const reply = createGeminiResponder({
    apiKey: 'test-key',
    createClient: options => new GoogleGenAI({
      ...options,
      httpOptions: {
        fetch: async () => {
          calls++;
          return new Response(JSON.stringify({ error: { code: 429, message: 'Quota reached' } }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' }
          });
        }
      }
    })
  });
  await assert.rejects(reply('Hello'), error => error.status === 429);
  assert.equal(calls, 1);
});
