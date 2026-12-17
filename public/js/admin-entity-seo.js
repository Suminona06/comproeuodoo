import {
  syncSlotPreview,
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

const TINYMCE_DEBOUNCE_MS = 450;
const SOURCE_ATTRS = [
  { attr: 'data-source-title-id', event: 'input' },
  { attr: 'data-source-title-en', event: 'input' },
  { attr: 'data-source-desc-id', event: 'input' },
  { attr: 'data-source-desc-en', event: 'input' },
  { attr: 'data-source-slug', event: 'input' },
  { attr: 'data-source-og', event: 'change' }
];
const tinyTimers = new WeakMap();
const boundEditors = new WeakSet();

function readTinyMceContent(editorId) {
  if (!editorId || typeof window === 'undefined' || !window.tinymce) return null;
  const editor = window.tinymce.get(editorId);
  return editor && typeof editor.getContent === 'function' ? editor.getContent() : null;
}

export function getEntityLiveContent(_panel, _lang, selector) {
  const textareaEl = selector ? document.querySelector(selector) : null;
  if (!textareaEl) return '';
  const tinyContent = readTinyMceContent(textareaEl.id);
  return tinyContent !== null ? tinyContent : textareaEl.value;
}

function bindSourceListeners(panel) {
  const onSync = () => syncSlotPreview(panel);
  SOURCE_ATTRS.forEach(({ attr, event }) => {
    const selector = panel.getAttribute(attr);
    const target = selector ? document.querySelector(selector) : null;
    if (target) target.addEventListener(event, onSync);
  });
}

function scheduleTinyAnalysis(panel) {
  clearTimeout(tinyTimers.get(panel));
  tinyTimers.set(panel, setTimeout(() => {
    triggerSlotAnalysis(panel, { getContent: getEntityLiveContent });
  }, TINYMCE_DEBOUNCE_MS));
}

function collectEditorPanelMap(panels) {
  const map = new Map();
  panels.forEach((panel) => {
    ['data-source-content-id', 'data-source-content-en'].forEach((attr) => {
      const selector = panel.getAttribute(attr);
      const el = selector ? document.querySelector(selector) : null;
      if (el && el.id) map.set(el.id, panel);
    });
  });
  return map;
}

function bindTinyMceListeners(panels) {
  if (typeof window === 'undefined' || !window.tinymce) return;
  const editorPanelMap = collectEditorPanelMap(panels);
  if (editorPanelMap.size === 0) return;

  const attachEditor = (editor) => {
    if (!editor || boundEditors.has(editor)) return;
    const panel = editorPanelMap.get(editor.id);
    if (!panel) return;
    boundEditors.add(editor);
    editor.on('input change keyup', () => scheduleTinyAnalysis(panel));
  };

  editorPanelMap.forEach((_, editorId) => attachEditor(window.tinymce.get(editorId)));
  if (typeof window.tinymce.on === 'function') {
    window.tinymce.on('AddEditor', (evt) => attachEditor(evt?.editor));
  }
}

function isFormBaseValid(form) {
  const validator = typeof window !== 'undefined' ? window.AdminFormValidation : null;
  if (!validator || typeof validator.validateForm !== 'function') return true;
  return validator.validateForm(form);
}

function syncTinyMceEditors() {
  if (typeof window !== 'undefined' && window.tinymce && typeof window.tinymce.triggerSave === 'function') {
    window.tinymce.triggerSave();
  }
}

function submitBypassingDupCheck(form) {
  form.dataset.seoDupConfirmed = '1';
  if (typeof form.requestSubmit === 'function') form.requestSubmit();
  else form.submit();
}

function activateFieldTab(field) {
  const pane = field.closest('.about-tab-pane');
  if (!pane || !pane.id || pane.classList.contains('active')) return;
  const tabBtn = document.querySelector(`.about-tab-btn[data-tab="${pane.id}"]`);
  if (tabBtn) tabBtn.click();
}

function syncPanelsInTab(pane, panels) {
  if (!pane) return;
  const matching = panels.filter((panel) => pane.contains(panel));
  if (matching.length === 0) return;
  syncTinyMceEditors();
  matching.forEach((panel) => {
    syncSlotPreview(panel);
    triggerSlotAnalysis(panel, { getContent: getEntityLiveContent });
  });
}

function bindTabSync(panels) {
  document.addEventListener('admin:tab-changed', (e) => {
    const pane = e.detail?.pane || (e.detail?.tabId ? document.getElementById(e.detail.tabId) : null);
    syncPanelsInTab(pane, panels);
  });
}

function bindEntitySeoSubmit(form, fields, panels) {
  let isChecking = false;
  const analyzerOpts = { getContent: getEntityLiveContent };
  form.addEventListener('submit', async (e) => {
    if (form.dataset.seoDupConfirmed === '1') {
      delete form.dataset.seoDupConfirmed;
      return;
    }
    if (!validateSeoFields(fields, { onInvalid: activateFieldTab })) { e.preventDefault(); e.stopPropagation(); return; }
    syncTinyMceEditors();
    if (!isFormBaseValid(form)) return;
    if (isChecking) { e.preventDefault(); e.stopPropagation(); return; }
    e.preventDefault();
    e.stopPropagation();
    isChecking = true;
    try {
      const proceed = await confirmSaveWithDuplicates(form, () => checkFormDuplicatesBeforeSubmit(panels, analyzerOpts));
      if (proceed && form.dataset.seoDupConfirmed !== '1') submitBypassingDupCheck(form);
    } finally {
      isChecking = false;
    }
  }, true);
}

function bootEntitySeo() {
  const panels = [...document.querySelectorAll('[data-seo-preview-slot]')];
  if (panels.length === 0) return;

  const fields = initSeoCounters();
  panels.forEach(bindSourceListeners);
  bindPreviewSwitches();
  initSeoAnalyzer({ getContent: getEntityLiveContent });
  bindTinyMceListeners(panels);
  bindTabSync(panels);

  const form = fields[0]?.closest('form') || panels[0].closest('form');
  if (form) bindEntitySeoSubmit(form, fields, panels);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootEntitySeo);
} else {
  bootEntitySeo();
}
