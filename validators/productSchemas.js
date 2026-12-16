import { z } from 'zod';
import {
  safeUrlSchema,
  safeMediaPathSchema,
  parseWithSchema
} from './commonSchemas.js';

export const PRODUCT_STATUSES = ['published', 'draft', 'archived'];
export const MAX_PRODUCT_NAME_LENGTH = 200;
export const MAX_SHORT_DESC_LENGTH = 200;
export const MAX_CTA_TEXT_LENGTH = 50;
export const MAX_GALLERY_ITEMS = 100;

const MAX_INT32 = 2147483647;
const MIN_INT32 = -2147483648;

export const INVALID_PRODUCT_IMAGE_MSG =
  'Path gambar produk tidak valid. Gunakan berkas dari Media Library atau unggah gambar baru.';
export const INVALID_GALLERY_IMAGE_MSG =
  'Format atau URL galeri gambar produk tidak valid.';

const stripTags = (val) => String(val).replace(/<[^>]*>/g, '').trim();

/**
 * Validate a gallery image URL/path: accepts /uploads/, /images/, single-slash relative paths (without ..),
 * or http(s):// URLs, while rejecting #, //, javascript:, data:, vbscript:, and control chars.
 * @param {string} value
 * @returns {boolean}
 */
export function isSafeGalleryUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('#')) return false;
  if (safeMediaPathSchema.safeParse(trimmed).success) return true;
  if (trimmed.startsWith('/') && trimmed.includes('..')) return false;
  return safeUrlSchema.safeParse(trimmed).success;
}

function isPositiveSafeInt(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 && value <= MAX_INT32;
  }
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return false;
  const num = Number(trimmed);
  return Number.isSafeInteger(num) && num > 0 && num <= MAX_INT32;
}

function isInt32(num) {
  return Number.isSafeInteger(num) && num >= MIN_INT32 && num <= MAX_INT32;
}

function isValidSafeInt(value) {
  if (value === null) return true;
  if (typeof value === 'number') return isInt32(value);
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return /^-?\d+$/.test(trimmed) ? isInt32(Number(trimmed)) : false;
}

function isValidGalleryObject(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  if (item.id !== undefined && item.id !== null) return isPositiveSafeInt(item.id);
  const candidate = typeof item.url === 'string' ? item.url : item.file_url;
  return typeof candidate === 'string' && isSafeGalleryUrl(candidate);
}

function isValidGalleryEntry(item) {
  if (typeof item === 'number') return isPositiveSafeInt(item);
  if (typeof item !== 'string') return isValidGalleryObject(item);
  const trimmed = item.trim();
  if (!trimmed) return false;
  return /^\d+$/.test(trimmed) ? isPositiveSafeInt(trimmed) : isSafeGalleryUrl(trimmed);
}

function parseJsonGalleryString(trimmed) {
  try {
    const parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? { ok: true, items: parsed } : { ok: false };
  } catch {
    return { ok: false };
  }
}

function parseRawGalleryInput(raw) {
  if (Array.isArray(raw)) return { ok: true, items: raw };
  if (typeof raw !== 'string') return { ok: false };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, items: [] };
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) return parseJsonGalleryString(trimmed);
  const items = trimmed.includes(',') ? trimmed.split(',').map((s) => s.trim()) : [trimmed];
  return { ok: true, items };
}

function isValidGalleryInput(raw) {
  if (raw === undefined || raw === null) return true;
  const parsed = parseRawGalleryInput(raw);
  if (!parsed.ok || parsed.items.length > MAX_GALLERY_ITEMS) return false;
  return parsed.items.every(isValidGalleryEntry);
}

const optionalTrimmedText = (maxLen, typeMsg, maxMsg) =>
  z
    .union([z.null(), z.string()], { message: typeMsg })
    .transform((v) => (typeof v === 'string' ? v.trim() : ''))
    .refine((v) => v.length <= maxLen, { message: maxMsg })
    .optional();

const optionalCtaText = (typeMsg, maxMsg) =>
  z
    .union([z.null(), z.string()], { message: typeMsg })
    .transform((v) => (typeof v === 'string' ? stripTags(v) : ''))
    .refine((v) => v.length <= MAX_CTA_TEXT_LENGTH, { message: maxMsg })
    .optional();

const optionalCategoryIdSchema = z
  .union([z.null(), z.string(), z.number()], { message: 'Kategori produk tidak valid.' })
  .refine(
    (v) => v === null || (typeof v === 'string' && v.trim() === '') || isPositiveSafeInt(v),
    { message: 'Kategori produk tidak valid.' }
  )
  .optional();

