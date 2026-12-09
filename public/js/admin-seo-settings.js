import { failValidation } from './admin-settings-footer.js';

function updateSeoFieldCounter(field) {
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

function getSlotInputs(slot) {
  const map = {};
  document.querySelectorAll(`[data-seo-slot="${slot}"][data-seo-field]`).forEach((el) => {
    map[el.getAttribute('data-seo-field')] = el;
  });
  return map;
}

function updateSlotDot(slot) {
  const dot = document.querySelector(`[data-seo-dot="${slot}"]`);
  if (!dot) return;
  const inputs = Object.values(getSlotInputs(slot));
  const hasAny = inputs.some((el) => el.value.trim().length > 0);
  dot.classList.toggle('is-set', hasAny);
}

function readPreviewText(input, fallbackAttr, panel) {
  const custom = input ? input.value.trim() : '';
  return custom || panel.getAttribute(fallbackAttr) || '';
}

function setNodeText(panel, selector, text) {
  const el = panel.querySelector(selector);
  if (el) el.textContent = text;
}

function syncSlotPreview(panel) {
  if (!panel) return;
  const slot = panel.getAttribute('data-seo-preview-slot');
  const activeBtn = panel.querySelector('.stg-seo-lang-btn.is-active');
  const lang = activeBtn ? activeBtn.getAttribute('data-preview-lang') : 'id';
  const inputs = getSlotInputs(slot);

  const rawPath = panel.getAttribute(`data-path-${lang}`) || '/';
  const titleVal = readPreviewText(inputs[`title_${lang}`], `data-default-title-${lang}`, panel);
  const descVal = readPreviewText(inputs[`desc_${lang}`], `data-default-desc-${lang}`, panel);
  const ogVal = readPreviewText(inputs.og_image, 'data-default-og', panel);

  setNodeText(panel, '[data-preview-url]', `euodoo.co.id${rawPath === '/' ? '' : rawPath}`);
  setNodeText(panel, '[data-preview-title]', titleVal);
  setNodeText(panel, '[data-preview-desc]', descVal);
  setNodeText(panel, '[data-preview-og-title]', titleVal);
  setNodeText(panel, '[data-preview-og-desc]', descVal);

  const ogImgEl = panel.querySelector('[data-preview-og-img]');
  if (ogImgEl && ogVal) ogImgEl.src = ogVal;
}

function bindPreviewSwitches() {
  document.querySelectorAll('[data-seo-preview-slot]').forEach((panel) => {
    panel.querySelectorAll('.stg-seo-lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        panel.querySelectorAll('.stg-seo-lang-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
        syncSlotPreview(panel);
      });
    });
    syncSlotPreview(panel);
  });
}

function activateFieldTab(field) {
  const pane = field.closest('.about-tab-pane');
  if (!pane || !pane.id || pane.classList.contains('active')) return;
  const tabBtn = document.querySelector(`.about-tab-btn[data-tab="${pane.id}"]`);
  if (tabBtn) tabBtn.click();
}

export function initSeoPageCounters() {
  const fields = [...document.querySelectorAll('[data-seo-counter-target]')];
  fields.forEach((field) => {
    updateSeoFieldCounter(field);
    field.addEventListener('input', () => {
      field.classList.remove('is-invalid');
      updateSeoFieldCounter(field);
      const slot = field.getAttribute('data-seo-slot');
      if (!slot) return;
      updateSlotDot(slot);
      syncSlotPreview(document.querySelector(`[data-seo-preview-slot="${slot}"]`));
    });
  });

  document.querySelectorAll('input[data-seo-field="og_image"]').forEach((hidden) => {
    hidden.addEventListener('change', () => {
      const slot = hidden.getAttribute('data-seo-slot');
      if (!slot) return;
      updateSlotDot(slot);
      syncSlotPreview(document.querySelector(`[data-seo-preview-slot="${slot}"]`));
    });
  });
  return fields;
}

export function validateSeoPageFields(fields) {
  const targetFields = fields || [...document.querySelectorAll('[data-seo-counter-target]')];
  for (const field of targetFields) {
    field.classList.remove('is-invalid');
    const maxLen = parseInt(field.getAttribute('data-seo-max'), 10) || 70;
    if (field.value.trim().length > maxLen) {
      activateFieldTab(field);
      return failValidation(
        field,
        'Validasi SEO',
        `Maksimal ${maxLen} karakter.`
      );
    }
  }
  return true;
}

function bootAdminSeoSettings() {
  const fields = initSeoPageCounters();
  bindPreviewSwitches();
  const form = fields[0]?.closest('form');
  if (!form) return;

  form.addEventListener('submit', (e) => {
    if (!validateSeoPageFields(fields)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootAdminSeoSettings);
} else {
  bootAdminSeoSettings();
}
