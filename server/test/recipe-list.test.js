import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import {createPool} from '../src/db/pool.js';
import {createMysqlStore} from '../src/data/mysql-store.js';
import {createTestApp as createApp} from './helpers/email-app.js';

test('SQL summaries filter and rank before pagination, retain translation freshness and enforce private scopes', {skip: process.env.RUN_MYSQL_TESTS !== '1'}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool(); const store = createMysqlStore(pool);
  const server = createApp({pool, secret: 'phase-eleven-test-secret-more-than-32-characters'}).listen(0, '127.0.0.1');
  await once(server, 'listening'); const base = `http://127.0.0.1:${server.address().port}/api`;
  const id = randomUUID(); const recipeIds = [];
  const body = {title: 'Page fixture', description: 'A temporary recipe for paginated listing checks.', category: 'Chicken', note: '', image: null, servings: 2, time: 15, cost: 50,
    ingredients: [{name: 'chicken', quantity: '500 g'}, {name: 'garlic', quantity: '4 cloves'}], steps: [{title: 'Cook', text: 'Cook thoroughly. '.repeat(90)}]};
  const request = async query => {const response = await fetch(base + query); return {status: response.status, body: await response.json()};};
  try {
    await pool.execute('INSERT INTO users(id,username,display_name) VALUES(?,?,?)', [id, 'pages_' + id.slice(0, 12), 'Paging fixture cook']);
    for (let i = 0; i < 23; i++) recipeIds.push(await store.saveRecipe({...body, title: i === 22 ? 'Unique needle dish' : 'Page fixture ' + i,
      cost: 20 + i * 5, time: 10 + i, category: i % 2 ? 'Vegetables' : 'Chicken'}, id));
    await pool.execute("UPDATE recipes SET created_at='2026-01-01 00:00:00' WHERE author_id=?", [id]);
    const expected = [...recipeIds].sort(); const received = [];
    for (let page = 1; page <= 5; page++) {
      const result = await request(`/recipe-summaries?authorId=${id}&sort=recent&pageSize=5&page=${page}`);
      assert.equal(result.status, 200); const data = result.body.data;
      assert.equal(data.total, 23); assert.equal(data.totalPages, 5); assert.equal(data.page, page);
      assert.ok(data.items.length <= 5); received.push(...data.items.map(row => row.id));
      for (const row of data.items) for (const key of ['steps','reviews','ingredients','note']) assert.equal(key in row, false);
    }
    assert.deepEqual(received, expected); assert.equal(new Set(received).size, 23);
    assert.equal((await request(`/recipe-summaries?authorId=${id}&pageSize=5&page=999`)).body.data.page, 5);
    const searched = (await request(`/recipe-summaries?authorId=${id}&q=needle&pageSize=1`)).body.data;
    assert.equal(searched.total, 1); assert.equal(searched.items[0].id, recipeIds.at(-1));
    assert.equal((await request(`/recipe-summaries?authorId=${id}&q=%25_`)).body.data.total, 0);
    const filtered = (await request(`/recipe-summaries?authorId=${id}&maxCost=100&maxTime=25&category=Vegetables&sort=cost&pageSize=3&page=3`)).body.data;
    assert.equal(filtered.total, 8); assert.equal(filtered.totalPages, 3);
    assert.deepEqual(filtered.items.map(row => row.id), [recipeIds[13], recipeIds[15]]);
    const matched = (await request(`/recipe-summaries?authorId=${id}&ingredients=manok,bawang&pageSize=1`)).body.data.items[0];
    assert.equal(matched.match.matchPercentage, 100); assert.equal(matched.match.matchedCount, 2);
    for (const query of ['page=0','pageSize=99','sort=DROP','language=xx']) assert.equal((await request('/recipe-summaries?' + query)).status, 400);
    assert.equal((await request('/recipe-summaries?scope=favorites')).status, 401);
    assert.equal((await request('/recipe-summaries?scope=mine')).status, 401);
    const email = id + '@example.test'; const password = 'temporary summary fixture password';
    await pool.execute('UPDATE users SET email=?,password_hash=? WHERE id=?', [email, await bcrypt.hash(password, 12), id]);
    const login = await fetch(base + '/auth/login', {method: 'POST', headers: {'Content-Type': 'application/json', Origin: 'http://127.0.0.1:5000'}, body: JSON.stringify({email, password})});
    assert.equal(login.status, 200);
    const cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
    await pool.execute('INSERT INTO favorites(user_id,recipe_id) VALUES(?,?)', [id, recipeIds[0]]);
    const privateGet = async path => {const response = await fetch(base + path, {headers: {Cookie: cookie}}); return {status: response.status, json: await response.json()};};
    assert.deepEqual((await privateGet('/favorite-ids')).json.data, [{id: recipeIds[0]}]);
    assert.equal((await privateGet('/recipe-summaries?scope=favorites')).json.data.total, 1);
    assert.equal((await privateGet('/recipe-summaries?scope=mine')).json.data.total, 23);
    assert.equal((await privateGet('/recipe-summaries?scope=favorites&collectionId=' + randomUUID())).status, 404);
    const translated = {language: 'fil', title: 'Malinaw na ulam', description: 'Pansamantalang recipe para sa pagsusuri.', steps: [{title: 'Lutuin', text: 'Lutuin nang maigi ang manok.'}]};
    await store.saveRecipe({...body, originalLanguage: 'en', translation: translated}, id, recipeIds[0]);
    assert.equal((await request(`/recipe-summaries?authorId=${id}&language=fil&q=Malinaw`)).body.data.total, 1);
    await store.saveRecipe({...body, title: 'Original changed'}, id, recipeIds[0]);
    assert.equal((await request(`/recipe-summaries?authorId=${id}&language=fil&q=Malinaw`)).body.data.total, 0);
    assert.equal((await store.recipes([recipeIds[0]]))[0].translation.needsReview, true);
  } finally {
    await pool.execute('DELETE FROM recipes WHERE author_id=?', [id]); await pool.execute('DELETE FROM users WHERE id=?', [id]);
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await pool.end();
  }
});
