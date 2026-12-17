/**
 * Admin Panel Client Script - PT Euodoo CMS v2.0
 * Acuan: public/prototype-admin.html
 */

document.addEventListener('DOMContentLoaded', () => {
  // Desktop Collapsible Sidebar Controls
  const sidebarToggleBtn = document.getElementById('sidebarToggleBtn');

  function toggleSidebarCollapse() {
    if (window.innerWidth <= 900) {
      // Di mobile berperilaku sebagai drawer
      if (document.body.classList.contains('sidebar-open')) {
        closeSidebar();
      } else {
        openSidebar();
      }
      return;
    }

    const isCollapsed = document.body.classList.toggle('sidebar-collapsed');
    try {
      localStorage.setItem('admin_sidebar_collapsed', isCollapsed ? 'true' : 'false');
    } catch (e) {}
  }

  if (sidebarToggleBtn) {
    sidebarToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSidebarCollapse();
    });
  }

  // Keyboard shortcut Ctrl+B or Cmd+B to toggle sidebar
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        return;
      }
      e.preventDefault();
      toggleSidebarCollapse();
    }
  });

  // Mobile drawer controls
  const sidebar = document.querySelector('.app-sidebar');
  const toggleBtn = document.querySelector('.mobile-menu-toggle');
  const backdrop = document.querySelector('.admin-backdrop');

  function openSidebar() {
    document.body.classList.add('sidebar-open');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    document.body.classList.remove('sidebar-open');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (document.body.classList.contains('sidebar-open')) {
        closeSidebar();
      } else {
        openSidebar();
      }
    });
  }

  if (backdrop) {
    backdrop.addEventListener('click', closeSidebar);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (document.body.classList.contains('sidebar-open')) closeSidebar();
      closeAllModals();
    }
  });

  const tabButtons = document.querySelectorAll('.filter-tabs-wrap .tab-btn');
  const liveSearch = document.getElementById('liveSearchInput');
  const tableRows = document.querySelectorAll('.data-table tbody tr, .admin-table tbody tr');

  let currentFilter = 'all';
  let searchQuery = '';

  function filterRows() {
    tableRows.forEach(row => {
      if (row.querySelector('td[colspan]')) return;
      const rowStatus = row.getAttribute('data-status') || '';
      const text = row.textContent.toLowerCase();
      const matchFilter = (currentFilter === 'all' || !rowStatus || rowStatus === currentFilter);
      const matchSearch = (!searchQuery || text.includes(searchQuery));

      row.style.display = (matchFilter && matchSearch) ? '' : 'none';
    });
    document.dispatchEvent(new CustomEvent('admin:table-filtered'));
  }

  if (tabButtons.length > 0) {
    tabButtons.forEach(btn => {
      if (!btn.hasAttribute('data-filter')) return;
      btn.addEventListener('click', () => {
        tabButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.getAttribute('data-filter') || 'all';
        filterRows();
      });
    });
  }

  if (liveSearch) {
    liveSearch.addEventListener('input', (e) => {
      searchQuery = e.target.value.toLowerCase().trim();
      filterRows();
    });
  }

  // Modal backdrop click close
  document.querySelectorAll('.admin-modal-backdrop').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.classList.remove('open');
      }
    });
  });

  // Admin Shared Tabs Navigation (.about-tabs-nav)
  initAdminSharedTabs();

  // Budaya Kerja Ticket Admin Live Updates (Icon & Letter Preview)
  const tabTicketPane = document.getElementById('tab-ticket');
  if (tabTicketPane) {
    tabTicketPane.addEventListener('change', (e) => {
      const targetSelect = e.target.closest('select[data-preview-target]');
      if (!targetSelect) return;
      const targetId = targetSelect.dataset.previewTarget;
      const box = document.getElementById(targetId);
      const template = document.getElementById(`ticket-icon-${targetSelect.value}`);
      if (box && template) {
        box.replaceChildren(template.content.cloneNode(true));
      }
    });

    tabTicketPane.addEventListener('input', (e) => {
      const targetInput = e.target.closest('input[data-badge-target]');
      if (!targetInput) return;
      const targetId = targetInput.dataset.badgeTarget;
      const badge = document.getElementById(targetId);
      if (badge) {
        badge.textContent = targetInput.value.trim().charAt(0).toUpperCase();
      }
    });
  }

  // Custom File Upload Component Controller
  function initCustomFileUploads() {
    document.querySelectorAll('.custom-file-upload').forEach(wrapper => {
      if (wrapper.dataset.initialized === 'true') return;
      wrapper.dataset.initialized = 'true';

      const input = wrapper.querySelector('input[type="file"]');
      const dropzone = wrapper.querySelector('.file-upload-dropzone');
      const filenameEl = wrapper.querySelector('.file-upload-filename');
      const previewBox = wrapper.querySelector('.file-upload-preview');
      let previewImg = wrapper.querySelector('.file-upload-preview img');
      const placeholderIcon = wrapper.querySelector('.preview-placeholder-icon');
      const clearBtn = wrapper.querySelector('.file-upload-clear-btn');
      const initialPreview = wrapper.getAttribute('data-initial-preview') || '';
      const initialFilename = wrapper.getAttribute('data-initial-filename') || (initialPreview ? initialPreview.split('/').pop() : 'Belum ada berkas dipilih');

      function showPreviewImage(src) {
        if (!previewImg && previewBox) {
          previewImg = document.createElement('img');
          previewImg.alt = 'Pratinjau';
          previewBox.insertBefore(previewImg, previewBox.firstChild);
        }
        if (previewImg) {
          previewImg.src = src;
          previewImg.classList.remove('adm-d-none');
        }
        if (placeholderIcon) placeholderIcon.classList.add('adm-d-none');
      }

      function hidePreviewImage() {
        if (previewImg) {
          previewImg.remove();
          previewImg = null;
        }
        if (placeholderIcon) placeholderIcon.classList.remove('adm-d-none');
      }

      // Click dropzone triggers file picker
      if (dropzone && input) {
        dropzone.addEventListener('click', (e) => {
          if (e.target.closest('.file-upload-clear-btn')) return;
          input.click();
        });

        // Keyboard navigation (Enter / Space)
        dropzone.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            input.click();
          }
        });

        // Drag & Drop
        ['dragenter', 'dragover'].forEach(eventName => {
          dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.add('dragover');
          });
        });

        ['dragleave', 'drop'].forEach(eventName => {
          dropzone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzone.classList.remove('dragover');
          });
        });

        dropzone.addEventListener('drop', (e) => {
          if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            input.files = e.dataTransfer.files;
            input.dispatchEvent(new Event('change', { bubbles: true }));
          }
        });
      }

      function formatBytes(bytes) {
        if (!bytes) return '';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
      }

      function updatePreviewState() {
        if (!input) return;
        const fileList = input.files ? Array.from(input.files) : [];
        const file = fileList[0];

        if (fileList.length > 1) {
          const isEn = (document.documentElement.lang || 'id').toLowerCase().startsWith('en');
          const totalBytes = fileList.reduce((sum, f) => sum + (f.size || 0), 0);
          if (filenameEl) {
            filenameEl.textContent = isEn
              ? `${fileList.length} files selected (${formatBytes(totalBytes)})`
              : `${fileList.length} berkas dipilih (${formatBytes(totalBytes)})`;
            filenameEl.title = fileList.map(f => f.name).join(', ');
          }
          if (clearBtn) clearBtn.classList.remove('adm-d-none');
          hidePreviewImage();
          if (placeholderIcon) {
            const badge = document.createElement('span');
            badge.className = 'adm-media-multi-badge';
            badge.textContent = String(fileList.length);
            placeholderIcon.replaceChildren(badge);
          }
          return;
        }

        if (file) {
          // File selected
          if (filenameEl) {
            filenameEl.textContent = `${file.name} (${formatBytes(file.size)})`;
            filenameEl.title = file.name;
          }
          if (clearBtn) clearBtn.classList.remove('adm-d-none');

          if (file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = (e) => {
              showPreviewImage(e.target.result);
            };
            reader.readAsDataURL(file);
          } else {
            // Non-image (video / doc)
            hidePreviewImage();
            if (placeholderIcon) {
              const extBadge = document.createElement('span');
              extBadge.className = 'adm-media-file-ext-badge';
              extBadge.textContent = file.name.split('.').pop() || 'FILE';
              placeholderIcon.replaceChildren(extBadge);
            }
          }
        } else if (initialPreview) {
          // Revert to initial preview
          if (filenameEl) {
            filenameEl.textContent = initialFilename;
            filenameEl.title = initialPreview;
          }
          showPreviewImage(initialPreview);
          if (clearBtn) clearBtn.classList.add('adm-d-none');
        } else {
          // Empty state
          if (filenameEl) {
            filenameEl.textContent = 'Belum ada berkas dipilih';
            filenameEl.title = '';
          }
          hidePreviewImage();
          if (placeholderIcon) {
            placeholderIcon.innerHTML = `<svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>`;
          }
          if (clearBtn) clearBtn.classList.add('adm-d-none');
        }
      }

      if (input) {
        input.addEventListener('change', updatePreviewState);
      }

      if (clearBtn) {
        clearBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (input) {
            input.value = '';
            input.dispatchEvent(new Event('change', { bubbles: true }));
          }
        });
      }

      // Initialize initial state
      updatePreviewState();
    });
  }

  initCustomFileUploads();
  window.initCustomFileUploads = initCustomFileUploads;
});

