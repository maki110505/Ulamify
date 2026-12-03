import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import {createPool} from '../src/db/pool.js';
import {createMysqlStore} from '../src/data/mysql-store.js';
import {createTestApp as createApp, verifyTestSignup} from './helpers/email-app.js';

test('signup setup persists private drafts, applies only completed preferences, and protects revisions and legacy accounts', {skip: process.env.RUN_MYSQL_TESTS !== '1'}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool(); const store = createMysqlStore(pool); const ids = [];
  const server = createApp({pool, secret: 'preferences-test-secret-at-least-thirty-two-characters'}).listen(0, '127.0.0.1');
  await once(server, 'listening'); const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const origin = 'http://127.0.0.1:5000';
  const request = async (path, method = 'GET', body, cookie = '') => {
    const response = await fetch(base + path, {method, headers: {Origin: origin, Cookie: cookie, ...(body ? {'Content-Type': 'application/json'} : {})}, ...(body ? {body: JSON.stringify(body)} : {})});
    return {status: response.status, data: (await response.json()).data, cookie: response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')};
  };
  const empty = {goals: [], maxCost: null, maxTime: null, categories: [], pantry: []};
  try {
    assert.equal((await request('/my/preferences')).status, 401);
    const key = randomUUID().slice(0, 12); const password = 'temporary cooking preference password';
    const registered = await request('/auth/register', 'POST', {username: 'setup_' + key, displayName: 'Setup fixture cook', email: key + '@example.test', password});
    assert.equal(registered.status, 201); ids.push(registered.data.id); const cookie = (await verifyTestSignup(pool, key + '@example.test', base)).cookie;
    let state = (await request('/my/preferences', 'GET', null, cookie)).data;
    assert.equal(state.eligible, true); assert.equal(state.status, 'pending'); assert.equal(state.step, 1);
    const legacy = await store.createUser({username: 'legacy_' + key, displayName: 'Legacy fixture', email: 'legacy_' + key + '@example.test'}, await bcrypt.hash(password, 12));
    ids.push(legacy.id);
    const login = await request('/auth/login', 'POST', {email: legacy.email, password});
    const old = (await request('/my/preferences', 'GET', null, login.cookie)).data;
    assert.equal(old.status, 'unconfigured'); assert.equal(old.eligible, false);
    const recipe = await store.saveRecipe({title: 'Preference fixture', description: 'Temporary setup recommendation fixture.', category: 'Chicken', note: '', image: null, cost: 90, time: 20, servings: 2,
      ingredients: [{name: 'chicken', quantity: '500 g'}], steps: [{title: 'Cook', text: 'Cook the chicken thoroughly.'}]}, legacy.id);
    const choices = {...empty, goals: ['ingredients', 'budget', 'share'], maxCost: 100, maxTime: 30, categories: ['Chicken'], pantry: ['manok']};
    state = (await request('/my/preferences', 'PUT', {action: 'draft', revision: 0, step: 4, choices}, cookie)).data;
    assert.equal(state.status, 'pending'); assert.equal(state.step, 4); assert.deepEqual(state.preferences, empty);
    assert.deepEqual(state.draft.pantry, ['chicken']);
    assert.equal((await request('/my/preferences', 'PUT', {action: 'complete', revision: 0, step: 5, choices}, cookie)).status, 409);
    assert.equal((await request('/my/preferences', 'PUT', {action: 'draft', revision: 1, step: 4, choices, userId: legacy.id}, cookie)).status, 400);
    assert.equal((await request('/my/preferences', 'PUT', {action: 'draft', revision: 1, step: 4, choices: {...choices, pantry: ['not_a_database_ingredient']}}, cookie)).status, 400);
    state = (await request('/my/preferences', 'PUT', {action: 'complete', revision: 1, step: 5, choices}, cookie)).data;
    assert.equal(state.status, 'completed'); assert.deepEqual(state.preferences.pantry, ['chicken']);
    assert.equal((await request('/my/preferences', 'GET', null, login.cookie)).data.status, 'unconfigured');
    const publicProfile = (await request('/users/' + ids[0] + '?profile=1')).data;
    assert.equal('preferences' in publicProfile, false); assert.equal('draft' in publicProfile, false);
    const query = new URLSearchParams({authorId: legacy.id, categories: JSON.stringify(state.preferences.categories), maxCost: '100', maxTime: '30', ingredients: state.preferences.pantry.join(',')});
    const matches = (await request('/recipe-summaries?' + query)).data;
    assert.equal(matches.items[0].id, recipe); assert.equal(matches.items[0].match.matchPercentage, 100);
    state = (await request('/my/preferences', 'PUT', {action: 'draft', revision: 2, step: 2, choices: {...empty, goals: ['discover']}}, cookie)).data;
    assert.deepEqual(state.preferences.goals, choices.goals); assert.deepEqual(state.draft.goals, ['discover']);
    assert.equal((await request('/my/preferences', 'PUT', {action: 'skip', revision: 3, step: 2, choices: empty}, cookie)).status, 409);
    const manual = (await request('/my/preferences', 'PUT', {action: 'complete', revision: 0, step: 5, choices: empty}, login.cookie)).data;
    assert.equal(manual.eligible, false); assert.equal(manual.status, 'completed');
  } finally {
    for (const id of ids) {await pool.execute('DELETE FROM recipes WHERE author_id=?', [id]); await pool.execute('DELETE FROM users WHERE id=?', [id]);}
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); await pool.end();
  }
});
