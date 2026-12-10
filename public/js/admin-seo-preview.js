const DEFAULT_OG_FALLBACK = '/images/hero-factory-precision.webp';
export const SERP_TITLE_WARN_PX = 580;
const SEO_FOCUS_KW_MAX_LEN = 100;
const SEO_SECONDARY_KW_MAX_LEN = 255;
const SEO_SECONDARY_KW_MAX_ITEMS = 5;

const NARROW_CHARS = new Set('ijlI1|!.,:;\'"`()[] ');
const WIDE_CHARS = new Set('WMQGOm@#%&');
let cachedMeasureCtx = null;

function getMeasureContext() {
  if (cachedMeasureCtx !== null) return cachedMeasureCtx || null;
  if (typeof document === 'undefined') {
    cachedMeasureCtx = false;
    return null;
  }
  const canvas = document.createElement('canvas');
  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx || typeof ctx.measureText !== 'function') {
    cachedMeasureCtx = false;
    return null;
  }
  ctx.font = '20px Arial, sans-serif';
  cachedMeasureCtx = ctx;
  return ctx;
}

function estimateFallbackPixels(clean) {
  let width = 0;
  for (const ch of clean) {
    if (NARROW_CHARS.has(ch)) width += 5.5;
    else if (WIDE_CHARS.has(ch)) width += 16.5;
    else if (/[A-Z]/.test(ch)) width += 12.5;
    else width += 9.8;
  }
  return Math.round(width);
}

export function estimateSerpTitlePixels(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 0;
  const ctx = getMeasureContext();
  if (ctx) {
    const measured = Math.round(ctx.measureText(clean).width);
    if (measured > 0) return measured;
  }
  return estimateFallbackPixels(clean);
}

function formatPixelHintText(px, hasCustom, isWarn) {
  if (!hasCustom) {
    return px > 0 ? `Bawaan sistem: ${px} px (idealnya maks ${SERP_TITLE_WARN_PX} px)` : `Lebar SERP disarankan maks ${SERP_TITLE_WARN_PX} px`;
  }
  return isWarn ? `Terlalu lebar: ${px} / ${SERP_TITLE_WARN_PX} px (berisiko terpotong)` : `Lebar judul: ${px} / ${SERP_TITLE_WARN_PX} px`;
}

export function updateTitlePixelWarning(field, effectiveTitle) {
  const targetId = field?.getAttribute('data-seo-px-target');
  const pxEl = targetId ? document.getElementById(targetId) : null;
  if (!pxEl) return 0;
  const hasCustom = field.value.trim().length > 0;
  const px = estimateSerpTitlePixels(effectiveTitle !== undefined ? effectiveTitle : field.value);
  const isWarn = hasCustom && px > SERP_TITLE_WARN_PX;
  pxEl.classList.toggle('stg-seo-audit-px--warn', isWarn);
  pxEl.textContent = formatPixelHintText(px, hasCustom, isWarn);
  return px;
}

export function updateSeoFieldCounter(field) {
  const targetId = field.getAttribute('data-seo-counter-target');
  const maxLen = parseInt(field.getAttribute('data-seo-max'), 10) || 70;
  const badge = targetId ? document.getElementById(targetId) : null;
  if (!badge) return;
  const len = field.value.length;
  const warnAt = Math.floor(maxLen * 0.85);
  badge.textContent = `${len} / ${maxLen}`;
  badge.classList.toggle('stg-seo-count--warn', len >= warnAt && len <= maxLen);
  badge.classList.toggle('stg-seo-count--over', len > maxLen);
}

export function getSlotInputs(slot) {
  const map = {};
  if (!slot) return map;
  document.querySelectorAll(`[data-seo-slot="${slot}"][data-seo-field]`).forEach((el) => {
    map[el.getAttribute('data-seo-field')] = el;
  });
  return map;
}

function setNodeText(panel, selector, text) {
  const el = panel.querySelector(selector);
  if (el) el.textContent = text;
}

function readSourceValue(panel, attr) {
  const selector = panel.getAttribute(attr);
  if (!selector) return '';
  const el = document.querySelector(selector);
  return el ? el.value.trim() : '';
}

