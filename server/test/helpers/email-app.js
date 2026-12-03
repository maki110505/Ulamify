import assert from 'node:assert/strict';
import {createApp} from '../../src/app.js';

const captures = new WeakMap();
// Domain tests capture mail in memory. They never send fixtures through real Brevo.
export function createTestApp(options = {}) {
  const messages = [];
  const mailer = options.mailer || {sendConfirmation: async message => messages.push(message), sendCode: async message => messages.push(message), sendChanged: async () => {}};
  const app = createApp({...options, mailer});
  if (options.pool) captures.set(options.pool, {app, messages});
  return app;
}
export async function verifyTestSignup(pool, email, base) {
  const {app, messages} = captures.get(pool); await app.locals.recovery.drain();
  const message = messages.findLast(message => message.email === email && message.url);
  assert.ok(message, 'Fixture signup must receive a confirmation email');
  const token = Object.fromEntries(new URLSearchParams(new URL(message.url).hash.slice(1)));
  const response = await fetch(base + '/auth/confirm-email', {method: 'POST', headers: {Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json'}, body: JSON.stringify(token)});
  assert.equal(response.status, 200); const json = await response.json();
  return {user: json.data, cookie: response.headers.get('set-cookie')?.split(';')[0], response};
}
