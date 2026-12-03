import { HttpError } from './errors.js';
import {canSignIn} from '../services/email-auth.js';

export function createAuth(store) {
  async function requireAuth(req, res, next) {
    const user = req.session.userId ? await store.userById(req.session.userId) : null;
    if (!user || !canSignIn(user) || user.is_banned || (req.session.authVersion ?? 0) !== (user.auth_version ?? 0)) {
      await new Promise((resolve, reject) => req.session.destroy(e => e ? reject(e) : resolve()));
      req.clearLoginCookie();
      throw new HttpError(user?.is_banned ? 403 : 401, user?.is_banned ? 'This account is banned.' : 'Log in to continue.');
    }
    // Read current permissions from the database on every protected request.
    req.user = user;
    next();
  }
  function requireAdmin(req, res, next) {
    if (req.user?.role !== 'admin') throw new HttpError(403, 'Administrator access is required.');
    next();
  }
  function requireOwner(loadOwner) {
    return async (req, res, next) => {
      if (!req.user) throw new HttpError(401, 'Log in to continue.');
      if (await loadOwner(req) !== req.user.id) throw new HttpError(403, 'Only the owner can change this recipe.');
      next();
    };
  }
  return {requireAuth, requireAdmin, requireOwner};
}
