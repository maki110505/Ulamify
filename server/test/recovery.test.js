import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID, createHash} from 'node:crypto';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import {createPool} from '../src/db/pool.js';
import {createMysqlStore} from '../src/data/mysql-store.js';
import {MysqlSessionStore} from '../src/db/session-store.js';
import {createApp} from '../src/app.js';
import {publicAppOrigin, createMailer} from '../src/services/mail.js';

test('recovery configuration rejects untrusted link origins and insecure production mail', () => {
  for (const url of ['https://user:pass@example.com', 'https://example.com/path', 'https://example.com/?next=evil', 'http://example.com', 'javascript:alert(1)']) assert.throws(() => publicAppOrigin({PUBLIC_APP_URL: url}));
  assert.throws(() => publicAppOrigin({NODE_ENV: 'production', PUBLIC_APP_URL: 'http://localhost:5173'}));
  assert.equal(publicAppOrigin({PUBLIC_APP_URL: 'https://ulamify.example'}), 'https://ulamify.example');
  assert.throws(() => createMailer({NODE_ENV: 'production', MAIL_MODE: 'local'}));
  assert.throws(() => createMailer({MAIL_MODE: 'local', SMTP_HOST: 'external.example'}));
});

test('password recovery protects account privacy, consumes tokens atomically and revokes both session types', {skip: process.env.RUN_MYSQL_TESTS !== '1'}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool(); const store = createMysqlStore(pool); const messages = []; const users = [];
  let app; let server; let base;
  const mailer = {sendReset: async message => {messages.push({type: 'reset', ...message});}, sendChanged: async message => {messages.push({type: 'changed', ...message});}};
  async function restart(delivery = mailer) {
    if (server) {await app.locals.recovery.drain(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
    app = createApp({pool, mailer: delivery, secret: 'recovery-test-secret-more-than-32-characters', recoveryConfig: {origin: 'http://127.0.0.1:5173'}});
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = 'http://127.0.0.1:' + server.address().port;
  }
  async function request(path, method = 'GET', body, cookie, origin = 'http://127.0.0.1:5173') {
    const response = await fetch(base + '/api' + path, {method, headers: {Origin: origin, 'Content-Type': 'application/json', ...(cookie ? {Cookie: cookie} : {})}, ...(body ? {body: JSON.stringify(body)} : {})});
    return {status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0]};
  }
  const firstPassword = 'original recovery test password'; const nextPassword = 'new recovery test password';
  const tokenFrom = message => new URLSearchParams(new URL(message.url).hash.slice(1)).get('token');
  const resetBody = (token, password = nextPassword) => ({token, password, confirmPassword: password});
  try {
    const email = 'recover_' + randomUUID().slice(0, 12) + '@example.test';
    const account = await store.createUser({username: 'recover_' + randomUUID().slice(0, 12), displayName: 'Recovery Cook', email}, await bcrypt.hash(firstPassword, 12)); users.push(account.id);
    await pool.execute("UPDATE users SET role='admin' WHERE id=?", [account.id]);
    await restart();
    const member = await request('/auth/login', 'POST', {email, password: firstPassword});
    const admin = await request('/admin/login', 'POST', {email, password: firstPassword});
    assert.equal(member.status, 200); assert.equal(admin.status, 200); assert.notEqual(member.cookie, admin.cookie);
    assert.equal((await request('/auth/forgot-password', 'POST', {email}, undefined, 'https://evil.example')).status, 403);
    const unknown = await request('/auth/forgot-password', 'POST', {email: 'missing_' + randomUUID() + '@example.test'});
    const known = await request('/auth/forgot-password', 'POST', {email: email.toUpperCase()});
    assert.equal(known.status, 202); assert.deepEqual(known.body, unknown.body);
    assert.equal(JSON.stringify(known.body).includes(email), false);
    await app.locals.recovery.drain();
    assert.equal(messages.filter(row => row.type === 'reset').length, 1);
    const link = messages.find(row => row.type === 'reset'); const token = tokenFrom(link);
    assert.equal(new URL(link.url).origin, 'http://127.0.0.1:5173'); assert.match(token, /^[a-zA-Z0-9_-]{43}$/); assert.equal(new URL(link.url).search, '');
    const [[stored]] = await pool.execute('SELECT * FROM password_resets WHERE user_id=?', [account.id]);
    assert.equal(stored.token_hash, createHash('sha256').update(token).digest('hex')); assert.equal(JSON.stringify(stored).includes(token), false);
    assert.ok(stored.expires_at > Date.now() && stored.expires_at <= Date.now() + 1800000);
    const duplicate = await request('/auth/forgot-password', 'POST', {email}); assert.deepEqual(duplicate.body, known.body); await app.locals.recovery.drain();
    assert.equal(messages.filter(row => row.type === 'reset').length, 1);
    assert.equal((await request('/admin/reset-password', 'POST', resetBody(token))).status, 400);
    assert.equal((await request('/auth/reset-password', 'POST', resetBody('x'.repeat(43)))).status, 400);
    await pool.execute('UPDATE password_resets SET expires_at=? WHERE user_id=?', [Date.now() - 1, account.id]);
    assert.equal((await request('/auth/reset-password', 'POST', resetBody(token))).status, 400);
    await pool.execute('UPDATE password_resets SET expires_at=? WHERE user_id=?', [stored.expires_at, account.id]);
    const weak = await request('/auth/reset-password', 'POST', resetBody(token, 'short'));
    assert.equal(weak.status, 400); assert.ok(weak.body.error.fields.some(field => field.path === 'password'));
    const mismatch = await request('/auth/reset-password', 'POST', {...resetBody(token), confirmPassword: 'different'});
    assert.equal(mismatch.status, 400); assert.equal(mismatch.body.error.fields[0].path, 'confirmPassword');
    assert.equal((await request('/auth/reset-password', 'POST', resetBody(token, 'ä'.repeat(40)))).status, 400);
    await pool.execute('UPDATE users SET is_banned=1 WHERE id=?', [account.id]);
    assert.equal((await request('/auth/reset-password', 'POST', resetBody(token))).status, 400);
    await pool.execute('UPDATE users SET is_banned=0 WHERE id=?', [account.id]);
    await pool.execute('UPDATE password_resets SET auth_version=1 WHERE user_id=?', [account.id]);
    assert.equal((await request('/auth/reset-password', 'POST', resetBody(token))).status, 400);
    await pool.execute('UPDATE password_resets SET auth_version=0 WHERE user_id=?', [account.id]);
    const changed = await request('/auth/reset-password', 'POST', resetBody(token));
    assert.equal(changed.status, 200); assert.equal(changed.body.data.redirectTo, '/login');
    assert.equal((await request('/auth/reset-password', 'POST', resetBody(token))).status, 400);
    assert.equal((await request('/auth/me', 'GET', undefined, member.cookie)).body.data, null);
    assert.equal((await request('/admin/me', 'GET', undefined, admin.cookie)).body.data, null);
    const sessions = new MysqlSessionStore(pool);
    await assert.rejects(new Promise((resolve, reject) => sessions.set('stale-' + randomUUID(), {userId: account.id, authVersion: 0, authExpiresAt: Date.now() + 600000}, error => error ? reject(error) : resolve())), {status: 401});
    assert.equal((await request('/auth/login', 'POST', {email, password: firstPassword})).status, 401);
    assert.equal((await request('/auth/login', 'POST', {email, password: nextPassword})).status, 200);
    // The email limiter returns the same generic success even when it suppresses delivery.
    assert.equal((await request('/auth/forgot-password', 'POST', {email})).status, 202);
    assert.equal((await request('/auth/forgot-password', 'POST', {email})).status, 202);
    assert.equal((await request('/auth/forgot-password', 'POST', {email})).status, 429);
    await app.locals.recovery.drain();
    await pool.execute('UPDATE password_resets SET created_at=CURRENT_TIMESTAMP(3) - INTERVAL 2 MINUTE WHERE user_id=?', [account.id]);
    await restart();
    const requested = await request('/admin/forgot-password', 'POST', {email}); assert.equal(requested.status, 202); await app.locals.recovery.drain();
    const adminLink = messages.filter(row => row.type === 'reset').at(-1); assert.equal(new URL(adminLink.url).pathname, '/admin/reset-password');
    const adminToken = tokenFrom(adminLink);
    const results = await Promise.all([request('/admin/reset-password', 'POST', resetBody(adminToken, 'concurrent password alpha')), request('/admin/reset-password', 'POST', resetBody(adminToken, 'concurrent password bravo'))]);
    assert.deepEqual(results.map(row => row.status).sort(), [200, 400]); assert.equal(results.find(row => row.status === 200).body.data.redirectTo, '/admin/login');
    const [[user]] = await pool.execute('SELECT auth_version,password_hash FROM users WHERE id=?', [account.id]); assert.equal(user.auth_version, 2);
    const winner = results[0].status === 200 ? 'concurrent password alpha' : 'concurrent password bravo'; assert.equal(await bcrypt.compare(winner, user.password_hash), true);
    await restart({sendReset: async () => {throw new Error('Simulated unavailable delivery.');}, sendChanged: mailer.sendChanged});
    const badEmail = await request('/auth/forgot-password', 'POST', {email: 'not-an-email'});
    assert.equal(badEmail.status, 400); assert.equal(badEmail.body.error.fields[0].path, 'email');
    assert.equal((await request('/auth/forgot-password', 'POST', {email})).status, 202); await app.locals.recovery.drain();
    assert.equal((await pool.execute('SELECT * FROM password_resets WHERE user_id=?', [account.id]))[0].length, 0);
  } finally {
    if (app) await app.locals.recovery.drain();
    if (server) {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
    for (const id of users) await pool.execute('DELETE FROM users WHERE id=?', [id]); await pool.end();
  }
});
