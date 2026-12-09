import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { APP_CONFIG } from '../config/constants.js';
import {
  isBypassLocalePath,
  detectLangFromPath,
  stripLocalePrefix,
  localizePath,
  buildLocaleSwitchUrls
} from '../utils/localeUrl.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const idLocale = JSON.parse(fs.readFileSync(path.join(rootDir, 'locales', 'id.json'), 'utf8'));
const enLocale = JSON.parse(fs.readFileSync(path.join(rootDir, 'locales', 'en.json'), 'utf8'));

const dictionaries = {
  id: idLocale,
  en: enLocale
};

function getNestedValue(obj, keyPath) {
  if (!obj || !keyPath) return null;
  let current = obj;
  for (const part of keyPath.split('.')) {
    if (!current || typeof current !== 'object' || !(part in current)) {
      return null;
    }
    current = current[part];
  }
  return typeof current === 'string' ? current : null;
}

function extractQueryLang(req, originalUrl) {
  if (req.query && typeof req.query === 'object') {
    return typeof req.query.lang === 'string' ? req.query.lang.toLowerCase() : null;
  }
  const qIdx = originalUrl.indexOf('?');
  if (qIdx === -1) return null;
  const val = new URLSearchParams(originalUrl.slice(qIdx + 1)).get('lang');
  return val ? val.toLowerCase() : null;
}

function resolveBypassLang(req, res, originalUrl) {
  const queryLang = extractQueryLang(req, originalUrl);
  if (queryLang && APP_CONFIG.SUPPORTED_LANGS.includes(queryLang)) {
    res.cookie(APP_CONFIG.LANG_COOKIE_NAME, queryLang, {
      maxAge: 30 * 24 * 3600 * 1000,
      httpOnly: false,
      sameSite: 'lax'
    });
    return queryLang;
  }
  const cookieLang = req.cookies?.[APP_CONFIG.LANG_COOKIE_NAME];
  if (cookieLang && APP_CONFIG.SUPPORTED_LANGS.includes(cookieLang)) {
    return cookieLang;
  }
  return APP_CONFIG.DEFAULT_LANG;
}

function createTranslator(lang) {
  return (key, params = {}) => {
    let text = getNestedValue(dictionaries[lang], key);
    if (!text && lang !== 'id') {
      text = getNestedValue(dictionaries.id, key);
    }
    if (!text) return key;
    if (!params || typeof params !== 'object') return text;
    for (const [paramKey, paramVal] of Object.entries(params)) {
      const regex = new RegExp(`\\{\\{?\\s*${paramKey}\\s*\\}?}`, 'g');
      text = text.replace(regex, paramVal);
    }
    return text;
  };
}

function shouldRedirectLegacyQuery(req, queryLang) {
  const method = String(req.method || 'GET').toUpperCase();
  const isReadMethod = method === 'GET' || method === 'HEAD';
  return isReadMethod && Boolean(queryLang) && APP_CONFIG.SUPPORTED_LANGS.includes(queryLang);
}

function resolveRequestPath(req) {
  if (req.path) return req.path;
  return String(req.originalUrl || '/').split(/[?#]/)[0] || '/';
}

function getLegacyRedirectTarget(req, originalUrl) {
  const queryLang = extractQueryLang(req, originalUrl);
  if (!shouldRedirectLegacyQuery(req, queryLang)) return null;
  return buildLocaleSwitchUrls(originalUrl)[queryLang];
}

export const i18nMiddleware = (req, res, next) => {
  const reqPath = resolveRequestPath(req);
  const originalUrl = req.originalUrl || reqPath;
  const bypass = isBypassLocalePath(reqPath);

  if (!bypass) {
    const redirectUrl = getLegacyRedirectTarget(req, originalUrl);
    if (redirectUrl) return res.redirect(301, redirectUrl);
  }

  const lang = bypass ? resolveBypassLang(req, res, originalUrl) : detectLangFromPath(reqPath);
  const canonicalPath = stripLocalePrefix(reqPath);
  const t = createTranslator(lang);

  req.lang = lang;
  req.canonicalPath = canonicalPath;
  req.t = t;
  req.__ = t;

  res.locals.currentLang = lang;
  res.locals.otherLang = lang === 'id' ? 'en' : 'id';
  res.locals.canonicalPath = canonicalPath;
  res.locals.localePath = (u) => localizePath(u, lang);
  res.locals.langSwitchUrls = buildLocaleSwitchUrls(originalUrl);
  res.locals.t = t;
  res.locals.__ = t;

  return next();
};

export default i18nMiddleware;
