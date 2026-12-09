import { stripLocalePrefix } from './localeUrl.js';

export const SEO_META_TITLE_MAX_LEN = 70;
export const SEO_META_DESC_MAX_LEN = 160;
export const SEO_OG_IMAGE_MAX_LEN = 255;

const SAFE_LOCAL_OG_PATH_RE = /^\/(?:uploads|images)\/[a-zA-Z0-9_.\-/]+\.(?:webp|jpe?g|png|avif)$/i;

function createSeoSlot(slot, path, label) {
  return Object.freeze({
    slot,
    path,
    label,
    keys: Object.freeze({
      title_id: `seo_meta_${slot}_title_id`,
      title_en: `seo_meta_${slot}_title_en`,
      desc_id: `seo_meta_${slot}_desc_id`,
      desc_en: `seo_meta_${slot}_desc_en`,
      og_image: `seo_meta_${slot}_og_image`
    })
  });
}

export const SEO_PAGE_SLOTS = Object.freeze([
  createSeoSlot('home', '/', 'Homepage'),
  createSeoSlot('products', '/products', 'Products'),
  createSeoSlot('about', '/about', 'About Us'),
  createSeoSlot('news', '/news', 'News'),
  createSeoSlot('contact', '/contact', 'Contact')
]);

const SLOT_BY_PATH = new Map(SEO_PAGE_SLOTS.map((item) => [item.path, item.slot]));

function hasControlChars(value) {
  return [...value].some((ch) => ch.charCodeAt(0) <= 31 || ch.charCodeAt(0) === 127);
}

export function stripControlChars(value) {
  return [...value].map((ch) => (ch.charCodeAt(0) <= 31 || ch.charCodeAt(0) === 127 ? ' ' : ch)).join('');
}

export function applySeoTextFields(seo, title, description) {
  if (!seo) return;
  if (title) {
    seo.title = title;
    seo.ogTitle = title;
  }
  if (description) {
    seo.description = description;
    seo.ogDescription = description;
  }
}

function cleanMetaText(value) {
  if (value === undefined || value === null) return '';
  const withoutTags = String(value).replace(/<[^>]*>?/gm, '');
  return stripControlChars(withoutTags).trim();
}

function isSafeLocalOgPath(trimmed) {
  if (trimmed.includes('..') || trimmed.includes('//') || trimmed.includes('\\')) return false;
  return SAFE_LOCAL_OG_PATH_RE.test(trimmed);
}

function isSafeHttpsUrl(trimmed) {
  if (!/^https:\/\//i.test(trimmed)) return false;
  if (/[<>\\\s]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && !parsed.pathname.includes('..');
  } catch {
    return false;
  }
}

export function isAllowedSeoOgImageUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (trimmed === '') return true;
  if (trimmed.length > SEO_OG_IMAGE_MAX_LEN || hasControlChars(trimmed)) return false;
  return isSafeLocalOgPath(trimmed) || isSafeHttpsUrl(trimmed);
}

export function resolveSeoPageSlot(canonicalPath) {
  if (typeof canonicalPath !== 'string') return null;
  const raw = canonicalPath.trim().split(/[?#]/)[0];
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
  const cleanPath = stripLocalePrefix(raw);
  return SLOT_BY_PATH.get(cleanPath) || null;
}

function resolveOgImageUrl(rawOg, baseUrl) {
  if (typeof rawOg !== 'string') return '';
  const trimmed = rawOg.trim();
  if (!trimmed || !isAllowedSeoOgImageUrl(trimmed)) return '';
  if (!trimmed.startsWith('/')) return trimmed;
  const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
  return cleanBase ? `${cleanBase}${trimmed}` : trimmed;
}

function resolveLangSuffix(lang) {
  return String(lang || '').toLowerCase() === 'en' ? 'en' : 'id';
}

export function resolvePageSeoMeta(canonicalPath, lang, settings = {}, baseUrl = '') {
  const slot = resolveSeoPageSlot(canonicalPath);
  if (!slot) {
    return { slot: null, customTitle: '', customDescription: '', customOgImage: '' };
  }
  const safeSettings = settings && typeof settings === 'object' ? settings : {};
  const langSuffix = resolveLangSuffix(lang);
  return {
    slot,
    customTitle: cleanMetaText(safeSettings[`seo_meta_${slot}_title_${langSuffix}`]),
    customDescription: cleanMetaText(safeSettings[`seo_meta_${slot}_desc_${langSuffix}`]),
    customOgImage: resolveOgImageUrl(safeSettings[`seo_meta_${slot}_og_image`], baseUrl)
  };
}
