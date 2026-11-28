import {readFile} from 'node:fs/promises';
import dotenv from 'dotenv';
import {createPool} from '../src/db/pool.js';

dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
const pool = createPool();
try {
  const sql = await readFile(new URL('../database/ingredient-labels.sql', import.meta.url), 'utf8');
  const [result] = await pool.query(sql);
  console.log(`Ingredient display aliases ready (${result.affectedRows} added). Existing mappings were preserved.`);
} finally {await pool.end();}