function resolveTabTargetIndex(key, idx, total) {
  if (key === 'ArrowRight') return (idx + 1) % total;
  if (key === 'ArrowLeft') return (idx - 1 + total) % total;
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  return -1;
}

function readStoredAdminTab(pageKey) {
  try {
    const pageStored = sessionStorage.getItem('active_tab_' + pageKey);
    if (pageStored) return pageStored;
    if (window.location.pathname.startsWith('/admin/about')) {
      return sessionStorage.getItem('active_about_tab') || '';
    }
  } catch (_e) {
    return '';
  }
  return '';
}

function saveStoredAdminTab(pageKey, targetId) {
  try {
    sessionStorage.setItem('active_tab_' + pageKey, targetId);
    if (window.location.pathname.startsWith('/admin/about')) {
      sessionStorage.setItem('active_about_tab', targetId);
    }
  } catch (_e) {
    // Ignore storage restriction
  }
}

function resolveInitialAdminTab(aboutTabButtons, pageKey) {
  const urlTab = new URLSearchParams(window.location.search).get('tab');
  const hashTab = window.location.hash ? window.location.hash.substring(1) : '';
  const initialTab = urlTab || hashTab || readStoredAdminTab(pageKey);
  if (!initialTab || !document.getElementById(initialTab)) return '';
  const hasBtn = Array.from(aboutTabButtons).some(btn => btn.getAttribute('data-tab') === initialTab);
  return hasBtn ? initialTab : '';
}

