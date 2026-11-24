import {ingredientLabel} from './ingredientLabels';
const storageKey = 'ulamify.shopping.v1';
export const shoppingChanged = 'ulamify:shopping-changed';
let memory = [];
let memoryOnly = false;

function validate(value) {
  if (!value || value.version !== 1 || !Array.isArray(value.items) || value.items.length > 1000) throw new Error('Invalid shopping list.');
  const ids = new Set();
  for (const row of value.items) {
    if (!row || typeof row.bought !== 'boolean' || !Number.isInteger(row.servings) || row.servings < 1 || row.servings > 100) throw new Error('Invalid shopping item.');
    for (const [field, limit] of Object.entries({id: 64, recipeId: 64, recipeTitle: 100, sourceName: 100, name: 100, quantity: 100})) {
      if (typeof row[field] !== 'string' || row[field].length > limit || !row[field].trim()) throw new Error('Invalid shopping item.');
    }
    if (ids.has(row.id)) throw new Error('Duplicate shopping item.');
    ids.add(row.id);
  }
  return value.items;
}

export function readShoppingList() {
  if (memoryOnly) return {items: memory, warning: 'Browser storage is unavailable. Keep this page open or copy your list.'};
  try {
    const raw = localStorage.getItem(storageKey);
    memory = raw ? validate(JSON.parse(raw)) : [];
    return {items: memory, warning: ''};
  } catch {
    return {items: memory, warning: 'The saved list could not be read. New changes will try to save it again.'};
  }
}

// Read inside the lock so separate tabs retain each other's latest edits.
export async function updateShoppingList(change) {
  const write = () => {
    const current = readShoppingList();
    const items = validate({version: 1, items: change(current.items)});
    memory = items;
    let warning = '';
    try {
      localStorage.setItem(storageKey, JSON.stringify({version: 1, items}));
      memoryOnly = false;
    } catch {
      memoryOnly = true;
      warning = 'This change is available in this page only. Browser storage could not save it. Copy your list before closing.';
    }
    window.dispatchEvent(new Event(shoppingChanged));
    return {items, warning};
  };
  return navigator.locks ? navigator.locks.request(storageKey, write) : write();
}

export function addMissingIngredients(recipe, missing, normalize) {
  return updateShoppingList(items => {
    const existing = new Set(items.map(item => JSON.stringify([item.recipeId, item.sourceName])));
    const additions = recipe.ingredients.filter(ingredient => {
      const name = normalize(ingredient.name);
      return missing.includes(name) && !existing.has(JSON.stringify([recipe.id, name]));
    }).map(ingredient => ({
      id: crypto.randomUUID(), recipeId: recipe.id, recipeTitle: recipe.title, servings: recipe.servings,
      sourceName: normalize(ingredient.name), name: normalize(ingredient.name), quantity: ingredient.quantity, bought: false,
    }));
    return [...items, ...additions];
  });
}

export function groupShoppingItems(items, normalize) {
  const groups = new Map();
  for (const item of items) {
    const name = normalize(item.name);
    if (!groups.has(name)) groups.set(name, {name, items: []});
    groups.get(name).items.push(item);
  }
  return [...groups.values()];
}

export function shoppingText(items, normalize, language = 'en') {
  const lines = [language === 'fil' ? 'Listahan ng pamimili sa Ulamify' : 'Ulamify shopping list', ''];
  for (const group of groupShoppingItems(items, normalize)) {
    lines.push(ingredientLabel(group.name, language));
    for (const row of group.items) {
      lines.push(`  ${row.bought ? '[x]' : '[ ]'} ${row.quantity} ${ingredientLabel(row.name, language)}`);
      lines.push(`      ${row.recipeTitle} — ${row.servings} ${language === 'fil' ? 'serving' : 'servings'}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

