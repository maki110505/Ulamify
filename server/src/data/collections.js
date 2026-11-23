// Editorial selections use stable recipe IDs and are independent of categories.
export const recipeCollections = [
  {id: 'all', label: 'All recipes', description: 'Recipes shared by the community.'},
  {id: 'daily', label: 'Pang-araw-araw', description: 'Everyday ulam selected from our starter recipes.',
    recipeIds: ['chicken-adobo', 'chicken-tinola', 'tortang-talong', 'ginisang-monggo', 'adobong-kangkong', 'ginisang-sayote', 'tortang-giniling', 'pinakbet', 'ginataang-kalabasa', 'misua-patola']},
  {id: 'merienda', label: 'Merienda', description: 'Pancit and arroz caldo for an afternoon meal.',
    recipeIds: ['pancit-guisado', 'arroz-caldo']},
  {id: 'budget', label: '₱150 or less', description: 'Estimated total recipe cost of ₱150 or less.'},
  {id: 'quick', label: '30 minutes or less', description: 'Recipes with a listed cooking time of 30 minutes or less.'},
  {id: 'favorites', label: 'Community favorites', description: 'Recipes with at least five reviews, ordered by average rating.'},
];

export function inCollection(recipe, id) {
  const collection = recipeCollections.find(item => item.id === id);
  if (!collection) return false;
  if (collection.recipeIds) return collection.recipeIds.includes(recipe.id);
  if (id === 'budget') return recipe.cost <= 150;
  if (id === 'quick') return recipe.time <= 30;
  if (id === 'favorites') return recipe.ratingCount >= 5;
  return true;
}

