/**
 * admin-editor-bulk.js - In-memory bulk selection helper for admin product editors.
 * Isolated from global database bulk delete listeners.
 */
(function (root) {
  'use strict';

  function normalizeId(id) {
    if (id === null || id === undefined) return '';
    return String(id).trim();
  }

  function toUniqueIds(validIds) {
    const result = new Set();
    if (!Array.isArray(validIds)) return result;
    validIds.forEach((raw) => {
      const id = normalizeId(raw);
      if (id) result.add(id);
    });
    return result;
  }

  function formatCount(template, count) {
    return String(template || '').replace(/\{count\}/g, String(count));
  }

  function setMembership(selected, id, force) {
    const key = normalizeId(id);
    if (!key) return false;
    const next = typeof force === 'boolean' ? force : !selected.has(key);
    if (next) selected.add(key);
    else selected.delete(key);
    return next;
  }

  function setAllMembership(selected, validIds, checked) {
    const shouldAdd = Boolean(checked);
    toUniqueIds(validIds).forEach((id) => {
      if (shouldAdd) selected.add(id);
      else selected.delete(id);
    });
    return selected.size;
  }

  function pruneMembership(selected, validIds) {
    const allowed = toUniqueIds(validIds);
    Array.from(selected).forEach((id) => {
      if (!allowed.has(id)) selected.delete(id);
    });
    return selected.size;
  }

  function computeTriState(selected, validIds) {
    const uniqueIds = toUniqueIds(validIds);
    const total = uniqueIds.size;
    let count = 0;
    uniqueIds.forEach((id) => {
      if (selected.has(id)) count += 1;
    });
    return {
      checked: total > 0 && count === total,
      indeterminate: count > 0 && count < total,
      disabled: total === 0,
      count
    };
  }

  function createSelectionState() {
    const selected = new Set();

    return {
      toggle(id, force) {
        return setMembership(selected, id, force);
      },
      toggleAll(validIds, checked) {
        return setAllMembership(selected, validIds, checked);
      },
      prune(validIds) {
        return pruneMembership(selected, validIds);
      },
      clear() {
        selected.clear();
      },
      size() {
        return selected.size;
      },
      has(id) {
        const key = normalizeId(id);
        return key ? selected.has(key) : false;
      },
      getSelected() {
        return Array.from(selected);
      },
      getTriState(validIds) {
        return computeTriState(selected, validIds);
      }
    };
  }

  function syncControls(options) {
    const cfg = options || {};
    const state = cfg.state;
    if (!state || typeof state.getTriState !== 'function') {
      return { checked: false, indeterminate: false, disabled: true, count: 0 };
    }

    const tri = state.getTriState(cfg.validIds);
    if (cfg.selectAllEl) {
      cfg.selectAllEl.checked = tri.checked;
      cfg.selectAllEl.indeterminate = tri.indeterminate;
      cfg.selectAllEl.disabled = tri.disabled;
    }

    if (cfg.deleteBtnEl) {
      cfg.deleteBtnEl.classList.toggle('adm-bulk-hidden', tri.count === 0);
      if (cfg.labelTemplate) {
        const labelTarget = cfg.labelEl || cfg.deleteBtnEl;
        labelTarget.textContent = formatCount(cfg.labelTemplate, tri.count);
      }
    }

    return tri;
  }

  function confirmBulkRemoval(options) {
    const cfg = options || {};
    if (!cfg.hasData) return Promise.resolve(true);

    const confirmFn = root && typeof root.showAdminConfirm === 'function'
      ? root.showAdminConfirm
      : null;
    if (!confirmFn) return Promise.resolve(false);

    return Promise.resolve(
      confirmFn({
        title: cfg.title,
        text: cfg.text,
        isDanger: true
      })
    ).then(Boolean);
  }

  function isTrackable(item) {
    return Boolean(item && (typeof item === 'object' || typeof item === 'function'));
  }

  function createUidRegistry(prefix) {
    const safePrefix = typeof prefix === 'string' && prefix.trim() ? prefix.trim() : 'row';
    const map = new WeakMap();
    let seq = 0;

    return {
      get(item) {
        if (!isTrackable(item)) return '';
        if (!map.has(item)) {
          seq += 1;
          map.set(item, `${safePrefix}_${seq}`);
        }
        return map.get(item);
      },
      has(item) {
        return isTrackable(item) && map.has(item);
      }
    };
  }

  const api = {
    createSelectionState,
    syncControls,
    confirmBulkRemoval,
    createUidRegistry,
    formatCount
  };

  root.AdminEditorBulk = api;
}(typeof window !== 'undefined' ? window : globalThis));
