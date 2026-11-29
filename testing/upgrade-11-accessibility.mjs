import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {writeFile, mkdir} from 'node:fs/promises';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import {createPool} from '../server/src/db/pool.js';
import {createMysqlStore} from '../server/src/data/mysql-store.js';
import {createApp} from '../server/src/app.js';

// Real local API + temporary records. No account credentials or reset tokens are recorded.
dotenv.config({path: new URL('../server/.env', import.meta.url), quiet: true});
const pool = createPool(); const store = createMysqlStore(pool);
const adminOnly = process.argv.includes('--admin-only');
const headersOnly = process.argv.includes('--headers-only');
const report = {browser: '', axe: '', conditions: 'Local production build; Edge; reduced motion; 1440x900 and 320x900; English and Filipino. CSS injection bypasses CSP only in the audit context.',
  generatedAt: new Date().toISOString(),
  criteria: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], scans: [], modes: [], errors: [],
  limitations: ['Automated axe checks are partial, not a WCAG conformance evaluation.', 'No human screen reader, native browser zoom, physical device, or participant usability session performed. Synthetic font scaling and forced-colors emulation do not replace these.']};
let browser, server, user, recipeId;
try {
  const username = 'a11y_' + randomUUID().slice(0, 12); const password = randomUUID() + ' temporary';
  user = await store.createUser({username, displayName: 'Accessibility review cook', email: username + '@example.test'}, await bcrypt.hash(password, 12));
  await pool.execute("UPDATE users SET role='admin' WHERE id=?", [user.id]);
  recipeId = await store.saveRecipe({title: 'Accessibility sample dish', description: 'A temporary dish for accessibility checks.',
    category: 'Chicken', image: null, cost: 50, time: 20, servings: 2, note: '', originalLanguage: 'en',
    ingredients: [{name: 'chicken', quantity: '500 g'}, {name: 'garlic', quantity: '4 cloves'}],
    steps: [{title: 'Prepare', text: 'Prepare the ingredients.'}, {title: 'Cook', text: 'Cook the chicken thoroughly.'}]}, user.id);
  await pool.execute('INSERT INTO favorites(user_id,recipe_id) VALUES(?,?)', [user.id, recipeId]);
  server = createApp({pool, origins: ['http://127.0.0.1:5490'], secret: randomUUID() + randomUUID()}).listen(5490, '127.0.0.1');
  await once(server, 'listening'); const base = 'http://127.0.0.1:5490';
  browser = await chromium.launch({channel: 'msedge'}); report.browser = browser.version();
  for (const width of adminOnly ? [320] : [1440, 320]) for (const language of adminOnly ? ['en'] : ['en', 'fil']) {
    const context = await browser.newContext({viewport: {width, height: 900}, reducedMotion: 'reduce', bypassCSP: true});
    await context.addInitScript(language => localStorage.setItem('ulamify.language', language), language);
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(error.message));
    async function quota() {
      const res = await context.request.get(base + '/api/health');
      const rate = res.headers().ratelimit || '';
      if (Number(/r=(\d+)/.exec(rate)?.[1] || 0) < 35) {
        const seconds = Number(/t=(\d+)/.exec(rate)?.[1] || 60) + 1;
        console.log('Waiting for the audit API quota');
        // Small waits keep this test interruptible.
        for (let waited = 0; waited < seconds; waited += 5) await page.waitForTimeout(Math.min(5, seconds - waited) * 1000);
      }
    }
    async function scan(label) {
      const result = await new AxeBuilder({page}).withTags(report.criteria).analyze();
      report.axe = result.testEngine.version;
      report.scans.push({width, language, route: label, violations: result.violations.map(rule => ({id: rule.id, impact: rule.impact,
        description: rule.description, nodes: rule.nodes.map(node => ({target: node.target, failureSummary: node.failureSummary}))})),
        incomplete: result.incomplete.map(rule => ({id: rule.id, targets: rule.nodes.map(node => node.target)}))});
    }
    const paths = ['/', '/browse', '/find', '/community', '/recipes/' + recipeId, '/recipes/' + recipeId + '/cook',
      '/login', '/register', '/forgot-password', '/reset-password', '/admin/login', '/shopping-list', '/saved', '/my-recipes', '/share', '/cooks/' + user.id, '/admin'];
    for (const path of adminOnly ? ['/admin'] : headersOnly ? ['/browse', '/find', '/shopping-list', '/share', '/admin'] : paths) {
      await quota();
      if (path === '/saved' || adminOnly || (headersOnly && path === '/share')) for (const endpoint of ['/auth/login', '/admin/login']) {
        const response = await context.request.post(base + '/api' + endpoint, {headers: {Origin: base}, data: {email: user.email, password}});
        if (!response.ok()) throw Error('Accessibility fixture sign-in failed');
      }
      const label = path.replaceAll(recipeId, ':recipe').replaceAll(user.id, ':cook');
      console.log(`Accessibility ${width} ${language} ${label}`);
      await page.goto(base + path); await page.waitForLoadState('networkidle'); await page.evaluate(() => document.fonts.ready);
      await scan(label);
      if (['/browse', '/find', '/share', '/admin', '/shopping-list'].includes(path)) {
        // Synthetic 200% default text size, then forced-colors; keep each mode independent.
        const style = await page.addStyleTag({content: 'html {font-size: 200% !important}'});
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const rootTextSize = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
        const crampedText = await page.evaluate(() => [...document.querySelectorAll('main .small,main .field > label,main .button')].filter(el => {
          const s = getComputedStyle(el); return el.getClientRects().length && parseFloat(s.lineHeight) < parseFloat(s.fontSize) * 1.1;
        }).map(el => ({tag: el.tagName, class: el.className})));
        const textOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        const overflowElements = textOverflow ? await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => {
          const rect = el.getBoundingClientRect(); return rect.width && (rect.right > innerWidth + 1 || rect.left < -1);
        }).slice(0, 16).map(el => ({tag: el.tagName, class: el.className, text: el.textContent.slice(0, 100), width: el.getBoundingClientRect().width}))) : [];
        if (textOverflow) {
          await mkdir(new URL('../test-results/upgrade-11/', import.meta.url), {recursive: true});
          await page.screenshot({path: new URL('../test-results/upgrade-11/text-overflow-' + width + '-' + language + '.png', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true});
        }
        await style.evaluate(el => el.remove());
        await page.emulateMedia({forcedColors: 'active'});
        const control = page.locator('main button:visible,main input:visible,main a:visible').first();
        let focusVisible = null;
        if (await control.count()) {
          await control.focus();
          focusVisible = await control.evaluate(el => {const s = getComputedStyle(el); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2;});
        }
        report.modes.push({width, language, route: label, rootTextSize, crampedText, syntheticText200Overflow: textOverflow, overflowElements, forcedColorsFocusedOutline: focusVisible});
        await page.emulateMedia({forcedColors: 'none'});
      }
      if (path === '/share') {
        const upload = page.locator('input[type=file]');
        if (await upload.count()) await upload.setInputFiles({name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid image')});
        await scan(label + ':upload-error');
      }
      if (path === '/saved') {
        await page.locator('.saved-collection-rail .button').filter({hasText: language === 'fil' ? 'Bagong koleksiyon' : 'New collection'}).click();
        await scan(label + ':create-dialog');
        await page.keyboard.press('Escape');
      }
    }
    await context.close();
  }
  await mkdir(new URL('./results/', import.meta.url), {recursive: true});
  await writeFile(new URL('./results/upgrade-11-accessibility' + (adminOnly ? '-followup' : headersOnly ? '-headers' : '') + '.json', import.meta.url), JSON.stringify(report, null, 2));
  const violations = report.scans.reduce((n, scan) => n + scan.violations.length, 0);
  const modeFailures = report.modes.filter(mode => mode.syntheticText200Overflow || mode.forcedColorsFocusedOutline === false || mode.crampedText.length);
  console.log(JSON.stringify({scans: report.scans.length, violations, modeFailures, errors: report.errors}));
  if (violations || report.errors.length || modeFailures.length) process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
  if (user) {await pool.execute('DELETE FROM recipes WHERE author_id=?', [user.id]); await pool.execute('DELETE FROM users WHERE id=?', [user.id]);}
  await pool.end();
}
