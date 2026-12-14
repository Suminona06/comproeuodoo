import { getSlotInputs } from './admin-seo-preview.js';

const ANALYZE_ENDPOINT = '/admin/seo-analyzer/analyze';
const DUPLICATE_ENDPOINT = '/admin/seo-analyzer/check-duplicate';
const ANALYZE_DEBOUNCE_MS = 450;
const DUP_DEBOUNCE_MS = 500;
const SVG_NS = 'http://www.w3.org/2000/svg';

const GRADE_LABELS = Object.freeze({ idle: 'Menunggu analisis', poor: 'Perlu Perbaikan', ok: 'Cukup', good: 'Baik' });
const STATUS_LABELS = Object.freeze({ good: 'Baik', ok: 'Cukup', poor: 'Perlu Perbaikan' });
const CHECK_LABELS = Object.freeze({
  title_length: 'Panjang & Lebar Piksel Judul SEO', meta_desc_length: 'Panjang Deskripsi SEO', h1_presence: 'Keberadaan Heading H1',
  word_count: 'Jumlah Kata Konten', image_alt: 'Atribut Alt Gambar', focus_keyphrase: 'Focus Keyphrase Target',
  title_keyphrase: 'Focus Keyphrase di Judul SEO', meta_desc_keyphrase: 'Focus Keyphrase di Deskripsi SEO', h1_keyphrase: 'Focus Keyphrase di Heading H1',
  heading_keyphrase: 'Focus Keyphrase di Subjudul H2/H3', keyphrase_intro: 'Focus Keyphrase di Paragraf Pembuka', keyphrase_density: 'Kepadatan Kata Kunci',
  keyphrase_distribution: 'Sebaran Focus Keyphrase', image_keyphrase: 'Focus Keyphrase di Alt Gambar', secondary_keyphrases: 'Cakupan Secondary Keywords',
  internal_links: 'Tautan Internal', external_links: 'Tautan Eksternal',
  readability_sentence_length: 'Panjang Kalimat', readability_paragraph_length: 'Panjang Paragraf',
  readability_transition_words: 'Kata Transisi', readability_passive_voice: 'Kalimat Pasif',
  readability_consecutive_sentences: 'Variasi Awal Kalimat'
});
const TAB_METER_ARIA = Object.freeze({ seo: 'Skor analisis SEO', readability: 'Skor keterbacaan konten' });
const GLYPH_PATHS = Object.freeze({
  good: 'M13.2 4.3a1 1 0 0 1 .1 1.4l-6 6.8a1 1 0 0 1-1.46.04L2.7 9.4a1 1 0 1 1 1.4-1.42l2.37 2.34 5.3-6.02a1 1 0 0 1 1.42-.08z',
  ok: 'M8 2.2c.36 0 .7.2.88.52l5.45 9.6c.38.67-.1 1.5-.88 1.5H2.55c-.78 0-1.26-.83-.88-1.5l5.45-9.6A1 1 0 0 1 8 2.2zM7.3 6.1v3.7h1.4V6.1H7.3zm-.05 4.8v1.5h1.5v-1.5h-1.5z',
  poor: 'M4.22 4.22a.9.9 0 0 1 1.27 0L8 6.73l2.51-2.51a.9.9 0 1 1 1.27 1.27L9.27 8l2.51 2.51a.9.9 0 1 1-1.27 1.27L8 9.27l-2.51 2.51a.9.9 0 1 1-1.27-1.27L6.73 8 4.22 5.49a.9.9 0 0 1 0-1.27z'
});
const BADGE_PATHS = Object.freeze({
  idle: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm-.65 3.25h1.3v3.1l2.1 1.25-.66 1.12-2.74-1.64V5.25z',
  good: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm3.22 4.97-3.9 4.4a.75.75 0 0 1-1.09.03L4.28 8.95a.75.75 0 1 1 1.06-1.06l1.39 1.38 3.37-3.8a.75.75 0 1 1 1.12 1z',
  ok: GLYPH_PATHS.ok,
  poor: 'M5.3 1.75h5.4l3.55 3.55v5.4l-3.55 3.55H5.3L1.75 10.7V5.3L5.3 1.75zm.17 2.66L4.41 5.47 6.94 8 4.41 10.53l1.06 1.06L8 9.06l2.53 2.53 1.06-1.06L9.06 8l2.53-2.53-1.06-1.06L8 6.94 5.47 4.41z'
});
const SOURCE_ATTRS = ['data-source-title-id', 'data-source-title-en', 'data-source-desc-id', 'data-source-desc-en', 'data-source-content-id', 'data-source-content-en', 'data-source-slug', 'data-source-og'];
const SWAL_CLASSES = Object.freeze({ popup: 'swal2-custom-popup', title: 'swal2-custom-title', htmlContainer: 'swal2-custom-html', confirmButton: 'adm-btn adm-btn-primary', cancelButton: 'adm-btn adm-btn-neutral', actions: 'swal2-custom-actions' });
const panelStates = new WeakMap();

