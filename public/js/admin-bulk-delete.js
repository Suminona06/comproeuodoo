/**
 * admin-bulk-delete.js - Shared Bulk Select & Delete Controller
 * Event delegation on [data-bulk-table], CSP-safe, accessible, zero inline handlers.
 */
(function (window, document) {
  'use strict';

  const ROW_CHECKBOX_SEL = '[data-bulk-id]';
  const SELECT_ALL_SEL = '[data-bulk-select-all]';
  const SELECT_N_SEL = '[data-bulk-select-n]';
  const DELETE_BTN_SEL = '[data-bulk-delete-btn]';
  const BTN_LABEL_SEL = '[data-bulk-btn-label]';
  const refreshHandlers = new Map();
  const beforeDeleteHooks = new Map();

  function registerRefreshHandler(tableName, fn) {
    if (typeof tableName === 'string' && tableName && typeof fn === 'function') {
      refreshHandlers.set(tableName, fn);
    }
  }

  function registerBeforeDeleteHook(tableName, fn) {
    if (typeof tableName === 'string' && tableName && typeof fn === 'function') {
      beforeDeleteHooks.set(tableName, fn);
    }
  }

  function getItemElement(cb, container) {
    const itemSel = container ? container.getAttribute('data-bulk-item-selector') : '';
    return cb.closest(itemSel || 'tr');
  }

  function isItemVisible(item) {
    if (!item || item.hidden || item.style.display === 'none') return false;
    if (item.tagName === 'TR' && item.querySelector('td[colspan]')) return false;
    return true;
  }

  function getVisibleCheckboxes(container) {
    const checkboxes = Array.from(container.querySelectorAll(ROW_CHECKBOX_SEL));
    return checkboxes.filter((cb) => isItemVisible(getItemElement(cb, container)));
  }

  function getSelectedItems(container) {
    return getVisibleCheckboxes(container).filter((cb) => cb.checked);
  }

  function formatCountText(template, count) {
    return String(template || '').replace(/\{count\}/g, String(count));
  }

  function updateRowClasses(container) {
    container.querySelectorAll(ROW_CHECKBOX_SEL).forEach((cb) => {
      const item = getItemElement(cb, container);
      if (!item) return;
      const visible = isItemVisible(item);
      item.classList.toggle('is-bulk-selected', Boolean(visible && cb.checked));
    });
  }

  function updateHeaderCheckbox(container, visibleCheckboxes, selectedCount) {
    const selectAll = container.querySelector(SELECT_ALL_SEL);
    if (!selectAll) return;

    const totalVisible = visibleCheckboxes.length;
    selectAll.disabled = totalVisible === 0;
    selectAll.checked = totalVisible > 0 && selectedCount === totalVisible;
    selectAll.indeterminate = selectedCount > 0 && selectedCount < totalVisible;
  }

  function syncQuickSelectButtons(container, visibleCheckboxes, selectedCount) {
    container.querySelectorAll(SELECT_N_SEL).forEach((btn) => {
      const n = parseInt(btn.getAttribute('data-bulk-select-n') || '', 10);
      const totalVisible = visibleCheckboxes.length;
      btn.disabled = totalVisible === 0;
      const expected = Number.isInteger(n) && n > 0 ? Math.min(n, totalVisible) : 0;
      const isMatch = expected > 0
        && selectedCount === expected
        && visibleCheckboxes.slice(0, expected).every((cb) => cb.checked);
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
    });
  }

  function updateDeleteButton(container, selectedCount) {
    const btn = container.querySelector(DELETE_BTN_SEL);
    if (!btn) return;

    btn.classList.toggle('adm-bulk-hidden', selectedCount === 0);
    const template = btn.getAttribute('data-bulk-label-template') || '';
    const labelTarget = btn.querySelector(BTN_LABEL_SEL) || btn;
    if (template) {
      labelTarget.textContent = formatCountText(template, selectedCount);
    }
  }

  function sync(container) {
    if (!container) return;
    const visibleCheckboxes = getVisibleCheckboxes(container);
    const selectedCount = visibleCheckboxes.filter((cb) => cb.checked).length;

    updateRowClasses(container);
    updateHeaderCheckbox(container, visibleCheckboxes, selectedCount);
    syncQuickSelectButtons(container, visibleCheckboxes, selectedCount);
    updateDeleteButton(container, selectedCount);
  }

  function reset(container) {
    if (!container) return;
    container.querySelectorAll(ROW_CHECKBOX_SEL).forEach((cb) => {
      cb.checked = false;
    });
    const selectAll = container.querySelector(SELECT_ALL_SEL);
    if (selectAll) {
      selectAll.checked = false;
      selectAll.indeterminate = false;
    }
    sync(container);
  }

  function resetAllContainers() {
    document.querySelectorAll('[data-bulk-table]').forEach((container) => {
      reset(container);
    });
  }

  function buildConfirmOptions(container, btn, selected) {
    const count = selected.length;
    const relatedCount = selected.reduce((sum, cb) => {
      const val = parseInt(cb.getAttribute('data-bulk-related-count') || '0', 10);
      return sum + (Number.isFinite(val) && val > 0 ? val : 0);
    }, 0);

    const title = btn.getAttribute('data-bulk-confirm-title')
      || container.getAttribute('data-bulk-confirm-title')
      || 'Hapus Data Terpilih?';
    const baseText = formatCountText(
      btn.getAttribute('data-bulk-confirm-text') || `Anda akan menghapus ${count} data terpilih.`,
      count
    );
    const relatedTemplate = btn.getAttribute('data-bulk-related-text') || '';
    const relatedText = relatedCount > 0 && relatedTemplate
      ? `\n${formatCountText(relatedTemplate, relatedCount)}`
      : '';

    return { title, text: `${baseText}${relatedText}`, isDanger: true };
  }

  function setButtonLoading(btn, loading) {
    btn.classList.toggle('is-loading', loading);
    btn.disabled = loading;
  }

  function refreshAfterDelete(container, data) {
    const mode = container.getAttribute('data-bulk-mode') || 'reload';
    if (mode !== 'fetch') {
      window.location.reload();
      return;
    }

    const tableName = container.getAttribute('data-bulk-table') || '';
    const handler = refreshHandlers.get(tableName);
    if (typeof handler === 'function') {
      handler(data, container);
      return;
    }
    if (tableName === 'products' && typeof window.reloadAdminProductsAfterBulkDelete === 'function') {
      window.reloadAdminProductsAfterBulkDelete(data, container);
      return;
    }
    window.location.reload();
  }

  function notifyToast(type, message) {
    if (typeof window.adminToast === 'function') {
      window.adminToast(type, message);
    }
  }

  function extractSelectedIds(selected) {
    return selected
      .map((cb) => parseInt(cb.getAttribute('data-bulk-id') || '', 10))
      .filter((id) => Number.isInteger(id) && id > 0);
  }

  async function postBulkDeleteIds(endpoint, ids, failedMsg, extraBody) {
    const payload = extraBody && typeof extraBody === 'object' ? { ids, ...extraBody } : { ids };
    const res = await window.fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.message || failedMsg);
    }
    return data;
  }

  function getSuccessMessage(btn, data, count) {
    if (data && data.message) return data.message;
    const tpl = btn.getAttribute('data-bulk-success-text');
    return tpl ? formatCountText(tpl, count) : `${count} data berhasil dihapus.`;
  }

  function formatSkippedMessage(btn, data, deletedCount, skippedCount) {
    if (deletedCount === 0) {
      return { type: 'error', msg: btn.getAttribute('data-bulk-all-skipped-text') || data.message || 'Tidak ada data yang dihapus.' };
    }
    const tpl = btn.getAttribute('data-bulk-success-skipped-text');
    const msg = tpl
      ? tpl.replace(/\{deleted\}/g, String(deletedCount)).replace(/\{skipped\}/g, String(skippedCount))
      : getSuccessMessage(btn, data, deletedCount);
    return { type: 'success', msg };
  }

  function notifyBulkResult(btn, data, count) {
    const skippedCount = Array.isArray(data?.skippedIds) ? data.skippedIds.length : 0;
    const deletedCount = typeof data?.deletedCount === 'number' ? data.deletedCount : count;
    if (skippedCount > 0) {
      const result = formatSkippedMessage(btn, data || {}, deletedCount, skippedCount);
      notifyToast(result.type, result.msg);
      return;
    }
    notifyToast('success', getSuccessMessage(btn, data, deletedCount));
  }

  async function executeBulkDelete(container, btn, selected, extraBody) {
    const endpoint = container.getAttribute('data-bulk-endpoint');
    const ids = extractSelectedIds(selected);
    if (!endpoint || ids.length === 0) return;

    const failedMsg = btn.getAttribute('data-bulk-error-failed') || 'Gagal menghapus data terpilih.';
    setButtonLoading(btn, true);

    try {
      const data = await postBulkDeleteIds(endpoint, ids, failedMsg, extraBody);
      notifyBulkResult(btn, data, ids.length);
      reset(container);
      refreshAfterDelete(container, data);
    } catch (err) {
      notifyToast('error', (err && err.message) || failedMsg);
    } finally {
      setButtonLoading(btn, false);
    }
  }

  async function resolveDeleteConfirmation(container, btn, selected, ids) {
    const tableName = container.getAttribute('data-bulk-table') || '';
    const hook = beforeDeleteHooks.get(tableName);
    if (typeof hook === 'function') {
      const result = await hook({ container, btn, selected, ids });
      if (!result || typeof result !== 'object') return { confirmed: false, extraBody: null };
      return {
        confirmed: Boolean(result.confirmed),
        extraBody: result.extraBody && typeof result.extraBody === 'object' ? result.extraBody : null
      };
    }

    const confirmOpts = buildConfirmOptions(container, btn, selected);
    const confirmed = typeof window.showAdminConfirm === 'function'
      ? await window.showAdminConfirm(confirmOpts)
      : false;
    return { confirmed, extraBody: null };
  }

  async function handleBulkDeleteClick(btn) {
    if (btn.disabled || btn.classList.contains('is-loading')) return;
    const container = btn.closest('[data-bulk-table]');
    if (!container) return;

    const selected = getSelectedItems(container);
    if (selected.length === 0) {
      notifyToast('error', btn.getAttribute('data-bulk-error-empty') || 'Pilih minimal 1 data.');
      return;
    }

    const ids = extractSelectedIds(selected);
    setButtonLoading(btn, true);
    let decision;
    try {
      decision = await resolveDeleteConfirmation(container, btn, selected, ids);
    } finally {
      setButtonLoading(btn, false);
    }
    if (decision?.confirmed) await executeBulkDelete(container, btn, selected, decision.extraBody);
  }

  function handleSelectNClick(btn) {
    if (btn.disabled) return;
    const container = btn.closest('[data-bulk-table]');
    if (!container) return;
    const count = parseInt(btn.getAttribute('data-bulk-select-n') || '', 10);
    if (!Number.isInteger(count) || count <= 0) return;

    getVisibleCheckboxes(container).forEach((cb, idx) => {
      cb.checked = idx < count;
    });
    sync(container);
  }

  function handleSelectAllChange(selectAll) {
    const container = selectAll.closest('[data-bulk-table]');
    if (!container) return;

    const checked = Boolean(selectAll.checked);
    getVisibleCheckboxes(container).forEach((cb) => {
      cb.checked = checked;
    });
    sync(container);
  }

  function init() {
    document.querySelectorAll('[data-bulk-table]').forEach(sync);
    document.addEventListener('change', (e) => {
      const target = e.target;
      if (!target?.matches) return;
      if (target.matches(SELECT_ALL_SEL)) return handleSelectAllChange(target);
      if (target.matches(ROW_CHECKBOX_SEL)) sync(target.closest('[data-bulk-table]'));
    });
    document.addEventListener('click', (e) => {
      const selectNBtn = e.target?.closest?.(SELECT_N_SEL);
      if (selectNBtn) return handleSelectNClick(selectNBtn);
      const btn = e.target?.closest?.(DELETE_BTN_SEL);
      if (btn) handleBulkDeleteClick(btn);
    });
    ['admin:table-filtered', 'admin:products-loaded', 'admin:table-loaded', 'admin:media-loaded'].forEach((evt) => {
      document.addEventListener(evt, resetAllContainers);
    });
  }

  window.AdminBulkSelect = { reset, sync, registerRefreshHandler, registerBeforeDeleteHook };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}(window, document));
