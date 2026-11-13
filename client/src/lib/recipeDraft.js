export function readRecipeDraft(key, fallback) {
  const result = structuredClone(fallback);
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return result;
    for (const field of ['title', 'description', 'note', 'category']) {
      if (typeof saved[field] === 'string') result[field] = saved[field];
    }
    if (saved.image === null || ['adobo','tinola','tortang-talong','sinigang','pancit'].includes(saved.image)) result.image = saved.image;
    for (const field of ['time', 'cost', 'servings']) {
      if (typeof saved[field] === 'number' || typeof saved[field] === 'string') result[field] = saved[field];
    }
    if (Array.isArray(saved.ingredients) && saved.ingredients.length > 0 && saved.ingredients.length <= 50 &&
        saved.ingredients.every(row => row && ['name', 'amount', 'unit'].every(field => typeof row[field] === 'string'))) {
      result.ingredients = saved.ingredients.map(({name, amount, unit}) => ({name, amount, unit}));
    }
    if (Array.isArray(saved.steps) && saved.steps.length > 0 && saved.steps.length <= 30 &&
        saved.steps.every(row => row && typeof row.title === 'string' && typeof row.text === 'string')) {
      result.steps = saved.steps.map(({title, text}) => ({title, text}));
    }
  } catch {/* Invalid or unavailable browser storage leaves the editable defaults intact. */}
  return result;
}
