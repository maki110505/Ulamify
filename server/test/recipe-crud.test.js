import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import { createPool } from '../src/db/pool.js';
import {createTestApp as createApp, verifyTestSignup} from './helpers/email-app.js';

test('MySQL recipe CRUD enforces ownership, preserves complete edits and permits admin deletion', {
  skip: process.env.RUN_MYSQL_TESTS !== '1',
}, async () => {
  dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
  const pool = createPool();
  const server = createApp({pool, secret: 'recipe-crud-test-secret-at-least-32-characters'}).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const accounts = [];
  let recipeId;
  let reportId;
  async function request(path, method = 'GET', body, cookie) {
    const res = await fetch(base + path, {method, headers: {
      Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json',
      ...(cookie ? {Cookie: cookie} : {}),
    }, ...(body ? {body: JSON.stringify(body)} : {})});
    return {status: res.status, json: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0]};
  }
  async function account() {
    const username = 'crud_' + randomUUID().slice(0, 18);
    const email = username + '@example.test';
    accounts.push({email});
    const result = await request('/auth/register', 'POST', {username, email,
      displayName: 'CRUD Cook', password: 'a temporary kitchen password'});
    assert.equal(result.status, 201);
    result.cookie = (await verifyTestSignup(pool, email, base)).cookie;
    return {...result.json.data, cookie: result.cookie};
  }
  const body = {title: 'CRUD test dish', description: 'A temporary recipe for verifying recipe ownership.',
    note: 'A kitchen note.', regionalVariation: 'Our family version from Batangas.',
    servingSuggestion: 'Serve with warm rice.', image: 'adobo', category: 'Chicken', cost: 125.50,
    time: 25, servings: 3, ingredients: [{name: 'chicken', quantity: '½ kg'}, {name: 'bawang', quantity: '6 cloves, crushed'}],
    steps: [{title: 'Prepare', text: 'Prepare the ingredients.'}, {title: 'Cook', text: 'Cook the chicken thoroughly.'}]};
  try {
    const owner = await account();
    const other = await account();
    const created = await request('/recipes', 'POST', {...body, authorId: other.id}, owner.cookie);
    assert.equal(created.status, 201);
    recipeId = created.json.data.id;
    assert.equal(created.json.data.authorId, owner.id);
    assert.equal(created.json.data.author.username, owner.username);
    assert.equal(created.json.data.cost, 125.50);
    assert.equal(created.json.data.regionalVariation, body.regionalVariation);
    assert.equal(created.json.data.servingSuggestion, body.servingSuggestion);
    assert.equal((await request('/recipes/' + recipeId, 'PUT', {...body, regionalVariation: 'x'.repeat(501)}, owner.cookie)).status, 400);
    assert.equal(created.json.data.ingredients[1].quantity, '6 cloves, crushed');
    const translation = {language: 'fil', title: 'Ulam na pansubok', description: 'Isang pansamantalang recipe.', note: '', regionalVariation: '', servingSuggestion: '', steps: [{title: 'Ihanda', text: 'Ihanda ang mga sangkap.'}, {title: 'Lutuin', text: 'Lutuin nang maigi ang manok.'}]};
    const translated = await request('/recipes/' + recipeId, 'PUT', {...body, originalLanguage: 'en', translation}, owner.cookie);
    assert.equal(translated.status, 200);
    assert.equal(translated.json.data.translation.title, translation.title);
    assert.equal(translated.json.data.translation.needsReview, false);
    assert.equal((await request('/recipes/' + recipeId, 'PUT', {...body, originalLanguage: 'fil', translation}, owner.cookie)).status, 400);
    assert.equal((await request('/recipes/' + recipeId, 'PUT', {...body, translation: {...translation, steps: []}}, owner.cookie)).status, 400);
    const originalEdit = await request('/recipes/' + recipeId, 'PUT', {...body, title: 'Changed original'}, owner.cookie);
    assert.equal(originalEdit.json.data.translation.needsReview, true);
    assert.equal((await request('/recipes/' + recipeId, 'PUT', {...body, originalLanguage: 'en', translation}, other.cookie)).status, 403);
    const clearedTranslation = await request('/recipes/' + recipeId, 'PUT', {...body, translation: null}, owner.cookie);
    assert.equal(clearedTranslation.status, 200);
    assert.equal(clearedTranslation.json.data.translation, undefined);
    assert.equal(clearedTranslation.json.data.originalLanguage, 'en');
    const filipinoOriginal = await request('/recipes/' + recipeId, 'PUT', {...body, originalLanguage: 'fil', translation: null}, owner.cookie);
    assert.equal(filipinoOriginal.json.data.originalLanguage, 'fil');
    assert.equal(filipinoOriginal.json.data.translation, undefined);
    assert.equal((await request('/recipes/' + recipeId, 'PUT', body, owner.cookie)).json.data.originalLanguage, 'fil');
    const englishOriginal = await request('/recipes/' + recipeId, 'PUT', {...body, originalLanguage: 'en', translation: null}, owner.cookie);
    assert.equal(englishOriginal.json.data.originalLanguage, 'en');
    assert.equal(englishOriginal.json.data.translation, undefined);
    assert.equal((await request('/recipes/' + recipeId, 'PUT', body, owner.cookie)).json.data.originalLanguage, 'en');
    const withLinks = {...body, steps: [
      {...body.steps[0], ingredients: [{index: 1, quantity: '3 cloves'}]},
      {...body.steps[1], ingredients: [{index: 0}, {index: 1, quantity: 'Remaining 3 cloves'}]},
    ]};
    const linked = await request('/recipes/' + recipeId, 'PUT', withLinks, owner.cookie);
    assert.equal(linked.status, 200);
    assert.deepEqual(linked.json.data.steps, withLinks.steps);
    assert.deepEqual((await request('/recipes/' + recipeId)).json.data.steps, withLinks.steps);
    for (const ingredients of [[{index: 2}], [{index: -1}], [{index: 0}, {index: 0}], [{index: 0, quantity: 'x'.repeat(101)}]]) {
      assert.equal((await request('/recipes/' + recipeId, 'PUT', {...body, steps: [{...body.steps[0], ingredients}]}, owner.cookie)).status, 400);
      assert.deepEqual((await request('/recipes/' + recipeId)).json.data.steps, withLinks.steps);
    }
    assert.equal((await request('/recipes/' + recipeId, 'PUT', body, other.cookie)).status, 403);
    assert.equal((await request('/recipes/' + recipeId, 'DELETE', null, other.cookie)).status, 403);
    assert.equal((await request('/my/recipes', 'GET', null, other.cookie)).json.data.length, 0);
    const edited = {...body, title: 'Edited CRUD dish', category: 'Vegetables', image: null,
      ingredients: [{name: 'talong', quantity: '2 pieces'}], steps: [{title: 'Grill', text: 'Grill until tender.'}]};
    const updated = await request('/recipes/' + recipeId, 'PUT', edited, owner.cookie);
    assert.equal(updated.status, 200);
    assert.equal(updated.json.data.category, 'Vegetables');
    assert.equal(updated.json.data.image, null);
    assert.deepEqual(updated.json.data.ingredients, edited.ingredients);
    assert.deepEqual(updated.json.data.steps, edited.steps);
    const [[linksAfterEdit]] = await pool.execute('SELECT COUNT(*) AS count FROM recipe_step_ingredients WHERE recipe_id=?', [recipeId]);
    assert.equal(linksAfterEdit.count, 0);
    const {regionalVariation, servingSuggestion, ...legacyInput} = edited;
    const legacyEdit = await request('/recipes/' + recipeId, 'PUT', legacyInput, owner.cookie);
    assert.equal(legacyEdit.json.data.regionalVariation, regionalVariation);
    assert.equal(legacyEdit.json.data.servingSuggestion, servingSuggestion);
    const cleared = await request('/recipes/' + recipeId, 'PUT', {...edited, regionalVariation: '', servingSuggestion: ''}, owner.cookie);
    assert.equal(cleared.json.data.regionalVariation, '');
    assert.equal(cleared.json.data.servingSuggestion, '');
    await request('/recipes/' + recipeId, 'PUT', edited, owner.cookie);
    // Admin status is read afresh from MySQL for the existing session.
    await pool.execute("UPDATE users SET role='admin' WHERE id=?", [other.id]);
    assert.equal((await request('/recipes/' + recipeId, 'PUT', body, other.cookie)).status, 403);
    await request('/favorites/' + recipeId, 'POST', {}, other.cookie);
    await request('/recipes/' + recipeId + '/reviews', 'POST', {rating: 4, text: 'A temporary review.'}, other.cookie);
    const report = await request('/recipes/' + recipeId + '/reports', 'POST', {reason: 'Other'}, other.cookie);
    assert.equal(report.status, 201);
    reportId = report.json.data.id;
    assert.equal((await request('/recipes/' + recipeId, 'DELETE', null, other.cookie)).status, 200);
    assert.equal((await request('/recipes/' + recipeId)).status, 404);
    assert.equal((await request('/recipes/' + recipeId, 'DELETE', null, owner.cookie)).status, 404);
    for (const table of ['recipe_ingredients', 'recipe_steps', 'reviews', 'favorites']) {
      const [[row]] = await pool.execute('SELECT COUNT(*) AS count FROM ' + table + ' WHERE recipe_id=?', [recipeId]);
      assert.equal(row.count, 0);
    }
    const [[savedReport]] = await pool.execute('SELECT target_id,recipe_id,target_excerpt FROM reports WHERE id=?', [reportId]);
    assert.equal(savedReport.target_id, recipeId);
    assert.equal(savedReport.recipe_id, null);
    assert.ok(savedReport.target_excerpt.startsWith(edited.title));
    assert.ok(savedReport.target_excerpt.includes(edited.regionalVariation));
    assert.ok(savedReport.target_excerpt.includes(edited.servingSuggestion));
    assert.ok(savedReport.target_excerpt.includes(edited.note));
  } finally {
    if (recipeId) await pool.execute('DELETE FROM moderation_decisions WHERE target_id=?', [recipeId]);
    if (reportId) await pool.execute('DELETE FROM reports WHERE id=?', [reportId]);
    if (recipeId) await pool.execute('DELETE FROM recipes WHERE id=?', [recipeId]);
    for (const {email} of accounts) await pool.execute('DELETE FROM users WHERE email=?', [email]);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
});
