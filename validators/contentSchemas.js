import { z } from 'zod';
import {
  safeOptionalHttpsUrlSchema,
  safeOptionalMediaPathSchema,
  parseWithSchema
} from './commonSchemas.js';

export const SETTINGS_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SETTINGS_PHONE_REGEX = /^[0-9\s+\-()]*$/;
export const POST_TYPES = ['berita', 'pers', 'blog'];
export const POST_STATUSES = ['draft', 'published', 'scheduled'];
export const POST_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const CONTACT_TYPE_ERR = 'Format input pengaturan kontak tidak valid.';
const INVALID_POST_SLUG_MSG = 'Format slug URL tidak valid. Gunakan huruf kecil, angka, dan tanda hubung (-) tanpa spasi.';

const optionalScalarString = (maxLen, label, typeMsg = `${label} harus berupa teks yang valid.`) =>
  z
    .union([z.null(), z.string(), z.number()], { message: typeMsg })
    .transform((v) => (v === null ? '' : String(v).trim()))
    .refine((v) => v.length <= maxLen, { message: `${label} maksimal ${maxLen} karakter.` })
    .optional();

const optionalEmailField = (label) =>
  optionalScalarString(150, `Email ${label}`).refine(
    (v) => !v || SETTINGS_EMAIL_REGEX.test(v),
    { message: `Format alamat email ${label} tidak valid.` }
  );

const optionalPhoneField = (label) =>
  optionalScalarString(50, `Nomor ${label}`).refine(
    (v) => !v || SETTINGS_PHONE_REGEX.test(v),
    { message: `Nomor ${label} hanya boleh berisi angka, spasi, tanda plus, tanda hubung, dan kurung.` }
  );

const optionalJsonOrArray = (maxLen, label) =>
  z
    .union([z.null(), z.string().max(maxLen, `Data ${label} terlalu panjang.`), z.array(z.unknown()).max(50)], {
      message: `Format data ${label} tidak valid.`
    })
    .optional();

export const settingsPayloadSchema = z
  .object({
    company_name: optionalScalarString(200, 'Nama perusahaan'),
    company_tagline_id: optionalScalarString(300, 'Tagline perusahaan (ID)'),
    company_tagline_en: optionalScalarString(300, 'Tagline perusahaan (EN)'),
    company_email: optionalEmailField('perusahaan'),
    company_phone: optionalPhoneField('telepon perusahaan'),
    office_name_id: optionalScalarString(200, 'Nama kantor (ID)'),
    office_name_en: optionalScalarString(200, 'Nama kantor (EN)'),
    office_address: optionalScalarString(500, 'Alamat kantor'),
    office_city: optionalScalarString(150, 'Kota kantor'),
    office_phone: optionalPhoneField('telepon kantor Jakarta'),
    office_fax: optionalPhoneField('fax kantor Jakarta'),
    office_email: optionalEmailField('kantor Jakarta'),
    office_card_icon: optionalScalarString(50, 'Ikon kartu kantor'),
    office_badge_id: optionalScalarString(120, 'Badge kantor (ID)'),
    office_badge_en: optionalScalarString(120, 'Badge kantor (EN)'),
    factory_name_id: optionalScalarString(200, 'Nama pabrik (ID)'),
    factory_name_en: optionalScalarString(200, 'Nama pabrik (EN)'),
    factory_address: optionalScalarString(500, 'Alamat pabrik'),
    factory_city: optionalScalarString(150, 'Kota pabrik'),
    factory_phone: optionalPhoneField('telepon pabrik Bandung'),
    factory_fax: optionalPhoneField('fax pabrik Bandung'),
    factory_email: optionalEmailField('pabrik Bandung'),
    factory_working_hours_id: optionalScalarString(250, 'Jam operasional pabrik (ID)'),
    factory_working_hours_en: optionalScalarString(250, 'Jam operasional pabrik (EN)'),
    factory_card_icon: optionalScalarString(50, 'Ikon kartu pabrik'),
    factory_badge_id: optionalScalarString(120, 'Badge pabrik (ID)'),
    factory_badge_en: optionalScalarString(120, 'Badge pabrik (EN)'),
    google_maps_embed: optionalScalarString(2000, 'URL Google Maps'),
    whatsapp_number: optionalScalarString(50, 'Nomor WhatsApp'),
    whatsapp_default_message: optionalScalarString(500, 'Pesan default WhatsApp (ID)'),
    whatsapp_default_message_en: optionalScalarString(500, 'Pesan default WhatsApp (EN)'),
    whatsapp_button_theme: optionalScalarString(50, 'Tema tombol WhatsApp'),
    whatsapp_floating_enabled: optionalScalarString(20, 'Status tombol WhatsApp'),
    whatsapp_numbers_json: optionalJsonOrArray(10000, 'nomor WhatsApp'),
    footer_desc_id: optionalScalarString(350, 'Deskripsi footer bahasa Indonesia'),
    footer_desc_en: optionalScalarString(350, 'Deskripsi footer bahasa Inggris'),
    footer_nav_links_json: optionalJsonOrArray(10000, 'tautan menu footer'),
    social_linkedin_url: safeOptionalHttpsUrlSchema,
    social_instagram_url: safeOptionalHttpsUrlSchema,
    social_facebook_url: safeOptionalHttpsUrlSchema,
    social_youtube_url: safeOptionalHttpsUrlSchema,
    linkedin_url: safeOptionalHttpsUrlSchema,
    instagram_url: safeOptionalHttpsUrlSchema,
    facebook_url: safeOptionalHttpsUrlSchema,
    youtube_url: safeOptionalHttpsUrlSchema,
    site_favicon: safeOptionalMediaPathSchema,
    site_logo_header: safeOptionalMediaPathSchema,
    site_logo_footer: safeOptionalMediaPathSchema,
    contact_address_id: optionalScalarString(500, 'Alamat kontak (ID)', CONTACT_TYPE_ERR),
    contact_address_en: optionalScalarString(500, 'Alamat kontak (EN)', CONTACT_TYPE_ERR),
    contact_email: optionalEmailField('kontak'),
    contact_phone: optionalPhoneField('telepon kontak'),
    contact_working_hours_id: optionalScalarString(250, 'Jam operasional kontak (ID)', CONTACT_TYPE_ERR),
    contact_working_hours_en: optionalScalarString(250, 'Jam operasional kontak (EN)', CONTACT_TYPE_ERR),
    contact_maps_embed_url: optionalScalarString(2000, 'URL Google Maps', CONTACT_TYPE_ERR),
    contact_form_title_id: optionalScalarString(250, 'Judul formulir kontak (ID)', CONTACT_TYPE_ERR),
    contact_form_title_en: optionalScalarString(250, 'Judul formulir kontak (EN)', CONTACT_TYPE_ERR),
    contact_form_subtitle_id: optionalScalarString(500, 'Subjudul formulir kontak (ID)', CONTACT_TYPE_ERR),
    contact_form_subtitle_en: optionalScalarString(500, 'Subjudul formulir kontak (EN)', CONTACT_TYPE_ERR)
  })
  .passthrough();

