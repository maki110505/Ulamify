import {createRecipeList} from './recipe-list.js';
export function createDashboard(store) {
  return async function dashboard({maxCost, maxTime}) {
    // Keep counts, rankings and recipe details in the same read snapshot.
    return store.transaction(async connection => {
      const [[counts]] = await connection.query(`SELECT
        (SELECT COUNT(*) FROM recipes) AS recipeCount,
        (SELECT COUNT(*) FROM users) AS cookCount,
        (SELECT COUNT(*) FROM search_logs) AS searchCount`);
      const [ingredients] = await connection.query(`SELECT i.name,COUNT(*) AS count
        FROM search_log_ingredients s JOIN ingredients i ON i.id=s.ingredient_id
        GROUP BY i.id,i.name ORDER BY count DESC,i.name LIMIT 5`);
      const [top] = await connection.query(`SELECT recipe_id AS id FROM recipe_ratings
        WHERE rating_count >= 5
        ORDER BY average_rating DESC,rating_count DESC,recipe_id LIMIT 3`);
      const [recent] = await connection.query('SELECT id FROM recipes ORDER BY created_at DESC,id LIMIT 3');
      const [picks] = await connection.execute(`SELECT id FROM recipes
        WHERE (? IS NULL OR total_cost_php <= ?) AND (? IS NULL OR cooking_minutes <= ?)
        ORDER BY total_cost_php,cooking_minutes,id LIMIT 6`,
      [maxCost ?? null, maxCost ?? null, maxTime ?? null, maxTime ?? null]);
      const ids = [...new Set([...top, ...recent, ...picks].map(r => r.id))];
      const summaries = await createRecipeList(store)({ids, pageSize: Math.max(1, ids.length)}, null, connection);
      const recipes = new Map(summaries.items.map(r => [r.id, r]));
      const ordered = rows => rows.map(r => recipes.get(r.id));
      return {...counts, ingredients, topRated: ordered(top), recent: ordered(recent),
        picks: ordered(picks), filters: {maxCost: maxCost ?? null, maxTime: maxTime ?? null}};
    });
  };
}
