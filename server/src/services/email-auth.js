import {createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual} from 'node:crypto';
import bcrypt from 'bcryptjs';
import {HttpError} from '../middleware/errors.js';
import {publicAppOrigin} from './mail.js';

export const RECOVERY_MESSAGE = 'If an eligible account uses that email, a reset code will arrive shortly.';
export const CONFIRM_MESSAGE = 'If this account needs confirmation, an email will arrive shortly.';
export const RESET_LIFETIME = 10 * 60 * 1000;
export const CONFIRM_LIFETIME = 30 * 60 * 1000;
export const canSignIn = user => Boolean(user && (!user.email_verification_required || user.email_verified_at));
const invalidCode = () => new HttpError(400, 'This code is incorrect, expired or already used. Request a new code if needed.');
const invalidLink = () => new HttpError(400, 'This confirmation link is invalid, expired or already used. Try logging in to request a new email.');
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function createEmailAuth(store, mailer, {secret, origin = publicAppOrigin(), now = Date.now} = {}) {
  if (!secret || secret.length < 32) throw new Error('Email authentication needs a persistent server secret of at least 32 characters.');
  // A keyed digest prevents offline guessing of short codes from a database-only leak.
  const digest = (id, userId, purpose, destination, value) => createHmac('sha256', secret).update(JSON.stringify([id, userId, purpose, destination, value])).digest('hex');
  const queue = []; const waiters = []; let running = false;
  async function reserveBudget(connection) {
    const day = new Date(now()).toISOString().slice(0, 10);
    await connection.execute('INSERT INTO email_delivery_budget(day,sends) VALUES(?,0) ON DUPLICATE KEY UPDATE day=VALUES(day)', [day]);
    const [[budget]] = await connection.execute('SELECT sends FROM email_delivery_budget WHERE day=? FOR UPDATE', [day]);
    return {day, available: budget.sends < 250};
  }
  async function spend(connection, day) {await connection.execute('UPDATE email_delivery_budget SET sends=sends+1 WHERE day=?', [day]);}
  async function issue({email, purpose, destination}) {
    const value = purpose === 'verify' ? randomBytes(32).toString('base64url') : String(randomInt(1000000)).padStart(6, '0');
    const id = randomUUID();
    const issued = await store.transaction(async connection => {
      // Use a consistent budget -> user -> challenge lock order across issuing jobs.
      const budget = await reserveBudget(connection); if (!budget.available) return null;
      const [[user]] = await connection.execute('SELECT id,email,password_hash,role,is_banned,auth_version,email_verification_required,email_verified_at FROM users WHERE email=? FOR UPDATE', [email]);
      if (!user?.password_hash || user.is_banned || destination === 'admin' && user.role !== 'admin' || purpose === 'verify' && canSignIn(user)) return null;
      const [[old]] = await connection.execute('SELECT * FROM email_challenges WHERE user_id=? AND purpose=? AND destination=?', [user.id, purpose, destination]);
      const currentWindow = old && old.window_start > now() - 3600000;
      if (old && old.last_sent_at > now() - 60000 || currentWindow && old.send_count >= 5) return null;
      const codeHash = digest(id, user.id, purpose, destination, value);
      await connection.execute(`INSERT INTO email_challenges(id,user_id,purpose,destination,code_hash,auth_version,expires_at,attempts,send_count,window_start,last_sent_at)
        VALUES(?,?,?,?,?,?,?,0,?,?,?) ON DUPLICATE KEY UPDATE id=VALUES(id),code_hash=VALUES(code_hash),auth_version=VALUES(auth_version),
        expires_at=VALUES(expires_at),attempts=0,send_count=VALUES(send_count),window_start=VALUES(window_start),last_sent_at=VALUES(last_sent_at)`,
      [id, user.id, purpose, destination, codeHash, user.auth_version, now() + (purpose === 'verify' ? CONFIRM_LIFETIME : RESET_LIFETIME),
        currentWindow ? old.send_count + 1 : 1, currentWindow ? old.window_start : now(), now()]);
      await spend(connection, budget.day);
      return user;
    });
    if (!issued) return;
    try {
      if (purpose === 'verify') {
        const url = new URL('/confirm-email', origin); url.hash = new URLSearchParams({id, token: value}).toString();
        await mailer.sendConfirmation({email: issued.email, url: url.href});
      } else await mailer.sendCode({email: issued.email, code: value, purpose: 'reset', destination});
    } catch {
      // Expire only this delivery's challenge. Preserve rate counters and newer requests.
      await store.pool.execute('UPDATE email_challenges SET expires_at=0 WHERE id=?', [id]);
      throw new Error('Email delivery failed; review provider logs privately.');
    }
  }
  async function pump() {
    if (running) return; running = true;
    try {
      while (queue.length) {
        const job = queue.shift();
        try {
          if (job.type === 'changed') {
            const allowed = await store.transaction(async connection => {const budget = await reserveBudget(connection); if (!budget.available) return false; await spend(connection, budget.day); return true;});
            if (allowed) await mailer.sendChanged(job);
          } else await issue(job);
        } catch {console.warn('Authentication email job failed. Check database and provider settings; no account details are logged.');}
      }
    } finally {running = false; while (waiters.length) waiters.shift()();}
  }
  const enqueue = job => {if (queue.length >= 100) {console.warn('Authentication email queue is full.'); return;} queue.push(job); void pump();};
  return {
    request: (email, destination) => enqueue({email, purpose: 'reset', destination}),
    requestConfirmation: email => enqueue({email, purpose: 'verify', destination: 'member'}),
    drain: () => running || queue.length ? new Promise(resolve => waiters.push(resolve)) : Promise.resolve(),
    async confirm(id, token) {
      const [[candidate]] = await store.pool.execute("SELECT user_id FROM email_challenges WHERE id=? AND purpose='verify'", [id]);
      if (!candidate) throw invalidLink();
      const userId = await store.transaction(async connection => {
        const [[user]] = await connection.execute('SELECT * FROM users WHERE id=? FOR UPDATE', [candidate.user_id]);
        const [[entry]] = await connection.execute('SELECT * FROM email_challenges WHERE id=? FOR UPDATE', [id]);
        if (!user || user.is_banned || canSignIn(user) || !entry || entry.purpose !== 'verify' || entry.expires_at <= now() || entry.auth_version !== user.auth_version || !same(entry.code_hash, digest(id, user.id, 'verify', 'member', token))) return null;
        await connection.execute('UPDATE users SET email_verified_at=CURRENT_TIMESTAMP(3) WHERE id=?', [user.id]);
        await connection.execute('DELETE FROM email_challenges WHERE user_id=?', [user.id]);
        return user.id;
      });
      if (!userId) throw invalidLink();
      return store.userById(userId);
    },
    async reset(email, code, password, destination) {
      // Hash outside the transaction so password work does not hold row locks.
      const passwordHash = await bcrypt.hash(password, 12);
      const result = await store.transaction(async connection => {
        const [[user]] = await connection.execute('SELECT * FROM users WHERE email=? FOR UPDATE', [email]);
        if (!user || user.is_banned || !user.password_hash || destination === 'admin' && user.role !== 'admin') return null;
        const [[entry]] = await connection.execute("SELECT * FROM email_challenges WHERE user_id=? AND purpose='reset' AND destination=? FOR UPDATE", [user.id, destination]);
        if (!entry || entry.expires_at <= now() || entry.auth_version !== user.auth_version || entry.attempts >= 5) return null;
        if (!same(entry.code_hash, digest(entry.id, user.id, 'reset', destination, code))) {
          // Commit incorrect attempts; throwing here would roll back the brute-force limit.
          await connection.execute('UPDATE email_challenges SET attempts=attempts+1 WHERE id=?', [entry.id]); return null;
        }
        await connection.execute('UPDATE users SET password_hash=?,auth_version=auth_version+1,email_verified_at=COALESCE(email_verified_at,CURRENT_TIMESTAMP(3)) WHERE id=?', [passwordHash, user.id]);
        await connection.execute('DELETE FROM email_challenges WHERE user_id=?', [user.id]);
        await connection.execute('DELETE FROM password_resets WHERE user_id=?', [user.id]);
        await connection.execute('DELETE FROM sessions WHERE user_id=?', [user.id]);
        return {email: user.email};
      });
      if (!result) throw invalidCode();
      enqueue({type: 'changed', email: result.email, destination});
      return {redirectTo: destination === 'admin' ? '/admin/login' : '/login'};
    },
  };
}
