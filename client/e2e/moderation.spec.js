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
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.getByLabel('Email address').fill(owner.email);
    await page.getByLabel('Password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Sign in to the desk'}).click();
    await expect(page.getByRole('alert')).toContainText('Administrator access is required.');
    await page.getByLabel('Email address').fill(admin.email);
    await page.getByRole('button', {name: 'Sign in to the desk'}).click();
    await expect(page.getByRole('heading', {name: 'Needs review'})).toBeVisible();
    const memberTab = await page.context().newPage();
    await memberTab.goto('/my-recipes');
    await expect(memberTab).toHaveURL(/my-recipes$/);
    await expect(memberTab.getByRole('link', {name: 'View my profile'})).toHaveAttribute('href', '/cooks/' + owner.id);
    await page.getByRole('link', {name: 'Reports', exact: true}).click();
    const reportButton = page.getByRole('button', {name: /Spam · review Browser moderation review/}).first();
    await expect(page.getByRole('region', {name: 'Report evidence'})).toHaveCount(0);
    await reportButton.click();
    const evidence = page.getByRole('region', {name: 'Report evidence'});
    await expect(evidence).toContainText('Browser moderation report.');
    await expect(evidence.getByRole('link', {name: /^Moderation /})).toHaveAttribute('href', '/recipes/' + recipeId);
    await evidence.getByRole('button', {name: 'Remove review', exact: true}).click();
    await page.getByLabel('Moderator note (optional)').fill('Removed in browser check.');
    await page.getByRole('button', {name: 'Confirm action'}).click();
    await expect(page.getByText('Report resolved.')).toBeVisible();
    await page.getByRole('link', {name: 'Accounts', exact: true}).click();
    await page.getByLabel('Search accounts', {exact: true}).fill(member.username);
    await page.getByRole('button', {name: 'Search accounts'}).click();
    await page.getByRole('button', {name: new RegExp(member.username)}).click();
    const detail = page.getByRole('region', {name: 'Account details'});
    await expect(detail).toContainText('Removed in browser check.');
    for (const [name, reason] of [['Ban account', 'Repeated spam.'], ['Unban account', 'Appeal reviewed.']]) {
      await detail.getByRole('button', {name, exact: true}).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('@' + member.username);
      await dialog.getByLabel('Reason for this decision').fill(reason);
      await dialog.getByRole('button', {name: 'Confirm action'}).click();
      await expect(detail).toContainText(reason);
    }
    await page.getByRole('link', {name: 'History', exact: true}).click();
    await expect(page.getByRole('article').filter({hasText: member.username}).first()).toContainText('Appeal reviewed.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', {name: 'Sign out', exact: true}).click();
    await expect(page.getByRole('heading', {name: 'Administrator sign-in'})).toBeVisible();
    await memberTab.reload();
    await expect(memberTab).toHaveURL(/my-recipes$/);
    await memberTab.close();
    await page.goto('/cooks/' + owner.id);
    await page.getByRole('button', {name: 'Edit profile'}).click();
    await page.getByLabel('About your kitchen').fill('A real profile saved from the browser.');
    await page.getByRole('button', {name: 'Save profile'}).click();
    await expect(page.getByText('A real profile saved from the browser.', {exact: true})).toBeVisible();
  } finally {
    for (const user of users) await pool.execute('DELETE FROM moderation_decisions WHERE moderator_id=?', [user.id]);
    for (const id of reportIds) await pool.execute('DELETE FROM reports WHERE id=?', [id]);
    if (recipeId) await pool.execute('DELETE FROM recipes WHERE id=?', [recipeId]);
    for (const user of users) await pool.execute('DELETE FROM users WHERE id=?', [user.id]);
    await pool.end();
  }
});
