import { createInterface } from 'node:readline';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { createPool } from '../src/db/pool.js';

dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});

const username = process.argv[2]?.trim().toLowerCase();
if (!username || !process.stdin.isTTY) {
  console.error('Run this command in a PowerShell terminal with a username.');
  process.exit(1);
}

function readPassword(prompt) {
  return new Promise((resolve, reject) => {
    const input = createInterface({input: process.stdin, output: process.stdout, terminal: true});
    input.stdoutMuted = false;
    input._writeToOutput = function (text) {
      if (!this.stdoutMuted) this.output.write(text);
    };
    input.once('SIGINT', () => { input.close(); reject(new Error('Password reset cancelled.')); });
    input.question(prompt, answer => {
      input.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    input.stdoutMuted = true;
  });
}

let pool;
try {
  const password = await readPassword('New password: ');
  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Use at least 12 characters and at most 72 UTF-8 bytes.');
  }
  const confirmation = await readPassword('Confirm new password: ');
  if (password !== confirmation) throw new Error('Passwords do not match. Run the command again.');
  const passwordHash = await bcrypt.hash(password, 12);
  pool = createPool();
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[user]] = await connection.execute(
      'SELECT id FROM users WHERE username=? AND email IS NOT NULL AND password_hash IS NOT NULL FOR UPDATE', [username],
    );
    if (!user) throw new Error('No registered account found with that username.');
    await connection.execute('UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=?', [passwordHash, user.id]);
    await connection.execute('DELETE FROM password_resets WHERE user_id=?', [user.id]);
    await connection.execute('DELETE FROM sessions WHERE user_id=?', [user.id]);
    await connection.commit();
    console.log('Password updated for ' + username + '. Sign in again with your email and new password.');
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (pool) await pool.end();
}
