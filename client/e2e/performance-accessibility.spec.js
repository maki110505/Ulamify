import {test, expect} from '@playwright/test';
import {recipePage, unconfiguredPreferences} from './recipe-page';

const dishes = Array.from({length: 27}, (_, index) => ({
  id: 'page-dish-' + index, title: 'Paging dish ' + String(index + 1).padStart(2, '0'),
  description: 'A recipe used to check paging and loading details only when requested.',
  author: {id: 'page-cook', displayName: 'Paging cook'}, authorId: 'page-cook',
  image: null, cost: 80, time: 20, servings: 2, rating: 0, ratingCount: 0,
  ingredients: [{name: 'chicken', quantity: '500 g'}, {name: 'garlic', quantity: '4 cloves'}],
  steps: [{title: 'Cook', text: 'Cook thoroughly.'}], reviews: [],
  match: {matched: ['chicken'], missing: ['garlic'], matchedCount: 1, totalIngredients: 2, matchPercentage: 50},
}));

async function fixture(page, member = false) {
  const counts = {details: 0, searches: []};
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname.slice(4);
    let data;
    if (path === '/auth/me') data = member ? {id: 'page-cook', displayName: 'Paging cook', role: 'user'} : null;
    else if (path === '/my/preferences') data = unconfiguredPreferences;
    else if (path === '/ingredients/aliases') data = {chicken: 'chicken', garlic: 'garlic'};
    else if (path === '/ingredients') data = ['chicken', 'garlic'];
    else if (path === '/categories') data = ['Chicken'];
    else if (path === '/collections') data = [{id: 'all', label: 'All recipes'}];
    else if (path === '/my/collections') data = [];
    else if (path === '/favorite-ids') data = dishes.map(({id}) => ({id}));
    else if (path === '/recipe-summaries') data = recipePage(route, dishes);
    else if (path.startsWith('/recipes/')) {counts.details++; data = dishes.find(dish => dish.id === path.slice(9));}
    else if (path === '/searches') {counts.searches.push(route.request().postDataJSON()); data = {recorded: true};}
    else return route.fulfill({status: 404, json: {success: false, error: {message: 'Fixture route not found.'}}});
    return route.fulfill({json: {success: true, data}});
  });
  return counts;
}

test('Browse pages keep total counts, history and focus; detail is loaded after choosing', async ({page}) => {
  const counts = await fixture(page);
  await page.goto('/browse');
  await expect(page.getByRole('heading', {name: '27 recipes', exact: true})).toBeVisible();
  await expect(page.locator('.browse-choice')).toHaveCount(12);
  expect(counts.details).toBe(0);
  await page.getByRole('button', {name: 'Next', exact: true}).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByRole('heading', {name: '27 recipes', exact: true})).toBeFocused();
  await expect(page.locator('.browse-choice').first()).toContainText('Paging dish 13');
  await page.getByRole('button', {name: 'Next', exact: true}).click();
  await expect(page.locator('.browse-choice')).toHaveCount(3);
  await page.goBack();
  await expect(page.locator('.browse-choice').first()).toContainText('Paging dish 13');
  await page.getByRole('searchbox').fill('27');
  await expect(page.getByRole('heading', {name: '1 matching recipe', exact: true})).toBeVisible();
  expect(new URL(page.url()).searchParams.has('page')).toBe(false);
  expect(counts.details).toBe(0);
  await page.getByRole('button', {name: /Paging dish 27/}).click();
  await expect(page.locator('#preview-title')).toBeFocused();
  expect(counts.details).toBe(1);
});

