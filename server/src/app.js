import express from 'express';
import helmet from 'helmet';
import session from 'express-session';
import { rateLimit } from 'express-rate-limit';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import {heroPreload} from './services/hero-preload.js';
import { fileURLToPath } from 'node:url';
import { createPool } from './db/pool.js';
import { MysqlSessionStore, SESSION_MAX_AGE } from './db/session-store.js';
import { createMysqlStore } from './data/mysql-store.js';
import { createMysqlApi } from './routes/mysql-api.js';
import { createApi } from './routes/api.js';
import { errorHandler, HttpError } from './middleware/errors.js';
import {runtimeSettings} from './config/runtime.js';
import {createMailer} from './services/mail.js';

export function createApp({store, pool, mailer, recoveryConfig, secret, origins, env = process.env} = {}) {
  const settings = runtimeSettings(env);
  secret ||= env.SESSION_SECRET || randomBytes(32).toString('hex');
  // Production deliberately accepts only its configured public website origin.
  origins = settings.production ? settings.origins : (origins || settings.origins);
  const app = express();
  const database = store ? null : (pool || createPool(env));
  if (database && secret.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters.');
  app.disable('x-powered-by');
  app.set('trust proxy', settings.trustProxy);
  app.use(helmet({contentSecurityPolicy: {directives: {defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'"], fontSrc: ["'self'"], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"], upgradeInsecureRequests: null}}}));
  app.use('/api', rateLimit({windowMs: 60 * 1000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false, message: {success: false, error: {message: 'Too many requests. Please try again shortly.'}}}));
  app.use(express.json({limit: '100kb'}));
  // The Vite proxy preserves Origin. Every browser mutation must originate
  // from our own UI; SameSite cookies provide an additional CSRF boundary.
  app.use('/api', (req, res, next) => {res.setHeader('Cache-Control', 'no-store'); if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !origins.includes(req.get('origin'))) return next(new HttpError(403, 'This request did not come from Ulamify.')); next();});
  const sessionOptions = {secret, resave: false, saveUninitialized: false,
    cookie: {httpOnly: true, secure: settings.production, sameSite: 'lax', maxAge: SESSION_MAX_AGE}};
  // express-session attaches its cookie generator to the store instance.
  // Separate instances share the database while retaining their own cookie paths.
  const memberSession = session({...sessionOptions, name: 'ulamify.sid',
    ...(database ? {store: new MysqlSessionStore(database)} : {})});
  const deskSession = session({...sessionOptions, name: 'ulamify.desk.sid', secret: 'desk:' + secret,
    ...(database ? {store: new MysqlSessionStore(database)} : {}),
    cookie: {...sessionOptions.cookie, path: '/api/admin'}});
  app.use((req, res, next) => {
    const desk = /^\/api\/admin(?:\/|$)/i.test(req.path);
    req.clearLoginCookie = () => res.clearCookie(desk ? 'ulamify.desk.sid' : 'ulamify.sid',
      {path: desk ? '/api/admin' : '/', httpOnly: true, sameSite: 'lax'});
    return (desk ? deskSession : memberSession)(req, res, next);
  });
  // The memory adapter is injected explicitly by the original isolated unit tests.
  // Normal application startup always uses MySQL.
  if (store) app.use('/api', createApi(store));
  else {
    app.locals.pool = database;
    const api = createMysqlApi(createMysqlStore(database), {mailer: mailer || createMailer(env), recoveryConfig: {origin: settings.origin, ...recoveryConfig, secret}});
    app.locals.recovery = api.recovery;
    app.use('/api', api);
  }
  app.use('/api', (req, res, next) => next(new HttpError(404, 'API route not found.')));
  const clientBuild = fileURLToPath(new URL('../../client/dist', import.meta.url));
  if (existsSync(clientBuild)) {
    const index = readFileSync(`${clientBuild}/index.html`, 'utf8');
    app.get('/', async (req, res) => {
      let preload = '';
      if (database) try {preload = await heroPreload(database);} catch { /* The app still renders its normal API error state if MySQL is unavailable. */ }
      res.set('Cache-Control', 'no-store').type('html').send(index.replace('</head>', preload + '</head>'));
    });
    app.use(express.static(clientBuild, {setHeaders(res, path) {if (/[\\/]assets[\\/]/.test(path)) res.set('Cache-Control', 'public,max-age=31536000,immutable');}}));
    app.get('/{*path}', (req, res) => res.sendFile(`${clientBuild}/index.html`));
  }
  app.use((req, res, next) => next(new HttpError(404, 'Page not found.')));
  app.use(errorHandler);
  return app;
}
