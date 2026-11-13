const aliases = {itlog: 'egg', eggs: 'egg', bawang: 'garlic', sibuyas: 'onion', kamatis: 'tomato', talong: 'talong', eggplant: 'talong', luya: 'ginger', manok: 'chicken', toyo: 'soy sauce', suka: 'vinegar', 'bay leaf': 'bay leaves', paminta: 'pepper', peppercorns: 'pepper', asin: 'salt', hipon: 'shrimp', sampalok: 'tamarind', carrots: 'carrot', 'cane vinegar': 'vinegar'};
export function normalizeIngredient(value, dictionary = aliases) {
  const normalized = value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  return Object.hasOwn(dictionary, normalized) ? dictionary[normalized] : normalized;
}
export function matchRecipe(recipe, available, dictionary = aliases) {
  const pantry = new Set(available.map(value => normalizeIngredient(value, dictionary)));
  const required = [...new Set(recipe.ingredients.map(i => normalizeIngredient(i.name, dictionary)))];
  const matched = required.filter(name => pantry.has(name));
  const missing = required.filter(name => !pantry.has(name));
  return {matched, missing, matchedCount: matched.length, totalIngredients: required.length, matchPercentage: required.length ? Math.round(matched.length / required.length * 100) : 0};
}
