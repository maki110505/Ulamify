import dotenv from 'dotenv';
import {readFileSync, realpathSync, statSync} from 'node:fs';
import {resolve, relative, isAbsolute, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createPool} from '../src/db/pool.js';
import {encodeCell, rowsDigest, stableJSON} from './tidb-transfer-format.js';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const identifier = value => {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error('Unexpected SQL identifier; migration stopped.');
  return '`' + value + '`';
};

export function loadTransfer(folder) {
  if (!folder) throw new Error('Supply the private transfer folder printed by db:tidb:prepare.');
  const base = realpathSync(join(root, '.local-data/tidb'));
  const path = realpathSync(resolve(root, folder));
  const inside = relative(base, path);
  if (!inside || inside.startsWith('..') || isAbsolute(inside)) throw new Error('Use a transfer folder inside .local-data/tidb.');
  const dataPath = realpathSync(join(path, 'data.json'));
  if (relative(path, dataPath) !== 'data.json' || statSync(dataPath).size > 64 * 1024 * 1024) throw new Error('Invalid or oversized private transfer.');
  const bundle = JSON.parse(readFileSync(dataPath, 'utf8'));
  const schema = readFileSync(new URL('../database/schema.sql', import.meta.url), 'utf8');
  const names = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS ([a-z_]+)\s*\(/g)].map(match => match[1]);
  if (bundle.format !== 2 || bundle.schemaHash !== createHash('sha256').update(schema).digest('hex') ||
      !Array.isArray(bundle.tables) || stableJSON(bundle.tables.map(table => table.name)) !== stableJSON(names)) throw new Error('Transfer/schema mismatch. Run db:tidb:prepare again.');
  for (const table of bundle.tables) {
    identifier(table.name);
    if (!Array.isArray(table.columns) || !table.columns.length || !table.shape || !Array.isArray(table.rows)) throw new Error('Incomplete transfer metadata.');
    for (const column of table.columns) identifier(column.name);
    if (table.rows.some(row => !Array.isArray(row) || row.length !== table.columns.length || row.some(cell => !cell ||
        !['value','json','binary','date'].includes(cell.type) || (cell.type !== 'value' && typeof cell.value !== 'string')))) throw new Error('Invalid typed transfer rows.');
    if (table.digest !== rowsDigest(table.rows)) throw new Error('Transfer checksum mismatch; nothing was imported.');
    if (['sessions','password_resets'].includes(table.name) && table.rows.length) throw new Error('Login sessions and reset links must not be imported.');
  }
  return {bundle, schema, path};
}

