import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import dotenv from 'dotenv';
import {runtimeSettings} from '../src/config/runtime.js';
import {publicAppOrigin} from '../src/services/mail.js';
import {renderEnvironment} from '../scripts/prepare-render.js';
import {createApp} from '../src/app.js';
import {createStore} from '../src/data/store.js';
import {createPool} from '../src/db/pool.js';
import {createMysqlStore} from '../src/data/mysql-store.js';
import {randomUUID} from 'node:crypto';
import bcrypt from 'bcryptjs';

const production = {NODE_ENV: 'production', RENDER: 'true', RENDER_EXTERNAL_URL: 'https://fixture.onrender.com',
  SESSION_SECRET: 'fixture-secret-at-least-32-characters', DB_TLS: 'true', MAIL_MODE: 'brevo'};

test('production uses the public Render origin and rejects unsafe deployment settings', () => {
  const settings = runtimeSettings(production);
  assert.equal(settings.host, '0.0.0.0'); assert.equal(settings.trustProxy, 1);
  assert.deepEqual(settings.origins, ['https://fixture.onrender.com']);
  assert.equal(publicAppOrigin(production), settings.origin);
  assert.equal(publicAppOrigin({...production, PUBLIC_APP_URL: 'https://ulamify.example'}), 'https://ulamify.example');
  for (const override of [{SESSION_SECRET: ''}, {PUBLIC_APP_URL: 'http://localhost:5173'}, {PUBLIC_APP_URL: 'https://localhost'},
    {PUBLIC_APP_URL: 'https://evil.example/path'}, {TRUST_PROXY: 'true'}, {TRUST_PROXY: '2'}, {DB_TLS: 'false'}, {MAIL_MODE: 'local'},
    {RENDER: 'false', RENDER_EXTERNAL_URL: ''}]) assert.throws(() => runtimeSettings({...production, ...override}));
  assert.equal(runtimeSettings({}).host, '127.0.0.1');
  assert.equal(runtimeSettings({}).trustProxy, false);
});

test('Render export keeps only runtime settings and a stable separate production secret', () => {
  const local = {DB_DRIVER: 'tidb', DB_HOST: 'fixture.tidbcloud.com', DB_PORT: '4000', DB_NAME: 'ulamify', DB_USER: 'prefix.ulamify_app',
    DB_PASSWORD: 'fixture#literal-password', DB_TLS: 'true', DB_CONNECTION_LIMIT: '10', MAIL_MODE: 'brevo',
    MAIL_FROM: 'sender@example.com', BREVO_API_KEY: 'fixture-api-key', SESSION_SECRET: 'private-local-secret-not-exported',
    PUBLIC_APP_URL: 'http://127.0.0.1:5173', SMTP_PASSWORD: 'unused-local-secret', PORT: '5000'};
  const exported = dotenv.parse(renderEnvironment(local));
  assert.equal(exported.DB_PASSWORD, local.DB_PASSWORD); assert.equal(exported.BREVO_API_KEY, local.BREVO_API_KEY);
  for (const key of ['PUBLIC_APP_URL', 'CLIENT_ORIGIN', 'SMTP_PASSWORD', 'PORT', 'DB_TLS_CA_FILE']) assert.equal(exported[key], undefined);
  assert.notEqual(exported.SESSION_SECRET, local.SESSION_SECRET); assert.equal(exported.SESSION_SECRET.length, 64);
  assert.equal(dotenv.parse(renderEnvironment(local, exported)).SESSION_SECRET, exported.SESSION_SECRET);
  assert.throws(() => renderEnvironment({...local, DB_TLS: 'false'}));
  assert.throws(() => renderEnvironment({...local, DB_TLS_CA_FILE: 'C:/private/ca.pem'}));
});