function getPanelState(panel) {
  if (!panelStates.has(panel)) {
    panelStates.set(panel, { analyzeTimer: null, dupTimer: null, analyzeController: null, dupController: null, scoreRaf: null, activeTab: 'seo', lastData: null, options: {} });
  }
  return panelStates.get(panel);
}

function getCsrfToken() {
  return document.querySelector('input[name="_csrf"]')?.value || document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
}

async function postJson(url, payload, signal) {
  const res = await fetch(url, {
    method: 'POST', credentials: 'same-origin', signal,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': getCsrfToken() },
    body: JSON.stringify(payload)
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.success === false) throw new Error(body?.error || 'Gagal memproses permintaan analisis SEO.');
  return body.data;
}

const getPanelLang = (panel) => (panel.querySelector('.stg-seo-lang-btn.is-active')?.getAttribute('data-preview-lang') === 'en' ? 'en' : 'id');
const readFieldVal = (inputs, key) => (inputs[key] ? inputs[key].value : '');
const mkEl = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

function readSelectorVal(panel, attr) {
  const el = panel.getAttribute(attr) ? document.querySelector(panel.getAttribute(attr)) : null;
  return el ? el.value : '';
}

function readFallbackSelector(panel, prefix, lang) {
  const primary = readSelectorVal(panel, `${prefix}-${lang}`);
  return primary.trim() || lang !== 'en' ? primary : readSelectorVal(panel, `${prefix}-id`);
}

function getTinyMceContent(id) {
  if (!id || typeof window.tinymce === 'undefined') return null;
  const ed = window.tinymce.get(id);
  return ed && typeof ed.getContent === 'function' ? ed.getContent() : null;
}

function readContentHtml(panel, lang, options) {
  const selector = panel.getAttribute(`data-source-content-${lang}`) || '';
  if (typeof options.getContent === 'function') return options.getContent(panel, lang, selector) || '';
  const el = selector ? document.querySelector(selector) : null;
  if (!el) return '';
  const tinyVal = getTinyMceContent(el.id);
  return tinyVal !== null ? tinyVal : el.value;
}

function collectDraftPages(lang) {
  const pagePanels = document.querySelectorAll('[data-seo-preview-slot][data-seo-source-type="page"]');
  if (pagePanels.length <= 1) return undefined;
  const drafts = {};
  pagePanels.forEach((p) => {
    const slot = p.getAttribute('data-seo-preview-slot');
    if (!slot) return;
    const inputs = getSlotInputs(slot);
    drafts[slot] = { title: readFieldVal(inputs, `title_${lang}`), focusKeyphrase: readFieldVal(inputs, `focus_kw_${lang}`) };
  });
  return drafts;
}

function resolveDraftPages(sourceType, lang, options) {
  if (typeof options.getDraftPages === 'function') return options.getDraftPages(lang);
  return sourceType === 'page' ? collectDraftPages(lang) : undefined;
}

function buildPayload(panel, lang, options, isDuplicate) {
  const slot = panel.getAttribute('data-seo-preview-slot') || '';
  const sourceType = panel.getAttribute('data-seo-source-type') || 'page';
  const inputs = getSlotInputs(slot);
  const base = {
    sourceType, slot: sourceType === 'page' ? slot : undefined, entityId: panel.getAttribute('data-seo-entity-id') || undefined,
    lang, title: readFieldVal(inputs, `title_${lang}`), focusKeyphrase: readFieldVal(inputs, `focus_kw_${lang}`),
    heading: readFallbackSelector(panel, 'data-source-title', lang)
  };
  if (isDuplicate) { base.draftPages = resolveDraftPages(sourceType, lang, options); return base; }
  return {
    ...base, description: readFieldVal(inputs, `desc_${lang}`), secondaryKeywords: readFieldVal(inputs, `secondary_kw_${lang}`),
    ogImage: readFieldVal(inputs, 'og_image'), shortDescription: readFallbackSelector(panel, 'data-source-desc', lang),
    rawHtml: sourceType === 'page' ? undefined : readContentHtml(panel, lang, options), coverImage: readSelectorVal(panel, 'data-source-og')
  };
}

function createStatusIcon(status, className, isBadge = false, size = 14) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const map = isBadge ? BADGE_PATHS : GLYPH_PATHS;
  const attrs = { class: className, width: size, height: size, viewBox: '0 0 16 16', fill: 'currentColor', 'aria-hidden': 'true' };
  Object.entries(attrs).forEach(([k, v]) => svg.setAttribute(k, String(v)));
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('fill-rule', 'evenodd');
  path.setAttribute('clip-rule', 'evenodd');
  path.setAttribute('d', map[status] || map.ok);
  svg.appendChild(path);
  return svg;
}

