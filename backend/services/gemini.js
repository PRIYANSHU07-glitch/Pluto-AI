const { GoogleGenAI } = require('@google/genai');

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

class GeminiConfigurationError extends Error {}

function createGeminiResponder({
  apiKey,
  model = DEFAULT_MODEL,
  systemInstruction = 'You are Pluto AI, a helpful personal assistant. Reply in the user’s language when possible. This chat cannot create tasks or schedule reminders, so do not claim to have done so.',
  maxOutputTokens = 1024,
  createClient = options => new GoogleGenAI(options)
} = {}) {
  let client;

  return async function generateReply(message, history = []) {
    if (!apiKey) throw new GeminiConfigurationError('Gemini is not configured.');
    if (!client) client = createClient({ apiKey });

    const result = await client.models.generateContent({
      model,
      contents: [
        ...history.map(item => ({
          role: item.role === 'pluto' ? 'model' : 'user',
          parts: [{ text: item.text }]
        })),
        { role: 'user', parts: [{ text: message }] }
      ],
      config: {
        systemInstruction,
        maxOutputTokens,
        httpOptions: {
          timeout: 20000,
          retryOptions: {
            attempts: 3,
            initialDelay: 1,
            maxDelay: 3,
            expBase: 2,
            jitter: 1,
            httpStatusCodes: [500, 502, 503, 504]
          }
        }
      }
    });
    const reply = result.text?.trim();
    if (!reply) throw new Error('Gemini returned no text.');
    return reply;
  };
}

module.exports = { createGeminiResponder, GeminiConfigurationError, DEFAULT_MODEL };
