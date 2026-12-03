import {createHash} from 'node:crypto';

export function stableJSON(value) {
  if (Array.isArray(value)) return '[' + value.map(stableJSON).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableJSON(value[key])).join(',') + '}';
  return JSON.stringify(value);
}
export function encodeCell(value, dataType) {
  if (value === null) return {type: 'value', value: null};
  if (Buffer.isBuffer(value)) return {type: 'binary', value: value.toString('base64')};
  if (value instanceof Date) return {type: 'date', value: value.toISOString()};
  // Export queries supply JSON as its raw SQL text (including quotes around scalar strings).
  if (dataType === 'json') return {type: 'json', value: stableJSON(typeof value === 'string' ? JSON.parse(value) : value)};
  if (!['string','number','boolean'].includes(typeof value) || typeof value === 'number' && !Number.isFinite(value)) throw new Error('Unsupported database value; export stopped without truncating it.');
  return {type: 'value', value};
}
export function decodeCell(cell) {
  if (cell.type === 'binary') return Buffer.from(cell.value, 'base64');
  if (cell.type === 'date') return new Date(cell.value);
  // mysql2 binds JSON as text; parameter binding prevents it becoming SQL.
  return cell.value;
}
export const rowsDigest = rows => createHash('sha256').update(stableJSON(rows.map(stableJSON).sort())).digest('hex');
