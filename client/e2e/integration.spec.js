import {recipePage, unconfiguredPreferences} from './recipe-page';
import { test, expect } from '@playwright/test';
import { waitForApiQuota } from './api-quota';

test.beforeEach(async ({page}) => {test.setTimeout(90000); await waitForApiQuota(page);});
const recipe = {
  id: 'api-only-dish', title: 'API special dish', description: 'This description came from the API.',
  authorId: 'api-cook', author: {id: 'api-cook', displayName: 'API Cook'}, image: 'adobo',
  category: 'Vegetables', note: '', time: 18, cost: 75, servings: 2, rating: 0, ratingCount: 0, trusted: false,
  ingredients: [{name: 'egg', quantity: '2 pieces'}], steps: [{title: 'Cook', text: 'Cook until set.'}], reviews: [],
};

test('Browse filters as you type and previews only the dish you choose', async ({page}) => {
  const dishes = [
    {...recipe, id: 'adobo', title: 'Chicken adobo'},
    {...recipe, id: 'tinola', title: 'Chicken tinola'},
    {...recipe, id: 'pancit', title: 'Pancit guisado'},
  ];
  await page.route('**/api/recipe-summaries?*', route => route.fulfill({json: {success: true, data: recipePage(route, dishes)}}));
  await page.route('**/api/recipes/tinola', route => route.fulfill({json: {success: true, data: dishes[1]}}));
  await page.goto('/browse');
  const search = page.getByRole('searchbox');
  const preview = page.getByRole('article', {name: 'Chicken tinola'});
  const open = page.getByRole('link', {name: /Open recipe/});
  await expect(page.getByRole('button', {name: /Pancit guisado/})).toBeVisible();
  await expect(open).toHaveCount(0);
  await search.pressSequentially('ch');
  await expect(page.getByRole('heading', {name: '2 matching recipes'})).toBeVisible();
  await expect(open).toHaveCount(0);
  await page.getByRole('button', {name: /Chicken tinola/}).click();
  await expect(preview.getByRole('heading')).toBeFocused();
  await search.fill('tinol');
  await expect(page.getByRole('heading', {name: '1 matching recipe'})).toBeVisible();
  await expect(open).toHaveCount(0);
  await search.fill('xyz');
  await expect(page.getByRole('heading', {name: 'No matching recipes.'})).toBeVisible();
  await search.fill('tinola');
  await page.getByRole('button', {name: /Chicken tinola/}).focus();
  await page.keyboard.press('Enter');
  await expect(preview).toBeVisible();
  await open.click();
  await expect(page).toHaveURL(/\/recipes\/tinola$/);
  await expect(page.getByRole('heading', {level: 1, name: 'Chicken tinola'})).toBeVisible();
});

test('homepage renders API content with loading, retry and empty states', async ({page}) => {
  let release;
  const gate = new Promise(resolve => {release = resolve;});
  let mode = 'data';
  await page.route('**/api/recipe-summaries?*', async route => {
    await gate;
    if (mode === 'error') return route.fulfill({status: 503, json: {success: false, error: {message: 'Temporary API outage.'}}});
    if (mode === 'busy') return route.fulfill({status: 429, contentType: 'text/plain', body: 'Too many requests'});
    return route.fulfill({json: {success: true, data: recipePage(route, mode === 'empty' ? [] : [recipe])}});
  });
  try {
    await page.goto('/');
    await expect(page.getByRole('heading', {name: /Good food starts/})).toBeVisible();
    await expect(page.getByRole('status', {name: 'Loading recipes'})).toBeVisible();
    release();
    await expect(page.locator('.featured-dish')).toContainText('API special dish');
    await expect(page.locator('.featured-dish')).toContainText('API Cook');
    await expect(page.locator('.hero-caption')).toContainText('API special dish');
    mode = 'error';
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('Temporary API outage.');
    mode = 'data';
    await page.getByRole('button', {name: 'Try again', exact: true}).click();
    await expect(page.locator('.featured-dish')).toContainText('API special dish');
    mode = 'busy';
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('Too many requests. Please wait and try again.');
    mode = 'empty';
    await page.reload();
    await expect(page.getByRole('heading', {name: 'The recipe journal is ready for its first dish.'})).toBeVisible();
    await expect(page.locator('a[href="/recipes/chicken-tinola"]')).toHaveCount(0);
  } finally {release();}
});

