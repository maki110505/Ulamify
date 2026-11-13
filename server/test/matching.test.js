import test from 'node:test';
import assert from 'node:assert/strict';
import { matchRecipe } from '../src/services/matching.js';
import { seedRecipes } from '../src/data/recipes.js';

test('matches Filipino aliases and does not inflate a match with duplicates', () => {
  const result = matchRecipe(seedRecipes[0], [' MANOK ', 'bawang', 'toyo', 'suka', 'bay leaf', 'paminta', 'chicken']);
  assert.equal(result.matchPercentage, 100);
  assert.equal(result.matchedCount, 6);
  assert.deepEqual(result.missing, []);
});
test('returns precise missing ingredients and handles an empty pantry', () => {
  const result = matchRecipe(seedRecipes[1], ['chicken', 'garlic']);
  assert.equal(result.matchPercentage, 33);
  assert.deepEqual(result.missing, ['onion', 'ginger', 'sayote', 'malunggay']);
  assert.equal(matchRecipe(seedRecipes[0], []).matchPercentage, 0);
});

test('accepts database aliases and counts canonical ingredient names once', () => {
  const dictionary = {bawang: 'garlic', 'garlic cloves': 'garlic', manok: 'chicken'};
  const result = matchRecipe(seedRecipes[0], ['bawang', 'garlic cloves', 'garlic', 'manok'], dictionary);
  assert.equal(result.matchedCount, 2);
  assert.equal(result.matchPercentage, 33);
  assert.deepEqual(result.missing, ['soy sauce', 'vinegar', 'bay leaves', 'pepper']);
});
