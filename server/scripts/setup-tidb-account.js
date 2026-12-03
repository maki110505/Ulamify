import dotenv from 'dotenv';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {destination, safeFailure} from './tidb-migration.js';
import {runtimeFile, runtimeEnv, checkRuntime} from './tidb-runtime.js';

let pool; let connection;
try {
  const admin = dotenv.parse(readFileSync(new URL('../.env.tidb', import.meta.url)));
  if (!/^[A-Za-z0-9_-]+\.root$/.test(admin.DB_USER || '')) throw new Error('Use the separate TiDB migration administrator configuration for provisioning.');
  const name = admin.DB_USER.replace(/\.root$/, '.ulamify_app');
  ({pool, connection} = await destination());
  const [[existing]] = await connection.execute("SELECT COUNT(*) AS total FROM mysql.user WHERE User=? AND Host='%'", [name]);
  let env;
  if (existsSync(runtimeFile)) {
    env = runtimeEnv();
    if (env.DB_USER !== name || env.DB_HOST !== admin.DB_HOST || env.DB_PORT !== admin.DB_PORT) throw new Error('Existing private runtime configuration targets a different account or server. Nothing was changed.');
    // Do not alter somebody else's existing account, even if its name matches.
    if (existing.total) await checkRuntime(env, false);
  } else {
    if (existing.total) throw new Error('That cloud account already exists without a saved runtime configuration. Recover its credential privately; its password was not changed.');
    env = {...admin, DB_USER: name, DB_PASSWORD: randomBytes(32).toString('base64url'), DB_CONNECTION_LIMIT: '2'};
    const keys = ['DB_DRIVER','DB_HOST','DB_PORT','DB_NAME','DB_USER','DB_PASSWORD','DB_CONNECTION_LIMIT','DB_TLS','DB_TLS_CA_FILE'];
    if (keys.some(key => /[\r\n']/.test(env[key] || ''))) throw new Error('Review the private configuration format before creating the runtime account.');
    writeFileSync(runtimeFile, '# Private restricted TiDB runtime credentials. Never commit or share this file.\n' + keys.map(key => key + "='" + (env[key] || '') + "'").join('\n') + '\n', {flag: 'wx', mode: 0o600});
  }
  // query placeholders are escaped by mysql2; passwords never enter shell arguments or logs.
  if (!existing.total) await connection.query("CREATE USER ?@'%' IDENTIFIED BY ? REQUIRE SSL", [name, env.DB_PASSWORD]);
  await connection.query("GRANT SELECT,INSERT,UPDATE,DELETE ON `ulamify`.* TO ?@'%'", [name]);
  await checkRuntime(env);
  console.log('Restricted TiDB app account ready: SELECT, INSERT, UPDATE, DELETE on ulamify only.');
  console.log('Verified TLS, account identity, grants and rating-view access.');
  console.log('Credentials saved privately in server/.env.tidb.runtime; the app configuration was not changed.');
} catch (error) {console.error(safeFailure(error)); process.exitCode = 1;}
finally {if (connection) connection.release(); if (pool) await pool.end();}
