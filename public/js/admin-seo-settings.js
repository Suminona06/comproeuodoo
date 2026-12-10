import {
  getSlotInputs,
  bindPreviewSwitches,
  initSeoCounters,
  validateSeoFields
} from './admin-seo-preview.js';
import {
  initSeoAnalyzer,
  triggerSlotAnalysis,
  checkFormDuplicatesBeforeSubmit,
  confirmSaveWithDuplicates
} from './admin-seo-analyzer.js';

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

function bindTabAnalysis(panels) {
  const panelByTabId = new Map();
  panels.forEach((panel) => {
    const pane = panel.closest('.about-tab-pane');
    if (pane && pane.id) panelByTabId.set(pane.id, panel);
  });
  document.querySelectorAll('.about-tabs-nav .about-tab-btn[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetPanel = panelByTabId.get(btn.getAttribute('data-tab'));
      if (targetPanel) triggerSlotAnalysis(targetPanel);
    });
  });
}

function isFormBaseValid(form) {
  const validator = typeof window !== 'undefined' ? window.AdminFormValidation : null;
  if (!validator || typeof validator.validateForm !== 'function') return true;
  return validator.validateForm(form);
}

function submitBypassingDupCheck(form) {
  form.dataset.seoDupConfirmed = '1';
  if (typeof form.requestSubmit === 'function') form.requestSubmit();
  else form.submit();
}

function bindSeoSettingsSubmit(form, fields, panels) {
  let isChecking = false;
  form.addEventListener('submit', async (e) => {
    if (form.dataset.seoDupConfirmed === '1') {
      delete form.dataset.seoDupConfirmed;
      return;
    }
    if (!validateSeoPageFields(fields)) { e.preventDefault(); e.stopPropagation(); return; }
    if (!isFormBaseValid(form)) return;
    if (isChecking) { e.preventDefault(); e.stopPropagation(); return; }
    e.preventDefault();
    e.stopPropagation();
    isChecking = true;
    try {
      const proceed = await confirmSaveWithDuplicates(form, () => checkFormDuplicatesBeforeSubmit(panels));
      if (proceed && form.dataset.seoDupConfirmed !== '1') submitBypassingDupCheck(form);
    } finally {
      isChecking = false;
    }
  }, true);
}

function bootAdminSeoSettings() {
  const fields = initSeoPageCounters();
  bindPreviewSwitches();
  const panels = initSeoAnalyzer();
  panels.forEach((panel) => updateSlotDot(panel.getAttribute('data-seo-preview-slot')));
  bindTabAnalysis(panels);

  const form = fields[0]?.closest('form') || panels[0]?.closest('form');
  if (form) bindSeoSettingsSubmit(form, fields, panels);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootAdminSeoSettings);
} else {
  bootAdminSeoSettings();
}
