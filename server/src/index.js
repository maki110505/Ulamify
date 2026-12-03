import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import {existsSync} from 'node:fs';
import {runtimeSettings} from './config/runtime.js';
dotenv.config({path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true});

const settings = runtimeSettings();
if (settings.production && !existsSync(new URL('../../client/dist/index.html', import.meta.url))) throw new Error('Build the React client with npm run build before starting production.');
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) throw new Error('Set SESSION_SECRET to at least 32 characters in server/.env.');
const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port.');
const host = settings.host;
const app = createApp();
const server = app.listen(port, host, () => {
  console.log(`Ulamify API: http://${host}:${port}/api/health`);
  console.log('Application data and eight-hour login sessions: ' + (process.env.DB_DRIVER === 'tidb' ? 'TiDB Cloud (MySQL compatible).' : 'MySQL.'));
});
server.on('error', error => {console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Change PORT in server/.env.` : error.message); process.exitCode = 1;});
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(async () => {
  await app.locals.recovery.drain();
  await app.locals.pool.end();
  process.exit(0);
}));