const optionalPostTitleEn = z
  .union([z.null(), z.string()])
  .transform((v) => (typeof v === 'string' ? v.trim() : ''))
  .refine((v) => v.length <= 200, { message: 'Judul artikel (Bahasa Inggris) maksimal 200 karakter.' })
  .optional();

const optionalPostSlug = z
  .union([z.null(), z.string()], { message: INVALID_POST_SLUG_MSG })
  .transform((v) => (typeof v === 'string' ? v.trim() : ''))
  .refine((v) => v.length <= 200, { message: 'Slug URL artikel maksimal 200 karakter.' })
  .refine((v) => v === '' || POST_SLUG_REGEX.test(v), { message: INVALID_POST_SLUG_MSG })
  .optional();

const optionalPostContent = z.union([z.null(), z.string()]).optional();

export const postCreateSchema = z
  .object({
    title_id: z
      .string({ message: 'Judul artikel (Bahasa Indonesia) wajib diisi.' })
      .trim()
      .min(1, 'Judul artikel (Bahasa Indonesia) wajib diisi.')
      .max(200, 'Judul artikel (Bahasa Indonesia) maksimal 200 karakter.'),
    title_en: optionalPostTitleEn,
    slug: optionalPostSlug,
    type: z.enum(POST_TYPES, { message: 'Tipe publikasi artikel tidak valid.' }).optional().default('berita'),
    status: z.enum(POST_STATUSES, { message: 'Status publikasi artikel tidak valid.' }).optional().default('draft'),
    image_url: safeOptionalMediaPathSchema,
    content_id: optionalPostContent,
    content_en: optionalPostContent
  })
  .passthrough();

export const postUpdateSchema = z
  .object({
    title_id: z
      .union([z.null(), z.string()])
      .transform((v) => (typeof v === 'string' ? v.trim() : ''))
      .refine((v) => v.length <= 200, { message: 'Judul artikel (Bahasa Indonesia) maksimal 200 karakter.' })
      .optional(),
    title_en: optionalPostTitleEn,
    slug: optionalPostSlug,
    type: z.enum(POST_TYPES, { message: 'Tipe publikasi artikel tidak valid.' }).optional(),
    status: z.enum(POST_STATUSES, { message: 'Status publikasi artikel tidak valid.' }).optional(),
    image_url: safeOptionalMediaPathSchema,
    content_id: optionalPostContent,
    content_en: optionalPostContent
  })
  .passthrough();

export function validatePostPayload(schema, rawBody, formatSlugFn) {
  const body = rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody) ? { ...rawBody } : {};
  if (typeof body.slug === 'string') {
    const trimmedSlug = body.slug.trim();
    body.slug = trimmedSlug ? formatSlugFn(trimmedSlug) || trimmedSlug : '';
  }
  return parseWithSchema(schema, body, 'Data artikel tidak valid.');
}
