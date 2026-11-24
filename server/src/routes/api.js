import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { HttpError } from '../middleware/errors.js';
import { publicUser, serializeRecipe } from '../data/store.js';
import { normalizeIngredient, matchRecipe } from '../services/matching.js';

const short = z.string().trim().min(1).max(100);
const image = z.union([z.enum(['adobo', 'tinola', 'tortang-talong', 'sinigang', 'pancit']), z.string().regex(/^upload_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)]);
const stepIngredient = z.object({index: z.number().int().min(0).max(49), quantity: z.string().trim().max(100).optional()});
const recipeTranslation = z.object({language: z.enum(['en', 'fil']), title: short, description: z.string().trim().min(1).max(1000), note: z.string().trim().max(500).default(''), regionalVariation: z.string().trim().max(500).default(''), servingSuggestion: z.string().trim().max(500).default(''), steps: z.array(z.object({title: short, text: z.string().trim().min(1).max(2000)})).min(1).max(30)});
export const recipeSchema = z.object({originalLanguage: z.enum(['en', 'fil']).optional(), translation: recipeTranslation.nullable().optional(), title: short, description: z.string().trim().min(10).max(1000), note: z.string().trim().max(500).default(''), regionalVariation: z.string().trim().max(500).optional(), servingSuggestion: z.string().trim().max(500).optional(), image: image.nullable(), imageAlt: z.string().trim().max(300).optional(), category: z.string().trim().min(1).max(60).optional(), time: z.coerce.number().int().min(1).max(1440), cost: z.coerce.number().min(0).max(100000), servings: z.coerce.number().int().min(1).max(100), ingredients: z.array(z.object({name: short, quantity: z.string().trim().min(1).max(100)})).min(1).max(50), steps: z.array(z.object({title: short, text: z.string().trim().min(5).max(2000), ingredients: z.array(stepIngredient).max(50).optional()})).min(1).max(30)}).superRefine((recipe, context) => {
  if (recipe.translation && (recipe.translation.language === (recipe.originalLanguage || 'en') || recipe.translation.steps.length !== recipe.steps.length)) context.addIssue({code: 'custom', path: ['translation'], message: 'Use the other language and translate every step.'});
  for (const [stepNo, step] of recipe.steps.entries()) {
    const seen = new Set();
    for (const [position, ingredient] of (step.ingredients || []).entries()) {
      if (ingredient.index >= recipe.ingredients.length || seen.has(ingredient.index)) {
        context.addIssue({code: 'custom', path: ['steps', stepNo, 'ingredients', position, 'index'], message: 'Choose each ingredient once from this recipe.'});
      }
      seen.add(ingredient.index);
    }
  }
});
export const filtersSchema = z.object({ingredients: z.string().max(2000).optional(), q: z.string().trim().max(100).default(''), maxCost: z.coerce.number().min(0).max(100000).optional(), maxTime: z.coerce.number().int().min(1).max(1440).optional(), sort: z.enum(['match', 'rating', 'recent', 'time', 'cost']).default('match')});
export const credentials = z.object({email: z.email().max(254).transform(s => s.toLowerCase()), password: z.string().min(1).max(72)});
export const registerSchema = credentials.extend({displayName: z.string().trim().min(2).max(60), password: z.string().min(12).max(72).refine(value => Buffer.byteLength(value, 'utf8') <= 72, 'Use no more than 72 UTF-8 bytes.')});
const regenerate = req => new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
const saveSession = req => new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));

