import {chromium} from 'playwright';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {writeFile, mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import {createPool} from '../server/src/db/pool.js';
import {createMysqlStore} from '../server/src/data/mysql-store.js';
import {createApp} from '../server/src/app.js';

dotenv.config({path: new URL('../server/.env', import.meta.url), quiet: true});
const pool = createPool();
const store = createMysqlStore(pool);
const report = {browser: '', mode: process.argv.includes('--baseline') ? 'before' : 'after',
  conditions: 'Local production build, unthrottled Edge, 900px height, reduced motion, CSP bypass for text-spacing injection. Each width uses a fresh context. Later routes may reuse cached assets. Layout shift is an observed sum, not session-window CLS. Interaction duration is one Event Timing sample, not field INP.',
  measurements: [], keyboard: {}, interaction: []};
const users = [];
let recipeId;
let server;
let browser;
const password = randomUUID() + ' temporary';
try {
  const username = 'audit_' + randomUUID().slice(0, 12);
  const user = await store.createUser({username, displayName: 'Accessibility fixture', email: username + '@example.test'}, await bcrypt.hash(password, 12));
  users.push(user.id);
  await pool.execute("UPDATE users SET role='admin' WHERE id=?", [user.id]);
  recipeId = await store.saveRecipe({title: 'Accessibility review recipe', description: 'A temporary recipe used to verify accessible layouts.',
    note: '', image: 'adobo', category: 'Chicken', time: 20, cost: 120, servings: 2,
    ingredients: [{name: 'chicken', quantity: '1 kg'}], steps: [{title: 'Cook thoroughly', text: 'Cook the chicken thoroughly before serving.'}]}, user.id);
  server = createApp({pool, secret: randomUUID() + randomUUID(), origins: ['http://127.0.0.1:5489']}).listen(5489, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:5489';
  browser = await chromium.launch({channel: 'msedge'});
  report.browser = browser.version();
  for (const width of [1440, 390, 320]) {
    // Allow the audit's text-spacing stylesheet. Production CSP stays enabled in the app.
    const context = await browser.newContext({viewport: {width, height: 900}, reducedMotion: 'reduce', bypassCSP: true});
    await context.addInitScript(() => {
      window.auditMetrics = {lcp: null, shifts: 0};
      new PerformanceObserver(list => {for (const e of list.getEntries()) window.auditMetrics.lcp = e.startTime;}).observe({type: 'largest-contentful-paint', buffered: true});
      new PerformanceObserver(list => {for (const e of list.getEntries()) if (!e.hadRecentInput) window.auditMetrics.shifts += e.value;}).observe({type: 'layout-shift', buffered: true});
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const route of ['/', '/find', '/browse', '/recipes/' + recipeId, '/recipes/' + recipeId + '/cook', '/login', '/register', '/saved', '/admin/login', '/share', '/admin']) {
      if (route === '/share') {
        for (const endpoint of ['/auth/login', '/admin/login']) {
          const response = await context.request.post(base + '/api' + endpoint, {headers: {Origin: base}, data: {email: user.email, password}});
          if (!response.ok()) throw Error('Fixture sign-in failed');
        }
      }
      const quota = await context.request.get(base + '/api/health');
      const rate = quota.headers().ratelimit || '';
      if (Number(/r=(\d+)/.exec(rate)?.[1] || 0) < 40) {console.log('Waiting for audit request quota'); await page.waitForTimeout((Number(/t=(\d+)/.exec(rate)?.[1] || 60) + 1) * 1000);}
      console.log(report.mode + ' audit: ' + width + ' ' + route.replace(recipeId, ':fixture'));
      await page.goto(base + route);
      await page.waitForLoadState('networkidle');
      await page.evaluate(() => document.fonts.ready);
      const measurements = await page.evaluate(() => ({
        headingCount: document.querySelectorAll('h1').length,
        overflow: document.documentElement.scrollWidth > innerWidth,
        resourceBytes: performance.getEntriesByType('resource').reduce((sum, r) => sum + r.encodedBodySize, 0),
        domReadyMs: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,
        ...window.auditMetrics,
      }));
      await page.addStyleTag({content: '* {line-height:1.5 !important;letter-spacing:.12em !important;word-spacing:.16em !important} p {margin-bottom:2em !important}'});
      const textSpacingOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      const clippedHeroAction = await page.evaluate(() => {
        const hero = document.querySelector('.hero');
        const button = hero?.querySelector('.button');
        return Boolean(button && button.getBoundingClientRect().bottom > hero.getBoundingClientRect().bottom);
      });
      report.measurements.push({width, route: route.replace(recipeId, ':fixture'), ...measurements, textSpacingOverflow, clippedHeroAction});
    }
    await page.goto(base + '/browse');
    await page.waitForLoadState('networkidle');
    await page.getByRole('searchbox').fill('Accessibility review recipe');
    await page.evaluate(() => {
      window.auditClicks = [];
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) if (e.name === 'click' && e.interactionId) window.auditClicks.push(e.duration);
      }).observe({type: 'event', durationThreshold: 16, buffered: true});
    });
    const choice = page.getByRole('button', {name: /Accessibility review recipe/});
    await choice.focus();
    await page.keyboard.press('Enter');
    await page.locator('#preview-title').waitFor();
    report.keyboard['preview-focus-' + width] = await page.locator('#preview-title').evaluate(el => el === document.activeElement);
    report.interaction.push({width, clickDurationsMs: await page.evaluate(() => window.auditClicks)});
    await page.getByRole('button', {name: 'Back to results'}).click();
    report.keyboard['preview-return-' + width] = await choice.evaluate(el => el === document.activeElement);
    await context.clearCookies();
    await page.goto(base + '/login');
    await page.waitForLoadState('networkidle');
    await page.getByRole('link', {name: 'Skip to content'}).focus();
    await page.keyboard.press('Enter');
    report.keyboard['skip-' + width] = await page.locator('#main-content').evaluate(el => el === document.activeElement);
    const menu = page.getByRole('button', {name: 'Menu', exact: true});
    if (await menu.isVisible()) {
      await menu.click();
      await page.keyboard.press('Tab');
      report.keyboard['menu-trap-' + width] = await page.getByRole('dialog').evaluate(el => el.contains(document.activeElement));
      await page.keyboard.press('Escape');
      report.keyboard['menu-return-' + width] = await menu.evaluate(el => el === document.activeElement);
    }
    await page.getByLabel('Email address', {exact: true}).focus();
    await page.keyboard.type('keyboard@example.test');
    await page.keyboard.press('Tab');
    report.keyboard['email-to-password-' + width] = await page.getByLabel('Password', {exact: true}).evaluate(el => el === document.activeElement);
    report.keyboard['reduced-motion-' + width] = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches && getComputedStyle(document.documentElement).scrollBehavior === 'auto');
    if (report.mode === 'after') {
      await mkdir(new URL('../test-results/upgrade-11/', import.meta.url), {recursive: true});
      await page.screenshot({path: fileURLToPath(new URL('../test-results/upgrade-11/login-' + width + '.png', import.meta.url)), fullPage: true});
    }
    report.keyboard['errors-' + width] = errors;
    await context.close();
  }
  await mkdir(new URL('./results/', import.meta.url), {recursive: true});
  await writeFile(new URL('./results/upgrade-11-' + report.mode + '.json', import.meta.url), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({mode: report.mode, routes: report.measurements.length, home: report.measurements.filter(row => row.route === '/')}));
  if (report.mode === 'after' && (report.measurements.some(m => m.overflow || m.textSpacingOverflow || m.clippedHeroAction || m.headingCount !== 1)
    || Object.values(report.keyboard).some(v => v === false || (Array.isArray(v) && v.length)))) throw Error('Accessibility baseline checks found unresolved issues');
} finally {
  if (browser) await browser.close();
  if (server) {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
  if (recipeId) await pool.execute('DELETE FROM recipes WHERE id=?', [recipeId]);
  for (const id of users) await pool.execute('DELETE FROM users WHERE id=?', [id]);
  await pool.end();
}

