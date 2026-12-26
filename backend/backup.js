const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { DEFAULT_DATABASE } = require('./database');

const BACKUP_DIR = process.env.PLUTO_BACKUP_DIR || path.join(__dirname, 'backups');
const KEEP_BACKUPS = 7;

function backupDatabase({ source = DEFAULT_DATABASE, destinationDir = BACKUP_DIR, now = new Date() } = {}) {
  if (!fs.existsSync(source)) throw new Error('Pluto database does not exist.');
  fs.mkdirSync(destinationDir, { recursive: true });
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const filename = `pluto-${stamp}-${process.pid}.sqlite`;
  const temporary = path.join(destinationDir, `${filename}.tmp`);
  const destination = path.join(destinationDir, filename);
  const sourceDb = new DatabaseSync(source, { readOnly: true });
  try {
    sourceDb.exec(`VACUUM INTO '${temporary.replace(/'/g, "''")}'`);
  } finally {
    sourceDb.close();
  }
  try {
    const copy = new DatabaseSync(temporary, { readOnly: true });
    try {
      const result = copy.prepare('PRAGMA integrity_check').get();
      if (result.integrity_check !== 'ok') throw new Error('Backup integrity check failed.');
      const sourceVersion = new DatabaseSync(source, { readOnly: true });
      try {
        if (copy.prepare('PRAGMA user_version').get().user_version !== sourceVersion.prepare('PRAGMA user_version').get().user_version) {
          throw new Error('Backup schema version differs from the source.');
        }
      } finally { sourceVersion.close(); }
    } finally { copy.close(); }
    fs.renameSync(temporary, destination);
    const files = fs.readdirSync(destinationDir)
      .filter(name => /^pluto-\d{4}-.*\.sqlite$/.test(name))
      .sort().reverse();
    const days = new Set();
    for (const old of files) {
      const day = old.slice(6, 16);
      if (days.has(day) || days.size >= KEEP_BACKUPS) fs.unlinkSync(path.join(destinationDir, old));
      else days.add(day);
    }
    return destination;
  } catch (error) {
    try { fs.unlinkSync(temporary); } catch { /* No temporary copy remains. */ }
    throw error;
  }
}

if (require.main === module) {
  try {
    console.log(`Verified SQLite backup: ${backupDatabase()}`);
  } catch (error) {
    console.error(`SQLite backup failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { backupDatabase };
