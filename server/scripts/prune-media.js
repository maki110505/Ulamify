import dotenv from 'dotenv';
import {createPool} from '../src/db/pool.js';
dotenv.config({path: new URL('../.env', import.meta.url), quiet: true});
const pool = createPool();
try {
  const [result] = await pool.execute(`DELETE m FROM media_assets m
    WHERE m.created_at < CURRENT_TIMESTAMP - INTERVAL 7 DAY
    AND NOT EXISTS (SELECT 1 FROM recipes r WHERE r.media_asset_id=m.id)`);
  console.log('Removed ' + result.affectedRows + ' unreferenced photos older than seven days.');
} catch (error) {
  console.error(error.code === 'ER_ROW_IS_REFERENCED_2' ? 'A photo was attached during cleanup. Run the command again.' : error.message);
  process.exitCode = 1;
} finally {await pool.end();}

