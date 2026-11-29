import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.use({bypassCSP: true, reducedMotion: 'reduce'});
test.beforeEach(async ({page}) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname.slice(4);
    const data = path === '/auth/me' || path === '/admin/me' ? null : path === '/ingredients/aliases' ? {}
      : path === '/recipe-summaries' ? {items: [], page: 1, pageSize: 12, total: 0, totalPages: 0}
      : path === '/dashboard' ? {recipeCount: 0, cookCount: 0, searchCount: 0, topRated: [], recent: [], picks: [], ingredients: [], filters: {maxCost: null, maxTime: null}}
      : [];
    return route.fulfill({json: {success: true, data}});
  });
});

test('mobile bottom links navigate, identify the current page, and keep secondary controls in Menu', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/find');
  const bar = page.locator('.mobile-bottom-nav');
  await expect(bar).toBeVisible();
  await expect(bar.getByRole('link')).toHaveCount(6);
  await expect(bar.locator('[aria-current="page"]')).toHaveAttribute('href', '/find');
  for (const [path, label] of [['/browse', 'Browse'], ['/community', 'Community'], ['/saved', 'Saved'], ['/calendar', 'Calendar'], ['/shopping-list', 'List']]) {
    await bar.getByRole('link', {name: new RegExp('^' + label)}).click();
    await expect(page).toHaveURL(new RegExp(path + '$'));
    await expect(bar.locator('[aria-current="page"]')).toHaveAttribute('href', path);
    await expect(page.locator('#main-content')).toBeFocused();
    const rect = await bar.boundingBox();
    expect(Math.round(rect.y + rect.height)).toBe(844);
  }
  await page.getByRole('button', {name: 'Menu', exact: true}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Language / Wika')).toBeVisible();
  await expect(dialog.getByRole('link', {name: 'Share recipe', exact: true})).toBeVisible();
  await expect(dialog.getByRole('link', {name: 'Log in', exact: true})).toBeVisible();
  await expect(dialog.locator('.menu-primary-link:visible')).toHaveCount(0);
  await dialog.getByLabel('Language / Wika').selectOption('fil');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', {name: 'Menu', exact: true})).toBeFocused();
  await expect(bar).toHaveAccessibleName('Nabigasyon sa mobile');
  await expect(bar.getByText('Hanap', {exact: true})).toBeVisible();
  await expect(bar.getByText('Listahan', {exact: true})).toBeVisible();
  await expect(bar.getByRole('link', {name: 'Plano — Kalendaryo ng pagkain'})).toBeVisible();
  await bar.getByRole('link', {name: /^Mga recipe/}).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/browse$/);
  await expect(bar.locator('[aria-current="page"]')).toHaveAttribute('href', '/browse');
  await page.mouse.move(0, 0);
  await page.screenshot({path: `test-results/mobile-bottom-nav-${test.info().project.name}.png`});
});

test('bottom bar reserves its measured height, reflows with larger text, and leaves focused controls visible', async ({page}) => {
  await page.setViewportSize({width: 320, height: 844});
  await page.addInitScript(() => localStorage.setItem('ulamify.language', 'fil'));
  await page.goto('/register');
  const bar = page.locator('.mobile-bottom-nav');
  await expect(bar).toBeVisible();
  await page.addStyleTag({content: 'html {font-size:200% !important}'});
  await expect.poll(async () => page.evaluate(() => {
    const bar = document.querySelector('.mobile-bottom-nav');
    return Math.abs(parseFloat(getComputedStyle(document.querySelector('.app-shell')).paddingBottom) - bar.getBoundingClientRect().height) < 1;
  })).toBe(true);
  for (const link of await bar.getByRole('link').all()) {
    const rect = await link.boundingBox();
    expect(rect.width).toBeGreaterThanOrEqual(44);
    expect(rect.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const submit = page.locator('form button[type=submit]');
  await submit.focus();
  await expect(submit).toBeFocused();
  await expect.poll(async () => {const rect = await submit.boundingBox(); return rect.y + rect.height;}).toBeLessThanOrEqual((await bar.boundingBox()).y);
  await page.emulateMedia({forcedColors: 'active'});
  const first = bar.getByRole('link').first(); await first.focus();
  expect(await first.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe('none');
  await page.emulateMedia({forcedColors: 'none'});
  const audit = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(audit.violations).toEqual([]);
  await page.emulateMedia({media: 'print'});
  await expect(bar).toBeHidden();
});

test('desktop/tablet navigation and the separate admin desk retain their own navigation', async ({page}) => {
  await page.setViewportSize({width: 1600, height: 900});
  await page.goto('/browse');
  await expect(page.locator('.mobile-bottom-nav')).toBeHidden();
  await expect(page.getByRole('navigation', {name: 'Main navigation', exact: true})).toBeVisible();
  await page.setViewportSize({width: 800, height: 900});
  await expect(page.locator('.mobile-bottom-nav')).toBeHidden();
  await page.getByRole('button', {name: 'Menu', exact: true}).click();
  await expect(page.getByRole('dialog').locator('.menu-primary-link:visible')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/admin/login');
  await expect(page.getByRole('heading', {name: 'Administrator sign-in'})).toBeVisible();
  await expect(page.locator('.mobile-bottom-nav')).toHaveCount(0);
});
