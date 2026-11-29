import {recipePage, unconfiguredPreferences} from './recipe-page';
import {test, expect} from '@playwright/test';

const member = {id: 'phase10-member', username: 'phase10_member', displayName: 'Fixture cook', role: 'user', email: 'fixture@example.test'};
const recipe = {id: 'phase10-fixture', title: 'Home recipe', description: 'An original recipe for language checks.', originalLanguage: 'en', authorId: member.id, author: member,
  image: null, time: 20, cost: 80, servings: 2, category: 'Chicken', rating: 4.5, ratingCount: 5, trusted: true, note: 'Original kitchen note.', regionalVariation: '', servingSuggestion: '', reviews: [],
  ingredients: [{name: 'chicken', quantity: '500 g'}, {name: 'garlic', quantity: '4 cloves'}],
  steps: [{title: 'Prepare', text: 'Prepare the chicken and garlic.'}, {title: 'Cook', text: 'Cook the chicken thoroughly.'}],
  translation: {language: 'fil', title: 'Ulam sa bahay', description: 'Recipe para sa mga kasama sa bahay.', note: 'Paalala sa kusina.', regionalVariation: '', servingSuggestion: '', needsReview: false,
    steps: [{title: 'Ihanda', text: 'Ihanda ang manok at bawang.'}, {title: 'Lutuin', text: 'Lutuin nang maigi ang manok.'}]}};

test.beforeEach(async ({page}) => {
  const report = {id: 'report-one', targetType: 'recipe', status: 'open', reason: 'Image ownership', excerpt: 'Original report content.', details: 'Original explanation.', contentExists: true, recipeId: recipe.id, recipeTitle: recipe.title, author: member, createdAt: '2026-11-24T08:00:00Z'};
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()); const path = url.pathname.slice(4);
    let data;
    if (path === '/auth/me') data = member;
    else if (path === '/my/preferences') data = unconfiguredPreferences;
    else if (path === '/ingredients/aliases') data = {bawang: 'garlic', manok: 'chicken'};
    else if (path === '/ingredients') data = ['chicken', 'garlic'];
    else if (path === '/categories') data = ['Chicken'];
    else if (path === '/recipe-summaries') data = recipePage(route, [recipe]);
    else if (path === '/favorite-ids') data = [{id: recipe.id}];
    else if (path === '/favorites' || path === '/my/recipes' || path === '/recipes') data = [recipe];
    else if (path === '/my/collections') data = [{id: 'collection-one', name: 'Family', recipeIds: [recipe.id]}];
    else if (path === '/collections') data = [{id: 'all', label: 'All recipes', description: 'Recipes shared by the community.'}, {id: 'quick', label: '30 minutes or less'}];
    else if (path === '/recipes/' + recipe.id) data = recipe;
    else if (path === '/users/' + member.id) data = {...member, bio: 'A user-written biography.', recipes: [recipe]};
    else if (path === '/dashboard') data = {recipeCount: 1, cookCount: 1, searchCount: 5, topRated: [recipe], recent: [recipe], picks: [recipe], ingredients: [{name: 'garlic', count: 5}]};
    else if (path === '/searches') data = {recorded: true};
    else if (path === '/admin/me') data = {...member, id: 'phase10-admin', role: 'admin'};
    else if (path === '/admin/overview') data = {openCount: 1, oldestAt: report.createdAt, nextReports: [report], latestDecision: null};
    else if (path === '/admin/reports') data = {items: [report], total: 1, page: 1, pageSize: 20};
    else if (path === '/admin/users') data = {items: [member], total: 1, page: 1, pageSize: 20};
    else if (path === '/admin/history') data = {items: [], total: 0, page: 1, pageSize: 20};
    else return route.fulfill({status: 404, json: {success: false, error: {message: 'API route not found.'}}});
    return route.fulfill({json: {success: true, data}});
  });
});

async function language(page, value) {
  let picker = page.locator('select[aria-label="Language / Wika"]:visible');
  if (!await picker.count()) {await page.getByRole('button', {name: 'Menu', exact: true}).click(); picker = page.getByRole('dialog').getByLabel('Language / Wika');}
  await picker.focus(); await picker.selectOption(value); await expect(picker).toBeFocused();
  if (await page.getByRole('dialog').count()) await page.getByRole('dialog').getByRole('button', {name: value === 'fil' ? 'Isara ang dialog' : 'Close dialog'}).click();
  await expect(page.locator('html')).toHaveAttribute('lang', value);
}

