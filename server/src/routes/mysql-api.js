import { Router, raw } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { recipeSchema, filtersSchema, credentials, registerSchema } from './api.js';
import { publicUser } from '../data/mysql-store.js';
import { HttpError } from '../middleware/errors.js';
import { normalizeIngredient, matchRecipe } from '../services/matching.js';
import { createAuth } from '../middleware/auth.js';
import { SESSION_MAX_AGE } from '../db/session-store.js';
import { createModeration } from '../data/moderation.js';
import { createDashboard } from '../data/dashboard.js';
import { recipeCollections, inCollection } from '../data/collections.js';
import { createMedia } from '../data/media.js';
import { createSavedCollections } from '../data/saved-collections.js';
import {createHash} from 'node:crypto';
import {createRecipeList} from '../data/recipe-list.js';
import {createPreferences} from '../data/preferences.js';
import {createMealPlans} from '../data/meal-plans.js';
import {createMailer} from '../services/mail.js';
import {createEmailAuth, canSignIn, RECOVERY_MESSAGE, CONFIRM_MESSAGE} from '../services/email-auth.js';

const signupSchema = registerSchema.extend({
  username: z.string().trim().toLowerCase().min(3).max(30).regex(/^[a-z0-9_-]+$/, 'Use letters, numbers, underscores or hyphens.'),
});
const recipeFilters = filtersSchema.extend({category: z.string().trim().max(60).optional(),
  collection: z.enum(recipeCollections.map(item => item.id)).optional()});
const reviewSchema = z.object({rating: z.number().int().min(1).max(5), text: z.string().trim().min(5).max(2000)});
const deletionReason = z.string().trim().min(1).max(1000).optional();
const reportSchema = z.object({reason: z.enum(['Spam','Image ownership','Harassment','Other']), details: z.string().trim().max(2000).default('')});
const dashboardFilters = z.object({
  maxCost: z.coerce.number().min(0).max(100000).optional(),
  maxTime: z.coerce.number().int().min(1).max(1440).optional(),
});
const collectionName = z.object({name: z.string().trim().min(1).max(60).refine(value => !/[\u0000-\u001f\u007f]/.test(value), 'Use a name without control characters.')});
const collectionId = z.uuid();
const collectionMemberships = z.object({collectionIds: z.array(collectionId).max(50).refine(ids => new Set(ids).size === ids.length, 'Choose each collection once.')});
const savedRecipeId = z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/);

