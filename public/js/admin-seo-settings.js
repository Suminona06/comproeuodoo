import {
  getSlotInputs,
  bindPreviewSwitches,
  initSeoCounters,
  validateSeoFields
} from './admin-seo-preview.js';

function updateSlotDot(slot) {
  const dot = document.querySelector(`[data-seo-dot="${slot}"]`);
  if (!dot) return;
  const hasAny = Object.values(getSlotInputs(slot)).some((el) => el.value.trim().length > 0);
  dot.classList.toggle('is-set', hasAny);
}

function activateFieldTab(field) {
  const pane = field.closest('.about-tab-pane');
  if (!pane || !pane.id || pane.classList.contains('active')) return;
  const tabBtn = document.querySelector(`.about-tab-btn[data-tab="${pane.id}"]`);
  if (tabBtn) tabBtn.click();
}

export function initSeoPageCounters() {
  return initSeoCounters({ onSlotChange: updateSlotDot });
}

export function validateSeoPageFields(fields) {
  return validateSeoFields(fields, { onInvalid: activateFieldTab });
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
