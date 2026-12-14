import { query } from '../config/database.js';
import settingModel from '../models/settingModel.js';
import { SEO_PAGE_SLOTS, stripControlChars } from '../utils/pageSeoMeta.js';
import { resolveDefaultPageSeo } from '../utils/seoDefaultResolver.js';
import { localizePath } from '../utils/localeUrl.js';

export const ALLOWED_SOURCE_TYPES = new Set(['page', 'product', 'post']);

const DEFAULT_COMPANY_NAME = 'PT Euodoo Plastic';
const SLOT_SET = new Set(SEO_PAGE_SLOTS.map((item) => item.slot));

const ADMIN_EDIT_RULES = {
  page: { roles: new Set(['superadmin']), buildUrl: () => '/admin/seo-settings' },
  product: { roles: new Set(['superadmin', 'admin']), buildUrl: (id) => `/admin/products/${id}/edit` },
  post: { roles: new Set(['superadmin', 'admin', 'editor']), buildUrl: (id) => `/admin/posts/${id}/edit` }
};

function createBadInputError(message, code) {
  const err = new Error(message);
  err.code = code;
  err.statusCode = 400;
  return err;
}

function cleanComparable(raw) {
  if (raw === undefined || raw === null) return '';
  const withoutTags = String(raw).replace(/<[^>]*>?/gm, '');
  return stripControlChars(withoutTags).replace(/\s+/g, ' ').trim();
}

function normalizeCompareKey(raw) {
  return cleanComparable(raw).toLowerCase();
}

function assertOptionalScalar(value, label) {
  if (value === undefined || value === null) return;
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw createBadInputError(`Format ${label} tidak valid.`, 'INVALID_SEO_INPUT');
  }
}

function normalizeLang(rawLang) {
  if (rawLang === undefined || rawLang === null || String(rawLang).trim() === '') return 'id';
  const lower = String(rawLang).trim().toLowerCase();
  if (lower !== 'id' && lower !== 'en') {
    throw createBadInputError('Bahasa SEO tidak valid. Gunakan id atau en.', 'INVALID_SEO_LANG');
  }
  return lower;
}

