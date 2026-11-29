import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {writeFile, mkdir} from 'node:fs/promises';
import dotenv from 'dotenv';
import {createPool} from '../server/src/db/pool.js';
import {createMysqlStore} from '../server/src/data/mysql-store.js';
import {createRecipeList} from '../server/src/data/recipe-list.js';

dotenv.config({path: new URL('../server/.env', import.meta.url), quiet: true});
const pool = createPool(); const store = createMysqlStore(pool); const userId = randomUUID();
const report = {fixtureRecipes: 250, conditions: 'Local MySQL; warmed pool; three serial runs per filter; timings include snapshot and alias lookup. Diagnostic data, not a production load test.', measurements: []};
function planTables(node, tables = []) {
  if (!node || typeof node !== 'object') return tables;
  if (node.table_name) tables.push({table: node.table_name, access: node.access_type, key: node.key || null, estimatedRowsPerScan: node.rows_examined_per_scan});
  for (const value of Object.values(node)) if (typeof value === 'object') planTables(value, tables);
  return tables;
}
try {
  await pool.execute('INSERT INTO users(id,username,display_name) VALUES(?,?,?)', [userId, 'measure_' + userId.slice(0, 12), 'Temporary performance fixture']);
  const input = {description: 'Temporary performance fixture. '.repeat(5), note: '', image: null, category: 'Chicken', servings: 2,
    ingredients: [{name: 'chicken', quantity: '500 g'}, {name: 'garlic', quantity: '4 cloves'}],
    steps: Array.from({length: 4}, (_, index) => ({title: 'Cook ' + (index + 1), text: 'Cook the chicken thoroughly. '.repeat(50)}))};
  for (let index = 0; index < report.fixtureRecipes; index++) {
    const id = await store.saveRecipe({...input, title: 'Measured dish ' + index, cost: 50 + index % 150, time: 10 + index % 40}, userId);
    if (index % 2 === 0) await pool.execute('INSERT INTO favorites(user_id,recipe_id) VALUES(?,?)', [userId, id]);
  }
  for (const [label, filters] of Object.entries({recent: {}, cost: {sort: 'cost', maxCost: 100}, time: {sort: 'time', maxTime: 20},
    pantry: {sort: 'match', ingredients: 'manok,bawang'}, search: {q: 'Measured dish 249'}, favorites: {scope: 'favorites'}, mine: {scope: 'mine'}})) {
    const sql = [];
    const connection = await pool.getConnection();
    try {
      const tracked = Object.fromEntries(['query', 'execute'].map(method => [method, (query, args) => {sql.push({query, args}); return connection[method](query, args);} ]));
      await connection.beginTransaction();
      const data = await createRecipeList(store)({pageSize: 12, ...filters}, userId, tracked);
      await connection.commit();
      const plans = [];
      for (const statement of sql.filter(item => /SELECT COUNT\(\*\) AS total|SELECT r.id,r.title/.test(item.query))) {
        let rows; let expandedView = false;
        try {[rows] = await connection.query('EXPLAIN FORMAT=JSON ' + statement.query, statement.args);}
        catch (error) {
          if (error.code !== 'ER_VIEW_NO_EXPLAIN') throw error;
          // Keep least privilege: explain the same view definition inline instead of granting SHOW VIEW.
          const expanded = statement.query.replace('JOIN recipe_ratings v', `JOIN (SELECT r0.id AS recipe_id,COUNT(v0.id) AS rating_count,
            COALESCE(AVG(v0.rating),0) AS average_rating,
            COALESCE(COUNT(v0.id)>=5 AND SUM(v0.rating)>=4*COUNT(v0.id),0) AS trusted
            FROM recipes r0 LEFT JOIN reviews v0 ON v0.recipe_id=r0.id GROUP BY r0.id) v`);
          [rows] = await connection.query('EXPLAIN FORMAT=JSON ' + expanded, statement.args); expandedView = true;
        }
        const plan = typeof rows[0].EXPLAIN === 'string' ? JSON.parse(rows[0].EXPLAIN) : rows[0].EXPLAIN;
        plans.push({kind: statement.query.startsWith('SELECT COUNT') ? 'count' : 'page', expandedView, tables: planTables(plan)});
      }
      const times = [];
      for (let repeat = 0; repeat < 3; repeat++) {
        const start = performance.now(); await createRecipeList(store)({pageSize: 12, ...filters}, userId); times.push(Math.round((performance.now() - start) * 100) / 100);
      }
      report.measurements.push({label, total: data.total, pageBytes: Buffer.byteLength(JSON.stringify(data)), timesMs: times, plans});
    } finally {connection.release();}
  }
  const full = await store.recipes();
  report.fullLegacyListBytes = Buffer.byteLength(JSON.stringify(full));
  report.fixtureFullListBytes = Buffer.byteLength(JSON.stringify(full.filter(recipe => recipe.authorId === userId)));
  await mkdir(new URL('./results/', import.meta.url), {recursive: true});
  await writeFile(new URL('./results/upgrade-11-data.json', import.meta.url), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({fixtureRecipes: report.fixtureRecipes, fixtureFullListBytes: report.fixtureFullListBytes, measurements: report.measurements.map(({label, total, pageBytes, timesMs}) => ({label, total, pageBytes, timesMs}))}));
} finally {
  await pool.execute('DELETE FROM recipes WHERE author_id=?', [userId]);
  await pool.execute('DELETE FROM users WHERE id=?', [userId]); await pool.end();
}