test('both language journeys preserve account, filters, collection, and unsaved recipe fields', async ({page}) => {
  await page.goto('/find?maxCost=150&category=Chicken');
  await page.getByLabel('Add an ingredient', {exact: true}).fill('bawang');
  await page.getByLabel('Add an ingredient', {exact: true}).press('Enter');
  await language(page, 'fil');
  await expect(page).toHaveURL(/maxCost=150/);
  await expect(page.getByRole('button', {name: 'Alisin ang bawang', exact: true})).toBeVisible();
  await expect(page.getByLabel('Kategorya', {exact: true})).toHaveValue('Chicken');
  await page.goto('/saved?collection=collection-one');
  await expect(page.getByRole('heading', {name: 'Family', exact: true})).toBeVisible();
  await language(page, 'en');
  await expect(page).toHaveURL(/collection=collection-one/);
  await expect(page.getByRole('heading', {name: 'Family', exact: true})).toBeVisible();
  await page.goto('/share');
  await page.getByLabel('Recipe name', {exact: true}).fill('Unpublished recipe');
  await page.getByLabel('A little story behind it').fill('An unsaved story that should remain here.');
  await language(page, 'fil');
  await expect(page.getByLabel('Pangalan ng recipe', {exact: true})).toHaveValue('Unpublished recipe');
  await expect(page.getByLabel('Kuwento sa likod nito')).toHaveValue('An unsaved story that should remain here.');
  await expect(page.getByLabel('Larawan ng recipe (opsyonal)')).toBeVisible();
  await page.getByRole('button', {name: 'I-save ang draft', exact: true}).click();
  await page.reload();
  await expect(page.getByLabel('Pangalan ng recipe', {exact: true})).toHaveValue('Unpublished recipe');
  await expect(page).toHaveURL(/\/share$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ulamify.pantry')))).toContain('garlic');
});

test('switching cooking language preserves the step, timer deadline, and recipe language tags', async ({page}) => {
  await page.clock.install();
  await page.goto('/recipes/phase10-fixture/cook');
  await page.getByLabel('Timer minutes').fill('2'); await page.getByRole('button', {name: 'Start timer', exact: true}).click();
  await page.getByRole('button', {name: 'Next step →'}).click();
  await page.clock.runFor(10000);
  await language(page, 'fil');
  await expect(page.getByRole('heading', {name: 'Lutuin', exact: true})).toHaveAttribute('lang', 'fil');
  await expect(page.getByRole('timer')).toHaveText('01:50');
  await page.clock.runFor(10000); await expect(page.getByRole('timer')).toHaveText('01:40');
  await page.getByRole('button', {name: 'Tingnan ang orihinal'}).click();
  await expect(page.getByRole('heading', {name: 'Cook', exact: true})).toHaveAttribute('lang', 'en');
  await language(page, 'en');
  await expect(page.getByRole('heading', {name: 'Cook', exact: true})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Pause timer', exact: true})).toBeVisible();
});

test('Filipino public and admin pages fit narrow screens and keep admin selection', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('ulamify.language', 'fil'));
  await page.setViewportSize({width: 320, height: 844});
  for (const path of ['/', '/browse', '/community', '/shopping-list', '/cooks/' + member.id, '/share', '/forgot-password', '/admin', '/admin?view=reports&id=report-one']) {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
    await expect(page.getByRole('heading', {level: 1})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
    if (path === '/share' || path === '/admin?view=reports&id=report-one') await page.screenshot({scale: 'css', path: `test-results/phase10-${test.info().project.name}-${path === '/share' ? 'editor' : 'admin'}.png`, fullPage: true});
  }
  await expect(page.getByRole('region', {name: 'Ebidensya ng ulat'})).toContainText('Original report content.');
  await language(page, 'en');
  await expect(page).toHaveURL(/id=report-one/);
  await expect(page.getByRole('region', {name: 'Report evidence'})).toContainText('Original report content.');
  await page.getByRole('button', {name: 'Dismiss report'}).click();
  await expect(page.getByRole('dialog')).toContainText('The content will stay available.');
});
