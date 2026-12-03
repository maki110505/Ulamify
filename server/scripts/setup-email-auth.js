import {readFileSync} from 'node:fs';
import {destination, safeFailure} from './tidb-migration.js';
let pool; let connection;
try {
  ({pool, connection} = await destination());
  const sql = readFileSync(new URL('../database/email-auth.sql', import.meta.url), 'utf8');
  const [columns] = await connection.query('SHOW COLUMNS FROM users');
  for (const statement of sql.replace(/^\s*--.*$/gm, '').split(';').map(text => text.trim()).filter(Boolean)) {
    const column = /^ALTER TABLE users ADD COLUMN ([a-z_]+) /.exec(statement)?.[1];
    if (column && columns.some(row => row.Field === column)) continue;
    await connection.query(statement);
  }
  await connection.query('SELECT email_verification_required,email_verified_at FROM users LIMIT 0');
  await connection.query('SELECT code_hash,attempts FROM email_challenges LIMIT 0');
  console.log('Email verification and reset-code storage ready. Existing accounts remain eligible to sign in.');
} catch (error) {console.error(safeFailure(error)); process.exitCode = 1;}
finally {if (connection) connection.release(); if (pool) await pool.end();}
