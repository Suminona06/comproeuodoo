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

export function initSeoPageCounters() {
  const fields = [...document.querySelectorAll('[data-seo-counter-target]')];
  fields.forEach((field) => {
    updateSeoFieldCounter(field);
    field.addEventListener('input', () => {
      field.classList.remove('is-invalid');
      updateSeoFieldCounter(field);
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
      return failValidation(
        field,
        'Validasi SEO Halaman',
        `Teks SEO melebihi batas maksimal ${maxLen} karakter.`
      );
    }
  }
  return true;
}

function bootAdminSeoSettings() {
  const fields = initSeoPageCounters();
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
