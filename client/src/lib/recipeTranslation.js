export function translatedRecipe(recipe, language) {
  const translation = recipe.translation;
  if (!translation || translation.language !== language || translation.needsReview || (!recipe.summary && translation.steps.length !== recipe.steps.length)) return {recipe, translated: false, needsReview: Boolean(translation && translation.language === language && translation.needsReview)};
  return {recipe: {...recipe, title: translation.title, description: translation.description, ...(!recipe.summary ? {note: translation.note, regionalVariation: translation.regionalVariation, servingSuggestion: translation.servingSuggestion, steps: recipe.steps.map((step, index) => ({...step, ...translation.steps[index]}))} : {})}, translated: true, needsReview: false};
}
