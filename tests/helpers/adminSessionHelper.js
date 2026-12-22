import bcrypt from 'bcryptjs';
import { APP_CONFIG } from '../../config/constants.js';
import userModel from '../../models/userModel.js';
import sessionModel from '../../models/sessionModel.js';

const ALLOWED_TEMP_ROLES = new Set(['superadmin', 'admin', 'editor']);
const CSRF_COOKIE_NAME = '_csrf_token';
const DEFAULT_TEST_PASSWORD = 'TestAdminSession!2026';

let cachedPasswordHashPromise = null;

function getDefaultPasswordHash() {
  if (!cachedPasswordHashPromise) {
    cachedPasswordHashPromise = bcrypt.hash(DEFAULT_TEST_PASSWORD, 10);
  }
  return cachedPasswordHashPromise;
}

function extractSetCookiePair(res, cookieName) {
  const prefix = `${cookieName}=`;
  const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  for (const raw of setCookies) {
    if (raw.startsWith(prefix)) {
      const pair = raw.split(';')[0].trim();
      return { pair, value: pair.slice(prefix.length) };
    }
  }
  return null;
}

/**
 * Authenticate an admin account over HTTP and return its MySQL session & CSRF cookies.
 */
export async function loginAdminViaHttp(baseUrl, { email, password }) {
  const getRes = await fetch(`${baseUrl}/admin/login`, { redirect: 'manual' });
  if (getRes.status !== 200) {
    throw new Error(`Expected 200 from GET /admin/login, got ${getRes.status}`);
  }
  const initialCsrf = extractSetCookiePair(getRes, CSRF_COOKIE_NAME);
  if (!initialCsrf?.value) {
    throw new Error('Failed to extract _csrf_token cookie from GET /admin/login');
  }

  const postRes = await fetch(`${baseUrl}/admin/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: initialCsrf.pair
    },
    body: new URLSearchParams({
      _csrf: initialCsrf.value,
      email,
      password
    }).toString(),
    redirect: 'manual'
  });

  const location = postRes.headers.get('location') || '';
  if (postRes.status !== 302 || !location.includes('/admin/dashboard')) {
    throw new Error(`Admin HTTP login failed for ${email}: status=${postRes.status} location=${location}`);
  }

  const sessionPair = extractSetCookiePair(postRes, APP_CONFIG.SESSION_COOKIE_NAME);
  if (!sessionPair?.value) {
    throw new Error(`Missing ${APP_CONFIG.SESSION_COOKIE_NAME} cookie after POST /admin/login`);
  }
  const rotatedCsrf = extractSetCookiePair(postRes, CSRF_COOKIE_NAME) || initialCsrf;

  return {
    sessionCookie: sessionPair.pair,
    csrfCookie: rotatedCsrf.pair,
    csrfToken: rotatedCsrf.value
  };
}

/**
 * Create a temporary MySQL admin user, sign in via POST /admin/login, and return cleanup().
 */
export async function createTempAdminAndLogin(baseUrl, { role = 'admin', emailPrefix = 'test-admin' } = {}) {
  if (!ALLOWED_TEMP_ROLES.has(role)) {
    throw new Error(`Unsupported temporary user role "${role}". Expected superadmin, admin, or editor.`);
  }

  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const email = `${emailPrefix}-${suffix}@euodoo.local`;
  const passwordHash = await getDefaultPasswordHash();
  const userId = await userModel.create({
    name: `Test ${role} ${suffix}`,
    email,
    password_hash: passwordHash,
    role
  });

  const cleanup = async () => {
    await sessionModel.deleteByUserId(userId);
    await userModel.delete(userId);
  };

  try {
    const auth = await loginAdminViaHttp(baseUrl, { email, password: DEFAULT_TEST_PASSWORD });
    return {
      userId,
      email,
      sessionCookie: auth.sessionCookie,
      csrfCookie: auth.csrfCookie,
      csrfToken: auth.csrfToken,
      cleanup
    };
  } catch (err) {
    await cleanup().catch(() => {});
    throw err;
  }
}

/**
 * Attach an authenticated euodoo_session cookie string or raw value to a Playwright BrowserContext.
 */
export async function applySessionCookieToPlaywrightContext(context, baseUrl, sessionCookie) {
  const prefix = `${APP_CONFIG.SESSION_COOKIE_NAME}=`;
  const firstPart = String(sessionCookie || '').trim().split(';')[0].trim();
  const value = firstPart.startsWith(prefix) ? firstPart.slice(prefix.length) : firstPart;
  if (!value) {
    throw new Error(`Missing ${APP_CONFIG.SESSION_COOKIE_NAME} value for Playwright context`);
  }

  const parsedUrl = new URL(baseUrl);
  await context.addCookies([{
    name: APP_CONFIG.SESSION_COOKIE_NAME,
    value,
    url: `${parsedUrl.origin}/`,
    httpOnly: true,
    sameSite: 'Lax',
    secure: parsedUrl.protocol === 'https:'
  }]);
}
