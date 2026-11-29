import {z} from 'zod';
import {HttpError} from '../middleware/errors.js';
import {normalizeIngredient} from '../services/matching.js';

export const emptyPreferences = () => ({goals: [], maxCost: null, maxTime: null, categories: [], pantry: []});
const unique = values => new Set(values).size === values.length;
export const preferencesInput = z.object({
  action: z.enum(['draft', 'complete', 'skip']), step: z.number().int().min(1).max(5), revision: z.number().int().min(0).max(4294967294),
  choices: z.object({goals: z.array(z.enum(['ingredients', 'budget', 'discover', 'share'])).max(4).refine(unique),
    maxCost: z.union([z.literal(100), z.literal(150), z.literal(200), z.literal(300), z.null()]),
    maxTime: z.union([z.literal(20), z.literal(30), z.literal(45), z.literal(60), z.null()]),
    categories: z.array(z.string().trim().min(1).max(60)).max(10).refine(unique),
    pantry: z.array(z.string().trim().min(1).max(100)).max(50).refine(unique),
  }).strict(),
}).strict();

export function createPreferences(store) {
  const present = row => row ? {status: row.status, eligible: Boolean(row.onboarding_eligible), step: row.step_no, revision: row.revision,
    draft: {...emptyPreferences(), ...row.draft}, preferences: {...emptyPreferences(), ...row.preferences}}
    : {status: 'unconfigured', eligible: false, step: 1, revision: 0, draft: emptyPreferences(), preferences: emptyPreferences()};
  async function get(userId, connection = store.pool) {
    const [[row]] = await connection.execute('SELECT * FROM user_preferences WHERE user_id=?', [userId]);
    return present(row);
  }
  async function save(userId, value) {
    const input = preferencesInput.parse(value);
    const aliases = await store.aliases();
    const choices = {...input.choices, pantry: [...new Set(input.choices.pantry.map(name => normalizeIngredient(name, aliases)))]};
    return store.transaction(async connection => {
      // Lock the account too: two first writes cannot both create the preference row.
      await connection.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [userId]);
      const current = await get(userId, connection);
      if (current.revision !== input.revision) throw new HttpError(409, 'Your setup changed in another tab. Reload it before saving.');
      if (input.action === 'skip' && current.status !== 'pending') throw new HttpError(409, 'This setup is already finished. You can edit your cooking preferences.');
      const [categories] = await connection.query('SELECT DISTINCT category FROM recipes');
      if (choices.categories.some(name => !categories.some(row => row.category === name))) throw new HttpError(400, 'Some categories are no longer available. Refresh the choices.');
      if (choices.pantry.length) {
        const [ingredients] = await connection.query(`SELECT name FROM ingredients WHERE name IN (${choices.pantry.map(() => '?').join(',')})`, choices.pantry);
        if (choices.pantry.some(name => !ingredients.some(row => row.name === name))) throw new HttpError(400, 'Choose ingredients from the suggestions.');
      }
      const complete = input.action === 'complete';
      const status = complete ? 'completed' : input.action === 'skip' ? 'skipped' : current.status === 'unconfigured' ? 'pending' : current.status;
      const applied = complete ? choices : current.preferences;
      await connection.execute(`INSERT INTO user_preferences(user_id,onboarding_eligible,status,step_no,revision,draft,preferences,completed_at)
        VALUES(?,?,?,?,?,?,?,IF(?,CURRENT_TIMESTAMP(3),NULL))
        ON DUPLICATE KEY UPDATE status=VALUES(status),step_no=VALUES(step_no),revision=VALUES(revision),draft=VALUES(draft),
        preferences=VALUES(preferences),completed_at=IF(?,CURRENT_TIMESTAMP(3),completed_at)`,
      [userId, current.eligible, status, complete ? 5 : input.step, current.revision + 1, JSON.stringify(choices), JSON.stringify(applied), complete, complete]);
      return get(userId, connection);
    });
  }
  return {get, save};
}
