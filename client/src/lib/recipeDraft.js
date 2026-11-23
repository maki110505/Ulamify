export function readRecipeDraft(key, fallback) {
  const result = structuredClone(fallback);
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return result;
    for (const field of ['title', 'description', 'note', 'category', 'regionalVariation', 'servingSuggestion', 'imageAlt']) {
      if (typeof saved[field] === 'string') result[field] = saved[field];
    }
    if (saved.image === null || ['adobo','tinola','tortang-talong','sinigang','pancit'].includes(saved.image) ||
        (typeof saved.image === 'string' && /^upload_[0-9a-f-]{36}$/.test(saved.image))) result.image = saved.image;
    const photo = saved.photo;
    if (photo && Number.isInteger(photo.width) && photo.width > 0 && Number.isInteger(photo.height) && photo.height > 0 &&
        Array.isArray(photo.widths) && photo.widths.length <= 4 && photo.widths.every(w => Number.isInteger(w) && w > 0 && w <= 1600)) {
      result.photo = {width: photo.width, height: photo.height, widths: photo.widths};
    }
    for (const field of ['time', 'cost', 'servings']) {
      if (typeof saved[field] === 'number' || typeof saved[field] === 'string') result[field] = saved[field];
    }
    if (Array.isArray(saved.ingredients) && saved.ingredients.length > 0 && saved.ingredients.length <= 50 &&
        saved.ingredients.every(row => row && ['name', 'amount', 'unit'].every(field => typeof row[field] === 'string'))) {
      result.ingredients = saved.ingredients.map(({name, amount, unit}) => ({name, amount, unit}));
    }
    if (Array.isArray(saved.steps) && saved.steps.length > 0 && saved.steps.length <= 30 &&
        saved.steps.every(row => row && typeof row.title === 'string' && typeof row.text === 'string')) {
      result.steps = saved.steps.map(({title, text, ingredients}) => ({title, text,
        ...(Array.isArray(ingredients) ? {ingredients: ingredients.filter(item => item && Number.isInteger(item.index) && item.index >= 0 && item.index < result.ingredients.length && (item.quantity === undefined || (typeof item.quantity === 'string' && item.quantity.length <= 100))).filter((item, index, items) => items.findIndex(other => other.index === item.index) === index).map(item => ({index: item.index, ...(item.quantity ? {quantity: item.quantity} : {})}))} : {}),
      }));
    }
  } catch {/* Invalid or unavailable browser storage leaves the editable defaults intact. */}
  return result;
}
