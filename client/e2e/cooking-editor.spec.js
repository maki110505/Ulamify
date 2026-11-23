import {test, expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import {createPool} from '../../server/src/db/pool.js';
import {createMysqlStore} from '../../server/src/data/mysql-store.js';
import {waitForApiQuota} from './api-quota';

test('authors link step ingredients, keep drafts and remap links after removing an ingredient', async ({page}) => {
  test.setTimeout(90000);
  await waitForApiQuota(page);
  dotenv.config({path: new URL('../../server/.env', import.meta.url), quiet: true});
  const pool = createPool(); const store = createMysqlStore(pool);
  const username = 'step_browser_' + randomUUID().slice(0, 10);
  const password = randomUUID() + ' kitchen';
  const user = await store.createUser({username, displayName: 'Step browser cook', email: username + '@example.test'}, await bcrypt.hash(password, 12));
  const input = {title: 'Step ingredient test dish', description: 'A temporary dish for checking cooking ingredient links.', note: '', image: null, category: 'Vegetables', cost: 50, time: 10, servings: 2,
    ingredients: [{name: 'egg', quantity: '2 pieces'}, {name: 'garlic', quantity: '4 cloves'}], steps: [{title: 'Prepare', text: 'Prepare all the garlic.'}]};
  try {
    const recipeId = await store.saveRecipe(input, user.id);
    await page.goto('/login');
    await page.getByLabel('Email address').fill(user.email);
    await page.getByLabel('Password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Log in →'}).click();
    await expect(page).toHaveURL(/my-recipes/);
    await page.goto(`/recipes/${recipeId}/edit`);
    await page.getByRole('checkbox', {name: 'garlic', exact: true}).check();
    await page.getByLabel('garlic: quantity in step 1', {exact: true}).fill('2 cloves');
    await page.getByRole('button', {name: 'Save draft', exact: true}).click();
    await page.reload();
    await expect(page.getByRole('checkbox', {name: 'garlic', exact: true})).toBeChecked();
    await expect(page.getByLabel('garlic: quantity in step 1', {exact: true})).toHaveValue('2 cloves');
    await page.getByRole('button', {name: 'Remove ingredient 1', exact: true}).click();
    await expect(page.getByRole('checkbox', {name: 'garlic', exact: true})).toBeChecked();
    await page.getByRole('button', {name: 'Preview recipe', exact: true}).click();
    await expect(page.getByRole('dialog')).toContainText('2 cloves garlic');
    await page.getByRole('button', {name: 'Keep editing'}).click();
    await page.getByRole('button', {name: 'Save changes →'}).click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipeId}$`));
    const recipe = (await (await page.request.get('/api/recipes/' + recipeId)).json()).data;
    expect(recipe.ingredients).toEqual([{name: 'garlic', quantity: '4 cloves'}]);
    expect(recipe.steps[0].ingredients).toEqual([{index: 0, quantity: '2 cloves'}]);
    await page.getByRole('link', {name: 'Start cooking →'}).click();
    await expect(page.getByRole('region', {name: 'For this step'})).toContainText('2 cloves');
    await page.reload();
    await expect(page.getByRole('region', {name: 'For this step'})).toContainText('garlic');
    await page.goto(`/recipes/${recipeId}/edit`);
    await page.getByRole('checkbox', {name: 'garlic', exact: true}).uncheck();
    await page.getByRole('button', {name: 'Save changes →'}).click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${recipeId}$`));
    await page.getByRole('link', {name: 'Start cooking →'}).click();
    await expect(page.getByRole('region', {name: 'Ingredients for this recipe'})).toContainText('4 cloves');
  } finally {
    await pool.execute('DELETE FROM recipes WHERE author_id=?', [user.id]);
    await pool.execute('DELETE FROM users WHERE id=?', [user.id]);
    await pool.end();
  }
});
