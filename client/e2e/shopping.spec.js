import {test, expect} from '@playwright/test';
import {waitForApiQuota} from './api-quota';

const dish = (id, title, quantity) => ({
  id, title, description: 'Shopping list fixture recipe.', authorId: 'owner', author: {id: 'owner', displayName: 'Fixture cook'},
  image: null, cost: 100, time: 20, servings: 3, rating: 0, ratingCount: 0, trusted: false, note: '',
  ingredients: [{name: 'vinegar', quantity}, {name: 'salt', quantity: 'to taste'}],
  steps: [{title: 'Cook', text: 'Cook the recipe thoroughly.'}], reviews: [],
});
test.beforeEach(async ({page}) => {
  test.setTimeout(90000);
  await waitForApiQuota(page);
  await page.route('**/api/recipes/list-one', route => route.fulfill({json: {success: true, data: dish('list-one', 'First dish', '½ cup')}}));
  await page.route('**/api/recipes/list-two', route => route.fulfill({json: {success: true, data: dish('list-two', 'Second dish', '2 tbsp')}}));
});

test('guest shopping lists preserve quantities, edits, bought state and separate recipe entries', async ({page}) => {
  await page.goto('/recipes/list-one');
  await page.getByRole('button', {name: 'Add ingredients to shopping list'}).click();
  await page.getByRole('link', {name: 'Open shopping list →'}).click();
  await expect(page.getByRole('heading', {level: 1, name: 'Your shopping list'})).toBeVisible();
  await expect(page.locator('.shopping-page')).toContainText('½ cup vinegar');
  await expect(page.locator('.shopping-page')).toContainText('to taste salt');
  await page.getByRole('button', {name: 'Edit vinegar for First dish', exact: true}).click();
  await page.getByLabel('Quantity', {exact: true}).fill('¾ cup');
  await page.getByRole('button', {name: 'Save item'}).click();
  await page.getByRole('checkbox', {name: 'Bought ¾ cup vinegar for First dish'}).check();
  await expect(page.getByRole('status').filter({hasText: 'Item marked as bought.'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('checkbox', {name: 'Bought ¾ cup vinegar for First dish'})).toBeChecked();
  await page.goto('/recipes/list-one');
  await page.getByRole('button', {name: 'Add ingredients to shopping list'}).click();
  await page.goto('/recipes/list-two');
  await page.getByRole('button', {name: 'Add ingredients to shopping list'}).click();
  await page.getByRole('link', {name: 'Open shopping list →'}).click();
  const vinegar = page.locator('.shopping-group').filter({has: page.getByRole('heading', {name: 'vinegar', exact: true})});
  await expect(vinegar.locator('li')).toHaveCount(2);
  await expect(vinegar).toContainText('¾ cup vinegar');
  await expect(vinegar).toContainText('2 tbsp vinegar');
  await expect(vinegar.getByRole('checkbox', {name: /First dish/})).toBeChecked();
  await page.screenshot({path: 'test-results/shopping-' + test.info().project.name + '.png', fullPage: true});
  if (test.info().project.name === 'desktop') {
    await page.setViewportSize({width: 1280, height: 900});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  const other = await page.context().newPage();
  await other.goto(page.url());
  await page.getByRole('button', {name: 'Remove salt for First dish', exact: true}).click();
  await expect(other.getByRole('button', {name: 'Remove salt for First dish', exact: true})).toHaveCount(0);
  await expect(other.getByRole('button', {name: 'Remove salt for Second dish', exact: true})).toBeVisible();
  await other.close();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {value: {writeText: async value => {window.shoppingCopied = value;}}, configurable: true});
  });
  await page.getByRole('button', {name: 'Copy list'}).click();
  await expect(page.getByRole('status').filter({hasText: 'Shopping list copied.'})).toBeVisible();
  expect(await page.evaluate(() => window.shoppingCopied)).toContain('¾ cup vinegar');
  expect(await page.evaluate(() => window.shoppingCopied)).toContain('Second dish — 3 servings');
  await page.evaluate(() => {window.shoppingPrintCalled = false; window.print = () => {window.shoppingPrintCalled = true;};});
  await page.getByRole('button', {name: 'Print list'}).click();
  expect(await page.evaluate(() => window.shoppingPrintCalled)).toBe(true);
  await page.emulateMedia({media: 'print'});
  await expect(page.locator('.site-header')).toBeHidden();
  await expect(page.getByRole('button', {name: 'Copy list'})).toBeHidden();
  await expect(page.locator('.shopping-page')).toContainText('¾ cup vinegar');
  await expect(page.locator('.shopping-page')).toContainText('First dish · 3 servings');
  await page.emulateMedia({media: 'screen'});
  await page.setViewportSize({width: 320, height: 844});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('clipboard and storage failures offer usable feedback and manual text', async ({page}) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'ulamify.shopping.v1') throw new DOMException('Blocked', 'QuotaExceededError');
      return write.call(this, key, value);
    };
    Object.defineProperty(navigator, 'clipboard', {value: {writeText: async () => {throw new Error('Denied');}}, configurable: true});
  });
  await page.goto('/recipes/list-one');
  await page.getByRole('button', {name: 'Add ingredients to shopping list'}).click();
  await expect(page.getByRole('alert')).toContainText('Browser storage could not save it');
  await page.getByRole('link', {name: 'Open shopping list →'}).click();
  await expect(page.locator('.shopping-page')).toContainText('½ cup vinegar');
  await page.getByRole('button', {name: 'Copy list'}).click();
  const text = page.getByLabel('Shopping list text', {exact: true});
  await expect(text).toHaveValue(/½ cup vinegar/);
  await expect(text).toHaveValue(/First dish — 3 servings/);
  await page.getByRole('button', {name: 'Select list text'}).click();
  await expect(text).toBeFocused();
  expect(await text.evaluate(el => el.selectionEnd === el.value.length)).toBe(true);
  await page.getByRole('button', {name: 'Clear list', exact: true}).click();
  await page.getByRole('button', {name: 'Keep list'}).click();
  await expect(page.locator('.shopping-item')).toHaveCount(2);
  await page.getByRole('button', {name: 'Clear list', exact: true}).click();
  await page.getByRole('button', {name: 'Clear all items'}).click();
  await expect(page.getByRole('heading', {name: 'Your shopping list is ready.'})).toBeVisible();
});


test('Filipino shopping labels preserve canonical ingredient names', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('ulamify.language', 'fil');
    localStorage.setItem('ulamify.shopping.v1', JSON.stringify({version: 1, items: [{id: 'one', recipeId: 'list-one', recipeTitle: 'First dish', servings: 3, sourceName: 'vinegar', name: 'vinegar', quantity: '1 cup', bought: false}]}));
  });
  await page.goto('/shopping-list');
  await expect(page.getByRole('heading', {name: 'Listahan ng pamimili'})).toBeVisible();
  await expect(page.locator('.shopping-page')).toContainText('1 cup suka');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {value: {writeText: async value => {window.shoppingCopied = value;}}, configurable: true}));
  await page.getByRole('button', {name: 'Kopyahin ang listahan'}).click();
  expect(await page.evaluate(() => window.shoppingCopied)).toContain('1 cup suka');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ulamify.shopping.v1')).items[0].name)).toBe('vinegar');
});
