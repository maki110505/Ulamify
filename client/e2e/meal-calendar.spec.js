import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import {createPool} from '../../server/src/db/pool.js';
import {createMysqlStore} from '../../server/src/data/mysql-store.js';
import {waitForApiQuota} from './api-quota';

test.use({bypassCSP: true, reducedMotion: 'reduce'});
test('a failed removal restores the dish and a later retry supports undo', async ({page}) => {
  let fail = true;
  const entry = {id: '00000000-0000-4000-8000-000000000001', date: '2027-02-01', slot: 'lunch', revision: 1, recipeId: 'chicken-adobo', title: 'Chicken adobo',
    recipe: {summary: true, id: 'chicken-adobo', title: 'Chicken adobo', image: null, time: 30, cost: 120, servings: 4}};
  let rows = [entry];
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname.slice(4); const method = route.request().method(); let data;
    if (path === '/auth/me') data = {id: 'calendar-fixture', displayName: 'Calendar cook', role: 'user'};
    else if (path === '/my/preferences') data = {status: 'unconfigured', eligible: false};
    else if (path === '/ingredients/aliases') data = {};
    else if (path.startsWith('/my/meal-plans')) {
      if (method === 'DELETE') {
        if (fail) return route.fulfill({status: 503, json: {success: false, error: {message: 'We couldn’t reach the kitchen. Check your connection and try again.'}}});
        rows = []; data = {date: entry.date, slot: entry.slot, recipeId: entry.recipeId};
      } else if (method === 'POST') {rows = [entry]; data = entry;}
      else data = rows;
    } else data = [];
    return route.fulfill({json: {success: true, data}});
  });
  await page.goto('/calendar?date=2027-02-01');
  const lunch = page.getByRole('article', {name: 'Lunch', exact: true});
  await expect(lunch).toContainText('Chicken adobo');
  await lunch.getByRole('button', {name: 'Remove', exact: true}).click();
  await expect(page.getByRole('alert')).toContainText('Check your connection');
  await expect(lunch).toContainText('Chicken adobo'); await expect(page.getByRole('button', {name: 'Undo removal'})).toHaveCount(0);
  fail = false;
  await lunch.getByRole('button', {name: 'Remove', exact: true}).click();
  await expect(lunch).toContainText('No dish planned'); await page.getByRole('button', {name: 'Undo removal'}).click();
  await expect(lunch).toContainText('Chicken adobo');
  await page.getByLabel('Go to date').fill('2000-01-01');
  await expect(page.locator('.meal-day')).toHaveCount(7);
  await expect(page.locator('#calendar-day-1999-12-27')).toBeDisabled();
  await expect(page.locator('#calendar-day-2000-01-01')).toBeEnabled();
});

