import {randomUUID} from 'node:crypto';
import {HttpError} from '../middleware/errors.js';

export function createSavedCollections(store) {
  // Serialize this member's mutations, including favorite removal, before touching memberships.
  async function lockMember(connection, userId) {
    const [[user]] = await connection.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [userId]);
    if (!user) throw new HttpError(401, 'Log in to continue.');
  }
  async function owned(connection, userId, id) {
    const [[row]] = await connection.execute('SELECT * FROM saved_collections WHERE user_id=? AND id=?', [userId, id]);
    if (!row) throw new HttpError(404, 'This collection could not be found.');
    return row;
  }
  function duplicate(error) {
    if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'You already have a collection with this name. Choose another name.', [{path: 'name', message: 'Choose a collection name you have not used yet.'}]);
    throw error;
  }
  async function list(userId, connection) {
    async function read(connection) {
      const [rows] = await connection.execute('SELECT id,name,created_at,updated_at FROM saved_collections WHERE user_id=? ORDER BY created_at,id', [userId]);
      const [links] = await connection.execute('SELECT collection_id,recipe_id FROM saved_collection_recipes WHERE user_id=? ORDER BY created_at,recipe_id', [userId]);
      return rows.map(row => {
        const recipeIds = links.filter(link => link.collection_id === row.id).map(link => link.recipe_id);
        return {id: row.id, name: row.name, recipeIds, recipeCount: recipeIds.length, createdAt: row.created_at.toISOString(), updatedAt: row.updated_at.toISOString()};
      });
    }
    return connection ? read(connection) : store.transaction(read);
  }
  return {
    list,
    async detail(userId, id) {
      return store.transaction(async connection => {
        await owned(connection, userId, id);
        const collection = (await list(userId, connection)).find(row => row.id === id);
        return {...collection, recipes: await store.recipes(collection.recipeIds, connection)};
      });
    },
    async create(userId, name) {
      return store.transaction(async connection => {
        await lockMember(connection, userId);
        const [[count]] = await connection.execute('SELECT COUNT(*) AS total FROM saved_collections WHERE user_id=?', [userId]);
        if (count.total >= 50) throw new HttpError(409, 'You can have up to 50 collections. Delete an unused collection first.');
        const id = randomUUID();
        try {await connection.execute('INSERT INTO saved_collections(id,user_id,name) VALUES(?,?,?)', [id, userId, name]);} catch (error) {duplicate(error);}
        return (await list(userId, connection)).find(row => row.id === id);
      });
    },
    async rename(userId, id, name) {
      return store.transaction(async connection => {
        await lockMember(connection, userId); await owned(connection, userId, id);
        try {await connection.execute('UPDATE saved_collections SET name=? WHERE user_id=? AND id=?', [name, userId, id]);} catch (error) {duplicate(error);}
        return (await list(userId, connection)).find(row => row.id === id);
      });
    },
    async remove(userId, id) {
      // Repeated deletion is a no-op, including IDs owned by another member.
      return store.transaction(async connection => {
        await lockMember(connection, userId);
        await connection.execute('DELETE FROM saved_collections WHERE user_id=? AND id=?', [userId, id]);
      });
    },
    async setMemberships(userId, recipeId, ids) {
      return store.transaction(async connection => {
        await lockMember(connection, userId);
        const [[favorite]] = await connection.execute('SELECT recipe_id FROM favorites WHERE user_id=? AND recipe_id=? FOR UPDATE', [userId, recipeId]);
        if (!favorite) throw new HttpError(409, 'Save this recipe first, then choose its collections.');
        // Check the complete set before deleting anything: one invalid ID changes nothing.
        for (const id of ids) await owned(connection, userId, id);
        await connection.execute('DELETE FROM saved_collection_recipes WHERE user_id=? AND recipe_id=?', [userId, recipeId]);
        for (const id of ids) await connection.execute('INSERT INTO saved_collection_recipes(user_id,collection_id,recipe_id) VALUES(?,?,?)', [userId, id, recipeId]);
        return {recipeId, collectionIds: ids};
      });
    },
    async favorite(userId, recipeId, saved) {
      return store.transaction(async connection => {
        await lockMember(connection, userId);
        if (saved) {
          const [[recipe]] = await connection.execute('SELECT id FROM recipes WHERE id=? FOR UPDATE', [recipeId]);
          if (!recipe) throw new HttpError(404, 'This recipe is no longer here.');
          await connection.execute('INSERT INTO favorites(user_id,recipe_id) VALUES(?,?) ON DUPLICATE KEY UPDATE recipe_id=VALUES(recipe_id)', [userId, recipeId]);
        } else {
          // The membership foreign key removes this favorite's links in every collection.
          await connection.execute('DELETE FROM favorites WHERE user_id=? AND recipe_id=?', [userId, recipeId]);
        }
      });
    },
  };
}