function updateTabBadge(root, tabKey, score, grade) {
  const badgeEl = root.querySelector(`[data-seo-audit-tab-badge="${tabKey}"]`);
  if (!badgeEl) return;
  const hasScore = typeof score === 'number' && Number.isFinite(score) && Boolean(GRADE_LABELS[grade]) && grade !== 'idle';
  const safeGrade = hasScore ? grade : 'idle';
  badgeEl.setAttribute('data-grade', safeGrade);
  badgeEl.querySelector('svg')?.replaceWith(createStatusIcon(safeGrade, 'stg-seo-audit-tab-badge-icon', true, 12));
  setSelText(root, `[data-seo-audit-tab-badge-text="${tabKey}"]`, hasScore ? String(Math.max(0, Math.min(100, Math.round(score)))) : '--');
}

function setGradeBadge(root, grade) {
  const gradeEl = root.querySelector('[data-seo-audit-grade]');
  const gradeText = root.querySelector('[data-seo-audit-grade-text]');
  if (!gradeEl) return;
  const safeGrade = GRADE_LABELS[grade] ? grade : 'idle';
  gradeEl.setAttribute('data-grade', safeGrade);
  gradeEl.querySelector('svg')?.replaceWith(createStatusIcon(safeGrade, 'stg-seo-audit-grade-icon', true));
  if (gradeText) gradeText.textContent = GRADE_LABELS[safeGrade];
}

const setSelText = (el, sel, txt) => { const n = el.querySelector(sel); if (n) n.textContent = txt; };

function setAuditState(root, state, message) {
  root.querySelector('[data-seo-audit-state]')?.setAttribute('data-state', state);
  setSelText(root, '[data-seo-audit-state-text]', message);
  const retryBtn = root.querySelector('[data-seo-audit-retry]');
  if (retryBtn) retryBtn.disabled = state === 'loading';
}

function updateCheckItemNode(li, check) {
  const status = STATUS_LABELS[check.status] ? check.status : 'ok';
  const prevStatus = li.dataset.checkStatus || '';
  li.className = `stg-seo-audit-item stg-seo-audit-item--${status}`;
  li.dataset.checkId = check.id || '';
  li.dataset.checkStatus = status;
  if (prevStatus && prevStatus !== status) {
    li.classList.add('stg-seo-audit-item--changed');
    setTimeout(() => li.classList.remove('stg-seo-audit-item--changed'), 450);
  }
  if (prevStatus !== status) li.querySelector('.stg-seo-audit-item-status')?.replaceChildren(createStatusIcon(status, 'stg-seo-audit-item-icon'));
  const labelKey = String(check.labelKey || '').replace('admin_seo_analyzer.check_', '');
  setSelText(li, '.stg-seo-audit-item-label', CHECK_LABELS[labelKey] || check.id || 'Pemeriksaan SEO');
  setSelText(li, '.stg-seo-audit-item-badge', STATUS_LABELS[status]);
  setSelText(li, '.stg-seo-audit-item-detail', check.detail || '');
  return li;
}

