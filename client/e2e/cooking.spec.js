import {test, expect} from '@playwright/test';
import {waitForApiQuota} from './api-quota';

const recipe = (id, steps) => ({
  id, title: 'Cooking fixture', description: 'A recipe for cooking mode.', authorId: 'cook',
  author: {id: 'cook', displayName: 'Fixture cook'}, image: null, category: 'Dinner', note: '',
  time: 20, cost: 100, servings: 2, rating: 0, ratingCount: 0, trusted: false,
  ingredients: [{name: 'chicken', quantity: '500g'}, {name: 'garlic', quantity: '4 cloves'}],
  steps, reviews: [],
});

const fixtureSteps = [
  {title: 'Prepare', text: 'Prepare the chicken and garlic.', ingredients: [{index: 1, quantity: '2 cloves'}]},
  {title: 'Cook', text: 'Cook until tender.'},
];

test.beforeEach(async ({page}) => {
  test.setTimeout(90000);
  await waitForApiQuota(page);
  await page.route('**/api/recipes/cooking-fixture', route => route.fulfill({
    json: {success: true, data: recipe('cooking-fixture', fixtureSteps)},
  }));
  await page.route('**/api/recipes/older-cooking-fixture', route => route.fulfill({
    json: {success: true, data: recipe('older-cooking-fixture', [
      {title: 'Cook', text: 'Cook everything until ready.'},
    ])},
  }));
});

test('cooking mode supports step navigation, ingredient context, text sizing and keyboard focus', async ({page}, testInfo) => {
  await page.goto('/recipes/cooking-fixture/cook');

  const prepare = page.getByRole('heading', {name: 'Prepare', exact: true});
  await expect(prepare).toBeVisible();
  await expect(prepare).toHaveAttribute('tabindex', '-1');
  await expect(page.getByRole('button', {name: 'Previous step', exact: true})).toBeDisabled();
  await expect(page.getByRole('button', {name: 'Next step →', exact: true})).toBeEnabled();
  const context = page.getByRole('region', {name: 'For this step'});
  await expect(context).toBeVisible();
  await expect(context.locator('li')).toHaveText(/garlic\s*2 cloves/);
  const allIngredients = page.getByText('All ingredients (2)', {exact: true});
  await expect(allIngredients).toBeVisible();
  await allIngredients.click();
  const fullList = page.locator('details').filter({has: allIngredients});
  await expect(fullList.locator('li').nth(0)).toHaveText(/chicken\s*500g/);
  await expect(fullList.locator('li').nth(1)).toHaveText(/garlic\s*4 cloves/);

  const stepText = page.getByText('Prepare the chicken and garlic.', {exact: true});
  const originalSize = await stepText.evaluate(element => getComputedStyle(element).fontSize);
  const larger = page.getByRole('button', {name: 'Larger text', exact: true});
  const smaller = page.getByRole('button', {name: 'Smaller text', exact: true});
  await larger.click();
  await expect.poll(() => stepText.evaluate(element => getComputedStyle(element).fontSize))
    .not.toBe(originalSize);
  await larger.click();
  await expect(larger).toBeDisabled();
  await smaller.click();
  await expect(larger).toBeEnabled();

  await page.getByRole('button', {name: 'Next step →', exact: true}).focus();
  await page.keyboard.press('Enter');
  const cook = page.getByRole('heading', {name: 'Cook', exact: true});
  await expect(cook).toBeFocused();
  await expect(page.getByRole('button', {name: 'Previous step', exact: true})).toBeEnabled();
  await expect(page.getByRole('heading', {name: 'Ingredients for this recipe'})).toBeVisible();
  await expect(page.getByRole('region', {name: 'Ingredients for this recipe'}).locator('li').first()).toHaveText(/chicken\s*500g/);
  await page.getByRole('button', {name: 'Previous step', exact: true}).click();
  await expect(prepare).toBeFocused();

  await page.screenshot({path: 'test-results/cooking-' + testInfo.project.name + '.png', fullPage: true});
  await page.setViewportSize({width: 320, height: 800});

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
});

test('timer uses a deterministic clock, survives step changes, pauses and can be cancelled', async ({page}) => {
  await page.clock.install({time: new Date('2026-01-01T00:00:00Z')});
  await page.goto('/recipes/cooking-fixture/cook');
  await expect(page.getByText(/stops when you leave cooking mode or close this tab or browser/i)).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Cooking timer'})).toBeVisible();
  const minutes = page.getByLabel('Timer minutes', {exact: true});
  await expect(minutes).toHaveValue('5');
  await expect(minutes).toHaveAttribute('min', '1');
  await expect(minutes).toHaveAttribute('max', '180');
  await minutes.fill('0');
  await expect(page.getByRole('button', {name: 'Start timer', exact: true})).toBeDisabled();
  await minutes.fill('1');
  await page.getByRole('button', {name: 'Start timer', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Pause timer', exact: true})).toBeFocused();
  const timer = page.getByRole('timer');
  await expect(timer).toBeVisible();
  await expect(timer).toHaveAttribute('aria-live', 'off');

  await page.getByRole('button', {name: 'Next step →', exact: true}).click();
  await expect(timer).toBeVisible();
  await page.getByRole('button', {name: 'Pause timer', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Resume timer', exact: true})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Resume timer', exact: true})).toBeFocused();
  const pausedTime = await timer.innerText();
  await page.clock.fastForward(60000);
  await expect(timer).toHaveText(pausedTime);
  await page.getByRole('button', {name: 'Resume timer', exact: true}).click();
  await page.clock.fastForward(59000);
  await expect(timer).toBeVisible();
  await page.clock.fastForward(1000);
  await expect(page.getByRole('status')).toContainText('Timer finished. Check your food.');

  await page.getByRole('button', {name: 'Cancel timer', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Start timer', exact: true})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Start timer', exact: true})).toBeFocused();
  await page.getByRole('button', {name: 'Start timer', exact: true}).click();
  await page.getByRole('button', {name: 'Cancel timer', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Start timer', exact: true})).toBeVisible();
});

test('older recipes without step ingredient associations show all recipe quantities', async ({page}) => {
  await page.goto('/recipes/older-cooking-fixture/cook');
  await expect(page.getByRole('heading', {name: 'Ingredients for this recipe'})).toBeVisible();
  const list = page.getByRole('region', {name: 'Ingredients for this recipe'}).locator('li');
  await expect(list.nth(0)).toHaveText(/chicken\s*500g/);
  await expect(list.nth(1)).toHaveText(/garlic\s*4 cloves/);
  await expect(page.getByText('All ingredients (2)', {exact: true})).toBeVisible();
});
