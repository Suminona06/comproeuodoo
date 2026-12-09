const DEFAULT_OG_FALLBACK = '/images/hero-factory-precision.webp';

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

export function syncSlotPreview(panel) {
  if (!panel) return;
  const slot = panel.getAttribute('data-seo-preview-slot');
  const activeBtn = panel.querySelector('.stg-seo-lang-btn.is-active');
  const lang = activeBtn ? activeBtn.getAttribute('data-preview-lang') : 'id';
  const inputs = getSlotInputs(slot);
  const rawPath = resolvePreviewPath(panel, lang);
  const titleVal = resolvePreviewTitle(panel, inputs, lang);
  const descVal = resolvePreviewDesc(panel, inputs, lang);
  const ogVal = resolvePreviewOg(panel, inputs);
  setNodeText(panel, '[data-preview-url]', `euodoo.co.id${rawPath === '/' ? '' : rawPath}`);
  setNodeText(panel, '[data-preview-title]', titleVal);
  setNodeText(panel, '[data-preview-desc]', descVal);
  setNodeText(panel, '[data-preview-og-title]', titleVal);
  setNodeText(panel, '[data-preview-og-desc]', descVal);
  const ogImgEl = panel.querySelector('[data-preview-og-img]');
  if (ogImgEl && ogVal) ogImgEl.src = ogVal;
}

function togglePreviewLang(panel, activeBtn) {
  panel.querySelectorAll('.stg-seo-lang-btn').forEach((btn) => {
    const isCurrent = btn === activeBtn;
    btn.classList.toggle('is-active', isCurrent);
    btn.setAttribute('aria-pressed', String(isCurrent));
  });
  syncSlotPreview(panel);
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

function showSeoValidationError(field, maxLen, onInvalid) {
  if (typeof onInvalid === 'function') onInvalid(field);
  field.classList.add('is-invalid');
  field.setAttribute('aria-invalid', 'true');
  if (typeof field.scrollIntoView === 'function') field.scrollIntoView({ behavior: 'smooth', block: 'center' });
  field.focus();
  if (typeof window.showAdminAlert === 'function') {
    window.showAdminAlert({ title: 'Validasi SEO', text: `Maksimal ${maxLen} karakter.`, icon: 'warning' });
  }
  return false;
}

export function validateSeoFields(fields, options = {}) {
  const targetFields = fields || [...document.querySelectorAll('[data-seo-counter-target]')];
  for (const field of targetFields) {
    field.classList.remove('is-invalid');
    field.removeAttribute('aria-invalid');
    const maxLen = parseInt(field.getAttribute('data-seo-max'), 10) || 70;
    if (field.value.trim().length > maxLen) return showSeoValidationError(field, maxLen, options.onInvalid);
  }
  return true;
}
