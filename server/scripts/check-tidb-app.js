import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createApp} from '../src/app.js';
import {destination, safeFailure} from './tidb-migration.js';

let pool; let connection; let server; let app;
try {
  ({pool, connection} = await destination());
  // Probe actual enforcement using temporary rows, always rolled back.
  const id = randomUUID();
  await connection.beginTransaction();
  try {
    await connection.execute('INSERT INTO users(id,username,display_name) VALUES(?,?,?)', [id, 'migration_' + id, 'Migration check']);
    const [[recipe]] = await connection.query('SELECT id FROM recipes ORDER BY id LIMIT 1');
    if (!recipe) throw new Error('No imported recipes are available for the smoke check.');
    async function rejected(sql, values, codes, label) {
      try {await connection.execute(sql, values);} catch (error) {
        if (codes.includes(error.code) || codes.includes(error.errno)) return;
        throw error;
      }
      throw new Error('Database did not enforce ' + label + '.');
    }
    await rejected('INSERT INTO reviews(id,recipe_id,user_id,rating,body) VALUES(?,?,?,?,?)',
      [randomUUID(), recipe.id, id, 6, 'Temporary constraint probe'], [3819, 4025, 'ER_CHECK_CONSTRAINT_VIOLATED'], 'rating range');
    await rejected('INSERT INTO favorites(user_id,recipe_id) VALUES(?,?)',
      [id, randomUUID()], [1452, 'ER_NO_REFERENCED_ROW_2'], 'recipe foreign key');
    await connection.execute('INSERT INTO favorites(user_id,recipe_id) VALUES(?,?)', [id, recipe.id]);
    await rejected('INSERT INTO favorites(user_id,recipe_id) VALUES(?,?)',
      [id, recipe.id], [1062, 'ER_DUP_ENTRY'], 'unique favorites');
  } finally {await connection.rollback();}
  connection.release(); connection = null;
  console.log('Rating CHECK, recipe foreign key and unique favorite enforcement passed; probe rows rolled back.');
  // An isolated loopback server uses the cloud pool; normal app configuration stays local.
  app = createApp({pool, mailer: {sendReset: async () => {throw new Error('Mail is disabled during migration checks.');}, sendChanged: async () => {}}});
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  async function get(path, status = 200) {
    const response = await fetch(base + path, {signal: AbortSignal.timeout(60000)});
    if (response.status !== status) throw new Error('API smoke check failed for ' + path.split('?')[0] + '.');
    return (await response.json()).data;
  }
  if ((await get('/health')).database !== 'connected') throw new Error('API health check failed.');
  const recipes = await get('/recipes?ingredients=manok,bawang');
  if (!recipes.some(recipe => recipe.id === 'chicken-adobo' && recipe.match.matchedCount === 2)) throw new Error('Imported ingredient aliases or recipe matching failed.');
  const recipe = await get('/recipes/chicken-adobo');
  if (!recipe.author?.username || !recipe.ingredients?.length || !recipe.steps?.length) throw new Error('Imported recipe detail is incomplete.');
  const summaries = await get('/recipe-summaries?q=adobo&pageSize=3');
  if (!summaries.items?.length) throw new Error('SQL recipe summaries failed.');
  if ((await get('/dashboard')).recipeCount < 15) throw new Error('Dashboard did not return imported recipe counts.');
  await get('/favorites', 401); await get('/admin/overview', 401);
  console.log('TiDB API health, matching, recipe details, SQL search, dashboard and signed-out access checks passed.');
  console.log('No accounts, email messages or lasting test records were created. The running website was not switched.');
} catch (error) {console.error(safeFailure(error)); process.exitCode = 1;}
finally {
  if (connection) connection.release();
  if (server?.listening) {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
  if (app) await app.locals.recovery.drain();
  if (pool) await pool.end();
}