test('saved collection distinguishes loading, fetch errors, saved state and expired sessions', async ({page}) => {
  await page.route('**/api/my/collections', route => route.fulfill({json: {success: true, data: []}}));
  let release;
  const gate = new Promise(resolve => {release = resolve;});
  let signedIn = true;
  let favorites = [];
  await page.route("**/api/recipe-summaries?*", route => route.fulfill({json: {success: true, data: recipePage(route, favorites)}}));
  let failure = false;
  await page.route('**/api/my/preferences', route => route.fulfill({json: {success: true, data: unconfiguredPreferences}}));
  await page.route('**/api/auth/me', route => route.fulfill({json: {success: true,
    data: signedIn ? {id: 'member', displayName: 'Member', role: 'user'} : null}}));
  await page.route('**/api/favorite-ids', async route => {
    await gate;
    if (failure) return route.fulfill({status: 503, json: {success: false, error: {message: 'Collection is temporarily unavailable.'}}});
    return route.fulfill({json: {success: true, data: favorites}});
  });
  await page.route('**/api/recipes/api-only-dish', route => route.fulfill({json: {success: true, data: recipe}}));
  await page.route('**/api/favorites/api-only-dish', route => {
    if (!signedIn) return route.fulfill({status: 401, json: {success: false, error: {message: 'Log in to continue.'}}});
    favorites = route.request().method() === 'POST' ? [recipe] : [];
    return route.fulfill({json: {success: true, data: null}});
  });
  try {
    await page.goto('/saved');
    await expect(page.getByRole('status', {name: 'Loading recipes'})).toBeVisible();
    await expect(page.getByRole('heading', {name: 'Your shelf is ready.'})).toHaveCount(0);
    failure = true; release();
    await expect(page.getByRole('alert')).toContainText('Collection is temporarily unavailable.');
    failure = false;
    await page.getByRole('button', {name: 'Try again', exact: true}).click();
    await expect(page.getByRole('heading', {name: 'Your shelf is ready.'})).toBeVisible();
    await page.goto('/recipes/api-only-dish');
    await page.getByRole('button', {name: 'Save recipe', exact: true}).click();
    await expect(page.getByRole('button', {name: 'Saved ✓', exact: true})).toBeVisible();
    signedIn = false;
    await page.getByRole('button', {name: 'Saved ✓', exact: true}).click();
    await expect(page.getByRole('alert')).toContainText('Log in to continue.');
    // The 401 triggers a fresh session lookup and clears stale account controls.
    const menu = page.getByRole('button', {name: 'Menu', exact: true});
    if (await menu.isVisible()) await menu.click();
    await expect(page.getByRole('link', {name: 'Log in', exact: true})).toBeVisible();
  } finally {release();}
});

test('older and malformed browser drafts load safely and saved edits restore', async ({page}) => {
  const member = {id: 'member', displayName: 'Member', role: 'user'};
  await page.route('**/api/my/preferences', route => route.fulfill({json: {success: true, data: unconfiguredPreferences}}));
  await page.route('**/api/auth/me', route => route.fulfill({json: {success: true, data: member}}));
  await page.route('**/api/favorite-ids', route => route.fulfill({json: {success: true, data: []}}));
  await page.route('**/api/recipes/api-only-dish', route => route.fulfill({json: {success: true, data: {...recipe, authorId: member.id}}}));
  await page.addInitScript(() => {
    if (!localStorage.getItem('draft-fixture-ready')) {
      localStorage.setItem('ulamify.draft.member.new', JSON.stringify({title: 'Older draft', ingredients: null, steps: [null]}));
      localStorage.setItem('draft-fixture-ready', '1');
    }
  });
  await page.goto('/share');
  await expect(page.getByLabel('Recipe name', {exact: true})).toHaveValue('Older draft');
  await expect(page.getByLabel('Category', {exact: true})).toHaveValue('Uncategorized');
  await expect(page.getByLabel('Regional variation (optional)', {exact: true})).toHaveValue('');
  await page.getByLabel('Regional variation (optional)', {exact: true}).fill('Saved regional draft.');
  await page.getByLabel('Serving suggestion (optional)', {exact: true}).fill('Serve with rice.');
  await page.getByLabel('Recipe name', {exact: true}).fill('Saved browser draft');
  await page.getByRole('button', {name: 'Save draft', exact: true}).click();
  await page.reload();
  await expect(page.getByLabel('Recipe name', {exact: true})).toHaveValue('Saved browser draft');
  await expect(page.getByLabel('Regional variation (optional)', {exact: true})).toHaveValue('Saved regional draft.');
  await expect(page.getByLabel('Serving suggestion (optional)', {exact: true})).toHaveValue('Serve with rice.');
  await page.goto('/recipes/api-only-dish/edit');
  await expect(page.getByLabel('Recipe name', {exact: true})).toHaveValue(recipe.title);
  await page.getByLabel('Recipe name', {exact: true}).fill('Saved edit draft');
  await page.getByRole('button', {name: 'Save draft', exact: true}).click();
  await page.reload();
  await expect(page.getByLabel('Recipe name', {exact: true})).toHaveValue('Saved edit draft');
});

test('an older session lookup cannot undo a successful login', async ({page}) => {
  let release;
  const gate = new Promise(resolve => {release = resolve;});
  await page.route('**/api/my/preferences', route => route.fulfill({json: {success: true, data: unconfiguredPreferences}}));
  await page.route('**/api/auth/me', async route => {await gate; await route.fulfill({json: {success: true, data: null}});});
  await page.route('**/api/auth/login', route => route.fulfill({json: {success: true, data: {id: 'member', displayName: 'Member', role: 'user'}}}));
  await page.route('**/api/favorite-ids', route => route.fulfill({json: {success: true, data: []}}));
  await page.route('**/api/recipe-summaries?*', route => route.fulfill({json: {success: true, data: recipePage(route, [])}}));
  try {
    await page.goto('/login');
    await page.getByLabel('Email address', {exact: true}).fill('member@example.test');
    await page.getByLabel('Password', {exact: true}).fill('a temporary test password');
    await page.getByRole('button', {name: 'Log in →'}).click();
    await expect(page.getByRole('heading', {name: 'Your first recipe belongs here.'})).toBeVisible();
    const lookup = page.waitForResponse(response => response.url().endsWith('/api/auth/me'));
    release();
    await lookup;
    await page.waitForTimeout(100); // Allow the delayed lookup's React update to commit.
    await expect(page).toHaveURL(/my-recipes/);
    await expect(page.getByRole('heading', {name: 'Your first recipe belongs here.'})).toBeVisible();
  } finally {release();}
});
