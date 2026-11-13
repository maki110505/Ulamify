import { test, expect } from '@playwright/test';
import { waitForApiQuota } from './api-quota';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { createPool } from '../../server/src/db/pool.js';
import { createMysqlStore } from '../../server/src/data/mysql-store.js';

test('members report reviews and admins resolve reports and manage account bans', async ({page}) => {
  test.setTimeout(90000);
  await waitForApiQuota(page);
  dotenv.config({path: new URL('../../server/.env', import.meta.url), quiet: true});
  const pool = createPool();
  const store = createMysqlStore(pool);
  const users = [];
  const reportIds = [];
  let recipeId;
  const password = 'temporary browser moderation password';
  async function user(role) {
    const username = 'browser_' + randomUUID().slice(0, 18);
    const created = await store.createUser({username, displayName: username, email: username + '@example.test'}, await bcrypt.hash(password, 12));
    users.push(created);
    if (role === 'admin') await pool.execute("UPDATE users SET role='admin' WHERE id=?", [created.id]);
    return created;
  }
  async function login(account) {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.getByLabel('Email address').fill(account.email);
    await page.getByLabel('Password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Log in →'}).click();
    await expect(page).toHaveURL(/my-recipes/);
  }
  try {
    const owner = await user('user');
    const member = await user('user');
    const admin = await user('admin');
    recipeId = await store.saveRecipe({title: 'Moderation ' + randomUUID().slice(0,8),
      description: 'Temporary browser moderation recipe.', note: '', image: 'adobo',
      time: 20, cost: 100, servings: 2, category: 'Chicken',
      ingredients: [{name: 'chicken', quantity: '1 kg'}], steps: [{title: 'Cook', text: 'Cook the chicken thoroughly.'}]}, owner.id);
    await store.createReview(recipeId, member.id, {rating: 4, text: 'Browser moderation review.'});
    await login(owner);
    await page.goto('/recipes/' + recipeId);
    await page.getByRole('button', {name: 'Report review', exact: true}).click();
    await page.getByLabel('Reason', {exact: true}).selectOption('Spam');
    await page.getByLabel('Tell us more (optional)').fill('Browser moderation report.');
    const reported = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/reports'));
    await page.getByRole('button', {name: 'Submit report'}).click();
    const report = (await (await reported).json()).data;
    reportIds.push(report.id);
    await expect(page.getByRole('status').filter({hasText: 'Your report has been sent'})).toBeVisible();
    await page.goto('/admin');
    await expect(page.getByRole('heading', {name: 'Administrator access is required.'})).toBeVisible();
    await login(admin);
    await page.goto('/admin');
    const row = page.locator('.moderation-row').filter({hasText: 'Browser moderation report.'});
    await row.getByRole('button', {name: 'Remove content', exact: true}).click();
    await page.getByLabel('Moderator note (optional)').fill('Removed in browser check.');
    await page.getByRole('button', {name: 'Confirm action'}).click();
    await expect(row).toHaveCount(0);
    await page.getByLabel('Report status').selectOption('removed');
    await expect(row).toContainText('Removed in browser check.');
    await expect(row).toContainText('This content has already been removed.');
    await page.getByRole('button', {name: 'Accounts', exact: true}).click();
    await page.getByRole('textbox', {name: 'Search accounts', exact: true}).fill(member.username);
    await page.getByRole('button', {name: 'Search accounts', exact: true}).click();
    const account = page.locator('.moderation-row').filter({hasText: member.username});
    await account.getByRole('button', {name: 'Ban account', exact: true}).click();
    await page.getByRole('button', {name: 'Confirm action'}).click();
    await expect(account).toContainText('Banned');
    await account.getByRole('button', {name: 'Unban account', exact: true}).click();
    await page.getByRole('button', {name: 'Confirm action'}).click();
    await expect(account).toContainText('Active');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.goto('/cooks/' + admin.id);
    await page.getByRole('button', {name: 'Edit profile'}).click();
    await page.getByLabel('About your kitchen').fill('A real profile saved from the browser.');
    await page.getByRole('button', {name: 'Save profile'}).click();
    await expect(page.getByText('A real profile saved from the browser.', {exact: true})).toBeVisible();
  } finally {
    for (const id of reportIds) await pool.execute('DELETE FROM reports WHERE id=?', [id]);
    if (recipeId) await pool.execute('DELETE FROM recipes WHERE id=?', [recipeId]);
    for (const user of users) await pool.execute('DELETE FROM users WHERE id=?', [user.id]);
    await pool.end();
  }
});
