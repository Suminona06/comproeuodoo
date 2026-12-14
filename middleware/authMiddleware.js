import { APP_CONFIG } from '../config/constants.js';
import { buildSessionClearCookieOptions } from '../config/session.js';
import userModel from '../models/userModel.js';
import logger from '../utils/logger.js';

function isJsonRequest(req) {
  return Boolean(req.xhr || req.headers?.accept?.includes('application/json'));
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

function sendUnauthenticated(req, res) {
  if (isJsonRequest(req)) {
    return res.status(401).json({ success: false, error: 'Sesi kedaluwarsa. Silakan login kembali.' });
  }
  return res.redirect('/admin/login');
}

/**
 * Authentication Middleware for Admin Area
 */
export const requireAuth = async (req, res, next) => {
  const userId = req.session?.userId;
  if (!userId) {
    return sendUnauthenticated(req, res);
  }

  try {
    const user = await userModel.findById(userId);
    if (!user) {
      logger.warn(`Admin session references missing user ID: ${userId}`);
      await clearInvalidSession(req, res);
      return sendUnauthenticated(req, res);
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
