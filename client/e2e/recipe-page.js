// Mock the public summary contract, including filtering before slicing.
export const unconfiguredPreferences = {status: 'unconfigured', eligible: false, step: 1, revision: 0,
  draft: {goals: [], maxCost: null, maxTime: null, categories: [], pantry: []},
  preferences: {goals: [], maxCost: null, maxTime: null, categories: [], pantry: []}};
export function recipePage(route, recipes) {
  const query = new URL(route.request().url()).searchParams;
  const q = (query.get('q') || '').normalize('NFKC').trim().toLowerCase();
  const eligible = recipes.filter(recipe => !q || `${recipe.title} ${recipe.author.displayName} ${!recipe.translation?.needsReview && recipe.translation?.language === query.get('language') ? recipe.translation.title : ''}`.toLowerCase().includes(q));
  const pageSize = Number(query.get('pageSize') || 12); const totalPages = Math.ceil(eligible.length / pageSize);
  const page = Math.min(Number(query.get('page') || 1), Math.max(1, totalPages));
  return {items: eligible.slice((page - 1) * pageSize, page * pageSize).map(recipe => {
    const {steps, reviews, ingredients, note, ...summary} = recipe;
    return {...summary, summary: true};
  }), total: eligible.length, page, pageSize, totalPages};
}