function initAdminSharedTabs() {
  const aboutTabButtons = document.querySelectorAll('.about-tabs-nav .about-tab-btn');
  const aboutTabPanes = document.querySelectorAll('.about-tab-pane');
  if (aboutTabButtons.length === 0 || aboutTabPanes.length === 0) return;

  const pageKey = window.location.pathname.replace(/[^a-zA-Z0-9_-]/g, '_');
  const paneMap = new Map();
  aboutTabPanes.forEach(pane => {
    if (pane.id) paneMap.set(pane.id, pane);
  });

  function switchAboutTab(targetId, options = {}) {
    let activePane = null;
    aboutTabPanes.forEach(pane => {
      const isMatch = pane.id === targetId;
      pane.classList.toggle('active', isMatch);
      if (isMatch) activePane = pane;
    });

    aboutTabButtons.forEach(btn => {
      const isMatch = btn.getAttribute('data-tab') === targetId;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      btn.setAttribute('tabindex', isMatch ? '0' : '-1');
      if (isMatch && options.focus) btn.focus();
    });

    if (!options.skipStorage) saveStoredAdminTab(pageKey, targetId);
    if (!options.silent) {
      document.dispatchEvent(new CustomEvent('admin:tab-changed', {
        detail: { tabId: targetId, pane: activePane }
      }));
    }
  }

  aboutTabButtons.forEach(btn => {
    const btnTarget = btn.getAttribute('data-tab');
    const pane = btnTarget ? paneMap.get(btnTarget) : null;
    if (pane && !btn.hasAttribute('aria-controls')) btn.setAttribute('aria-controls', btnTarget);
    if (pane && btn.id && !pane.hasAttribute('aria-labelledby')) pane.setAttribute('aria-labelledby', btn.id);

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (btnTarget) switchAboutTab(btnTarget);
    });

    btn.addEventListener('keydown', (e) => {
      const nav = btn.closest('.about-tabs-nav');
      const navTabs = nav ? Array.from(nav.querySelectorAll('.about-tab-btn')) : Array.from(aboutTabButtons);
      const nextIdx = resolveTabTargetIndex(e.key, navTabs.indexOf(btn), navTabs.length);
      if (nextIdx === -1) return;
      e.preventDefault();
      const nextTarget = navTabs[nextIdx].getAttribute('data-tab');
      if (nextTarget) switchAboutTab(nextTarget, { focus: true });
    });
  });

  const initialTab = resolveInitialAdminTab(aboutTabButtons, pageKey);
  if (initialTab) {
    switchAboutTab(initialTab);
    return;
  }

  const currentBtn = Array.from(aboutTabButtons).find(b => b.classList.contains('active')) || aboutTabButtons[0];
  const currentTabId = currentBtn ? currentBtn.getAttribute('data-tab') : '';
  if (currentTabId) switchAboutTab(currentTabId, { skipStorage: true, silent: true });
}

