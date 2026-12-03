import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import {createPool} from '../../server/src/db/pool.js';
import {createMysqlStore} from '../../server/src/data/mysql-store.js';
import {waitForApiQuota} from './api-quota';
import {confirmTestSignup} from './auth-email';

test.use({bypassCSP: true, reducedMotion: 'reduce'});
test('setup preview runs without an account, writes no API data, and leaves the working pantry alone', async ({page}) => {
  const requests = [];
  await page.addInitScript(() => {
    if (!localStorage.getItem('preview-test-initialized')) {
      localStorage.setItem('ulamify.pantry', '["vinegar"]');
      localStorage.setItem('ulamify.pantry.owner', 'existing-cook');
      localStorage.setItem('preview-test-initialized', '1');
    }
  });
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname.slice(4);
    requests.push({method: route.request().method(), path});
    const data = path === '/categories' ? ['Chicken', 'Vegetables'] : ['chicken', 'garlic'];
    return route.fulfill({json: {success: true, data}});
  });
  await page.goto('/preview/setup');
  await expect(page.getByRole('heading', {name: 'What brings you here?'})).toBeFocused();
  await expect(page.locator('.setup-panel').getByText('Preview only — no account needed and nothing is saved.', {exact: true}).first()).toBeVisible();
  await page.getByRole('checkbox', {name: /Use the ingredients I have/}).check();
  const next = () => page.getByRole('button', {name: 'Next', exact: true}).click();
  await next(); await page.getByRole('radio', {name: '₱150 or less', exact: true}).check();
  await next(); await page.getByRole('checkbox', {name: 'Chicken', exact: true}).check();
  await next(); await page.getByRole('checkbox', {name: 'garlic', exact: true}).check();
  await next(); await expect(page.locator('.setup-review')).toContainText('garlic');
  await page.getByRole('button', {name: 'Back', exact: true}).click();
  await expect(page.getByRole('checkbox', {name: 'garlic', exact: true})).toBeChecked();
  await next(); await page.getByRole('button', {name: 'Finish preview', exact: true}).click();
  await expect(page.getByRole('status')).toContainText('Nothing was saved to an account or the database.');
  await expect(page).toHaveURL(/\/preview\/setup$/);
  expect(requests.length).toBeGreaterThan(0);
  expect(requests.every(request => request.method === 'GET' && (request.path === '/categories' || request.path === '/ingredients'))).toBe(true);
  expect(await page.evaluate(() => [localStorage.getItem('ulamify.pantry'), localStorage.getItem('ulamify.pantry.owner')])).toEqual(['["vinegar"]', 'existing-cook']);
  await page.getByRole('button', {name: 'Try again', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'What brings you here?'})).toBeVisible();
  await expect(page.getByRole('checkbox', {name: /Use the ingredients I have/})).not.toBeChecked();
  expect(await page.evaluate(() => [localStorage.getItem('ulamify.pantry'), localStorage.getItem('ulamify.pantry.owner')])).toEqual(['["vinegar"]', 'existing-cook']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('new signup completes five steps, resumes a private draft, and immediately personalizes Find', async ({page}, info) => {
  test.setTimeout(120000); await waitForApiQuota(page);
  dotenv.config({path: new URL('../../server/.env', import.meta.url), quiet: true});
  const pool = createPool(); const store = createMysqlStore(pool);
  const username = 'welcome_' + randomUUID().slice(0, 10); const email = username + '@example.test'; const password = randomUUID() + ' temporary';
  let userId; const title = 'Onboarding fixture ' + username;
  try {
    await page.goto('/register');
    await page.getByLabel('Display name').fill('Setup browser cook'); await page.getByLabel('Username', {exact: true}).fill(username);
    await page.getByLabel('Email address').fill(email); await page.getByLabel('Password', {exact: true}).fill(password); await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button', {name: 'Create my account →'}).click(); await confirmTestSignup(page, email);
    userId = (await (await page.request.get('/api/auth/me')).json()).data.id;
    await store.saveRecipe({title, description: 'Temporary recipe for personalized discovery.', category: 'Chicken', image: null, cost: 120, time: 20, servings: 2, note: '',
      ingredients: [{name: 'chicken', quantity: '500 g'}, {name: 'garlic', quantity: '4 cloves'}], steps: [{title: 'Cook', text: 'Cook the chicken thoroughly.'}]}, userId);
    await expect(page.getByRole('heading', {name: 'What brings you here?'})).toBeFocused();
    await expect(page.locator('.mobile-bottom-nav')).toHaveCount(0);
    await page.getByRole('checkbox', {name: /Use the ingredients I have/}).check();
    await page.getByRole('checkbox', {name: /Keep everyday cooking affordable/}).check();
    await page.getByRole('checkbox', {name: /Share what I cook at home/}).check();
    const next = () => page.getByRole('button', {name: 'Next', exact: true}).click();
    await next(); await expect(page.getByRole('heading', {name: 'Your budget and time'})).toBeFocused();
    await page.getByRole('radio', {name: '₱150 or less', exact: true}).check();
    await page.getByRole('radio', {name: '30 minutes or less', exact: true}).check();
    await next(); await page.getByRole('checkbox', {name: 'Chicken', exact: true}).check();
    await page.getByRole('button', {name: 'Save and finish later', exact: true}).click();
    await expect(page).toHaveURL(/\/find$/); await page.reload();
    await expect(page).toHaveURL(/\/find$/);
    await page.getByRole('link', {name: 'Continue setup', exact: true}).click();
    await expect(page.getByRole('heading', {name: 'Dishes you enjoy'})).toBeVisible();
    await expect(page.getByRole('checkbox', {name: 'Chicken', exact: true})).toBeChecked();
    await page.getByRole('button', {name: 'Back', exact: true}).click();
    await expect(page.getByRole('radio', {name: '₱150 or less', exact: true})).toBeChecked();
    await next(); await next();
    const search = page.getByLabel('Search ingredients', {exact: true});
    await search.fill('bawang'); await page.getByRole('checkbox', {name: 'garlic', exact: true}).check();
    await search.fill('manok'); await page.getByRole('checkbox', {name: 'chicken', exact: true}).check();
    await next(); await expect(page.getByRole('heading', {name: 'Looks like your kind of cooking.'})).toBeFocused();
    await expect(page.locator('.setup-review')).toContainText('garlic'); await expect(page.locator('.setup-review')).toContainText('₱150');
    expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
    await page.screenshot({path: `test-results/onboarding-review-${info.project.name}.png`});
    await page.getByRole('button', {name: 'Find my recipes', exact: true}).click();
    await expect(page).toHaveURL(/\/find$/);
    await expect(page.locator('.preferences-summary')).toContainText('Chicken');
    await expect(page.getByLabel('Budget per recipe', {exact: true})).toHaveValue('150');
    await expect(page.getByLabel('Maximum cooking time', {exact: true})).toHaveValue('30');
    await expect(page.locator('.recipe-row').filter({hasText: title})).toContainText('100%');
    await expect(page.getByRole('link', {name: 'Share your own recipe'})).toBeVisible();
    await page.getByRole('button', {name: 'Remove garlic', exact: true}).click();
    await page.reload();
    await expect(page.getByRole('button', {name: 'Remove chicken', exact: true})).toBeVisible();
    await expect(page.getByRole('button', {name: 'Remove garlic', exact: true})).toHaveCount(0);
    await page.goto('/welcome'); await expect(page).toHaveURL(/\/find$/);
    await page.goto('/preferences'); await expect(page.getByRole('heading', {name: 'What brings you here?'})).toBeVisible();
    await page.getByRole('checkbox', {name: /Keep everyday cooking affordable/}).uncheck();
    await page.getByRole('button', {name: 'Save and finish later', exact: true}).click();
    // A click dispatches the request; navigation confirms that the awaited save finished.
    await expect(page).toHaveURL(/\/find$/);
    const prefs = (await (await page.request.get('/api/my/preferences')).json()).data;
    expect(prefs.preferences.goals).toContain('budget'); expect(prefs.draft.goals).not.toContain('budget');
    await page.goto('/my-recipes'); await page.getByRole('button', {name: 'Log out', exact: true}).click();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('ulamify.pantry') || '[]'))).toEqual([]);
    await page.goto('/login'); await page.getByLabel('Email address').fill(email); await page.getByLabel('Password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Log in →'}).click(); await expect(page).toHaveURL(/my-recipes/);
    await expect(page.getByRole('link', {name: 'Continue setup', exact: true})).toHaveCount(0);
    await page.goto('/find'); await expect(page.getByLabel('Budget per recipe', {exact: true})).toHaveValue('150');
    await page.getByRole('button', {name: 'Show all recipes', exact: true}).click();
    await expect(page.getByLabel('Budget per recipe', {exact: true})).toHaveValue('');
  } finally {
    if (!userId) userId = (await store.userByEmail(email))?.id;
    if (userId) {await pool.execute('DELETE FROM recipes WHERE author_id=?', [userId]); await pool.execute('DELETE FROM users WHERE id=?', [userId]);}
    await pool.end();
  }
});

