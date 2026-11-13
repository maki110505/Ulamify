import { test, expect } from '@playwright/test';
import { waitForApiQuota } from './api-quota';

test.beforeEach(async ({page}) => {
  test.setTimeout(90000);
  await waitForApiQuota(page);
});

test('community dashboard shows real analytics and filters its recipe picks', async ({page}) => {
  const searches = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/searches')) searches.push(request.url());
  });
  await page.goto('/community');
  await expect(page.getByRole('heading', {name: 'What’s cooking?'})).toBeVisible();
  const totals = page.locator('.community-totals');
  await expect(totals).toContainText('Recipes shared');
  await expect(totals).toContainText('Cook profiles');
  await expect(totals).toContainText('Ingredient searches');
  const picks = page.getByRole('region', {name: 'Cook to your budget and time'});
  await expect(picks.getByRole('heading', {name: 'Tortang talong', exact: true})).toBeVisible();
  await page.getByLabel('Maximum recipe cost (₱)', {exact: true}).fill('0');
  await page.getByLabel('Maximum cooking time (minutes)', {exact: true}).fill('1');
  await picks.getByRole('button', {name: 'Find recipes', exact: true}).click();
  await expect(picks.getByRole('heading', {name: 'No recipes within these limits.'})).toBeVisible();
  await page.getByLabel('Maximum recipe cost (₱)', {exact: true}).fill('100');
  await page.getByLabel('Maximum cooking time (minutes)', {exact: true}).fill('20');
  const response = page.waitForResponse(r => r.url().includes('/api/dashboard?maxCost=100&maxTime=20'));
  await picks.getByRole('button', {name: 'Find recipes', exact: true}).click();
  const data = (await (await response).json()).data;
  expect(data.picks.every(recipe => recipe.cost <= 100 && recipe.time <= 20)).toBe(true);
  await expect(picks.getByRole('heading', {name: 'Tortang talong', exact: true})).toBeVisible();
  expect(searches).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.reload();
  await expect(page.getByLabel('Maximum recipe cost (₱)', {exact: true})).toHaveValue('100');
  await expect(page.getByLabel('Maximum cooking time (minutes)', {exact: true})).toHaveValue('20');
});