// SweetAlert2 Toast & Alert Helper
function createSwalToast() {
  if (typeof Swal === 'undefined') return null;
  return Swal.mixin({
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 3500,
    timerProgressBar: true,
    customClass: {
      popup: 'swal2-toast-custom'
    },
    didOpen: (toast) => {
      toast.addEventListener('mouseenter', Swal.stopTimer);
      toast.addEventListener('mouseleave', Swal.resumeTimer);
    }
  });
}

let swalToastInstance = null;

function adminToast(typeOrMessage, message) {
  let type = 'success';
  let text = '';

  if (typeof message === 'string') {
    type = typeOrMessage || 'success';
    text = message;
  } else if (typeof typeOrMessage === 'object' && typeOrMessage !== null) {
    type = typeOrMessage.type || 'success';
    text = typeOrMessage.title || typeOrMessage.message || '';
  } else {
    text = String(typeOrMessage || '');
  }

  if (typeof Swal !== 'undefined') {
    if (!swalToastInstance) swalToastInstance = createSwalToast();
    swalToastInstance.fire({
      icon: ['success', 'error', 'warning', 'info', 'question'].includes(type) ? type : 'info',
      titleText: text
    });
  } else {
    showAdminToast(text);
  }
}

window.adminToast = adminToast;
window.showToast = adminToast;

const ADM_SVG_NS = 'http://www.w3.org/2000/svg';

function createToastCheckIcon() {
  const svg = document.createElementNS(ADM_SVG_NS, 'svg');
  svg.setAttribute('class', 'adm-toast-icon');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.5');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const polyline = document.createElementNS(ADM_SVG_NS, 'polyline');
  polyline.setAttribute('points', '20 6 9 17 4 12');
  svg.appendChild(polyline);
  return svg;
}

function showAdminToast(message, duration = 3000) {
  let toast = document.getElementById('adminToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'adminToast';
    toast.className = 'admin-toast';
    document.body.appendChild(toast);
  }

  const span = document.createElement('span');
  span.textContent = String(message ?? '');
  toast.replaceChildren(createToastCheckIcon(), span);
  toast.classList.add('show');

  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, duration);
}

function applySwalMessageContent(config, msg, isTrustedHtml) {
  if (isTrustedHtml) {
    config.html = msg;
  } else {
    config.text = msg;
  }
  return config;
}

function toSafeStr(val) {
  return val === undefined || val === null ? '' : String(val);
}

function resolveObjectAlertParams(opts) {
  return {
    title: toSafeStr(opts.title),
    msg: toSafeStr(opts.text ?? opts.message),
    alertIcon: opts.icon || 'info',
    isTrustedHtml: opts.isTrustedHtml === true
  };
}

function resolveAlertParams(titleOrOptions, text, icon, extraOptions) {
  if (titleOrOptions && typeof titleOrOptions === 'object') {
    return resolveObjectAlertParams(titleOrOptions);
  }
  return {
    title: text ? toSafeStr(titleOrOptions) : 'Informasi',
    msg: toSafeStr(text || titleOrOptions),
    alertIcon: icon || 'info',
    isTrustedHtml: extraOptions?.isTrustedHtml === true
  };
}

/**
 * Helper dialog alert bertema SweetAlert2 (menggantikan alert() native)
 * @param {string|object} titleOrOptions Judul atau objek opsi
 * @param {string} [text] Teks pesan
 * @param {string} [icon='info'] Tipe icon
 * @param {object} [extraOptions={}] Opsi tambahan (mis. { isTrustedHtml: true })
 * @returns {Promise<any>}
 */
window.showAdminAlert = function(titleOrOptions, text = '', icon = 'info', extraOptions = {}) {
  const { title, msg, alertIcon, isTrustedHtml } = resolveAlertParams(titleOrOptions, text, icon, extraOptions);
  const isEn = (document.documentElement.lang || 'id').toLowerCase() === 'en';
  const closeBtnText = isEn ? 'Close' : 'Tutup';

  if (typeof Swal === 'undefined') {
    console.warn('[showAdminAlert]', title, msg);
    return Promise.resolve();
  }

  return Swal.fire(applySwalMessageContent({
    titleText: title,
    icon: alertIcon,
    confirmButtonText: closeBtnText,
    buttonsStyling: false,
    customClass: {
      popup: 'swal2-custom-popup',
      title: 'swal2-custom-title',
      htmlContainer: isTrustedHtml ? 'swal2-custom-html' : 'swal2-custom-html adm-swal-preline',
      confirmButton: 'adm-btn adm-btn-primary',
      actions: 'swal2-custom-actions'
    }
  }, msg, isTrustedHtml));
};

