import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import {checkRuntime} from './tidb-runtime.js';
import {safeFailure} from './tidb-migration.js';

// Check the active local/cloud account. Root-prompt provisioning remains local only.
const env = dotenv.parse(readFileSync(new URL('../.env', import.meta.url)));
const port = Number(env.DB_PORT);
const options = {
  host: env.DB_HOST, port, database: env.DB_NAME, user: env.DB_USER,
  password: env.DB_PASSWORD, connectTimeout: 5000,
};

async function verifyConnection() {
  const connection = await mysql.createConnection(options);
  try {
    const [[db]] = await connection.query(`
      SELECT DATABASE() AS db, CURRENT_USER() AS account,
             @@character_set_database AS charset, @@collation_database AS collation
    `);
    if (db.account !== 'ulamify_app@127.0.0.1' || db.charset !== 'utf8mb4' || db.collation !== 'utf8mb4_unicode_ci') {
      throw new Error('Check the app account, database character set and collation in Workbench.');
    }
    const [rows] = await connection.query('SHOW GRANTS');
    const grants = rows.map(row => Object.values(row)[0]);
    const permissions = new Set();
    for (const grant of grants) {
      if (/^GRANT USAGE ON \*\.\* TO /i.test(grant) && !grant.includes('WITH GRANT OPTION')) continue;
      const match = /^GRANT ([A-Z, ]+) ON `ulamify`\.\* TO /i.exec(grant);
      if (!match || grant.includes('WITH GRANT OPTION')) throw new Error('Unexpected privileges. Review SHOW GRANTS for the application account.');
      for (const privilege of match[1].split(', ')) permissions.add(privilege);
    }
    if (permissions.size !== 4 || !['SELECT', 'INSERT', 'UPDATE', 'DELETE'].every(p => permissions.has(p))) {
      throw new Error('The app needs SELECT, INSERT, UPDATE and DELETE on ulamify.*.');
    }
    console.log(`Connected to ${db.db} as ${db.account} | ${db.charset} / ${db.collation}`);
    console.log('Verified application privileges: SELECT, INSERT, UPDATE, DELETE.');
  } finally {
    await connection.end();
  }
}

function provision(migration) {
  // A restricted alphabet also keeps the generated value safe in the SQL literal.
  if (!migration && !/^[A-Za-z0-9!_-]{24,128}$/.test(env.DB_PASSWORD)) {
    throw new Error('For local setup, use a 24–128 character DB_PASSWORD containing letters, digits, !, _ or -.');
  }
  const installedClient = join(process.env.ProgramFiles || 'C:/Program Files', 'MySQL', 'MySQL Server 8.0', 'bin', 'mysql.exe');
  const client = existsSync(installedClient) ? installedClient : 'mysql';
  console.log('Enter your existing MySQL root password at the MySQL prompt.');
  // mysql reads the root password from the console. SQL travels over stdin,
  // keeping the application password out of command arguments and history.
  const result = spawnSync(client, [
    '--no-defaults', '--protocol=TCP', '--host=127.0.0.1', `--port=${port}`,
    '--user=root', '--password', '--batch', '--skip-reconnect',
  ], {stdio: ['pipe', 'inherit', 'inherit'], input: migration ? readFileSync(new URL('../database/' + migration + '.sql', import.meta.url), 'utf8') : `
    CREATE DATABASE IF NOT EXISTS ulamify CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    CREATE USER 'ulamify_app'@'127.0.0.1' IDENTIFIED BY '${env.DB_PASSWORD}';
    GRANT SELECT, INSERT, UPDATE, DELETE ON ulamify.* TO 'ulamify_app'@'127.0.0.1';
  `});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Setup stopped. Check the MySQL error above. Existing accounts are never overwritten.');
}

if (env.DB_DRIVER === 'tidb') {
  try {
    if (process.argv.length > 2) throw new Error('Local MySQL setup/migration commands do not run against TiDB. Apply reviewed cloud DDL separately with the migration administrator.');
    await checkRuntime(env);
    console.log('Connected securely to TiDB as the restricted app account.');
    console.log('Verified application privileges: SELECT, INSERT, UPDATE, DELETE on ulamify only.');
  } catch (error) {console.error(safeFailure(error)); process.exitCode = 1;}
} else {
try {
  if (options.host !== '127.0.0.1' || options.database !== 'ulamify' || options.user !== 'ulamify_app' ||
      !Number.isInteger(port) || port < 1 || port > 65535 || !options.password) {
    throw new Error('Check the local DB settings in server/.env against server/.env.example.');
  }
  try {
    await verifyConnection();
    const migrations = {
      'meal-plans': {check: 'SELECT id,user_id,meal_date,meal_slot,recipe_id,revision FROM meal_plans LIMIT 0', ready: 'Meal calendar ready.'},
      preferences: {check: 'SELECT user_id,status,revision,draft,preferences FROM user_preferences LIMIT 0', ready: 'Cooking preferences ready.'},
      translations: {check: 'SELECT recipe_id,original_language,translated_language,content,source_hash FROM recipe_translations LIMIT 0', ready: 'Recipe translations ready.'},
      recovery: {check: 'SELECT u.auth_version,r.token_hash,r.destination,r.expires_at FROM users u LEFT JOIN password_resets r ON r.user_id=u.id LIMIT 0', ready: 'Password recovery storage ready.'},
      'saved-collections': {check: 'SELECT c.id,c.name,m.recipe_id FROM saved_collections c LEFT JOIN saved_collection_recipes m ON m.collection_id=c.id AND m.user_id=c.user_id LIMIT 0', ready: 'Saved recipe collections ready.'},
      cooking: {check: 'SELECT recipe_id,step_no,ingredient_id,quantity FROM recipe_step_ingredients LIMIT 0', ready: 'Cooking ingredient links ready.'},
      sessions: {check: 'SELECT sid_hash,expires_at FROM sessions LIMIT 0', ready: 'Session table ready.'},
      moderation: {check: 'SELECT id,reason FROM moderation_decisions LIMIT 0', ready: 'Moderation history ready.'},
      stories: {check: 'SELECT regional_variation,serving_suggestion FROM recipes LIMIT 0', ready: 'Recipe story fields ready.'},
      media: {check: 'SELECT r.media_asset_id,r.image_alt,m.variants,v.format FROM recipes r LEFT JOIN media_assets m ON m.id=r.media_asset_id LEFT JOIN media_variants v ON v.asset_id=m.id LIMIT 0', ready: 'Recipe media storage ready.'},
    };
    const migration = Object.keys(migrations).find(name => process.argv.includes('--' + name));
    if (migration) {
      provision(migration);
      const connection = await mysql.createConnection(options);
      try {
        await connection.query(migrations[migration].check);
      } finally { await connection.end(); }
      console.log(migrations[migration].ready);
    }
  } catch (error) {
    const initialSetup = ['ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'ER_DBACCESS_DENIED_ERROR'].includes(error.code);
    if (!process.argv.includes('--setup') || !initialSetup) throw error;
    provision();
    await verifyConnection();
  }
} catch (error) {
  console.error(error.code || '', error.message);
  process.exitCode = 1;
}
}
