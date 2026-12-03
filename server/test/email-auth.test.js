import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import {createPool} from '../src/db/pool.js';
import {createApp} from '../src/app.js';
import {createMailer} from '../src/services/mail.js';

test('Brevo HTTPS mail sends confirmation buttons and reset codes without logging provider bodies', async () => {
  const calls = []; const mailer = createMailer({MAIL_MODE: 'brevo', MAIL_FROM: 'sender@example.com', BREVO_API_KEY: 'fixture-only-key'}, {request: async (url, options) => {calls.push({url, options, body: JSON.parse(options.body)}); return {ok: true, json: async () => ({messageId: 'fixture'})};}});
  await mailer.sendConfirmation({email: 'receiver@example.com', url: 'https://example.com/confirm-email#id=example&token=example'});
  await mailer.sendCode({email: 'receiver@example.com', code: '012345', purpose: 'reset', destination: 'member'});
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/smtp/email'); assert.equal(calls[0].options.redirect, 'error');
  assert.match(calls[0].body.htmlContent, />Confirm email<\/a>/); assert.match(calls[0].body.htmlContent, /&amp;token=/);
  assert.equal(calls[0].body.textContent, undefined); assert.equal(calls[0].body.to[0].removeTrackingPixel, true);
  assert.match(calls[1].body.textContent, /012345/); assert.match(calls[1].body.textContent, /10 minutes/);
  assert.throws(() => createMailer({MAIL_MODE: 'brevo', MAIL_FROM: 'sender@example.com'}), /BREVO_API_KEY/);
  const failed = createMailer({MAIL_MODE: 'brevo', MAIL_FROM: 'sender@example.com', BREVO_API_KEY: 'fixture'}, {request: async () => ({ok: false, status: 401, text: async () => 'private provider error'})});
  await assert.rejects(failed.sendTest({email: 'receiver@example.com'}), {message: 'Email provider rejected delivery (HTTP 401).'});
});

