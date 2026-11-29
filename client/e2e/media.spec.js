import {test, expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import {createPool} from '../../server/src/db/pool.js';
import {createMysqlStore} from '../../server/src/data/mysql-store.js';
import {waitForApiQuota} from './api-quota';

test('members upload, draft, publish, replace and remove real recipe photos', async ({page}, testInfo) => {
  test.setTimeout(90000);
  await waitForApiQuota(page);
  dotenv.config({path: new URL('../../server/.env', import.meta.url), quiet: true});
  const pool = createPool();
  const store = createMysqlStore(pool);
  const username = 'photo_browser_' + randomUUID().slice(0, 10);
  const password = randomUUID() + ' photo';
  const user = await store.createUser({username, displayName: 'Photo browser cook', email: username + '@example.test'}, await bcrypt.hash(password, 12));
  let recipeId;
  try {
    await page.goto('/login');
    await page.getByLabel('Email address').fill(user.email);
    await page.getByLabel('Password', {exact: true}).fill(password);
    await page.getByRole('button', {name: 'Log in →'}).click();
    await expect(page).toHaveURL(/my-recipes/);
    await page.goto('/share');
    await expect(page.locator('.photo-editor')).toContainText('No photo yet');
    await page.getByLabel('Recipe name', {exact: true}).fill('My uploaded photo dish');
    await page.getByLabel('A little story behind it').fill('A dish with a photo uploaded by its owner.');
    await page.getByLabel('Quantity', {exact: true}).fill('2');
    await page.getByLabel('Unit', {exact: true}).fill('pieces');
    await page.getByLabel('Ingredient', {exact: true}).fill('egg');
    await page.getByLabel('Step title').fill('Cook the eggs');
    await page.getByLabel('Instructions', {exact: true}).fill('Cook the eggs thoroughly before serving.');
    const file = page.getByLabel('Recipe photo (optional)', {exact: true});
    const buffer = await sharp({create: {width: 800, height: 600, channels: 3, background: '#73974b'}}).jpeg().toBuffer();
    await file.setInputFiles({name: 'dish.jpg', mimeType: 'image/jpeg', buffer});
    await expect(page.locator('.photo-editor [role="status"]')).toContainText('Photo uploaded.');
    await page.getByLabel('Photo description (optional)', {exact: true}).fill('Green test photo for my egg dish.');
    await page.getByRole('button', {name: 'Save draft'}).click();
    await page.reload();
    await expect(page.getByLabel('Photo description (optional)', {exact: true})).toHaveValue('Green test photo for my egg dish.');
    await page.getByRole('button', {name: 'Preview recipe'}).click();
    await expect(page.getByRole('dialog').getByAltText('Green test photo for my egg dish.')).toBeVisible();
    await page.getByRole('button', {name: 'Keep editing'}).click();
    await page.getByRole('button', {name: 'Publish recipe →'}).click();
    await expect(page).toHaveURL(/\/recipes\/[^/]+$/);
    recipeId = new URL(page.url()).pathname.split('/').at(-1);
    const cover = page.getByAltText('Green test photo for my egg dish.');
    await expect(cover).toBeVisible();
    expect(await cover.evaluate(img => img.complete && img.naturalWidth > 0 && img.currentSrc.includes('/api/media/'))).toBe(true);
    const originalImage = (await (await page.request.get('/api/recipes/' + recipeId)).json()).data.image;
    await page.goto('/recipes/' + recipeId + '/edit');
    await file.setInputFiles({name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('broken')});
    await expect(page.getByRole('alert')).toContainText('could not be decoded');
    await expect(page.getByAltText('Green test photo for my egg dish.')).toBeVisible();
    await file.setInputFiles({name: 'new-dish.jpg', mimeType: 'image/jpeg', buffer});
    await expect(page.locator('.photo-editor [role="status"]')).toContainText('Photo uploaded.');
    await page.getByRole('button', {name: 'Save changes →'}).click();
    await expect(page).toHaveURL(new RegExp('/recipes/' + recipeId + '$'));
    const updated = (await (await page.request.get('/api/recipes/' + recipeId)).json()).data;
    expect(updated.image).not.toBe(originalImage);
    await page.screenshot({scale: 'css', path: 'test-results/media-' + testInfo.project.name + '.png', fullPage: true});
    await page.goto('/recipes/' + recipeId + '/edit');
    await page.getByRole('button', {name: 'Remove photo', exact: true}).click();
    await expect(page.locator('.photo-editor')).toContainText('No photo yet');
    await page.getByRole('button', {name: 'Save changes →'}).click();
    await expect(page.locator('.recipe-intro')).toContainText('No photo yet');
    expect((await (await page.request.get('/api/recipes/' + recipeId)).json()).data.image).toBe(null);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    // Cleanup also finds a recipe if a UI assertion failed immediately after publication.
    await pool.execute('DELETE FROM recipes WHERE author_id=?', [user.id]);
    await pool.execute('DELETE FROM users WHERE id=?', [user.id]);
    await pool.end();
  }
});

