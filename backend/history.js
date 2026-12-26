const express = require('express');

function recent(database, userId, limit = 200) {
  return database.prepare(`SELECT role, text, created_at FROM
    (SELECT id, role, text, created_at FROM messages WHERE user_id = ? ORDER BY id DESC LIMIT ?)
    ORDER BY id`).all(userId, limit);
}
function savePair(database, userId, message, reply) {
  database.exec('BEGIN IMMEDIATE');
  try {
    const insert = database.prepare('INSERT INTO messages (user_id, role, text) VALUES (?, ?, ?)');
    insert.run(userId, 'user', message);
    insert.run(userId, 'pluto', reply);
    database.prepare(`DELETE FROM messages WHERE user_id = ? AND id NOT IN
      (SELECT id FROM messages WHERE user_id = ? ORDER BY id DESC LIMIT 200)`).run(userId, userId);
    database.exec('COMMIT');
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch {}
    throw error;
  }
}
function createHistoryRouter(database) {
  const router = express.Router();
  router.use(express.json({ limit: '32kb' }));
  router.get('/', (request, response) => {
    response.set('Cache-Control', 'no-store').json({ messages: recent(database, request.user.id) });
  });
  // Local task and reminder commands are answered in the browser.
  router.post('/', (request, response) => {
    const { message, reply } = request.body || {};
    if (typeof message !== 'string' || !message.trim() || message.length > 4000 ||
        typeof reply !== 'string' || !reply.trim() || reply.length > 12000) {
      return response.status(400).json({ error: 'Invalid conversation entry.' });
    }
    savePair(database, request.user.id, message.trim(), reply.trim());
    return response.status(201).json({ ok: true });
  });
  router.delete('/', (request, response) => {
    database.prepare('DELETE FROM messages WHERE user_id = ?').run(request.user.id);
    return response.sendStatus(204);
  });
  return router;
}
module.exports = { createHistoryRouter, recent, savePair };