function resolvePreviewPath(panel, lang) {
  const prefix = panel.getAttribute('data-path-prefix') || '';
  const slugSelector = panel.getAttribute('data-source-slug');
  const slugEl = slugSelector ? document.querySelector(slugSelector) : null;
  if (prefix && slugEl) {
    const basePath = `${prefix}${slugEl.value.trim() || '<slug>'}`;
    return lang === 'en' ? `/en${basePath}` : basePath;
  }
  return panel.getAttribute(`data-path-${lang}`) || '/';
}

function readSourceFallback(panel, type, lang) {
  const val = readSourceValue(panel, `data-source-${type}-${lang}`);
  if (val || lang !== 'en') return val;
  return readSourceValue(panel, `data-source-${type}-id`);
}

function resolvePreviewTitle(panel, inputs, lang) {
  const custom = inputs[`title_${lang}`]?.value.trim() || '';
  if (custom) return custom;
  const sourceVal = readSourceFallback(panel, 'title', lang);
  if (sourceVal) return `${sourceVal}${panel.getAttribute('data-title-suffix') || ''}`;
  return panel.getAttribute(`data-default-title-${lang}`) || '';
}

function resolvePreviewDesc(panel, inputs, lang) {
  const custom = inputs[`desc_${lang}`]?.value.trim() || '';
  if (custom) return custom;
  return readSourceFallback(panel, 'desc', lang) || panel.getAttribute(`data-default-desc-${lang}`) || '';
}

function resolvePreviewOg(panel, inputs) {
  const custom = inputs.og_image?.value.trim() || '';
  if (custom) return custom;
  const ogSelector = panel.getAttribute('data-source-og');
  const ogSourceEl = ogSelector ? document.querySelector(ogSelector) : null;
  const sourceOg = ogSourceEl ? ogSourceEl.value.trim() : '';
  return sourceOg || panel.getAttribute('data-default-og') || DEFAULT_OG_FALLBACK;
}

export function resolveEffectivePreviewMeta(panel, inputs, lang = 'id') {
  const safeInputs = inputs || getSlotInputs(panel?.getAttribute('data-seo-preview-slot'));
  const customTitle = safeInputs[`title_${lang}`]?.value.trim() || '';
  const customDesc = safeInputs[`desc_${lang}`]?.value.trim() || '';
  return {
    title: resolvePreviewTitle(panel, safeInputs, lang),
    description: resolvePreviewDesc(panel, safeInputs, lang),
    ogImage: resolvePreviewOg(panel, safeInputs),
    path: resolvePreviewPath(panel, lang),
    usingDefaultTitle: !customTitle,
    usingDefaultDescription: !customDesc
  };
}

function syncTitlePixelHints(panel, inputs, lang, activeTitle) {
  if (inputs.title_id) {
    const titleId = lang === 'id' ? activeTitle : resolvePreviewTitle(panel, inputs, 'id');
    updateTitlePixelWarning(inputs.title_id, titleId);
  }
  if (inputs.title_en) {
    const titleEn = lang === 'en' ? activeTitle : resolvePreviewTitle(panel, inputs, 'en');
    updateTitlePixelWarning(inputs.title_en, titleEn);
  }
}

export function syncSlotPreview(panel) {
  if (!panel) return;
  const slot = panel.getAttribute('data-seo-preview-slot');
  const activeBtn = panel.querySelector('.stg-seo-lang-btn.is-active');
  const lang = activeBtn ? activeBtn.getAttribute('data-preview-lang') : 'id';
  const inputs = getSlotInputs(slot);
  const meta = resolveEffectivePreviewMeta(panel, inputs, lang);
  setNodeText(panel, '[data-preview-url]', `euodoo.co.id${meta.path === '/' ? '' : meta.path}`);
  setNodeText(panel, '[data-preview-title]', meta.title);
  setNodeText(panel, '[data-preview-desc]', meta.description);
  setNodeText(panel, '[data-preview-og-title]', meta.title);
  setNodeText(panel, '[data-preview-og-desc]', meta.description);
  const ogImgEl = panel.querySelector('[data-preview-og-img]');
  if (ogImgEl && meta.ogImage) ogImgEl.src = meta.ogImage;
  syncTitlePixelHints(panel, inputs, lang, meta.title);
}