function createCheckItemNode(check) {
  const li = mkEl('li', 'stg-seo-audit-item');
  const iconWrap = mkEl('span', 'stg-seo-audit-item-status');
  iconWrap.setAttribute('aria-hidden', 'true');
  const body = mkEl('div', 'stg-seo-audit-item-body');
  const topRow = mkEl('div', 'stg-seo-audit-item-top');
  topRow.append(mkEl('strong', 'stg-seo-audit-item-label'), mkEl('span', 'stg-seo-audit-item-badge'));
  body.append(topRow, mkEl('span', 'stg-seo-audit-item-detail'));
  li.append(iconWrap, body);
  return updateCheckItemNode(li, check);
}

function syncCheckList(listEl, checks) {
  const items = Array.isArray(checks) ? checks : [];
  const existing = new Map([...listEl.children].filter((el) => el.dataset.checkId).map((el) => [el.dataset.checkId, el]));
  listEl.replaceChildren(...items.map((c) => (c.id && existing.has(c.id) ? updateCheckItemNode(existing.get(c.id), c) : createCheckItemNode(c))));
}

function resolveReadyStateSummary(result) {
  const eff = result.effectiveMeta || {};
  if (eff.usingDefaultTitle && eff.usingDefaultDescription) return 'Menggunakan judul & deskripsi bawaan sistem.';
  if (eff.usingDefaultTitle) return 'Menggunakan judul bawaan sistem.';
  if (eff.usingDefaultDescription) return 'Menggunakan deskripsi bawaan sistem.';
  const sum = result.summary;
  return sum ? `Ringkasan: ${sum.good} baik, ${sum.ok} cukup, ${sum.poor} perlu perbaikan.` : 'Analisis selesai.';
}

function resolveReadabilityStateSummary(readability) {
  if (!readability) return 'Analisis keterbacaan selesai.';
  if (readability.isShortContent) return 'Konten kurang dari 3 kalimat; beberapa pemeriksaan keterbacaan bersifat informatif.';
  const sum = readability.summary;
  return sum ? `Ringkasan keterbacaan: ${sum.good} baik, ${sum.ok} cukup, ${sum.poor} perlu perbaikan.` : 'Analisis keterbacaan selesai.';
}

function animateScoreText(state, scoreEl, targetScore) {
  const parsed = Number.parseInt(scoreEl.dataset.scoreVal || '', 10);
  const start = Number.isFinite(parsed) ? parsed : 0;
  scoreEl.dataset.scoreVal = String(targetScore);
  if (state.scoreRaf) cancelAnimationFrame(state.scoreRaf);
  const skip = start === targetScore || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || typeof requestAnimationFrame !== 'function';
  if (skip) { scoreEl.textContent = `${targetScore} / 100`; return; }
  scoreEl.classList.toggle('stg-seo-audit-score--up', targetScore > start && start > 0);
  const startTs = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - startTs) / 380);
    scoreEl.textContent = `${Math.round(start + ((targetScore - start) * (1 - ((1 - p) ** 3))))} / 100`;
    if (p < 1) { state.scoreRaf = requestAnimationFrame(step); return; }
    state.scoreRaf = null;
    setTimeout(() => scoreEl.classList.remove('stg-seo-audit-score--up'), 220);
  };
  state.scoreRaf = requestAnimationFrame(step);
}

function updateScoreMeter(panel, root, score, grade) {
  const scoreEl = root.querySelector('[data-seo-audit-score]');
  const meterEl = root.querySelector('[data-seo-audit-meter]');
  const fillEl = root.querySelector('[data-seo-audit-meter-fill]');
  if (scoreEl) animateScoreText(getPanelState(panel), scoreEl, score);
  if (meterEl) meterEl.setAttribute('aria-valuenow', String(score));
  if (fillEl) { fillEl.style.width = `${score}%`; fillEl.setAttribute('data-grade', grade || 'idle'); }
}

function syncActiveTabHeader(panel, root, data) {
  const activeTab = getPanelState(panel).activeTab;
  const isRead = activeTab === 'readability';
  const target = isRead ? (data.readability || {}) : data;
  const score = Math.max(0, Math.min(100, Number(target.score) || 0));
  const grade = target.grade || 'idle';
  root.querySelector('[data-seo-audit-meter]')?.setAttribute('aria-label', TAB_METER_ARIA[activeTab] || TAB_METER_ARIA.seo);
  updateScoreMeter(panel, root, score, grade);
  setGradeBadge(root, grade);
  setAuditState(root, 'ready', isRead ? resolveReadabilityStateSummary(data.readability) : resolveReadyStateSummary(data));
}