export function createMysqlApi(store, {mailer, recoveryConfig} = {}) {
  const api = Router();
  const ok = (res, data, status = 200) => res.status(status).json({success: true, data});
  const {requireAuth: signedIn, requireOwner, requireAdmin} = createAuth(store);
  const moderation = createModeration(store);
  const media = createMedia(store);
  const savedCollections = createSavedCollections(store);
  const recovery = createEmailAuth(store, mailer || createMailer(), recoveryConfig);
  api.recovery = recovery;
  const collectionLimit = rateLimit({windowMs: 900000, limit: 120, keyGenerator: req => req.user.id, standardHeaders: 'draft-8', legacyHeaders: false,
    message: {success: false, error: {message: 'Please wait before making more collection changes.'}}});
  const preferenceLimit = rateLimit({windowMs: 900000, limit: 180, keyGenerator: req => req.user.id, standardHeaders: 'draft-8', legacyHeaders: false,
    message: {success: false, error: {message: 'Please wait before saving more cooking preferences.'}}});
  const dashboard = createDashboard(store);
  const recipeList = createRecipeList(store);
  const preferences = createPreferences(store);
  const mealPlans = createMealPlans(store);
  const mealLimit = rateLimit({windowMs: 900000, limit: 120, keyGenerator: req => req.user.id, standardHeaders: 'draft-8', legacyHeaders: false,
    message: {success: false, error: {message: 'Please wait before making more meal calendar changes.'}}});
  const owner = requireOwner(async req => (await findRecipe(req.params.id)).authorId);
  const findRecipe = async id => {
    const row = (await store.recipes([id]))[0];
    if (!row) throw new HttpError(404, 'This recipe is no longer here.');
    return row;
  };
  const startSession = async (req, user) => {
    await new Promise((resolve, reject) => req.session.regenerate(e => e ? reject(e) : resolve()));
    req.session.userId = user.id;
    req.session.authVersion = user.auth_version ?? 0;
    req.session.authExpiresAt = Date.now() + SESSION_MAX_AGE;
    // Remove expired rows whenever a new session is started.
    await store.pool.execute('DELETE FROM sessions WHERE expires_at <= ?', [Date.now()]);
    await new Promise((resolve, reject) => req.session.save(e => e ? reject(e) : resolve()));
  };
  const authLimit = rateLimit({windowMs: 900000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false});
  const contributionLimit = rateLimit({windowMs: 3600000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false});
  api.get('/health', async (req, res) => {
    try {
      await store.pool.query('SELECT 1');
      ok(res, {status: 'ok', service: 'ulamify-api', storage: 'mysql', provider: store.pool.databaseProvider || 'mysql', database: 'connected'});
    } catch {
      res.status(503).json({success: false, error: {message: 'Database is unavailable.'}});
    }
  });
  api.get('/auth/me', async (req, res) => {
    const user = req.session.userId ? await store.userById(req.session.userId) : null;
    const current = canSignIn(user) && (req.session.authVersion ?? 0) === (user.auth_version ?? 0);
    if (req.session.userId && (!current || user.is_banned)) {
      await new Promise((resolve, reject) => req.session.destroy(e => e ? reject(e) : resolve()));
      res.clearCookie('ulamify.sid', {path: '/', sameSite: 'lax', httpOnly: true});
    }
    ok(res, current && !user.is_banned ? publicUser(user) : null);
  });
  api.post('/auth/register', authLimit, async (req, res) => {
    const input = signupSchema.parse(req.body);
    const user = await store.createUser(input, await bcrypt.hash(input.password, 12), {onboarding: true, verificationRequired: true});
    recovery.requestConfirmation(user.email);
    ok(res, {...publicUser(user), verificationRequired: true}, 201);
  });
  api.post(['/auth/login', '/admin/login'], authLimit, async (req, res) => {
    const input = credentials.parse(req.body);
    const user = await store.userByEmail(input.email);
    const valid = user?.password_hash ? await bcrypt.compare(input.password, user.password_hash) : (await bcrypt.hash(input.password, 12), false);
    if (!valid) throw new HttpError(401, 'Email or password is incorrect.');
    if (user.is_banned) throw new HttpError(403, 'This account is banned.');
    if (/^\/admin\//i.test(req.path) && user.role !== 'admin') throw new HttpError(403, 'Administrator access is required.');
    if (!canSignIn(user)) {recovery.requestConfirmation(user.email); return ok(res, {verificationRequired: true}, 202);}
    await startSession(req, user);
    ok(res, publicUser(user));
  });
  api.get('/admin/me', async (req, res) => {
    const user = req.session.userId ? await store.userById(req.session.userId) : null;
    if (user?.role === 'admin' && canSignIn(user) && !user.is_banned && (req.session.authVersion ?? 0) === (user.auth_version ?? 0)) return ok(res, publicUser(user));
    if (req.session.userId) {
      await new Promise((resolve, reject) => req.session.destroy(e => e ? reject(e) : resolve()));
      req.clearLoginCookie();
    }
    ok(res, null);
  });
  api.post(['/auth/logout', '/admin/logout'], (req, res, next) => req.session.destroy(error => {
    if (error) return next(error);
    req.clearLoginCookie();
    ok(res, null);
  }));
  const recoveryEmail = z.string().trim().toLowerCase().max(254).pipe(z.email());
  const recoveryRequest = z.object({email: recoveryEmail});
  const resetSchema = z.object({email: recoveryEmail, code: z.string().regex(/^\d{6}$/, 'Enter the six-digit code from your email.'), password: registerSchema.shape.password, confirmPassword: z.string().max(72)}).strict()
    .refine(input => input.password === input.confirmPassword, {path: ['confirmPassword'], message: 'Your passwords don’t match.'});
  const recoveryIpLimit = rateLimit({windowMs: 900000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false,
    message: {success: false, error: {message: 'Please wait before requesting another email.'}}});
  const recoveryEmailLimit = rateLimit({windowMs: 3600000, limit: 3, standardHeaders: false, legacyHeaders: false,
    keyGenerator: req => createHash('sha256').update(req.recoveryEmail).digest('hex'),
    handler: (req, res) => ok(res, {message: RECOVERY_MESSAGE}, 202)});
  const resetLimit = rateLimit({windowMs: 900000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false,
    message: {success: false, error: {message: 'Too many reset attempts. Please wait and try again.'}}});
  api.post(['/auth/forgot-password', '/admin/forgot-password'], recoveryIpLimit, (req, res, next) => {
    req.recoveryEmail = recoveryRequest.parse(req.body).email; next();
  }, recoveryEmailLimit, (req, res) => {
    recovery.request(req.recoveryEmail, req.path.toLowerCase().startsWith('/admin/') ? 'admin' : 'member');
    ok(res, {message: RECOVERY_MESSAGE}, 202);
  });
  api.post('/auth/resend-confirmation', recoveryIpLimit, async (req, res) => {
    const {email} = recoveryRequest.parse(req.body); recovery.requestConfirmation(email); ok(res, {message: CONFIRM_MESSAGE}, 202);
  });
  api.post('/auth/confirm-email', resetLimit, async (req, res) => {
    const input = z.object({id: z.uuid(), token: z.string().regex(/^[A-Za-z0-9_-]{43}$/)}).strict().parse(req.body);
    const user = await recovery.confirm(input.id, input.token); await startSession(req, user); ok(res, publicUser(user));
  });
  api.post(['/auth/reset-password', '/admin/reset-password'], resetLimit, async (req, res) => {
    const input = resetSchema.parse(req.body);
    const result = await recovery.reset(input.email, input.code, input.password, req.path.toLowerCase().startsWith('/admin/') ? 'admin' : 'member');
    ok(res, result);
  });
  api.get('/my/preferences', signedIn, async (req, res) => ok(res, await preferences.get(req.user.id)));
  api.get('/my/meal-plans', signedIn, async (req, res) => ok(res, await mealPlans.list(req.user.id, req.query)));
  api.post('/my/meal-plans', signedIn, mealLimit, async (req, res) => ok(res, await mealPlans.create(req.user.id, req.body), 201));
  api.patch('/my/meal-plans/:id', signedIn, mealLimit, async (req, res) => ok(res, await mealPlans.edit(req.user.id, z.uuid().parse(req.params.id), req.body)));
  api.delete('/my/meal-plans/:id', signedIn, mealLimit, async (req, res) => ok(res, await mealPlans.remove(req.user.id, z.uuid().parse(req.params.id), req.body)));
  api.put('/my/preferences', signedIn, preferenceLimit, async (req, res) => ok(res, await preferences.save(req.user.id, req.body)));
  api.get('/ingredients', async (req, res) => {
    const q = z.string().trim().max(100).parse(req.query.q || '').normalize('NFKC').toLowerCase();
    // LOCATE treats percent and underscore as literal user input.
    const [rows] = await store.pool.execute(`SELECT DISTINCT i.name FROM ingredients i
      LEFT JOIN ingredient_aliases a ON a.ingredient_id=i.id
      WHERE LOCATE(?,i.name)>0 OR LOCATE(?,a.alias)>0 ORDER BY i.name LIMIT 30`, [q, q]);
    ok(res, rows.map(r => r.name));
  });
  api.get('/ingredients/aliases', async (req, res) => ok(res, await store.aliases()));
  api.get('/categories', async (req, res) => {
    const [rows] = await store.pool.query('SELECT DISTINCT category FROM recipes ORDER BY category');
    ok(res, rows.map(r => r.category));
  });
  const searchLimit = rateLimit({windowMs: 60000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false,
    message: {success: false, error: {message: 'Please wait before recording more searches.'}}});
  api.post('/searches', searchLimit, async (req, res) => {
    const input = z.object({id: z.uuid(), ingredients: z.array(z.string().trim().min(1).max(100)).min(1).max(50)}).parse(req.body);
    const user = req.session.userId ? await store.userById(req.session.userId) : null;
    if (user?.is_banned) throw new HttpError(403, 'This account is banned.');
    const dictionary = await store.aliases();
    const names = [...new Set(input.ingredients.map(v => normalizeIngredient(v, dictionary)))];
    const created = await store.logSearch(input.id, names, user?.id || null);
    ok(res, {id: input.id}, created ? 201 : 200);
  });
  const uploadLimit = rateLimit({windowMs: 900000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false});
  api.post('/media', signedIn, uploadLimit, raw({type: ['image/jpeg','image/png','image/webp'], limit: '8mb', inflate: false}), async (req, res) => {
    ok(res, await media.upload(req.user.id, req.body, req.get('content-type')?.split(';')[0]), 201);
  });
  api.delete('/media/:id', signedIn, async (req, res) => {
    await media.remove(req.params.id, req.user.id);
    ok(res, null);
  });
  api.get('/media/:id/:width.:format', async (req, res) => {
    const width = z.coerce.number().int().min(1).max(1600).parse(req.params.width);
    const format = z.enum(['webp','jpeg']).parse(req.params.format);
    const bytes = await media.variant(req.params.id, width, format, req.session.userId);
    res.type(format === 'webp' ? 'image/webp' : 'image/jpeg').send(bytes);
  });
  api.get('/collections', (req, res) => ok(res, recipeCollections.map(({id, label, description}) => ({id, label, description}))));
  api.get('/recipe-summaries', async (req, res, next) => {
    const filters = recipeFilters.extend({page: z.coerce.number().int().min(1).max(100000).default(1), pageSize: z.coerce.number().int().min(1).max(48).default(12),
      language: z.enum(['en','fil']).default('en'), categories: z.string().max(2500).transform((value, context) => {try {return JSON.parse(value);} catch {context.addIssue({code: 'custom', message: 'Choose valid recipe categories.'}); return z.NEVER;}}).pipe(z.array(z.string().min(1).max(60)).max(10)).optional(), scope: z.enum(['public','mine','favorites']).default('public'), authorId: z.string().min(1).max(64).optional(), collectionId: z.uuid().optional()}).refine(value => !value.collectionId || value.scope === 'favorites', 'Choose saved collections from favorites.').parse(req.query);
    if (filters.scope !== 'public') return signedIn(req, res, error => error ? next(error) : recipeList(filters, req.user.id).then(data => ok(res, data)).catch(next));
    ok(res, await recipeList(filters));
  });
  api.get('/recipes', async (req, res) => {
    const filters = recipeFilters.parse(req.query);
    const dictionary = await store.aliases();
    const available = [...new Set((filters.ingredients || '').split(',').map(v => normalizeIngredient(v, dictionary)).filter(Boolean))];
    if (available.length > 50 || available.some(v => v.length > 100)) throw new HttpError(400, 'Choose up to 50 ingredients, each under 100 characters.');
    let rows = (await store.recipes()).map(r => ({...r, ...(available.length ? {match: matchRecipe(r, available, dictionary)} : {})}));
    rows = rows.filter(r => (!filters.collection || inCollection(r, filters.collection)) &&
      (!filters.q || (r.title + ' ' + r.author.displayName).toLowerCase().includes(filters.q.toLowerCase())) &&
      (filters.maxCost === undefined || r.cost <= filters.maxCost) && (filters.maxTime === undefined || r.time <= filters.maxTime) &&
      (!filters.category || r.category === filters.category) && (!available.length || r.match.matchedCount > 0));
    rows.sort((a, b) => filters.sort === 'cost' ? a.cost-b.cost : filters.sort === 'time' ? a.time-b.time :
      filters.sort === 'recent' ? b.createdAt.localeCompare(a.createdAt) : filters.sort === 'rating' || !available.length ?
        b.averageRating-a.averageRating || a.id.localeCompare(b.id) : b.match.matchPercentage-a.match.matchPercentage || b.averageRating-a.averageRating || a.id.localeCompare(b.id));
    ok(res, rows);
  });
  api.get('/recipes/:id', async (req, res) => ok(res, await findRecipe(req.params.id)));
  api.get('/users/:id', async (req, res) => {
    const user = await store.userById(req.params.id);
    if (!user) throw new HttpError(404, 'This kitchen could not be found.');
    if (req.query.profile === '1') {
      const [[count]] = await store.pool.execute('SELECT COUNT(*) AS total FROM recipes WHERE author_id=?', [user.id]);
      return ok(res, {...publicUser(user), recipeCount: count.total});
    }
    ok(res, {...publicUser(user), recipes: (await store.recipes()).filter(r => r.authorId === user.id)});
  });
  api.get('/my/recipes', signedIn, async (req, res) => ok(res, (await store.recipes()).filter(r => r.authorId === req.user.id)));
  api.post('/recipes', signedIn, async (req, res) => {
    const id = await store.saveRecipe(recipeSchema.parse(req.body), req.user.id);
    ok(res, await findRecipe(id), 201);
  });
  api.put('/recipes/:id', signedIn, owner, async (req, res) => {
    await store.saveRecipe(recipeSchema.parse(req.body), req.user.id, req.params.id);
    ok(res, await findRecipe(req.params.id));
  });
  api.delete('/recipes/:id', signedIn, async (req, res) => {
    await store.deleteRecipe(req.params.id, req.user, deletionReason.parse(req.body?.reason));
    ok(res, null);
  });
  api.get('/favorites', signedIn, async (req, res) => {
    const [saved] = await store.pool.execute('SELECT recipe_id FROM favorites WHERE user_id=?', [req.user.id]);
    const ids = new Set(saved.map(r => r.recipe_id));
    ok(res, (await store.recipes()).filter(r => ids.has(r.id)));
  });
  api.get('/favorite-ids', signedIn, async (req, res) => {
    const [rows] = await store.pool.execute('SELECT recipe_id AS id FROM favorites WHERE user_id=? ORDER BY recipe_id', [req.user.id]);
    ok(res, rows);
  });
  api.post('/favorites/:id', signedIn, async (req, res) => {
    await savedCollections.favorite(req.user.id, savedRecipeId.parse(req.params.id), true);
    ok(res, null);
  });
  api.delete('/favorites/:id', signedIn, async (req, res) => {
    await savedCollections.favorite(req.user.id, savedRecipeId.parse(req.params.id), false);
    ok(res, null);
  });
  api.get('/my/collections', signedIn, async (req, res) => ok(res, await savedCollections.list(req.user.id)));
  api.post('/my/collections', signedIn, collectionLimit, async (req, res) => {
    ok(res, await savedCollections.create(req.user.id, collectionName.parse(req.body).name), 201);
  });
  api.get('/my/collections/:id', signedIn, async (req, res) => ok(res, await savedCollections.detail(req.user.id, collectionId.parse(req.params.id))));
  api.patch('/my/collections/:id', signedIn, collectionLimit, async (req, res) => {
    ok(res, await savedCollections.rename(req.user.id, collectionId.parse(req.params.id), collectionName.parse(req.body).name));
  });
  api.delete('/my/collections/:id', signedIn, collectionLimit, async (req, res) => {
    await savedCollections.remove(req.user.id, collectionId.parse(req.params.id)); ok(res, null);
  });
  api.put('/my/recipes/:id/collections', signedIn, collectionLimit, async (req, res) => {
    const input = collectionMemberships.parse(req.body);
    ok(res, await savedCollections.setMemberships(req.user.id, savedRecipeId.parse(req.params.id), input.collectionIds));
  });
  api.post('/recipes/:id/reviews', signedIn, contributionLimit, async (req, res) => {
    const input = reviewSchema.parse(req.body);
    ok(res, await store.createReview(req.params.id, req.user.id, input), 201);
  });
  api.put('/reviews/:id', signedIn, contributionLimit, async (req, res) => {
    ok(res, await store.updateReview(req.params.id, req.user.id, reviewSchema.parse(req.body)));
  });
  api.delete('/reviews/:id', signedIn, async (req, res) => {
    await store.deleteReview(req.params.id, req.user, deletionReason.parse(req.body?.reason));
    ok(res, null);
  });
  api.post('/recipes/:id/reports', signedIn, contributionLimit, async (req, res) => {
    ok(res, await moderation.report('recipe', req.params.id, req.user.id, reportSchema.parse(req.body)), 201);
  });
  api.post('/reviews/:id/reports', signedIn, contributionLimit, async (req, res) => {
    ok(res, await moderation.report('review', req.params.id, req.user.id, reportSchema.parse(req.body)), 201);
  });
  api.get('/admin/overview', signedIn, requireAdmin, async (req, res) => ok(res, await moderation.overview()));
  api.get('/admin/history', signedIn, requireAdmin, async (req, res) => {
    const page = z.coerce.number().int().min(1).max(100000).default(1).parse(req.query.page);
    const userId = z.string().min(1).max(64).optional().parse(req.query.userId);
    ok(res, await moderation.history(page, userId));
  });
  api.get('/admin/reports', signedIn, requireAdmin, async (req, res) => {
    const input = z.object({status: z.enum(['open','dismissed','removed','all']).default('open'), page: z.coerce.number().int().min(1).max(100000).default(1)}).parse(req.query);
    ok(res, await moderation.reports(input.status, input.page));
  });
  api.patch('/admin/reports/:id', signedIn, requireAdmin, async (req, res) => {
    const input = z.object({decision: z.enum(['dismiss','remove']), note: z.string().trim().max(1000).default('')}).parse(req.body);
    ok(res, await moderation.resolve(req.params.id, req.user, input));
  });
  api.get('/admin/users', signedIn, requireAdmin, async (req, res) => {
    const input = z.object({q: z.string().trim().max(100).default(''), page: z.coerce.number().int().min(1).max(100000).default(1)}).parse(req.query);
    ok(res, await moderation.users(input.q, input.page));
  });
  api.patch('/admin/users/:id/ban', signedIn, requireAdmin, async (req, res) => {
    const input = z.object({isBanned: z.boolean(), reason: z.string().trim().min(1).max(1000)}).parse(req.body);
    ok(res, await moderation.ban(req.params.id, input.isBanned, req.user, input.reason));
  });
  api.patch('/users/me', signedIn, async (req, res) => {
    const input = z.object({displayName: z.string().trim().min(2).max(60), location: z.string().trim().max(100), bio: z.string().trim().max(500)}).parse(req.body);
    await store.pool.execute('UPDATE users SET display_name=?,location=?,bio=? WHERE id=?', [input.displayName, input.location, input.bio, req.user.id]);
    ok(res, publicUser(await store.userById(req.user.id)));
  });
  api.get('/dashboard', async (req, res) => {
    ok(res, await dashboard(dashboardFilters.parse(req.query)));
  });
  return api;
}
