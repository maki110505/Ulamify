import { createHash, randomUUID } from 'node:crypto';
import { HttpError } from '../middleware/errors.js';
import { normalizeIngredient } from '../services/matching.js';
import { recordDecision } from './decisions.js';

export function publicUser(row) {
  return {id: row.id, displayName: row.display_name, username: row.username,
    location: row.location, bio: row.bio, role: row.role};
}

export function createMysqlStore(pool) {
  function sourceHash(recipe) {
    const source = {title: recipe.title, description: recipe.description, note: recipe.note || '', regionalVariation: recipe.regionalVariation || '', servingSuggestion: recipe.servingSuggestion || '', ingredients: recipe.ingredients, steps: recipe.steps};
    return createHash('sha256').update(JSON.stringify(source)).digest('hex');
  }
  async function transaction(work) {
    const connection = await pool.getConnection();
    try {
      await connection.query("SET time_zone = '+00:00'");
      await connection.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
      await connection.beginTransaction();
      const result = await work(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally { connection.release(); }
  }
  async function userBy(field, value) {
    // Callers supply only the two column names defined below.
    const [rows] = await pool.execute(`SELECT * FROM users WHERE ${field} = ?`, [value]);
    return rows[0];
  }
  async function aliases(connection = pool) {
    const [rows] = await connection.query('SELECT a.alias, i.name FROM ingredient_aliases a JOIN ingredients i ON i.id = a.ingredient_id');
    return Object.fromEntries(rows.map(row => [row.alias, row.name]));
  }
  async function recipes(ids, connection) {
    // One consistent snapshot prevents a concurrent edit mixing old steps with new ingredients.
    async function read(connection) {
      if (ids && !ids.length) return [];
      const [rows] = await connection.execute('SELECT r.*, v.rating_count, v.average_rating, v.trusted, m.width AS photo_width,m.height AS photo_height,m.variants AS photo_widths FROM recipes r JOIN recipe_ratings v ON v.recipe_id = r.id LEFT JOIN media_assets m ON m.id=r.media_asset_id' + (ids ? ' WHERE r.id IN (' + ids.map(() => '?').join(',') + ')' : ''), ids || []);
      if (!rows.length) return [];
      const recipeIds = rows.map(r => r.id);
      const placeholders = recipeIds.map(() => '?').join(',');
      const [ingredients] = await connection.execute('SELECT ri.*, i.name FROM recipe_ingredients ri JOIN ingredients i ON i.id = ri.ingredient_id WHERE ri.recipe_id IN (' + placeholders + ') ORDER BY ri.position_no', recipeIds);
      const [steps] = await connection.execute('SELECT * FROM recipe_steps WHERE recipe_id IN (' + placeholders + ') ORDER BY step_no', recipeIds);
      const [stepIngredients] = await connection.execute('SELECT si.*,ri.position_no FROM recipe_step_ingredients si JOIN recipe_ingredients ri ON ri.recipe_id=si.recipe_id AND ri.ingredient_id=si.ingredient_id WHERE si.recipe_id IN (' + placeholders + ') ORDER BY si.step_no,ri.position_no', recipeIds);
      const [translations] = await connection.execute('SELECT * FROM recipe_translations WHERE recipe_id IN (' + placeholders + ')', recipeIds);
      const [reviews] = await connection.execute('SELECT * FROM reviews WHERE recipe_id IN (' + placeholders + ') ORDER BY created_at, id', recipeIds);
      const userIds = [...new Set([...rows.map(r => r.author_id), ...reviews.map(r => r.user_id)])];
      const [users] = await connection.execute('SELECT id,username,display_name,location,bio,role FROM users WHERE id IN (' + userIds.map(() => '?').join(',') + ')', userIds);
      const authors = new Map(users.map(u => [u.id, publicUser(u)]));
      return rows.map(r => {
        const recipe = {
        id: r.id, authorId: r.author_id, author: authors.get(r.author_id),
        title: r.title, description: r.description, note: r.note, image: r.image_key,
        imageAlt: r.image_alt || '',
        photo: r.media_asset_id ? {width: r.photo_width, height: r.photo_height, widths: r.photo_widths} : null,
        regionalVariation: r.regional_variation || '', servingSuggestion: r.serving_suggestion || '',
        category: r.category, time: r.cooking_minutes, cost: r.total_cost_php, servings: r.servings,
        createdAt: r.created_at.toISOString(), rating: Math.round(r.average_rating * 10) / 10,
        averageRating: r.average_rating, ratingCount: r.rating_count, trusted: Boolean(r.trusted),
        ingredients: ingredients.filter(i => i.recipe_id === r.id).map(i => ({name: i.name, quantity: i.quantity})),
        steps: steps.filter(s => s.recipe_id === r.id).map(s => {
          const links = stepIngredients.filter(i => i.recipe_id === r.id && i.step_no === s.step_no);
          return {title: s.title, text: s.instructions, ...(links.length ? {ingredients: links.map(i => ({index: i.position_no - 1, ...(i.quantity ? {quantity: i.quantity} : {})}))} : {})};
        }),
        reviews: reviews.filter(v => v.recipe_id === r.id).map(v => ({
          id: v.id, recipeId: v.recipe_id, userId: v.user_id, rating: v.rating,
          text: v.body, createdAt: v.created_at.toISOString(), author: authors.get(v.user_id),
        })),
        };
        const translated = translations.find(row => row.recipe_id === r.id);
        if (translated) {
          recipe.originalLanguage = translated.original_language;
          if (translated.content?.title) recipe.translation = {...translated.content, language: translated.translated_language, needsReview: translated.source_hash !== sourceHash(recipe)};
        }
        return recipe;
      });
    }
    return connection ? read(connection) : transaction(read);
  }
  async function saveRecipe(input, userId, id) {
    const dictionary = await aliases();
    const recipeId = id || randomUUID();
    await transaction(async connection => {
      const assetId = input.image?.startsWith('upload_') ? input.image : null;
      if (assetId) {
        const [[asset]] = await connection.execute('SELECT owner_id FROM media_assets WHERE id=? FOR UPDATE', [assetId]);
        if (!asset) throw new HttpError(400, 'This uploaded photo is no longer available. Upload it again.');
        if (asset.owner_id !== userId) throw new HttpError(403, 'Only the uploader can attach this photo.');
      }
      const fields = [input.title, input.description, input.note, input.image, input.time,
        input.cost, input.servings, input.category || 'Uncategorized'];
      if (id) {
        const [rows] = await connection.execute('SELECT author_id,category,image_key,image_alt FROM recipes WHERE id = ? FOR UPDATE', [id]);
        if (!rows.length) throw new HttpError(404, 'This recipe is no longer here.');
        if (rows[0].author_id !== userId) throw new HttpError(403, 'Only the owner can change this recipe.');
        fields[7] = input.category || rows[0].category;
        await connection.execute('UPDATE recipes SET title=?, description=?, note=?, image_key=?, cooking_minutes=?, total_cost_php=?, servings=?, category=? WHERE id=?', [...fields, id]);
        // Older clients omit these fields. Only an explicit value changes them.
        await connection.execute('UPDATE recipes SET regional_variation=COALESCE(?,regional_variation),serving_suggestion=COALESCE(?,serving_suggestion),media_asset_id=?,image_alt=? WHERE id=?',
          [input.regionalVariation ?? null, input.servingSuggestion ?? null, assetId,
            input.imageAlt ?? (input.image === rows[0].image_key ? rows[0].image_alt : ''), id]);
        await connection.execute('DELETE FROM recipe_ingredients WHERE recipe_id=?', [id]);
        await connection.execute('DELETE FROM recipe_steps WHERE recipe_id=?', [id]);
      } else {
        await connection.execute('INSERT INTO recipes(title,description,note,image_key,cooking_minutes,total_cost_php,servings,category,id,author_id,regional_variation,serving_suggestion,media_asset_id,image_alt) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
          [...fields, recipeId, userId, input.regionalVariation || '', input.servingSuggestion || '', assetId, input.imageAlt || '']);
      }
      const seen = new Set();
      const ingredientIds = [];
      for (const [index, item] of input.ingredients.entries()) {
        const name = normalizeIngredient(item.name, dictionary);
        if (seen.has(name)) throw new HttpError(400, 'Combine duplicate ingredients into one row.', [{path: `ingredients.${index}.name`, message: 'This ingredient is already listed. Combine its quantities in one row.'}]);
        seen.add(name);
        await connection.execute('INSERT INTO ingredients(name) VALUES(?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)', [name]);
        const [[ingredient]] = await connection.execute('SELECT id FROM ingredients WHERE name=?', [name]);
        ingredientIds.push(ingredient.id);
        await connection.execute('INSERT INTO recipe_ingredients(recipe_id,ingredient_id,position_no,quantity) VALUES(?,?,?,?)', [recipeId, ingredient.id, index + 1, item.quantity]);
      }
      for (const [index, step] of input.steps.entries()) {
        await connection.execute('INSERT INTO recipe_steps(recipe_id,step_no,title,instructions) VALUES(?,?,?,?)', [recipeId, index + 1, step.title, step.text]);
        for (const item of step.ingredients || []) {
          // The shared schema validates indexes against this recipe before the transaction.
          await connection.execute('INSERT INTO recipe_step_ingredients(recipe_id,step_no,ingredient_id,quantity) VALUES(?,?,?,?)',
            [recipeId, index + 1, ingredientIds[item.index], item.quantity || null]);
        }
      }
      if (input.translation === null) {
        const [[existingTranslation]] = await connection.execute('SELECT original_language FROM recipe_translations WHERE recipe_id=?', [recipeId]);
        const originalLanguage = input.originalLanguage || existingTranslation?.original_language;
        // An empty translation record retains the declared source language in either language.
        if (originalLanguage) await connection.execute("INSERT INTO recipe_translations(recipe_id,original_language,translated_language,content,source_hash) VALUES(?,?,?,?,'') ON DUPLICATE KEY UPDATE original_language=VALUES(original_language),translated_language=VALUES(translated_language),content=VALUES(content),source_hash=''", [recipeId, originalLanguage, originalLanguage === 'en' ? 'fil' : 'en', '{}']);
        else await connection.execute('DELETE FROM recipe_translations WHERE recipe_id=?', [recipeId]);
      }
      else if (input.translation) {
        const [current] = await recipes([recipeId], connection);
        const {language, ...content} = input.translation;
        await connection.execute('INSERT INTO recipe_translations(recipe_id,original_language,translated_language,content,source_hash) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE original_language=VALUES(original_language),translated_language=VALUES(translated_language),content=VALUES(content),source_hash=VALUES(source_hash)', [recipeId, input.originalLanguage || 'en', language, JSON.stringify(content), sourceHash(current)]);
      }
      else if (id) {
        const [current] = await recipes([recipeId], connection);
        if (current?.translation?.needsReview) await connection.execute("UPDATE recipe_translations SET source_hash='' WHERE recipe_id=?", [recipeId]);
      }
    });
    return recipeId;
  }
  async function deleteRecipe(id, actor, reason = 'No reason supplied.') {
    return transaction(async connection => {
      const [[recipe]] = await connection.execute('SELECT author_id,title FROM recipes WHERE id=? FOR UPDATE', [id]);
      if (!recipe) throw new HttpError(404, 'This recipe is no longer here.');
      if (recipe.author_id !== actor.id && actor.role !== 'admin') {
        throw new HttpError(403, 'Only the owner or an administrator can delete this recipe.');
      }
      // Foreign keys remove ingredients, steps, reviews and favorites.
      if (recipe.author_id !== actor.id) await recordDecision(connection, {action: 'removed', type: 'recipe',
        targetId: id, subjectId: recipe.author_id, actor, label: recipe.title, recipeTitle: recipe.title, reason});
      // Reports retain their original target ID and excerpt for moderation.
      await connection.execute('DELETE FROM recipes WHERE id=?', [id]);
    });
  }
  async function logSearch(id, names, userId) {
    return transaction(async connection => {
      const placeholders = names.map(() => '?').join(',');
      const [ingredients] = names.length ? await connection.execute(
        'SELECT id FROM ingredients WHERE name IN (' + placeholders + ') ORDER BY id', names,
      ) : [[]];
      const ids = ingredients.map(i => i.id);
      try {
        await connection.execute('INSERT INTO search_logs(id,user_id) VALUES(?,?)', [id, userId]);
      } catch (error) {
        if (error.code !== 'ER_DUP_ENTRY') throw error;
        // The duplicate check waits for a concurrent insert to commit. Locking
        // reads then see its complete ingredient set even in REPEATABLE READ.
        const [[existing]] = await connection.execute('SELECT user_id FROM search_logs WHERE id=? FOR UPDATE', [id]);
        const [saved] = await connection.execute('SELECT ingredient_id FROM search_log_ingredients WHERE search_id=? ORDER BY ingredient_id FOR UPDATE', [id]);
        if (existing.user_id !== userId || JSON.stringify(saved.map(i => i.ingredient_id)) !== JSON.stringify(ids)) {
          throw new HttpError(409, 'Use a new search ID for a different pantry.');
        }
        return false;
      }
      for (const ingredientId of ids) {
        await connection.execute('INSERT INTO search_log_ingredients(search_id,ingredient_id) VALUES(?,?)', [id, ingredientId]);
      }
      return true;
    });
  }
  async function createReview(recipeId, userId, input) {
    return transaction(async connection => {
      const [[recipe]] = await connection.execute('SELECT author_id FROM recipes WHERE id=? FOR UPDATE', [recipeId]);
      if (!recipe) throw new HttpError(404, 'This recipe is no longer here.');
      if (recipe.author_id === userId) throw new HttpError(403, 'You can review recipes shared by other cooks.');
      const id = randomUUID();
      try {
        await connection.execute('INSERT INTO reviews(id,recipe_id,user_id,rating,body) VALUES(?,?,?,?,?)',
          [id, recipeId, userId, input.rating, input.text]);
      } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'You already reviewed this recipe. Edit your existing review.');
        throw error;
      }
      return {id, recipeId, userId, ...input};
    });
  }
  async function updateReview(id, userId, input) {
    const [result] = await pool.execute('UPDATE reviews SET rating=?,body=? WHERE id=? AND user_id=?', [input.rating, input.text, id, userId]);
    if (!result.affectedRows) {
      const [[row]] = await pool.execute('SELECT id FROM reviews WHERE id=?', [id]);
      throw new HttpError(row ? 403 : 404, row ? 'Only the author can edit this review.' : 'This review is no longer here.');
    }
    return {id, userId, ...input};
  }
  async function deleteReview(id, actor, reason = 'No reason supplied.') {
    return transaction(async connection => {
      const [[review]] = await connection.execute('SELECT v.user_id,v.body,r.title FROM reviews v JOIN recipes r ON r.id=v.recipe_id WHERE v.id=? FOR UPDATE', [id]);
      if (!review) throw new HttpError(404, 'This review is no longer here.');
      if (review.user_id !== actor.id && actor.role !== 'admin') throw new HttpError(403, 'Only the author or an administrator can delete this review.');
      if (review.user_id !== actor.id) await recordDecision(connection, {action: 'removed', type: 'review',
        targetId: id, subjectId: review.user_id, actor, label: review.body, recipeTitle: review.title, reason});
      await connection.execute('DELETE FROM reviews WHERE id=?', [id]);
    });
  }
  return {
    pool, aliases, recipes, saveRecipe, deleteRecipe, logSearch, transaction,
    createReview, updateReview, deleteReview,
    userById: id => userBy('id', id),
    userByEmail: email => userBy('email', email),
    async createUser(input, passwordHash, {onboarding = false, verificationRequired = false} = {}) {
      const id = randomUUID();
      await transaction(async connection => {
        await connection.execute('INSERT INTO users(id,username,display_name,email,password_hash,email_verification_required) VALUES(?,?,?,?,?,?)',
          [id, input.username, input.displayName, input.email, passwordHash, verificationRequired]);
        if (onboarding) await connection.execute("INSERT INTO user_preferences(user_id,onboarding_eligible,draft,preferences) VALUES(?,TRUE,JSON_OBJECT(),JSON_OBJECT())", [id]);
      });
      return userBy('id', id);
    },
  };
}
