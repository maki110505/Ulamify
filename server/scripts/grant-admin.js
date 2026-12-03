import dotenv from 'dotenv';
import { createPool } from '../src/db/pool.js';
import {canSignIn} from '../src/services/email-auth.js';

dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
const username = process.argv[2];
if (!username) throw new Error('Provide the registered username: npm.cmd run admin:grant -w server -- your_username');
const pool = createPool();
const connection = await pool.getConnection();
try {
  await connection.beginTransaction();
  const [[user]] = await connection.execute('SELECT id,username,role,is_banned,password_hash,email_verification_required,email_verified_at FROM users WHERE username=? FOR UPDATE', [username]);
  if (!user?.password_hash) throw new Error('That username has no registered login account.');
  if (!canSignIn(user)) throw new Error('Confirm this account email before granting administrator access.');
  if (user.is_banned) throw new Error('Unban this account before granting administrator access.');
  await connection.execute("UPDATE users SET role='admin' WHERE id=?", [user.id]);
  if (user.role !== 'admin') await connection.execute('DELETE FROM sessions WHERE user_id=?', [user.id]);
  await connection.commit();
  console.log('Administrator access granted to ' + user.username + '. Log in again to open /admin.');
} catch (error) {
  await connection.rollback();
  console.error(error.message);
  process.exitCode = 1;
} finally {
  connection.release();
  await pool.end();
}
