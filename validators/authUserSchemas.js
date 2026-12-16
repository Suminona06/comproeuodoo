import { z } from 'zod';
import { MIN_PASSWORD_LENGTH, isWithinPasswordByteLimit } from './commonSchemas.js';

export const USER_ROLES = ['superadmin', 'admin', 'editor'];
export const USER_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const REQUIRED_LOGIN_MSG = 'Email dan kata sandi wajib diisi.';
const REQUIRED_PWD_CHANGE_MSG = 'Semua kolom kata sandi wajib diisi.';
const REQUIRED_USER_MSG = 'Seluruh kolom (Nama, Email, Sandi, Role) wajib diisi.';
const INVALID_ROLE_MSG = 'Role tidak valid. Pilihan role: Superadmin, Admin, atau Editor.';
const MAX_PASSWORD_BYTES_MSG = 'Kata sandi maksimal 72 byte.';

const hasNonBlankTrim = (val) => val.trim().length > 0;
const hasValidMinPassword = (val) => val.length >= MIN_PASSWORD_LENGTH && val.trim().length >= MIN_PASSWORD_LENGTH;

export const loginSchema = z.object({
  email: z
    .string({ message: REQUIRED_LOGIN_MSG })
    .trim()
    .toLowerCase()
    .min(1, REQUIRED_LOGIN_MSG)
    .max(150, 'Email maksimal 150 karakter.'),
  password: z
    .string({ message: REQUIRED_LOGIN_MSG })
    .min(1, REQUIRED_LOGIN_MSG)
    .refine(isWithinPasswordByteLimit, { message: MAX_PASSWORD_BYTES_MSG })
});

const nonBlankPasswordField = z
  .string({ message: REQUIRED_PWD_CHANGE_MSG })
  .refine(hasNonBlankTrim, { message: REQUIRED_PWD_CHANGE_MSG })
  .refine(isWithinPasswordByteLimit, { message: MAX_PASSWORD_BYTES_MSG });

export const changePasswordSchema = z
  .object({
    current_password: nonBlankPasswordField,
    new_password: z
      .string({ message: REQUIRED_PWD_CHANGE_MSG })
      .refine(hasNonBlankTrim, { message: REQUIRED_PWD_CHANGE_MSG })
      .refine(hasValidMinPassword, { message: `Kata sandi baru minimal harus ${MIN_PASSWORD_LENGTH} karakter.` })
      .refine(isWithinPasswordByteLimit, { message: MAX_PASSWORD_BYTES_MSG }),
    confirm_password: nonBlankPasswordField
  })
  .superRefine((data, ctx) => {
    if (data.new_password !== data.confirm_password) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirm_password'],
        message: 'Konfirmasi kata sandi baru tidak sesuai.'
      });
      return;
    }
    if (data.new_password === data.current_password) {
      ctx.addIssue({
        code: 'custom',
        path: ['new_password'],
        message: 'Kata sandi baru tidak boleh sama dengan kata sandi lama.'
      });
    }
  });

export const createUserSchema = z.object({
  name: z
    .string({ message: REQUIRED_USER_MSG })
    .trim()
    .min(1, REQUIRED_USER_MSG)
    .max(100, 'Nama maksimal 100 karakter.'),
  email: z
    .string({ message: REQUIRED_USER_MSG })
    .trim()
    .toLowerCase()
    .min(1, REQUIRED_USER_MSG)
    .max(150, 'Email maksimal 150 karakter.')
    .regex(USER_EMAIL_REGEX, 'Format alamat email tidak valid.'),
  role: z
    .string({ message: REQUIRED_USER_MSG })
    .trim()
    .min(1, REQUIRED_USER_MSG)
    .pipe(z.enum(USER_ROLES, { message: INVALID_ROLE_MSG })),
  password: z
    .string({ message: REQUIRED_USER_MSG })
    .refine(hasNonBlankTrim, { message: REQUIRED_USER_MSG })
    .refine(hasValidMinPassword, { message: `Kata sandi minimal harus ${MIN_PASSWORD_LENGTH} karakter.` })
    .refine(isWithinPasswordByteLimit, { message: MAX_PASSWORD_BYTES_MSG })
});

const optionalUpdatePassword = z
  .string({ message: `Kata sandi baru minimal harus ${MIN_PASSWORD_LENGTH} karakter.` })
  .refine((val) => val === '' || hasValidMinPassword(val), {
    message: `Kata sandi baru minimal harus ${MIN_PASSWORD_LENGTH} karakter.`
  })
  .refine((val) => val === '' || isWithinPasswordByteLimit(val), {
    message: MAX_PASSWORD_BYTES_MSG
  })
  .optional();

export const updateUserSchema = z.object({
  name: z
    .string({ message: 'Nama pengguna wajib diisi.' })
    .trim()
    .min(1, 'Nama pengguna wajib diisi.')
    .max(100, 'Nama maksimal 100 karakter.'),
  email: z
    .string({ message: 'Format alamat email tidak valid.' })
    .trim()
    .toLowerCase()
    .min(1, 'Format alamat email tidak valid.')
    .max(150, 'Email maksimal 150 karakter.')
    .regex(USER_EMAIL_REGEX, 'Format alamat email tidak valid.'),
  role: z
    .string({ message: INVALID_ROLE_MSG })
    .trim()
    .pipe(z.enum(USER_ROLES, { message: INVALID_ROLE_MSG })),
  new_password: optionalUpdatePassword
});
