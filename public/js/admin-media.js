/**
 * Media Library Admin Script
 * Handles YouTube preview, async tabs/search/pagination, bulk delete usage audit, and sequential multi-upload
 */

(function() {
  'use strict';

  const DEFAULT_PER_PAGE = 25;
  const ALLOWED_TYPES = new Set(['all', 'image', 'video', 'document', 'youtube']);
  const ALLOWED_PER_PAGE = new Set([10, 25, 50, 100]);

  const state = {
    type: 'all',
    search: '',
    page: 1,
    perPage: DEFAULT_PER_PAGE,
    searchTimer: null
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function extractYoutubeId(url) {
    if (!url) return null;
    const trimmed = url.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    const regExp = /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=|shorts\/)|youtu\.be\/)([^"&?/\s]{11})/;
    const match = trimmed.match(regExp);
    return (match && match[1].length === 11) ? match[1] : null;
  }

  function previewYoutube(url) {
    const wrap = document.getElementById('ytPreviewWrap');
    const iframe = document.getElementById('ytIframe');
    if (!wrap || !iframe) return;

    const ytId = extractYoutubeId(url);
    if (!ytId) {
      wrap.style.display = 'none';
      iframe.src = '';
      return;
    }

    iframe.src = 'https://www.youtube-nocookie.com/embed/' + ytId;
    wrap.style.display = 'block';
  }

  function initYoutubePreview() {
    const ytInput = document.getElementById('youtube_url');
    if (!ytInput) return;
    ytInput.addEventListener('input', (e) => previewYoutube(e.target.value));
    if (ytInput.value) previewYoutube(ytInput.value);
  }

  function normalizeType(rawType) {
    const val = String(rawType || '').trim().toLowerCase();
    return ALLOWED_TYPES.has(val) ? val : 'all';
  }

  function normalizePerPage(rawVal) {
    const parsed = parseInt(rawVal, 10);
    return ALLOWED_PER_PAGE.has(parsed) ? parsed : DEFAULT_PER_PAGE;
  }

  function readStateFromLocation() {
    const params = new URLSearchParams(window.location.search);
    const bar = document.getElementById('mediaPaginationBar');
    const activeTab = document.querySelector('#mediaFilterTabs .tab-btn.active');
    const searchInput = document.getElementById('mediaSearchInput');
    const domType = activeTab?.getAttribute('data-type') || 'all';
    const domSearch = searchInput?.value || '';
    const domPerPage = bar?.getAttribute('data-per-page') || DEFAULT_PER_PAGE;

    state.type = normalizeType(params.get('type') || domType);
    state.search = String(params.has('search') ? params.get('search') : domSearch).trim();
    const rawPage = parseInt(params.get('page'), 10);
    state.page = rawPage > 0 ? rawPage : 1;
    state.perPage = normalizePerPage(params.get('per_page') || domPerPage);
  }

  function buildMediaUrl(targetPage) {
    const params = new URLSearchParams();
    params.set('type', state.type);
    if (state.search) params.set('search', state.search);
    params.set('page', String(targetPage || state.page || 1));
    params.set('per_page', String(state.perPage || DEFAULT_PER_PAGE));
    return `/admin/media?${params.toString()}`;
  }

  function buildTabHref(typeKey) {
    const params = new URLSearchParams();
    params.set('type', typeKey);
    if (state.search) params.set('search', state.search);
    params.set('per_page', String(state.perPage || DEFAULT_PER_PAGE));
    return `/admin/media?${params.toString()}`;
  }

  function getActiveUrl() {
    return `${window.location.pathname}${window.location.search || `?type=${state.type}&page=${state.page}&per_page=${state.perPage}`}`;
  }

  function syncTabCounts(countsByType) {
    if (!countsByType || typeof countsByType !== 'object') return;
    Object.entries(countsByType).forEach(([key, count]) => {
      const badge = document.querySelector(`[data-media-count="${key}"]`);
      if (badge) badge.textContent = String(count);
    });
  }

  function syncMediaControlsUI(syncSearchValue) {
    document.querySelectorAll('#mediaFilterTabs .tab-btn').forEach((tab) => {
      const tabType = tab.getAttribute('data-type') || 'all';
      tab.classList.toggle('active', tabType === state.type);
      tab.setAttribute('href', buildTabHref(tabType));
    });

    const form = document.getElementById('mediaSearchForm');
    if (form) {
      const typeInput = form.querySelector('input[name="type"]');
      const perPageInput = form.querySelector('input[name="per_page"]');
      if (typeInput) typeInput.value = state.type;
      if (perPageInput) perPageInput.value = String(state.perPage);
    }

    const searchInput = document.getElementById('mediaSearchInput');
    if (searchInput && syncSearchValue) {
      searchInput.value = state.search;
    }
  }

  const paginationOptions = {
    containerSelector: '#mediaPaginationBar',
    scrollToSelector: '.table-card',
    getQueryParams: () => ({
      type: state.type,
      search: state.search || null
    }),
    onPageChange: ({ url, isPopState }) => {
      if (isPopState) {
        readStateFromLocation();
        syncMediaControlsUI(true);
      }
      loadMediaLibrary(url, { isPopState });
    }
  };

  function getLoadErrorMessage() {
    const body = document.querySelector('.adm-media-body');
    return (body && body.getAttribute('data-error-load-media')) || 'Gagal memuat media library.';
  }

  function rebindPaginationBar() {
    const newBar = document.getElementById('mediaPaginationBar');
    if (!newBar) return;
    if (window.EuDropdown && typeof window.EuDropdown.init === 'function') {
      window.EuDropdown.init(newBar);
    }
    if (window.EuPagination && typeof window.EuPagination.bind === 'function') {
      window.EuPagination.bind(newBar, paginationOptions);
    }
  }

  function syncStateFromResponse(data) {
    if (typeof data.currentType === 'string') state.type = normalizeType(data.currentType);
    if (typeof data.searchQuery === 'string') state.search = data.searchQuery;
    if (data.perPage) state.perPage = normalizePerPage(data.perPage);
    if (data.currentPage) state.page = Math.max(1, parseInt(data.currentPage, 10) || 1);
  }

  function applyMediaResponse(data, gridWrap) {
    syncStateFromResponse(data);
    if (data.totalCount > 0 && data.currentPage > data.totalPages) {
      state.page = Math.max(1, data.totalPages);
      const fallbackUrl = buildMediaUrl(state.page);
      window.EuPagination?.updateUrlState(fallbackUrl, true);
      loadMediaLibrary(fallbackUrl, { skipTailCheck: true });
      return;
    }

    if (gridWrap && typeof data.gridHtml === 'string') gridWrap.innerHTML = data.gridHtml;
    gridWrap?.classList.remove('is-loading');

    const pgnWrap = document.getElementById('mediaPaginationWrap');
    if (pgnWrap && typeof data.paginationHtml === 'string') {
      pgnWrap.innerHTML = data.paginationHtml;
      rebindPaginationBar();
    }
    syncTabCounts(data.countsByType);
    syncMediaControlsUI(false);
    document.dispatchEvent(new CustomEvent('admin:media-loaded', { detail: data }));
  }

  function loadMediaLibrary(url, opts = {}) {
    if (!window.EuPagination) {
      window.location.href = url;
      return;
    }
    const gridWrap = document.getElementById('mediaGridWrap');
    if (gridWrap) gridWrap.classList.add('is-loading');

    window.EuPagination.fetchPageData(
      url,
      (data) => {
        if (!data || !data.success) {
          if (gridWrap) gridWrap.classList.remove('is-loading');
          if (typeof window.adminToast === 'function') window.adminToast('error', getLoadErrorMessage());
          return;
        }
        if (opts.skipTailCheck && gridWrap) {
          gridWrap.classList.remove('is-loading');
        }
        applyMediaResponse(data, gridWrap);
      },
      () => {
        if (gridWrap) gridWrap.classList.remove('is-loading');
        if (typeof window.adminToast === 'function') {
          window.adminToast('error', getLoadErrorMessage());
        }
      }
    );
  }

  function navigateWithState(targetPage) {
    state.page = targetPage;
    const nextUrl = buildMediaUrl(targetPage);
    if (window.EuPagination) window.EuPagination.updateUrlState(nextUrl);
    loadMediaLibrary(nextUrl);
  }

  function bindSearchEvents() {
    const searchForm = document.getElementById('mediaSearchForm');
    const searchInput = document.getElementById('mediaSearchInput');
    const triggerSearch = () => {
      state.search = searchInput ? searchInput.value.trim() : '';
      syncMediaControlsUI(false);
      navigateWithState(1);
    };
    searchForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      clearTimeout(state.searchTimer);
      triggerSearch();
    });
    searchInput?.addEventListener('input', () => {
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(triggerSearch, 350);
    });
  }

  function initAsyncFilters() {
    readStateFromLocation();
    syncMediaControlsUI(true);
    window.EuPagination?.init(paginationOptions);

    document.getElementById('mediaFilterTabs')?.addEventListener('click', (e) => {
      const link = e.target.closest('a.tab-btn');
      if (!link) return;
      e.preventDefault();
      const nextType = normalizeType(link.getAttribute('data-type'));
      if (nextType === state.type && state.page === 1) return;
      state.type = nextType;
      syncMediaControlsUI(false);
      navigateWithState(1);
    });
    bindSearchEvents();
  }

  function buildUsageWarningHtml(btn, data) {
    const inUseItems = Array.isArray(data.inUseItems) ? data.inUseItems : [];
    const introTpl = btn.getAttribute('data-bulk-usage-intro') || '{count} media masih digunakan:';
    const introText = introTpl.replace(/\{count\}/g, String(inUseItems.length));
    const footerText = btn.getAttribute('data-bulk-usage-footer') || '';

    const listItems = inUseItems.map((item) => {
      const usages = Array.isArray(item.usages) ? item.usages : [];
      const usageSummary = usages
        .map((u) => `${escapeHtml(u.source)}: ${escapeHtml(u.label)}`)
        .join(', ');
      return `<li><strong>${escapeHtml(item.filename)}</strong>${usageSummary ? ` &mdash; ${usageSummary}` : ''}</li>`;
    }).join('');

    const footerHtml = footerText ? `<p>${escapeHtml(footerText)}</p>` : '';
    return `<p>${escapeHtml(introText)}</p><ul>${listItems}</ul>${footerHtml}`;
  }

  function buildInUseSwalConfig(btn, data, hasSafe) {
    const safeCount = Number(data.safeCount) || 0;
    const forceLabel = btn.getAttribute('data-bulk-btn-force') || 'Paksa Hapus Semua';
    const unusedTpl = btn.getAttribute('data-bulk-btn-unused') || 'Hapus yang Tidak Terpakai Saja ({count})';
    const cancelLabel = (document.documentElement.lang || 'id').toLowerCase() === 'en' ? 'Cancel' : 'Batal';
    return {
      titleText: btn.getAttribute('data-bulk-usage-title') || 'Media Sedang Digunakan',
      html: buildUsageWarningHtml(btn, data),
      icon: 'warning',
      showCancelButton: true,
      showDenyButton: hasSafe,
      confirmButtonText: hasSafe ? unusedTpl.replace(/\{count\}/g, String(safeCount)) : forceLabel,
      denyButtonText: forceLabel,
      cancelButtonText: cancelLabel,
      reverseButtons: true,
      focusCancel: true,
      buttonsStyling: false,
      customClass: {
        popup: 'swal2-custom-popup',
        title: 'swal2-custom-title',
        htmlContainer: 'swal2-custom-html',
        confirmButton: hasSafe ? 'adm-btn adm-btn-primary' : 'adm-btn adm-btn-danger',
        denyButton: 'adm-btn adm-btn-danger',
        cancelButton: 'adm-btn adm-btn-neutral',
        actions: 'swal2-custom-actions'
      }
    };
  }

  async function showInUseDialog(btn, data) {
    if (typeof Swal === 'undefined') return { confirmed: false };
    const hasSafe = (Number(data.safeCount) || 0) > 0;
    const result = await Swal.fire(buildInUseSwalConfig(btn, data, hasSafe));
    if (hasSafe && result.isConfirmed) return { confirmed: true, extraBody: { skipInUse: true } };
    if (result.isDenied || (!hasSafe && result.isConfirmed)) return { confirmed: true, extraBody: { force: true } };
    return { confirmed: false };
  }

  function showBulkError(msg) {
    window.adminToast?.('error', msg);
    return { confirmed: false };
  }

  async function confirmSafeMediaDelete(btn, count) {
    if (typeof window.showAdminConfirm !== 'function') return { confirmed: false };
    const confirmTpl = btn.getAttribute('data-bulk-confirm-text') || 'Anda akan menghapus {count} media.';
    const confirmed = await window.showAdminConfirm({
      title: btn.getAttribute('data-bulk-confirm-title') || 'Hapus Data Terpilih?',
      text: confirmTpl.replace(/\{count\}/g, String(count)),
      isDanger: true
    });
    return { confirmed };
  }

  async function mediaBeforeDeleteHook({ btn, ids }) {
    const failedMsg = btn.getAttribute('data-bulk-error-failed') || 'Gagal memeriksa penggunaan media.';
    try {
      const res = await window.fetch('/admin/api/media/check-usage-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ ids })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) return showBulkError(data.message || failedMsg);
      return data.inUseCount > 0 ? showInUseDialog(btn, data) : confirmSafeMediaDelete(btn, ids.length);
    } catch (err) {
      return showBulkError(err?.message || failedMsg);
    }
  }

  function initBulkMediaHooks() {
    if (!document.querySelector('[data-bulk-table="media"]')) return;
    if (!window.AdminBulkSelect) return;

    if (typeof window.AdminBulkSelect.registerBeforeDeleteHook === 'function') {
      window.AdminBulkSelect.registerBeforeDeleteHook('media', mediaBeforeDeleteHook);
    }
    if (typeof window.AdminBulkSelect.registerRefreshHandler === 'function') {
      window.AdminBulkSelect.registerRefreshHandler('media', (data) => {
        if (data && data.countsByType) syncTabCounts(data.countsByType);
        loadMediaLibrary(getActiveUrl());
      });
    }
  }

  function closeUploadModalAndRefresh(form, fileInput, els, message) {
    if (typeof window.closeAdminModal === 'function') {
      window.closeAdminModal('uploadModal');
    } else {
      document.getElementById('uploadModal')?.classList.remove('open');
    }
    form.reset();
    if (fileInput) fileInput.value = '';
    els.progressWrap?.classList.add('adm-d-none');
    els.summaryEl?.classList.add('adm-d-none');
    if (els.queueEl) {
      els.queueEl.replaceChildren();
      els.queueEl.classList.add('adm-d-none');
    }
    if (message) window.adminToast?.('success', message);
    navigateWithState(1);
  }

  function resetUploadButton(form) {
    const btn = form.querySelector('button[type="submit"]');
    if (!btn) return;
    btn.classList.remove('is-loading');
    btn.disabled = false;
  }

  function bindPartialReload(getFlag, clearFlag) {
    const modal = document.getElementById('uploadModal');
    if (!modal) return;
    modal.addEventListener('click', (e) => {
      const isClose = e.target === modal || Boolean(e.target.closest('[data-modal-close="uploadModal"]'));
      if (getFlag() && isClose) {
        clearFlag();
        loadMediaLibrary(getActiveUrl());
      }
    });
  }

  function createProgressCallbacks(els, rows, en) {
    return {
      onFileStart: (idx, total, file) => {
        if (els.progressBar) els.progressBar.value = Math.round((idx / total) * 100);
        if (els.progressText) {
          els.progressText.textContent = en
            ? `Uploading ${idx + 1} of ${total}: ${file.name}`
            : `Mengunggah ${idx + 1} dari ${total}: ${file.name}`;
        }
        rows[idx].li.classList.add('is-uploading');
        rows[idx].statusEl.textContent = en ? 'Uploading...' : 'Mengunggah...';
      },
      onFileDone: (idx, total, entry) => {
        if (els.progressBar) els.progressBar.value = Math.round(((idx + 1) / total) * 100);
        rows[idx].li.classList.remove('is-uploading');
        rows[idx].li.classList.add(entry.ok ? 'is-success' : 'is-error');
        rows[idx].statusEl.textContent = entry.ok ? (en ? 'Uploaded' : 'Berhasil') : entry.message;
      }
    };
  }

  async function executeMultiUpload(form, fileInput, els, markPartial) {
    const files = Array.from(fileInput.files);
    const en = window.EuMediaUpload.isEnglish();

    if (els.progressWrap) els.progressWrap.classList.remove('adm-d-none');
    if (els.summaryEl) els.summaryEl.classList.add('adm-d-none');

    const rows = files.map((f) => window.EuMediaUpload.buildQueueRow(f, en));
    if (els.queueEl) {
      els.queueEl.replaceChildren(...rows.map((r) => r.li));
      els.queueEl.classList.remove('adm-d-none');
    }

    const summary = await window.EuMediaUpload.runUploadQueue(files, createProgressCallbacks(els, rows, en));
    resetUploadButton(form);
    window.EuMediaUpload.renderUploadSummary(els.summaryEl, summary, en);

    if (summary.failedCount === 0 && summary.successCount > 0) {
      const msg = en
        ? `${summary.successCount} media files uploaded.`
        : `${summary.successCount} berkas media berhasil diunggah.`;
      closeUploadModalAndRefresh(form, fileInput, els, msg);
      return;
    }
    if (summary.successCount > 0) markPartial();
  }

  function initMultiUploadForm() {
    const form = document.getElementById('mediaLibraryUploadForm');
    const fileInput = document.getElementById('file');
    if (!form || !fileInput) return;

    const els = {
      progressWrap: document.getElementById('mediaUploadProgress'),
      progressText: document.getElementById('mediaUploadProgressText'),
      progressBar: document.getElementById('mediaUploadProgressBar'),
      summaryEl: document.getElementById('mediaUploadSummary'),
      queueEl: document.getElementById('mediaUploadQueue')
    };
    let uploadedAnyOnPartial = false;
    bindPartialReload(
      () => uploadedAnyOnPartial,
      () => { uploadedAnyOnPartial = false; }
    );

    form.addEventListener('submit', async (e) => {
      if (!window.EuMediaUpload || !fileInput.files || fileInput.files.length === 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      await executeMultiUpload(form, fileInput, els, () => { uploadedAnyOnPartial = true; });
    });
  }

  function initMediaAdminPage() {
    initYoutubePreview();
    initAsyncFilters();
    initBulkMediaHooks();
    initMultiUploadForm();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMediaAdminPage);
  } else {
    initMediaAdminPage();
  }
})();
