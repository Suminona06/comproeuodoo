import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import userModel from '../models/userModel.js';
import sessionModel from '../models/sessionModel.js';
import { buildSessionClearCookieOptions } from '../config/session.js';
import { getJwtSecret } from '../config/secrets.js';
import { BCRYPT_SALT_ROUNDS } from '../config/constants.js';
import logger from '../utils/logger.js';
import { MIN_PASSWORD_LENGTH, parseWithSchema } from '../validators/commonSchemas.js';
import { loginSchema, changePasswordSchema } from '../validators/authUserSchemas.js';

export const MAX_FAILED_ATTEMPTS = 5;
export { MIN_PASSWORD_LENGTH };
const SESSION_MAX_AGE_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const LOCK_DURATION_MINUTES = 15;
export const DUMMY_PASSWORD_HASH = '$2a$12$Y2vjbeh1x.pweS4RrHinRu9A3LdL9cpzgt4YGeMlBQH2QPbRLEqc2';
const GENERIC_AUTH_ERROR = 'Kombinasi email atau kata sandi tidak valid.';

const asString = (val) => (typeof val === 'string' ? val : '');
const toBodyObject = (rawBody) => (rawBody && typeof rawBody === 'object' ? rawBody : {});

export function getRemainingLockMinutes(lockedUntil, nowMs = Date.now()) {
  const diffMs = new Date(lockedUntil).getTime() - nowMs;
  return Math.max(1, Math.ceil(diffMs / MINUTE_MS));
}

export function hasExpiredBruteForceLock(user, model = userModel) {
  if (!user || model.isAccountLocked(user)) return false;
  return Boolean(user.locked_until) || (user.failed_attempts || 0) >= MAX_FAILED_ATTEMPTS;
}

export { buildSessionClearCookieOptions };

export async function revokeUserSessions(userId, excludeSessionId = null, deps = {}) {
  const sessions = deps.sessionModel || sessionModel;
  return await sessions.deleteByUserId(userId, excludeSessionId);
}

export function buildSessionCookieOptions(env = process.env) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: SESSION_MAX_AGE_MS
  };
}

export function signAdminSessionToken(user, deps = {}) {
  const jwtLib = deps.jwt || jwt;
  const secretResolver = deps.getJwtSecret || getJwtSecret;
  const env = deps.env || process.env;
  const payload = {
    id: user.id,
    email: user.email,
    name: user.full_name || user.name,
    role: user.role
  };
  return jwtLib.sign(payload, secretResolver(), {
    expiresIn: env.JWT_EXPIRES_IN || '1h'
  });
}

export function validateLoginInput(rawBody) {
  const result = parseWithSchema(loginSchema, toBodyObject(rawBody), 'Email dan kata sandi wajib diisi.');
  if (!result.success) {
    return { error: result.error };
  }
  return result.data;
}

export function validatePasswordChangeInput(rawBody) {
  const result = parseWithSchema(
    changePasswordSchema,
    toBodyObject(rawBody),
    'Semua kolom kata sandi wajib diisi.'
  );
  if (!result.success) {
    return { error: result.error };
  }
  return {
    currentPassword: result.data.current_password,
    newPassword: result.data.new_password
  };
}

async function resetExpiredLockIfNeeded(model, user) {
  if (hasExpiredBruteForceLock(user, model)) {
    await model.resetFailedAttempts(user.id);
  }
}

async function handleFailedLoginAttempt(model, user, nowMs) {
  const attemptResult = await model.recordFailedAttempt(user.id);
  if (attemptResult.isLocked) {
    const lockedUntil = attemptResult.lockedUntil || (nowMs ?? Date.now()) + LOCK_DURATION_MINUTES * MINUTE_MS;
    return {
      status: 'locked',
      statusCode: 401,
      justLocked: true,
      email: user.email,
      remainingMinutes: getRemainingLockMinutes(lockedUntil, nowMs),
      error: GENERIC_AUTH_ERROR
    };
  }
  return {
    status: 'unauthorized',
    statusCode: 401,
    attemptsLeft: attemptResult.attemptsLeft,
    error: GENERIC_AUTH_ERROR
  };
}

async function findUserByEmail(model, userEmail) {
  const normalizedEmail = asString(userEmail).trim().toLowerCase();
  if (!normalizedEmail) return null;
  return await model.findByEmail(normalizedEmail);
}

