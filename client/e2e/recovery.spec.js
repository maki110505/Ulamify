import {recipePage, unconfiguredPreferences} from './recipe-page';
import {test, expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import {createPool} from '../../server/src/db/pool.js';
import {createMysqlStore} from '../../server/src/data/mysql-store.js';
import {waitForApiQuota} from './api-quota';

test.beforeEach(async ({page}) => {test.setTimeout(90000); await waitForApiQuota(page);});

test('registration errors link to fields, preserve values and allow password managers', async ({page}) => {
  await page.goto('/register');
  await page.getByLabel('Display name').fill('Student Cook');
  await page.getByLabel('Username', {exact: true}).fill('valid_student');
  await page.getByLabel('Email address').fill('invalid-email');
  await page.getByLabel('Password', {exact: true}).fill('a memorable student password');
  await page.getByLabel('Confirm password', {exact: true}).fill('different password');
  await page.getByRole('button', {name: 'Create my account →'}).click();
  const summary = page.getByRole('alert');
  await expect(summary).toBeFocused();
  await summary.getByRole('link', {name: /^Email address:/}).click();
  await expect(page.getByLabel('Email address')).toBeFocused();
  await expect(page.getByLabel('Email address')).toHaveAttribute('aria-invalid', 'true');
  const email = 'form_' + randomUUID().slice(0, 10) + '@example.test';
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', {name: 'Create my account →'}).click();
  await expect(summary).toContainText('passwords don’t match');
  await summary.getByRole('link', {name: /^Confirm password:/}).click();
  await expect(page.getByLabel('Confirm password', {exact: true})).toBeFocused();
  await expect(page.getByLabel('Display name')).toHaveValue('Student Cook');
  await expect(page.getByLabel('Email address')).toHaveValue(email);
  // These fit the HTML character limit but exceed bcrypt's UTF-8 byte limit on the server.
  await page.getByLabel('Password', {exact: true}).fill('ä'.repeat(40));
  await page.getByLabel('Confirm password', {exact: true}).fill('ä'.repeat(40));
  await page.getByRole('button', {name: 'Create my account →'}).click();
  await expect(summary).toContainText('72 UTF-8 bytes');
  await summary.getByRole('link', {name: /^Password:/}).click();
  const password = page.getByLabel('Password', {exact: true});
  await expect(password).toBeFocused(); await expect(password).toHaveAttribute('aria-invalid', 'true');
  const descriptions = await password.getAttribute('aria-describedby');
  expect(descriptions.split(' ').length).toBe(2);
  await expect(password).toHaveAttribute('autocomplete', 'new-password');
});

test('recipe field errors identify the ingredient row and clear when that row is removed', async ({page}) => {
  await page.route('**/api/my/preferences', route => route.fulfill({json: {success: true, data: unconfiguredPreferences}}));
  await page.route('**/api/auth/me', route => route.fulfill({json: {success: true, data: {id: 'form-member', displayName: 'Form member', role: 'user'}}}));
  await page.route('**/api/favorite-ids', route => route.fulfill({json: {success: true, data: []}}));
  await page.route('**/api/recipe-summaries?*', route => route.fulfill({json: {success: true, data: recipePage(route, [])}}));
  await page.goto('/share');
  await page.getByLabel('Recipe name', {exact: true}).fill('Ingredient error test');
  await page.getByLabel('A little story behind it').fill('A recipe for checking ingredient error links.');
  await page.getByLabel('Quantity', {exact: true}).fill('2');
  await page.getByLabel('Step title', {exact: true}).fill('Cook');
  await page.getByLabel('Instructions', {exact: true}).fill('Cook everything thoroughly.');
  await page.getByRole('button', {name: '+ Add ingredient', exact: true}).click();
  await page.getByLabel('Quantity', {exact: true}).nth(1).fill('4');
  await page.getByLabel('Ingredient', {exact: true}).nth(1).fill('garlic');
  await page.getByRole('button', {name: 'Publish recipe →'}).click();
  await page.getByRole('alert').getByRole('link', {name: /^Ingredient 1: Ingredient:/}).click();
  await expect(page.getByLabel('Ingredient', {exact: true}).first()).toBeFocused();
  await expect(page.getByLabel('Ingredient', {exact: true}).first()).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', {name: 'Remove ingredient 1', exact: true}).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByLabel('Ingredient', {exact: true})).toHaveValue('garlic');
  await expect(page.getByLabel('Ingredient', {exact: true})).not.toHaveAttribute('aria-invalid', 'true');
});

for (const admin of [false, true]) test((admin ? 'admin' : 'member') + ' recovery delivers SMTP mail, updates the password and rejects reuse', async ({page}, testInfo) => {
  dotenv.config({path: new URL('../../server/.env', import.meta.url), quiet: true});
  const pool = createPool(); const store = createMysqlStore(pool);
  const username = 'recovery_browser_' + randomUUID().slice(0, 9); const original = randomUUID() + ' original'; const password = randomUUID() + ' new';
  const user = await store.createUser({username, displayName: 'Recovery browser cook', email: username + '@example.test'}, await bcrypt.hash(original, 12));
  const login = admin ? '/admin/login' : '/login'; const resetPath = admin ? '/admin/reset-password' : '/reset-password';
  try {
    if (admin) await pool.execute("UPDATE users SET role='admin' WHERE id=?", [user.id]);
    await page.goto(login); await page.getByLabel('Email address').fill(user.email); await page.getByLabel('Password', {exact: true}).fill(original);
    await page.getByRole('button', {name: admin ? 'Sign in to the desk →' : 'Log in →'}).click();
    await expect(page).toHaveURL(admin ? /\/admin$/ : /my-recipes/);
    const cookies = await page.context().cookies(); const cookieName = admin ? 'ulamify.desk.sid' : 'ulamify.sid';
    const previous = cookies.find(cookie => cookie.name === cookieName);
    await page.goto(admin ? '/admin/forgot-password' : '/forgot-password');
    await page.getByLabel('Email address').fill(user.email); await page.getByRole('button', {name: 'Send reset link', exact: true}).click();
    await expect(page.getByRole('heading', {name: 'Check your inbox.'})).toBeVisible();
    let messageId;
    await expect.poll(async () => {
      const response = await page.request.get('http://127.0.0.1:8025/api/v1/messages'); const inbox = await response.json();
      const message = inbox.messages.find(row => row.Subject === 'Reset your Ulamify password' && row.To.some(recipient => recipient.Address === user.email));
      messageId = message?.ID; return !!messageId;
    }, {timeout: 20000}).toBe(true);
    const message = await (await page.request.get('http://127.0.0.1:8025/api/v1/message/' + messageId)).json();
    const address = message.Text.match(/https?:\/\/\S+#token=[A-Za-z0-9_-]{43}/)?.[0];
    expect(new URL(address).pathname).toBe(resetPath);
    expect(new URL(address).origin).toBe(new URL(page.url()).origin);
    await page.goto(address);
    await expect(page).toHaveURL(new RegExp(resetPath + '$'));
    await page.getByLabel('New password', {exact: true}).fill(password); await page.getByLabel('Confirm new password', {exact: true}).fill('a different password');
    await page.getByRole('button', {name: 'Update password', exact: true}).click();
    await expect(page.getByRole('alert')).toContainText('passwords don’t match');
    await expect(page.getByLabel('New password', {exact: true})).toHaveValue(password);
    await page.getByLabel('Confirm new password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Update password', exact: true}).click();
    await expect(page.getByRole('heading', {name: 'Your password has been updated.'})).toBeVisible();
    const oldSession = await page.request.get(admin ? '/api/admin/me' : '/api/auth/me', {headers: {Cookie: cookieName + '=' + previous.value}});
    expect((await oldSession.json()).data).toBe(null);
    await page.getByRole('link', {name: admin ? 'Return to administrator sign-in' : 'Return to log in'}).click();
    await page.getByLabel('Email address').fill(user.email); await page.getByLabel('Password', {exact: true}).fill(password);
    await page.getByRole('button', {name: admin ? 'Sign in to the desk →' : 'Log in →'}).click();
    await expect(page).toHaveURL(admin ? /\/admin$/ : /my-recipes/);
    if (admin) expect((await (await page.request.get('/api/auth/me')).json()).data).toBe(null);
    await page.goto(address);
    await page.getByLabel('New password', {exact: true}).fill(password); await page.getByLabel('Confirm new password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Update password', exact: true}).click();
    await expect(page.getByRole('alert')).toContainText('invalid or expired');
    await page.screenshot({path: 'test-results/recovery-' + (admin ? 'admin-' : 'member-') + testInfo.project.name + '.png', fullPage: true});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {await pool.execute('DELETE FROM users WHERE id=?', [user.id]); await pool.end();}
});
