(function () {
  'use strict';

  const container = document.getElementById('adminVariantsBuilder');
  const hiddenInput = document.getElementById('inputVariantsJson');
  const btnAddGroup = document.getElementById('btnAddVariantGroup');
  const btnBulkDeleteGroups = document.getElementById('btnBulkDeleteVariantGroups');
  const bulkGroupsLabelEl = document.querySelector('[data-var-bulk-groups-label]');
  const selectAllGroupsEl = document.querySelector('[data-var-bulk-select-all-groups]');
  const bulk = window.AdminEditorBulk;

  if (!container || !hiddenInput || !bulk) return;

  const MAX_GROUPS = 5;
  const MAX_OPTIONS = 20;
  const MAX_GROUP_LEN = 40;
  const MAX_OPT_LEN = 50;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const PRESETS = [
    { key: 'ukuran', label: 'Ukuran / Size', name_id: 'Ukuran', name_en: 'Size' },
    { key: 'warna', label: 'Warna / Color', name_id: 'Warna', name_en: 'Color' },
    { key: 'tipe', label: 'Tipe / Type', name_id: 'Tipe', name_en: 'Type' },
    { key: 'jenis', label: 'Jenis / Kind', name_id: 'Jenis', name_en: 'Kind' },
    { key: 'custom', label: 'Lainnya (Teks Bebas)', name_id: '', name_en: '' }
  ];

  const ICON_SPECS = {
    up: { cls: 'adm-order-icon-chevron', sw: '2.4', shapes: [['polyline', { points: '18 15 12 9 6 15' }]] },
    down: { cls: 'adm-order-icon-chevron', sw: '2.4', shapes: [['polyline', { points: '6 9 12 15 18 9' }]] },
    trash: {
      cls: 'adm-order-icon-trash',
      sw: '2',
      shapes: [
        ['polyline', { points: '3 6 5 6 21 6' }],
        ['path', { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' }],
        ['line', { x1: '10', y1: '11', x2: '10', y2: '17' }],
        ['line', { x1: '14', y1: '11', x2: '14', y2: '17' }]
      ]
    }
  };

  function readI18nAttr(name, fallback) {
    return container.getAttribute(`data-i18n-${name}`) || fallback;
  }

  const i18n = {
    selectGroup: readI18nAttr('select-group', 'Pilih grup variasi {index}'),
    selectAllOptions: readI18nAttr('select-all-options', 'Pilih semua opsi variasi dalam grup'),
    selectOption: readI18nAttr('select-option', 'Pilih opsi variasi {index}'),
    deleteGroups: readI18nAttr('delete-groups', 'Hapus Grup Terpilih ({count})'),
    deleteOptions: readI18nAttr('delete-options', 'Hapus Opsi Terpilih ({count})'),
    confirmGroupsTitle: readI18nAttr('confirm-groups-title', 'Hapus Grup Variasi Terpilih?'),
    confirmGroupsText: readI18nAttr('confirm-groups-text', '{count} grup variasi terpilih memiliki data teks yang akan ikut terhapus. Lanjutkan?'),
    confirmOptionsTitle: readI18nAttr('confirm-options-title', 'Hapus Opsi Variasi Terpilih?'),
    confirmOptionsText: readI18nAttr('confirm-options-text', '{count} opsi variasi terpilih memiliki data teks yang akan ikut terhapus. Lanjutkan?')
  };

  let uidCounter = 1;
  const groupSelection = bulk.createSelectionState();
  const optionSelections = new Map();

  function nextUid(prefix) {
    uidCounter += 1;
    return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
  }

  function formatIndex(template, index) {
    return String(template || '').replace(/\{index\}/g, String(index));
  }

  function hasOptionData(opt) {
    return Boolean((opt.label_id || '').trim() || (opt.label_en || '').trim());
  }

  function groupHasData(grp) {
    return grp.options.some(hasOptionData);
  }

  function getOptionSelection(groupId) {
    if (!optionSelections.has(groupId)) {
      optionSelections.set(groupId, bulk.createSelectionState());
    }
    return optionSelections.get(groupId);
  }

  function detectPresetKey(nameId, nameEn) {
    const nId = String(nameId || '').trim().toLowerCase();
    const nEn = String(nameEn || '').trim().toLowerCase();
    const found = PRESETS.find((p) => p.key !== 'custom' && p.name_id.toLowerCase() === nId && p.name_en.toLowerCase() === nEn);
    return found ? found.key : 'custom';
  }

  function pickFirstText(raw, keys) {
    for (const k of keys) {
      if (raw[k]) return String(raw[k]).trim().slice(0, MAX_OPT_LEN);
    }
    return '';
  }

  function normalizeInitialOption(raw, idx) {
    if (typeof raw === 'string') {
      const val = raw.trim().slice(0, MAX_OPT_LEN);
      return { id: `opt_${idx + 1}`, label_id: val, label_en: val };
    }
    if (!raw || typeof raw !== 'object') return { id: nextUid('opt'), label_id: '', label_en: '' };
    const lId = pickFirstText(raw, ['label_id', 'size_label', 'name_id']);
    const lEn = pickFirstText(raw, ['label_en', 'name_en']) || lId;
    return { id: String(raw.id || `opt_${idx + 1}`), label_id: lId, label_en: lEn };
  }

  function normalizeInitialGroup(g, idx) {
    const nameId = String(g.name_id || '').trim().slice(0, MAX_GROUP_LEN);
    const nameEn = String(g.name_en || nameId).trim().slice(0, MAX_GROUP_LEN);
    const opts = Array.isArray(g.options) ? g.options.slice(0, MAX_OPTIONS).map(normalizeInitialOption) : [];
    return {
      id: String(g.id || `grp_${idx + 1}`),
      preset: detectPresetKey(nameId, nameEn),
      name_id: nameId,
      name_en: nameEn,
      options: opts.length > 0 ? opts : [{ id: nextUid('opt'), label_id: '', label_en: '' }]
    };
  }

  function parseInitialGroups() {
    let raw;
    try {
      raw = JSON.parse(container.getAttribute('data-initial') || '[]');
    } catch {
      raw = [];
    }
    if (!Array.isArray(raw) || raw.length === 0) return [];
    const isGroupList = raw.some((item) => item && typeof item === 'object' && Array.isArray(item.options));
    if (!isGroupList) {
      const opts = raw.map(normalizeInitialOption).filter(hasOptionData).slice(0, MAX_OPTIONS);
      return opts.length === 0 ? [] : [{ id: 'grp_ukuran', preset: 'ukuran', name_id: 'Ukuran', name_en: 'Size', options: opts }];
    }
    return raw.slice(0, MAX_GROUPS).map(normalizeInitialGroup);
  }

  let groups = parseInitialGroups();

  function pruneAllSelections() {
    const validGroupIds = groups.map((g) => g.id);
    const validGroupSet = new Set(validGroupIds);
    groupSelection.prune(validGroupIds);
    Array.from(optionSelections.keys()).forEach((gid) => {
      if (!validGroupSet.has(gid)) optionSelections.delete(gid);
    });
    groups.forEach((grp) => {
      if (optionSelections.has(grp.id)) {
        optionSelections.get(grp.id).prune(grp.options.map((o) => o.id));
      }
    });
  }

  function syncJsonInput() {
    const clean = groups.slice(0, MAX_GROUPS).map((g, gIdx) => ({
      id: g.id || `grp_${gIdx + 1}`,
      name_id: String(g.name_id || '').trim().slice(0, MAX_GROUP_LEN),
      name_en: String(g.name_en || g.name_id || '').trim().slice(0, MAX_GROUP_LEN),
      options: (g.options || [])
        .slice(0, MAX_OPTIONS)
        .map((o, oIdx) => ({
          id: o.id || `opt_${oIdx + 1}`,
          label_id: String(o.label_id || '').trim().slice(0, MAX_OPT_LEN),
          label_en: String(o.label_en || o.label_id || '').trim().slice(0, MAX_OPT_LEN)
        }))
        .filter(hasOptionData)
    })).filter((g) => (g.name_id.length > 0 || g.name_en.length > 0) && g.options.length > 0);

    hiddenInput.value = JSON.stringify(clean);
    if (btnAddGroup) btnAddGroup.disabled = groups.length >= MAX_GROUPS;
  }

  function syncGroupBulkControls() {
    bulk.syncControls({
      selectAllEl: selectAllGroupsEl,
      deleteBtnEl: btnBulkDeleteGroups,
      labelEl: bulkGroupsLabelEl,
      labelTemplate: i18n.deleteGroups,
      validIds: groups.map((g) => g.id),
      state: groupSelection
    });
  }

  function syncGroupSelectionDom() {
    container.querySelectorAll('.adm-var-group').forEach((card) => {
      const gid = card.getAttribute('data-var-group-id');
      const selected = groupSelection.has(gid);
      const check = card.querySelector('[data-var-bulk-group-id]');
      card.classList.toggle('is-bulk-selected', selected);
      if (check) check.checked = selected;
    });
    syncGroupBulkControls();
  }

  function syncOptionBulkControls(grp, refs) {
    bulk.syncControls({
      selectAllEl: refs.selectAllEl,
      deleteBtnEl: refs.deleteBtnEl,
      labelEl: refs.labelEl,
      labelTemplate: i18n.deleteOptions,
      validIds: grp.options.map((o) => o.id),
      state: getOptionSelection(grp.id)
    });
  }

  function syncOptionSelectionDom(grp, optsWrap, refs) {
    const optState = getOptionSelection(grp.id);
    optsWrap.querySelectorAll('.adm-var-opt-row').forEach((row) => {
      const oid = row.getAttribute('data-var-opt-id');
      const selected = optState.has(oid);
      const check = row.querySelector('[data-var-bulk-opt-id]');
      row.classList.toggle('is-bulk-selected', selected);
      if (check) check.checked = selected;
    });
    syncOptionBulkControls(grp, refs);
  }

  function confirmRemoval(title, text, hasData, onConfirm) {
    if (!hasData) {
      onConfirm();
      return;
    }
    bulk.confirmBulkRemoval({ title, text, hasData: true }).then((confirmed) => {
      if (confirmed) onConfirm();
    });
  }

  function handleBulkDeleteGroups() {
    const selectedIds = new Set(groupSelection.getSelected());
    const targets = groups.filter((g) => selectedIds.has(g.id));
    if (targets.length === 0) return;
    const text = bulk.formatCount(i18n.confirmGroupsText, targets.length);
    confirmRemoval(i18n.confirmGroupsTitle, text, targets.some(groupHasData), () => {
      groups = groups.filter((g) => !selectedIds.has(g.id));
      selectedIds.forEach((id) => optionSelections.delete(id));
      groupSelection.clear();
      render();
    });
  }

  function handleBulkDeleteOptions(grp) {
    const optState = getOptionSelection(grp.id);
    const selectedIds = new Set(optState.getSelected());
    const targets = grp.options.filter((o) => selectedIds.has(o.id));
    if (targets.length === 0) return;
    const text = bulk.formatCount(i18n.confirmOptionsText, targets.length);
    confirmRemoval(i18n.confirmOptionsTitle, text, targets.some(hasOptionData), () => {
      grp.options = grp.options.filter((o) => !selectedIds.has(o.id));
      if (grp.options.length === 0) grp.options.push({ id: nextUid('opt'), label_id: '', label_en: '' });
      optState.clear();
      render();
    });
  }

  function createSvgIcon(name, classOverride) {
    const spec = ICON_SPECS[name];
    const svg = document.createElementNS(SVG_NS, 'svg');
    const cls = classOverride || spec.cls;
    Object.entries({ class: cls, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': spec.sw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })
      .forEach(([k, v]) => svg.setAttribute(k, v));
    spec.shapes.forEach(([tag, attrs]) => {
      const node = document.createElementNS(SVG_NS, tag);
      Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
      svg.appendChild(node);
    });
    return svg;
  }

  function createIconBtn(className, label, content, disabled, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    if (ICON_SPECS[content]) {
      btn.dataset.orderAction = content;
      btn.appendChild(createSvgIcon(content));
    } else {
      btn.textContent = content;
    }
    btn.disabled = Boolean(disabled);
    btn.addEventListener('click', onClick);
    return btn;
  }

  function createTextInput(className, value, maxLen, placeholder, ariaLabel, readOnly, onInput) {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = className;
    input.value = value || '';
    input.maxLength = maxLen;
    input.placeholder = placeholder;
    input.setAttribute('aria-label', ariaLabel);
    input.readOnly = Boolean(readOnly);
    input.addEventListener('input', (e) => onInput(e.target.value));
    return input;
  }

  function createBulkCheckWrap(attrName, attrValue, ariaLabel, checked, onChange) {
    const wrap = document.createElement('label');
    wrap.className = 'adm-var-bulk-check-wrap';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'adm-bulk-check';
    input.setAttribute(attrName, attrValue);
    input.setAttribute('aria-label', ariaLabel);
    input.checked = Boolean(checked);
    input.addEventListener('change', (e) => onChange(e.target.checked));
    wrap.appendChild(input);
    return wrap;
  }

  function focusMovedControl(gIdx, oIdx, dir) {
    const grp = container.querySelectorAll('.adm-var-group')[gIdx];
    const scope = grp && (oIdx === null ? grp.querySelector('.adm-var-group-actions') : grp.querySelectorAll('.adm-var-opt-actions')[oIdx]);
    if (!scope) return;
    const alt = dir === 'up' ? 'down' : 'up';
    const target = scope.querySelector(`[data-order-action="${dir}"]:not(:disabled)`)
      || scope.querySelector(`[data-order-action="${alt}"]:not(:disabled)`);
    target?.focus();
  }

  function moveArrayItem(arr, fromIdx, delta, gIdx, oIdx) {
    const toIdx = fromIdx + delta;
    if (toIdx < 0 || toIdx >= arr.length) return;
    [arr[fromIdx], arr[toIdx]] = [arr[toIdx], arr[fromIdx]];
    render();
    focusMovedControl(oIdx === null ? toIdx : gIdx, oIdx === null ? null : toIdx, delta < 0 ? 'up' : 'down');
  }

  function buildOptionRow(grp, opt, gIdx, oIdx, refs) {
    const optState = getOptionSelection(grp.id);
    const isSelected = optState.has(opt.id);
    const row = document.createElement('div');
    row.className = isSelected ? 'adm-var-opt-row adm-var-bulk-opt-row is-bulk-selected' : 'adm-var-opt-row adm-var-bulk-opt-row';
    row.setAttribute('data-var-opt-id', opt.id);

    row.appendChild(createBulkCheckWrap('data-var-bulk-opt-id', opt.id, formatIndex(i18n.selectOption, oIdx + 1), isSelected, (checked) => {
      row.classList.toggle('is-bulk-selected', optState.toggle(opt.id, checked));
      syncOptionBulkControls(grp, refs);
    }));
    row.appendChild(createTextInput('form-input adm-var-opt-input', opt.label_id, MAX_OPT_LEN, 'Label Opsi (ID) - mis: Merah / Custom', 'Label Opsi Bahasa Indonesia', false, (val) => { opt.label_id = val; syncJsonInput(); }));
    row.appendChild(createTextInput('form-input adm-var-opt-input', opt.label_en, MAX_OPT_LEN, 'Option Label (EN) - e.g. Red / Custom', 'Option Label English', false, (val) => { opt.label_en = val; syncJsonInput(); }));

    const actions = document.createElement('div');
    actions.className = 'adm-var-opt-actions adm-order-actions';
    actions.appendChild(createIconBtn('adm-order-btn adm-order-btn--move adm-var-btn-move', 'Geser opsi naik', 'up', oIdx === 0, () => moveArrayItem(grp.options, oIdx, -1, gIdx, oIdx)));
    actions.appendChild(createIconBtn('adm-order-btn adm-order-btn--move adm-var-btn-move', 'Geser opsi turun', 'down', oIdx === grp.options.length - 1, () => moveArrayItem(grp.options, oIdx, 1, gIdx, oIdx)));
    actions.appendChild(createIconBtn('adm-order-btn adm-order-btn--delete adm-var-btn-del-opt', 'Hapus opsi', 'trash', false, () => {
      confirmRemoval('Hapus Opsi Varian?', `Opsi "${opt.label_id || opt.label_en}" akan dihapus.`, hasOptionData(opt), () => {
        grp.options.splice(oIdx, 1);
        if (grp.options.length === 0) grp.options.push({ id: nextUid('opt'), label_id: '', label_en: '' });
        render();
      });
    }));
    row.appendChild(actions);
    return row;
  }

  function buildOptionSubbar(grp, gIdx, optsWrap) {
    const bar = document.createElement('div');
    bar.className = 'adm-var-bulk-subbar';

    const label = document.createElement('label');
    label.className = 'adm-var-bulk-select-label';
    const selectAllEl = document.createElement('input');
    selectAllEl.type = 'checkbox';
    selectAllEl.className = 'adm-bulk-check';
    selectAllEl.setAttribute('data-var-bulk-select-all-opts', grp.id);
    const groupTitle = grp.name_id || grp.name_en || String(gIdx + 1);
    selectAllEl.setAttribute('aria-label', `${i18n.selectAllOptions} (${groupTitle})`);
    const textEl = document.createElement('span');
    textEl.textContent = i18n.selectAllOptions;
    label.appendChild(selectAllEl);
    label.appendChild(textEl);

    const deleteBtnEl = document.createElement('button');
    deleteBtnEl.type = 'button';
    deleteBtnEl.className = 'adm-btn adm-btn-danger adm-bulk-delete-btn adm-var-bulk-btn adm-bulk-hidden';
    deleteBtnEl.setAttribute('data-var-bulk-del-opts', grp.id);
    deleteBtnEl.appendChild(createSvgIcon('trash', 'adm-btn-icon'));
    const labelEl = document.createElement('span');
    labelEl.textContent = bulk.formatCount(i18n.deleteOptions, 0);
    deleteBtnEl.appendChild(labelEl);

    const refs = { selectAllEl, deleteBtnEl, labelEl };
    selectAllEl.addEventListener('change', (e) => {
      getOptionSelection(grp.id).toggleAll(grp.options.map((o) => o.id), e.target.checked);
      syncOptionSelectionDom(grp, optsWrap, refs);
    });
    deleteBtnEl.addEventListener('click', () => handleBulkDeleteOptions(grp));

    bar.appendChild(label);
    bar.appendChild(deleteBtnEl);
    return { bar, refs };
  }

  function buildPresetSelect(grp) {
    const select = document.createElement('select');
    select.className = 'form-select adm-var-preset-select';
    select.setAttribute('data-eu-dropdown', 'outlined');
    select.setAttribute('data-eu-size', 'sm');
    select.setAttribute('aria-label', 'Pilih tipe grup varian');
    PRESETS.forEach((p) => {
      const optEl = document.createElement('option');
      optEl.value = p.key;
      optEl.textContent = p.label;
      if (p.key === grp.preset) optEl.selected = true;
      select.appendChild(optEl);
    });
    select.addEventListener('change', (e) => {
      grp.preset = e.target.value;
      const found = PRESETS.find((p) => p.key === grp.preset);
      if (found && found.key !== 'custom') {
        grp.name_id = found.name_id;
        grp.name_en = found.name_en;
      }
      render();
    });
    return select;
  }

  function buildGroupHeader(grp, gIdx, card) {
    const header = document.createElement('div');
    header.className = 'adm-var-group-header adm-var-bulk-group-header';
    const isSelected = groupSelection.has(grp.id);
    header.appendChild(createBulkCheckWrap('data-var-bulk-group-id', grp.id, formatIndex(i18n.selectGroup, gIdx + 1), isSelected, (checked) => {
      card.classList.toggle('is-bulk-selected', groupSelection.toggle(grp.id, checked));
      syncGroupBulkControls();
    }));

    const badge = document.createElement('span');
    badge.className = 'adm-var-group-badge';
    badge.textContent = `Grup #${gIdx + 1}`;
    header.appendChild(badge);
    header.appendChild(buildPresetSelect(grp));

    const isPreset = grp.preset !== 'custom';
    header.appendChild(createTextInput('form-input adm-var-gname-input', grp.name_id, MAX_GROUP_LEN, 'Nama Grup (ID)', 'Nama Grup Bahasa Indonesia', isPreset, (val) => { grp.name_id = val; syncJsonInput(); }));
    header.appendChild(createTextInput('form-input adm-var-gname-input', grp.name_en, MAX_GROUP_LEN, 'Group Name (EN)', 'Group Name English', isPreset, (val) => { grp.name_en = val; syncJsonInput(); }));

    const actions = document.createElement('div');
    actions.className = 'adm-var-group-actions adm-order-actions';
    actions.appendChild(createIconBtn('adm-order-btn adm-order-btn--move adm-var-btn-move', 'Geser grup naik', 'up', gIdx === 0, () => moveArrayItem(groups, gIdx, -1, gIdx, null)));
    actions.appendChild(createIconBtn('adm-order-btn adm-order-btn--move adm-var-btn-move', 'Geser grup turun', 'down', gIdx === groups.length - 1, () => moveArrayItem(groups, gIdx, 1, gIdx, null)));
    actions.appendChild(createIconBtn('adm-order-btn adm-order-btn--delete adm-var-btn-del-group', 'Hapus grup varian', 'trash', false, () => {
      confirmRemoval('Hapus Grup Varian?', `Grup "${grp.name_id || grp.name_en || gIdx + 1}" beserta seluruh opsinya akan dihapus.`, groupHasData(grp), () => {
        groups.splice(gIdx, 1);
        optionSelections.delete(grp.id);
        render();
      });
    }));
    header.appendChild(actions);
    return header;
  }

  function buildGroupCard(grp, gIdx) {
    const card = document.createElement('div');
    card.className = groupSelection.has(grp.id) ? 'adm-var-group is-bulk-selected' : 'adm-var-group';
    card.setAttribute('data-var-group-id', grp.id);
    card.appendChild(buildGroupHeader(grp, gIdx, card));

    const optsWrap = document.createElement('div');
    optsWrap.className = 'adm-var-options';
    const subbar = buildOptionSubbar(grp, gIdx, optsWrap);
    grp.options.forEach((opt, oIdx) => optsWrap.appendChild(buildOptionRow(grp, opt, gIdx, oIdx, subbar.refs)));
    card.appendChild(subbar.bar);
    card.appendChild(optsWrap);

    const footer = document.createElement('div');
    footer.className = 'adm-var-group-footer';
    footer.appendChild(createIconBtn('btn-add-row adm-var-btn-add-opt', 'Tambah opsi varian', '+ Tambah Opsi', grp.options.length >= MAX_OPTIONS, () => {
      if (grp.options.length >= MAX_OPTIONS) return;
      grp.options.push({ id: nextUid('opt'), label_id: '', label_en: '' });
      render();
    }));
    card.appendChild(footer);
    syncOptionBulkControls(grp, subbar.refs);
    return card;
  }

  function render() {
    pruneAllSelections();
    const frag = document.createDocumentFragment();
    if (groups.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'adm-var-empty';
      empty.textContent = 'Belum ada grup varian. Klik "Tambah Grup Varian" untuk menambahkan pilihan seperti Ukuran, Warna, Tipe, atau Jenis.';
      frag.appendChild(empty);
    } else {
      groups.forEach((grp, gIdx) => frag.appendChild(buildGroupCard(grp, gIdx)));
    }
    container.replaceChildren(frag);
    if (window.EuDropdown && typeof window.EuDropdown.init === 'function') {
      window.EuDropdown.init(container);
    }
    syncGroupBulkControls();
    syncJsonInput();
  }

  if (selectAllGroupsEl) {
    selectAllGroupsEl.addEventListener('change', (e) => {
      groupSelection.toggleAll(groups.map((g) => g.id), e.target.checked);
      syncGroupSelectionDom();
    });
  }

  if (btnBulkDeleteGroups) {
    btnBulkDeleteGroups.addEventListener('click', handleBulkDeleteGroups);
  }

  if (btnAddGroup) {
    btnAddGroup.addEventListener('click', () => {
      if (groups.length >= MAX_GROUPS) return;
      const usedPresets = new Set(groups.map((g) => g.preset));
      const nextPreset = PRESETS.find((p) => p.key !== 'custom' && !usedPresets.has(p.key)) || PRESETS[0];
      groups.push({ id: nextUid('grp'), preset: nextPreset.key, name_id: nextPreset.name_id, name_en: nextPreset.name_en, options: [{ id: nextUid('opt'), label_id: '', label_en: '' }] });
      render();
    });
  }

  const form = hiddenInput.closest('form');
  if (form) form.addEventListener('submit', syncJsonInput);

  render();
})();
