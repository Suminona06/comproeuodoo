import bcrypt from 'bcryptjs';
import userModel from '../models/userModel.js';
import sessionModel from '../models/sessionModel.js';
import { BCRYPT_SALT_ROUNDS, ROLES } from '../config/constants.js';
import { MIN_PASSWORD_LENGTH, parseWithSchema } from '../validators/commonSchemas.js';
import { createUserSchema, updateUserSchema } from '../validators/authUserSchemas.js';

export { MIN_PASSWORD_LENGTH, ROLES };
const updateUserFieldsSchema = updateUserSchema.omit({ new_password: true });
const updatePasswordFieldSchema = updateUserSchema.shape.new_password;

const NOOP_SESSION_MODEL = { async deleteByUserId() { return 0; } };
const useModel = (deps) => deps?.userModel || userModel;
const useSessionModel = (deps) => deps?.sessionModel || (deps?.userModel ? NOOP_SESSION_MODEL : sessionModel);
const useHasher = (deps) => deps?.bcrypt || bcrypt;
const toBodyObject = (rawBody) => (rawBody && typeof rawBody === 'object' ? rawBody : {});

export function parsePositiveIntId(rawId) {
  const num = Number(rawId);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function validateStoreInput(rawBody) {
  const result = parseWithSchema(
    createUserSchema,
    toBodyObject(rawBody),
    'Seluruh kolom (Nama, Email, Sandi, Role) wajib diisi.'
  );
  return result.success ? result.data : { error: result.error };
}

async function resolveUpdatePassword(newPassword, hasher) {
  if (newPassword === undefined || newPassword === null || newPassword === '') {
    return { hash: null, error: null };
  }
  const result = parseWithSchema(
    updatePasswordFieldSchema,
    newPassword,
    `Kata sandi baru minimal harus ${MIN_PASSWORD_LENGTH} karakter.`
  );
  if (!result.success) {
    return { hash: null, error: result.error };
  }
  return { hash: await hasher.hash(result.data, BCRYPT_SALT_ROUNDS), error: null };
}

function resolveUpdateRoleInput(rawRole, fallbackRole) {
  if (rawRole === undefined || (typeof rawRole === 'string' && rawRole.trim() === '')) {
    return fallbackRole || ROLES.ADMIN;
  }
  return rawRole;
}

function resolveUpdateFields(rawBody, user) {
  const body = toBodyObject(rawBody);
  const candidate = {
    name: body.name !== undefined ? body.name : user.name,
    email: body.email !== undefined ? body.email : user.email,
    role: resolveUpdateRoleInput(body.role, user.role)
  };
  const result = parseWithSchema(updateUserFieldsSchema, candidate, 'Data pengguna tidak valid.');
  return result.success ? result.data : { error: result.error };
}

export async function listUsers(deps = {}) {
  return useModel(deps).findAll();
}

export async function createUser(rawBody, deps = {}) {
  const input = validateStoreInput(rawBody);
  if (input.error) return { status: 'validation_error', error: input.error };

  const model = useModel(deps);
  const existing = await model.findByEmail(input.email);
  if (existing) {
    return { status: 'validation_error', error: 'Alamat email sudah terdaftar dalam sistem.' };
  }

  const hashedPassword = await useHasher(deps).hash(input.password, BCRYPT_SALT_ROUNDS);
  const id = await model.create({
    name: input.name,
    email: input.email,
    password: hashedPassword,
    role: input.role
  });
  return { status: 'ok', id, message: 'Pengguna baru berhasil ditambahkan.' };
}

export async function getUserById(rawId, deps = {}) {
  const id = parsePositiveIntId(rawId);
  if (!id) return { status: 'not_found', error: 'Pengguna tidak ditemukan.' };

  const user = await useModel(deps).findById(id);
  if (!user) return { status: 'not_found', error: 'Pengguna tidak ditemukan.' };
  return { status: 'ok', user };
}

async function checkRoleAndEmail(model, user, fields) {
  if (fields.role !== user.role) {
    const check = await model.canDemoteUser(user.id, fields.role);
    if (!check.canDemote) return check.message;
  }
  if (fields.email !== user.email) {
    const existing = await model.findByEmail(fields.email);
    if (existing && Number(existing.id) !== Number(user.id)) {
      return 'Alamat email sudah terdaftar dalam sistem.';
    }
  }
  return null;
}

async function buildValidatedUpdate(model, user, rawBody, deps) {
  const fields = resolveUpdateFields(rawBody, user);
  if (fields.error) return { error: fields.error };

  const guardError = await checkRoleAndEmail(model, user, fields);
  if (guardError) return { error: guardError };

  const pwResult = await resolveUpdatePassword(rawBody?.new_password, useHasher(deps));
  if (pwResult.error) return { error: pwResult.error };

  return {
    data: {
      ...fields,
      ...(pwResult.hash ? { password: pwResult.hash } : {})
    }
  };
}

function resolveSensitiveChangeFlags(data, user) {
  const roleChanged = data.role !== user.role;
  const emailChanged = data.email !== user.email;
  const passwordChanged = Boolean(data.password);
  return {
    roleChanged,
    sessionRevoked: roleChanged || emailChanged || passwordChanged
  };
}

export async function updateUser(rawId, rawBody, deps = {}) {
  const id = parsePositiveIntId(rawId);
  if (!id) return { status: 'not_found', error: 'Pengguna tidak ditemukan.' };

  const model = useModel(deps);
  const user = await model.findById(id);
  if (!user) return { status: 'not_found', error: 'Pengguna tidak ditemukan.' };

  const validated = await buildValidatedUpdate(model, user, rawBody, deps);
  if (validated.error) return { status: 'validation_error', user, error: validated.error };

  await model.update(id, validated.data);
  const changes = resolveSensitiveChangeFlags(validated.data, user);
  if (changes.sessionRevoked) {
    await useSessionModel(deps).deleteByUserId(id, deps.excludeSessionId || null);
  }
  return { status: 'ok', message: 'Data pengguna berhasil diperbarui.', ...changes };
}

export async function deleteUser(rawId, currentUserId, deps = {}) {
  const id = parsePositiveIntId(rawId);
  if (!id) return { status: 'not_found', error: 'Pengguna tidak ditemukan.' };

  if (currentUserId !== undefined && Number(currentUserId) === id) {
    return { status: 'forbidden', error: 'Anda tidak dapat menghapus akun Anda sendiri.' };
  }

  const model = useModel(deps);
  const check = await model.canDeleteUser(id);
  if (!check.canDelete) return { status: 'forbidden', error: check.message };

  await model.delete(id);
  await useSessionModel(deps).deleteByUserId(id);
  return { status: 'ok', message: 'Pengguna berhasil dihapus.' };
}

export default {
  MIN_PASSWORD_LENGTH,
  ROLES,
  parsePositiveIntId,
  listUsers,
  createUser,
  getUserById,
  updateUser,
  deleteUser
};
