import dotenv from 'dotenv';
import {readFileSync} from 'node:fs';
import {createPool} from '../src/db/pool.js';

let pool;
try {
  const env = dotenv.parse(readFileSync(new URL('../.env.tidb', import.meta.url)));
  if (env.DB_DRIVER !== 'tidb' || env.DB_TLS !== 'true' || env.DB_NAME !== 'ulamify') throw new Error('Use DB_DRIVER=tidb, DB_TLS=true and DB_NAME=ulamify in server/.env.tidb.');
  if (!env.DB_HOST || !env.DB_USER || !env.DB_PASSWORD) throw new Error('Fill DB_HOST, DB_USER and DB_PASSWORD privately in server/.env.tidb before running this check.');
  pool = createPool(env);
  const connection = await pool.getConnection();
  try {
    const [[identity]] = await connection.query('SELECT VERSION() AS version,DATABASE() AS name');
    if (!identity.version.includes('TiDB')) throw new Error('The destination is not a TiDB server.');
    // Inspect the actual client TLS socket; a cloud proxy can terminate TLS before the SQL engine.
    const socket = connection.connection?.stream;
    if (!socket?.encrypted || socket.authorized !== true) throw new Error('A verified encrypted database connection was not established.');
    const [variables] = await connection.query("SHOW GLOBAL VARIABLES WHERE Variable_name IN ('tidb_enable_check_constraint','foreign_key_checks','tidb_txn_mode')");
    const settings = Object.fromEntries(variables.map(row => [row.Variable_name, row.Value]));
    if (settings.tidb_enable_check_constraint !== 'ON' || settings.foreign_key_checks !== 'ON' || settings.tidb_txn_mode !== 'pessimistic') throw new Error('Enable CHECK constraints, foreign-key checks and pessimistic transactions in TiDB before importing.');
    const [[objects]] = await connection.execute('SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema=?', [env.DB_NAME]);
    console.log(`Connected securely to ${identity.name}; ${identity.version}.`);
    console.log('TLS certificate/hostname verification, CHECK constraints, foreign keys and pessimistic mode verified.');
    console.log(`Destination objects: ${objects.total}. This command did not import or change any data.`);
  } finally {connection.release();}
} catch (error) {
  // Driver messages can contain usernames or rejected SQL values; keep credentials out of logs.
  const known = {ENOENT: 'Create server/.env.tidb from server/.env.tidb.example and fill its private connection details.',
    ER_ACCESS_DENIED_ERROR: 'TiDB rejected the credentials. Check the complete username and password privately.',
    ER_BAD_DB_ERROR: 'Create the ulamify database in TiDB first.',
    ENOTFOUND: 'Check the TiDB hostname and internet connection.', ETIMEDOUT: 'TiDB could not be reached. Check internet access and the connection port.',
    CERT_HAS_EXPIRED: 'The TLS certificate has expired. Check your computer clock and provider certificate.',
    UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'The TLS certificate could not be verified. Use the provider CA certificate; do not disable verification.'};
  console.error(known[error.code] || (!error.code && error instanceof Error ? error.message : 'Connection check failed. Check TiDB settings; no credential values are printed.'));
  process.exitCode = 1;
} finally {if (pool) await pool.end();}