export function createApi(store) {
  const api = Router();
  const ok = (res, data, status = 200) => res.status(status).json({success: true, data});
  const findRecipe = id => {const r = store.recipes.find(r => r.id === id); if (!r) throw new HttpError(404, 'This recipe is no longer here.'); return r;};
  const signedIn = (req, res, next) => {req.user = store.users.find(u => u.id === req.session.userId); if (!req.user) throw new HttpError(401, 'Log in to continue.'); next();};
  const owner = (req, recipe) => {if (recipe.authorId !== req.user.id) throw new HttpError(403, 'Only the owner can change this recipe.');};
  const authLimit = rateLimit({windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, message: {success: false, error: {message: 'Too many attempts. Please try again later.'}}});
  api.get('/health', (req, res) => ok(res, {status: 'ok', service: 'ulamify-api', storage: 'development-memory'}));
  api.get('/auth/me', (req, res) => {const user = store.users.find(u => u.id === req.session.userId); ok(res, user ? publicUser(user) : null);});
  api.post('/auth/register', authLimit, async (req, res) => {
    const input = registerSchema.parse(req.body);
    if (store.users.some(u => u.email === input.email)) throw new HttpError(409, 'Unable to create an account with these details.');
    const passwordHash = await bcrypt.hash(input.password, 12);
    // Recheck after the asynchronous hash to prevent concurrent duplicates.
    if (store.users.some(u => u.email === input.email)) throw new HttpError(409, 'Unable to create an account with these details.');
    const user = {id: store.id(), displayName: input.displayName, email: input.email, passwordHash, role: 'user'};
    store.users.push(user); await regenerate(req); req.session.userId = user.id; await saveSession(req); ok(res, publicUser(user), 201);
  });
  api.post('/auth/login', authLimit, async (req, res) => {
    const input = credentials.parse(req.body); const user = store.users.find(u => u.email === input.email);
    const valid = user?.passwordHash ? await bcrypt.compare(input.password, user.passwordHash) : (await bcrypt.hash(input.password, 12), false);
    if (!valid) throw new HttpError(401, 'Email or password is incorrect.');
    await regenerate(req); req.session.userId = user.id; await saveSession(req); ok(res, publicUser(user));
  });
  api.post('/auth/logout', (req, res, next) => req.session.destroy(error => {if (error) return next(error); res.clearCookie('ulamify.sid', {path: '/', sameSite: 'lax', httpOnly: true}); ok(res, null);}));
  api.get('/ingredients', (req, res) => {
    const q = z.string().trim().max(100).parse(req.query.q || '');
    const normalized = normalizeIngredient(q);
    const names = [...new Set(store.recipes.flatMap(r => r.ingredients.map(i => normalizeIngredient(i.name))))].sort();
    ok(res, names.filter(name => !q || name.includes(normalized)).slice(0, 30));
  });
  api.get('/recipes', (req, res) => {
    const filters = filtersSchema.parse(req.query);
    const available = [...new Set((filters.ingredients || '').split(',').map(value => normalizeIngredient(value)).filter(Boolean))];
    if (available.length > 50 || available.some(i => i.length > 100)) throw new HttpError(400, 'Choose up to 50 ingredients, each under 100 characters.');
    let rows = store.recipes.map(r => ({...serializeRecipe(r, store), ...(available.length ? {match: matchRecipe(r, available)} : {})}));
    rows = rows.filter(r => (!filters.q || `${r.title} ${r.author.displayName}`.toLowerCase().includes(filters.q.toLowerCase())) && (filters.maxCost === undefined || r.cost <= filters.maxCost) && (filters.maxTime === undefined || r.time <= filters.maxTime));
    if (available.length) {rows = rows.filter(r => r.match.matchedCount > 0); for (const name of available) store.searches.set(name, (store.searches.get(name) || 0) + 1);}
    rows.sort((a, b) => filters.sort === 'cost' ? a.cost - b.cost : filters.sort === 'time' ? a.time - b.time : filters.sort === 'recent' ? b.createdAt.localeCompare(a.createdAt) : filters.sort === 'rating' || !available.length ? b.rating - a.rating : b.match.matchPercentage - a.match.matchPercentage || b.rating - a.rating);
    ok(res, rows);
  });
  api.get('/recipes/:id', (req, res) => ok(res, serializeRecipe(findRecipe(req.params.id), store)));
  api.get('/users/:id', (req, res) => {const user = store.users.find(u => u.id === req.params.id); if (!user) throw new HttpError(404, 'This kitchen could not be found.'); ok(res, {...publicUser(user), recipes: store.recipes.filter(r => r.authorId === user.id).map(r => serializeRecipe(r, store))});});
  api.get('/my/recipes', signedIn, (req, res) => ok(res, store.recipes.filter(r => r.authorId === req.user.id).map(r => serializeRecipe(r, store))));
  api.post('/recipes', signedIn, (req, res) => {
    const input = recipeSchema.parse(req.body); const recipe = {...input, id: store.id(), authorId: req.user.id, ingredients: input.ingredients.map(i => ({...i, name: normalizeIngredient(i.name)})), ratingTotal: 0, ratingCount: 0, createdAt: new Date().toISOString()};
    store.recipes.push(recipe); ok(res, serializeRecipe(recipe, store), 201);
  });
  api.put('/recipes/:id', signedIn, (req, res) => {const r = findRecipe(req.params.id); owner(req, r); const input = recipeSchema.parse(req.body); Object.assign(r, input, {ingredients: input.ingredients.map(i => ({...i, name: normalizeIngredient(i.name)}))}); ok(res, serializeRecipe(r, store));});
  api.delete('/recipes/:id', signedIn, (req, res) => {const r = findRecipe(req.params.id); owner(req, r); store.recipes = store.recipes.filter(i => i.id !== r.id); store.reviews = store.reviews.filter(i => i.recipeId !== r.id); store.reports = store.reports.filter(i => i.recipeId !== r.id); for (const favorites of store.favorites.values()) favorites.delete(r.id); ok(res, null);});
  api.get('/favorites', signedIn, (req, res) => ok(res, store.recipes.filter(r => store.favorites.get(req.user.id)?.has(r.id)).map(r => serializeRecipe(r, store))));
  api.post('/favorites/:id', signedIn, (req, res) => {findRecipe(req.params.id); if (!store.favorites.has(req.user.id)) store.favorites.set(req.user.id, new Set()); store.favorites.get(req.user.id).add(req.params.id); ok(res, null);});
  api.delete('/favorites/:id', signedIn, (req, res) => {store.favorites.get(req.user.id)?.delete(req.params.id); ok(res, null);});
  const contributionLimit = rateLimit({windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, message: {success: false, error: {message: 'Please wait before submitting more contributions.'}}});
  api.post('/recipes/:id/reviews', signedIn, contributionLimit, (req, res) => {
    findRecipe(req.params.id); const input = z.object({rating: z.number().int().min(1).max(5), text: z.string().trim().min(5).max(2000)}).parse(req.body);
    if (store.reviews.some(r => r.recipeId === req.params.id && r.userId === req.user.id)) throw new HttpError(409, 'You already reviewed this recipe.');
    const review = {...input, id: store.id(), recipeId: req.params.id, userId: req.user.id, createdAt: new Date().toISOString()}; store.reviews.push(review); ok(res, review, 201);
  });
  api.post('/recipes/:id/reports', signedIn, contributionLimit, (req, res) => {findRecipe(req.params.id); const input = z.object({reason: z.enum(['Spam', 'Image ownership', 'Harassment', 'Other']), details: z.string().trim().max(2000).default('')}).parse(req.body); const report = {...input, id: store.id(), recipeId: req.params.id, userId: req.user.id, status: 'open'}; store.reports.push(report); ok(res, {id: report.id}, 201);});
  api.get('/dashboard', (req, res) => {const recipes = store.recipes.map(r => serializeRecipe(r, store)); ok(res, {recipeCount: recipes.length, cookCount: store.users.length, searchCount: [...store.searches.values()].reduce((a, b) => a + b, 0), topRated: recipes.filter(r => r.ratingCount >= 5).sort((a, b) => b.rating - a.rating).slice(0, 3), recent: [...recipes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3), ingredients: [...store.searches].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({name, count}))});});
  return api;
}
