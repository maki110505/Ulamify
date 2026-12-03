import {recipeCollections} from './collections.js';
import {normalizeIngredient, matchRecipe} from '../services/matching.js';
import {HttpError} from '../middleware/errors.js';

// Filter, rank, count and slice in SQL before loading only the selected summaries.
export function createRecipeList(store) {
  return async function list(input, userId = null, connection = null) {
    const filters = {scope: 'public', sort: 'recent', page: 1, pageSize: 12, language: 'en', ...input};
    // A dashboard already owns a transaction connection. Reuse it for aliases
    // instead of waiting for a second pool slot during simultaneous dashboards.
    const dictionary = await store.aliases(connection || store.pool);
    const available = [...new Set((filters.ingredients || '').split(',').map(value => normalizeIngredient(value, dictionary)).filter(Boolean))];
    if (available.length > 50 || available.some(value => value.length > 100)) throw new HttpError(400, 'Choose up to 50 ingredients, each under 100 characters.');
    const read = async connection => {
      if (filters.collectionId) {
        const [[owned]] = await connection.execute('SELECT id FROM saved_collections WHERE id=? AND user_id=?', [filters.collectionId, userId]);
        if (!owned) throw new HttpError(404, 'This collection could not be found.');
      }
      const args = []; const conditions = [];
      let from = `FROM recipes r JOIN users u ON u.id=r.author_id JOIN recipe_ratings v ON v.recipe_id=r.id
        LEFT JOIN recipe_translations t ON t.recipe_id=r.id
        LEFT JOIN media_assets m ON m.id=r.media_asset_id`;
      if (available.length) {
        from += ` JOIN (SELECT ri.recipe_id,COUNT(*) AS total,SUM(i.name IN (${available.map(() => '?').join(',')})) AS matched
          FROM recipe_ingredients ri JOIN ingredients i ON i.id=ri.ingredient_id GROUP BY ri.recipe_id) g ON g.recipe_id=r.id`;
        args.push(...available); conditions.push('g.matched > 0');
      }
      const filter = (sql, ...values) => {conditions.push(sql); args.push(...values);};
      if (filters.maxCost !== undefined) filter('r.total_cost_php <= ?', filters.maxCost);
      if (filters.maxTime !== undefined) filter('r.cooking_minutes <= ?', filters.maxTime);
      if (filters.category) filter('r.category = ?', filters.category);
      else if (filters.categories?.length) filter(`r.category IN (${filters.categories.map(() => '?').join(',')})`, ...filters.categories);
      if (filters.authorId) filter('r.author_id = ?', filters.authorId);
      if (filters.ids) filter(filters.ids.length ? `r.id IN (${filters.ids.map(() => '?').join(',')})` : 'FALSE', ...filters.ids);
      if (filters.scope === 'mine') filter('r.author_id = ?', userId);
      if (filters.scope === 'favorites') filter('EXISTS (SELECT 1 FROM favorites f WHERE f.recipe_id=r.id AND f.user_id=?)', userId);
      if (filters.collectionId) filter('EXISTS (SELECT 1 FROM saved_collection_recipes sc WHERE sc.recipe_id=r.id AND sc.user_id=? AND sc.collection_id=?)', userId, filters.collectionId);
      const collection = recipeCollections.find(item => item.id === filters.collection);
      if (collection?.recipeIds) filter(`r.id IN (${collection.recipeIds.map(() => '?').join(',')})`, ...collection.recipeIds);
      if (collection?.id === 'budget') filter('r.total_cost_php <= 150');
      if (collection?.id === 'quick') filter('r.cooking_minutes <= 30');
      if (collection?.id === 'favorites') filter('v.rating_count >= 5');
      if (filters.q) {
        const term = '%' + filters.q.normalize('NFKC').trim().replace(/[!%_]/g, value => '!' + value) + '%';
        filter(`(r.title LIKE ? ESCAPE '!' OR u.display_name LIKE ? ESCAPE '!' OR
          (t.source_hash <> '' AND t.translated_language=? AND JSON_UNQUOTE(JSON_EXTRACT(t.content,'$.title')) LIKE ? ESCAPE '!'))`, term, term, filters.language, term);
      }
      const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
      const rating = 'v.average_rating DESC,r.id';
      const orders = {cost: 'r.total_cost_php,r.id', time: 'r.cooking_minutes,r.id', recent: 'r.created_at DESC,r.id', rating,
        match: available.length ? `ROUND(g.matched/g.total*100) DESC,${rating}` : rating};
      const order = orders[filters.sort];
      const [[count]] = await connection.execute(`SELECT COUNT(*) AS total ${from}${where}`, args);
      const total = Number(count.total); const totalPages = Math.ceil(total / filters.pageSize);
      const page = Math.min(filters.page, Math.max(1, totalPages));
      const [rows] = await connection.query(`SELECT r.id,r.title,r.description,r.category,r.cooking_minutes,r.total_cost_php,r.servings,r.created_at,
        r.image_key,r.image_alt,r.media_asset_id,u.id AS author_id,u.username,u.display_name,u.location,
        v.average_rating,v.rating_count,v.trusted,m.width,m.height,m.variants,
        t.original_language,t.translated_language,t.source_hash,
        JSON_UNQUOTE(JSON_EXTRACT(t.content,'$.title')) AS translated_title,
        JSON_UNQUOTE(JSON_EXTRACT(t.content,'$.description')) AS translated_description
        ${from}${where} ORDER BY ${order} LIMIT ? OFFSET ?`, [...args, filters.pageSize, (page - 1) * filters.pageSize]);
      const ids = rows.map(row => row.id);
      const [ingredients] = available.length && ids.length ? await connection.query(`SELECT ri.recipe_id,i.name FROM recipe_ingredients ri JOIN ingredients i ON i.id=ri.ingredient_id WHERE ri.recipe_id IN (${ids.map(() => '?').join(',')}) ORDER BY ri.position_no`, ids) : [[]];
      const items = rows.map(row => ({summary: true, id: row.id, title: row.title, description: row.description, category: row.category,
        authorId: row.author_id, author: {id: row.author_id, username: row.username, displayName: row.display_name, location: row.location},
        image: row.image_key, imageAlt: row.image_alt || '', photo: row.media_asset_id ? {width: row.width, height: row.height, widths: row.variants} : null,
        time: row.cooking_minutes, cost: row.total_cost_php, servings: row.servings, createdAt: row.created_at.toISOString(),
        rating: Math.round(row.average_rating * 10) / 10, averageRating: row.average_rating, ratingCount: row.rating_count, trusted: Boolean(row.trusted),
        ...(row.original_language ? {originalLanguage: row.original_language} : {}),
        ...(row.translated_title ? {translation: {language: row.translated_language, title: row.translated_title, description: row.translated_description, needsReview: !row.source_hash}} : {}),
        ...(available.length ? {match: matchRecipe({ingredients: ingredients.filter(item => item.recipe_id === row.id)}, available, dictionary)} : {}),
      }));
      return {items, page, pageSize: filters.pageSize, total, totalPages};
    };
    return connection ? read(connection) : store.transaction(read);
  };
}