function setActiveTab(panel, tabName, { focus = false } = {}) {
  const root = panel.querySelector('[data-seo-audit-root]');
  if (!root) return;
  const state = getPanelState(panel);
  const nextTab = tabName === 'readability' ? 'readability' : 'seo';
  state.activeTab = nextTab;
  root.querySelectorAll('[data-seo-audit-tab]').forEach((btn) => {
    const active = btn.getAttribute('data-seo-audit-tab') === nextTab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
    btn.setAttribute('tabindex', active ? '0' : '-1');
    if (focus && active) btn.focus();
  });
  root.querySelectorAll('[data-seo-audit-tabpanel]').forEach((tp) => {
    tp.hidden = tp.getAttribute('data-seo-audit-tabpanel') !== nextTab;
  });
  root.querySelector('[data-seo-audit-meter]')?.setAttribute('aria-label', TAB_METER_ARIA[nextTab]);
  if (state.lastData && root.getAttribute('data-busy') !== '1') syncActiveTabHeader(panel, root, state.lastData);
}

function syncAuditCheckLists(root, data) {
  const seoList = root.querySelector('[data-seo-audit-list="seo"]') || root.querySelector('[data-seo-audit-list]');
  if (seoList) syncCheckList(seoList, data.checks);
  const readList = root.querySelector('[data-seo-audit-list="readability"]');
  if (readList) syncCheckList(readList, data.readability?.checks || []);
}

function renderAnalysisResult(panel, data) {
  const root = panel.querySelector('[data-seo-audit-root]');
  if (!root || !data) return;
  getPanelState(panel).lastData = data;
  root.removeAttribute('data-busy');
  updateTabBadge(root, 'seo', Number(data.score), data.grade);
  const read = data.readability;
  updateTabBadge(root, 'readability', read ? Number(read.score) : Number.NaN, read?.grade || 'idle');
  syncAuditCheckLists(root, data);
  syncActiveTabHeader(panel, root, data);
}

function findDuplicateBox(panel) {
  const slot = panel.getAttribute('data-seo-preview-slot');
  return panel.closest('.stg-seo-workspace')?.querySelector('[data-seo-dup-box]') || (slot ? document.querySelector(`[data-seo-dup-box][data-seo-slot="${slot}"]`) : null);
}

function formatConflictStatusTag(entityStatus) {
  if (entityStatus === 'draft') return ' [Draft]';
  if (entityStatus === 'inactive') return ' [Nonaktif]';
  return '';
}

function createConflictNode(conflict) {
  const li = mkEl('li', 'stg-seo-audit-dup-item');
  const fieldText = conflict.matchedField === 'focusKeyphrase' ? 'Focus Keyphrase sama' : 'Judul SEO sama';
  const statusTag = formatConflictStatusTag(conflict.entityStatus);
  li.appendChild(mkEl('span', '', `${fieldText}: ${conflict.label || '-'}${statusTag} (${conflict.publicPath || '/'})`));
  const url = conflict.adminEditUrl;
  if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) {
    const link = mkEl('a', 'stg-seo-audit-dup-link', 'Buka editor');
    Object.assign(link, { href: url, target: '_blank', rel: 'noopener noreferrer' });
    li.appendChild(link);
  }
  return li;
}

function renderDuplicateBanner(panel, data) {
  const box = findDuplicateBox(panel);
  if (!box) return;
  const conflicts = Array.isArray(data?.conflicts) ? data.conflicts : [];
  if (!data?.hasConflict || conflicts.length === 0) { box.replaceChildren(); box.classList.add('adm-d-none'); return; }
  const head = mkEl('div', 'stg-seo-audit-dup-head');
  head.append(createStatusIcon('ok', 'stg-seo-audit-dup-icon', true), mkEl('strong', '', 'Terdeteksi potensi duplikasi metadata SEO:'));
  const list = mkEl('ul', 'stg-seo-audit-dup-list');
  list.append(...conflicts.map(createConflictNode));
  box.replaceChildren(head, list);
  box.classList.remove('adm-d-none');
}

