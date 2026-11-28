import bundledPhotos from './bundledPhotos.json';
import {localeFor} from './locale';
const base = import.meta.env.VITE_API_URL || '';
export async function api(path, options = {}) {
  let response;
  try {response = await fetch(`${base}/api${path}`, {credentials: 'include', ...options, headers: {...(options.body ? {'Content-Type': 'application/json'} : {}), ...options.headers}});}
  catch (error) {if (error.name === 'AbortError') throw error; throw new Error('We couldn’t reach the kitchen. Check your connection and try again.');}
  if (response.status === 401 && !path.startsWith('/auth/') && path !== '/admin/login') {
    window.dispatchEvent(new Event(path.startsWith('/admin/') ? 'ulamify:desk-unauthorized' : 'ulamify:unauthorized'));
  }
  let result;
  try {result = await response.json();}
  catch {
    const error = new Error(response.status === 429 ? 'Too many requests. Please wait and try again.' : 'The server returned an unexpected response. Please try again.');
    error.status = response.status;
    throw error;
  }
  if (!response.ok || !result.success) {const error = new Error(result.error?.message || 'Something went wrong.'); error.status = response.status; error.fields = result.error?.fields; throw error;}
  return result.data;
}
export const send = (path, method, body) => api(path, {method, ...(body !== undefined ? {body: JSON.stringify(body)} : {})});
export const money = (amount, language = 'en') => new Intl.NumberFormat(localeFor(language), {style: 'currency', currency: 'PHP', maximumFractionDigits: 0}).format(amount);
export const imageUrl = (image, width, format = 'jpeg') => {
  if (!image) return '/favicon.svg';
  if (image.startsWith('upload_')) return base + '/api/media/' + image + '/' + (width || 1600) + '.' + format;
  const photo = bundledPhotos[image];
  if (photo) return '/images/optimized/' + image + '-' + (width || photo.widths.at(-1)) + '.' + format;
  return '/images/' + image + '.png';
};
export const imageMetadata = (image, photo) => photo || bundledPhotos[image];
export async function uploadPhoto(file) {
  return api('/media', {method: 'POST', body: file, headers: {'Content-Type': file.type}});
}
