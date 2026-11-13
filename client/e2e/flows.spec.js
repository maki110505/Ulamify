import { test, expect } from '@playwright/test';
import { waitForApiQuota } from './api-quota';
import dotenv from 'dotenv';
import { createPool } from '../../server/src/db/pool.js';

test.beforeEach(async ({page}) => {test.setTimeout(90000); await waitForApiQuota(page);});

test('pantry matching, filtering, recipe details and all cooking steps', async ({page}, testInfo) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const searchIds = new Set();
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/api/searches')) searchIds.add(request.postDataJSON().id);
  });
  await page.goto('/');
  await expect(page.getByRole('heading', {name: /Good food starts/})).toBeVisible();
  await page.getByRole('link', {name: 'Find my next ulam →'}).click();
  const logged = page.waitForResponse(response => response.url().endsWith('/api/searches') && response.request().method() === 'POST');
  await page.getByRole('button', {name: 'Try an example pantry'}).click();
  expect((await logged).ok()).toBe(true);
  await expect(page.locator('.recipe-row').first()).toContainText('100%');
  await expect(page.locator('.recipe-row').filter({has: page.getByRole('heading', {name: 'Chicken tinola'})})).toContainText('33%');
  const filterToggle = page.getByRole('button', {name: 'Filter recipes'});
  if (await filterToggle.isVisible()) await filterToggle.click();
  await page.getByLabel('Category', {exact: true}).selectOption('Vegetables');
  await page.getByLabel('Budget per recipe').selectOption('100');
  await page.getByLabel('Maximum cooking time').selectOption('20');
  await expect(page.locator('.recipe-row').filter({has: page.getByRole('heading', {name: 'Adobong kangkong'})})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Chicken adobo', exact: true})).toHaveCount(0);
  await page.getByLabel('Sort:').selectOption('cost');
  await page.waitForTimeout(800); // Longer than the logging debounce, to detect unwanted new events.
  expect(searchIds.size).toBe(1);
  await page.getByLabel('Category', {exact: true}).selectOption('');
  await page.getByLabel('Budget per recipe').selectOption('');
  await page.getByLabel('Maximum cooking time').selectOption('');
  await page.getByLabel('Sort:').selectOption('match');
  await page.getByRole('button', {name: 'Update matches →'}).click();
  await expect(page.locator('.recipe-row').first()).toContainText('100%');
  await page.screenshot({path: `test-results/${testInfo.project.name}-finder.png`, fullPage: true});
  await page.getByRole('button', {name: 'Remove bay leaves'}).click();
  await expect(page.locator('.recipe-row').first()).toContainText('83%');
  await expect(page.locator('.recipe-row').first()).toContainText('Missing: bay leaves');
  await page.locator('.recipe-row').first().getByRole('link', {name: 'Chicken adobo', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Chicken adobo', exact: true})).toBeVisible();
  await expect(page.locator('.recipe-cover')).toBeVisible();
  await page.screenshot({path: `test-results/${testInfo.project.name}-recipe.png`, fullPage: true});
  await page.locator('.ingredient-checklist input').first().check();
  await page.getByRole('link', {name: 'Start cooking →'}).click();
  await expect(page.getByRole('heading', {name: 'Marinate the chicken'})).toBeVisible();
  for (let index = 0; index < 3; index++) await page.getByRole('button', {name: 'Next step →'}).click();
  await expect(page.getByRole('heading', {name: 'Let it come together'})).toBeVisible();
  await expect(page.getByRole('link', {name: 'Done — back to recipe ✓'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  await page.goto('/');
  await expect(page.locator('.featured-dish')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.locator('main img').evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({path: `test-results/${testInfo.project.name}-home.png`, fullPage: true});
});

test('a real account can publish, save, edit and delete its own recipe', async ({page}, testInfo) => {
  const email = `cook-${testInfo.project.name}-${Date.now()}@example.test`;
  try {
    await page.goto('/register');
    await page.getByLabel('Display name').fill('Test Home Cook');
    await page.getByLabel('Username', {exact: true}).fill('cook_'+Date.now());
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', {exact: true}).fill('a very memorable kitchen password');
    await page.getByLabel('Confirm password').fill('a very memorable kitchen password');
    await page.getByRole('button', {name: 'Create my account →'}).click();
    await expect(page).toHaveURL(/my-recipes/);
    await page.goto('/recipes/chicken-adobo');
    await page.getByRole('button', {name: 'Write a review', exact: true}).click();
    const note = 'Browser review ' + Date.now();
    await page.locator('input[name="rating"][value="4"]').check();
    await page.getByLabel('Your review', {exact: true}).fill(note);
    await page.getByRole('button', {name: 'Post review →'}).click();
    const ownReview = page.locator('article.review').filter({hasText: note});
    await expect(ownReview).toContainText('4 / 5');
    await ownReview.getByRole('button', {name: 'Edit review'}).click();
    await expect(page.getByLabel('Your review', {exact: true})).toHaveValue(note);
    await expect(page.locator('input[name="rating"][value="4"]')).toBeChecked();
    await page.locator('input[name="rating"][value="3"]').check();
    await page.getByLabel('Your review', {exact: true}).fill(note + ' edited');
    await page.getByRole('button', {name: 'Save review', exact: true}).click();
    await expect(ownReview).toContainText('3 / 5');
    await expect(ownReview).toContainText(note + ' edited');
    await ownReview.getByRole('button', {name: 'Delete review'}).click();
    await page.getByRole('button', {name: 'Cancel', exact: true}).click();
    await expect(ownReview).toBeVisible();
    await ownReview.getByRole('button', {name: 'Delete review'}).click();
    await page.getByRole('button', {name: 'Confirm deletion'}).click();
    await expect(ownReview).toHaveCount(0);
    await expect(page.getByRole('button', {name: 'Write a review', exact: true})).toBeVisible();
    await page.goto('/my-recipes');
    await page.getByRole('link', {name: 'Share a home favorite →'}).click();
    await page.getByLabel('Recipe name').fill('My test family adobo');
    await page.getByLabel('Category', {exact: true}).selectOption('Chicken');
    await page.getByLabel('A little story behind it').fill('Our family makes this simple dish for Sunday lunch.');
    await page.getByLabel('Quantity', {exact: true}).fill('1');
    await page.getByLabel('Unit', {exact: true}).fill('kg');
    await page.getByLabel('Ingredient', {exact: true}).fill('chicken');
    await page.getByLabel('Step title').fill('Simmer the chicken');
    await page.getByLabel('Instructions').fill('Cook the chicken until tender and cooked through.');
    await page.getByRole('button', {name: 'Publish recipe →'}).click();
    await expect(page.getByRole('heading', {name: 'My test family adobo', exact: true})).toBeVisible();
    await expect(page.getByText('You posted this recipe. Other cooks can share their reviews here.')).toBeVisible();
    await expect(page.getByRole('button', {name: 'Write a review', exact: true})).toHaveCount(0);
    await expect(page.getByRole('link', {name: /by Test Home Cook/})).toBeVisible();
    await page.getByRole('button', {name: 'Save recipe', exact: true}).click();
    await expect(page.getByRole('button', {name: 'Saved ✓'})).toBeVisible();
    await page.goto('/saved');
    await expect(page.getByRole('heading', {name: 'My test family adobo'})).toBeVisible();
    await page.goto('/my-recipes');
    await page.getByRole('link', {name: 'Edit', exact: true}).click();
    await expect(page.getByLabel('Category', {exact: true})).toHaveValue('Chicken');
    await page.getByLabel('Recipe name').fill('Updated test family adobo');
    await page.getByRole('button', {name: 'Save changes →'}).click();
    await expect(page.getByRole('heading', {name: 'Updated test family adobo'})).toBeVisible();
    await page.goto('/my-recipes');
    await page.getByRole('button', {name: 'Delete', exact: true}).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', {name: 'Keep recipe'}).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await page.getByRole('button', {name: 'Delete', exact: true}).click();
    await page.getByRole('button', {name: 'Delete recipe', exact: true}).click();
    await expect(page.getByRole('heading', {name: 'Your first recipe belongs here.'})).toBeVisible();
    await page.getByRole('button', {name: 'Log out', exact: true}).click();
    await expect(page.getByRole('heading', {name: /Good food starts/})).toBeVisible();
  } finally {
    dotenv.config({path: new URL('../../server/.env', import.meta.url), quiet: true});
    const pool = createPool();
    try {
      const [[user]] = await pool.execute('SELECT id FROM users WHERE email=?', [email]);
      if (user) {
        await pool.execute('DELETE FROM recipes WHERE author_id=?', [user.id]);
        await pool.execute('DELETE FROM users WHERE id=?', [user.id]);
      }
    } finally {await pool.end();}
  }
});
