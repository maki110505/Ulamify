import dotenv from 'dotenv';
import {createPool} from '../src/db/pool.js';
import {createMysqlStore} from '../src/data/mysql-store.js';
dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
const pool = createPool();
try {
  const store = createMysqlStore(pool);
  const rows = await store.recipes();
  let changed = 0;
  for (const recipe of rows) if (recipe.translation?.needsReview) {
    const [result] = await pool.execute("UPDATE recipe_translations SET source_hash='' WHERE recipe_id=? AND source_hash<>''", [recipe.id]);
    changed += result.affectedRows;
  }
  console.log(`Recipe summaries ready; ${changed} outdated translations marked for review. No recipe content removed.`);
} finally {await pool.end();}
