import crypto from 'crypto';
import escapeHtml from 'escape-html';
import logger from '../utils/logger.js';
import { cleanupTempFile } from './uploadMiddleware.js';

const CSRF_COOKIE_NAME = '_csrf_token';

const generateToken = () => crypto.randomBytes(32).toString('hex');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function getHeader(req, name) {
  if (typeof req.get === 'function') return req.get(name) || '';
  return req.headers?.[name.toLowerCase()] || '';
}

function resolveSameOriginPath(trimmedUrl, reqHost) {
  if (!reqHost) return null;
  try {
    const parsed = new URL(trimmedUrl);
    const isHttp = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    if (!isHttp || parsed.host.toLowerCase() !== reqHost) return null;
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

function resolveSafeReturnUrl(req) {
  const defaultPath = String(req.originalUrl || '').startsWith('/admin') ? '/admin' : '/';
  const rawReferrer = getHeader(req, 'Referrer');
  if (typeof rawReferrer !== 'string' || !rawReferrer.trim()) return defaultPath;

  const trimmed = rawReferrer.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;

  const reqHost = String(getHeader(req, 'host')).toLowerCase();
  return resolveSameOriginPath(trimmed, reqHost) || defaultPath;
}

function ensureCsrfToken(req, res) {
  let token = req.cookies?.[CSRF_COOKIE_NAME]
    || req.signedCookies?.[CSRF_COOKIE_NAME]
    || res.locals?.csrfToken;
  if (!token) {
    token = generateToken();
    res.cookie(CSRF_COOKIE_NAME, token, {
      path: '/',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 hari
    });
  }
  res.locals.csrfToken = token;
  return token;
}

const toTrimmedTokenList = (val) => {
  if (!val) return [];
  return (Array.isArray(val) ? val : [val]).map((t) => String(t).trim());
};

function tokensEqualConstantTime(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function resolveIncomingToken(req, expectedToken) {
  const headers = req.headers || {};
  const candidates = [
    ...toTrimmedTokenList(req.body?._csrf),
    ...toTrimmedTokenList(headers['x-csrf-token']),
    ...toTrimmedTokenList(headers['csrf-token'])
  ];
  const matched = candidates.find((candidate) => tokensEqualConstantTime(candidate, expectedToken));
  return { incomingToken: matched || candidates[0] || '', isValid: Boolean(matched) };
}

function collectUploadedFiles(req) {
  const files = req.file ? [req.file] : [];
  if (Array.isArray(req.files)) return files.concat(req.files);
  if (!req.files || typeof req.files !== 'object') return files;
  return files.concat(Object.values(req.files).flat());
}

async function cleanupUploadedTempFiles(req) {
  const files = collectUploadedFiles(req);
  await Promise.all(files.map((file) => cleanupTempFile(file)));
}

function renderCsrfForbiddenHtml(safeBackHref) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="robots" content="noindex, nofollow">
  <title>403 - Token CSRF Tidak Valid | PT Euodoo Plastic</title>
  <style>
    body { font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc; color: #131b2e; }
    .container { text-align: center; padding: 2rem; max-width: 500px; }
    h1 { color: #ba1a1a; margin-bottom: 0.5rem; }
    p { color: #424753; margin-bottom: 1.5rem; line-height: 1.5; }
    a { display: inline-block; padding: 0.75rem 1.5rem; background: #00755a; color: #fff; text-decoration: none; border-radius: 6px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="container">
    <h1>Permintaan Ditolak (403)</h1>
    <p>Sesi pengiriman formulir tidak valid atau telah kedaluwarsa demi keamanan sistem.</p>
    <a href="${safeBackHref}">Kembali &amp; Muat Ulang Formulir</a>
  </div>
</body>
</html>`;
}

function sendCsrfRejectedResponse(req, res, expectedToken, incomingToken) {
  const expectedPreview = expectedToken.substring(0, 8);
  const receivedPreview = incomingToken ? incomingToken.substring(0, 8) : 'none';
  logger.warn(`CSRF validation rejected: ${req.method} ${req.originalUrl}. Expected: ${expectedPreview}..., Received: ${receivedPreview}...`);

  if (req.xhr || req.headers.accept?.includes('application/json')) {
    return res.status(403).json({
      success: false,
      error: 'Sesi formulir tidak valid atau token CSRF kedaluwarsa. Silakan muat ulang halaman.'
    });
  }

  return res.status(403).send(renderCsrfForbiddenHtml(escapeHtml(resolveSafeReturnUrl(req))));
}

export const initCsrfToken = (req, res, next) => {
  ensureCsrfToken(req, res);
  return next();
};

export const verifyCsrfToken = (req, res, next) => {
  const token = ensureCsrfToken(req, res);
  if (SAFE_METHODS.has(req.method)) return next();

  const { incomingToken, isValid } = resolveIncomingToken(req, token);
  if (isValid) return next();

  const files = collectUploadedFiles(req);
  if (files.length === 0) {
    return sendCsrfRejectedResponse(req, res, token, incomingToken);
  }

  return cleanupUploadedTempFiles(req)
    .then(() => sendCsrfRejectedResponse(req, res, token, incomingToken))
    .catch((err) => next(err));
};

/**
 * CSRF Protection Middleware (Double Submit Cookie Pattern)
 */
export const csrfProtection = (req, res, next) => {
  return initCsrfToken(req, res, () => verifyCsrfToken(req, res, next));
};

export default csrfProtection;