test('unfinished setup is optional on login, skip is permanent, and Filipino steps reflow at 320 pixels', async ({page}, info) => {
  test.setTimeout(90000); await waitForApiQuota(page);
  dotenv.config({path: new URL('../../server/.env', import.meta.url), quiet: true}); const pool = createPool(); const store = createMysqlStore(pool);
  const username = 'skip_' + randomUUID().slice(0, 10); const password = randomUUID() + ' temporary';
  const user = await store.createUser({username, displayName: 'Skip browser cook', email: username + '@example.test'}, await bcrypt.hash(password, 12), {onboarding: true});
  try {
    await page.goto('/login'); await page.getByLabel('Email address').fill(user.email); await page.getByLabel('Password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Log in →'}).click(); await expect(page).toHaveURL(/my-recipes/);
    await page.getByRole('link', {name: 'Continue setup', exact: true}).click();
    await page.setViewportSize({width: 320, height: 844}); await page.getByLabel('Language / Wika').selectOption('fil');
    await page.addStyleTag({content: 'html {font-size:200% !important}'});
    for (let step = 1; step <= 5; step++) {
      await expect(page.getByRole('progressbar')).toHaveAttribute('value', String(step));
      await expect(page.getByRole('heading', {level: 1})).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (step < 5) await page.getByRole('button', {name: 'Laktawan ang hakbang', exact: true}).click();
    }
    await page.screenshot({path: `test-results/onboarding-filipino-${info.project.name}.png`});
    expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
    await page.getByRole('button', {name: 'Laktawan ang setup', exact: true}).click();
    await expect(page).toHaveURL(/\/find$/);
    expect((await (await page.request.get('/api/my/preferences')).json()).data.status).toBe('skipped');
    await page.goto('/welcome'); await expect(page).toHaveURL(/\/find$/);
    await expect(page.getByRole('link', {name: 'Ituloy ang setup', exact: true})).toHaveCount(0);
  } finally {await pool.execute('DELETE FROM users WHERE id=?', [user.id]); await pool.end();}
});

