const express = require('express');
const { randomBytes, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const derive = promisify(scrypt);
const COOKIE = 'pluto_session';
const TTL = 7 * 24 * 60 * 60;
const digest = value => createHash('sha256').update(value).digest('hex');

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 64);
  return salt + ':' + hash.toString('hex');
}
async function verifyPassword(password, stored) {
  const [salt, hex] = stored.split(':');
  if (!salt || !/^[0-9a-f]{128}$/.test(hex || '')) return false;
  const actual = await derive(password, salt, 64);
  return timingSafeEqual(actual, Buffer.from(hex, 'hex'));
}
function tokenFrom(request) {
  return (request.headers.cookie || '').split(';').map(x => x.trim())
    .find(x => x.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
}
function sessionUser(database, request) {
  const token = tokenFrom(request);
  if (!database || !/^[a-f0-9]{64}$/.test(token)) return null;
  return database.prepare(`SELECT users.id, users.username FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE token_hash = ? AND expires_at > ?`).get(digest(token), Date.now()) || null;
}
function requireUser(database, page = false) {
  return (request, response, next) => {
    request.user = sessionUser(database, request);
    if (request.user) return next();
    return page ? response.redirect('/login') : response.status(401).json({ error: 'Please sign in again.' });
  };
}
function sameOrigin(request, response, next) {
  // Browser mutations must come from this server. Non-browser clients may omit Origin.
  const origin = request.get('origin');
  if (origin) {
    try {
      const url = new URL(origin);
      if (url.host !== request.get('host') || url.protocol !== request.protocol + ':') throw new Error();
    } catch { return response.status(403).json({ error: 'Request origin is not allowed.' }); }
  }
  if (request.get('sec-fetch-site') === 'cross-site') return response.status(403).json({ error: 'Request origin is not allowed.' });
  next();
}
function createAuthRouter(database) {
  const router = express.Router();
  const attempts = new Map();
  const cookieOptions = request => ({ httpOnly: true, sameSite: 'strict', secure: request.secure, path: '/' });
  function startSession(request, response, user) {
    const old = tokenFrom(request);
    if (old) database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(digest(old));
    database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
    const token = randomBytes(32).toString('hex');
    database.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(digest(token), user.id, Date.now() + TTL * 1000);
    response.cookie(COOKIE, token, { ...cookieOptions(request), maxAge: TTL * 1000 });
    return response.json({ user: { id: user.id, username: user.username } });
  }
  router.use((_request, response, next) => database ? next() : response.status(503).json({ error: 'Database unavailable.' }));
  router.use(express.json({ limit: '8kb' }));
  router.get('/me', requireUser(database), (request, response) => {
    response.set('Cache-Control','no-store');
    const count=database.prepare('SELECT count(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ?').get(request.user.id,Date.now()).n;
    return response.json({user:request.user,activeSessions:count});
  });
  router.post('/logout', (request, response) => {
    const token = tokenFrom(request);
    if (token) database.prepare('DELETE FROM sessions WHERE token_hash = ?').run(digest(token));
    response.clearCookie(COOKIE, cookieOptions(request));
    return response.json({ ok: true });
  });
  // Account changes require a current session and a password check.
  router.post(['/change-password','/logout-others'], requireUser(database), async (request,response) => {
    response.set('Cache-Control','no-store');
    if(request.get('X-Pluto-Account') !== String(request.user.id)) {
      return response.status(409).json({error:'Your account changed. Refresh Pluto before continuing.'});
    }
    const currentPassword=request.body?.currentPassword;
    const changing=request.path==='/change-password';
    const newPassword=request.body?.newPassword;
    if(typeof currentPassword!=='string' || currentPassword.length<10 || currentPassword.length>128 ||
       (changing && (typeof newPassword!=='string' || newPassword.length<10 || newPassword.length>128 ||
         newPassword!==request.body?.confirmPassword || newPassword===currentPassword))) {
      return response.status(400).json({error:changing?'Enter your current password and a different new password of 10–128 characters. Both new passwords must match.':'Enter your current password.'});
    }
    const key='account:'+request.user.id+':'+request.ip,now=Date.now();
    let rate=attempts.get(key);
    if(!rate || rate.until<now){rate={count:0,until:now+15*60*1000};attempts.set(key,rate);}
    if(++rate.count>10)return response.status(429).json({error:'Too many attempts. Try again in 15 minutes.'});
    try {
      const user=database.prepare('SELECT id,username,password_hash FROM users WHERE id = ?').get(request.user.id);
      if(!user || !await verifyPassword(currentPassword,user.password_hash)) {
        return response.status(403).json({error:'The current password is incorrect.'});
      }
      const hash=changing?await hashPassword(newPassword):user.password_hash;
      const token=randomBytes(32).toString('hex');
      let revoked;
      database.exec('BEGIN IMMEDIATE');
      try {
        const fresh=sessionUser(database,request);
        const current=database.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id);
        if(!fresh || !current || current.password_hash!==user.password_hash) {
          database.exec('ROLLBACK');
          return response.status(401).json({error:'Your session or password changed. Please sign in again.'});
        }
        revoked=database.prepare('SELECT count(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ? AND token_hash <> ?')
          .get(user.id,Date.now(),digest(tokenFrom(request))).n;
        if(changing)database.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash,user.id);
        database.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
        database.prepare('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)')
          .run(digest(token),user.id,Date.now()+TTL*1000);
        database.prepare('INSERT INTO activity (user_id,event_type,title,detail) VALUES (?,?,?,?)')
          .run(user.id,changing?'account_password_changed':'account_sessions_ended',changing?'Password changed':'Other sessions signed out',
            revoked+' other '+(revoked===1?'session':'sessions')+' ended.');
        database.exec('COMMIT');
      } catch(error){try{database.exec('ROLLBACK');}catch{}throw error;}
      attempts.delete(key);
      response.cookie(COOKIE,token,{...cookieOptions(request),maxAge:TTL*1000});
      return response.json({ok:true,revoked,activeSessions:1,user:{id:user.id,username:user.username}});
    } catch(error) {
      console.error('Account update failed:',error?.name);
      return response.status(500).json({error:'Could not update your account. Please retry.'});
    }
  });

  router.post(['/register', '/login'], async (request, response) => {
    const username = typeof request.body?.username === 'string' ? request.body.username.trim().toLowerCase() : '';
    const password = request.body?.password;
    if (!/^[a-z0-9_.-]{3,64}$/.test(username) || typeof password !== 'string' || password.length < 10 || password.length > 128) {
      return response.status(400).json({ error: 'Use a 3–64 character username and a password of 10–128 characters.' });
    }
    const key = request.ip;
    const now = Date.now();
    let rate = attempts.get(key);
    if (!rate || rate.until < now) { rate = { count: 0, until: now + 15 * 60 * 1000 }; attempts.set(key, rate); }
    if (++rate.count > 20) return response.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
    try {
      let user;
      if (request.path === '/register') {
        if (database.prepare('SELECT id FROM users WHERE username = ?').get(username)) {
          return response.status(409).json({ error: 'That username is already in use.' });
        }
        const hash = await hashPassword(password);
        database.exec('BEGIN IMMEDIATE');
        try {
          const first = !database.prepare('SELECT id FROM users LIMIT 1').get();
          user = database.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?) RETURNING id, username').get(username, hash);
          if (first) {
            database.prepare('UPDATE tasks SET user_id = ? WHERE user_id IS NULL').run(user.id);
            database.prepare('UPDATE reminders SET user_id = ? WHERE user_id IS NULL').run(user.id);
          }
          database.exec('COMMIT');
        } catch (error) { try { database.exec('ROLLBACK'); } catch {} throw error; }
      } else {
        const row = database.prepare('SELECT * FROM users WHERE username = ?').get(username);
        // Run scrypt even for unknown users to reduce username timing differences.
        const stored = row?.password_hash || '00000000000000000000000000000000:' + '00'.repeat(64);
        if (!await verifyPassword(password, stored) || !row) return response.status(401).json({ error: 'Incorrect username or password.' });
        if(database.prepare('SELECT password_hash FROM users WHERE id = ?').get(row.id)?.password_hash !== row.password_hash) {
          return response.status(401).json({error:'Your password changed. Please sign in with the current password.'});
        }
        user = row;
      }
      attempts.delete(key);
      return startSession(request, response, user);
    } catch (error) {
      if (String(error.message).includes('UNIQUE constraint')) return response.status(409).json({ error: 'That username is already in use.' });
      console.error('Account request failed:', error);
      return response.status(500).json({ error: 'Could not complete the account request.' });
    }
  });
  return router;
}
module.exports = { createAuthRouter, requireUser, sameOrigin };