function parseEntityId(rawId) {
  if (rawId === undefined || rawId === null || String(rawId).trim() === '') return null;
  const parsed = Number.parseInt(String(rawId), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function normalizeDraftPages(rawDrafts) {
  if (rawDrafts === undefined || rawDrafts === null) return null;
  if (typeof rawDrafts !== 'object' || Array.isArray(rawDrafts)) {
    throw createBadInputError('Format draftPages tidak valid.', 'INVALID_DRAFT_PAGES');
  }
  return rawDrafts;
}

function normalizeSourceAndSlot(safe) {
  if (!ALLOWED_SOURCE_TYPES.has(safe.sourceType)) {
    throw createBadInputError(`sourceType tidak valid: ${String(safe.sourceType)}`, 'INVALID_SOURCE_TYPE');
  }
  const slot = typeof safe.slot === 'string' ? safe.slot.trim().toLowerCase() : '';
  if (safe.sourceType === 'page' && !SLOT_SET.has(slot)) {
    throw createBadInputError(`Slot halaman SEO tidak valid: ${String(safe.slot)}`, 'INVALID_SEO_SLOT');
  }
  return { sourceType: safe.sourceType, slot };
}

function normalizeCheckInput(input) {
  const safe = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const { sourceType, slot } = normalizeSourceAndSlot(safe);
  assertOptionalScalar(safe.title, 'title');
  assertOptionalScalar(safe.focusKeyphrase, 'focusKeyphrase');
  assertOptionalScalar(safe.heading, 'heading');

  return {
    sourceType,
    slot,
    entityId: parseEntityId(safe.entityId),
    lang: normalizeLang(safe.lang),
    title: cleanComparable(safe.title),
    focusKeyphrase: cleanComparable(safe.focusKeyphrase),
    heading: cleanComparable(safe.heading),
    draftPages: normalizeDraftPages(safe.draftPages),
    userRole: typeof safe.userRole === 'string' ? safe.userRole.trim() : ''
  };
}

function resolveAdminEditUrl(candidateType, id, userRole) {
  const rule = ADMIN_EDIT_RULES[candidateType];
  if (!rule || !rule.roles.has(userRole)) return null;
  return rule.buildUrl(id);
}

function resolveTargetEffectiveTitle(norm, settings, locales) {
  if (norm.title) return norm.title;
  if (norm.sourceType === 'page') {
    return resolveDefaultPageSeo(norm.slot, norm.lang, settings, locales)?.title || '';
  }
  if (!norm.heading) return '';
  const companyName = settings?.company_name || DEFAULT_COMPANY_NAME;
  return `${norm.heading} | ${companyName}`;
}

function resolveTargetValues(norm, settings, locales) {
  return {
    titleKey: normalizeCompareKey(resolveTargetEffectiveTitle(norm, settings, locales)),
    focusKey: normalizeCompareKey(norm.focusKeyphrase)
  };
}

function pickDraftSlotOverride(draftPages, slot, lang) {
  if (!draftPages || !Object.hasOwn(draftPages, slot)) return null;
  const entry = draftPages[slot];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const titleVal = entry.title !== undefined ? entry.title : entry[`title_${lang}`];
  const focusVal = entry.focusKeyphrase !== undefined ? entry.focusKeyphrase : entry[`focus_kw_${lang}`];
  return { titleVal, focusVal };
}

function buildPageCandidates(lang, settings, locales, draftPages, userRole) {
  const editUrl = resolveAdminEditUrl('page', null, userRole);
  return SEO_PAGE_SLOTS.map((slotObj) => {
    const draft = pickDraftSlotOverride(draftPages, slotObj.slot, lang);
    const rawTitle = draft && draft.titleVal !== undefined ? draft.titleVal : settings[slotObj.keys[`title_${lang}`]];
    const rawFocus = draft && draft.focusVal !== undefined ? draft.focusVal : settings[slotObj.keys[`focus_kw_${lang}`]];
    const cleanTitle = cleanComparable(rawTitle);
    const effectiveTitle = cleanTitle || resolveDefaultPageSeo(slotObj.slot, lang, settings, locales)?.title || '';

    return {
      sourceType: 'page',
      slot: slotObj.slot,
      id: null,
      label: slotObj.label,
      publicPath: localizePath(slotObj.path, lang),
      adminEditUrl: editUrl,
      entityStatus: 'published',
      titleKey: normalizeCompareKey(effectiveTitle),
      focusKey: normalizeCompareKey(rawFocus)
    };
  });
}

function pickEntityLocalizedField(row, lang, enKey, idKey) {
  return lang === 'en' ? (row[enKey] || row[idKey]) : row[idKey];
}

function resolveEntityStatus(row) {
  const status = String(row?.status || '').trim().toLowerCase();
  if (status === 'draft') return 'draft';
  if (Number(row?.is_active ?? 1) === 0) return 'inactive';
  if (status && status !== 'published') return 'inactive';
  return 'published';
}

function mapEntityCandidate(row, lang, companyName, userRole, spec) {
  const entityName = cleanComparable(pickEntityLocalizedField(row, lang, spec.enField, spec.idField));
  const customTitle = cleanComparable(lang === 'en' ? row.meta_title_en : row.meta_title_id);
  const effectiveTitle = customTitle || (entityName ? `${entityName} | ${companyName}` : '');
  const focusRaw = lang === 'en' ? row.focus_keyphrase_en : row.focus_keyphrase_id;

  return {
    sourceType: spec.sourceType,
    slot: null,
    id: Number(row.id),
    label: entityName || `${spec.fallbackPrefix}${row.id}`,
    publicPath: localizePath(`${spec.publicPrefix}${row.slug || row.id}`, lang),
    adminEditUrl: resolveAdminEditUrl(spec.sourceType, row.id, userRole),
    entityStatus: resolveEntityStatus(row),
    titleKey: normalizeCompareKey(effectiveTitle),
    focusKey: normalizeCompareKey(focusRaw)
  };
}

function buildProductCandidates(rows, lang, companyName, userRole) {
  const spec = { sourceType: 'product', idField: 'name_id', enField: 'name_en', fallbackPrefix: 'Product #', publicPrefix: '/products/' };
  return (rows || []).map((row) => mapEntityCandidate(row, lang, companyName, userRole, spec));
}

function buildPostCandidates(rows, lang, companyName, userRole) {
  const spec = { sourceType: 'post', idField: 'title_id', enField: 'title_en', fallbackPrefix: 'Post #', publicPrefix: '/news/' };
  return (rows || []).map((row) => mapEntityCandidate(row, lang, companyName, userRole, spec));
}

function isSelfCandidate(norm, candidate) {
  if (norm.sourceType !== candidate.sourceType) return false;
  if (norm.sourceType === 'page') return candidate.slot === norm.slot;
  return Boolean(norm.entityId && candidate.id === norm.entityId);
}

function pushConflictIfMatch(conflicts, candidate, targetKey, candidateKey, matchedField) {
  if (!targetKey || !candidateKey || targetKey !== candidateKey) return;
  conflicts.push({
    sourceType: candidate.sourceType,
    label: candidate.label,
    publicPath: candidate.publicPath,
    adminEditUrl: candidate.adminEditUrl,
    matchedField,
    entityStatus: candidate.entityStatus || 'published'
  });
}

function collectConflicts(candidates, norm, target) {
  const conflicts = [];
  for (const candidate of candidates) {
    if (isSelfCandidate(norm, candidate)) continue;
    pushConflictIfMatch(conflicts, candidate, target.titleKey, candidate.titleKey, 'title');
    pushConflictIfMatch(conflicts, candidate, target.focusKey, candidate.focusKey, 'focusKeyphrase');
  }
  return conflicts;
}

function loadSettingsData(deps) {
  if (deps.settings && typeof deps.settings === 'object') return Promise.resolve(deps.settings);
  return (deps.settingModel || settingModel).getAll();
}

function loadTableRows(overrideRows, queryFn, sql) {
  return Array.isArray(overrideRows) ? Promise.resolve(overrideRows) : queryFn(sql);
}

async function loadCannibalizationData(deps) {
  const queryFn = deps.query || query;
  const [settings, products, posts] = await Promise.all([
    loadSettingsData(deps),
    loadTableRows(
      deps.products,
      queryFn,
      'SELECT id, slug, name_id, name_en, meta_title_id, meta_title_en, focus_keyphrase_id, focus_keyphrase_en, is_active, status FROM products'
    ),
    loadTableRows(
      deps.posts,
      queryFn,
      'SELECT id, slug, title_id, title_en, meta_title_id, meta_title_en, focus_keyphrase_id, focus_keyphrase_en, status FROM posts'
    )
  ]);
  return { settings: settings || {}, products: products || [], posts: posts || [] };
}

/**
 * Check exact (trimmed, case-insensitive) SEO title and focus keyphrase conflicts
 * across the 5 static pages, active products, and published posts for a single language.
 */
export async function checkSeoCannibalization(input = {}, deps = {}) {
  const norm = normalizeCheckInput(input);
  const { settings, products, posts } = await loadCannibalizationData(deps);
  const target = resolveTargetValues(norm, settings, deps.locales);
  if (!target.titleKey && !target.focusKey) return { hasConflict: false, conflicts: [] };

  const companyName = settings.company_name || DEFAULT_COMPANY_NAME;
  const candidates = [
    ...buildPageCandidates(norm.lang, settings, deps.locales, norm.draftPages, norm.userRole),
    ...buildProductCandidates(products, norm.lang, companyName, norm.userRole),
    ...buildPostCandidates(posts, norm.lang, companyName, norm.userRole)
  ];
  const conflicts = collectConflicts(candidates, norm, target);
  return { hasConflict: conflicts.length > 0, conflicts };
}
