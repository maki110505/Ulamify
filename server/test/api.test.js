import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { createStore, serializeRecipe } from '../src/data/store.js';

async function fixture(t) {
  const store = createStore(); const server = createApp({store, secret: 'test-secret-only-not-used-for-real-sessions'}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {server.closeAllConnections(); server.close(resolve);}));
  const url = `http://127.0.0.1:${server.address().port}/api`;
  const request = async (path, {method = 'GET', body, cookie, origin = 'http://127.0.0.1:5173', raw} = {}) => {
    const response = await fetch(url + path, {method, headers: {...(method !== 'GET' ? {Origin: origin} : {}), ...(body || raw ? {'Content-Type': 'application/json'} : {}), ...(cookie ? {Cookie: cookie} : {})}, ...(body || raw ? {body: raw || JSON.stringify(body)} : {})});
    return {response, json: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0]};
  };
  const register = async email => request('/auth/register', {method: 'POST', body: {displayName: 'Test Cook', email, password: 'a memorable kitchen password'}});
  return {request, register, store};
}
const recipeBody = {title: 'My kitchen adobo', description: 'Our everyday family recipe with garlic and vinegar.', image: 'adobo', time: 35, cost: 150, servings: 4, ingredients: [{name: 'chicken', quantity: '1 kg'}, {name: 'bawang', quantity: '6 cloves'}], steps: [{title: 'Simmer gently', text: 'Cook the chicken until tender and cooked through.'}]};

test('health, matching, filters, validation and safe API errors', async t => {
  const {request} = await fixture(t);
  assert.equal((await request('/health')).json.data.status, 'ok');
  const result = await request('/recipes?ingredients=manok,bawang,toyo,suka,bay%20leaves,paminta');
  assert.equal(result.json.data[0].id, 'chicken-adobo');
  assert.equal(result.json.data[0].match.matchPercentage, 100);
  const budget = await request('/recipes?maxCost=100');
  assert.deepEqual(budget.json.data.map(r => r.id), ['tortang-talong']);
  assert.equal((await request('/recipes?maxTime=-1')).response.status, 400);
  assert.equal((await request('/recipes/does-not-exist')).response.status, 404);
  const unknown = await request('/missing'); assert.equal(unknown.response.status, 404); assert.equal(unknown.json.error.stack, undefined);
  assert.equal((await request('/recipes?ingredients=not-in-any-recipe')).json.data.length, 0);
});
test('origin checks, session rotation, ownership, favorites, reviews and logout', async t => {
  const {request, register, store} = await fixture(t);
  assert.equal((await request('/auth/register', {method: 'POST', origin: 'https://untrusted.example', body: {}})).response.status, 403);
  assert.equal((await request('/recipes', {method: 'POST', body: recipeBody})).response.status, 401);
  assert.equal((await request('/auth/register', {method: 'POST', raw: '{broken'})).response.status, 400);
  const a = await register('cook-a@example.test'); const b = await register('cook-b@example.test');
  assert.equal(a.response.status, 201); assert.match(a.response.headers.get('set-cookie'), /HttpOnly/i); assert.match(a.response.headers.get('set-cookie'), /SameSite=Lax/i);
  assert.equal(a.json.data.passwordHash, undefined); assert.notEqual(store.users.find(u => u.email === 'cook-a@example.test').passwordHash, 'a memorable kitchen password');
  assert.equal((await request('/auth/me', {cookie: a.cookie})).json.data.id, a.json.data.id);
  const created = await request('/recipes', {method: 'POST', cookie: a.cookie, body: recipeBody});
  assert.equal(created.response.status, 201); assert.equal(created.json.data.ingredients[1].name, 'garlic');
  const id = created.json.data.id;
  assert.equal((await request(`/recipes/${id}`, {method: 'DELETE', cookie: b.cookie})).response.status, 403);
  assert.equal((await request(`/recipes/${id}`, {method: 'PUT', cookie: b.cookie, body: recipeBody})).response.status, 403);
  assert.equal((await request(`/recipes/${id}`, {method: 'PUT', cookie: a.cookie, body: {...recipeBody, title: 'Updated family adobo'}})).json.data.title, 'Updated family adobo');
  await request(`/favorites/${id}`, {method: 'POST', cookie: b.cookie});
  await request(`/favorites/${id}`, {method: 'POST', cookie: b.cookie});
  assert.equal((await request('/favorites', {cookie: b.cookie})).json.data.length, 1);
  assert.equal((await request(`/recipes/${id}/reviews`, {method: 'POST', cookie: b.cookie, body: {rating: 6, text: 'A very good dish'}})).response.status, 400);
  assert.equal((await request(`/recipes/${id}/reviews`, {method: 'POST', cookie: b.cookie, body: {rating: 5, text: 'A very good dish'}})).response.status, 201);
  assert.equal((await request(`/recipes/${id}/reviews`, {method: 'POST', cookie: b.cookie, body: {rating: 5, text: 'Another review'}})).response.status, 409);
  assert.equal((await request(`/recipes/${id}`, {method: 'DELETE', cookie: a.cookie})).response.status, 200);
  assert.equal((await request('/favorites', {cookie: b.cookie})).json.data.length, 0);
  assert.equal((await request(`/recipes/${id}`)).response.status, 404);
  const loggedIn = await request('/auth/login', {method: 'POST', cookie: a.cookie, body: {email: 'cook-a@example.test', password: 'a memorable kitchen password'}});
  assert.equal(loggedIn.response.status, 200); assert.notEqual(loggedIn.cookie, a.cookie);
  await request('/auth/logout', {method: 'POST', cookie: loggedIn.cookie});
  assert.equal((await request('/auth/me', {cookie: loggedIn.cookie})).json.data, null);
  assert.equal((await request('/my/recipes', {cookie: loggedIn.cookie})).response.status, 401);
});
test('Trusted status uses the unrounded average and a minimum of five ratings', () => {
  const store = createStore(); const recipe = {...store.recipes[0], id: 'threshold', ratingTotal: 19.9, ratingCount: 5};
  assert.equal(serializeRecipe(recipe, store).trusted, false);
  assert.equal(serializeRecipe({...recipe, ratingTotal: 20}, store).trusted, true);
  assert.equal(serializeRecipe({...recipe, ratingTotal: 20, ratingCount: 4}, store).trusted, false);
});
