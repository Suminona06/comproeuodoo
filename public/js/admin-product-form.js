(function () {
  'use strict';

  const openPickerBtn = document.getElementById('btnOpenGalleryPicker');
  const galleryStrip = document.getElementById('prodGalleryStrip');
  const galleryInput = document.getElementById('gallery_images_input');
  const galleryLive = document.getElementById('prodGalleryLive');

  if (!openPickerBtn || !galleryStrip || !galleryInput) return;

  const DRAG_THRESHOLD = 6;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MSG_FALLBACKS = {
    'data-msg-drag-aria': ['Seret atau gunakan panah kiri/kanan untuk mengatur urutan foto {index}', 'Drag or use left/right arrow keys to reorder photo {index}'],
    'data-msg-moved-aria': ['Foto dipindahkan ke posisi {position} dari {total}', 'Photo moved to position {position} of {total}'],
    'data-msg-remove': ['Hapus foto', 'Remove photo']
  };
  let galleryItems = [];
  let dragState = null;

  function getMsg(attr) {
    const val = galleryStrip.getAttribute(attr);
    if (val) return val;
    const isEn = (document.documentElement.lang || 'id').toLowerCase().startsWith('en');
    return MSG_FALLBACKS[attr][isEn ? 1 : 0];
  }
  function parsePositiveInt(val) {
    const num = parseInt(val, 10);
    return Number.isInteger(num) && num > 0 ? num : null;
  }
  function normalizeObjectItem(raw) {
    const id = parsePositiveInt(raw.id);
    const url = String(raw.file_url || raw.url || '').trim();
    if (!url && !id) return null;
    return { id, url, name: String(raw.filename || raw.original_name || raw.name || 'Foto Galeri') };
  }
  function normalizeGalleryItem(raw) {
    if (!raw) return null;
    if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) return { id: raw, url: '', name: `Media #${raw}` };
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      return trimmed ? { id: null, url: trimmed, name: trimmed.split('/').pop() || 'Foto Galeri' } : null;
    }
    return normalizeObjectItem(raw);
  }
  function readInitialItems() {
    const domItems = [];
    galleryStrip.querySelectorAll('.prod-gallery-item').forEach((el) => {
      const img = el.querySelector('img');
      const item = normalizeGalleryItem({ id: el.getAttribute('data-id'), url: el.getAttribute('data-url') || (img ? img.getAttribute('src') : '') });
      if (item && item.url) domItems.push(item);
    });
    if (domItems.length > 0) return domItems;
    try {
      const parsed = JSON.parse(galleryInput.value || '[]');
      return Array.isArray(parsed) ? parsed.map(normalizeGalleryItem).filter((it) => it && it.url) : [];
    } catch { return []; }
  }
  function isDuplicateItem(items, candidate) {
    return items.some((it) => (it.id && candidate.id && it.id === candidate.id) || Boolean(it.url && candidate.url && it.url === candidate.url));
  }
  function syncHiddenInput(items) {
    galleryInput.value = JSON.stringify(items.map((it) => (it.id ? it.id : it.url)));
  }
  function createSvgEl(tag, attrs) {
    const el = typeof document.createElementNS === 'function' ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
  }

  function createDeleteIconSvg() {
    const svg = createSvgEl('svg', {
      class: 'prod-gallery-icon-del', width: '12', height: '12', viewBox: '0 0 24 24',
      fill: 'none', stroke: 'currentColor', 'stroke-width': '2.5',
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'
    });
    svg.appendChild(createSvgEl('line', { x1: '18', y1: '6', x2: '6', y2: '18' }));
    svg.appendChild(createSvgEl('line', { x1: '6', y1: '6', x2: '18', y2: '18' }));
    return svg;
  }

  function createDeleteBtn() {
    const label = getMsg('data-msg-remove');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'prod-gallery-btn-del';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.appendChild(createDeleteIconSvg());
    return btn;
  }

  function buildThumbBox(item, index) {
    const thumbBox = document.createElement('div');
    thumbBox.className = 'prod-gallery-thumb-box';
    const badge = document.createElement('span');
    badge.className = 'prod-gallery-order-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = String(index + 1);
    const img = document.createElement('img');
    img.src = item.url;
    img.alt = item.name || '';
    img.className = 'prod-gallery-thumb';
    img.width = 64;
    img.height = 64;
    img.loading = 'lazy';
    img.draggable = false;
    thumbBox.append(badge, img, createDeleteBtn());
    return thumbBox;
  }

  function buildGalleryCard(item, index) {
    const card = document.createElement('div');
    card.className = 'prod-gallery-item';
    card.tabIndex = 0;
    card.setAttribute('role', 'listitem');
    card.setAttribute('data-index', String(index));
    card.setAttribute('data-id', item.id ? String(item.id) : '');
    card.setAttribute('data-url', item.url);
    card.setAttribute('aria-label', getMsg('data-msg-drag-aria').replace('{index}', String(index + 1)));
    card.appendChild(buildThumbBox(item, index));
    return card;
  }

  galleryItems = readInitialItems();

  function getCardIndex(card) {
    if (!card) return -1;
    const idx = parseInt(card.getAttribute('data-index'), 10);
    return Number.isNaN(idx) || idx < 0 || idx >= galleryItems.length ? -1 : idx;
  }

  function announceMove(newIndex) {
    if (!galleryLive) return;
    galleryLive.textContent = getMsg('data-msg-moved-aria')
      .replace('{position}', String(newIndex + 1))
      .replace('{total}', String(galleryItems.length));
  }

  function renderGallery() {
    const fragment = document.createDocumentFragment();
    galleryItems.forEach((item, idx) => fragment.appendChild(buildGalleryCard(item, idx)));
    galleryStrip.replaceChildren(fragment);
    syncHiddenInput(galleryItems);
  }

  function reorderItem(fromIdx, toIdx, shouldFocus) {
    if (toIdx < 0 || toIdx >= galleryItems.length || fromIdx === toIdx) return;
    const [moved] = galleryItems.splice(fromIdx, 1);
    galleryItems.splice(toIdx, 0, moved);
    renderGallery();
    announceMove(toIdx);
    if (!shouldFocus) return;
    const cards = galleryStrip.querySelectorAll('.prod-gallery-item');
    if (cards[toIdx]) cards[toIdx].focus();
  }

  function clearDropTarget() {
    if (!dragState || !dragState.targetCard) return;
    dragState.targetCard.classList.remove('is-drop-target', 'is-drop-before', 'is-drop-after');
    dragState.targetCard = null;
  }

  function capturePointer(pointerId) {
    if (typeof galleryStrip.setPointerCapture !== 'function') return;
    try { galleryStrip.setPointerCapture(pointerId); } catch { /* synthetic event */ }
  }

  function releasePointer(pointerId) {
    if (typeof galleryStrip.releasePointerCapture !== 'function') return;
    try {
      if (typeof galleryStrip.hasPointerCapture !== 'function' || galleryStrip.hasPointerCapture(pointerId)) {
        galleryStrip.releasePointerCapture(pointerId);
      }
    } catch { /* synthetic event */ }
  }

  function cleanupDrag(pointerId) {
    if (!dragState) return;
    clearDropTarget();
    dragState.card.classList.remove('is-dragging');
    galleryStrip.classList.remove('is-sorting');
    releasePointer(pointerId);
    dragState = null;
  }

  function isDropAfter(targetCard, clientX, fromIdx, targetIdx) {
    const rect = targetCard.getBoundingClientRect();
    const mid = rect.left + rect.width / 2;
    return Math.abs(clientX - mid) < 1 ? targetIdx > fromIdx : clientX > mid;
  }

  function computeDropIndex(fromIdx, targetIdx, isAfter) {
    if (fromIdx < targetIdx) return isAfter ? targetIdx : targetIdx - 1;
    return isAfter ? targetIdx + 1 : targetIdx;
  }

  function updateDropTarget(clientX, clientY) {
    clearDropTarget();
    const el = document.elementFromPoint(clientX, clientY);
    const targetCard = el ? el.closest('.prod-gallery-item') : null;
    if (!targetCard || !galleryStrip.contains(targetCard) || targetCard === dragState.card) {
      dragState.dropIdx = -1;
      return;
    }
    const targetIdx = getCardIndex(targetCard);
    if (targetIdx < 0) return;
    const after = isDropAfter(targetCard, clientX, dragState.fromIdx, targetIdx);
    targetCard.classList.add('is-drop-target', after ? 'is-drop-after' : 'is-drop-before');
    dragState.targetCard = targetCard;
    dragState.dropIdx = computeDropIndex(dragState.fromIdx, targetIdx, after);
  }

  function handlePointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.prod-gallery-btn-del') || galleryItems.length < 2) return;
    const card = e.target.closest('.prod-gallery-item');
    const fromIdx = getCardIndex(card);
    if (fromIdx < 0) return;
    dragState = {
      pointerId: e.pointerId, fromIdx, startX: e.clientX, startY: e.clientY,
      active: false, card, targetCard: null, dropIdx: -1
    };
  }

  function handlePointerMove(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    if (!dragState.active) {
      if (Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) < DRAG_THRESHOLD) return;
      dragState.active = true;
      capturePointer(e.pointerId);
      dragState.card.classList.add('is-dragging');
      galleryStrip.classList.add('is-sorting');
    }
    updateDropTarget(e.clientX, e.clientY);
  }

  function handlePointerEnd(e, shouldCommit) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const { active, fromIdx, dropIdx } = dragState;
    cleanupDrag(e.pointerId);
    if (shouldCommit && active && dropIdx >= 0 && dropIdx !== fromIdx) {
      reorderItem(fromIdx, dropIdx, false);
    }
  }

  function getArrowDelta(key) {
    if (key === 'ArrowLeft' || key === 'ArrowUp') return -1;
    if (key === 'ArrowRight' || key === 'ArrowDown') return 1;
    return 0;
  }

  function handleKeyDown(e) {
    const delta = getArrowDelta(e.key);
    if (!delta || e.target.closest('.prod-gallery-btn-del')) return;
    const idx = getCardIndex(e.target.closest('.prod-gallery-item'));
    if (idx < 0) return;
    e.preventDefault();
    reorderItem(idx, idx + delta, true);
  }

  function handleStripClick(e) {
    if (dragState && dragState.active) return;
    if (!e.target.closest('.prod-gallery-btn-del')) return;
    const idx = getCardIndex(e.target.closest('.prod-gallery-item'));
    if (idx < 0) return;
    galleryItems.splice(idx, 1);
    renderGallery();
  }

  function handlePickerSelect(selectedList) {
    const list = Array.isArray(selectedList) ? selectedList : [selectedList];
    list.forEach((raw) => {
      const normalized = normalizeGalleryItem(raw);
      if (normalized && normalized.url && !isDuplicateItem(galleryItems, normalized)) {
        galleryItems.push(normalized);
      }
    });
    renderGallery();
  }

  galleryStrip.addEventListener('pointerdown', handlePointerDown);
  galleryStrip.addEventListener('pointermove', handlePointerMove);
  galleryStrip.addEventListener('pointerup', (e) => handlePointerEnd(e, true));
  galleryStrip.addEventListener('pointercancel', (e) => handlePointerEnd(e, false));
  galleryStrip.addEventListener('keydown', handleKeyDown);
  galleryStrip.addEventListener('click', handleStripClick);

  openPickerBtn.addEventListener('click', () => {
    if (typeof window.openMediaPicker !== 'function') return;
    window.openMediaPicker({ type: 'image', multiple: true, onSelect: handlePickerSelect });
  });

  const parentForm = galleryInput.closest('form');
  if (parentForm) parentForm.addEventListener('submit', () => syncHiddenInput(galleryItems));

  renderGallery();
})();
