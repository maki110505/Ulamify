import session from 'express-session';
import { createHash } from 'node:crypto';

export const SESSION_MAX_AGE = 8 * 60 * 60 * 1000;
const hash = sid => createHash('sha256').update(sid).digest('hex');

export class MysqlSessionStore extends session.Store {
  constructor(pool) {
    super();
    this.pool = pool;
  }
  get(sid, callback) {
    this.pool.execute('SELECT payload FROM sessions WHERE sid_hash=? AND expires_at>?', [hash(sid), Date.now()])
      .then(([rows]) => callback(null, rows[0]?.payload || null), callback);
  }
  set(sid, value, callback = () => {}) {
    // Only the opaque session identifier lives in the browser. Store its hash
    // in MySQL so a database read does not expose usable session cookies.
    const expiresAt = value.authExpiresAt;
    if (!value.userId || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      this.destroy(sid, callback);
      return;
    }
    this.pool.execute(
      'INSERT INTO sessions(sid_hash,user_id,payload,expires_at) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload),expires_at=VALUES(expires_at)',
      [hash(sid), value.userId, JSON.stringify(value), expiresAt],
    ).then(() => callback(null), callback);
  }
  destroy(sid, callback = () => {}) {
    this.pool.execute('DELETE FROM sessions WHERE sid_hash=?', [hash(sid)])
      .then(() => callback(null), callback);
  }
  // Sessions have a fixed eight-hour lifetime from login.
  touch(sid, value, callback = () => {}) { callback(null); }
}
