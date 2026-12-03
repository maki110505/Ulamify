import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { createPool } from '../src/db/pool.js';
import {createTestApp as createApp, verifyTestSignup} from './helpers/email-app.js';

test('MySQL API protects credentials, cookies, origins, inputs and request limits', {
  skip: process.env.RUN_MYSQL_TESTS !== '1',
}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool();
  const server = createApp({pool, secret: 'security-test-secret-at-least-32-characters'}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const username = 'security_' + randomUUID().slice(0, 16);
  const email = username + '@example.test';
  const password = 'a temporary security test password';
  let recipeId;
  async function request(path, {method = 'GET', body, raw, cookie, origin = 'http://127.0.0.1:5173'} = {}) {
    const res = await fetch(base + path, {method, headers: {
      ...(origin ? {Origin: origin} : {}), 'Content-Type': 'application/json',
      ...(cookie ? {Cookie: cookie} : {}),
    }, ...(body || raw ? {body: raw || JSON.stringify(body)} : {})});
    return {res, text: await res.text(), cookie: res.headers.get('set-cookie')?.split(';')[0]};
  }
  try {
    const signup = await request('/api/auth/register', {method: 'POST', body: {username, email, password, displayName: 'Security Cook'}});
    assert.equal(signup.res.status, 201);
    const user = JSON.parse(signup.text).data;
    const confirmed = await verifyTestSignup(pool, email, base + '/api'); signup.cookie = confirmed.cookie;
    const [[stored]] = await pool.execute('SELECT password_hash FROM users WHERE id=?', [user.id]);
    assert.match(stored.password_hash, /^\$2[aby]\$12\$/);
    assert.equal(await bcrypt.compare(password, stored.password_hash), true);
    assert.equal(signup.text.includes(stored.password_hash), false);
    assert.equal(signup.text.includes(email), false);
    const cookieHeader = confirmed.response.headers.get('set-cookie');
    assert.match(cookieHeader, /HttpOnly/i);
    assert.match(cookieHeader, /SameSite=Lax/i);
    assert.match(cookieHeader, /Path=\//i);
    assert.equal((await request('/api/auth/logout', {method: 'POST', cookie: signup.cookie, origin: null})).res.status, 403);
    assert.equal((await request('/api/auth/logout', {method: 'POST', cookie: signup.cookie, origin: 'https://untrusted.example'})).res.status, 403);
    assert.equal(JSON.parse((await request('/api/auth/me', {cookie: signup.cookie})).text).data.id, user.id);
    const tampered = signup.cookie.slice(0, -1) + (signup.cookie.endsWith('x') ? 'y' : 'x');
    assert.equal(JSON.parse((await request('/api/auth/me', {cookie: tampered})).text).data, null);
    assert.equal((await request('/api/recipes', {method: 'POST', raw: '{broken', cookie: signup.cookie})).res.status, 400);
    assert.equal((await request('/api/recipes', {method: 'POST', body: {description: 'a'.repeat(110000)}, cookie: signup.cookie})).res.status, 413);
    const injection = "' OR 1=1 --";
    assert.deepEqual(JSON.parse((await request('/api/ingredients?q=' + encodeURIComponent(injection))).text).data, []);
    assert.deepEqual(JSON.parse((await request('/api/recipes?q=' + encodeURIComponent(injection))).text).data, []);
    const title = "Student's dish " + injection;
    const markup = '<img src=x onerror="window.ulamifyXss=1">';
    const created = await request('/api/recipes', {method: 'POST', cookie: signup.cookie, body: {
      title, description: markup, image: null, time: 10, cost: 25, servings: 1,
      ingredients: [{name: 'egg', quantity: '1 piece'}], steps: [{title: 'Cook', text: 'Cook the egg thoroughly.'}],
    }});
    assert.equal(created.res.status, 201);
    recipeId = JSON.parse(created.text).data.id;
    const read = JSON.parse((await request('/api/recipes/' + recipeId)).text).data;
    assert.equal(read.title, title);
    assert.equal(read.description, markup);
    const env = await request('/.env');
    assert.equal(env.text.includes(process.env.DB_PASSWORD), false);
    const healthy = await request('/api/health');
    assert.equal(healthy.res.headers.get('x-content-type-options'), 'nosniff');
    assert.match(healthy.res.headers.get('content-security-policy'), /script-src 'self'/);
    const login = await request('/api/auth/login', {method: 'POST', cookie: signup.cookie, body: {email, password}});
    assert.equal(login.res.status, 200);
    assert.notEqual(login.cookie, signup.cookie);
    assert.equal(JSON.parse((await request('/api/auth/me', {cookie: signup.cookie})).text).data, null);
    let limited;
    for (let i = 0; i <= 180; i++) {
      limited = await request('/api/health');
      if (limited.res.status === 429) break;
    }
    assert.equal(limited.res.status, 429);
    assert.ok(Number(limited.res.headers.get('retry-after')) > 0);
    assert.equal(JSON.parse(limited.text).success, false);
  } finally {
    if (recipeId) await pool.execute('DELETE FROM recipes WHERE id=?', [recipeId]);
    await pool.execute('DELETE FROM users WHERE email=?', [email]);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
});
