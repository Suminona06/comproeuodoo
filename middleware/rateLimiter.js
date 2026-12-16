import rateLimit from 'express-rate-limit';
import logger from '../utils/logger.js';

const RATE_LIMIT_MESSAGE = 'Terlalu banyak permintaan. Silakan coba beberapa saat lagi.';

/**
 * Resolve Express `trust proxy` configuration from TRUST_PROXY environment variable.
 */
export function resolveTrustProxySetting(rawValue) {
  const normalized = String(rawValue ?? '').trim().toLowerCase();
  if (!normalized) return 1;
  if (normalized === 'false' || normalized === '0') return false;
  if (/^[1-5]$/.test(normalized)) return Number(normalized);
  logger.warn(`Invalid TRUST_PROXY value "${rawValue}", falling back to 1`);
  return 1;
}

/**
 * Rate Limiter for Login Endpoint (FR-02)
 * Max 5 attempts per 15 minutes window
 */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'test' ? 1000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: (req, res) => {
    res.status(429).render('admin/login', {
      title: 'Login Terkunci - PT Euodoo CMS',
      error: 'Terlalu banyak percobaan login dari IP ini. Silakan coba kembali setelah 15 menit.',
      csrfToken: res.locals.csrfToken || ''
    });
  }
});

/**
 * Rate Limiter for Lead & RFQ Submissions
 * Max 5 requests per 10 minutes window
 */
export const leadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: process.env.NODE_ENV === 'test' ? 1000 : 3, // Per T-58: maksimal 3 submit per IP per 10 menit
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: (req, res) => {
    if (req.xhr || req.headers.accept?.includes('application/json')) {
      return res.status(429).json({
        success: false,
        error: 'Terlalu banyak permintaan terkirim. Mohon tunggu 10 menit sebelum mengirim kembali.'
      });
    }
    res.redirect('/contact?error=rate_limited');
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
