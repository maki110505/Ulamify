import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import dotenv from 'dotenv';
import { createPool } from '../src/db/pool.js';
import {createTestApp as createApp, verifyTestSignup} from './helpers/email-app.js';

test('reviews enforce ownership and uniqueness and compute Trusted before display rounding', {
  skip: process.env.RUN_MYSQL_TESTS !== '1',
}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool();
  const server = createApp({pool, secret: 'review-test-secret-at-least-32-characters'}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const emails = [];
  const fixtures = [];
  let recipeId;
  async function request(path, method = 'GET', body, cookie) {
    const res = await fetch(base + path, {method, headers: {
      Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json',
      ...(cookie ? {Cookie: cookie} : {}),
    }, ...(body ? {body: JSON.stringify(body)} : {})});
    return {status: res.status, data: (await res.json()).data, cookie: res.headers.get('set-cookie')?.split(';')[0]};
  }
  async function account() {
    const username = 'review_' + randomUUID().slice(0, 16);
    const email = username + '@example.test';
    emails.push(email);
    const result = await request('/auth/register', 'POST', {username, email, displayName: 'Review Cook', password: 'temporary review test password'});
    assert.equal(result.status, 201);
    result.cookie = (await verifyTestSignup(pool, email, base)).cookie;
    return {...result.data, cookie: result.cookie};
  }
  const read = async () => (await request('/recipes/' + recipeId)).data;
  const review = {rating: 4, text: 'A helpful temporary review.'};
  try {
    const owner = await account();
    const reviewer = await account();
    const other = await account();
    const created = await request('/recipes', 'POST', {title: 'Review test recipe', description: 'A temporary recipe for review tests.',
      image: 'adobo', time: 20, cost: 100, servings: 2, ingredients: [{name: 'egg', quantity: '2 pieces'}],
      steps: [{title: 'Cook', text: 'Cook until the eggs are fully set.'}]}, owner.cookie);
    assert.equal(created.status, 201);
    recipeId = created.data.id;
    const path = '/recipes/' + recipeId + '/reviews';
    assert.equal((await request(path, 'POST', review)).status, 401);
    assert.equal((await request(path, 'POST', review, owner.cookie)).status, 403);
    assert.equal((await request(path, 'POST', {...review, rating: 6}, reviewer.cookie)).status, 400);
    assert.equal((await request(path, 'POST', {...review, rating: 4.5}, reviewer.cookie)).status, 400);
    const concurrent = await Promise.all([request(path, 'POST', review, reviewer.cookie), request(path, 'POST', review, reviewer.cookie)]);
    assert.deepEqual(concurrent.map(r => r.status).sort(), [201, 409]);
    const id = concurrent.find(r => r.status === 201).data.id;
    assert.equal((await request('/reviews/' + id, 'PUT', review, other.cookie)).status, 403);
    assert.equal((await request('/reviews/' + id, 'DELETE', null, owner.cookie)).status, 403);
    assert.equal((await request('/reviews/' + id, 'PUT', review, reviewer.cookie)).status, 200);
    assert.equal((await read()).trusted, false);
    // Attribution-only fixture users let us test exact integer totals quickly.
    // They and their reviews belong solely to this temporary recipe.
    for (let index = 0; index < 24; index++) {
      const fixture = randomUUID();
      fixtures.push(fixture);
      await pool.execute('INSERT INTO users(id,username,display_name) VALUES(?,?,?)', [fixture, fixture, 'Rating fixture']);
      await pool.execute('INSERT INTO reviews(id,recipe_id,user_id,rating,body) VALUES(?,?,?,?,?)', [randomUUID(), recipeId, fixture, 4, 'Temporary rating fixture.']);
      if (index === 2) assert.equal((await read()).trusted, false); // Four reviews.
      if (index === 3) assert.equal((await read()).trusted, true); // Five at 4.0.
    }
    await request('/reviews/' + id, 'PUT', {...review, rating: 3}, reviewer.cookie);
    const borderline = await read();
    assert.equal(borderline.ratingCount, 25);
    assert.equal(borderline.averageRating, 3.96);
    assert.equal(borderline.rating, 4);
    assert.equal(borderline.trusted, false);
    await request('/reviews/' + id, 'PUT', review, reviewer.cookie);
    assert.equal((await read()).trusted, true);
    assert.equal((await request('/reviews/' + id, 'DELETE', null, reviewer.cookie)).status, 200);
    assert.equal((await read()).ratingCount, 24);
    const again = await request(path, 'POST', review, reviewer.cookie);
    assert.equal(again.status, 201);
    await pool.execute("UPDATE users SET role='admin' WHERE id=?", [other.id]);
    assert.equal((await request('/reviews/' + again.data.id, 'PUT', review, other.cookie)).status, 403);
    assert.equal((await request('/reviews/' + again.data.id, 'DELETE', null, other.cookie)).status, 200);
    assert.equal((await request('/reviews/' + again.data.id, 'DELETE', null, reviewer.cookie)).status, 404);
    const placeholders = fixtures.slice(5).map(() => '?').join(',');
    await pool.execute('DELETE FROM reviews WHERE recipe_id=? AND user_id IN (' + placeholders + ')', [recipeId, ...fixtures.slice(5)]);
    const five = await read();
    assert.equal(five.ratingCount, 5);
    assert.equal(five.trusted, true);
    await request('/reviews/' + five.reviews[0].id, 'DELETE', null, other.cookie);
    assert.equal((await read()).ratingCount, 4);
    assert.equal((await read()).trusted, false);
  } finally {
    for (const email of emails) await pool.execute('DELETE FROM moderation_decisions WHERE moderator_id=(SELECT id FROM users WHERE email=?)', [email]);
    if (recipeId) await pool.execute('DELETE FROM recipes WHERE id=?', [recipeId]);
    for (const id of fixtures) await pool.execute('DELETE FROM users WHERE id=?', [id]);
    for (const email of emails) await pool.execute('DELETE FROM users WHERE email=?', [email]);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
});
