import settingModel from '../models/settingModel.js';
import { clearSettingsCache } from '../middleware/settingsMiddleware.js';
import {
  SEO_PAGE_SLOTS,
  SEO_META_TITLE_MAX_LEN,
  SEO_META_DESC_MAX_LEN,
  SEO_OG_IMAGE_MAX_LEN,
  isAllowedSeoOgImageUrl,
  normalizeFocusKeyphrase,
  normalizeSecondaryKeywords,
  stripControlChars
} from '../utils/pageSeoMeta.js';
import {
  SettingValidationError,
  stripHtmlTags
} from './settingFooterService.js';

const SEO_TEXT_FIELD_SPECS = [
  { prop: 'title_id', label: 'Meta Title (ID)', maxLen: SEO_META_TITLE_MAX_LEN },
  { prop: 'title_en', label: 'Meta Title (EN)', maxLen: SEO_META_TITLE_MAX_LEN },
  { prop: 'desc_id', label: 'Meta Description (ID)', maxLen: SEO_META_DESC_MAX_LEN },
  { prop: 'desc_en', label: 'Meta Description (EN)', maxLen: SEO_META_DESC_MAX_LEN }
];

const SEO_KEYWORD_FIELD_SPECS = [
  { prop: 'focus_kw_id', label: 'Focus Keyphrase (ID)', normalize: normalizeFocusKeyphrase },
  { prop: 'focus_kw_en', label: 'Focus Keyphrase (EN)', normalize: normalizeFocusKeyphrase },
  { prop: 'secondary_kw_id', label: 'Secondary Keywords (ID)', normalize: normalizeSecondaryKeywords },
  { prop: 'secondary_kw_en', label: 'Secondary Keywords (EN)', normalize: normalizeSecondaryKeywords }
];

function validateSeoTextField(rawValue, spec, slotLabel) {
  if (typeof rawValue !== 'string' && typeof rawValue !== 'number') {
    throw new SettingValidationError(`Format ${spec.label} pada halaman ${slotLabel} tidak valid.`);
  }
  const clean = stripControlChars(stripHtmlTags(String(rawValue))).trim();
  if (clean.length > spec.maxLen) {
    throw new SettingValidationError(`${spec.label} pada halaman ${slotLabel} maksimal ${spec.maxLen} karakter.`);
  }
  return clean;
}

function validateSeoOgImageField(rawValue, slotLabel) {
  if (typeof rawValue !== 'string') {
    throw new SettingValidationError(`Format OG Image pada halaman ${slotLabel} tidak valid.`);
  }
  const trimmed = rawValue.trim();
  if (!isAllowedSeoOgImageUrl(trimmed)) {
    throw new SettingValidationError(
      `OG Image pada halaman ${slotLabel} tidak valid. Gunakan path /uploads/... atau /images/... berformat gambar atau URL https:// (maksimal ${SEO_OG_IMAGE_MAX_LEN} karakter).`
    );
  }
  return trimmed;
}

function collectSlotKeywordUpdates(result, safeBody, slot) {
  for (const spec of SEO_KEYWORD_FIELD_SPECS) {
    const key = slot.keys[spec.prop];
    if (safeBody[key] === undefined || safeBody[key] === null) continue;
    const res = spec.normalize(safeBody[key], `${spec.label} pada halaman ${slot.label}`);
    if (res.error) throw new SettingValidationError(res.error);
    result[key] = res.value;
  }
}

function collectSlotSeoUpdates(result, safeBody, slot) {
  for (const spec of SEO_TEXT_FIELD_SPECS) {
    const key = slot.keys[spec.prop];
    if (safeBody[key] === undefined || safeBody[key] === null) continue;
    result[key] = validateSeoTextField(safeBody[key], spec, slot.label);
  }
  collectSlotKeywordUpdates(result, safeBody, slot);
  const ogKey = slot.keys.og_image;
  if (safeBody[ogKey] === undefined || safeBody[ogKey] === null) return;
  result[ogKey] = validateSeoOgImageField(safeBody[ogKey], slot.label);
}

export function validatePageSeoSettings(body) {
  const safeBody = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const result = {};
  for (const slot of SEO_PAGE_SLOTS) {
    collectSlotSeoUpdates(result, safeBody, slot);
  }
  return result;
}

export async function updatePageSeoSettings(rawBody, deps = {}) {
  const model = deps.settingModel || settingModel;
  const invalidateCache = deps.clearSettingsCache || clearSettingsCache;
  const updates = validatePageSeoSettings(rawBody);
  if (Object.keys(updates).length > 0) {
    await model.updateMany(updates);
    invalidateCache();
  }
  return updates;
}