const optionalSortOrderSchema = z
  .union([z.null(), z.string(), z.number()], { message: 'Urutan tampil produk harus berupa bilangan bulat.' })
  .refine(isValidSafeInt, { message: 'Urutan tampil produk harus berupa bilangan bulat yang valid.' })
  .optional();

const optionalProductImageSchema = z
  .union([z.null(), z.string()], { message: INVALID_PRODUCT_IMAGE_MSG })
  .transform((v) => (typeof v === 'string' ? v.trim() : ''))
  .refine((v) => v === '' || safeMediaPathSchema.safeParse(v).success, {
    message: INVALID_PRODUCT_IMAGE_MSG
  })
  .optional();

const optionalGallerySchema = z
  .unknown()
  .refine(isValidGalleryInput, { message: INVALID_GALLERY_IMAGE_MSG })
  .optional();

const optionalDescriptionSchema = z
  .union([z.null(), z.string()], { message: 'Deskripsi produk harus berupa teks yang valid.' })
  .optional();

const optionalShowDescriptionTabSchema = z
  .union([
    z.null(),
    z.boolean(),
    z.number(),
    z.string(),
    z.array(z.union([z.string(), z.number(), z.boolean()]))
  ], { message: 'Format opsi tampilan tab deskripsi tidak valid.' })
  .optional();

const sharedProductFields = {
  name_en: optionalTrimmedText(
    MAX_PRODUCT_NAME_LENGTH,
    'Nama produk (Bahasa Inggris) harus berupa teks yang valid.',
    `Nama produk (Bahasa Inggris) maksimal ${MAX_PRODUCT_NAME_LENGTH} karakter.`
  ),
  category_id: optionalCategoryIdSchema,
  status: z.enum(PRODUCT_STATUSES, { message: 'Status produk tidak valid.' }).optional(),
  sort_order: optionalSortOrderSchema,
  short_description_id: optionalTrimmedText(
    MAX_SHORT_DESC_LENGTH,
    'Deskripsi singkat (ID) harus berupa teks yang valid.',
    `Deskripsi singkat (ID) maksimal ${MAX_SHORT_DESC_LENGTH} karakter.`
  ),
  short_description_en: optionalTrimmedText(
    MAX_SHORT_DESC_LENGTH,
    'Deskripsi singkat (EN) harus berupa teks yang valid.',
    `Deskripsi singkat (EN) maksimal ${MAX_SHORT_DESC_LENGTH} karakter.`
  ),
  cta_text_id: optionalCtaText(
    'Teks tombol CTA (ID) harus berupa teks yang valid.',
    `Teks tombol CTA (ID) maksimal ${MAX_CTA_TEXT_LENGTH} karakter.`
  ),
  cta_text_en: optionalCtaText(
    'Teks tombol CTA (EN) harus berupa teks yang valid.',
    `Teks tombol CTA (EN) maksimal ${MAX_CTA_TEXT_LENGTH} karakter.`
  ),
  description_id: optionalDescriptionSchema,
  description_en: optionalDescriptionSchema,
  show_description_tab: optionalShowDescriptionTabSchema,
  image_url: optionalProductImageSchema,
  gallery_images: optionalGallerySchema,
  gallery: optionalGallerySchema
};

export const productWriteSchema = z
  .object({
    name_id: optionalTrimmedText(
      MAX_PRODUCT_NAME_LENGTH,
      'Nama produk (Bahasa Indonesia) harus berupa teks yang valid.',
      `Nama produk (Bahasa Indonesia) maksimal ${MAX_PRODUCT_NAME_LENGTH} karakter.`
    ),
    ...sharedProductFields
  })
  .passthrough();

export const productCreateSchema = z
  .object({
    name_id: z
      .string({ message: 'Nama produk (Bahasa Indonesia) wajib diisi.' })
      .trim()
      .min(1, 'Nama produk (Bahasa Indonesia) wajib diisi.')
      .max(
        MAX_PRODUCT_NAME_LENGTH,
        `Nama produk (Bahasa Indonesia) maksimal ${MAX_PRODUCT_NAME_LENGTH} karakter.`
      ),
    ...sharedProductFields
  })
  .passthrough();

export const productUpdateSchema = productWriteSchema;

/**
 * Validate product write payload using create or update schema.
 * @param {unknown} rawBody
 * @param {{ requireNameId?: boolean }} [options]
 */
export function validateProductPayload(rawBody, options = {}) {
  const schema = options.requireNameId ? productCreateSchema : productWriteSchema;
  return parseWithSchema(schema, rawBody, 'Data produk tidak valid.');
}
