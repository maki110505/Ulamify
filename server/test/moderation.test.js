import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import { createPool } from '../src/db/pool.js';
import {createTestApp as createApp, verifyTestSignup} from './helpers/email-app.js';

test('moderation protects report privacy, resolves content and revokes banned sessions', {
  skip: process.env.RUN_MYSQL_TESTS !== '1',
}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool();
  const server = createApp({pool, secret: 'moderation-test-secret-at-least-32-characters'}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const accounts = [];
  const reports = [];
  let recipeId;
  async function request(path, method = 'GET', body, cookie) {
    const res = await fetch(base + path, {method, headers: {
      Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json',
      ...(cookie ? {Cookie: cookie} : {}),
    }, ...(body ? {body: JSON.stringify(body)} : {})});
    const setCookie = res.headers.get('set-cookie');
    return {status: res.status, json: await res.json(), cookie: setCookie?.split(';')[0], setCookie};
  }
  async function account() {
    const username = 'mod_' + randomUUID().slice(0, 16);
    const input = {username, displayName: 'Moderation test', email: username + '@example.test', password: 'temporary moderation password'};
    accounts.push(input);
    const result = await request('/auth/register', 'POST', input);
    assert.equal(result.status, 201);
    const verified = await verifyTestSignup(pool, input.email, base);
    result.cookie = verified.cookie; result.setCookie = verified.response.headers.get('set-cookie');
    assert.match(result.setCookie, /; Path=\/;/);
    return {...result.json.data, cookie: result.cookie, ...input};
  }
  try {
    const owner = await account(), member = await account(), admin = await account();
    await pool.execute("UPDATE users SET role='admin' WHERE id=?", [admin.id]);
    const memberSession = admin.cookie;
    const signIn = input => ({email: input.email, password: input.password});
    assert.equal((await request('/admin/login', 'POST', signIn(member))).status, 403);
    const desk = await request('/admin/login', 'POST', signIn(admin), member.cookie);
    assert.equal(desk.status, 200);
    assert.match(desk.setCookie, /; Path=\/api\/admin;/);
    assert.match(desk.cookie, /^ulamify\.desk\.sid=/);
    admin.cookie = desk.cookie;
    const both = member.cookie + '; ' + desk.cookie;
    assert.equal((await request('/auth/me', 'GET', null, both)).json.data.id, member.id);
    assert.equal((await request('/admin/me', 'GET', null, both)).json.data.id, admin.id);
    assert.equal((await request('/admin/overview', 'GET', null, memberSession)).status, 401);
    assert.equal((await request('/admin/reports')).status, 401);
    assert.equal((await request('/admin/reports', 'GET', null, member.cookie)).status, 401);
    assert.equal((await request('/admin/users', 'GET', null, member.cookie)).status, 401);
    const profile = await request('/users/me', 'PATCH', {displayName: 'Updated Cook', location: 'Manila', bio: 'My real kitchen.', role: 'admin', isBanned: true}, member.cookie);
    assert.equal(profile.json.data.role, 'user');
    assert.equal((await request('/users/' + member.id)).json.data.bio, 'My real kitchen.');
    assert.equal((await request('/users/' + member.id)).json.data.email, undefined);
    const recipe = await request('/recipes', 'POST', {title: 'Moderation fixture', description: 'Temporary moderation test recipe.',
      image: null, time: 20, cost: 100, servings: 2, ingredients: [{name: 'egg', quantity: '2 pieces'}],
      steps: [{title: 'Cook', text: 'Cook the eggs thoroughly.'}]}, owner.cookie);
    recipeId = recipe.json.data.id;
    await request('/favorites/' + recipeId, 'POST', {}, member.cookie);
    await request('/favorites/' + recipeId, 'POST', {}, member.cookie);
    assert.equal((await request('/favorites', 'GET', null, owner.cookie)).json.data.length, 0);
    assert.equal((await request('/favorites', 'GET', null, member.cookie)).json.data.length, 1);
    const review = await request('/recipes/' + recipeId + '/reviews', 'POST', {rating: 4, text: 'Temporary reported review.'}, member.cookie);
    const report = await request('/reviews/' + review.json.data.id + '/reports', 'POST', {reason: 'Spam', details: 'Please inspect.'}, owner.cookie);
    assert.equal(report.status, 201);
    reports.push(report.json.data.id);
    assert.deepEqual(Object.keys(report.json.data), ['id']);
    assert.equal((await request('/recipes/' + recipeId)).json.data.reports, undefined);
    const queue = await request('/admin/reports', 'GET', null, admin.cookie);
    assert.equal(queue.status, 200);
    assert.ok(queue.json.data.items.some(r => r.id === reports[0] && r.excerpt === 'Temporary reported review.'));
    assert.equal((await request('/admin/reports/' + reports[0], 'PATCH', {decision: 'remove'}, member.cookie)).status, 401);
    const decision = {decision: 'remove', note: 'Reviewed by moderator.'};
    const resolved = await Promise.all([request('/admin/reports/' + reports[0], 'PATCH', decision, admin.cookie), request('/admin/reports/' + reports[0], 'PATCH', decision, admin.cookie)]);
    assert.deepEqual(resolved.map(r => r.status), [200, 200]);
    assert.equal((await request('/recipes/' + recipeId)).json.data.ratingCount, 0);
    const [[history]] = await pool.execute('SELECT status,review_id,target_excerpt,moderator_id FROM reports WHERE id=?', [reports[0]]);
    assert.equal(history.review_id, null);
    assert.equal(history.status, 'removed');
    assert.equal(history.moderator_id, admin.id);
    assert.equal(history.target_excerpt, 'Temporary reported review.');
    assert.equal((await request('/admin/reports/' + reports[0], 'PATCH', {decision: 'dismiss'}, admin.cookie)).status, 409);
    const second = await request('/recipes/' + recipeId + '/reports', 'POST', {reason: 'Other'}, member.cookie);
    reports.push(second.json.data.id);
    assert.equal((await request('/admin/reports/' + reports[1], 'PATCH', {decision: 'dismiss'}, admin.cookie)).status, 200);
    assert.equal((await request('/recipes/' + recipeId)).status, 200);
    const ban = {isBanned: true, reason: 'Testing a moderation decision.'};
    assert.equal((await request('/admin/users/' + owner.id + '/ban', 'PATCH', ban, member.cookie)).status, 401);
    assert.equal((await request('/admin/users/' + admin.id + '/ban', 'PATCH', ban, admin.cookie)).status, 400);
    assert.equal((await request('/admin/users/' + owner.id + '/ban', 'PATCH', {isBanned: true}, admin.cookie)).status, 400);
    assert.equal((await request('/admin/users/' + owner.id + '/ban', 'PATCH', ban, admin.cookie)).status, 200);
    assert.equal((await request('/admin/users/' + owner.id + '/ban', 'PATCH', ban, admin.cookie)).status, 200);
    assert.equal((await request('/auth/me', 'GET', null, owner.cookie)).json.data, null);
    assert.equal((await request('/auth/login', 'POST', {email: owner.email, password: owner.password})).status, 403);
    assert.equal((await request('/admin/users/' + owner.id + '/ban', 'PATCH', {isBanned: false, reason: 'Appeal accepted.'}, admin.cookie)).status, 200);
    assert.equal((await request('/auth/login', 'POST', {email: owner.email, password: owner.password})).status, 200);
    const users = await request('/admin/users?q=' + member.username, 'GET', null, admin.cookie);
    assert.equal(users.json.data.items[0].username, member.username);
    assert.equal(users.json.data.items[0].email, undefined);
    const historyRows = (await request('/admin/history?userId=' + owner.id, 'GET', null, admin.cookie)).json.data.items;
    assert.equal(historyRows.filter(row => row.action === 'banned').length, 1);
    assert.ok(historyRows.some(row => row.action === 'unbanned' && row.reason === 'Appeal accepted.'));
    const reviewHistory = (await request('/admin/history?userId=' + member.id, 'GET', null, admin.cookie)).json.data.items;
    assert.equal(reviewHistory.length, 1);
    assert.equal(reviewHistory[0].recipeTitle, 'Moderation fixture');
    assert.equal((await request('/admin/logout', 'POST', null, both)).status, 200);
    assert.equal((await request('/auth/me', 'GET', null, both)).json.data.id, member.id);
    assert.equal((await request('/admin/me', 'GET', null, both)).json.data, null);
  } finally {
    for (const {email} of accounts) await pool.execute('DELETE FROM moderation_decisions WHERE moderator_id=(SELECT id FROM users WHERE email=?)', [email]);
    for (const id of reports) await pool.execute('DELETE FROM reports WHERE id=?', [id]);
    if (recipeId) await pool.execute('DELETE FROM recipes WHERE id=?', [recipeId]);
    for (const {email} of accounts) await pool.execute('DELETE FROM users WHERE email=?', [email]);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
});