function swapController(state, key) {
  if (state[key]) state[key].abort();
  return (state[key] = new AbortController());
}
const loadingLabel = (root) => (root.querySelector('[data-seo-audit-list]')?.children.length ? 'Memperbarui analisis...' : 'Memproses analisis konten SEO...');

async function runAnalysis(panel) {
  const root = panel.querySelector('[data-seo-audit-root]');
  if (!root) return;
  const state = getPanelState(panel);
  const controller = swapController(state, 'analyzeController');
  root.setAttribute('data-busy', '1');
  setAuditState(root, 'loading', loadingLabel(root));
  try {
    const data = await postJson(ANALYZE_ENDPOINT, buildPayload(panel, getPanelLang(panel), state.options, false), controller.signal);
    if (state.analyzeController === controller) renderAnalysisResult(panel, data);
  } catch (err) {
    if (err.name === 'AbortError') return;
    state.lastData = null;
    root.removeAttribute('data-busy');
    setGradeBadge(root, 'idle');
    updateTabBadge(root, 'seo', Number.NaN, 'idle');
    updateTabBadge(root, 'readability', Number.NaN, 'idle');
    setAuditState(root, 'error', err.message || 'Gagal memuat analisis konten SEO. Silakan coba lagi.');
  }
}

async function runDuplicateCheck(panel) {
  const state = getPanelState(panel);
  const controller = swapController(state, 'dupController');
  try {
    const data = await postJson(DUPLICATE_ENDPOINT, buildPayload(panel, getPanelLang(panel), state.options, true), controller.signal);
    if (state.dupController === controller) renderDuplicateBanner(panel, data);
    return data;
  } catch (err) {
    if (err.name !== 'AbortError') renderDuplicateBanner(panel, { hasConflict: false, conflicts: [] });
    return { hasConflict: false, conflicts: [] };
  }
}

function resolveNextTabIndex(key, idx, total) {
  if (key === 'ArrowRight') return (idx + 1) % total;
  if (key === 'ArrowLeft') return (idx - 1 + total) % total;
  if (key === 'Home') return 0;
  return key === 'End' ? total - 1 : -1;
}

function bindAuditTabListeners(panel) {
  const tablist = panel.querySelector('[data-seo-audit-tablist]');
  if (!tablist) return;
  tablist.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-seo-audit-tab]');
    if (btn) setActiveTab(panel, btn.getAttribute('data-seo-audit-tab'));
  });
  tablist.addEventListener('keydown', (e) => {
    const target = e.target.closest('[data-seo-audit-tab]');
    const tabs = target ? [...tablist.querySelectorAll('[data-seo-audit-tab]')] : [];
    const nextIdx = tabs.length ? resolveNextTabIndex(e.key, tabs.indexOf(target), tabs.length) : -1;
    if (nextIdx === -1) return;
    e.preventDefault();
    setActiveTab(panel, tabs[nextIdx].getAttribute('data-seo-audit-tab'), { focus: true });
  });
}

function bindPanelListeners(panel) {
  const slot = panel.getAttribute('data-seo-preview-slot');
  if (!slot) return;
  const state = getPanelState(panel);
  const onInput = () => {
    clearTimeout(state.analyzeTimer); clearTimeout(state.dupTimer);
    state.analyzeTimer = setTimeout(() => runAnalysis(panel), ANALYZE_DEBOUNCE_MS);
    state.dupTimer = setTimeout(() => runDuplicateCheck(panel), DUP_DEBOUNCE_MS);
  };
  document.querySelectorAll(`[data-seo-slot="${slot}"][data-seo-field]`).forEach((el) => el.addEventListener(el.type === 'hidden' ? 'change' : 'input', onInput));
  SOURCE_ATTRS.forEach((attr) => {
    const el = panel.getAttribute(attr) ? document.querySelector(panel.getAttribute(attr)) : null;
    if (el) el.addEventListener(attr === 'data-source-og' ? 'change' : 'input', onInput);
  });
  panel.addEventListener('seo-preview:lang-change', () => triggerSlotAnalysis(panel));
  panel.querySelector('[data-seo-audit-retry]')?.addEventListener('click', () => triggerSlotAnalysis(panel));
  bindAuditTabListeners(panel);
}

export function triggerSlotAnalysis(panel, options) {
  if (!panel) return Promise.resolve();
  const state = getPanelState(panel);
  if (options && typeof options === 'object') state.options = { ...state.options, ...options };
  clearTimeout(state.analyzeTimer); clearTimeout(state.dupTimer);
  return Promise.all([runAnalysis(panel), runDuplicateCheck(panel)]);
}

