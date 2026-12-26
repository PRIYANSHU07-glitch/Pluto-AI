const express = require('express');

class ReminderInputError extends Error {}

function isRealDate(value) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const parsed=new Date(value+'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0,10)===value;
}

function normalizeFired(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') throw new ReminderInputError('Reminder status is invalid.');
  if (/^\d{4}-\d{2}-\d{2}\d{2}:\d{2}$/.test(value)) return value.slice(0, 10) + 'T' + value.slice(10);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value;
  throw new ReminderInputError('Reminder status is invalid.');
}

function readReminder(value) {
  if (!value || typeof value !== 'object') throw new ReminderInputError('Provide a reminder.');
  const title = typeof value.title === 'string' ? value.title.trim() : '';
  const date = value.date ?? '';
  const time = value.time;
  const on = value.on ?? true;
  const done = value.done ?? false;
  if (!title || title.length > 4000) throw new ReminderInputError('Reminder titles must contain 1 to 4000 characters.');
  if (typeof date !== 'string' || (date && !isRealDate(date))) throw new ReminderInputError('Use a date in YYYY-MM-DD format.');
  if (typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new ReminderInputError('Use a time in HH:MM format.');
  if (typeof on !== 'boolean' || typeof done !== 'boolean') throw new ReminderInputError('Reminder status is invalid.');
  return { title, date, time, on, done, fired: normalizeFired(value.fired) };
}

function toReminder(row) {
  return row && {
    id: row.id, title: row.title, date: row.due_date, time: row.due_time,
    on: !!row.enabled, done: !!row.done, fired: row.last_fired
  };
}

function createReminderRouter(database) {
  const router = express.Router();
  router.use((_request, response, next) => database
    ? next() : response.status(503).json({ error: 'The reminder database is unavailable.' }));
  router.use(express.json({ limit: '1mb' }));
  const handle = fn => (request, response) => {
    try { return fn(request, response); }
    catch (error) {
      if (error instanceof ReminderInputError) return response.status(400).json({ error: error.message });
      return response.status(500).json({ error: 'Pluto could not save or load reminders.' });
    }
  };
  const list = user => database.prepare('SELECT * FROM reminders WHERE user_id = ? ORDER BY id').all(user).map(toReminder);
  const fields = reminder => [reminder.title, reminder.date, reminder.time, Number(reminder.on), Number(reminder.done)];
  const insert = () => database.prepare(`INSERT INTO reminders
    (title, due_date, due_time, enabled, done, user_id) VALUES (?, ?, ?, ?, ?, ?) RETURNING *`);
  const idFrom = value => {
    const id = Number(value);
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) throw new ReminderInputError('Invalid reminder ID.');
    return id;
  };

  router.get('/', handle((request, response) => response.json({ reminders: list(request.user.id) })));
  router.post('/', handle((request, response) => {
    const reminder = readReminder(request.body);
    return response.status(201).json({ reminder: toReminder(insert().get(...fields(reminder), request.user.id)) });
  }));
  router.post('/import', handle((request, response) => {
    const { source, reminders } = request.body || {};
    if (typeof source !== 'string' || !source || source.length > 100 || !Array.isArray(reminders) || reminders.length > 1000) {
      throw new ReminderInputError('Invalid reminder import.');
    }
    const seen = new Set();
    const records = reminders.map(item => {
      if (!Number.isSafeInteger(item?.id) || item.id < 1 || seen.has(item.id)) {
        throw new ReminderInputError('Invalid or duplicate imported reminder ID.');
      }
      seen.add(item.id);
      return { key: request.user.id + ':' + source + ':' + item.id, reminder: readReminder(item) };
    });
    const statement = database.prepare(`INSERT INTO reminders
      (title, due_date, due_time, enabled, done, last_fired, legacy_key, user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(legacy_key) DO NOTHING`);
    database.exec('BEGIN IMMEDIATE');
    try {
      for (const { key, reminder } of records) statement.run(...fields(reminder), reminder.fired, key, request.user.id);
      database.exec('COMMIT');
    } catch (error) {
      try { database.exec('ROLLBACK'); } catch { /* The transaction may already be closed. */ }
      throw error;
    }
    return response.json({ reminders: list(request.user.id) });
  }));
  router.get('/alerts', handle((request, response) => {
    const alerts = database.prepare(`SELECT id, reminder_id, occurrence, title, delivered_at
      FROM reminder_alerts WHERE user_id = ? ORDER BY id DESC LIMIT 50`).all(request.user.id);
    return response.set('Cache-Control', 'no-store').json({ alerts });
  }));
  router.post('/alerts/claim', handle((request, response) => {
    const alerts = database.prepare(`UPDATE reminder_alerts SET delivered_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND delivered_at IS NULL AND id IN
        (SELECT id FROM reminder_alerts WHERE user_id = ? AND delivered_at IS NULL ORDER BY id LIMIT 50)
      RETURNING id, reminder_id, occurrence, title`).all(request.user.id, request.user.id);
    return response.set('Cache-Control', 'no-store').json({ alerts });
  }));
  router.put('/:id', handle((request, response) => {
    const id = idFrom(request.params.id);
    const reminder = readReminder(request.body);
    const old = database.prepare('SELECT * FROM reminders WHERE id = ? AND user_id = ?').get(id, request.user.id);
    if (!old) return response.status(404).json({ error: 'Reminder not found.' });
    database.exec('BEGIN IMMEDIATE');
    try {
      const row = database.prepare(`UPDATE reminders SET title = ?, due_date = ?, due_time = ?,
        enabled = ?, done = ? WHERE id = ? AND user_id = ? RETURNING *`).get(...fields(reminder), id, request.user.id);
      const changedSchedule = old.due_date !== reminder.date || old.due_time !== reminder.time;
      if (changedSchedule || !reminder.on || reminder.done) {
        const removed = database.prepare('DELETE FROM reminder_alerts WHERE reminder_id = ? AND delivered_at IS NULL').run(id);
        if (removed.changes) database.prepare('UPDATE reminders SET last_fired = NULL WHERE id = ?').run(id);
      } else {
        database.prepare('UPDATE reminder_alerts SET title = ? WHERE reminder_id = ? AND delivered_at IS NULL').run(reminder.title, id);
      }
      database.exec('COMMIT');
      return response.json({ reminder: toReminder({ ...row, ...database.prepare('SELECT last_fired FROM reminders WHERE id = ?').get(id) }) });
    } catch (error) {
      try { database.exec('ROLLBACK'); } catch {}
      throw error;
    }
  }));
  router.delete('/:id', handle((request, response) => {
    const result = database.prepare('DELETE FROM reminders WHERE id = ? AND user_id = ?').run(idFrom(request.params.id), request.user.id);
    return result.changes ? response.sendStatus(204) : response.status(404).json({ error: 'Reminder not found.' });
  }));
  return router;
}

module.exports = { createReminderRouter };
