import {test, expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import dotenv from 'dotenv';
import {createPool} from '../../server/src/db/pool.js';
import {readTestMail} from './auth-email';
import {waitForApiQuota} from './api-quota';

test.use({bypassCSP: true});
test('signup waits for an email link, confirms only on a button press and then opens setup', async ({page}, testInfo) => {
  test.setTimeout(150000); await waitForApiQuota(page);
  dotenv.config({path: new URL('../../server/.env', import.meta.url), quiet: true}); const pool = createPool();
  const username = 'confirm_' + randomUUID().slice(0, 11); const email = username + '@example.test'; const password = randomUUID() + ' fixture';
  try {
    await page.goto('/register'); await page.getByLabel('Display name').fill('Confirmation cook');
    await page.getByLabel('Username', {exact: true}).fill(username); await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', {exact: true}).fill(password); await page.getByLabel('Confirm password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Create my account →'}).click();
    await expect(page.getByRole('heading', {name: 'One last step.'})).toBeVisible();
    expect((await (await page.request.get('/api/auth/me')).json()).data).toBe(null);
    const message = await readTestMail(page, email, 'Confirm your Ulamify email');
    const url = message.Text.match(/https?:\/\/[^\s<>]+/)[0]; await page.goto(url);
    await expect(page.getByRole('heading', {name: 'Confirm your email.'})).toBeVisible();
    expect(new URL(page.url()).hash).toBe('');
    const [[pending]] = await pool.execute('SELECT email_verified_at FROM users WHERE email=?', [email]); expect(pending.email_verified_at).toBe(null);
    const issues = await new AxeBuilder({page}).include('main').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze(); expect(issues.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path: 'test-results/email-confirmation-' + testInfo.project.name + '.png', fullPage: true});
    await page.getByRole('button', {name: 'Confirm email', exact: true}).focus(); await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/welcome$/);
    expect((await (await page.request.get('/api/auth/me')).json()).data.username).toBe(username);
    await page.goto(url); await page.getByRole('button', {name: 'Confirm email', exact: true}).click();
    await expect(page.getByRole('alert')).toContainText('already used');
  } finally {await pool.execute('DELETE FROM users WHERE email=?', [email]); await pool.end();}
});
