import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {decodeCell} from './tidb-transfer-format.js';
import {loadTransfer, schemaStatements, destination, assertSchema, identifier, verifyData, safeFailure} from './tidb-migration.js';

let pool; let connection; let transaction = false; let committed = false;
try {
  const args = process.argv.slice(2);
  const verifyOnly = args.includes('--verify');
  const resume = args.includes('--resume-empty-schema');
  const folders = args.filter(arg => !arg.startsWith('--'));
  if (folders.length !== 1 || args.some(arg => arg.startsWith('--') && !['--verify','--resume-empty-schema'].includes(arg))) throw new Error('Pass one private transfer folder and optionally --verify or --resume-empty-schema.');
  const {bundle, schema, path} = loadTransfer(folders[0]);
  const statements = schemaStatements(schema);
  ({pool, connection} = await destination());
  const [[objects]] = await connection.query('SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema=DATABASE()');
  if (!verifyOnly) {
    if (objects.total && !resume) throw new Error('Destination is not empty. Use --verify to check an existing import. No data was changed.');
    if (resume) {
      // Explicit recovery after DDL/insert failure: refuse unknown objects or any existing row.
      const [existing] = await connection.query("SELECT table_name AS name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE'");
      for (const table of existing) {
        if (!bundle.tables.some(item => item.name === table.name)) throw new Error('Unknown destination table; resume refused.');
        const [[count]] = await connection.query('SELECT COUNT(*) AS total FROM ' + identifier(table.name));
        if (count.total) throw new Error('Destination contains records; resume refused. Nothing was overwritten.');
      }
    }
    // DDL commits separately on MySQL/TiDB. No DROP/TRUNCATE is used, even after a failure.
    for (const sql of statements) await connection.query(sql);
    console.log('Cloud schema created. Checking columns, keys and enforced constraints.');
  }
  await assertSchema(connection, bundle);
  await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  await connection.beginTransaction(); transaction = true;
  if (!verifyOnly) {
    for (const table of bundle.tables) {
      const [[count]] = await connection.query('SELECT COUNT(*) AS total FROM ' + identifier(table.name));
      if (count.total) throw new Error('Destination contains records; import refused.');
      const sql = 'INSERT INTO ' + identifier(table.name) + ' (' + table.columns.map(column => identifier(column.name)).join(',') + ') VALUES (' + table.columns.map(() => '?').join(',') + ')';
      // Bind every value, including JSON, hashes and image bytes; never concatenate row data.
      for (const row of table.rows) await connection.execute(sql, row.map(decodeCell));
      console.log('Copied ' + table.name + ': ' + table.rows.length + ' rows.');
    }
  }
  const total = await verifyData(connection, bundle);
  await connection.commit(); transaction = false; committed = true;
  if (!verifyOnly) {
    const receipt = {verifiedAt: new Date().toISOString(), tables: bundle.tables.length, rows: total, schemaHash: bundle.schemaHash,
      digests: bundle.tables.map(({name, digest, rows}) => ({name, digest, count: rows.length}))};
    writeFileSync(join(path, 'import-receipt.json'), JSON.stringify(receipt, null, 2), {flag: 'wx', mode: 0o600});
  }
  console.log(`${verifyOnly ? 'Verified' : 'Imported and verified'} ${bundle.tables.length} tables and ${total} rows against the private snapshot.`);
  console.log('Sessions and reset links are empty. Local MySQL and server/.env were not changed.');
} catch (error) {
  if (transaction) try {await connection.rollback();} catch { /* Connection loss can prevent rollback acknowledgement. */ }
  console.error(safeFailure(error));
  console.error(committed ? 'Data verification and commit succeeded; only the local receipt failed. Run db:tidb:verify before taking further action.' : 'Schema creation is separate from the data transaction. Inspect the destination before retrying; no tables are automatically deleted.');
  process.exitCode = 1;
} finally {if (connection) connection.release(); if (pool) await pool.end();}