function buildConfirmButtonMarkup(isDanger, isEn) {
  if (isDanger) {
    return `<svg class="adm-btn-icon adm-btn-icon-trash" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg><span>${isEn ? 'Delete' : 'Hapus'}</span>`;
  }
  return `<svg class="adm-btn-icon adm-btn-icon-save" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg><span>${isEn ? 'Confirm' : 'Lanjutkan'}</span>`;
}

function buildConfirmResult(msg, confirmTitle, opts) {
  return {
    msg: toSafeStr(msg),
    confirmTitle: toSafeStr(confirmTitle),
    isDanger: opts.isDanger !== false,
    confirmText: opts.confirmButtonText || '',
    cancelText: opts.cancelButtonText || '',
    icon: opts.icon || 'warning',
    isTrustedHtml: opts.isTrustedHtml === true
  };
}

function resolveConfirmParams(messageOrOptions, title, extraOptions) {
  if (messageOrOptions && typeof messageOrOptions === 'object') {
    const msg = messageOrOptions.text ?? messageOrOptions.message;
    return buildConfirmResult(msg, messageOrOptions.title || title, messageOrOptions);
  }
  return buildConfirmResult(messageOrOptions, title, extraOptions || {});
}

/**
 * Helper konfirmasi bertema SweetAlert2 (menggantikan confirm() native)
 * @param {string|object} messageOrOptions
 * @param {string} [title='Konfirmasi']
 * @param {object} [extraOptions={}]
 * @returns {Promise<boolean>}
 */
window.showAdminConfirm = function(messageOrOptions, title = 'Konfirmasi', extraOptions = {}) {
  const isEn = (document.documentElement.lang || 'id').toLowerCase() === 'en';
  const params = resolveConfirmParams(messageOrOptions, title, extraOptions);
  const confirmText = params.confirmText || buildConfirmButtonMarkup(params.isDanger, isEn);
  const cancelText = params.cancelText || `<svg class="adm-btn-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="5" x2="19" y2="19"></line><line x1="19" y1="5" x2="5" y2="19"></line></svg><span>${isEn ? 'Cancel' : 'Batal'}</span>`;

  if (typeof Swal === 'undefined') {
    console.warn('[showAdminConfirm]', params.confirmTitle, params.msg);
    return Promise.resolve(false);
  }

  return Swal.fire(applySwalMessageContent({
    titleText: params.confirmTitle,
    icon: params.icon,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true,
    focusCancel: true,
    buttonsStyling: false,
    customClass: {
      popup: 'swal2-custom-popup',
      title: 'swal2-custom-title',
      htmlContainer: params.isTrustedHtml ? 'swal2-custom-html' : 'swal2-custom-html adm-swal-preline',
      confirmButton: params.isDanger ? 'adm-btn adm-btn-danger' : 'adm-btn adm-btn-primary',
      cancelButton: 'adm-btn adm-btn-neutral',
      actions: 'swal2-custom-actions'
    }
  }, params.msg, params.isTrustedHtml)).then((result) => Boolean(result.isConfirmed));
};

// Global SweetAlert2 Delete Confirmation Interceptor
document.addEventListener('submit', function(e) {
  const form = e.target;
  if (!form || !form.matches || !form.matches('form[data-confirm-delete]')) return;
  if (form.dataset.confirmed === 'true') return;

  e.preventDefault();
  e.stopPropagation();

  const message = form.getAttribute('data-confirm-message') || 'Apakah Anda yakin ingin menghapus data ini? Tindakan ini permanen.';
  const title = form.getAttribute('data-confirm-title') || 'Konfirmasi Hapus';

  showAdminConfirm({
    title: title,
    text: message,
    isDanger: true
  }).then((confirmed) => {
    const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
    if (confirmed) {
      if (submitBtn) {
        submitBtn.classList.add('is-loading');
        submitBtn.disabled = true;
      }
      form.dataset.confirmed = 'true';
      form.submit();
    } else if (submitBtn) {
      submitBtn.classList.remove('is-loading');
      submitBtn.disabled = false;
    }
  });
});

