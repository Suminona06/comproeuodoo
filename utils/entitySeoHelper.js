import {
  SEO_META_TITLE_MAX_LEN,
  SEO_META_DESC_MAX_LEN,
  SEO_OG_IMAGE_MAX_LEN,
  isAllowedSeoOgImageUrl,
  normalizeFocusKeyphrase,
  normalizeSecondaryKeywords,
  stripControlChars
} from './pageSeoMeta.js';
import { stripHtmlTags } from '../services/settingFooterService.js';

const ENTITY_SEO_TEXT_SPECS = [
  { key: 'meta_title_id', label: 'Meta Title (ID)', maxLen: SEO_META_TITLE_MAX_LEN },
  { key: 'meta_title_en', label: 'Meta Title (EN)', maxLen: SEO_META_TITLE_MAX_LEN },
  { key: 'meta_description_id', legacyKey: 'meta_desc_id', label: 'Meta Description (ID)', maxLen: SEO_META_DESC_MAX_LEN },
  { key: 'meta_description_en', legacyKey: 'meta_desc_en', label: 'Meta Description (EN)', maxLen: SEO_META_DESC_MAX_LEN }
];

const ENTITY_SEO_KEYWORD_SPECS = [
  { key: 'focus_keyphrase_id', label: 'Focus Keyphrase (ID)', normalize: normalizeFocusKeyphrase },
  { key: 'focus_keyphrase_en', label: 'Focus Keyphrase (EN)', normalize: normalizeFocusKeyphrase },
  { key: 'secondary_keywords_id', label: 'Secondary Keywords (ID)', normalize: normalizeSecondaryKeywords },
  { key: 'secondary_keywords_en', label: 'Secondary Keywords (EN)', normalize: normalizeSecondaryKeywords }
];

function pickEntityInput(safeBody, spec) {
  if (safeBody[spec.key] !== undefined && safeBody[spec.key] !== null) {
    return safeBody[spec.key];
  }
  return spec.legacyKey ? safeBody[spec.legacyKey] : undefined;
}

function validateEntityTextField(rawValue, spec) {
  if (rawValue === undefined || rawValue === null) return { value: null };
  if (typeof rawValue !== 'string' && typeof rawValue !== 'number') {
    return { error: `Format ${spec.label} tidak valid.` };
  }
  const clean = stripControlChars(stripHtmlTags(String(rawValue))).trim();
  if (clean.length > spec.maxLen) {
    return { error: `${spec.label} maksimal ${spec.maxLen} karakter.` };
  }
  return { value: clean || null };
}

function validateEntityOgImage(rawValue) {
  if (rawValue === undefined || rawValue === null) return { value: null };
  if (typeof rawValue !== 'string') {
    return { error: 'Format OG Image tidak valid.' };
  }
  const trimmed = rawValue.trim();
  if (!trimmed) return { value: null };
  if (!isAllowedSeoOgImageUrl(trimmed)) {
    return {
      error: `OG Image tidak valid. Gunakan path /uploads/... atau /images/... berformat gambar atau URL https:// (maksimal ${SEO_OG_IMAGE_MAX_LEN} karakter).`
    };
  }
  return { value: trimmed };
}

function validateEntityKeywordFields(safeBody, seoFields) {
  for (const spec of ENTITY_SEO_KEYWORD_SPECS) {
    const raw = safeBody[spec.key];
    if (raw === undefined || raw === null) {
      seoFields[spec.key] = null;
      continue;
    }
    const res = spec.normalize(raw, spec.label);
    if (res.error) return res.error;
    seoFields[spec.key] = res.value || null;
  }
  return null;
}

export function validateEntitySeoFields(body) {
  const safeBody = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const seoFields = {};

  for (const spec of ENTITY_SEO_TEXT_SPECS) {
    const res = validateEntityTextField(pickEntityInput(safeBody, spec), spec);
    if (res.error) return { error: res.error };
    seoFields[spec.key] = res.value;
  }

  const kwError = validateEntityKeywordFields(safeBody, seoFields);
  if (kwError) return { error: kwError };

  const ogRes = validateEntityOgImage(safeBody.og_image);
  if (ogRes.error) return { error: ogRes.error };
  seoFields.og_image = ogRes.value;

  return { error: null, seoFields };
}

function pickEntityText(entity, primaryKey, legacyKey) {
  const raw = entity[primaryKey] ?? (legacyKey ? entity[legacyKey] : '');
  return raw === undefined || raw === null ? '' : String(raw);
}

export function resolveEntitySeoValues(entity) {
  const safe = entity && typeof entity === 'object' && !Array.isArray(entity) ? entity : {};
  return {
    meta_title_id: pickEntityText(safe, 'meta_title_id'),
    meta_title_en: pickEntityText(safe, 'meta_title_en'),
    meta_description_id: pickEntityText(safe, 'meta_description_id', 'meta_desc_id'),
    meta_description_en: pickEntityText(safe, 'meta_description_en', 'meta_desc_en'),
    focus_keyphrase_id: pickEntityText(safe, 'focus_keyphrase_id'),
    focus_keyphrase_en: pickEntityText(safe, 'focus_keyphrase_en'),
    secondary_keywords_id: pickEntityText(safe, 'secondary_keywords_id'),
    secondary_keywords_en: pickEntityText(safe, 'secondary_keywords_en'),
    og_image: pickEntityText(safe, 'og_image')
  };
}

const toSafeObject = (val) => (val && typeof val === 'object' && !Array.isArray(val) ? val : {});

const hasEntityFieldInput = (safeBody, spec) => (
  safeBody[spec.key] !== undefined || Boolean(spec.legacyKey && safeBody[spec.legacyKey] !== undefined)
);

export function pickPresentEntitySeoFields(body, seoFields) {
  const safeBody = toSafeObject(body);
  const resolved = seoFields || validateEntitySeoFields(safeBody).seoFields;
  if (!resolved) return {};
  const updates = {};
  for (const spec of [...ENTITY_SEO_TEXT_SPECS, ...ENTITY_SEO_KEYWORD_SPECS]) {
    if (hasEntityFieldInput(safeBody, spec)) updates[spec.key] = resolved[spec.key];
  }
  if (safeBody.og_image !== undefined) updates.og_image = resolved.og_image;
  return updates;
}
