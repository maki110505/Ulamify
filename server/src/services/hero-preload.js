import {readFileSync} from 'node:fs';
const bundled = JSON.parse(readFileSync(new URL('../../../client/src/lib/bundledPhotos.json', import.meta.url), 'utf8'));

export async function heroPreload(pool) {
  const [rows] = await pool.query('SELECT r.image_key,r.media_asset_id,m.variants FROM recipes r LEFT JOIN media_assets m ON m.id=r.media_asset_id ORDER BY r.created_at DESC,r.id LIMIT 8');
  const image = rows.find(row => row.image_key);
  if (!image) return '';
  const widths = image.media_asset_id ? image.variants : bundled[image.image_key]?.widths;
  if (!Array.isArray(widths) || !widths.length) return '';
  const url = width => image.media_asset_id ? `/api/media/${encodeURIComponent(image.image_key)}/${Number(width)}.webp` : `/images/optimized/${encodeURIComponent(image.image_key)}-${Number(width)}.webp`;
  const srcset = widths.map(width => `${url(width)} ${Number(width)}w`).join(', ');
  return `<link rel="preload" as="image" type="image/webp" href="${url(widths.at(-1))}" imagesrcset="${srcset}" imagesizes="100vw">`;
}
