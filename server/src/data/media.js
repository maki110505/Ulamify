import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
import {HttpError} from '../middleware/errors.js';

const formats = {'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp'};
let processing = 0;

export async function processPhoto(buffer, contentType) {
  if (!formats[contentType]) throw new HttpError(415, 'Choose a JPEG, PNG or WebP photo.');
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new HttpError(400, 'Choose a photo to upload.');
  if (buffer.length > 8 * 1024 * 1024) throw new HttpError(413, 'The photo must be 8 MB or smaller.');
  if (processing >= 2) throw new HttpError(503, 'Photos are being processed. Please try again shortly.');
  processing++;
  try {
    const image = sharp(buffer, {limitInputPixels: 16000000, failOn: 'warning'});
    const meta = await image.metadata();
    if (meta.format !== formats[contentType] || (meta.pages || 1) !== 1) throw new Error('Unsupported image.');
    if (!meta.width || !meta.height || Math.min(meta.width, meta.height) < 128 || Math.max(meta.width, meta.height) > 8192) {
      throw new HttpError(400, 'Use a photo at least 128 pixels on each side and at most 8192 pixels on either side.');
    }
    // Decode, orient and re-encode. Sharp removes source metadata by default.
    const base = await image.rotate().resize({width: 1600, withoutEnlargement: true}).png().toBuffer({resolveWithObject: true});
    const widths = [...new Set([320, 640, 1280, 1600].map(width => Math.min(width, base.info.width)))];
    const variants = [];
    for (const width of widths) {
      const resized = sharp(base.data).resize({width});
      variants.push({width, format: 'webp', bytes: await resized.clone().webp({quality: 78}).toBuffer()});
      variants.push({width, format: 'jpeg', bytes: await resized.clone().flatten({background: '#f7f4eb'}).jpeg({quality: 82}).toBuffer()});
    }
    return {width: base.info.width, height: base.info.height, widths, variants};
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'This photo could not be decoded. Choose a valid, non-animated JPEG, PNG or WebP image.');
  } finally {processing--;}
}

export function createMedia(store) {
  const {pool, transaction} = store;
  async function upload(userId, buffer, contentType) {
    const photo = await processPhoto(buffer, contentType);
    return transaction(async connection => {
      // Serialize a member's uploads and cap abandoned draft storage.
      await connection.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [userId]);
      const [[{total}]] = await connection.execute(
        'SELECT COUNT(*) AS total FROM media_assets m WHERE owner_id=? AND NOT EXISTS (SELECT 1 FROM recipes r WHERE r.media_asset_id=m.id)', [userId]);
      if (total >= 20) throw new HttpError(409, 'You have 20 unused photos. Remove unused uploads or publish a draft before uploading more.');
      const id = 'upload_' + randomUUID();
      await connection.execute('INSERT INTO media_assets(id,owner_id,width,height,variants) VALUES(?,?,?,?,?)',
        [id, userId, photo.width, photo.height, JSON.stringify(photo.widths)]);
      for (const variant of photo.variants) {
        await connection.execute('INSERT INTO media_variants(asset_id,width,format,bytes) VALUES(?,?,?,?)',
          [id, variant.width, variant.format, variant.bytes]);
      }
      return {id, width: photo.width, height: photo.height, widths: photo.widths};
    });
  }
  async function remove(id, userId) {
    return transaction(async connection => {
      const [[asset]] = await connection.execute('SELECT owner_id FROM media_assets WHERE id=? FOR UPDATE', [id]);
      if (!asset) return;
      if (asset.owner_id !== userId) throw new HttpError(403, 'Only the uploader can remove this photo.');
      const [[used]] = await connection.execute('SELECT id FROM recipes WHERE media_asset_id=? LIMIT 1', [id]);
      if (used) throw new HttpError(409, 'This photo is used by a published recipe. Remove or replace it in the recipe editor first.');
      await connection.execute('DELETE FROM media_assets WHERE id=?', [id]);
    });
  }
  async function variant(id, width, format, userId) {
    const [[row]] = await pool.execute(
      `SELECT v.bytes FROM media_variants v JOIN media_assets m ON m.id=v.asset_id
       WHERE v.asset_id=? AND v.width<=? AND v.format=?
       AND (m.owner_id=? OR EXISTS (SELECT 1 FROM recipes r WHERE r.media_asset_id=m.id))
       ORDER BY v.width DESC LIMIT 1`,
      [id, width, format, userId || null]);
    if (!row) throw new HttpError(404, 'Photo not found.');
    return row.bytes;
  }
  return {upload, remove, variant};
}

