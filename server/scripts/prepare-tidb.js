import dotenv from 'dotenv';
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join, relative} from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {createPool} from '../src/db/pool.js';
import {encodeCell, rowsDigest} from './tidb-transfer-format.js';
import {tableShape} from './tidb-migration.js';

let pool; let activeTable = '';
try {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const backup = readFileSync(join(root, 'backups/ulamify-before-tidb.sql'), 'utf8');
  if (!backup.includes('-- Dump completed on')) throw new Error('A completed local MySQL backup is required before preparing the migration.');
  const env = dotenv.parse(readFileSync(new URL('../.env', import.meta.url)));
  if (!['127.0.0.1','localhost','::1'].includes(env.DB_HOST) || env.DB_NAME !== 'ulamify' || env.DB_DRIVER === 'tidb') throw new Error('Prepare this export from the local ulamify MySQL database.');
  const schema = readFileSync(new URL('../database/schema.sql', import.meta.url), 'utf8');
  const names = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS ([a-z_]+)\s*\(/g)].map(match => match[1]);
  if (new Set(names).size !== names.length || !names.includes('users') || !names.includes('recipes')) throw new Error('Review the current schema before exporting.');
  pool = createPool(env); const connection = await pool.getConnection();
  let tables; let sourceVersion;
  try {
    const [[identity]] = await connection.query('SELECT VERSION() AS version'); sourceVersion = identity.version;
    if (sourceVersion.includes('TiDB')) throw new Error('The export source must be your local MySQL database.');
    const [actual] = await connection.execute("SELECT table_name AS name FROM information_schema.tables WHERE table_schema=? AND table_type='BASE TABLE'", [env.DB_NAME]);
    if (JSON.stringify(actual.map(row => row.name).sort()) !== JSON.stringify([...names].sort())) throw new Error('The local tables differ from schema.sql. Review the differences before migration.');
    await connection.query("SET time_zone = '+00:00'");
    await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    await connection.beginTransaction(); tables = [];
    for (const name of names) {
      activeTable = name;
      const shape = await tableShape(connection, name);
      const columns = shape.columns.map(({name, dataType}) => ({name, dataType}));
      if (!columns.length || columns.some(column => !/^[a-z_][a-z0-9_]*$/.test(column.name))) throw new Error('Review the source column names before exporting.');
      // Login sessions and outstanding reset links intentionally do not travel to a new host.
      const ephemeral = ['sessions','password_resets'].includes(name);
      // Casting JSON preserves the distinction between SQL NULL and the JSON literal null.
      const select = columns.map(column => column.dataType === 'json' ? 'CAST(`' + column.name + '` AS CHAR CHARACTER SET utf8mb4) AS `' + column.name + '`' : '`' + column.name + '`').join(',');
      const [records] = ephemeral ? [[]] : await connection.query('SELECT ' + select + ' FROM `' + name + '`');
      const rows = records.map(record => columns.map(column => encodeCell(record[column.name], column.dataType)));
      tables.push({name, columns, shape, rows, digest: rowsDigest(rows), excluded: ephemeral});
    }
    await connection.commit();
  } catch (error) {await connection.rollback(); throw error;}
  finally {connection.release();}
  const bundle = {format: 2, createdAt: new Date().toISOString(), sourceVersion, schemaHash: createHash('sha256').update(schema).digest('hex'), tables};
  const data = JSON.stringify(bundle);
  if (Buffer.byteLength(data) > 64 * 1024 * 1024) throw new Error('This transfer exceeds the small-database export limit. Use a streaming migration for this database.');
  const folder = join(root, '.local-data/tidb', new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8));
  mkdirSync(folder, {recursive: true});
  writeFileSync(join(folder, 'schema.sql'), '-- TiDB 8.5+: enable CHECK constraints before running this on a new, empty ulamify database.\n' + schema, {flag: 'wx', mode: 0o600});
  writeFileSync(join(folder, 'data.json'), data, {flag: 'wx', mode: 0o600});
  writeFileSync(join(folder, 'manifest.json'), JSON.stringify({...bundle, tables: tables.map(({rows, ...table}) => ({...table, rowCount: rows.length}))}, null, 2), {flag: 'wx', mode: 0o600});
  console.log('Private TiDB transfer prepared: ' + relative(root, folder));
  console.log(`${tables.length} tables; ${tables.reduce((total, table) => total + table.rows.length, 0)} saved rows. No local or cloud data was changed.`);
  console.log('Sessions and reset links are excluded. Keep this folder private; data.json contains account records and password hashes.');
} catch (error) {
  console.error(error.code ? `Preparation failed${activeTable ? ' while reading ' + activeTable : ''} (${error.code}). No row values are logged.` : error.message);
  process.exitCode = 1;
} finally {if (pool) await pool.end();}
