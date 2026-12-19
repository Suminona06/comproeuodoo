import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const HELPER_PATH = path.join(ROOT_DIR, 'public/js/admin-editor-bulk.js');

function loadAdminEditorBulk(extraWindow = {}) {
  const source = fs.readFileSync(HELPER_PATH, 'utf8');
  const win = { ...extraWindow };
  const sandbox = { window: win, globalThis: win };
  vm.runInNewContext(source, sandbox, { filename: 'public/js/admin-editor-bulk.js' });
  return { api: win.AdminEditorBulk, win, source };
}

function createFakeClassList(initial = []) {
  const set = new Set(initial);
  return {
    toggle(cls, force) {
      const shouldAdd = typeof force === 'boolean' ? force : !set.has(cls);
      if (shouldAdd) set.add(cls);
      else set.delete(cls);
      return shouldAdd;
    },
    contains(cls) {
      return set.has(cls);
    }
  };
}

function toHostPlain(value) {
  return JSON.parse(JSON.stringify(value));
}

describe('AdminEditorBulk helper', () => {
  it('exposes the full public contract on window.AdminEditorBulk', () => {
    const { api } = loadAdminEditorBulk();
    assert.ok(api, 'window.AdminEditorBulk must be defined');
    assert.equal(typeof api.createSelectionState, 'function');
    assert.equal(typeof api.syncControls, 'function');
    assert.equal(typeof api.confirmBulkRemoval, 'function');
    assert.equal(typeof api.createUidRegistry, 'function');
    assert.equal(typeof api.formatCount, 'function');
  });

  it('toggles single items and supports explicit force boolean', () => {
    const { api } = loadAdminEditorBulk();
    const state = api.createSelectionState();

    assert.equal(state.toggle('grp_1'), true);
    assert.equal(state.has('grp_1'), true);
    assert.equal(state.size(), 1);

    assert.equal(state.toggle('grp_1', true), true);
    assert.equal(state.size(), 1);

    assert.equal(state.toggle('grp_1'), false);
    assert.equal(state.has('grp_1'), false);
    assert.equal(state.size(), 0);

    assert.equal(state.toggle(''), false);
    assert.equal(state.toggle(null), false);
    assert.equal(state.size(), 0);
  });

  it('handles select-all, deselect-all, and 3-state indeterminate accurately', () => {
    const { api } = loadAdminEditorBulk();
    const state = api.createSelectionState();
    const ids = ['row_1', 'row_2', 'row_3'];

    assert.deepEqual(toHostPlain(state.getTriState([])), {
      checked: false,
      indeterminate: false,
      disabled: true,
      count: 0
    });

    assert.deepEqual(toHostPlain(state.getTriState(ids)), {
      checked: false,
      indeterminate: false,
      disabled: false,
      count: 0
    });

    state.toggle('row_2', true);
    assert.deepEqual(toHostPlain(state.getTriState(ids)), {
      checked: false,
      indeterminate: true,
      disabled: false,
      count: 1
    });

    state.toggleAll(ids, true);
    assert.deepEqual(toHostPlain(state.getTriState([...ids, 'row_2'])), {
      checked: true,
      indeterminate: false,
      disabled: false,
      count: 3
    });

    state.toggleAll(ids, false);
    assert.deepEqual(toHostPlain(state.getTriState(ids)), {
      checked: false,
      indeterminate: false,
      disabled: false,
      count: 0
    });
  });

  it('persists selection across array reordering and prunes removed IDs', () => {
    const { api } = loadAdminEditorBulk();
    const state = api.createSelectionState();

    state.toggle('opt_a', true);
    state.toggle('opt_c', true);

    const reordered = ['opt_c', 'opt_b', 'opt_a'];
    assert.equal(state.has('opt_a'), true);
    assert.equal(state.has('opt_c'), true);
    assert.equal(state.has('opt_b'), false);
    assert.equal(state.getTriState(reordered).indeterminate, true);

    const afterDelete = ['opt_c', 'opt_b'];
    assert.equal(state.prune(afterDelete), 1);
    assert.deepEqual(toHostPlain(state.getSelected()), ['opt_c']);

    state.clear();
    assert.equal(state.size(), 0);
  });

  it('formats {count} placeholders and syncs DOM control states', () => {
    const { api } = loadAdminEditorBulk();
    const state = api.createSelectionState();
    const selectAllEl = { checked: false, indeterminate: false, disabled: false };
    const deleteBtnEl = { classList: createFakeClassList(['adm-bulk-hidden']), textContent: '' };
    const labelEl = { textContent: '' };

    assert.equal(api.formatCount('Hapus ({count}) dari {count}', 3), 'Hapus (3) dari 3');
    assert.equal(api.formatCount(null, 2), '');

    api.syncControls({
      selectAllEl,
      deleteBtnEl,
      labelEl,
      labelTemplate: 'Hapus Baris Terpilih ({count})',
      validIds: ['r1', 'r2'],
      state
    });
    assert.equal(selectAllEl.checked, false);
    assert.equal(selectAllEl.indeterminate, false);
    assert.equal(selectAllEl.disabled, false);
    assert.equal(deleteBtnEl.classList.contains('adm-bulk-hidden'), true);
    assert.equal(labelEl.textContent, 'Hapus Baris Terpilih (0)');

    state.toggle('r1', true);
    api.syncControls({
      selectAllEl,
      deleteBtnEl,
      labelEl,
      labelTemplate: 'Hapus Baris Terpilih ({count})',
      validIds: ['r1', 'r2'],
      state
    });
    assert.equal(selectAllEl.checked, false);
    assert.equal(selectAllEl.indeterminate, true);
    assert.equal(deleteBtnEl.classList.contains('adm-bulk-hidden'), false);
    assert.equal(labelEl.textContent, 'Hapus Baris Terpilih (1)');
  });

  it('confirms removal only when selected items contain text data', async () => {
    const calls = [];
    const { api } = loadAdminEditorBulk({
      async showAdminConfirm(opts) {
        calls.push(opts);
        return true;
      }
    });

    const skipResult = await api.confirmBulkRemoval({
      title: 'Hapus?',
      text: 'Kosong',
      hasData: false
    });
    assert.equal(skipResult, true);
    assert.equal(calls.length, 0);

    const confirmResult = await api.confirmBulkRemoval({
      title: 'Hapus Baris?',
      text: '2 baris berisi teks.',
      hasData: true
    });
    assert.equal(confirmResult, true);
    assert.deepEqual(toHostPlain(calls), [{
      title: 'Hapus Baris?',
      text: '2 baris berisi teks.',
      isDanger: true
    }]);

    const declined = loadAdminEditorBulk({
      async showAdminConfirm() {
        return false;
      }
    });
    assert.equal(await declined.api.confirmBulkRemoval({ title: 'T', text: 'X', hasData: true }), false);

    const noModal = loadAdminEditorBulk();
    assert.equal(await noModal.api.confirmBulkRemoval({ title: 'T', text: 'X', hasData: true }), false);
  });

  it('generates stable UIDs without polluting row keys or JSON output', () => {
    const { api } = loadAdminEditorBulk();
    const registry = api.createUidRegistry('size_row');
    const rowA = { col_1: 'SL-3040', col_2: '30 cm' };
    const rowB = { col_1: 'SL-4050', col_2: '40 cm' };

    const uidA1 = registry.get(rowA);
    const uidA2 = registry.get(rowA);
    const uidB = registry.get(rowB);

    assert.equal(uidA1, uidA2);
    assert.notEqual(uidA1, uidB);
    assert.equal(registry.has(rowA), true);
    assert.equal(registry.has({}), false);
    assert.equal(registry.get(null), '');
    assert.deepEqual(Object.keys(rowA), ['col_1', 'col_2']);
    assert.equal(JSON.stringify(rowA), '{"col_1":"SL-3040","col_2":"30 cm"}');
  });

  it('stays isolated from admin-bulk-delete.js attributes and innerHTML', () => {
    const { source } = loadAdminEditorBulk();
    assert.equal(source.includes('data-bulk-table'), false);
    assert.equal(source.includes('data-bulk-select-all'), false);
    assert.equal(source.includes('data-bulk-id'), false);
    assert.equal(source.includes('data-bulk-delete-btn'), false);
    assert.equal(source.includes('innerHTML'), false);
  });
});
