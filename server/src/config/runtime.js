import {publicAppOrigin} from '../services/mail.js';

export function runtimeSettings(env = process.env) {
  const production = env.NODE_ENV === 'production';
  if (!production) return {production, host: env.HOST || '127.0.0.1', trustProxy: false,
    origin: publicAppOrigin(env),
    origins: [env.CLIENT_ORIGIN || 'http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:5000', 'http://localhost:5000']};

  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) throw new Error('Set a persistent SESSION_SECRET of at least 32 characters before production.');
  const origin = publicAppOrigin(env);
  if (['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)) throw new Error('Production needs a public HTTPS website origin.');
  // Render terminates TLS at its reverse proxy. Trust one hop, never arbitrary
  // client-supplied forwarding chains. Other hosts require an explicit setting.
  const proxy = env.TRUST_PROXY || (env.RENDER === 'true' ? '1' : '');
  if (proxy !== '1') throw new Error('Configure TRUST_PROXY=1 only behind a single trusted HTTPS reverse proxy.');
  if (env.DB_TLS !== 'true') throw new Error('Production requires DB_TLS=true.');
  if (!['brevo', 'smtp'].includes(env.MAIL_MODE)) throw new Error('Configure real email delivery before production.');
  return {production, host: env.HOST || '0.0.0.0', trustProxy: 1, origin, origins: [origin]};
}
