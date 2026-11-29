import {recipePage} from './recipe-page';
import {test, expect} from '@playwright/test';
import {waitForApiQuota} from './api-quota';

test.beforeEach(async ({page}) => {test.setTimeout(90000); await waitForApiQuota(page);});

test('pantry aliases, duplicates and clearing provide useful feedback', async ({page}) => {
  await page.goto('/find');
  const input = page.getByLabel('Add an ingredient', {exact: true});
  await expect(page.locator('datalist option').first()).toBeAttached();
  await input.fill('bawang');
  await input.press('Enter');
  await expect(page.getByRole('button', {name: 'Remove garlic', exact: true})).toBeVisible();
  await expect(page.locator('.pantry-feedback')).toHaveText('garlic added to your pantry.');
  await input.fill('garlic');
  await input.press('Enter');
  await expect(page.locator('.pantry-feedback')).toHaveText('garlic is already in your pantry.');
  await expect(page.getByRole('button', {name: 'Remove garlic', exact: true})).toHaveCount(1);
  await input.fill('egg, chicken');
  await input.press('Enter');
  await expect(page.locator('.pantry-feedback')).toHaveText('Add one ingredient at a time here.');
  await page.getByRole('button', {name: 'Clear ingredients'}).click();
  await expect(input).toBeFocused();
  await expect(page.locator('.pantry-feedback')).toHaveText('Your pantry is cleared.');
  await expect(page.getByRole('button', {name: /^Remove /})).toHaveCount(0);
});

test('long match lists expand and missing quantities stay associated with their recipe', async ({page}) => {
  const matched = ['chicken', 'garlic', 'soy sauce', 'vinegar'];
  const missing = ['bay leaves', 'pepper', 'onion', 'egg', 'tomato'];
  await page.addInitScript(() => localStorage.setItem('ulamify.pantry', JSON.stringify(['chicken'])));
  const fixture = {
    id: 'comparison-fixture', title: 'Ingredient comparison dish', author: {id: 'cook', displayName: 'Fixture cook'},
    image: null, cost: 120, time: 25, servings: 3, rating: 0, ratingCount: 0,
    ingredients: [...matched, ...missing].map(name => ({name, quantity: name === 'egg' ? '2 pieces' : '1 portion'})),
    match: {matched, missing, matchedCount: 4, totalIngredients: 9, matchPercentage: 44},
  };
  await page.route("**/api/recipe-summaries?*", route => route.fulfill({json: {success: true, data: recipePage(route, [fixture])}}));
  await page.route("**/api/recipes/comparison-fixture", route => route.fulfill({json: {success: true, data: fixture}}));
  await page.route('**/api/searches', route => route.fulfill({json: {success: true, data: {}}}));
  await page.goto('/find');
  const row = page.getByRole('article').filter({hasText: 'Ingredient comparison dish'});
  await expect(row).toContainText('4 of 9 ingredients matched');
  await expect(row).toContainText('44%');
  await expect(row).toContainText('₱120 per recipe');
  await expect(row).toContainText('25 min');
  const details = row.locator('details').filter({hasText: 'Show 2 more missing ingredients'});
  await details.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(details.getByText('egg', {exact: true})).toBeVisible();
  await row.getByRole('button', {name: 'Check missing quantities'}).click();
  await expect(page.getByRole('dialog')).toContainText('2 pieces egg');
  await expect(page.getByRole('dialog')).toContainText('For 3 servings');
  await page.keyboard.press('Escape');
  await expect(row.getByRole('button', {name: 'Check missing quantities'})).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({scale: 'css', path: 'test-results/phase-2-' + test.info().project.name + '.png', fullPage: true});
});

