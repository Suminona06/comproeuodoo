(function () {
  'use strict';

  function isSafeLogoUrl(url) {
    return typeof url === 'string' && /^(?:\/(?!\/)|https?:\/\/|data:image\/)/i.test(url.trim());
  }

  function renderBrandModalMedia(imgWrapEl, name, logoUrl, initials) {
    if (!imgWrapEl) return;
    imgWrapEl.textContent = '';
    if (isSafeLogoUrl(logoUrl)) {
      const img = document.createElement('img');
      img.src = logoUrl.trim();
      img.alt = name;
      img.className = 'brand-modal-zoom-img';
      imgWrapEl.appendChild(img);
      return;
    }
    const span = document.createElement('span');
    span.className = 'brand-fallback-initials';
    span.textContent = initials;
    imgWrapEl.appendChild(span);
  }

  function bindBrandTrigger(trigger, onOpen) {
    trigger.addEventListener('click', () => onOpen(trigger));
    trigger.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      onOpen(trigger);
    });
  }

  function blurFocusedWithin(container) {
    const active = document.activeElement;
    if (active && container && container.contains(active) && typeof active.blur === 'function') {
      active.blur();
    }
  }

  function openBrandPreview(state, trigger) {
    const defaultName = state.modal.getAttribute('data-default-brand-name') || 'Merek Resmi';
    const name = trigger.getAttribute('data-brand-name') || defaultName;
    const logoUrl = trigger.getAttribute('data-brand-logo') || '';
    const initials = trigger.getAttribute('data-brand-initials') || name.substring(0, 2).toUpperCase();
    if (state.titleEl) state.titleEl.textContent = name;
    renderBrandModalMedia(state.imgWrapEl, name, logoUrl, initials);
    state.modal.classList.add('is-open');
    state.modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (state.closeBtn) state.closeBtn.focus();
  }

  function closeBrandPreview(state) {
    // Release focus from both modal and strip wrapper so :focus-within does not stall marquee auto-resume.
    blurFocusedWithin(state.modal);
    blurFocusedWithin(state.stripWrapper);
    state.modal.classList.remove('is-open');
    state.modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function initBrandPreviewModal() {
    const modal = document.getElementById('brandPreviewModal');
    if (!modal) return;
    const state = {
      modal,
      stripWrapper: document.querySelector('.brand-strip-wrapper'),
      backdrop: document.getElementById('brandModalBackdrop'),
      closeBtn: document.getElementById('brandModalCloseBtn'),
      closeAction: document.getElementById('brandModalCloseAction'),
      titleEl: document.getElementById('brandModalTitle'),
      imgWrapEl: document.getElementById('brandModalImgWrap')
    };
    const close = () => closeBrandPreview(state);
    document.querySelectorAll('.js-brand-preview-trigger').forEach((el) => bindBrandTrigger(el, (t) => openBrandPreview(state, t)));
    if (state.closeBtn) state.closeBtn.addEventListener('click', close);
    if (state.closeAction) state.closeAction.addEventListener('click', close);
    if (state.backdrop) state.backdrop.addEventListener('click', close);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) close();
    });
  }

  function setBrandMarqueePaused(toggleBtn, wrapper, isPaused) {
    wrapper.classList.toggle('is-paused', isPaused);
    toggleBtn.setAttribute('aria-pressed', String(isPaused));
    const nextAria = toggleBtn.getAttribute(isPaused ? 'data-aria-play' : 'data-aria-pause');
    const nextLabel = toggleBtn.getAttribute(isPaused ? 'data-label-play' : 'data-label-pause');
    if (nextAria) toggleBtn.setAttribute('aria-label', nextAria);
    const labelEl = toggleBtn.querySelector('.brand-strip-toggle-label');
    if (labelEl && nextLabel) labelEl.textContent = nextLabel;
  }

  function initBrandMarqueeControls() {
    const toggleBtn = document.getElementById('brandMarqueeToggle');
    const wrapper = document.querySelector('.brand-strip-wrapper');
    if (!toggleBtn || !wrapper) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    toggleBtn.addEventListener('click', () => {
      setBrandMarqueePaused(toggleBtn, wrapper, !wrapper.classList.contains('is-paused'));
    });
  }

  function applyFallbackImage(img) {
    const fallbackSrc = img.getAttribute('data-fallback-src');
    if (!fallbackSrc || img.dataset.fallbackApplied === 'true') return;
    img.dataset.fallbackApplied = 'true';
    img.src = fallbackSrc;
  }

  function initNewsFallbackImages() {
    document.querySelectorAll('img[data-fallback-src]').forEach((img) => {
      if (img.complete && img.naturalWidth === 0) {
        applyFallbackImage(img);
        return;
      }
      img.addEventListener('error', () => applyFallbackImage(img));
    });
  }

  function initHomePage() {
    initBrandPreviewModal();
    initBrandMarqueeControls();
    initNewsFallbackImages();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHomePage);
  } else {
    initHomePage();
  }
})();
