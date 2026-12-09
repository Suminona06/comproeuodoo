import {
  syncSlotPreview,
  bindPreviewSwitches,
  initSeoCounters,
  validateSeoFields
} from './admin-seo-preview.js';

const SOURCE_ATTRS = [
  { attr: 'data-source-title-id', event: 'input' },
  { attr: 'data-source-title-en', event: 'input' },
  { attr: 'data-source-desc-id', event: 'input' },
  { attr: 'data-source-desc-en', event: 'input' },
  { attr: 'data-source-slug', event: 'input' },
  { attr: 'data-source-og', event: 'change' }
];

function bindSourceListeners(panel) {
  const onSync = () => syncSlotPreview(panel);
  SOURCE_ATTRS.forEach(({ attr, event }) => {
    const selector = panel.getAttribute(attr);
    const target = selector ? document.querySelector(selector) : null;
    if (target) target.addEventListener(event, onSync);
  });
}

function bootEntitySeo() {
  const panels = [...document.querySelectorAll('[data-seo-preview-slot]')];
  if (panels.length === 0) return;

  const fields = initSeoCounters();
  panels.forEach(bindSourceListeners);
  bindPreviewSwitches();

  const form = fields[0]?.closest('form') || panels[0].closest('form');
  if (!form) return;

  form.addEventListener('submit', (e) => {
    if (!validateSeoFields(fields)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootEntitySeo);
} else {
  bootEntitySeo();
}