test('pantry paging keeps one search event and ingredient changes reset the page', async ({page}) => {
  const counts = await fixture(page);
  await page.addInitScript(() => localStorage.setItem('ulamify.pantry', JSON.stringify(['chicken'])));
  await page.goto('/find');
  await expect(page.getByRole('heading', {name: '27 recipes to try'})).toBeVisible();
  await expect.poll(() => counts.searches.length).toBe(1);
  await page.getByRole('button', {name: 'Next', exact: true}).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator('#result-title')).toBeFocused();
  await expect(page.locator('.recipe-row').first()).toContainText('Paging dish 13');
  expect(counts.details).toBe(0);
  await page.locator('.recipe-row').first().getByRole('button', {name: 'Check missing quantities'}).click();
  await expect(page.getByRole('dialog')).toContainText('4 cloves garlic');
  expect(counts.details).toBe(1);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700); // Search logging settles after 600 ms.
  expect(counts.searches).toHaveLength(1);
  await page.getByLabel('Add an ingredient', {exact: true}).fill('garlic');
  await page.getByLabel('Add an ingredient', {exact: true}).press('Enter');
  await expect(page).not.toHaveURL(/page=2/);
  await expect(page.locator('.recipe-row').first()).toContainText('Paging dish 01');
});

test('saved recipe pagination counts the whole shelf and supports the last page', async ({page}) => {
  await fixture(page, true);
  await page.goto('/saved');
  const region = page.getByRole('region', {name: 'All saved recipes'});
  await expect(region.locator('.saved-results-heading')).toContainText('27 recipes');
  await expect(region.locator('.recipe-row')).toHaveCount(12);
  await region.getByRole('button', {name: 'Next', exact: true}).click();
  await expect(region.getByRole('heading', {name: 'All saved recipes', exact: true})).toBeFocused();
  await expect(region.locator('.recipe-row').first()).toContainText('Paging dish 13');
  await region.getByRole('button', {name: 'Next', exact: true}).click();
  await expect(region.locator('.recipe-row')).toHaveCount(3);
  await expect(region.getByRole('button', {name: 'Next', exact: true})).toBeDisabled();
});

test('a failed detail fetch keeps the shopping list unchanged and can be retried', async ({page}) => {
  await fixture(page);
  let unavailable = true;
  await page.route('**/api/recipes/page-dish-0', route => unavailable
    ? route.fulfill({status: 503, json: {success: false, error: {message: 'We couldn’t reach the kitchen. Check your connection and try again.'}}})
    : route.fulfill({json: {success: true, data: dishes[0]}}));
  await page.addInitScript(() => localStorage.setItem('ulamify.pantry', JSON.stringify(['chicken'])));
  await page.goto('/find');
  const row = page.locator('.recipe-row').first();
  const add = row.getByRole('button', {name: 'Add missing to shopping list', exact: true});
  await add.click();
  await expect(row.getByRole('alert')).toContainText('Check your connection');
  expect(await page.evaluate(() => localStorage.getItem('ulamify.shopping.v1'))).toBeNull();
  unavailable = false;
  await add.click();
  await expect(row.getByRole('status')).toContainText('Missing ingredients are in your shopping list.');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ulamify.shopping.v1')).items[0].quantity)).toBe('4 cloves');
});

test('homepage discovers responsive hero in HTML and defers editor/admin code', async ({page, request}) => {
  const response = await request.get('/');
  const html = await response.text();
  expect(html).toContain('rel="preload" as="image"');
  expect(html).toContain('imagesrcset=');
  const asset = /src="([^\"]+\/assets\/[^\"]+\.js)"/.exec(html)?.[1] || /src="(\/assets\/[^\"]+\.js)"/.exec(html)?.[1];
  expect(asset).toBeTruthy();
  expect((await request.get(asset)).headers()['cache-control']).toContain('immutable');
  const loaded = [];
  page.on('request', req => {if (req.resourceType() === 'script') loaded.push(req.url());});
  await page.goto('/');
  await expect(page.locator('.hero-caption')).toBeAttached();
  expect(loaded.some(url => /\/(Editor|Admin)-/.test(url))).toBe(false);
  const picture = page.locator('.hero picture img');
  await expect(picture).toHaveAttribute('fetchpriority', 'high');
  await expect(picture).toHaveAttribute('width', /\d+/);
  await expect(picture).toHaveAttribute('height', /\d+/);
});
