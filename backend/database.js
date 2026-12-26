const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_DATABASE = process.env.PLUTO_DATABASE_PATH || path.join(__dirname, 'data', 'pluto.sqlite');
const SCHEMA_VERSION = 8;

function openDatabase({ filename = DEFAULT_DATABASE } = {}) {
  const { DatabaseSync } = require('node:sqlite');
  if (filename !== ':memory:') fs.mkdirSync(path.dirname(filename), { recursive: true });
  const database = new DatabaseSync(filename);

  try {
    database.exec('PRAGMA foreign_keys = ON');
    const version = database.prepare('PRAGMA user_version').get().user_version;
    if (version > SCHEMA_VERSION) throw new Error('The Pluto database is newer than this app.');
    if (version === 0) {
      database.exec(`
        BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS tasks (
          id INTEGER PRIMARY KEY,
          title TEXT NOT NULL,
          due_date TEXT NOT NULL DEFAULT '',
          due_time TEXT NOT NULL,
          priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
          done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
          automated INTEGER NOT NULL DEFAULT 0 CHECK (automated IN (0, 1))
        );
        CREATE TABLE IF NOT EXISTS reminders (
          id INTEGER PRIMARY KEY,
          title TEXT NOT NULL,
          due_date TEXT NOT NULL DEFAULT '',
          due_time TEXT NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
          done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
          last_fired TEXT
        );
        PRAGMA user_version = 1;
        COMMIT;
      `);
    }
    if (version < 2) {
      database.exec(`
        BEGIN IMMEDIATE;
        ALTER TABLE tasks ADD COLUMN legacy_key TEXT;
        CREATE UNIQUE INDEX tasks_legacy_key ON tasks (legacy_key);
        PRAGMA user_version = 2;
        COMMIT;
      `);
    }
    if (version < 3) {
      database.exec(`
        BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS reminders (
          id INTEGER PRIMARY KEY,
          title TEXT NOT NULL,
          due_date TEXT NOT NULL DEFAULT '',
          due_time TEXT NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
          done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
          last_fired TEXT
        );
        ALTER TABLE reminders ADD COLUMN legacy_key TEXT;
        CREATE UNIQUE INDEX reminders_legacy_key ON reminders (legacy_key);
        PRAGMA user_version = 3;
        COMMIT;
      `);
    }
    if (version < 4) {
      database.exec(`
        BEGIN IMMEDIATE;
        CREATE TABLE users (
          id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
          password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE sessions (
          token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at INTEGER NOT NULL
        );
        ALTER TABLE tasks ADD COLUMN user_id INTEGER REFERENCES users(id);
        ALTER TABLE reminders ADD COLUMN user_id INTEGER REFERENCES users(id);
        CREATE INDEX tasks_user ON tasks(user_id);
        CREATE INDEX reminders_user ON reminders(user_id);
        PRAGMA user_version = 4;
        COMMIT;
      `);
    }
    if (version < 5) {
      database.exec(`
        BEGIN IMMEDIATE;
        CREATE TABLE messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role TEXT NOT NULL CHECK (role IN ('user', 'pluto')),
          text TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX messages_user ON messages(user_id, id);
        PRAGMA user_version = 5;
        COMMIT;
      `);
    }
    if (version < 6) {
      database.exec(`
        BEGIN IMMEDIATE;
        CREATE TABLE reminder_alerts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          reminder_id INTEGER NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
          occurrence TEXT NOT NULL, title TEXT NOT NULL,
          delivered_at TEXT,
          UNIQUE(reminder_id, occurrence)
        );
        CREATE INDEX reminder_alerts_pending ON reminder_alerts(user_id, delivered_at, id);
        PRAGMA user_version = 6;
        COMMIT;
      `);
    }
    if (version < 7) {
      database.exec(`
        BEGIN IMMEDIATE;
        CREATE TABLE user_settings (
          user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          preferences TEXT NOT NULL CHECK (json_valid(preferences))
        );
        PRAGMA user_version = 7;
        COMMIT;
      `);
    }
    if (version < 8) {
      database.exec(`
        BEGIN IMMEDIATE;
        CREATE TABLE activity (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          event_type TEXT NOT NULL,
          title TEXT NOT NULL,
          detail TEXT NOT NULL,
          scheduled_for TEXT,
          created_at INTEGER NOT NULL DEFAULT (CAST((julianday('now')-2440587.5)*86400000 AS INTEGER))
        );
        CREATE INDEX activity_user ON activity(user_id, id);
        CREATE TRIGGER activity_keep_recent AFTER INSERT ON activity BEGIN
          DELETE FROM activity WHERE user_id = NEW.user_id AND id NOT IN
            (SELECT id FROM activity WHERE user_id = NEW.user_id ORDER BY id DESC LIMIT 200);
        END;

        CREATE TRIGGER activity_tasks_created AFTER INSERT ON tasks
        WHEN NEW.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM users WHERE id=NEW.user_id)
        BEGIN
          INSERT INTO activity (user_id,event_type,title,detail)
          VALUES (NEW.user_id,'tasks_created','Task created',NEW.title);
        END;

        CREATE TRIGGER activity_tasks_deleted AFTER DELETE ON tasks
        WHEN OLD.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM users WHERE id=OLD.user_id)
        BEGIN
          INSERT INTO activity (user_id,event_type,title,detail)
          VALUES (OLD.user_id,'tasks_deleted','Task deleted',OLD.title);
        END;

        CREATE TRIGGER activity_tasks_updated AFTER UPDATE OF title,due_date,due_time,done,priority,automated ON tasks
        WHEN NEW.user_id IS NOT NULL AND (OLD.title IS NOT NEW.title OR OLD.due_date IS NOT NEW.due_date OR OLD.due_time IS NOT NEW.due_time OR OLD.done IS NOT NEW.done OR OLD.priority IS NOT NEW.priority OR OLD.automated IS NOT NEW.automated)
        BEGIN
          INSERT INTO activity (user_id,event_type,title,detail)
          VALUES (NEW.user_id,'tasks_updated',CASE
            WHEN OLD.done=0 AND NEW.done=1 THEN 'Task completed'
            WHEN OLD.done=1 AND NEW.done=0 THEN 'Task reopened'
            
            ELSE 'Task updated' END,NEW.title);
        END;

        CREATE TRIGGER activity_reminders_created AFTER INSERT ON reminders
        WHEN NEW.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM users WHERE id=NEW.user_id)
        BEGIN
          INSERT INTO activity (user_id,event_type,title,detail)
          VALUES (NEW.user_id,'reminders_created','Reminder created',NEW.title);
        END;

        CREATE TRIGGER activity_reminders_deleted AFTER DELETE ON reminders
        WHEN OLD.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM users WHERE id=OLD.user_id)
        BEGIN
          INSERT INTO activity (user_id,event_type,title,detail)
          VALUES (OLD.user_id,'reminders_deleted','Reminder deleted',OLD.title);
        END;

        CREATE TRIGGER activity_reminders_updated AFTER UPDATE OF title,due_date,due_time,done,enabled ON reminders
        WHEN NEW.user_id IS NOT NULL AND (OLD.title IS NOT NEW.title OR OLD.due_date IS NOT NEW.due_date OR OLD.due_time IS NOT NEW.due_time OR OLD.done IS NOT NEW.done OR OLD.enabled IS NOT NEW.enabled)
        BEGIN
          INSERT INTO activity (user_id,event_type,title,detail)
          VALUES (NEW.user_id,'reminders_updated',CASE
            WHEN OLD.done=0 AND NEW.done=1 THEN 'Reminder completed'
            WHEN OLD.done=1 AND NEW.done=0 THEN 'Reminder reopened'
            WHEN OLD.enabled=1 AND NEW.enabled=0 THEN 'Reminder paused' WHEN OLD.enabled=0 AND NEW.enabled=1 THEN 'Reminder enabled'
            ELSE 'Reminder updated' END,NEW.title);
        END;

        CREATE TRIGGER activity_reminder_due AFTER INSERT ON reminder_alerts BEGIN
          INSERT INTO activity (user_id,event_type,title,detail,scheduled_for)
          VALUES (NEW.user_id,'reminder_due','Reminder due',NEW.title,NEW.occurrence);
        END;
        PRAGMA user_version = 8;
        COMMIT;
      `);
    }
    return database;
  } catch (error) {
    try { database.exec('ROLLBACK'); } catch { /* No transaction is active. */ }
    database.close();
    throw error;
  }
}

module.exports = { openDatabase, DEFAULT_DATABASE, SCHEMA_VERSION };
