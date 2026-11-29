import {recipePage, unconfiguredPreferences} from './recipe-page';
import {test, expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import {createPool} from '../../server/src/db/pool.js';
import {createMysqlStore} from '../../server/src/data/mysql-store.js';
import {createSavedCollections} from '../../server/src/data/saved-collections.js';
import {waitForApiQuota} from './api-quota';

test('members organize saved recipes, rename and delete collections, and keep favorites across reloads', async ({page}, testInfo) => {
  test.setTimeout(90000); await waitForApiQuota(page);
  dotenv.config({path: new URL('../../server/.env', import.meta.url), quiet: true});
  const pool = createPool(); const store = createMysqlStore(pool); const collections = createSavedCollections(store);
  const username = 'shelf_browser_' + randomUUID().slice(0, 10); const password = randomUUID() + ' collection';
  const user = await store.createUser({username, displayName: 'Shelf browser cook', email: username + '@example.test'}, await bcrypt.hash(password, 12));
  try {
    const input = {description: 'Temporary dishes for saved collections.', note: '', image: null, category: 'Vegetables', cost: 50, time: 10, servings: 2,
      ingredients: [{name: 'egg', quantity: '2 pieces'}], steps: [{title: 'Cook', text: 'Cook the eggs completely.'}]};
    const first = await store.saveRecipe({...input, title: 'Shelf dish one'}, user.id);
    const second = await store.saveRecipe({...input, title: 'Shelf dish two'}, user.id);
    await collections.favorite(user.id, first, true); await collections.favorite(user.id, second, true);
    await page.goto('/login'); await page.getByLabel('Email address').fill(user.email); await page.getByLabel('Password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Log in →'}).click(); await expect(page).toHaveURL(/my-recipes/);
    await page.goto('/saved');
    const navigation = page.getByRole('navigation', {name: 'Saved recipe collections'});
    const results = page.getByRole('region', {name: 'All saved recipes'});
    await expect(results.locator('.recipe-row')).toHaveCount(2);
    async function create(name) {
      await page.getByRole('button', {name: '+ New collection', exact: true}).click();
      await page.getByLabel('Collection name', {exact: true}).fill(name);
      await page.getByRole('button', {name: 'Create collection', exact: true}).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('heading', {name, exact: true})).toBeFocused();
    }
    await create('Try this week');
    await expect(page.getByRole('heading', {name: 'Nothing in this collection yet.'})).toBeVisible();
    await create('Family favorites');
    await navigation.getByRole('button', {name: /^All saved recipes/}).click();
    await page.getByRole('button', {name: 'Organize Shelf dish one', exact: true}).click();
    await page.getByRole('checkbox', {name: 'Try this week', exact: true}).check();
    await page.getByRole('checkbox', {name: 'Family favorites', exact: true}).check();
    await page.getByRole('button', {name: 'Save collections', exact: true}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(navigation.getByRole('button', {name: 'Try this week 1', exact: true})).toBeVisible();
    await navigation.getByRole('button', {name: /^Try this week/}).click();
    await expect(page.getByRole('region', {name: 'Try this week'}).locator('.recipe-row')).toHaveCount(1);
    await page.getByRole('button', {name: 'Rename collection', exact: true}).click();
    await page.getByLabel('Collection name', {exact: true}).fill('Family favorites');
    await page.getByRole('button', {name: 'Save name', exact: true}).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('already have a collection');
    await expect(page.getByLabel('Collection name', {exact: true})).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Collection name', {exact: true})).toHaveValue('Family favorites');
    await page.getByLabel('Collection name', {exact: true}).fill('Weeknight dinners');
    await page.getByRole('button', {name: 'Save name', exact: true}).click();
    await expect(page.getByRole('heading', {name: 'Weeknight dinners', exact: true})).toBeFocused();
    await page.reload();
    await expect(page.getByRole('heading', {name: 'Weeknight dinners', exact: true})).toBeVisible();
    await expect(page.getByRole('heading', {name: 'Shelf dish one', exact: true})).toBeVisible();
    await page.screenshot({scale: 'css', path: 'test-results/saved-collections-' + testInfo.project.name + '.png', fullPage: true});
    await page.setViewportSize({width: 320, height: 800});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', {name: 'Delete collection', exact: true}).click();
    await page.getByRole('dialog').getByRole('button', {name: 'Delete collection', exact: true}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(results.locator('.recipe-row')).toHaveCount(2);
    await expect(navigation.getByRole('button', {name: /^Weeknight dinners/})).toHaveCount(0);
    await page.getByRole('button', {name: 'Organize Shelf dish one', exact: true}).click();
    await expect(page.getByRole('checkbox', {name: 'Family favorites', exact: true})).toBeChecked();
    await page.getByRole('checkbox', {name: 'Family favorites', exact: true}).uncheck();
    await page.getByRole('button', {name: 'Save collections', exact: true}).click();
    await expect(navigation.getByRole('button', {name: 'Family favorites 0', exact: true})).toBeVisible();
    await page.getByRole('button', {name: 'Organize Shelf dish one', exact: true}).click();
    await page.getByRole('checkbox', {name: 'Family favorites', exact: true}).check();
    await page.getByRole('button', {name: 'Save collections', exact: true}).click();
    const dish = page.locator('.recipe-row').filter({has: page.getByRole('heading', {name: 'Shelf dish one', exact: true})});
    await dish.getByRole('button', {name: 'Remove from saved', exact: true}).click();
    await expect(results.locator('.recipe-row')).toHaveCount(1);
    await expect(navigation.getByRole('button', {name: 'Family favorites 0', exact: true})).toBeVisible();
    await page.reload();
    await expect(results.locator('.recipe-row')).toHaveCount(1);
    await page.goto('/saved?collection=' + randomUUID());
    await expect(page.getByRole('heading', {name: 'This collection is no longer available.'})).toBeVisible();
    await page.getByRole('button', {name: 'Show all saved recipes', exact: true}).click();
    await expect(results.locator('.recipe-row')).toHaveCount(1);
  } finally {
    await pool.execute('DELETE FROM recipes WHERE author_id=?', [user.id]); await pool.execute('DELETE FROM users WHERE id=?', [user.id]); await pool.end();
  }
});

test('collection failure preserves saved recipes, supports retry, and private names clear on logout', async ({page}) => {
  test.setTimeout(90000);
  await waitForApiQuota(page); let member = true; let failed = true;
  const id = randomUUID();
  await page.route('**/api/my/preferences', route => route.fulfill({json: {success: true, data: unconfiguredPreferences}}));
  await page.route('**/api/auth/me', route => route.fulfill({json: {success: true, data: member ? {id: 'member', displayName: 'Member', role: 'user'} : null}}));
  await page.route('**/api/favorite-ids', route => route.fulfill({json: {success: true, data: []}}));
  await page.route('**/api/recipe-summaries?*', route => route.fulfill({json: {success: true, data: recipePage(route, [])}}));
  await page.route('**/api/my/collections', route => failed ? route.fulfill({status: 503, json: {success: false, error: {message: 'Collections unavailable for this test.'}}}) : route.fulfill({json: {success: true, data: [{id, name: 'Private family meals', recipeIds: [], recipeCount: 0}]}}));
  await page.goto('/saved');
  await expect(page.getByRole('alert')).toContainText('Collections unavailable');
  await expect(page.getByRole('heading', {name: 'Your shelf is ready.'})).toBeVisible();
  failed = false; await page.getByRole('button', {name: 'Try again', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Private family meals 0', exact: true})).toBeVisible();
  member = false; await page.evaluate(() => window.dispatchEvent(new Event('ulamify:unauthorized')));
  await expect(page.getByRole('heading', {name: 'A shelf for your favorites.'})).toBeVisible();
  await expect(page.getByRole('button', {name: /Private family meals/})).toHaveCount(0);
});

test('a late collection save cannot change the page after the member session ends', async ({page}) => {
  test.setTimeout(90000); await waitForApiQuota(page);
  let member = true; let release; const gate = new Promise(resolve => {release = resolve;});
  await page.route('**/api/my/preferences', route => route.fulfill({json: {success: true, data: unconfiguredPreferences}}));
  await page.route('**/api/auth/me', route => route.fulfill({json: {success: true, data: member ? {id: 'member', displayName: 'Member', role: 'user'} : null}}));
  await page.route('**/api/favorite-ids', route => route.fulfill({json: {success: true, data: []}}));
  await page.route('**/api/recipe-summaries?*', route => route.fulfill({json: {success: true, data: recipePage(route, [])}}));
  await page.route('**/api/my/collections', async route => {
    if (route.request().method() !== 'POST') return route.fulfill({json: {success: true, data: []}});
    await gate;
    return route.fulfill({status: 201, json: {success: true, data: {id: randomUUID(), name: 'Late private name', recipeIds: [], recipeCount: 0}}});
  });
  try {
    await page.goto('/saved');
    await page.getByRole('button', {name: '+ New collection', exact: true}).click();
    await page.getByLabel('Collection name', {exact: true}).fill('Late private name');
    const pending = page.waitForRequest(request => request.url().endsWith('/api/my/collections') && request.method() === 'POST');
    await page.getByRole('button', {name: 'Create collection', exact: true}).click(); await pending;
    member = false; await page.evaluate(() => window.dispatchEvent(new Event('ulamify:unauthorized')));
    await expect(page.getByRole('heading', {name: 'A shelf for your favorites.'})).toBeVisible();
    const response = page.waitForResponse(response => response.url().endsWith('/api/my/collections') && response.request().method() === 'POST');
    release(); await response;
    await page.waitForTimeout(100); // Give the late response a chance to reach the unmounted member view.
    await expect(page).toHaveURL(/\/saved$/);
    await expect(page.getByText('Late private name', {exact: true})).toHaveCount(0);
    await expect(page.getByRole('heading', {name: 'A shelf for your favorites.'})).toBeVisible();
  } finally {release();}
});
