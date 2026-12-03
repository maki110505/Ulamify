import dotenv from 'dotenv';
import {readFileSync, mkdirSync, writeFileSync, renameSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createMailer} from '../src/services/mail.js';

try {
  const file = new URL('../.env', import.meta.url); const source = readFileSync(file, 'utf8');
  const selected = dotenv.parse(readFileSync(new URL('../.env.email', import.meta.url)));
  if (selected.MAIL_MODE !== 'brevo' || !selected.BREVO_API_KEY || !selected.MAIL_FROM) throw new Error('Fill and save MAIL_MODE=brevo, MAIL_FROM and BREVO_API_KEY in private server/.env.email.');
  createMailer({...dotenv.parse(source), ...selected});
  const keys = ['MAIL_MODE','MAIL_FROM','BREVO_API_KEY']; const seen = new Set();
  const line = key => {if (/[\r\n']/.test(selected[key])) throw new Error('Review the private single-line mail setting.'); return key + "='" + selected[key] + "'";};
  const rows = source.split(/\r?\n/).flatMap(value => {
    const key = /^\s*([A-Z_]+)\s*=/.exec(value)?.[1];
    if (!keys.includes(key)) return [value]; if (seen.has(key)) return []; seen.add(key); return [line(key)];
  });
  for (const key of keys) if (!seen.has(key)) rows.push(line(key));
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const folder = join(root, '.local-data/email-config', randomUUID()); mkdirSync(folder, {recursive: true});
  writeFileSync(join(folder, 'server.env'), source, {flag: 'wx', mode: 0o600});
  if (readFileSync(file, 'utf8') !== source) throw new Error('server/.env changed during the update. Save it and run the command again.');
  const temporary = new URL('../.env.mail-' + randomUUID(), import.meta.url);
  writeFileSync(temporary, rows.join('\n'), {flag: 'wx', mode: 0o600}); renameSync(temporary, file);
  console.log('Brevo HTTPS email delivery is active in server/.env. A private previous-settings backup was saved.');
  console.log('Restart development to apply the settings. Database and session-secret settings were preserved.');
} catch (error) {console.error(error.code ? 'Mail activation failed; check private file access and configuration.' : 'Mail activation stopped: ' + error.message); process.exitCode = 1;}
