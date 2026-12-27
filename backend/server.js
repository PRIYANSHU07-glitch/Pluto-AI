const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const express = require('express');
const { createGeminiResponder, GeminiConfigurationError, DEFAULT_MODEL } = require('./services/gemini');
const { openDatabase, SCHEMA_VERSION } = require('./database');
const { createTaskRouter } = require('./tasks');
const { createReminderRouter } = require('./reminders');
const { createAuthRouter, requireUser, sameOrigin } = require('./auth');
const { createHistoryRouter, recent, savePair } = require('./history');
const { startScheduler } = require('./scheduler');
const { createActivityRouter } = require('./activity');
const { createSettingsRouter, readSettings } = require('./settings');
const { createTranslationRouter, createTranslator } = require('./translation');
const { createSpeechRouter } = require('./speech');

function createApp({
  frontendRoot = path.resolve(__dirname, '..'),
  database = null,
  translateText = createTranslator({apiKey:process.env.GEMINI_API_KEY, model:process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL}),
  generateReply = createGeminiResponder({
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL
  })
} = {}) {
  const app = express();
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', service: 'pluto-backend' });
  });

  app.get('/api/database/health', (_request, response) => {
    if (!database) return response.status(503).json({ status: 'unavailable', database: 'sqlite' });
    try {
      database.prepare('SELECT 1 AS ready').get();
      return response.json({ status: 'ok', database: 'sqlite', schemaVersion: SCHEMA_VERSION });
    } catch (error) {
      console.error('Database health check failed:', error);
      return response.status(503).json({ status: 'unavailable', database: 'sqlite' });
    }
  });

  app.use('/api', sameOrigin);
  app.use('/api/auth', createAuthRouter(database));
  app.use(['/api/tasks', '/api/reminders', '/api/agent', '/api/history', '/api/translate', '/api/settings', '/api/activity', '/api/speech'], requireUser(database));
  app.use('/api/speech', createSpeechRouter());
  app.use('/api/activity', createActivityRouter(database));
  app.use('/api/settings', createSettingsRouter(database));
  app.use('/api/translate', createTranslationRouter(translateText));
  app.use('/api/history', createHistoryRouter(database));
  app.use('/api/tasks', createTaskRouter(database));
  app.use('/api/reminders', createReminderRouter(database));

  app.post('/api/agent', express.json({ limit: '32kb' }), async (request, response) => {
    const message = request.body?.message;
    if (typeof message !== 'string' || !message.trim() || message.trim().length > 4000) {
      return response.status(400).json({ error: 'Provide a message of 1 to 4000 characters.' });
    }

    try {
      const history = recent(database, request.user.id, 12);
      const reply = await generateReply(message.trim(), history);
      savePair(database, request.user.id, message.trim(), reply);
      return response.json({ reply });
    } catch (error) {
      if (error instanceof GeminiConfigurationError) {
        return response.status(503).json({ error: 'GEMINI_API_KEY is missing from the backend configuration.' });
      }
      console.error('Gemini request failed:', error?.status ?? '', error?.message ?? error);
      if (error?.status === 429) {
        return response.status(429).json({ error: 'Gemini quota or rate limit reached. Try again later.' });
      }
      if ([500, 502, 503, 504].includes(error?.status)) {
        return response.status(503).json({ error: 'Gemini is temporarily busy. Pluto retried, but could not get a reply. Please try again in a moment.' });
      }
      return response.status(502).json({ error: 'Gemini could not reply. Check the model and API availability.' });
    }
  });

  const stylesheets = [
  'style.css',
  'animations.css',
  'theme.css',
  'responsive.css',
  'polish.css',
  'header.css',
  'space.css',
  'experience.css',
  'visible.css',
  'motion.css',
  'header-refined.css',
  'light-studio.css',
  'scroll-effects.css',
  'tasks-polish.css',
  'reminders-polish.css',
  'login.css'
];
  app.get('/', (_request, response) => response.redirect('/login'));
  app.get(['/workspace', '/index.html'], requireUser(database, true), (request, response) => {
    fs.readFile(path.join(frontendRoot, 'index.html'), 'utf8', (error, html) => {
      if(error) return response.status(500).send('Could not load your workspace.');
      try {
        const bootstrap = JSON.stringify({userId:request.user.id, settings:readSettings(database,request.user.id)}).replace(/</g, '\\u003c');
        response.set('Cache-Control','no-store').type('html').send(html.replace('<!--PLUTO_ACCOUNT_SETTINGS-->', '<script type="application/json" id="accountSettings">'+bootstrap+'</script>'));
      } catch { response.status(503).send('Could not load your account settings. Please retry.'); }
    });
  });
  app.get('/login', (_request, response) => {
    response.sendFile(path.join(frontendRoot, 'login.html'));
  });
  app.get(stylesheets.map(name => '/' + name), (request, response) => {
    response.sendFile(path.join(frontendRoot, path.basename(request.path)));
  });
  app.use('/js', express.static(path.join(frontendRoot, 'js')));
  app.use('/assets', express.static(path.join(frontendRoot, 'assets')));

  app.use((error, _request, response, next) => {
    if (error.type === 'entity.parse.failed') {
      return response.status(400).json({ error: 'Request body must be valid JSON.' });
    }
    if (error.type === 'entity.too.large') {
      return response.status(413).json({ error: 'Request body is too large.' });
    }
    return next(error);
  });

  return app;
}

const app = createApp();

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('PORT must be a number between 1 and 65535.');
    process.exitCode = 1;
  } else {
    let database;
    try {
      database = openDatabase();
    } catch (error) {
      console.error(`Could not open Pluto database: ${error.message}`);
      process.exitCode = 1;
    }
    if (database) {
      let closed = false;
      const closeDatabase = () => { if (!closed) { database.close(); closed = true; } };
      let stopScheduler = () => {};
      let backupRunning = false;
      const runBackup = () => {
        if (backupRunning) return;
        backupRunning = true;
        execFile(process.execPath, ['--experimental-sqlite', path.join(__dirname, 'backup.js')],
          { cwd: __dirname, timeout: 120000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
            backupRunning = false;
            if (error) console.error(`SQLite backup failed: ${stderr.trim() || error.message}`);
            else console.log(stdout.trim());
          });
      };
      let backupTimer;
      const host = process.env.HOST || '127.0.0.1';
      const server = createApp({ database }).listen(port, host, () => {
        stopScheduler = startScheduler(database);
        runBackup();
        backupTimer = setInterval(runBackup, 24 * 60 * 60 * 1000);
        backupTimer.unref();
        console.log(`Pluto backend is running at http://127.0.0.1:${port}`);
        console.log(`Health check: http://127.0.0.1:${port}/api/health`);
        console.log(`Database check: http://127.0.0.1:${port}/api/database/health`);
      });
      server.on('close', () => { if (backupTimer) clearInterval(backupTimer); stopScheduler(); closeDatabase(); });
      server.on('error', error => {
        closeDatabase();
        console.error(`Could not start Pluto backend: ${error.message}`);
        process.exitCode = 1;
      });
      process.once('SIGINT', () => server.close());
      process.once('SIGTERM', () => server.close());
    }
  }
}

module.exports = app;
module.exports.createApp = createApp;
