import {test, expect} from '@playwright/test';
import {waitForApiQuota} from './api-quota';

test.beforeEach(async ({page}) => {test.setTimeout(90000); await waitForApiQuota(page);});

test('Browse collections, preview return, clearing and browser history work together', async ({page}) => {
  await page.goto('/browse');
  await page.getByRole('button', {name: 'Merienda', exact: true}).click();
  await expect(page.locator('.browse-choice')).toHaveCount(2);
  await expect(page.getByRole('button', {name: /Pancit guisado/})).toBeVisible();
  const arroz = page.getByRole('button', {name: /Arroz caldo/});
  await arroz.focus();
  await page.keyboard.press('Enter');
  const preview = page.getByRole('article', {name: 'Arroz caldo'});
  await expect(preview.getByRole('heading')).toBeFocused();
  await expect(preview.getByText('No photo yet')).toBeVisible();
  await expect(arroz).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', {name: 'Back to results'}).click();
  await expect(arroz).toBeFocused();
  await expect(preview).toHaveCount(0);
  await page.getByRole('button', {name: /Pancit guisado/}).click();
  const pancit = page.getByRole('article', {name: 'Pancit guisado'});
  await expect(pancit).toContainText('Have the vegetables sliced before you start cooking.');
  await page.goBack();
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(page.getByRole('button', {name: /Pancit guisado/})).toBeFocused();
  await page.goForward();
  await expect(pancit.getByRole('heading')).toBeFocused();
  await page.getByRole('searchbox').fill('zzzzz');
  await expect(page.getByRole('heading', {name: 'No matching recipes.'})).toBeVisible();
  await page.getByRole('search').getByRole('button', {name: 'Clear search'}).click();
  await expect(page.getByRole('searchbox')).toBeFocused();
  await expect(page.locator('.browse-choice')).toHaveCount(2);
  await expect(page.getByRole('article')).toHaveCount(0);
  await page.getByRole('button', {name: '₱150 or less', exact: true}).click();
  await expect(page.locator('.browse-choice').first()).toBeVisible();
  const url = new URL(page.url());
  expect(url.searchParams.get('collection')).toBe('budget');
  const response = await page.request.get('/api/recipes?collection=budget');
  expect(response.ok()).toBe(true);
  expect((await response.json()).data.every(recipe => recipe.cost <= 150)).toBe(true);
  const invalid = await page.request.get('/api/recipes?collection=unknown');
  expect(invalid.status()).toBe(400);
  // Keep long phone captures within the browser's bitmap limits at high device pixel ratios.
  await page.screenshot({scale: 'css', path: 'test-results/browse-phase4-' + test.info().project.name + '.png', fullPage: true});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