// Flash Message Auto Listener
document.addEventListener('DOMContentLoaded', () => {
  const urlParams = new URLSearchParams(window.location.search);
  const qSuccess = urlParams.get('success');
  const qError = urlParams.get('error');

  if (qSuccess) {
    adminToast('success', qSuccess);
    if (window.history && window.history.replaceState) {
      urlParams.delete('success');
      const newQuery = urlParams.toString();
      const newUrl = window.location.pathname + (newQuery ? `?${newQuery}` : '') + window.location.hash;
      window.history.replaceState(null, '', newUrl);
    }
  } else if (qError) {
    adminToast('error', qError);
    if (window.history && window.history.replaceState) {
      urlParams.delete('error');
      const newQuery = urlParams.toString();
      const newUrl = window.location.pathname + (newQuery ? `?${newQuery}` : '') + window.location.hash;
      window.history.replaceState(null, '', newUrl);
    }
  }
});


// Modal open/close helpers
window.openAdminModal = function(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('open');
};

window.closeAdminModal = function(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('open');
};

// ========================================================
// About CMS Dynamic Modal Handlers (Gallery, Stats, Timeline)
// ========================================================
window.openGalleryModal = function(slideData) {
  const modal = document.getElementById('galleryModal');
  if (!modal) return;
  const form = document.getElementById('galleryForm');
  const titleEl = document.getElementById('galleryModalTitle');
  const previewImg = document.getElementById('gallery_preview_img');
  const emptyPlaceholder = document.getElementById('gallery_preview_empty');
  const clearBtn = document.getElementById('gallery_btn_clear');

  if (slideData) {
    if (titleEl) titleEl.textContent = 'Edit Slide Galeri';
    if (form) form.action = `/admin/about/gallery/${slideData.id}/update`;
    document.getElementById('gallery_slide_id').value = slideData.id || '';
    document.getElementById('gallery_image_url').value = slideData.image_url || '';
    document.getElementById('gallery_category_id').value = slideData.category_id || '';
    document.getElementById('gallery_category_en').value = slideData.category_en || '';
    document.getElementById('gallery_title_id').value = slideData.title_id || '';
    document.getElementById('gallery_title_en').value = slideData.title_en || '';
    document.getElementById('gallery_subtitle_id').value = slideData.subtitle_id || '';
    document.getElementById('gallery_subtitle_en').value = slideData.subtitle_en || '';
    document.getElementById('gallery_sort_order').value = slideData.sort_order ?? 0;
    document.getElementById('gallery_is_active').checked = slideData.is_active !== 0 && slideData.is_active !== false;

    if (slideData.image_url) {
      if (previewImg) {
        previewImg.src = slideData.image_url;
        previewImg.classList.remove('hidden');
        previewImg.style.display = 'block';
      }
      if (emptyPlaceholder) {
        emptyPlaceholder.classList.add('hidden');
        emptyPlaceholder.style.display = 'none';
      }
      if (clearBtn) {
        clearBtn.classList.remove('hidden');
        clearBtn.style.display = 'inline-flex';
      }
    } else {
      if (previewImg) {
        previewImg.src = '';
        previewImg.classList.add('hidden');
        previewImg.style.display = 'none';
      }
      if (emptyPlaceholder) {
        emptyPlaceholder.classList.remove('hidden');
        emptyPlaceholder.style.display = '';
      }
      if (clearBtn) {
        clearBtn.classList.add('hidden');
        clearBtn.style.display = 'none';
      }
    }
  } else {
    if (titleEl) titleEl.textContent = 'Tambah Slide Galeri Baru';
    if (form) {
      form.action = '/admin/about/gallery';
      form.reset();
    }
    document.getElementById('gallery_slide_id').value = '';
    document.getElementById('gallery_image_url').value = '';
    document.getElementById('gallery_sort_order').value = 0;
    document.getElementById('gallery_is_active').checked = true;
    if (previewImg) {
      previewImg.src = '';
      previewImg.classList.add('hidden');
      previewImg.style.display = 'none';
    }
    if (emptyPlaceholder) {
      emptyPlaceholder.classList.remove('hidden');
      emptyPlaceholder.style.display = '';
    }
    if (clearBtn) {
      clearBtn.classList.add('hidden');
      clearBtn.style.display = 'none';
    }
  }
  openAdminModal('galleryModal');
};

window.openStatsModal = function(statData) {
  const modal = document.getElementById('statsModal');
  if (!modal) return;
  const form = document.getElementById('statsForm');
  const titleEl = document.getElementById('statsModalTitle');

  if (statData) {
    if (titleEl) titleEl.textContent = 'Edit Item Statistik';
    if (form) form.action = `/admin/about/stats/${statData.id}/update`;
    document.getElementById('stats_id').value = statData.id || '';
    document.getElementById('stats_value').value = statData.stat_value || '';
    document.getElementById('stats_label_id').value = statData.label_id || '';
    document.getElementById('stats_label_en').value = statData.label_en || '';
    document.getElementById('stats_sort_order').value = statData.sort_order ?? 0;
    document.getElementById('stats_is_active').checked = statData.is_active !== 0 && statData.is_active !== false;
  } else {
    if (titleEl) titleEl.textContent = 'Tambah Item Statistik Baru';
    if (form) {
      form.action = '/admin/about/stats';
      form.reset();
    }
    document.getElementById('stats_id').value = '';
    document.getElementById('stats_sort_order').value = 0;
    document.getElementById('stats_is_active').checked = true;
  }
  openAdminModal('statsModal');
};

