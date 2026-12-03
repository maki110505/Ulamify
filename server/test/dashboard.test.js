import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import { createPool } from '../src/db/pool.js';
import {createTestApp as createApp} from './helpers/email-app.js';
import { createMysqlStore } from '../src/data/mysql-store.js';

test('dashboard SQL ranks rated dishes, counts searches and applies price/time limits', {
  skip: process.env.RUN_MYSQL_TESTS !== '1',
}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool();
  const store = createMysqlStore(pool);
  const server = createApp({pool, secret: 'dashboard-test-secret-at-least-32-characters'}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/dashboard';
  const users = [], recipes = [];
  const searchId = randomUUID();
  async function get(query = '') {
    const res = await fetch(base + query);
    return {status: res.status, json: await res.json()};
  }
  try {
    for (let i = 0; i < 7; i++) {
      const id = randomUUID();
      users.push(id);
      await pool.execute('INSERT INTO users(id,username,display_name) VALUES(?,?,?)', [id, id, 'Dashboard fixture']);
    }
    for (let i = 0; i < 3; i++) {
      const id = await store.saveRecipe({title: 'Dashboard fixture ' + i, description: 'Temporary dashboard recipe fixture.',
        note: '', image: null, category: 'Vegetables', time: 10 + i * 10, cost: 10 + i * 10,
        servings: 2, ingredients: [{name: 'egg', quantity: '2 pieces'}], steps: [{title: 'Cook', text: 'Cook the eggs thoroughly.'}]}, users[0]);
      recipes.push(id);
      for (let j = 1; j <= (i === 1 ? 4 : 6); j++) {
        await pool.execute('INSERT INTO reviews(id,recipe_id,user_id,rating,body) VALUES(?,?,?,?,?)',
          [randomUUID(), id, users[j], i === 2 ? 4 : 5, 'Temporary dashboard rating.']);
      }
    }
    await store.logSearch(searchId, ['garlic', 'chicken'], null);
    const {json, status} = await get('?maxCost=20&maxTime=20');
    assert.equal(status, 200);
    const data = json.data;
    assert.ok(data.recipeCount >= 18);
    assert.ok(data.cookCount >= users.length);
    assert.ok(data.searchCount >= 1);
    assert.ok(data.topRated.length <= 3);
    assert.ok(data.topRated.every(r => r.ratingCount >= 5));
    assert.ok(!data.topRated.some(r => r.id === recipes[1]));
    for (let i = 1; i < data.topRated.length; i++) {
      assert.ok(data.topRated[i - 1].averageRating >= data.topRated[i].averageRating);
    }
    assert.ok(data.picks.some(r => r.id === recipes[0]));
    assert.ok(data.picks.some(r => r.id === recipes[1]));
    assert.ok(!data.picks.some(r => r.id === recipes[2]));
    assert.ok(data.picks.every(r => r.cost <= 20 && r.time <= 20));
    assert.ok(data.picks.every(r => r.author.displayName && r.summary && !('steps' in r) && !('reviews' in r)));
    assert.deepEqual(data.filters, {maxCost: 20, maxTime: 20});
    for (let i = 1; i < data.recent.length; i++) assert.ok(data.recent[i - 1].createdAt >= data.recent[i].createdAt);
    for (let i = 1; i < data.ingredients.length; i++) assert.ok(data.ingredients[i - 1].count >= data.ingredients[i].count);
    assert.equal((await get('?maxCost=-1')).status, 400);
    assert.equal((await get('?maxTime=1.5')).status, 400);
    assert.deepEqual((await get('?maxTime=1&maxCost=0')).json.data.picks, []);
    assert.equal((await get()).json.data.filters.maxCost, null);
    const [[events]] = await pool.execute('SELECT COUNT(*) AS count FROM search_logs WHERE id=?', [searchId]);
    assert.equal(events.count, 1); // Reading or filtering a dashboard adds no searches.
  } finally {
    await pool.execute('DELETE FROM search_logs WHERE id=?', [searchId]);
    for (const id of recipes) await pool.execute('DELETE FROM recipes WHERE id=?', [id]);
    for (const id of users) await pool.execute('DELETE FROM users WHERE id=?', [id]);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
});
