import { z } from 'zod';

export const MAX_PASSWORD_BYTES = 72;
export const MIN_PASSWORD_LENGTH = 8;

const SAFE_MEDIA_PATH_RE = /^(\/uploads\/|\/images\/)[a-zA-Z0-9_.\-/]+$/;
const MAX_URL_LENGTH = 2000;
const MAX_MEDIA_PATH_LENGTH = 500;

function hasControlChars(value) {
  return [...value].some((ch) => ch.charCodeAt(0) <= 31 || ch.charCodeAt(0) === 127);
}

/**
 * Verify password UTF-8 byte length stays within bcrypt's 72-byte limit.
 * @param {string} str
 * @returns {boolean}
 */
export function isWithinPasswordByteLimit(str) {
  return typeof str === 'string' && Buffer.byteLength(str, 'utf8') <= MAX_PASSWORD_BYTES;
}

function isValidHttpUrl(trimmed) {
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Check whether a URL/href is safe: http(s)://, single-slash relative (/), or #.
 * Rejects javascript:, data:, vbscript:, protocol-relative //, backslash /\\, and control chars.
 * @param {string} value
 * @returns {boolean}
 */
export function isSafeUrl(value) {
  if (typeof value !== 'string' || hasControlChars(value)) return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return false;
  if (trimmed.startsWith('#')) return true;
  if (trimmed.startsWith('/')) return /^\/(?![/\\])/.test(trimmed);
  return isValidHttpUrl(trimmed);
}

/**
 * Check whether a media path is a safe local /uploads/ or /images/ path without traversal.
 * @param {string} value
 * @returns {boolean}
 */
export function isSafeMediaPath(value) {
  if (typeof value !== 'string' || hasControlChars(value)) return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_MEDIA_PATH_LENGTH || trimmed.includes('..')) {
    return false;
  }
  return SAFE_MEDIA_PATH_RE.test(trimmed);
}

export const safeUrlSchema = z
  .string({ message: 'URL tidak valid.' })
  .refine((val) => !hasControlChars(val), { message: 'URL tidak boleh mengandung karakter kontrol.' })
  .transform((val) => val.trim())
  .refine((val) => val.length > 0 && isSafeUrl(val), {
    message: 'URL harus berupa http(s)://, path relatif (/), atau #.'
  });

export const safeOptionalUrlSchema = z
  .union([z.null(), z.string()])
  .refine((val) => typeof val !== 'string' || !hasControlChars(val), {
    message: 'URL tidak boleh mengandung karakter kontrol.'
  })
  .transform((val) => (typeof val === 'string' ? val.trim() : ''))
  .refine((val) => val === '' || isSafeUrl(val), {
    message: 'URL harus berupa http(s)://, path relatif (/), atau #.'
  })
  .optional();

export const safeOptionalHttpsUrlSchema = z
  .union([z.null(), z.string()])
  .refine((val) => typeof val !== 'string' || !hasControlChars(val), {
    message: 'URL tidak boleh mengandung karakter kontrol.'
  })
  .transform((val) => (typeof val === 'string' ? val.trim() : ''))
  .refine((val) => val === '' || (val.startsWith('https://') && isValidHttpUrl(val)), {
    message: 'URL sosial media wajib menggunakan protokol aman https://.'
  })
  .optional();

export const safeMediaPathSchema = z
  .string({ message: 'Path media tidak valid.' })
  .refine((val) => !hasControlChars(val), { message: 'Path media tidak boleh mengandung karakter kontrol.' })
  .transform((val) => val.trim())
  .refine((val) => isSafeMediaPath(val), {
    message: 'Path media harus diawali /uploads/ atau /images/ dan bebas karakter berbahaya.'
  });

export const safeOptionalMediaPathSchema = z
  .union([z.null(), z.string()])
  .refine((val) => typeof val !== 'string' || !hasControlChars(val), {
    message: 'Path media tidak boleh mengandung karakter kontrol.'
  })
  .transform((val) => (typeof val === 'string' ? val.trim() : ''))
  .refine((val) => val === '' || isSafeMediaPath(val), {
    message: 'Path media harus diawali /uploads/ atau /images/ dan bebas karakter berbahaya.'
  })
  .optional();

/**
 * Extract the first human-readable error message from a ZodError.
 * @param {import('zod').ZodError | null | undefined} zodError
 * @param {string} [fallbackMsg='Data tidak valid.']
 * @returns {string}
 */
export function formatZodFirstError(zodError, fallbackMsg = 'Data tidak valid.') {
  const issues = zodError && (zodError.issues || zodError.errors);
  if (!Array.isArray(issues) || issues.length === 0) return fallbackMsg;
  return issues[0].message || fallbackMsg;
}

/**
 * Parse payload with a Zod schema into `{ success: true, data }` or `{ success: false, error }`.
 * @param {import('zod').ZodTypeAny} schema
 * @param {unknown} payload
 * @param {string} [fallbackMsg='Data tidak valid.']
 */
export function parseWithSchema(schema, payload, fallbackMsg = 'Data tidak valid.') {
  const result = schema.safeParse(payload);
  if (result.success) return { success: true, data: result.data };
  return { success: false, error: formatZodFirstError(result.error, fallbackMsg) };
}