window.openTimelineModal = function(timelineData) {
  const modal = document.getElementById('timelineModal');
  if (!modal) return;
  const form = document.getElementById('timelineForm');
  const titleEl = document.getElementById('timelineModalTitle');

  if (timelineData) {
    if (titleEl) titleEl.textContent = 'Edit Milestone Linimasa';
    if (form) form.action = `/admin/about/timeline/${timelineData.id}/update`;
    document.getElementById('timeline_id').value = timelineData.id || '';
    document.getElementById('timeline_year_label_id').value = timelineData.year_label_id || '';
    document.getElementById('timeline_year_label_en').value = timelineData.year_label_en || '';
    document.getElementById('timeline_title_id').value = timelineData.title_id || '';
    document.getElementById('timeline_title_en').value = timelineData.title_en || '';
    document.getElementById('timeline_description_id').value = timelineData.description_id || '';
    document.getElementById('timeline_description_en').value = timelineData.description_en || '';
    document.getElementById('timeline_sort_order').value = timelineData.sort_order ?? 0;
    document.getElementById('timeline_is_active').checked = timelineData.is_active !== 0 && timelineData.is_active !== false;
  } else {
    if (titleEl) titleEl.textContent = 'Tambah Milestone Linimasa';
    if (form) {
      form.action = '/admin/about/timeline';
      form.reset();
    }
    document.getElementById('timeline_id').value = '';
    document.getElementById('timeline_sort_order').value = 0;
    document.getElementById('timeline_is_active').checked = true;
  }
  openAdminModal('timelineModal');
};

window.confirmDeleteAboutItem = function(actionUrl, itemTitle) {
  const form = document.getElementById('genericDeleteForm');
  if (!form) return;
  form.action = actionUrl;

  const msg = `Apakah Anda yakin ingin menghapus "${itemTitle}"? Data yang dihapus tidak dapat dipulihkan.`;

  showAdminConfirm({
    title: 'Konfirmasi Hapus',
    text: msg,
    isDanger: true
  }).then((confirmed) => {
    if (confirmed) {
      form.submit();
    }
  });
};

window.closeAllModals = function() {
  document.querySelectorAll('.admin-modal-backdrop').forEach(m => m.classList.remove('open'));
  document.querySelectorAll('.slide-drawer').forEach(d => d.classList.remove('open'));
  document.querySelectorAll('.drawer-backdrop').forEach(b => b.classList.remove('open'));
};

// Global Central Event Delegation for CSP Compliance (No Inline Handlers)
document.addEventListener('click', (e) => {
  // 1. Modal close triggers
  const closeBtn = e.target.closest('.admin-modal-close, .modal-close-btn, [data-modal-close]');
  if (closeBtn) {
    const modalId = closeBtn.getAttribute('data-modal-close');
    if (modalId) {
      closeAdminModal(modalId);
    } else {
      const targetModal = closeBtn.closest('.admin-modal-backdrop') || document.querySelector('.admin-modal-backdrop.open');
      if (targetModal) targetModal.classList.remove('open');
    }
    return;
  }

  // 2. Backdrop click to close
  if (e.target.classList && e.target.classList.contains('admin-modal-backdrop')) {
    e.target.classList.remove('open');
    return;
  }

  // 3. Modal open triggers
  const openModalBtn = e.target.closest('[data-modal-open]');
  if (openModalBtn) {
    const modalId = openModalBtn.getAttribute('data-modal-open');
    if (modalId) openAdminModal(modalId);
    return;
  }

  // 4. Data-action delegation
  const actionBtn = e.target.closest('[data-action]');
  if (actionBtn) {
    const action = actionBtn.getAttribute('data-action');
    if (action === 'open-stats-modal') {
      if (typeof openStatsModal === 'function') openStatsModal();
    } else if (action === 'edit-stat') {
      const data = actionBtn.getAttribute('data-stat');
      if (data && typeof openStatsModal === 'function') {
        try { openStatsModal(JSON.parse(decodeURIComponent(data))); } catch (err) { console.error(err); }
      }
    } else if (action === 'open-timeline-modal') {
      if (typeof openTimelineModal === 'function') openTimelineModal();
    } else if (action === 'edit-timeline') {
      const data = actionBtn.getAttribute('data-timeline');
      if (data && typeof openTimelineModal === 'function') {
        try { openTimelineModal(JSON.parse(decodeURIComponent(data))); } catch (err) { console.error(err); }
      }
    } else if (action === 'open-gallery-modal') {
      if (typeof openGalleryModal === 'function') openGalleryModal();
    } else if (action === 'edit-slide') {
      const data = actionBtn.getAttribute('data-slide');
      if (data && typeof openGalleryModal === 'function') {
        try { openGalleryModal(JSON.parse(decodeURIComponent(data))); } catch (err) { console.error(err); }
      }
    } else if (action === 'delete-about-item') {
      const actionUrl = actionBtn.getAttribute('data-action-url') || actionBtn.getAttribute('data-action');
      const title = actionBtn.getAttribute('data-title') || 'item';
      if (typeof confirmDeleteAboutItem === 'function') confirmDeleteAboutItem(actionUrl, title);
    } else if (action === 'copy-url') {
      const url = actionBtn.getAttribute('data-url');
      if (url && typeof copyToClipboard === 'function') copyToClipboard(url);
    }
    return;
  }
});