export function needsPasswordRehash(passwordHash, hasher = bcrypt) {
  if (typeof passwordHash !== 'string' || !passwordHash || !hasher || typeof hasher.getRounds !== 'function') {
    return false;
  }
  const rounds = hasher.getRounds(passwordHash);
  return Number.isFinite(rounds) && rounds < BCRYPT_SALT_ROUNDS;
}

async function upgradePasswordHashIfNeeded(model, hasher, user, plainPassword) {
  if (!hasher || typeof hasher.hash !== 'function' || !model || typeof model.updatePassword !== 'function') {
    return false;
  }
  try {
    if (!needsPasswordRehash(user.password_hash, hasher)) {
      return false;
    }
    const upgradedHash = await hasher.hash(plainPassword, BCRYPT_SALT_ROUNDS);
    await model.updatePassword(user.id, upgradedHash);
    return true;
  } catch (err) {
    logger.warn('Transparent bcrypt rehash gagal; login tetap dilanjutkan.', {
      userId: user.id,
      message: err.message
    });
    return false;
  }
}

export async function authenticateAdmin(rawBody, deps = {}) {
  const model = deps.userModel || userModel;
  const hasher = deps.bcrypt || bcrypt;
  const input = validateLoginInput(rawBody);
  if (input.error) {
    return { status: 'validation_error', statusCode: 400, error: input.error };
  }

  const user = await model.findByEmail(input.email);
  if (!user) {
    await hasher.compare(input.password, DUMMY_PASSWORD_HASH);
    return { status: 'unauthorized', statusCode: 401, error: GENERIC_AUTH_ERROR };
  }

  if (model.isAccountLocked(user)) {
    const remainingMinutes = getRemainingLockMinutes(user.locked_until, deps.nowMs);
    return {
      status: 'locked',
      statusCode: 401,
      justLocked: false,
      email: user.email,
      remainingMinutes,
      error: GENERIC_AUTH_ERROR
    };
  }

  await resetExpiredLockIfNeeded(model, user);
  const isMatch = await hasher.compare(input.password, user.password_hash);
  if (!isMatch) {
    return await handleFailedLoginAttempt(model, user, deps.nowMs);
  }

  await model.resetFailedAttempts(user.id);
  await upgradePasswordHashIfNeeded(model, hasher, user, input.password);
  return {
    status: 'ok',
    user
  };
}

export async function changeAdminPassword(userEmail, rawBody, deps = {}) {
  const model = deps.userModel || userModel;
  const hasher = deps.bcrypt || bcrypt;
  const input = validatePasswordChangeInput(rawBody);
  if (input.error) {
    return { status: 'validation_error', statusCode: 400, error: input.error };
  }

  const user = await findUserByEmail(model, userEmail);
  if (!user) {
    return { status: 'not_found', statusCode: 404, error: 'Pengguna tidak ditemukan dalam sistem.' };
  }

  const isCurrentMatch = await hasher.compare(input.currentPassword, user.password_hash);
  if (!isCurrentMatch) {
    return { status: 'validation_error', statusCode: 400, error: 'Kata sandi lama yang Anda masukkan tidak sesuai.' };
  }

  const isSameAsOldHash = await hasher.compare(input.newPassword, user.password_hash);
  if (isSameAsOldHash) {
    return { status: 'validation_error', statusCode: 400, error: 'Kata sandi baru tidak boleh sama dengan kata sandi lama.' };
  }

  const newHash = await hasher.hash(input.newPassword, BCRYPT_SALT_ROUNDS);
  await model.updatePassword(user.id, newHash);
  return {
    status: 'ok',
    userId: user.id,
    email: user.email,
    message: 'Kata sandi berhasil diperbarui dengan aman.'
  };
}

export default {
  MAX_FAILED_ATTEMPTS,
  MIN_PASSWORD_LENGTH,
  DUMMY_PASSWORD_HASH,
  needsPasswordRehash,
  getRemainingLockMinutes,
  hasExpiredBruteForceLock,
  buildSessionClearCookieOptions,
  buildSessionCookieOptions,
  signAdminSessionToken,
  revokeUserSessions,
  validateLoginInput,
  validatePasswordChangeInput,
  authenticateAdmin,
  changeAdminPassword
};
