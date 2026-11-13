import { randomUUID } from 'node:crypto';
import { seedRecipes, seedUsers } from './recipes.js';

// A deliberately isolated development repository. Replace this adapter with
// MySQL prepared statements when persistent storage is added.
export function createStore() {
  return {
    users: structuredClone(seedUsers), recipes: structuredClone(seedRecipes),
    reviews: [], reports: [], favorites: new Map(), searches: new Map(),
    id: () => randomUUID(),
  };
}
export function publicUser(user) {
  return {id: user.id, displayName: user.displayName, location: user.location || '', bio: user.bio || '', role: user.role || 'user'};
}
export function serializeRecipe(recipe, store) {
  const reviews = store.reviews.filter(review => review.recipeId === recipe.id);
  const ratingCount = recipe.ratingCount + reviews.length;
  const rating = ratingCount ? (recipe.ratingTotal + reviews.reduce((sum, r) => sum + r.rating, 0)) / ratingCount : 0;
  return {...recipe, author: publicUser(store.users.find(user => user.id === recipe.authorId)), rating: Math.round(rating * 10) / 10, ratingCount, trusted: ratingCount >= 5 && rating >= 4, reviews: reviews.map(review => ({...review, author: publicUser(store.users.find(user => user.id === review.userId))}))};
}
