import session from 'express-session';
import MySQLStoreFactory from 'express-mysql-session';
import { pool } from './database.js';
import { APP_CONFIG } from './constants.js';
import { getCookieSecret } from './secrets.js';

const SESSION_MAX_AGE_MS = 60 * 60 * 1000;
const SESSION_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

const MySQLStore = MySQLStoreFactory(session);

/**
 * Shared cookie attributes for clearing the admin session cookie consistently.
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ path: string, httpOnly: boolean, sameSite: 'lax', secure: boolean }}
 */
export function buildSessionClearCookieOptions(env = process.env) {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production'
  };
}

export const sessionStore = new MySQLStore(
  {
    createDatabaseTable: false,
    clearExpired: process.env.NODE_ENV !== 'test',
    checkExpirationInterval: SESSION_CLEANUP_INTERVAL_MS,
    expiration: SESSION_MAX_AGE_MS
  },
  pool
);

export const sessionMiddleware = session({
  name: APP_CONFIG.SESSION_COOKIE_NAME,
  secret: process.env.SESSION_SECRET || getCookieSecret(),
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  proxy: true,
  cookie: {
    ...buildSessionClearCookieOptions(process.env),
    maxAge: SESSION_MAX_AGE_MS
  }
});

/**
 * Stop the MySQL session store expiration timer cleanly on shutdown or test teardown.
 * @returns {Promise<void>}
 */
export async function closeSessionStore() {
  if (typeof sessionStore.close === 'function') {
    await sessionStore.close();
  }
}

export default {
  sessionStore,
  sessionMiddleware,
  buildSessionClearCookieOptions,
  closeSessionStore
};
