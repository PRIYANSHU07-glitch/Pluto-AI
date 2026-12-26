const express = require('express');

class TaskInputError extends Error {}

// Rejects impossible dates such as 2026-02-31, not only badly formatted ones.
function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function readTask(value) {
  if (!isObject(value)) throw new TaskInputError('Provide a task.');
  const title = typeof value.title === 'string' ? value.title.trim() : '';
  const date = value.date ?? '';
  const time = value.time;
  const priority = value.priority ?? 'medium';
  const done = value.done ?? false;
  const auto = value.auto ?? true;
  if (!title || title.length > 4000) throw new TaskInputError('Task titles must contain 1 to 4000 characters.');
  if (typeof date !== 'string' || (date && !isRealDate(date))) throw new TaskInputError('Use a valid date in YYYY-MM-DD format.');
  if (typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new TaskInputError('Use a time in HH:MM format.');
  if (!['low', 'medium', 'high'].includes(priority) || typeof done !== 'boolean' || typeof auto !== 'boolean') {
    throw new TaskInputError('Task priority or status is invalid.');
  }
  return { title, date, time, priority, done, auto };
}

function toTask(row) {
  return row && {
    id: row.id, title: row.title, date: row.due_date, time: row.due_time,
    priority: row.priority, done: !!row.done, auto: !!row.automated
  };
}

function createTaskRouter(database) {
  const router = express.Router();
  router.use((_request, response, next) => database
    ? next() : response.status(503).json({ error: 'The task database is unavailable.' }));
  // Imports need a larger limit: up to 1000 tasks, and Hindi text uses 3 bytes per character.
  router.use('/import', express.json({ limit: '15mb' }));
  router.use(express.json({ limit: '1mb' }));
  const handle = fn => (request, response) => {
    try { return fn(request, response); }
    catch (error) {
      if (error instanceof TaskInputError) return response.status(400).json({ error: error.message });
      console.error('Task request failed:', error);
      return response.status(500).json({ error: 'Pluto could not save or load tasks.' });
    }
  };
  const list = user => database.prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY id').all(user).map(toTask);
  const fields = task => [task.title, task.date, task.time, task.priority, Number(task.done), Number(task.auto)];
  const insert = () => database.prepare(`INSERT INTO tasks
    (title, due_date, due_time, priority, done, automated, user_id) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`);
  const idFrom = value => {
    const id = Number(value);
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) throw new TaskInputError('Invalid task ID.');
    return id;
  };

  router.get('/', handle((request, response) => response.json({ tasks: list(request.user.id) })));
  router.post('/', handle((request, response) => {
    const task = readTask(request.body);
    return response.status(201).json({ task: toTask(insert().get(...fields(task), request.user.id)) });
  }));
  router.post('/import', handle((request, response) => {
    const { source, tasks } = request.body || {};
    if (typeof source !== 'string' || !source || source.length > 100 || !Array.isArray(tasks) || tasks.length > 1000) {
      throw new TaskInputError('Invalid task import.');
    }
    const seen = new Set();
    const records = tasks.map(item => {
      if (!Number.isSafeInteger(item?.id) || item.id < 1 || seen.has(item.id)) throw new TaskInputError('Invalid or duplicate imported task ID.');
      seen.add(item.id);
      return { key: request.user.id + ':' + source + ':' + item.id, task: readTask(item) };
    });
    const statement = database.prepare(`INSERT INTO tasks
      (title, due_date, due_time, priority, done, automated, legacy_key, user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(legacy_key) DO NOTHING`);
    database.exec('BEGIN IMMEDIATE');
    try {
      for (const { key, task } of records) statement.run(...fields(task), key, request.user.id);
      database.exec('COMMIT');
    } catch (error) {
      try { database.exec('ROLLBACK'); } catch { /* The transaction may already be closed. */ }
      throw error;
    }
    return response.json({ tasks: list(request.user.id) });
  }));
  router.put('/:id', handle((request, response) => {
    const id = idFrom(request.params.id);
    if (!isObject(request.body)) throw new TaskInputError('Provide a task.');
    const existing = database.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(id, request.user.id);
    if (!existing) return response.status(404).json({ error: 'Task not found.' });
    // Fields left out of the request keep their saved values.
    const task = readTask({ ...toTask(existing), ...request.body });
    const row = database.prepare(`UPDATE tasks SET title = ?, due_date = ?, due_time = ?,
      priority = ?, done = ?, automated = ? WHERE id = ? AND user_id = ? RETURNING *`).get(...fields(task), id, request.user.id);
    return response.json({ task: toTask(row) });
  }));
  router.delete('/:id', handle((request, response) => {
    const result = database.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(idFrom(request.params.id), request.user.id);
    return result.changes ? response.sendStatus(204) : response.status(404).json({ error: 'Task not found.' });
  }));
  return router;
}

module.exports = { createTaskRouter };
