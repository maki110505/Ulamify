import dotenv from 'dotenv';
import {readFileSync, writeFileSync, mkdirSync, renameSync} from 'node:fs';
import {join, relative} from 'node:path';
import {randomUUID, createHash} from 'node:crypto';
import {createPool} from '../src/db/pool.js';
import {loadTransfer, root, verifyData, safeFailure} from './tidb-migration.js';
import {runtimeEnv, checkRuntime, configHash, replaceDatabaseSettings} from './tidb-runtime.js';

let pool; let connection;
try {
  if (process.argv.length !== 3) throw new Error('Supply the verified private transfer folder to check for local/cloud drift before cutover.');
  const {bundle} = loadTransfer(process.argv[2]);
  const env = runtimeEnv(); await checkRuntime(env);
  const receipt = JSON.parse(readFileSync(join(root, '.local-data/tidb/runtime-check.json'), 'utf8'));
  if (receipt.configHash !== configHash(env)) throw new Error('Run db:tidb:test with these runtime credentials before switching the app.');
  const file = new URL('../.env', import.meta.url); const original = readFileSync(file, 'utf8');
  const old = dotenv.parse(original);
  if (!['127.0.0.1','localhost','::1'].includes(old.DB_HOST) || old.DB_DRIVER === 'tidb') throw new Error('Normal app settings are no longer local MySQL. Review the active configuration before switching.');
  // Confirm the local database has not changed since the snapshot. Never discard newer work.
  pool = createPool(old); connection = await pool.getConnection();
  await connection.query("SET time_zone = '+00:00'");
  await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY'); await connection.beginTransaction();
  try {
    for (const table of bundle.tables.filter(table => !table.excluded)) {
      await verifyData(connection, {tables: [table]});
    }
  } finally {await connection.rollback(); connection.release(); connection = null; await pool.end(); pool = null;}
  pool = createPool(env); connection = await pool.getConnection();
  await connection.query("SET time_zone = '+00:00'");
  await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'); await connection.beginTransaction();
  try {await verifyData(connection, bundle);} finally {await connection.rollback();}
  const updated = replaceDatabaseSettings(original, env);
  if (JSON.stringify(dotenv.parse(updated).SESSION_SECRET) !== JSON.stringify(old.SESSION_SECRET)) throw new Error('Session configuration changed unexpectedly; cutover refused.');
  const folder = join(root, '.local-data/tidb-cutover', randomUUID()); mkdirSync(folder, {recursive: true});
  writeFileSync(join(folder, 'server.env'), original, {flag: 'wx', mode: 0o600});
  // Refuse concurrent editor changes rather than replacing unsaved configuration work.
  if (readFileSync(file, 'utf8') !== original) throw new Error('server/.env changed during validation; save/review it and rerun.');
  const temporary = new URL('../.env.tidb-switch-' + randomUUID(), import.meta.url);
  writeFileSync(temporary, updated, {flag: 'wx', mode: 0o600}); renameSync(temporary, file);
  writeFileSync(join(folder, 'receipt.json'), JSON.stringify({switchedAt: new Date().toISOString(), localConfigHash: createHash('sha256').update(original).digest('hex'), runtimeConfigHash: configHash(env)}, null, 2), {mode: 0o600});
  console.log('server/.env now uses the restricted TiDB app account with verified TLS.');
  console.log('Private local-MySQL settings backup: ' + relative(root, join(folder, 'server.env')));
  console.log('Other app settings and local MySQL data were preserved. Restart npm.cmd run dev to use TiDB.');
} catch (error) {console.error(safeFailure(error)); process.exitCode = 1;}
finally {if (connection) connection.release(); if (pool) await pool.end();}
