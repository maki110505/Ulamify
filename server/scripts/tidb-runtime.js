import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {databaseOptions} from '../src/db/pool.js';

export const databaseKeys = ['DB_DRIVER','DB_HOST','DB_PORT','DB_NAME','DB_USER','DB_PASSWORD','DB_CONNECTION_LIMIT','DB_TLS','DB_TLS_CA_FILE'];
export const runtimeFile = new URL('../.env.tidb.runtime', import.meta.url);
export const runtimeEnv = () => dotenv.parse(readFileSync(runtimeFile));
export const configHash = env => createHash('sha256').update(JSON.stringify(databaseKeys.map(key => [key, env[key] || '']))).digest('hex');

export function validateRuntime(env) {
  if (env.DB_DRIVER !== 'tidb' || env.DB_TLS !== 'true' || env.DB_NAME !== 'ulamify' ||
      !/^[A-Za-z0-9_-]+\.ulamify_app$/.test(env.DB_USER || '') || !env.DB_PASSWORD) throw new Error('Use the private restricted TiDB application account configuration.');
  databaseOptions(env);
}

export function verifyGrants(rows, requireAll = true) {
  const permissions = new Set();
  for (const row of rows) {
    const grant = String(Object.values(row)[0]);
    if (/WITH GRANT OPTION/i.test(grant)) throw new Error('The runtime account must not grant privileges to other users.');
    if (/^GRANT USAGE ON \*\.\* TO /i.test(grant)) continue;
    const match = /^GRANT ([A-Z, ]+) ON `?ulamify`?\.\* TO /i.exec(grant);
    if (!match) throw new Error('The runtime account has unexpected global, role, table or database privileges.');
    for (const permission of match[1].toUpperCase().split(/,\s*/)) {
      if (!['SELECT','INSERT','UPDATE','DELETE'].includes(permission)) throw new Error('The runtime account has privileges beyond the four application permissions.');
      permissions.add(permission);
    }
  }
  if (requireAll && permissions.size !== 4) throw new Error('The runtime account needs SELECT, INSERT, UPDATE and DELETE on ulamify only.');
}

export async function checkRuntime(env, requireAll = true) {
  validateRuntime(env);
  // Connecting without a selected database allows recovery if CREATE USER succeeded
  // but GRANT was interrupted. Authentication must still prove the saved credential.
  const connection = await mysql.createConnection({...databaseOptions(env), database: undefined});
  try {
    const [[row]] = await connection.query('SELECT VERSION() AS version,CURRENT_USER() AS account');
    const socket = connection.connection?.stream;
    if (!row.version.includes('TiDB') || !row.account.startsWith(env.DB_USER + '@') || !socket?.encrypted || socket.authorized !== true) throw new Error('The restricted account did not establish a verified TiDB TLS connection.');
    const [grants] = await connection.query('SHOW GRANTS'); verifyGrants(grants, requireAll);
    if (requireAll) {
      await connection.query('USE ulamify');
      await connection.query('SELECT recipe_id FROM recipe_ratings LIMIT 0');
    }
  } finally {await connection.end();}
}

export function replaceDatabaseSettings(source, env) {
  validateRuntime(env);
  const newline = source.includes('\r\n') ? '\r\n' : '\n'; const written = new Set();
  function setting(key) {
    const value = env[key] || '';
    // Single-quoted dotenv values preserve Windows paths and literal # characters.
    if (/[\r\n']/.test(value)) throw new Error('The database setting cannot be safely written as a single-line dotenv value.');
    return key + "='" + value + "'";
  }
  const lines = source.split(/\r?\n/).flatMap(line => {
    const match = /^\s*(?:export\s+)?([A-Z_]+)\s*=/.exec(line);
    if (!match || !databaseKeys.includes(match[1])) return [line];
    if (written.has(match[1])) return [];
    written.add(match[1]); return [setting(match[1])];
  });
  for (const key of databaseKeys) if (!written.has(key)) lines.push(setting(key));
  return lines.join(newline).replace(/(?:\r?\n)*$/, newline);
}
