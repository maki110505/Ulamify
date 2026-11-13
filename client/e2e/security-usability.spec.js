import { test, expect } from '@playwright/test';
import { waitForApiQuota } from './api-quota';

test.beforeEach(async ({page}) => {test.setTimeout(90000); await waitForApiQuota(page);});

test('recipe text is escaped and guest actions require login', async ({page}) => {
  const text = '<img src=x onerror="window.ulamifyXss=1">';
  await page.route('**/api/recipes/security-fixture', route => route.fulfill({json: {success: true, data: {
    id: 'security-fixture', title: text, description: text, authorId: 'owner',
    author: {id: 'owner', displayName: 'Fixture cook'}, image: null, time: 10,
    cost: 50, servings: 1, rating: 0, ratingCount: 0, trusted: false,
    ingredients: [{name: 'egg', quantity: '1 piece'}], steps: [{title: 'Cook', text}], reviews: [],
  }}}));
  await page.goto('/recipes/security-fixture');
  await expect(page.getByRole('heading', {level: 1, name: text})).toBeVisible();
  await expect(page.locator('img[src="x"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.ulamifyXss)).toBeUndefined();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', {name: 'Write a review', exact: true}).click();
  await expect(page).toHaveURL(/login\?next=%2Frecipes%2Fsecurity-fixture/);
});

test('keyboard users can skip navigation, operate mobile menu and submit labeled forms', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.route('**/api/auth/login', route => route.fulfill({status: 401,
    json: {success: false, error: {message: 'Email or password is incorrect.'}}}));
  await page.goto('/login');
  const skip = page.getByRole('link', {name: 'Skip to content'});
  await skip.focus();
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  const menu = page.getByRole('button', {name: 'Menu', exact: true});
  if (await menu.isVisible()) {
    await menu.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(menu).toBeFocused();
  }
  await page.getByLabel('Email address', {exact: true}).focus();
  await page.keyboard.type('keyboard@example.test');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Password', {exact: true})).toBeFocused();
  await page.keyboard.type('temporary keyboard password');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Email or password is incorrect.');
  await expect(page.getByLabel('Email address', {exact: true})).toHaveValue('keyboard@example.test');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