test('production proxy cookies are Secure and localhost mutations are rejected', async t => {
  // Isolated memory fixture exercises the real Express middleware only.
  // Normal production startup never injects this test adapter.
  const server = createApp({env: production, store: createStore(), secret: production.SESSION_SECRET}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {server.closeAllConnections(); server.close(resolve);}));
  const base = 'http://127.0.0.1:' + server.address().port;
  const signup = (email, origin, forwarded = true) => fetch(base + '/api/auth/register', {method: 'POST', headers: {
    Origin: origin, 'Content-Type': 'application/json', ...(forwarded ? {'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '203.0.113.7'} : {}),
  }, body: JSON.stringify({displayName: 'Fixture', email, password: 'a temporary fixture password'})});
  const rejected = await signup('blocked@example.test', 'http://127.0.0.1:5173');
  assert.equal(rejected.status, 403);
  const accepted = await signup('accepted@example.test', production.RENDER_EXTERNAL_URL);
  assert.equal(accepted.status, 201);
  assert.match(accepted.headers.get('set-cookie'), /; Secure/i);
  assert.match(accepted.headers.get('set-cookie'), /; HttpOnly/i);
  assert.match(accepted.headers.get('set-cookie'), /; SameSite=Lax/i);
  const unencrypted = await signup('no-cookie@example.test', production.RENDER_EXTERNAL_URL, false);
  assert.equal(unencrypted.headers.get('set-cookie'), null);
  assert.equal(accepted.headers.get('access-control-allow-origin'), null);
});

test('production serves React and TiDB with persistent separate secure member/admin sessions', {
  skip: process.env.RUN_MYSQL_TESTS !== '1',
}, async t => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const env = {...process.env, ...production};
  delete env.PUBLIC_APP_URL; // Exercise Render's assigned-origin fallback.
  const pool = createPool(env); const store = createMysqlStore(pool);
  const email = 'deployment_' + randomUUID() + '@example.test';
  const password = 'a temporary deployment fixture password';
  let user;
  const server = createApp({pool, env, mailer: {sendConfirmation: async () => {}, sendCode: async () => {}, sendChanged: async () => {}}}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    if (user) await pool.execute('DELETE FROM users WHERE id=?', [user.id]);
    await pool.end();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const request = (path, {body, cookie} = {}) => fetch(base + path, {method: body ? 'POST' : 'GET', headers: {
    Origin: production.RENDER_EXTERNAL_URL, 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '203.0.113.11',
    ...(body ? {'Content-Type': 'application/json'} : {}), ...(cookie ? {Cookie: cookie} : {}),
  }, ...(body ? {body: JSON.stringify(body)} : {})});
  const health = await request('/api/health'); assert.equal(health.status, 200);
  assert.equal((await health.json()).data.database, 'connected');
  const recipes = await request('/api/recipes'); assert.equal(recipes.status, 200);
  const home = await request('/'); assert.match(home.headers.get('content-type'), /text\/html/);
  assert.match(await home.text(), /<div id="root"><\/div>/);
  const deepLink = await request('/confirm-email'); assert.match(deepLink.headers.get('content-type'), /text\/html/);
  const secretPath = await request('/server/.env'); assert.equal((await secretPath.text()).includes(env.DB_PASSWORD), false);
  user = await store.createUser({username: 'deploy_' + randomUUID().slice(0, 16), email, displayName: 'Deployment fixture'}, await bcrypt.hash(password, 12));
  await pool.execute("UPDATE users SET role='admin' WHERE id=?", [user.id]);
  const member = await request('/api/auth/login', {body: {email, password}});
  assert.equal(member.status, 200); assert.match(member.headers.get('set-cookie'), /; Secure/i);
  const memberCookie = member.headers.get('set-cookie').split(';')[0];
  const admin = await request('/api/admin/login', {body: {email, password}});
  assert.equal(admin.status, 200); assert.match(admin.headers.get('set-cookie'), /Path=\/api\/admin;.*Secure/i);
  const adminCookie = admin.headers.get('set-cookie').split(';')[0];
  assert.notEqual(memberCookie.split('=')[0], adminCookie.split('=')[0]);
  assert.equal((await (await request('/api/auth/me', {cookie: memberCookie})).json()).data.id, user.id);
  assert.equal((await (await request('/api/admin/me', {cookie: adminCookie})).json()).data.id, user.id);
  assert.equal((await (await request('/api/admin/me', {cookie: memberCookie})).json()).data, null);
});
