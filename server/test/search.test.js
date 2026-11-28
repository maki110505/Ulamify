import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import dotenv from 'dotenv';
import { createPool } from '../src/db/pool.js';
import { createApp } from '../src/app.js';

test('database pantry search resolves aliases, filters results and records retries once', {
  skip: process.env.RUN_MYSQL_TESTS !== '1',
}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool();
  const server = createApp({pool, secret: 'search-test-secret-at-least-32-characters'}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const ids = [randomUUID(), randomUUID()];
  const alias = 'test_' + randomUUID();
  async function request(path, body) {
    const response = await fetch(base + path, body ? {method: 'POST', headers: {
      Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json',
    }, body: JSON.stringify(body)} : {});
    return {status: response.status, json: await response.json()};
  }
  try {
    await pool.execute("INSERT INTO ingredient_aliases(alias,ingredient_id) SELECT ?,id FROM ingredients WHERE name='garlic'", [alias]);
    assert.ok((await request('/ingredients?q=' + alias)).json.data.includes('garlic'));
    assert.equal((await request('/ingredients/aliases')).json.data[alias], 'garlic');
    const aliases = (await request('/ingredients/aliases')).json.data;
    for (const [label, canonical] of [['water spinach', 'kangkong'], ['patatas', 'potato'], ['yardlong beans', 'sitaw']]) {
      assert.equal(aliases[label], canonical);
      const localized = (await request('/recipes?ingredients=' + encodeURIComponent(label))).json.data;
      const original = (await request('/recipes?ingredients=' + encodeURIComponent(canonical))).json.data;
      assert.deepEqual(localized.map(row => [row.id, row.match]), original.map(row => [row.id, row.match]));
    }
    assert.ok((await request('/categories')).json.data.includes('Chicken'));
    const result = await request('/recipes?ingredients=manok,bawang,garlic%20cloves,' + alias);
    const adobo = result.json.data.find(r => r.id === 'chicken-adobo');
    assert.equal(adobo.match.matchedCount, 2);
    assert.equal(adobo.match.matchPercentage, 33);
    assert.deepEqual(adobo.match.missing, ['soy sauce', 'vinegar', 'bay leaves', 'pepper']);
    for (let i = 1; i < result.json.data.length; i++) {
      assert.ok(result.json.data[i - 1].match.matchPercentage >= result.json.data[i].match.matchPercentage);
    }
    const filtered = (await request('/recipes?category=Vegetables&maxCost=100&maxTime=25&sort=cost')).json.data;
    assert.ok(filtered.some(r => r.id === 'tortang-talong'));
    assert.ok(filtered.every(r => r.category === 'Vegetables' && r.cost <= 100 && r.time <= 25));
    assert.deepEqual((await request('/recipes?ingredients=nonexistent-test-ingredient')).json.data, []);
    assert.ok((await request('/recipes?ingredients=')).json.data.length >= 15);
    assert.equal((await request('/recipes?maxTime=-1')).status, 400);
    assert.equal((await request('/searches', {id: ids[0], ingredients: []})).status, 400);
    const event = {id: ids[0], ingredients: ['manok', 'bawang', 'garlic cloves', alias]};
    const concurrent = await Promise.all([request('/searches', event), request('/searches', event)]);
    assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 201]);
    assert.equal((await request('/searches', {id: ids[0], ingredients: ['egg']})).status, 409);
    assert.equal((await request('/searches', {id: ids[1], ingredients: ['nonexistent-test-ingredient']})).status, 201);
    const [[count]] = await pool.execute('SELECT COUNT(*) AS count FROM search_logs WHERE id IN (?,?)', ids);
    assert.equal(count.count, 2);
    const [names] = await pool.execute('SELECT i.name FROM search_log_ingredients s JOIN ingredients i ON i.id=s.ingredient_id WHERE search_id=? ORDER BY i.name', [ids[0]]);
    assert.deepEqual(names.map(r => r.name), ['chicken', 'garlic']);
    assert.ok((await request('/dashboard')).json.data.searchCount >= 2);
  } finally {
    await pool.execute('DELETE FROM search_logs WHERE id IN (?,?)', ids);
    await pool.execute('DELETE FROM ingredient_aliases WHERE alias=?', [alias]);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
});