test('members schedule from a recipe, choose saved dishes, swap, replace, remove and undo across reloads', async ({page}, info) => {
  test.setTimeout(120000); await waitForApiQuota(page);
  dotenv.config({path: new URL('../../server/.env', import.meta.url), quiet: true}); const pool = createPool(); const store = createMysqlStore(pool);
  const key = randomUUID().slice(0, 12); const password = randomUUID() + ' temporary';
  const user = await store.createUser({username: 'meal_' + key, displayName: 'Meal calendar browser cook', email: key + '@example.test'}, await bcrypt.hash(password, 12));
  const recipes = []; const date = '2027-02-01';
  try {
    for (let i = 0; i < 2; i++) recipes.push(await store.saveRecipe({title: 'Calendar dish ' + i + ' ' + key, description: 'Temporary browser calendar recipe.', category: 'Chicken', image: null, cost: 100 + i, time: 20, servings: 2, note: '', ingredients: [{name: 'chicken', quantity: '500 g'}], steps: [{title: 'Cook', text: 'Cook thoroughly.'}]}, user.id));
    const title = i => 'Calendar dish ' + i + ' ' + key;
    const login = await page.request.post('/api/auth/login', {headers: {Origin: 'http://127.0.0.1:5317'}, data: {email: user.email, password}}); expect(login.ok()).toBe(true);
    await pool.execute('INSERT INTO favorites(user_id,recipe_id) VALUES(?,?)', [user.id, recipes[1]]);
    await page.goto('/recipes/' + recipes[0]);
    await page.getByRole('button', {name: 'Add to calendar', exact: true}).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel('Date', {exact: true}).fill(date); await dialog.getByLabel('Meal slot', {exact: true}).selectOption('lunch');
    await dialog.getByRole('button', {name: 'Schedule dish', exact: true}).click();
    await expect(page.locator('.meal-confirmation')).toContainText('Dish scheduled.');
    await page.getByRole('link', {name: 'View calendar →'}).click();
    const slot = name => page.getByRole('article', {name, exact: true});
    await expect(slot('Lunch')).toContainText(title(0)); await page.reload(); await expect(slot('Lunch')).toContainText(title(0));
    await slot('Dinner').getByRole('button', {name: 'Add a recipe', exact: true}).click();
    dialog = page.getByRole('dialog'); await dialog.getByLabel('Recipe source').selectOption('saved');
    await dialog.getByRole('button', {name: new RegExp(title(1))}).click();
    await dialog.getByRole('button', {name: 'Schedule dish', exact: true}).click(); await expect(slot('Dinner')).toContainText(title(1));
    await page.getByRole('button', {name: 'Dismiss notification'}).click();
    await slot('Lunch').getByRole('button', {name: 'Move or change'}).click();
    dialog = page.getByRole('dialog'); await dialog.getByLabel('Meal slot').selectOption('dinner');
    await expect(dialog).toContainText('Saving will swap the two dishes'); await dialog.getByRole('button', {name: 'Swap dishes', exact: true}).click();
    await expect(slot('Lunch')).toContainText(title(1)); await expect(slot('Dinner')).toContainText(title(0));
    await page.getByRole('button', {name: 'Dismiss notification'}).click();
    await slot('Dinner').getByRole('button', {name: 'Move or change'}).click(); dialog = page.getByRole('dialog');
    await dialog.getByRole('button', {name: 'Choose a different recipe'}).click();
    await dialog.getByLabel('Recipe source').selectOption('saved'); await dialog.getByRole('button', {name: new RegExp(title(1))}).click();
    await dialog.getByRole('button', {name: 'Save changes', exact: true}).click(); await expect(slot('Dinner')).toContainText(title(1));
    await page.getByRole('button', {name: 'Dismiss notification'}).click();
    await slot('Dinner').getByRole('button', {name: 'Remove', exact: true}).click(); await expect(slot('Dinner')).toContainText('No dish planned');
    await page.getByRole('button', {name: 'Undo removal'}).click(); await expect(slot('Dinner')).toContainText(title(1));
    await slot('Dinner').getByRole('button', {name: 'Move or change'}).click(); dialog = page.getByRole('dialog');
    await dialog.getByLabel('Date', {exact: true}).fill('2027-02-02'); await dialog.getByLabel('Meal slot').selectOption('snack');
    await dialog.getByRole('button', {name: 'Save changes', exact: true}).click();
    await page.getByRole('link', {name: 'View calendar →'}).click(); await expect(slot('Merienda')).toContainText(title(1));
    await slot('Merienda').getByRole('button', {name: 'Move or change'}).click(); dialog = page.getByRole('dialog');
    await dialog.getByLabel('Date', {exact: true}).fill(date); await dialog.getByLabel('Meal slot').selectOption('dinner');
    await dialog.getByRole('button', {name: 'Save changes', exact: true}).click();
    await page.getByRole('link', {name: 'View calendar →'}).click(); await expect(slot('Dinner')).toContainText(title(1));
    await page.getByRole('button', {name: 'Month', exact: true}).click(); await expect(page.locator('.meal-day')).toHaveCount(28);
    await expect(page.locator('.meal-day[aria-pressed="true"]')).toHaveAttribute('id', 'calendar-day-' + date);
    await page.locator('#calendar-day-' + date).focus(); await page.keyboard.press('ArrowRight');
    await expect(page.locator('#calendar-day-2027-02-02')).toBeFocused(); await expect(page.getByRole('heading', {name: 'Nothing planned for this day yet.'})).toBeVisible();
    await page.getByLabel('Go to date').fill(date);
    await expect(slot('Lunch')).toContainText(title(1));
    expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('#meal-agenda-title').focus();
    await page.screenshot({scale: 'css', path: 'test-results/meal-calendar-' + info.project.name + '.png', fullPage: true});
    await page.setViewportSize({width: 320, height: 844});
    await page.getByRole('button', {name: 'Menu', exact: true}).click();
    await page.getByRole('dialog').getByLabel('Language / Wika').selectOption('fil');
    await page.keyboard.press('Escape');
    await page.addStyleTag({content: 'html {font-size:200% !important}'});
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole('article', {name: 'Tanghalian', exact: true})).toContainText(title(1));
    await page.goto('/my-recipes'); await page.getByRole('button', {name: 'Mag-log out', exact: true}).click();
    await page.goto('/calendar'); await expect(page.getByRole('link', {name: 'Mag-log in para magplano'})).toBeVisible();
    await expect(page.getByText(title(1), {exact: true})).toHaveCount(0);
  } finally {await pool.execute('DELETE FROM recipes WHERE author_id=?', [user.id]); await pool.execute('DELETE FROM users WHERE id=?', [user.id]); await pool.end();}
});
