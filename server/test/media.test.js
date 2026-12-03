import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import dotenv from 'dotenv';
import {createPool} from '../src/db/pool.js';
import {createTestApp as createApp, verifyTestSignup} from './helpers/email-app.js';

test('MySQL photos validate content, remove metadata, protect ownership and survive replacement', {skip: process.env.RUN_MYSQL_TESTS !== '1'}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool();
  const server = createApp({pool, secret: randomUUID() + randomUUID()}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const users = [];
  const recipes = [];
  async function request(path, method = 'GET', body, cookie, type) {
    return fetch(base + path, {method, headers: {Origin: 'http://127.0.0.1:5173', ...(cookie ? {Cookie: cookie} : {}),
      ...(body ? {'Content-Type': type || 'application/json'} : {})},
      ...(body ? {body: Buffer.isBuffer(body) ? body : JSON.stringify(body)} : {})});
  }
  async function account() {
    const username = 'photo_' + randomUUID().slice(0, 12);
    const response = await request('/auth/register', 'POST', {username, displayName: 'Photo cook', email: username + '@example.test', password: 'temporary photo test password'});
    const user = (await response.json()).data;
    users.push(user.id);
    return {...user, cookie: (await verifyTestSignup(pool, username + '@example.test', base)).cookie};
  }
  const image = await sharp({create: {width: 1000, height: 700, channels: 3, background: '#618d42'}}).withMetadata().jpeg().toBuffer();
  const body = {title: 'Temporary photo dish', description: 'A recipe for verifying photo uploads.', note: '', image: null,
    category: 'Vegetables', time: 20, cost: 80, servings: 2, ingredients: [{name: 'egg', quantity: '2 pieces'}], steps: [{title: 'Cook', text: 'Cook the eggs thoroughly.'}]};
  try {
    const owner = await account(), other = await account();
    assert.equal((await request('/media', 'POST', image, null, 'image/jpeg')).status, 401);
    const uploaded = await request('/media', 'POST', image, owner.cookie, 'image/jpeg');
    assert.equal(uploaded.status, 201);
    const asset = (await uploaded.json()).data;
    assert.equal(asset.width, 1000);
    const url = '/media/' + asset.id + '/640.webp';
    assert.equal((await request(url)).status, 404);
    const bytes = await (await request(url, 'GET', null, owner.cookie)).arrayBuffer();
    const meta = await sharp(Buffer.from(bytes)).metadata();
    assert.equal(meta.width, 640);
    assert.equal(meta.exif, undefined);
    assert.equal(meta.icc, undefined);
    for (const [buffer, type, status] of [
      [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'image/png', 400],
      [Buffer.from('broken'), 'image/jpeg', 400],
      [image, 'image/webp', 400],
      [Buffer.alloc(8 * 1024 * 1024 + 1), 'image/jpeg', 413],
    ]) assert.equal((await request('/media', 'POST', buffer, owner.cookie, type)).status, status);
    assert.equal((await request('/recipes', 'POST', {...body, image: asset.id}, other.cookie)).status, 403);
    const create = await request('/recipes', 'POST', {...body, image: asset.id, imageAlt: 'Green egg dish on a plate.'}, owner.cookie);
    assert.equal(create.status, 201);
    const recipe = (await create.json()).data;
    recipes.push(recipe.id);
    assert.deepEqual(recipe.photo.widths, [320, 640, 1000]);
    assert.equal(recipe.imageAlt, 'Green egg dish on a plate.');
    assert.equal((await request(url)).status, 200);
    assert.equal((await request('/media/' + asset.id, 'DELETE', null, owner.cookie)).status, 409);
    assert.equal((await request('/media/' + asset.id, 'DELETE', null, other.cookie)).status, 403);
    const second = await request('/recipes', 'POST', {...body, image: asset.id}, owner.cookie);
    const secondRecipe = (await second.json()).data;
    recipes.push(secondRecipe.id);
    assert.equal((await request('/recipes/' + recipe.id, 'PUT', {...body, image: null}, owner.cookie)).status, 200);
    assert.equal((await request('/media/' + asset.id, 'DELETE', null, owner.cookie)).status, 409);
    await request('/recipes/' + secondRecipe.id, 'DELETE', null, owner.cookie);
    assert.equal((await request(url)).status, 404);
    assert.equal((await request('/media/' + asset.id, 'DELETE', null, owner.cookie)).status, 200);
    assert.equal((await request('/recipes/' + recipe.id, 'PUT', {...body, image: asset.id}, owner.cookie)).status, 400);
    const [[row]] = await pool.execute('SELECT image_key,media_asset_id FROM recipes WHERE id=?', [recipe.id]);
    assert.equal(row.image_key, null);
    assert.equal(row.media_asset_id, null);
  } finally {
    for (const id of recipes) await pool.execute('DELETE FROM recipes WHERE id=?', [id]);
    for (const id of users) await pool.execute('DELETE FROM users WHERE id=?', [id]);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
});

