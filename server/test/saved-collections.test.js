import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import dotenv from 'dotenv';
import {createPool} from '../src/db/pool.js';
import {createTestApp as createApp, verifyTestSignup} from './helpers/email-app.js';
import {createMysqlStore} from '../src/data/mysql-store.js';

test('private saved collections enforce ownership, atomic memberships, uniqueness and favorite cascades', {skip: process.env.RUN_MYSQL_TESTS !== '1'}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool(); const store = createMysqlStore(pool);
  const server = createApp({pool, secret: 'saved-collections-test-secret-at-least-32-characters'}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const accounts = []; const recipes = [];
  async function request(path, method = 'GET', body, cookie) {
    const response = await fetch(base + path, {method, headers: {Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json', ...(cookie ? {Cookie: cookie} : {})}, ...(body === undefined ? {} : {body: JSON.stringify(body)})});
    return {status: response.status, json: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0]};
  }
  async function account() {
    const username = 'collection_' + randomUUID().slice(0, 12);
    const result = await request('/auth/register', 'POST', {username, displayName: 'Collection Cook', email: username + '@example.test', password: 'temporary collection test password'});
    assert.equal(result.status, 201); accounts.push(result.json.data.id);
    result.cookie = (await verifyTestSignup(pool, username + '@example.test', base)).cookie;
    return {...result.json.data, cookie: result.cookie};
  }
  try {
    const owner = await account(); const other = await account();
    await pool.execute("UPDATE users SET role='admin' WHERE id=?", [other.id]);
    const input = {title: 'Collection fixture', description: 'A temporary dish for saved collection verification.', note: '', image: null, time: 10, cost: 30, servings: 1,
      ingredients: [{name: 'egg', quantity: '2 pieces'}], steps: [{title: 'Cook', text: 'Cook until thoroughly set.'}]};
    for (let i = 0; i < 2; i++) recipes.push(await store.saveRecipe(input, owner.id));
    const [recipeId, secondRecipe] = recipes;
    assert.equal((await request('/my/collections')).status, 401);
    assert.equal((await request('/my/collections', 'POST', {name: 'Guest'})).status, 401);
    assert.equal((await request(`/my/recipes/${recipeId}/collections`, 'PUT', {collectionIds: []})).status, 401);
    for (const name of ['', '   ', 'x'.repeat(61), 'bad\nname']) assert.equal((await request('/my/collections', 'POST', {name}, owner.cookie)).status, 400);
    const created = await request('/my/collections', 'POST', {name: '  Week night  ', userId: other.id}, owner.cookie);
    assert.equal(created.status, 201); const first = created.json.data;
    assert.equal(first.name, 'Week night'); assert.equal(first.recipeCount, 0);
    const duplicateName = await request('/my/collections', 'POST', {name: 'WEEK NIGHT'}, owner.cookie);
    assert.equal(duplicateName.status, 409); assert.equal(duplicateName.json.error.fields[0].path, 'name');
    const second = (await request('/my/collections', 'POST', {name: 'Family favorites'}, owner.cookie)).json.data;
    const foreign = (await request('/my/collections', 'POST', {name: 'Week night'}, other.cookie)).json.data;
    assert.equal((await request('/my/collections', 'GET', undefined, other.cookie)).json.data.length, 1);
    assert.equal((await request('/my/collections/' + first.id, 'GET', undefined, other.cookie)).status, 404);
    assert.equal((await request('/my/collections/' + first.id, 'PATCH', {name: 'Stolen'}, other.cookie)).status, 404);
    assert.equal((await request('/my/collections/' + first.id, 'DELETE', undefined, other.cookie)).status, 200);
    assert.equal((await request('/my/collections/' + first.id, 'GET', undefined, owner.cookie)).status, 200);
    assert.equal((await request('/my/collections/' + second.id, 'PATCH', {name: 'week night'}, owner.cookie)).status, 409);
    assert.equal((await request('/my/collections/' + first.id, 'PATCH', {name: 'Week night'}, owner.cookie)).status, 200);
    assert.equal((await request(`/my/recipes/${recipeId}/collections`, 'PUT', {collectionIds: [first.id]}, owner.cookie)).status, 409);
    await request('/favorites/' + recipeId, 'POST', undefined, owner.cookie);
    const set = ids => request(`/my/recipes/${recipeId}/collections`, 'PUT', {collectionIds: ids}, owner.cookie);
    assert.equal((await set([first.id, second.id])).status, 200);
    assert.equal((await set([first.id, second.id])).status, 200);
    await request('/favorites/' + recipeId, 'POST', undefined, owner.cookie);
    assert.deepEqual((await request('/my/collections/' + first.id, 'GET', undefined, owner.cookie)).json.data.recipes.map(row => row.id), [recipeId]);
    assert.equal((await set([first.id, first.id])).status, 400);
    assert.equal((await set([first.id, foreign.id])).status, 404);
    assert.equal((await set(Array.from({length: 51}, () => randomUUID()))).status, 400);
    assert.equal((await request('/my/collections/' + second.id, 'GET', undefined, owner.cookie)).json.data.recipeCount, 1);
    await request('/favorites/' + recipeId, 'POST', undefined, other.cookie);
    assert.equal((await request(`/my/recipes/${recipeId}/collections`, 'PUT', {collectionIds: [first.id]}, other.cookie)).status, 404);
    await assert.rejects(pool.execute('INSERT INTO saved_collection_recipes(user_id,collection_id,recipe_id) VALUES(?,?,?)', [other.id, first.id, recipeId]), error => [1216, 1452].includes(error.errno));
    await assert.rejects(pool.execute('INSERT INTO saved_collection_recipes(user_id,collection_id,recipe_id) VALUES(?,?,?)', [other.id, foreign.id, secondRecipe]), error => [1216, 1452].includes(error.errno));
    assert.equal((await set([])).status, 200);
    assert.equal((await request('/favorites', 'GET', undefined, owner.cookie)).json.data.length, 1);
    await set([first.id, second.id]);
    await request('/my/collections/' + first.id, 'DELETE', undefined, owner.cookie);
    assert.equal((await request('/my/collections/' + first.id, 'DELETE', undefined, owner.cookie)).status, 200);
    assert.equal((await request('/favorites', 'GET', undefined, owner.cookie)).json.data.length, 1);
    // A new app/store instance reads memberships from MySQL, not process memory.
    const {createSavedCollections} = await import('../src/data/saved-collections.js');
    assert.equal((await createSavedCollections(createMysqlStore(pool)).list(owner.id))[0].recipeCount, 1);
    const concurrent = await Promise.all([set([second.id]), request('/favorites/' + recipeId, 'DELETE', undefined, owner.cookie)]);
    assert.ok([200, 409].includes(concurrent[0].status)); assert.equal(concurrent[1].status, 200);
    assert.equal((await request('/my/collections/' + second.id, 'GET', undefined, owner.cookie)).json.data.recipeCount, 0);
    await request('/favorites/' + secondRecipe, 'POST', undefined, owner.cookie);
    await request(`/my/recipes/${secondRecipe}/collections`, 'PUT', {collectionIds: [second.id]}, owner.cookie);
    await pool.execute('DELETE FROM recipes WHERE id=?', [secondRecipe]);
    assert.equal((await request('/my/collections/' + second.id, 'GET', undefined, owner.cookie)).json.data.recipeCount, 0);
    const placeholders = Array.from({length: 49}, () => '(?,?,?)').join(',');
    await pool.execute('INSERT INTO saved_collections(id,user_id,name) VALUES ' + placeholders, Array.from({length: 49}, (_, i) => [randomUUID(), other.id, 'Limit ' + i]).flat());
    assert.equal((await request('/my/collections', 'POST', {name: 'Over limit'}, other.cookie)).status, 409);
  } finally {
    for (const id of recipes) await pool.execute('DELETE FROM recipes WHERE id=?', [id]);
    for (const id of accounts) await pool.execute('DELETE FROM users WHERE id=?', [id]);
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await pool.end();
  }
});