test('signup confirmation links and reset-only codes enforce expiry, replay, attempt limits, privacy and session revocation', {skip: process.env.RUN_MYSQL_TESTS !== '1'}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool(); const inbox = []; const ids = []; let app; let server; let base;
  let clock = Date.parse('2031-03-04T12:00:00Z');
  const mailer = {sendConfirmation: async message => inbox.push({kind: 'confirmation', ...message}), sendCode: async message => inbox.push({kind: 'code', ...message}), sendChanged: async message => inbox.push({kind: 'changed', ...message})};
  async function start(delivery = mailer) {
    if (app) {await app.locals.recovery.drain(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
    app = createApp({pool, mailer: delivery, secret: 'persistent-email-auth-test-secret-at-least-32', recoveryConfig: {origin: 'http://127.0.0.1:5173', now: () => clock}});
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = 'http://127.0.0.1:' + server.address().port + '/api';
  }
  async function request(path, body, cookie, method = body ? 'POST' : 'GET') {
    const response = await fetch(base + path, {method, headers: {Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json', ...(cookie ? {Cookie: cookie} : {})}, ...(body ? {body: JSON.stringify(body)} : {})});
    return {status: response.status, json: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0]};
  }
  const password = 'original email auth fixture password'; const nextPassword = 'replacement email auth fixture password';
  const email = 'email_' + randomUUID().slice(0, 12) + '@example.test';
  const token = message => Object.fromEntries(new URLSearchParams(new URL(message.url).hash.slice(1)));
  try {
    await start();
    const signup = await request('/auth/register', {username: 'email_' + randomUUID().slice(0, 12), displayName: 'Email fixture', email, password});
    assert.equal(signup.status, 201); ids.push(signup.json.data.id); assert.equal(signup.json.data.verificationRequired, true); assert.equal(signup.cookie, undefined);
    assert.equal((await request('/auth/me')).json.data, null); assert.equal((await request('/my/recipes')).status, 401);
    assert.equal((await request('/auth/login', {email, password})).status, 202);
    await app.locals.recovery.drain(); assert.equal(inbox.filter(message => message.kind === 'confirmation').length, 1);
    const first = inbox[0]; assert.equal(new URL(first.url).pathname, '/confirm-email'); assert.equal(new URL(first.url).search, '');
    const input = token(first); const [[stored]] = await pool.execute('SELECT * FROM email_challenges WHERE user_id=?', [ids[0]]);
    assert.equal(stored.code_hash.length, 64); assert.notEqual(stored.code_hash, input.token);
    assert.equal((await request('/auth/confirm-email', {...input, token: 'x'.repeat(43)})).status, 400);
    clock += 1800001; assert.equal((await request('/auth/confirm-email', input)).status, 400);
    await request('/auth/resend-confirmation', {email}); await app.locals.recovery.drain();
    const fresh = token(inbox.filter(message => message.kind === 'confirmation').at(-1));
    assert.notEqual(fresh.id, input.id); assert.equal((await request('/auth/confirm-email', input)).status, 400);
    const confirmed = await request('/auth/confirm-email', fresh); assert.equal(confirmed.status, 200); assert.ok(confirmed.cookie);
    assert.equal((await request('/auth/confirm-email', fresh)).status, 400);
    assert.equal((await request('/my/preferences', undefined, confirmed.cookie)).json.data.status, 'pending');
    await pool.execute("UPDATE users SET role='admin' WHERE id=?", [ids[0]]);
    const admin = await request('/admin/login', {email, password}); assert.equal(admin.status, 200);
    await start(); // Memory rate limits reset; persisted database limits and server secret do not.
    const missing = await request('/auth/forgot-password', {email: 'missing_' + randomUUID() + '@example.test'});
    const known = await request('/auth/forgot-password', {email}); assert.equal(known.status, 202); assert.deepEqual(known.json, missing.json);
    await app.locals.recovery.drain(); const code = inbox.filter(message => message.kind === 'code').at(-1).code; assert.match(code, /^\d{6}$/);
    const reset = {email, code, password: nextPassword, confirmPassword: nextPassword};
    assert.equal((await request('/admin/reset-password', reset)).status, 400); // Member codes cannot reset an admin flow.
    assert.equal((await request('/auth/reset-password', {...reset, password: 'short', confirmPassword: 'short'})).status, 400);
    assert.equal((await request('/auth/reset-password', {...reset, code: code === '000000' ? '111111' : '000000'})).status, 400);
    const [[attempt]] = await pool.execute("SELECT attempts FROM email_challenges WHERE user_id=? AND purpose='reset'", [ids[0]]); assert.equal(attempt.attempts, 1);
    clock += 600001; assert.equal((await request('/auth/reset-password', reset)).status, 400);
    await request('/auth/forgot-password', {email}); await app.locals.recovery.drain(); reset.code = inbox.filter(message => message.kind === 'code').at(-1).code;
    const results = await Promise.all([request('/auth/reset-password', reset), request('/auth/reset-password', reset)]);
    assert.deepEqual(results.map(result => result.status).sort(), [200, 400]);
    assert.equal((await request('/auth/me', undefined, confirmed.cookie)).json.data, null); assert.equal((await request('/admin/me', undefined, admin.cookie)).json.data, null);
    assert.equal((await request('/auth/login', {email, password})).status, 401); assert.equal((await request('/auth/login', {email, password: nextPassword})).status, 200);
    const [[user]] = await pool.execute('SELECT password_hash,auth_version FROM users WHERE id=?', [ids[0]]); assert.equal(user.auth_version, 1); assert.equal(await bcrypt.compare(nextPassword, user.password_hash), true);
    clock += 61000; await start(); await request('/auth/forgot-password', {email}); await app.locals.recovery.drain();
    const last = inbox.filter(message => message.kind === 'code').at(-1).code;
    for (let i = 0; i < 5; i++) assert.equal((await request('/auth/reset-password', {...reset, code: last === '000000' ? '111111' : '000000'})).status, 400);
    await start(); assert.equal((await request('/auth/reset-password', {...reset, code: last})).status, 400);
    clock += 61000; await start({...mailer, sendCode: async () => {throw new Error('Fixture delivery failure');}});
    await request('/auth/forgot-password', {email}); await app.locals.recovery.drain();
    const [[expired]] = await pool.execute("SELECT expires_at FROM email_challenges WHERE user_id=? AND purpose='reset'", [ids[0]]); assert.equal(expired.expires_at, 0);
  } finally {
    if (app) await app.locals.recovery.drain(); if (server) {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
    for (const id of ids) await pool.execute('DELETE FROM users WHERE id=?', [id]);
    await pool.execute('DELETE FROM email_delivery_budget WHERE day=?', ['2031-03-04']); await pool.end();
  }
});
