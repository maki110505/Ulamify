import {createHash, randomBytes} from 'node:crypto';
import bcrypt from 'bcryptjs';
import {HttpError} from '../middleware/errors.js';
import {publicAppOrigin} from './mail.js';

export const RECOVERY_MESSAGE = 'If an eligible account uses that email, a password reset link will arrive shortly.';
export const RESET_LIFETIME = 30 * 60 * 1000;
const hash = token => createHash('sha256').update(token).digest('hex');
const invalid = () => new HttpError(400, 'This reset link is invalid or expired. Request a new link.');

export function createPasswordRecovery(store, mailer, {origin = publicAppOrigin()} = {}) {
  // Requests do not await account lookup or SMTP; the public response has no account-specific data.
  const queue = []; const waiters = []; let running = false;
  async function issue({email, destination}) {
    const token = randomBytes(32).toString('base64url'); const tokenHash = hash(token);
    const user = await store.transaction(async connection => {
      const [[user]] = await connection.execute('SELECT id,email,role,is_banned,password_hash,auth_version FROM users WHERE email=? FOR UPDATE', [email]);
      if (!user || !user.password_hash || user.is_banned || (destination === 'admin' && user.role !== 'admin')) return null;
      const [[previous]] = await connection.execute('SELECT created_at FROM password_resets WHERE user_id=?', [user.id]);
      if (previous && previous.created_at.getTime() > Date.now() - 60000) return null;
      await connection.execute('INSERT INTO password_resets(user_id,token_hash,auth_version,destination,expires_at) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash),auth_version=VALUES(auth_version),destination=VALUES(destination),expires_at=VALUES(expires_at),created_at=CURRENT_TIMESTAMP(3)',
        [user.id, tokenHash, user.auth_version, destination, Date.now() + RESET_LIFETIME]);
      return user;
    });
    if (!user) return;
    const url = new URL(destination === 'admin' ? '/admin/reset-password' : '/reset-password', origin);
    url.hash = new URLSearchParams({token}).toString();
    try {await mailer.sendReset({email: user.email, url: url.href, destination});}
    catch {
      // Keep failed delivery from invalidating a newer token created by another request.
      await store.pool.execute('DELETE FROM password_resets WHERE user_id=? AND token_hash=?', [user.id, tokenHash]);
      throw new Error('Password recovery email delivery failed. Check the SMTP settings.');
    }
  }
  async function pump() {
    if (running) return; running = true;
    while (queue.length) {
      const job = queue.shift();
      try {if (job.type === 'changed') await mailer.sendChanged(job); else await issue(job);} catch {console.warn('Recovery mail job failed. Check database and mail settings; no account details are logged.');}
    }
    running = false; while (waiters.length) waiters.shift()();
  }
  function enqueue(job) {
    if (queue.length >= 100) {console.warn('Recovery mail queue is full.'); return;}
    queue.push(job); void pump();
  }
  return {
    request: (email, destination) => enqueue({type: 'reset', email, destination}),
    drain: () => running || queue.length ? new Promise(resolve => waiters.push(resolve)) : Promise.resolve(),
    async reset(token, password, destination) {
      const tokenHash = hash(token);
      const [[candidate]] = await store.pool.execute('SELECT user_id FROM password_resets WHERE token_hash=? AND expires_at>?', [tokenHash, Date.now()]);
      if (!candidate) throw invalid();
      const passwordHash = await bcrypt.hash(password, 12);
      const email = await store.transaction(async connection => {
        // All credential changes lock the user before touching reset tokens or sessions.
        const [[user]] = await connection.execute('SELECT id,email,role,is_banned,auth_version FROM users WHERE id=? FOR UPDATE', [candidate.user_id]);
        const [[reset]] = await connection.execute('SELECT * FROM password_resets WHERE user_id=? AND token_hash=? FOR UPDATE', [candidate.user_id, tokenHash]);
        if (!user || user.is_banned || !reset || reset.expires_at <= Date.now() || reset.auth_version !== user.auth_version || reset.destination !== destination || (destination === 'admin' && user.role !== 'admin')) throw invalid();
        await connection.execute('UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=?', [passwordHash, user.id]);
        await connection.execute('DELETE FROM password_resets WHERE user_id=?', [user.id]);
        await connection.execute('DELETE FROM sessions WHERE user_id=?', [user.id]);
        return user.email;
      });
      enqueue({type: 'changed', email, destination});
      return {redirectTo: destination === 'admin' ? '/admin/login' : '/login'};
    },
  };
}
