import { APP_CONFIG } from '../config/constants.js';
import { buildSessionClearCookieOptions } from '../config/session.js';
import userModel from '../models/userModel.js';
import logger from '../utils/logger.js';

function isJsonRequest(req) {
  return Boolean(req.xhr || req.headers?.accept?.includes('application/json'));
}

function hasSessionCookie(req) {
  const cookieName = APP_CONFIG.SESSION_COOKIE_NAME;
  if (req.cookies?.[cookieName]) {
    return true;
  }
  const rawCookie = req.headers?.cookie;
  if (typeof rawCookie !== 'string' || !rawCookie) {
    return false;
  }
  return rawCookie.split(';').some((part) => {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) return false;
    const name = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    return name === cookieName && val.length > 0;
  });
}

function buildSessionUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name || user.full_name,
    role: user.role
  };
}

function destroySession(req) {
  return new Promise((resolve) => {
    if (!req.session || typeof req.session.destroy !== 'function') {
      return resolve();
    }
    req.session.destroy((err) => {
      if (err) {
        logger.warn(`Failed to destroy invalid admin session: ${err.message}`);
      }
      resolve();
    });
  });
}

async function clearInvalidSession(req, res) {
  req.user = null;
  res.locals.user = null;
  await destroySession(req);
  res.clearCookie(APP_CONFIG.SESSION_COOKIE_NAME, buildSessionClearCookieOptions());
}

function sendUnauthenticated(req, res, { sessionExpired = false } = {}) {
  if (isJsonRequest(req)) {
    return res.status(401).json({ success: false, error: 'Sesi kedaluwarsa. Silakan login kembali.' });
  }
  const target = sessionExpired ? '/admin/login?error=session_expired' : '/admin/login';
  return res.redirect(target);
}

/**
 * Authentication Middleware for Admin Area
 */
export const requireAuth = async (req, res, next) => {
  const userId = req.session?.userId;
  if (!userId) {
    const expired = hasSessionCookie(req);
    if (expired) {
      res.clearCookie(APP_CONFIG.SESSION_COOKIE_NAME, buildSessionClearCookieOptions());
    }
    return sendUnauthenticated(req, res, { sessionExpired: expired });
  }

  try {
    const user = await userModel.findById(userId);
    if (!user) {
      logger.warn(`Admin session references missing user ID: ${userId}`);
      await clearInvalidSession(req, res);
      return sendUnauthenticated(req, res, { sessionExpired: true });
    }

    const sessionUser = buildSessionUser(user);
    req.user = sessionUser;
    res.locals.user = sessionUser;
    return next();
  } catch (err) {
    logger.error(`Error verifying admin session user: ${err.message}`);
    return next(err);
  }
};

/**
 * Optional Auth Middleware (attaches user if valid session exists, does not redirect)
 */
export const optionalAuth = async (req, res, next) => {
  const userId = req.session?.userId;
  if (!userId) {
    req.user = null;
    res.locals.user = null;
    return next();
  }

  try {
    const user = await userModel.findById(userId);
    if (!user) {
      logger.warn(`Optional admin session references missing user ID: ${userId}`);
      await clearInvalidSession(req, res);
      return next();
    }

    const sessionUser = buildSessionUser(user);
    req.user = sessionUser;
    res.locals.user = sessionUser;
    return next();
  } catch (err) {
    logger.error(`Error loading optional admin session user: ${err.message}`);
    req.user = null;
    res.locals.user = null;
    return next();
  }
};

export default { requireAuth, optionalAuth };
