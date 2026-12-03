import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import dotenv from 'dotenv';
import { createPool } from '../src/db/pool.js';
import {createTestApp as createApp, verifyTestSignup} from './helpers/email-app.js';

test('MySQL API persists across app restarts and rolls back incomplete recipe edits', {
  skip: process.env.RUN_MYSQL_TESTS !== '1',
}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  let pool = createPool();
  let server;
  let userId;
  let recipeId;
  let reportId;
  let base;
  async function start() {
    server = createApp({pool, secret: 'mysql-integration-test-secret-at-least-32'}).listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port + '/api';
  }
  async function stop() {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
  async function request(path, method = 'GET', body, cookie) {
    const response = await fetch(base + path, {method, headers: {
      Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json',
      ...(cookie ? {Cookie: cookie} : {}),
    }, ...(body ? {body: JSON.stringify(body)} : {})});
    return {status: response.status, body: await response.json(),
      cookie: response.headers.get('set-cookie')?.split(';')[0]};
  }
  const email = 'mysql-' + randomUUID() + '@example.test';
  const password = 'integration kitchen password';
  try {
    await start();
    assert.equal((await request('/health')).body.data.storage, 'mysql');
    const match = await request('/recipes?ingredients=manok,bawang,garlic%20cloves');
    assert.equal(match.body.data.find(r => r.id === 'chicken-adobo').match.matchedCount, 2);
    assert.ok((await request('/ingredients?q=garlic%20cl')).body.data.includes('garlic'));
    const username = 'sql_' + randomUUID().slice(0, 16);
    assert.equal((await request('/auth/register', 'POST', {displayName: 'SQL Test', email, password})).status, 400);
    const signup = await request('/auth/register', 'POST', {displayName: 'SQL Test', username, email, password, role: 'admin'});
    assert.equal(signup.status, 201);
    userId = signup.body.data.id;
    signup.cookie = (await verifyTestSignup(pool, email, base)).cookie;
    assert.equal(signup.body.data.role, 'user');
    assert.equal(signup.body.data.username, username);
    assert.equal(signup.body.data.email, undefined);
    assert.equal((await request('/auth/register', 'POST', {displayName: 'SQL Test', username, email: 'duplicate-' + email, password})).status, 409);
    assert.equal((await request('/auth/login', 'POST', {email, password: 'incorrect password'})).status, 401);
    const input = {title: 'Persistence test', description: 'Temporary recipe used by the database integration test.',
      image: 'adobo', time: 30, cost: 100, servings: 2, ingredients: [
        {name: 'chicken', quantity: '1 kg'}, {name: 'bawang', quantity: '2 cloves'}],
      steps: [{title: 'Cook', text: 'Cook the chicken thoroughly.'}]};
    const created = await request('/recipes', 'POST', input, signup.cookie);
    assert.equal(created.status, 201);
    recipeId = created.body.data.id;
    assert.equal((await request('/recipes/' + recipeId, 'DELETE', null)).status, 401);
    assert.equal((await request('/recipes/' + recipeId + '/reviews', 'POST', {rating: 5, text: 'Temporary integration review'}, signup.cookie)).status, 403);
    const report = await request('/recipes/' + recipeId + '/reports', 'POST', {reason: 'Other', details: 'Temporary integration report'}, signup.cookie);
    assert.equal(report.status, 201);
    reportId = report.body.data.id;
    assert.ok((await request('/dashboard')).body.data.recipeCount >= 15);
    assert.equal((await request('/favorites/' + recipeId, 'POST', {}, signup.cookie)).status, 200);
    const bad = await request('/recipes/' + recipeId, 'PUT', {...input, title: 'Must roll back',
      ingredients: [{name: 'garlic', quantity: '1 clove'}, {name: 'bawang', quantity: '1 clove'}]}, signup.cookie);
    assert.equal(bad.status, 400);
    assert.equal((await request('/recipes/' + recipeId)).body.data.title, input.title);
    await stop();
    pool = createPool();
    await start();
    assert.equal((await request('/auth/me', 'GET', null, signup.cookie)).body.data.id, userId);
    const login = await request('/auth/login', 'POST', {email, password});
    assert.equal(login.status, 200);
    assert.notEqual(login.cookie, signup.cookie);
    assert.ok((await request('/favorites', 'GET', null, login.cookie)).body.data.some(r => r.id === recipeId));
    assert.equal((await request('/recipes/' + recipeId)).body.data.ingredients[1].name, 'garlic');
    await pool.execute('UPDATE users SET is_banned=1 WHERE id=?', [userId]);
    assert.equal((await request('/my/recipes', 'GET', null, login.cookie)).status, 403);
    assert.equal((await request('/auth/login', 'POST', {email, password})).status, 403);
    await pool.execute('UPDATE users SET is_banned=0 WHERE id=?', [userId]);
    assert.equal((await request('/auth/me', 'GET', null, login.cookie)).body.data, null);
    const again = await request('/auth/login', 'POST', {email, password});
    await request('/auth/logout', 'POST', {}, again.cookie);
    assert.equal((await request('/auth/me', 'GET', null, again.cookie)).body.data, null);
    const expiring = await request('/auth/login', 'POST', {email, password});
    await pool.execute('UPDATE sessions SET expires_at=0 WHERE user_id=?', [userId]);
    assert.equal((await request('/auth/me', 'GET', null, expiring.cookie)).body.data, null);
    const failedPool = {query: async () => {throw new Error('simulated disconnect');}};
    const offline = createApp({pool: failedPool}).listen(0, '127.0.0.1');
    await once(offline, 'listening');
    try {
      assert.equal((await fetch('http://127.0.0.1:' + offline.address().port + '/api/health')).status, 503);
    } finally {
      offline.closeAllConnections();
      await new Promise(resolve => offline.close(resolve));
    }
  } finally {
    // Remove only this test's records. Public recipes and accounts are preserved.
    if (!userId) {
      const [[user]] = await pool.execute('SELECT id FROM users WHERE email=?', [email]);
      userId = user?.id;
    }
    if (recipeId) await pool.execute('DELETE FROM recipes WHERE id=? AND author_id=?', [recipeId, userId]);
    if (reportId) await pool.execute('DELETE FROM reports WHERE id=? AND reporter_id=?', [reportId, userId]);
    if (userId) await pool.execute('DELETE FROM users WHERE id=?', [userId]);
    if (server?.listening) await stop();
  }
});
