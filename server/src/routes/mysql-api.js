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

export function createMysqlApi(store) {
  const api = Router();
  const ok = (res, data, status = 200) => res.status(status).json({success: true, data});
  const {requireAuth: signedIn, requireOwner, requireAdmin} = createAuth(store);
  const moderation = createModeration(store);
  const media = createMedia(store);
  const dashboard = createDashboard(store);
  const owner = requireOwner(async req => (await findRecipe(req.params.id)).authorId);
  const findRecipe = async id => {
    const row = (await store.recipes()).find(r => r.id === id);
    if (!row) throw new HttpError(404, 'This recipe is no longer here.');
    return row;
  };
  const startSession = async (req, user) => {
    await new Promise((resolve, reject) => req.session.regenerate(e => e ? reject(e) : resolve()));
    req.session.userId = user.id;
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
      ok(res, {status: 'ok', service: 'ulamify-api', storage: 'mysql', database: 'connected'});
    } catch {
      res.status(503).json({success: false, error: {message: 'Database is unavailable.'}});
    }
  });
  api.get('/auth/me', async (req, res) => {
    const user = req.session.userId ? await store.userById(req.session.userId) : null;
    if (req.session.userId && (!user || user.is_banned)) {
      await new Promise((resolve, reject) => req.session.destroy(e => e ? reject(e) : resolve()));
      res.clearCookie('ulamify.sid', {path: '/', sameSite: 'lax', httpOnly: true});
    }
    ok(res, user && !user.is_banned ? publicUser(user) : null);
  });
  api.post('/auth/register', authLimit, async (req, res) => {
    const input = signupSchema.parse(req.body);
    const user = await store.createUser(input, await bcrypt.hash(input.password, 12));
    await startSession(req, user);
    ok(res, publicUser(user), 201);
  });
  api.post(['/auth/login', '/admin/login'], authLimit, async (req, res) => {
    const input = credentials.parse(req.body);
    const user = await store.userByEmail(input.email);
    const valid = user?.password_hash ? await bcrypt.compare(input.password, user.password_hash) : (await bcrypt.hash(input.password, 12), false);
    if (!valid) throw new HttpError(401, 'Email or password is incorrect.');
    if (user.is_banned) throw new HttpError(403, 'This account is banned.');
    if (/^\/admin\//i.test(req.path) && user.role !== 'admin') throw new HttpError(403, 'Administrator access is required.');
    await startSession(req, user);
    ok(res, publicUser(user));
  });
  api.get('/admin/me', async (req, res) => {
    const user = req.session.userId ? await store.userById(req.session.userId) : null;
    if (user?.role === 'admin' && !user.is_banned) return ok(res, publicUser(user));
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
  api.post('/favorites/:id', signedIn, async (req, res) => {
    await findRecipe(req.params.id);
    await store.pool.execute('INSERT INTO favorites(user_id,recipe_id) VALUES(?,?) ON DUPLICATE KEY UPDATE recipe_id=VALUES(recipe_id)', [req.user.id, req.params.id]);
    ok(res, null);
  });
  api.delete('/favorites/:id', signedIn, async (req, res) => {
    await store.pool.execute('DELETE FROM favorites WHERE user_id=? AND recipe_id=?', [req.user.id, req.params.id]);
    ok(res, null);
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
