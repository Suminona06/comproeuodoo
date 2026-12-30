import { APP_CONFIG } from '../../config/constants.js';
import sessionModel from '../../models/sessionModel.js';
import {
  authenticateAdmin,
  changeAdminPassword,
  buildSessionClearCookieOptions,
  revokeUserSessions
} from '../../services/authService.js';
import logger from '../../utils/logger.js';

const LOGIN_TITLE = 'Login Admin - PT Euodoo CMS';
const CHANGE_PWD_TITLE = 'Ganti Kata Sandi - PT Euodoo CMS';

export const LOGIN_ERROR_MESSAGES = Object.freeze({
  session_expired: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
  auth_required: 'Silakan masuk terlebih dahulu untuk mengakses halaman tersebut.'
});

export const LOGIN_ALERT_META = Object.freeze({
  session_expired: Object.freeze({
    code: 'session_expired',
    title: 'Sesi Berakhir',
    icon: 'info',
    retryAfterSeconds: 0
  }),
  auth_required: Object.freeze({
    code: 'auth_required',
    title: 'Akses Memerlukan Login',
    icon: 'info',
    retryAfterSeconds: 0
  }),
  validation_error: Object.freeze({
    code: 'validation_error',
    title: 'Input Login Belum Valid',
    icon: 'warning',
    retryAfterSeconds: 0
  }),
  invalid_credentials: Object.freeze({
    code: 'invalid_credentials',
    title: 'Login Gagal',
    icon: 'error',
    retryAfterSeconds: 0
  }),
  server_error: Object.freeze({
    code: 'server_error',
    title: 'Gangguan Sistem Autentikasi',
    icon: 'error',
    retryAfterSeconds: 0
  })
});

export function buildLoginAlert(code) {
  if (typeof code !== 'string') return null;
  if (!Object.hasOwn(LOGIN_ALERT_META, code)) return null;
  return { ...LOGIN_ALERT_META[code] };
}

export function resolveLoginQueryError(rawError) {
  if (typeof rawError !== 'string') return null;
  if (!Object.hasOwn(LOGIN_ERROR_MESSAGES, rawError)) return null;
  return LOGIN_ERROR_MESSAGES[rawError];
}

export function resolveLoginQueryAlert(rawError) {
  if (typeof rawError !== 'string') return null;
  if (!Object.hasOwn(LOGIN_ERROR_MESSAGES, rawError)) return null;
  return buildLoginAlert(rawError);
}

function resolveAuthFailureAlertCode(status) {
  if (status === 'validation_error') return 'validation_error';
  return 'invalid_credentials';
}

function renderLoginView(res, { statusCode, error = null, loginAlert = null } = {}) {
  const target = statusCode ? res.status(statusCode) : res;
  return target.render('admin/login', {
    title: LOGIN_TITLE,
    error,
    loginAlert,
    csrfToken: res.locals.csrfToken || ''
  });
}

function renderChangePasswordView(res, { statusCode, error = null, success = null } = {}) {
  const target = statusCode ? res.status(statusCode) : res;
  return target.render('admin/change-password', {
    title: CHANGE_PWD_TITLE,
    activeNav: 'password',
    error,
    success,
    csrfToken: res.locals.csrfToken || ''
  });
}

function logLockedLogin(result) {
  if (result.justLocked) {
    logger.warn(`Account locked due to 5 consecutive failures: ${result.email}`);
    return;
  }
  logger.warn(`Locked account login attempt: ${result.email} (locked for ${result.remainingMinutes} more mins)`);
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });
}

function destroySession(req) {
  return new Promise((resolve) => {
    if (!req.session || typeof req.session.destroy !== 'function') {
      return resolve();
    }
    req.session.destroy((err) => {
      if (err) {
        logger.warn(`Session destroy warning during logout: ${err.message}`);
      }
      resolve();
    });
  });
}

async function establishAuthenticatedSession(req, userId) {
  await regenerateSession(req);
  req.session.userId = userId;
  await saveSession(req);
  await sessionModel.bindSessionUser(req.sessionID, userId);
}

export const authController = {
  loginView(req, res) {
    if (req.user) {
      return res.redirect('/admin/dashboard');
    }
    return renderLoginView(res, {
      error: resolveLoginQueryError(req.query?.error),
      loginAlert: resolveLoginQueryAlert(req.query?.error)
    });
  },

  async login(req, res) {
    try {
      const result = await authenticateAdmin(req.body);
      if (result.status === 'locked') {
        logLockedLogin(result);
        return renderLoginView(res, {
          statusCode: result.statusCode,
          error: result.error,
          loginAlert: buildLoginAlert('invalid_credentials')
        });
      }
      if (result.status !== 'ok') {
        return renderLoginView(res, {
          statusCode: result.statusCode,
          error: result.error,
          loginAlert: buildLoginAlert(resolveAuthFailureAlertCode(result.status))
        });
      }

      await establishAuthenticatedSession(req, result.user.id);
      logger.info(`Admin successfully authenticated: ${result.user.email} (${result.user.role})`);
      return res.redirect('/admin/dashboard');
    } catch (err) {
      logger.error('Login error:', { message: err.message, stack: err.stack });
      return renderLoginView(res, {
        statusCode: 500,
        error: 'Terjadi kendala pada sistem autentikasi. Silakan coba kembali.',
        loginAlert: buildLoginAlert('server_error')
      });
    }
  },

  async logout(req, res) {
    const userEmail = req.user ? req.user.email : 'Unknown';
    await destroySession(req);
    res.clearCookie(APP_CONFIG.SESSION_COOKIE_NAME, buildSessionClearCookieOptions());
    logger.info(`Admin session terminated: ${userEmail}`);
    return res.redirect('/admin/login');
  },

  changePasswordView(req, res) {
    return renderChangePasswordView(res, {
      error: req.query.error || null,
      success: req.query.success || null
    });
  },

  async changePassword(req, res) {
    try {
      const result = await changeAdminPassword(req.user?.email, req.body);
      if (result.status !== 'ok') {
        return renderChangePasswordView(res, {
          statusCode: result.statusCode,
          error: result.error
        });
      }

      await establishAuthenticatedSession(req, result.userId);
      await revokeUserSessions(result.userId, req.sessionID);
      logger.info(`Password successfully updated for user: ${result.email}`);
      return renderChangePasswordView(res, { success: result.message });
    } catch (err) {
      logger.error('Change password error:', { message: err.message });
      return renderChangePasswordView(res, {
        statusCode: 500,
        error: 'Terjadi kegagalan saat memperbarui kata sandi.'
      });
    }
  }
};

export default authController;
