// Dates and times in Pluto are local wall-clock values on the backend computer.
function localMinute(now) {
  const pad = n => String(n).padStart(2, '0');
  return {
    date: now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()),
    time: pad(now.getHours()) + ':' + pad(now.getMinutes())
  };
}

function collectDue(database, now = new Date()) {
  const { date, time } = localMinute(now);
  const current = date + 'T' + time;
  const reminders = database.prepare(`SELECT id, user_id, title, due_date, due_time, last_fired
    FROM reminders WHERE user_id IS NOT NULL AND enabled = 1 AND done = 0`).all();
  const insert = database.prepare(`INSERT OR IGNORE INTO reminder_alerts
    (user_id, reminder_id, occurrence, title) VALUES (?, ?, ?, ?)`);
  const mark = database.prepare('UPDATE reminders SET last_fired = ? WHERE id = ?');
  database.exec('BEGIN IMMEDIATE');
  try {
    for (const reminder of reminders) {
      // Undated reminders repeat daily. Only today's occurrence is caught up.
      const day = reminder.due_date || date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(reminder.due_time)) continue;
      const occurrence = day + 'T' + reminder.due_time;
      if (occurrence > current || reminder.last_fired === occurrence) continue;
      insert.run(reminder.user_id, reminder.id, occurrence, reminder.title);
      mark.run(occurrence, reminder.id);
    }
    database.exec('COMMIT');
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch {}
    throw error;
  }
}

function startScheduler(database) {
  const tick = () => {
    try { collectDue(database); }
    catch (error) { console.error('Reminder scheduler failed:', error.message); }
  };
  tick();
  const timer = setInterval(tick, 15000);
  timer.unref();
  return () => clearInterval(timer);
}
module.exports = { collectDue, startScheduler };
