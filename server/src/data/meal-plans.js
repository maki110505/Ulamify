import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {HttpError} from '../middleware/errors.js';

export const mealDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(value + 'T12:00:00Z');
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value && value >= '2000-01-01' && value <= '2100-12-31';
}, 'Choose a valid calendar date between 2000 and 2100.');
export const mealSlot = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);
const recipeId = z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/);
export const mealRange = z.object({from: mealDate, to: mealDate}).strict().refine(({from, to}) => {
  const days = (Date.parse(to) - Date.parse(from)) / 86400000;
  return days >= 0 && days <= 41;
}, 'Choose a calendar range of up to 42 days.');
export const mealCreate = z.object({date: mealDate, slot: mealSlot, recipeId}).strict();
export const mealEdit = z.object({date: mealDate, slot: mealSlot, recipeId: recipeId.optional(), revision: z.number().int().min(1).max(4294967294), swapRevision: z.number().int().min(1).max(4294967294).optional()}).strict();
export const mealDelete = z.object({revision: z.number().int().min(1).max(4294967294)}).strict();

export function createMealPlans(store) {
  const conflict = () => new HttpError(409, 'Your meal calendar changed. Refresh it before trying again.');
  async function lock(connection, userId) {
    const [[user]] = await connection.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [userId]);
    if (!user) throw new HttpError(401, 'Log in to continue.');
  }
  async function owned(connection, userId, id) {
    const [[row]] = await connection.execute("SELECT *,DATE_FORMAT(meal_date,'%Y-%m-%d') AS day FROM meal_plans WHERE user_id=? AND id=?", [userId, id]);
    if (!row) throw new HttpError(404, 'This planned dish could not be found.');
    return row;
  }
  async function recipe(connection, id) {
    const [[row]] = await connection.execute('SELECT id,title FROM recipes WHERE id=? FOR UPDATE', [id]);
    if (!row) throw new HttpError(404, 'This recipe is no longer here.');
    return row;
  }
  async function list(userId, range, connection = store.pool) {
    const {from, to} = mealRange.parse(range);
    const [rows] = await connection.execute(`SELECT p.id,p.meal_slot,p.recipe_id,p.recipe_title,p.revision,DATE_FORMAT(p.meal_date,'%Y-%m-%d') AS day,
      r.title,r.category,r.image_key,r.image_alt,r.media_asset_id,r.cooking_minutes,r.total_cost_php,r.servings,m.width,m.height,m.variants,
      t.original_language,t.translated_language,t.source_hash,JSON_UNQUOTE(JSON_EXTRACT(t.content,'$.title')) AS translated_title
      FROM meal_plans p LEFT JOIN recipes r ON r.id=p.recipe_id LEFT JOIN media_assets m ON m.id=r.media_asset_id
      LEFT JOIN recipe_translations t ON t.recipe_id=r.id WHERE p.user_id=? AND p.meal_date BETWEEN ? AND ? ORDER BY p.meal_date,p.meal_slot`, [userId, from, to]);
    return rows.map(row => ({id: row.id, date: row.day, slot: row.meal_slot, revision: row.revision, recipeId: row.recipe_id, title: row.title || row.recipe_title,
      recipe: row.recipe_id ? {summary: true, id: row.recipe_id, title: row.title, category: row.category, image: row.image_key, imageAlt: row.image_alt || '',
        time: row.cooking_minutes, cost: row.total_cost_php, servings: row.servings,
        photo: row.media_asset_id ? {width: row.width, height: row.height, widths: row.variants} : null,
        originalLanguage: row.original_language || '', ...(row.translated_title ? {translation: {language: row.translated_language, title: row.translated_title, needsReview: !row.source_hash}} : {})} : null}));
  }
  return {list,
    async create(userId, value) {
      const input = mealCreate.parse(value);
      return store.transaction(async connection => {
        await lock(connection, userId); const selected = await recipe(connection, input.recipeId);
        const [[occupied]] = await connection.execute('SELECT id FROM meal_plans WHERE user_id=? AND meal_date=? AND meal_slot=?', [userId, input.date, input.slot]);
        if (occupied) throw new HttpError(409, 'This meal slot already has a dish. Edit that dish to replace it.');
        const id = randomUUID();
        await connection.execute('INSERT INTO meal_plans(id,user_id,meal_date,meal_slot,recipe_id,recipe_title) VALUES(?,?,?,?,?,?)', [id, userId, input.date, input.slot, selected.id, selected.title]);
        return (await list(userId, {from: input.date, to: input.date}, connection)).find(row => row.id === id);
      });
    },
    async edit(userId, id, value) {
      const input = mealEdit.parse(value);
      return store.transaction(async connection => {
        // All of this member's moves, swaps, replacements and deletions serialize here.
        await lock(connection, userId); const current = await owned(connection, userId, id);
        if (current.revision !== input.revision) throw conflict();
        const selected = input.recipeId ? await recipe(connection, input.recipeId) : {id: current.recipe_id, title: current.recipe_title};
        const [[target]] = await connection.execute("SELECT *,DATE_FORMAT(meal_date,'%Y-%m-%d') AS day FROM meal_plans WHERE user_id=? AND meal_date=? AND meal_slot=? AND id<>?", [userId, input.date, input.slot, id]);
        if (target && input.swapRevision !== target.revision || !target && input.swapRevision !== undefined) throw conflict();
        if (target) {
          // Temporarily free the destination, then restore its dish at the source, atomically.
          await connection.execute('DELETE FROM meal_plans WHERE user_id=? AND id=?', [userId, target.id]);
        }
        await connection.execute('UPDATE meal_plans SET meal_date=?,meal_slot=?,recipe_id=?,recipe_title=?,revision=revision+1 WHERE user_id=? AND id=?', [input.date, input.slot, selected.id, selected.title, userId, id]);
        if (target) await connection.execute('INSERT INTO meal_plans(id,user_id,meal_date,meal_slot,recipe_id,recipe_title,revision,created_at) VALUES(?,?,?,?,?,?,?,?)', [target.id, userId, current.day, current.meal_slot, target.recipe_id, target.recipe_title, target.revision + 1, target.created_at]);
        return {id, date: input.date, slot: input.slot, swapped: Boolean(target)};
      });
    },
    async remove(userId, id, value) {
      const input = mealDelete.parse(value);
      return store.transaction(async connection => {
        await lock(connection, userId); const current = await owned(connection, userId, id);
        if (current.revision !== input.revision) throw conflict();
        await connection.execute('DELETE FROM meal_plans WHERE user_id=? AND id=?', [userId, id]);
        return {date: current.day, slot: current.meal_slot, recipeId: current.recipe_id};
      });
    },
  };
}
