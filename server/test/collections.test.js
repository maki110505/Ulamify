import test from 'node:test';
import assert from 'node:assert/strict';
import {inCollection} from '../src/data/collections.js';

test('discovery collections preserve explicit selections and include boundary values', () => {
  const recipe = {id: 'pancit-guisado', category: 'Chicken', cost: 150, time: 30, ratingCount: 5};
  assert.equal(inCollection(recipe, 'merienda'), true);
  assert.equal(inCollection({...recipe, id: 'other', category: 'Merienda'}, 'merienda'), false);
  assert.equal(inCollection({...recipe, id: 'chicken-adobo', category: 'Other'}, 'daily'), true);
  assert.equal(inCollection(recipe, 'budget'), true);
  assert.equal(inCollection({...recipe, cost: 150.01}, 'budget'), false);
  assert.equal(inCollection(recipe, 'quick'), true);
  assert.equal(inCollection({...recipe, time: 31}, 'quick'), false);
  assert.equal(inCollection(recipe, 'favorites'), true);
  assert.equal(inCollection({...recipe, ratingCount: 4}, 'favorites'), false);
  assert.equal(inCollection(recipe, 'unknown'), false);
});

