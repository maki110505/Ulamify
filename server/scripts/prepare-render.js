import {readFileSync, existsSync, mkdirSync, writeFileSync, renameSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve, dirname} from 'node:path';
import {randomBytes} from 'node:crypto';
import dotenv from 'dotenv';
import {databaseOptions} from '../src/db/pool.js';
import {createMailer} from '../src/services/mail.js';

export function renderEnvironment(source, previous = {}) {
  // Only the already-restricted runtime DB account and transactional email
  // settings are exported. Never copy migration/root credentials or local URLs.
  if (source.DB_DRIVER !== 'tidb' || source.DB_TLS !== 'true') throw new Error('Activate the verified TiDB runtime configuration first.');
  if (source.DB_TLS_CA_FILE) throw new Error('This configuration uses a local CA path. Configure a Render secret CA file before exporting. Keep TLS verification enabled.');
  if (source.MAIL_MODE !== 'brevo') throw new Error('Activate Brevo email delivery first.');
  databaseOptions(source);
  createMailer(source); // Validate settings; this does not send an email.
  const values = {NODE_ENV: 'production', NODE_VERSION: '24', HOST: '0.0.0.0', TRUST_PROXY: '1',
    SESSION_SECRET: previous.SESSION_SECRET?.length >= 32 ? previous.SESSION_SECRET : randomBytes(32).toString('hex'),
    DB_DRIVER: 'tidb', DB_HOST: source.DB_HOST, DB_PORT: source.DB_PORT || '4000', DB_NAME: source.DB_NAME,
    DB_USER: source.DB_USER, DB_PASSWORD: source.DB_PASSWORD, DB_TLS: 'true', DB_CONNECTION_LIMIT: '2',
    MAIL_MODE: 'brevo', MAIL_FROM: source.MAIL_FROM, BREVO_API_KEY: source.BREVO_API_KEY};
  const lines = Object.entries(values).map(([key, value]) => {
    // Single quotes preserve literal #, backslashes and double quotes in dotenv.
    if (typeof value !== 'string' || /['\r\n]/.test(value)) throw new Error('Export needs single-line settings without single quotes: ' + key);
    return key + "='" + value + "'";
  });
  return '# Private Render settings. Import through Add from .env; never commit or share.\n' + lines.join('\n') + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const source = dotenv.parse(readFileSync(new URL('../.env', import.meta.url), 'utf8'));
  const target = fileURLToPath(new URL('../../.local-data/deployment/render.env', import.meta.url));
  const previous = existsSync(target) ? dotenv.parse(readFileSync(target, 'utf8')) : {};
  const content = renderEnvironment(source, previous);
  mkdirSync(dirname(target), {recursive: true});
  const temporary = target + '.tmp';
  writeFileSync(temporary, content, {mode: 0o600});
  renameSync(temporary, target);
  console.log('Private Render settings ready: .local-data/deployment/render.env');
  console.log('The database and email settings were copied; local settings were not changed.');
  console.log('Paste this file only into Render’s private environment form. It contains secrets.');
}
