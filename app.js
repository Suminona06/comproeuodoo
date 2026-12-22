import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';

import { APP_CONFIG } from './config/constants.js';
import publicRoutes from './routes/publicRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { initCsrfToken, verifyCsrfToken } from './middleware/csrfMiddleware.js';
import { generalLimiter, resolveTrustProxySetting } from './middleware/rateLimiter.js';
import { optionalAuth } from './middleware/authMiddleware.js';
import { i18nMiddleware } from './middleware/i18nMiddleware.js';
import { settingsMiddleware } from './middleware/settingsMiddleware.js';
import { seoMiddleware } from './middleware/seoMiddleware.js';
import { getCookieSecret, validateProductionSecrets } from './config/secrets.js';
import { sessionMiddleware } from './config/session.js';
import { safeJsonForHtml } from './utils/sanitizer.js';
import { stripLocalePrefix } from './utils/localeUrl.js';

validateProductionSecrets();
const trustProxySetting = resolveTrustProxySetting(process.env.TRUST_PROXY, process.env);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Set View Engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Trust proxy for Cloudflare / cPanel / Nginx reverse proxy
app.set('trust proxy', trustProxySetting);

const isDev = process.env.NODE_ENV !== 'production';

// Security Headers (Helmet)
app.use(
  helmet({
    referrerPolicy: {
      policy: 'strict-origin-when-cross-origin'
    },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        scriptSrc: ["'self'", 'https://challenges.cloudflare.com'],
        scriptSrcAttr: ["'none'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        mediaSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'"],
        frameSrc: ["'self'", 'https://www.google.com', 'https://www.youtube.com', 'https://www.youtube-nocookie.com', 'https://challenges.cloudflare.com'],
        upgradeInsecureRequests: isDev ? null : []
      }
    },
    hsts: isDev ? false : { maxAge: 15552000, includeSubDomains: true },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: false
  })
);

// HTTP Compression (gzip / deflate)
app.use(
  compression({
    threshold: 1024,
    level: 6,
    filter: (req, res) => {
      if (req.headers['x-no-compression']) return false;
      return compression.filter(req, res);
    }
  })
);

function setStaticAssetHeaders(res, filePath) {
  const normalizedPath = filePath.split(path.sep).join('/');
  if (normalizedPath.includes('/uploads/') && /\.svgz?$/i.test(filePath)) {
    res.setHeader('Content-Security-Policy', 'sandbox');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'attachment');
  }
  if (/\.(webp|jpg|jpeg|png|svg|ico|woff2|woff|mp4|webm)$/i.test(filePath)) {
    res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
  } else if (/\.(css|js)$/i.test(filePath)) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
}

// Body Parsers & Cookie Parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser(getCookieSecret()));

// Static Files & Asset Caching
app.use(
  express.static(path.join(__dirname, 'public'), {
    maxAge: process.env.NODE_ENV === 'production' ? '7d' : '1h',
    etag: true,
    lastModified: true,
    setHeaders: setStaticAssetHeaders
  })
);

// Self-Hosted TinyMCE Assets (Community Edition LGPL v2.1)
app.use(
  '/tinymce',
  express.static(path.join(__dirname, 'node_modules/tinymce'), {
    maxAge: process.env.NODE_ENV === 'production' ? '30d' : '1h',
    etag: true
  })
);

// Enforce noindex & zero-cache across every /admin response (CSRF 403, rate limits, auth redirects, API, HTML, and CSV)
app.use('/admin', (req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});
app.use('/admin', sessionMiddleware, optionalAuth);

// CSRF Token Initialization & i18n
app.use(initCsrfToken);
app.use(i18nMiddleware);

// Global Settings & Normalized WhatsApp Floating Data Injector
app.use(settingsMiddleware);

// Dynamic SEO Engine & Structured Data (JSON-LD) Injector
app.use(seoMiddleware);

function publicCacheMiddleware(req, res, next) {
  res.setHeader('Cache-Control', 'private, no-cache, must-revalidate');
  res.vary('Cookie');
  next();
}

function normalizeEnRootSlash(req, res, next) {
  if (req.path !== '/en/') return next();
  const qIdx = req.originalUrl.indexOf('?');
  const search = qIdx === -1 ? '' : req.originalUrl.slice(qIdx);
  return res.redirect(301, `/en${search}`);
}

// Global Template Locals
app.use((req, res, next) => {
  const currentLang = req.lang || res.locals.currentLang || req.cookies?.[APP_CONFIG.LANG_COOKIE_NAME] || APP_CONFIG.DEFAULT_LANG;
  res.locals.appName = APP_CONFIG.NAME;
  res.locals.currentYear = new Date().getFullYear();
  res.locals.currentLang = currentLang;
  res.locals.path = req.canonicalPath || stripLocalePrefix(req.path);
  res.locals.user = req.user || null;
  res.locals.csrfToken = res.locals.csrfToken || '';
  res.locals.safeJson = safeJsonForHtml;
  next();
});

// Mount Routes (prevent proxy/CDN caching of bilingual HTML while keeping ETag validation & long-lived static assets)
app.use('/admin', adminRoutes);
app.get('/en/', normalizeEnRootSlash);
app.use(['/en', '/'], generalLimiter, publicCacheMiddleware, verifyCsrfToken, publicRoutes);

// Error Handlers
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
