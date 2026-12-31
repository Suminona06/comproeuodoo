import rateLimit from 'express-rate-limit';
import { detectLangFromPath } from '../utils/localeUrl.js';
import logger from '../utils/logger.js';

const RATE_LIMIT_MESSAGE = 'Terlalu banyak permintaan. Silakan coba beberapa saat lagi.';
const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_RATE_LIMIT_FALLBACK_SECONDS = 15 * 60;

export function resolveRetryAfterSeconds(
  resetTime,
  fallbackSeconds = LOGIN_RATE_LIMIT_FALLBACK_SECONDS,
  nowMs = Date.now()
) {
  if (!resetTime) return fallbackSeconds;
  const resetMs = resetTime instanceof Date ? resetTime.getTime() : new Date(resetTime).getTime();
  if (!Number.isFinite(resetMs)) return fallbackSeconds;
  return Math.max(1, Math.ceil((resetMs - nowMs) / 1000));
}

export function handleLoginRateLimit(req, res) {
  const retryAfterSeconds = resolveRetryAfterSeconds(req.rateLimit?.resetTime);
  if (typeof res.set === 'function') {
    res.set('Retry-After', String(retryAfterSeconds));
  } else if (typeof res.setHeader === 'function') {
    res.setHeader('Retry-After', String(retryAfterSeconds));
  }
  return res.status(429).render('admin/login', {
    title: 'Login Terkunci - PT Euodoo CMS',
    error: 'Terlalu banyak percobaan login dari IP ini. Silakan coba kembali setelah 15 menit.',
    loginAlert: {
      code: 'rate_limited',
      title: 'Terlalu Banyak Percobaan Login',
      icon: 'warning',
      retryAfterSeconds
    },
    csrfToken: res.locals?.csrfToken || ''
  });
}

/**
 * Resolve Express `trust proxy` configuration from TRUST_PROXY environment variable.
 */
export function resolveTrustProxySetting(rawValue, env = process.env) {
  const normalized = String(rawValue ?? '').trim().toLowerCase();
  if (normalized === 'false' || normalized === '0') return false;
  if (/^[1-5]$/.test(normalized)) return Number(normalized);

  if (env.NODE_ENV === 'production') {
    throw new Error(
      '[Security] TRUST_PROXY wajib disetel secara eksplisit (0/false atau integer 1..5) saat NODE_ENV=production.'
    );
  }
  if (normalized) {
    logger.warn(`Invalid TRUST_PROXY value "${rawValue}", falling back to false`);
  }
  return false;
}

/**
 * Rate Limiter for Login Endpoint (FR-02)
 * Max 5 attempts per 15 minutes window
 */
export const loginLimiter = rateLimit({
  windowMs: LOGIN_RATE_LIMIT_WINDOW_MS, // 15 minutes
  max: process.env.NODE_ENV === 'test' ? 1000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: handleLoginRateLimit
});

/**
 * Rate Limiter for Lead & RFQ Submissions
 * Max 3 requests per 10 minutes window
 */
export const leadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: process.env.NODE_ENV === 'test' ? 1000 : 3, // Per T-58: maksimal 3 submit per IP per 10 menit
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: (req, res) => {
    const isEnglish = detectLangFromPath(req.originalUrl) === 'en';
    if (req.xhr || req.headers.accept?.includes('application/json')) {
      return res.status(429).json({
        success: false,
        error: isEnglish
          ? 'Too many requests. Please wait 10 minutes before trying again.'
          : 'Terlalu banyak permintaan terkirim. Mohon tunggu 10 menit sebelum mengirim kembali.'
      });
    }
    return res.redirect(isEnglish ? '/en/contact?error=rate_limited' : '/contact?error=rate_limited');
  }
});

function handleGeneralRateLimit(req, res) {
  if (req.xhr || req.headers.accept?.includes('application/json')) {
    return res.status(429).json({
      success: false,
      error: RATE_LIMIT_MESSAGE
    });
  }
  return res.status(429).type('text/plain; charset=utf-8').send(RATE_LIMIT_MESSAGE);
}

/**
 * Factory for General Public API / Page Rate Limiter
 * Max 120 requests per minute using default MemoryStore
 */
export function createGeneralLimiter(overrides = {}) {
  return rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    handler: handleGeneralRateLimit,
    ...overrides
  });
}

export const generalLimiter = createGeneralLimiter();

export default {
  loginLimiter,
  leadLimiter,
  generalLimiter,
  createGeneralLimiter,
  resolveTrustProxySetting
};
