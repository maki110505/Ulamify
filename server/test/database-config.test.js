import test from 'node:test';
import assert from 'node:assert/strict';
import {databaseOptions} from '../src/db/pool.js';
import {encodeCell, decodeCell, rowsDigest} from '../scripts/tidb-transfer-format.js';
import {identifier, schemaStatements, comparableShape} from '../scripts/tidb-migration.js';
import dotenv from 'dotenv';
import {verifyGrants, replaceDatabaseSettings} from '../scripts/tidb-runtime.js';
import {mkdtempSync, writeFileSync, unlinkSync, rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const local = {DB_HOST: '127.0.0.1', DB_PORT: '3306', DB_NAME: 'ulamify', DB_USER: 'fixture', DB_PASSWORD: 'test-only-password'};
test('cloud runtime grants reject global, schema-admin, role and incomplete permissions', () => {
  const grant = value => ({statement: value});
  const usage = grant("GRANT USAGE ON *.* TO 'prefix.ulamify_app'@'%' REQUIRE SSL");
  const limited = grant("GRANT SELECT, INSERT, UPDATE, DELETE ON `ulamify`.* TO 'prefix.ulamify_app'@'%'");
  verifyGrants([usage, limited]);
  for (const sql of ['GRANT ALL PRIVILEGES ON `ulamify`.* TO test', 'GRANT SELECT ON *.* TO test', 'GRANT SELECT, INSERT, UPDATE, DELETE, CREATE ON `ulamify`.* TO test', 'GRANT SELECT, INSERT, UPDATE, DELETE ON `ulamify`.* TO test WITH GRANT OPTION', 'GRANT `admin` TO test', 'GRANT SELECT ON `ulamify`.* TO test']) assert.throws(() => verifyGrants([usage, grant(sql)]));
});

test('database cutover preserves other secrets and literal dotenv characters while replacing duplicate database keys', t => {
  const folder = mkdtempSync(join(tmpdir(), 'ulamify-ca-')); const ca = join(folder, 'new-ca.pem');
  writeFileSync(ca, 'fixture CA contents'); t.after(() => {unlinkSync(ca); rmdirSync(folder);});
  const env = {...local, DB_DRIVER: 'tidb', DB_HOST: 'example.tidbcloud.com', DB_PORT: '4000', DB_USER: 'prefix.ulamify_app', DB_TLS: 'true', DB_PASSWORD: 'fixture#literal-password', DB_TLS_CA_FILE: ca};
  const source = '# private fixture\r\nSESSION_SECRET="fixture secret # unchanged"\r\nSMTP_PASSWORD=fixture-mail-secret\r\nDB_HOST=localhost\r\nDB_HOST=duplicate\r\nDB_PASSWORD=old\r\n';
  const updated = replaceDatabaseSettings(source, env); const parsed = dotenv.parse(updated);
  assert.equal(parsed.SESSION_SECRET, dotenv.parse(source).SESSION_SECRET); assert.equal(parsed.SMTP_PASSWORD, 'fixture-mail-secret');
  assert.equal(parsed.DB_PASSWORD, env.DB_PASSWORD); assert.equal(parsed.DB_TLS_CA_FILE, env.DB_TLS_CA_FILE);
  assert.equal(updated.match(/^DB_HOST=/gm).length, 1); assert.equal(parsed.DB_HOST, env.DB_HOST);
  assert.throws(() => replaceDatabaseSettings(source, {...env, DB_PASSWORD: "unsafe'quote"}), /single-line/);
});
test('database options keep loopback development working and require verified TLS for remote connections', () => {
  assert.equal(databaseOptions(local).ssl, undefined);
  assert.throws(() => databaseOptions({...local, DB_HOST: 'example.tidbcloud.com'}), /DB_TLS/);
  assert.throws(() => databaseOptions({...local, DB_DRIVER: 'tidb', DB_TLS: 'false'}), /DB_TLS/);
  assert.throws(() => databaseOptions({...local, NODE_ENV: 'production'}), /DB_TLS/);
  assert.throws(() => databaseOptions({...local, DB_TLS: 'yes'}), /DB settings/);
  const secure = databaseOptions({...local, DB_HOST: 'example.tidbcloud.com', DB_DRIVER: 'tidb', DB_TLS: 'true', DB_PORT: '4000'});
  assert.equal(secure.ssl.rejectUnauthorized, true); assert.equal(secure.ssl.verifyIdentity, true);
  assert.equal(secure.ssl.minVersion, 'TLSv1.2'); assert.equal(secure.multipleStatements, false);
});

test('migration rejects unsafe identifiers and unsupported SQL while allowing equivalent physical column order', () => {
  assert.throws(() => identifier('users; DROP TABLE users'), /identifier/);
  assert.throws(() => schemaStatements('USE ulamify; DROP TABLE users;'), /unsupported/);
  assert.throws(() => schemaStatements('CREATE USER test;'), /unsupported/);
  assert.equal(schemaStatements('-- private export is not executed\nUSE ulamify;').length, 1);
  const columns = [{name: 'created_at', dataType: 'timestamp'}, {name: 'auth_version', dataType: 'int'}];
  assert.deepEqual(comparableShape({columns}), comparableShape({columns: [...columns].reverse()}));
  assert.notDeepEqual(comparableShape({columns}), comparableShape({columns: [{name: 'created_at', dataType: 'text'}, columns[1]]}));
});
test('migration cells preserve image bytes, Unicode, SQL-like strings, dates and JSON independent of key order', () => {
  const bytes = Buffer.from([0,255,39,92,0,128]); const date = new Date('2026-12-03T12:34:56.789Z');
  assert.deepEqual(decodeCell(encodeCell(bytes, 'mediumblob')), bytes);
  assert.equal(decodeCell(encodeCell(date, 'timestamp')).toISOString(), date.toISOString());
  const text = "Lola’s ulam 🥘 '; DROP TABLE users; --";
  assert.equal(decodeCell(encodeCell(text, 'varchar')), text);
  assert.equal(decodeCell(encodeCell(null, 'json')), null);
  assert.equal(decodeCell(encodeCell('null', 'json')), 'null');
  assert.equal(JSON.parse(decodeCell(encodeCell('"bawang"', 'json'))), 'bawang');
  assert.deepEqual(JSON.parse(decodeCell(encodeCell({z: [1,'bawang'], a: null}, 'json'))), {a: null, z: [1,'bawang']});
  const a = [encodeCell({b: 2, a: 1}, 'json')], b = [encodeCell({a: 1, b: 2}, 'json')];
  assert.equal(rowsDigest([a]), rowsDigest([b])); assert.equal(rowsDigest([a,b]), rowsDigest([b,a]));
  assert.throws(() => encodeCell(Infinity, 'double'), /Unsupported/);
});
