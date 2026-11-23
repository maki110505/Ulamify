import sharp from 'sharp';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {processPhoto} from '../src/data/media.js';
const manifest = {};
const results = [];
const folder = new URL('../../client/public/images/optimized/', import.meta.url);
await mkdir(folder, {recursive: true});
for (const key of ['adobo','tinola','tortang-talong','sinigang','pancit']) {
  const input = await readFile(new URL('../../client/public/images/' + key + '.png', import.meta.url));
  const meta = await sharp(input).metadata();
  const photo = await processPhoto(input, 'image/' + meta.format);
  manifest[key] = {width: photo.width, height: photo.height, widths: photo.widths};
  for (const variant of photo.variants) await writeFile(new URL(key + '-' + variant.width + '.' + variant.format, folder), variant.bytes);
  results.push({key, originalBytes: input.length, largestWebpBytes: photo.variants.filter(v => v.format === 'webp').at(-1).bytes.length,
    largestJpegBytes: photo.variants.filter(v => v.format === 'jpeg').at(-1).bytes.length});
}
await writeFile(new URL('../../client/src/lib/bundledPhotos.json', import.meta.url), JSON.stringify(manifest, null, 2) + '\n');
await writeFile(new URL('../../testing/results/media-bundled.json', import.meta.url), JSON.stringify(results, null, 2) + '\n');
console.log('Generated responsive WebP/JPEG variants for five bundled photos.');