test('a failed autosave keeps keyboard selections and can be retried without losing the step', async ({page}) => {
  let fail = true; let releaseAliases; const aliasGate = new Promise(resolve => {releaseAliases = resolve;});
  let record = {eligible: true, status: 'pending', revision: 0, step: 1,
    draft: {goals: [], maxCost: null, maxTime: null, categories: [], pantry: []},
    preferences: {goals: [], maxCost: null, maxTime: null, categories: [], pantry: []}};
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname.slice(4);
    let data;
    if (path === '/auth/me') data = {id: 'setup-fixture', displayName: 'Setup cook', role: 'user'};
    else if (path === '/my/preferences') {
      if (route.request().method() === 'PUT') {
        if (fail) return route.fulfill({status: 503, json: {success: false, error: {message: 'We couldn’t reach the kitchen. Check your connection and try again.'}}});
        const input = route.request().postDataJSON(); record = {...record, step: input.step, revision: record.revision + 1, draft: input.choices};
      }
      data = record;
    } else if (path === '/ingredients/aliases') {await aliasGate; data = {};}
    else data = [];
    return route.fulfill({json: {success: true, data}});
  });
  await page.goto('/welcome');
  const choice = page.getByRole('checkbox', {name: /Keep everyday cooking affordable/});
  await choice.focus(); await page.keyboard.press('Space'); await expect(choice).toBeChecked();
  const aliasesLoaded = page.waitForResponse(response => response.url().endsWith('/api/ingredients/aliases'));
  releaseAliases(); await aliasesLoaded;
  await expect(choice).toBeChecked();
  await expect(page.getByRole('alert')).toContainText('Check your connection');
  await expect(choice).toBeChecked();
  fail = false;
  await page.getByRole('button', {name: 'Next', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Your budget and time'})).toBeFocused();
  expect(record.draft.goals).toEqual(['budget']);
});
