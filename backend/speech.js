const express = require('express');

const MODEL = 'heygen/heygen-voice-1-turbo:free';
const SAMPLE_RATE = 44100;
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

function asWav(pcm) {
  if (!pcm.length || pcm.length % 2 || pcm.length > MAX_AUDIO_BYTES) throw new Error('Invalid PCM audio');
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function createSpeechRouter({ getKey = () => process.env.OPENROUTER_API_KEY, fetchSpeech = fetch } = {}) {
  const router = express.Router();
  router.use(express.json({ limit: '16kb' }));
  router.post('/', async (request, response) => {
    response.set('Cache-Control', 'no-store');
    const text = request.body?.text;
    if (typeof text !== 'string' || !text.trim() || text.length > 4000) {
      return response.status(400).json({ error: 'Provide 1–4000 characters to speak.' });
    }
    const key = getKey()?.trim();
    if (!key) return response.status(503).json({ error: 'OpenRouter voice is not configured.' });
    try {
      const upstream = await fetchSpeech('https://openrouter.ai/api/v1/audio/speech', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODEL, input: text.trim(), voice: 'nadine', response_format: 'pcm' }),
        signal: AbortSignal.timeout(60000)
      });
      if (!upstream.ok) {
        if (upstream.status === 429) return response.status(429).json({ error: 'OpenRouter voice is busy. Try again later.' });
        if (upstream.status === 402) return response.status(503).json({ error: 'The free HeyGen voice is unavailable for this key.' });
        console.error('OpenRouter speech failed:', upstream.status);
        return response.status(502).json({ error: 'HeyGen voice could not speak right now.' });
      }
      if (!upstream.headers.get('content-type')?.toLowerCase().startsWith('audio/pcm')) {
        throw new Error('Unexpected audio format');
      }
      if (Number(upstream.headers.get('content-length')) > MAX_AUDIO_BYTES) throw new Error('Audio too large');
      const pcm = Buffer.from(await upstream.arrayBuffer());
      response.type('audio/wav').send(asWav(pcm));
    } catch (error) {
      console.error('OpenRouter speech error:', error.name || 'Error');
      response.status(502).json({ error: 'HeyGen voice could not speak right now.' });
    }
  });
  return router;
}

module.exports = { createSpeechRouter, asWav, MODEL };