export function initSeoAnalyzer(options = {}) {
  const panels = [...(options.root || document).querySelectorAll('[data-seo-preview-slot]')];
  panels.forEach((panel) => {
    getPanelState(panel).options = options;
    if (panel.dataset.seoAnalyzerBound !== '1') { panel.dataset.seoAnalyzerBound = '1'; bindPanelListeners(panel); }
    if (!panel.closest('.about-tab-pane:not(.active)')) triggerSlotAnalysis(panel);
  });
  return panels;
}

export async function checkFormDuplicatesBeforeSubmit(panels, options = {}) {
  const list = panels ? [...panels] : [...document.querySelectorAll('[data-seo-preview-slot]')];
  const tasks = list.flatMap((panel) => ['id', 'en'].map((lang) => postJson(DUPLICATE_ENDPOINT, buildPayload(panel, lang, { ...getPanelState(panel).options, ...options }, true)).then((res) => ({ panel, lang, res })).catch(() => ({ panel, lang, res: { hasConflict: false, conflicts: [] } }))));
  const results = await Promise.all(tasks);
  const seen = new Set();
  const conflicts = [];
  results.forEach(({ panel, lang, res }) => {
    if (lang === getPanelLang(panel)) renderDuplicateBanner(panel, res);
    (res?.conflicts || []).forEach((item) => {
      const key = `${item.sourceType}:${item.publicPath}:${item.matchedField}`;
      if (!seen.has(key)) { seen.add(key); conflicts.push(item); }
    });
  });
  return { hasConflict: conflicts.length > 0, conflicts };
}

function buildDuplicateModalConfig(conflicts) {
  const wrap = mkEl('div');
  const ul = mkEl('ul', 'stg-seo-audit-dup-list');
  conflicts.slice(0, 5).forEach((item) => ul.appendChild(createConflictNode(item)));
  wrap.append(mkEl('p', '', 'Judul SEO atau Focus Keyphrase sama dengan halaman publik lain. Anda tetap bisa menyimpan atau memperbaikinya terlebih dahulu.'), ul);
  return { title: 'Potensi Duplikasi SEO Terdeteksi', html: wrap, icon: 'warning', showCancelButton: true, confirmButtonText: 'Tetap Simpan', cancelButtonText: 'Perbaiki', reverseButtons: true, focusCancel: true, buttonsStyling: false, customClass: SWAL_CLASSES };
}

function extractModalConflicts(dupResult) {
  if (!dupResult || !dupResult.hasConflict) return null;
  return Array.isArray(dupResult.conflicts) && dupResult.conflicts.length > 0 ? dupResult.conflicts : null;
}

function buildPlainConfirmMessage(conflicts) {
  const lines = conflicts.slice(0, 5).map((item) => {
    const fieldText = item.matchedField === 'focusKeyphrase' ? 'Focus Keyphrase sama' : 'Judul SEO sama';
    return `- ${fieldText}: ${item.label || '-'}${formatConflictStatusTag(item.entityStatus)} (${item.publicPath || '/'})`;
  });
  return `Potensi Duplikasi SEO Terdeteksi:\n${lines.join('\n')}\n\nTetap simpan perubahan ini?`;
}

async function askDuplicateConfirmation(conflicts) {
  if (typeof Swal !== 'undefined' && typeof Swal.fire === 'function') {
    const swalRes = await Swal.fire(buildDuplicateModalConfig(conflicts));
    return Boolean(swalRes?.isConfirmed);
  }
  return typeof window.confirm === 'function' ? window.confirm(buildPlainConfirmMessage(conflicts)) : true;
}

export async function confirmSaveWithDuplicates(form, checkFn) {
  if (!form || form.dataset.seoDupConfirmed === '1' || typeof checkFn !== 'function') return true;
  const conflicts = extractModalConflicts(await checkFn().catch(() => null));
  if (!conflicts) return true;
  if (await askDuplicateConfirmation(conflicts)) { form.dataset.seoDupConfirmed = '1'; form.submit(); return true; }
  delete form.dataset.seoDupConfirmed;
  document.querySelector('[data-seo-dup-box]:not(.adm-d-none)')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return false;
}
