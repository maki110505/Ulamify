import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import {createPool} from '../src/db/pool.js';
import {createMysqlStore} from '../src/data/mysql-store.js';
import {createTestApp as createApp} from './helpers/email-app.js';
import {mealDate, mealRange} from '../src/data/meal-plans.js';
import {calendarDays, localDay, moveMonth, shiftDay, validDay, weekStart} from '../../client/src/lib/mealCalendar.js';

test('calendar dates preserve local days, leap years and week/month boundaries', () => {
  assert.equal(validDay('2028-02-29'), true); assert.equal(validDay('2027-02-29'), false);
  assert.equal(mealDate.safeParse('2026-02-30').success, false);
  assert.equal(mealRange.safeParse({from: '2026-01-01', to: '2026-02-12'}).success, false);
  assert.equal(mealRange.safeParse({from: '2026-01-02', to: '2026-01-01'}).success, false);
  assert.equal(weekStart('2026-11-30'), '2026-11-30');
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(moveMonth('2028-01-31', 1), '2028-02-29');
  assert.equal(calendarDays('2026-11-30').length, 7);
  const grid = calendarDays('2026-11-30', true);
  assert.equal(grid.length, 42); assert.equal(grid[0], '2026-10-26'); assert.equal(grid.at(-1), '2026-12-06');
  const original = process.env.TZ;
  try {process.env.TZ = 'America/Los_Angeles'; assert.equal(localDay(new Date('2026-01-01T01:00:00Z')), '2025-12-31'); assert.equal(shiftDay('2026-03-07', 2), '2026-03-09');}
  finally {if (original === undefined) delete process.env.TZ; else process.env.TZ = original;}
});

test('private meal plans support atomic moves, swaps, replacements, undo and concurrent slot protection', {skip: process.env.RUN_MYSQL_TESTS !== '1'}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true}); const pool = createPool(); const store = createMysqlStore(pool); const ids = [];
  const app = createApp({pool, secret: 'meal-calendar-test-secret-at-least-thirty-two-characters'}); const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api'; const origin = 'http://127.0.0.1:5000';
  async function request(path, method = 'GET', body, cookie = '', requestOrigin = origin) {
    const response = await fetch(base + path, {method, headers: {Origin: requestOrigin, Cookie: cookie, ...(body ? {'Content-Type': 'application/json'} : {})}, ...(body ? {body: JSON.stringify(body)} : {})});
    const json = await response.json(); return {status: response.status, data: json.data, cookie: response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')};
  }
  const date = '2027-01-15'; const range = '/my/meal-plans?from=' + date + '&to=' + date;
  try {
    const password = 'temporary calendar fixture password'; const key = randomUUID().slice(0, 12);
    for (let i = 0; i < 2; i++) ids.push((await store.createUser({username: 'calendar_' + key + i, displayName: 'Calendar fixture cook', email: key + i + '@example.test'}, await bcrypt.hash(password, 12))).id);
    const login = await request('/auth/login', 'POST', {email: key + '0@example.test', password}); const cookie = login.cookie;
    const other = (await request('/auth/login', 'POST', {email: key + '1@example.test', password})).cookie;
    const recipes = [];
    for (let i = 0; i < 2; i++) recipes.push(await store.saveRecipe({title: 'Calendar fixture ' + i, description: 'Temporary calendar recipe.', category: 'Chicken', cost: 100 + i, time: 20, servings: 2, note: '', image: null,
      ingredients: [{name: 'chicken', quantity: '500 g'}], steps: [{title: 'Cook', text: 'Cook thoroughly.'}]}, ids[0]));
    assert.equal((await request(range)).status, 401);
    assert.equal((await request('/my/meal-plans?from=2026-02-30&to=2026-03-01', 'GET', null, cookie)).status, 400);
    assert.equal((await request('/my/meal-plans', 'POST', {date, slot: 'lunch', recipeId: recipes[0]}, cookie, 'https://untrusted.example')).status, 403);
    assert.equal((await request('/my/meal-plans', 'POST', {date, slot: 'lunch', recipeId: recipes[0], userId: ids[1]}, cookie)).status, 400);
    const a = await request('/my/meal-plans', 'POST', {date, slot: 'lunch', recipeId: recipes[0]}, cookie);
    const b = await request('/my/meal-plans', 'POST', {date, slot: 'dinner', recipeId: recipes[1]}, cookie);
    assert.equal(a.status, 201); assert.equal(b.status, 201); assert.equal(a.data.date, date);
    assert.deepEqual((await request(range, 'GET', null, other)).data, []);
    assert.equal((await request('/my/meal-plans/' + a.data.id, 'DELETE', {revision: 1}, other)).status, 404);
    assert.equal((await request('/my/meal-plans', 'POST', {date, slot: 'lunch', recipeId: recipes[1]}, cookie)).status, 409);
    const move = '/my/meal-plans/' + a.data.id;
    assert.equal((await request(move, 'PATCH', {date, slot: 'dinner', revision: 1}, cookie)).status, 409);
    assert.equal((await request(move, 'PATCH', {date, slot: 'dinner', revision: 1, swapRevision: 1}, cookie)).status, 200);
    let rows = (await request(range, 'GET', null, cookie)).data;
    assert.equal(rows.find(row => row.id === b.data.id).slot, 'lunch'); assert.equal(rows.find(row => row.id === a.data.id).slot, 'dinner');
    assert.equal(rows.find(row => row.id === a.data.id).revision, 2);
    assert.equal((await request(move, 'PATCH', {date, slot: 'breakfast', revision: 1}, cookie)).status, 409);
    assert.equal((await request(move, 'PATCH', {date, slot: 'breakfast', revision: 2, recipeId: recipes[1]}, cookie)).status, 200);
    assert.equal((await request(move, 'DELETE', {revision: 2}, cookie)).status, 409);
    const removed = await request(move, 'DELETE', {revision: 3}, cookie); assert.equal(removed.status, 200);
    const restored = await request('/my/meal-plans', 'POST', removed.data, cookie); assert.equal(restored.status, 201);
    const simultaneous = await Promise.all([0,1].map(i => request('/my/meal-plans', 'POST', {date, slot: 'snack', recipeId: recipes[i]}, cookie)));
    assert.deepEqual(simultaneous.map(row => row.status).sort(), [201,409]);
    await store.deleteRecipe(recipes[1], {id: ids[0], role: 'user'});
    rows = (await request(range, 'GET', null, cookie)).data;
    const unavailable = rows.find(row => row.id === restored.data.id); assert.equal(unavailable.recipe, null); assert.equal(unavailable.recipeId, null); assert.equal(unavailable.title, 'Calendar fixture 1');
    await pool.execute('UPDATE users SET is_banned=TRUE WHERE id=?', [ids[0]]);
    assert.equal((await request(range, 'GET', null, cookie)).status, 403);
  } finally {
    for (const id of ids) {await pool.execute('DELETE FROM recipes WHERE author_id=?', [id]); await pool.execute('DELETE FROM users WHERE id=?', [id]);}
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await pool.end();
  }
});