function togglePreviewLang(panel, activeBtn) {
  panel.querySelectorAll('.stg-seo-lang-btn').forEach((btn) => {
    const isCurrent = btn === activeBtn;
    btn.classList.toggle('is-active', isCurrent);
    btn.setAttribute('aria-pressed', String(isCurrent));
  });
  syncSlotPreview(panel);
  const lang = activeBtn?.getAttribute('data-preview-lang') || 'id';
  const slot = panel.getAttribute('data-seo-preview-slot') || '';
  panel.dispatchEvent(new CustomEvent('seo-preview:lang-change', { bubbles: true, detail: { slot, lang } }));
}

export function bindPreviewSwitches(root = document) {
  root.querySelectorAll('[data-seo-preview-slot]').forEach((panel) => {
    panel.querySelectorAll('.stg-seo-lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => togglePreviewLang(panel, btn));
    });
    syncSlotPreview(panel);
  });
}

function notifySlotUpdate(slot, onSlotChange) {
  if (!slot) return;
  if (onSlotChange) onSlotChange(slot);
  syncSlotPreview(document.querySelector(`[data-seo-preview-slot="${slot}"]`));
}

export function initSeoCounters(options = {}) {
  const root = options.root || document;
  const onSlotChange = typeof options.onSlotChange === 'function' ? options.onSlotChange : null;
  const fields = [...root.querySelectorAll('[data-seo-counter-target]')];
  fields.forEach((field) => {
    updateSeoFieldCounter(field);
    if (field.hasAttribute('data-seo-px-target')) updateTitlePixelWarning(field);
    field.addEventListener('input', () => {
      field.classList.remove('is-invalid');
      field.removeAttribute('aria-invalid');
      updateSeoFieldCounter(field);
      notifySlotUpdate(field.getAttribute('data-seo-slot'), onSlotChange);
    });
  });
  root.querySelectorAll('input[data-seo-field="og_image"]').forEach((hidden) => {
    hidden.addEventListener('change', () => notifySlotUpdate(hidden.getAttribute('data-seo-slot'), onSlotChange));
  });
  return fields;
}

function dedupeSecondaryItems(raw) {
  const seen = new Set();
  const items = [];
  for (const part of String(raw || '').split(',')) {
    const item = part.replace(/\s+/g, ' ').trim();
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    items.push(item);
  }
  return items;
}

function resolveDefaultFieldMax(fieldType) {
  if (fieldType === 'focus_kw_id' || fieldType === 'focus_kw_en') return SEO_FOCUS_KW_MAX_LEN;
  if (fieldType === 'secondary_kw_id' || fieldType === 'secondary_kw_en') return SEO_SECONDARY_KW_MAX_LEN;
  return 70;
}

function getFieldValidationError(field) {
  const fieldType = field.getAttribute('data-seo-field') || '';
  const maxLen = parseInt(field.getAttribute('data-seo-max'), 10) || resolveDefaultFieldMax(fieldType);
  const trimmed = field.value.trim();
  if (trimmed.length > maxLen) {
    if (fieldType.startsWith('focus_kw_')) return `Focus Keyphrase maksimal ${maxLen} karakter.`;
    if (fieldType.startsWith('secondary_kw_')) return `Secondary Keywords maksimal ${maxLen} karakter.`;
    return `Maksimal ${maxLen} karakter.`;
  }
  if (fieldType.startsWith('secondary_kw_') && dedupeSecondaryItems(trimmed).length > SEO_SECONDARY_KW_MAX_ITEMS) {
    return `Secondary Keywords maksimal ${SEO_SECONDARY_KW_MAX_ITEMS} frasa kata kunci.`;
  }
  return '';
}

function showSeoValidationError(field, message, onInvalid) {
  if (typeof onInvalid === 'function') onInvalid(field);
  field.classList.add('is-invalid');
  field.setAttribute('aria-invalid', 'true');
  if (typeof field.scrollIntoView === 'function') field.scrollIntoView({ behavior: 'smooth', block: 'center' });
  field.focus();
  if (typeof window !== 'undefined' && typeof window.showAdminAlert === 'function') {
    window.showAdminAlert({ title: 'Validasi SEO', text: message, icon: 'warning' });
  }
  return false;
}

export function validateSeoFields(fields, options = {}) {
  const targetFields = fields || [...document.querySelectorAll('[data-seo-counter-target]')];
  for (const field of targetFields) {
    field.classList.remove('is-invalid');
    field.removeAttribute('aria-invalid');
    const errorMsg = getFieldValidationError(field);
    if (errorMsg) return showSeoValidationError(field, errorMsg, options.onInvalid);
  }
  return true;
}