// Auto-submit dropdowns (data-auto-submit="true" / .auto-submit-select)
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el && el.matches && el.matches('[data-auto-submit="true"], .auto-submit-select')) {
    if (el.form) {
      if (typeof el.form.requestSubmit === 'function') {
        el.form.requestSubmit();
      } else {
        el.form.submit();
      }
    }
  }
});

// Fallback image error handler (for CSP compliance, replaces inline onerror)
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img && img.tagName === 'IMG' && img.classList.contains('adm-img-fallback')) {
    const fallback = img.getAttribute('data-fallback') || '/images/hero-factory.jpg';
    if (img.src !== fallback) {
      img.src = fallback;
    }
  }
}, true);

window.showToast = showAdminToast;

// Copy text helper
window.copyToClipboard = function(text, successMsg = 'Tautan berhasil disalin ke clipboard!') {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showAdminToast(successMsg);
    });
  } else {
    const input = document.createElement('input');
    input.value = text;
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    document.body.removeChild(input);
    showAdminToast(successMsg);
  }
};

// CSRF Protection Auto-Injector for All Forms (Multipart, Standard, Delete, & Ajax)
(function initCsrfAutoHandler() {
  function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    if (meta && meta.content) return meta.content;
    const input = document.querySelector('input[name="_csrf"]');
    return input ? input.value : '';
  }

  function injectCsrfIntoForm(form) {
    if (!form || form.tagName !== 'FORM') return;
    const method = (form.getAttribute('method') || 'GET').toUpperCase();
    if (method === 'GET') return;

    const token = getCsrfToken();
    if (!token) return;

    // Pastikan input hidden _csrf tersedia dan selalu tersinkronisasi
    let hiddenInput = form.querySelector('input[name="_csrf"]');
    if (!hiddenInput) {
      hiddenInput = document.createElement('input');
      hiddenInput.type = 'hidden';
      hiddenInput.name = '_csrf';
      hiddenInput.value = token;
      form.appendChild(hiddenInput);
    } else {
      hiddenInput.value = token;
    }
  }

  function syncAllForms() {
    document.querySelectorAll('form').forEach(injectCsrfIntoForm);
  }

  // Jalankan saat DOM siap dan saat form disubmit
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncAllForms);
  } else {
    syncAllForms();
  }

  // Intercept form submission event
  document.addEventListener('submit', (e) => {
    const form = e.target;
    injectCsrfIntoForm(form);
  }, true);

  // Wrap window.fetch to automatically include X-CSRF-Token on mutative requests
  const originalFetch = window.fetch;
  window.fetch = function(url, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const token = getCsrfToken();
      if (token) {
        options.headers = options.headers || {};
        if (options.headers instanceof Headers) {
          if (!options.headers.has('X-CSRF-Token')) {
            options.headers.set('X-CSRF-Token', token);
          }
        } else if (Array.isArray(options.headers)) {
          if (!options.headers.some(([k]) => k.toLowerCase() === 'x-csrf-token')) {
            options.headers.push(['X-CSRF-Token', token]);
          }
        } else {
          if (!options.headers['X-CSRF-Token'] && !options.headers['x-csrf-token']) {
            options.headers['X-CSRF-Token'] = token;
          }
        }
      }
    }
    return originalFetch.call(this, url, options);
  };
})();