// This splitter is intentionally limited to our checked-in schema, not arbitrary SQL dumps.
export function schemaStatements(schema) {
  const statements = schema.replace(/^\s*--.*$/gm, '').split(';').map(part => part.trim()).filter(Boolean);
  if (statements.some(sql => !/^(USE ulamify$|SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci$|CREATE TABLE IF NOT EXISTS [a-z_]+\s*\(|CREATE OR REPLACE SQL SECURITY INVOKER VIEW recipe_ratings AS\s)/.test(sql))) throw new Error('Review unsupported schema statements before importing.');
  return statements;
}

export async function destination() {
  const env = dotenv.parse(readFileSync(new URL('../.env.tidb', import.meta.url)));
  if (env.DB_DRIVER !== 'tidb' || env.DB_TLS !== 'true' || env.DB_NAME !== 'ulamify') throw new Error('Use the private TiDB configuration with TLS and database ulamify.');
  const pool = createPool(env);
  try {
    const connection = await pool.getConnection();
    try {
      const [[row]] = await connection.query('SELECT VERSION() AS version,DATABASE() AS name');
      const socket = connection.connection?.stream;
      if (!row.version.includes('TiDB') || row.name !== 'ulamify' || !socket?.encrypted || socket.authorized !== true) throw new Error('Migration requires the verified TLS TiDB destination.');
      const [variables] = await connection.query("SHOW GLOBAL VARIABLES WHERE Variable_name IN ('tidb_enable_check_constraint','foreign_key_checks','tidb_txn_mode')");
      const settings = Object.fromEntries(variables.map(row => [row.Variable_name, row.Value]));
      if (settings.tidb_enable_check_constraint !== 'ON' || settings.foreign_key_checks !== 'ON' || settings.tidb_txn_mode !== 'pessimistic') throw new Error('Enable CHECK constraints, foreign keys and pessimistic transactions before migration.');
      await connection.query("SET time_zone = '+00:00'");
      await connection.query('SET SESSION foreign_key_checks = ON');
      return {pool, connection};
    } catch (error) {connection.release(); throw error;}
  } catch (error) {await pool.end(); throw error;}
}

export async function tableShape(connection, name) {
  identifier(name);
  const [columns] = await connection.execute('SELECT column_name AS name,data_type AS dataType,column_type AS columnType,is_nullable AS nullable,collation_name AS collation FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? ORDER BY ordinal_position', [name]);
  // MySQL/TiDB can format integer display widths differently; these are not value limits.
  for (const column of columns) column.columnType = column.columnType.replace(/^(tinyint|smallint|mediumint|int|bigint)\(\d+\)/, '$1');
  const [keys] = await connection.execute('SELECT k.constraint_name AS name,k.column_name AS col,k.referenced_table_name AS refTable,k.referenced_column_name AS refCol,r.delete_rule AS onDelete,r.update_rule AS onUpdate FROM information_schema.key_column_usage k LEFT JOIN information_schema.referential_constraints r ON r.constraint_schema=k.constraint_schema AND r.table_name=k.table_name AND r.constraint_name=k.constraint_name WHERE k.table_schema=DATABASE() AND k.table_name=? ORDER BY k.constraint_name,k.ordinal_position', [name]);
  const grouped = new Map();
  for (const key of keys) {
    if (!grouped.has(key.name)) grouped.set(key.name, {columns: [], refTable: key.refTable, refColumns: [], onDelete: key.onDelete, onUpdate: key.onUpdate});
    const group = grouped.get(key.name); group.columns.push(key.col); if (key.refCol) group.refColumns.push(key.refCol);
  }
  // TiDB 8.5 does not list CHECKs in TABLE_CONSTRAINTS. SHOW CREATE includes both
  // their definitions and NOT ENFORCED markers on MySQL and TiDB.
  const [[definition]] = await connection.query('SHOW CREATE TABLE ' + identifier(name));
  const ddl = definition['Create Table'];
  if (/\bNOT ENFORCED\b/.test(ddl)) throw new Error('A CHECK constraint is not enforced for ' + name + '.');
  return {columns, keys: [...grouped.values()].map(stableJSON).sort(), checks: (ddl.match(/\bCHECK\s*\(/g) || []).length};
}

export function comparableShape(shape) {
  // Additive migrations append columns locally; named INSERT/SELECTs do not depend on physical order.
  return {...shape, columns: [...shape.columns].sort((a, b) => a.name.localeCompare(b.name))};
}

export async function assertSchema(connection, bundle) {
  const [objects] = await connection.query('SELECT table_name AS name,table_type AS type FROM information_schema.tables WHERE table_schema=DATABASE()');
  const expected = [...bundle.tables.map(table => table.name), 'recipe_ratings'].sort();
  if (stableJSON(objects.map(row => row.name).sort()) !== stableJSON(expected) || objects.some(row => row.type !== (row.name === 'recipe_ratings' ? 'VIEW' : 'BASE TABLE'))) throw new Error('Destination tables/views differ from the transfer. Nothing will be overwritten.');
  for (const table of bundle.tables) {
    if (stableJSON(comparableShape(await tableShape(connection, table.name))) !== stableJSON(comparableShape(table.shape))) throw new Error('Destination structure differs for ' + table.name + '. Review before importing.');
  }
}

export async function encodedRows(connection, table) {
  const select = table.columns.map(column => column.dataType === 'json' ? 'CAST(' + identifier(column.name) + ' AS CHAR CHARACTER SET utf8mb4) AS ' + identifier(column.name) : identifier(column.name)).join(',');
  const [rows] = await connection.query('SELECT ' + select + ' FROM ' + identifier(table.name));
  return rows.map(row => table.columns.map(column => encodeCell(row[column.name], column.dataType)));
}

export async function verifyData(connection, bundle) {
  let total = 0;
  for (const table of bundle.tables) {
    const rows = await encodedRows(connection, table);
    if (rows.length !== table.rows.length || rowsDigest(rows) !== table.digest) throw new Error('Record verification failed for ' + table.name + '; no record values were logged.');
    total += rows.length;
  }
  return total;
}

export function safeFailure(error) {
  // Server errors can echo usernames, SQL or row values; never print those messages.
  return error.code ? `TiDB operation stopped (${/^[A-Z0-9_]+$/.test(error.code) ? error.code : 'driver error'}). No private values were logged.` :
    error instanceof SyntaxError ? 'The private transfer is not valid JSON.' : error.message;
}
