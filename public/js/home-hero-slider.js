(function () {
  'use strict';

  const AUTOPLAY_SEC = 5;
  const PREDECODE_MS = 120;
  const LOCK_PX = 10;
  const SWIPE_MIN_PX = 55;
  const SWIPE_RATIO = 0.16;
  const SWIPE_VELOCITY = 0.35;
  const RESIZE_MS = 150;
  const ITEM_SEL = '.hero-welcome,.hero-heading,.hero-body,.hero-actions';
  const CLEAR_PROPS = 'transform,opacity,visibility,zIndex,willChange';
  const isMobile = () => window.innerWidth <= 768;
  const YT_ORIGINS = new Set(['https://www.youtube.com', 'https://www.youtube-nocookie.com']);
  const YT_EVENTS = new Set(['infoDelivery', 'onStateChange', 'initialDelivery']);

  const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const canAnimate = (s) => Boolean(s.gsap && !reducedMotion());
  const wrapIdx = (idx, total) => ((idx % total) + total) % total;
  const getYtOrigin = (el) => ((el.getAttribute('src') || '').startsWith('https://www.youtube-nocookie.com') ? 'https://www.youtube-nocookie.com' : 'https://www.youtube.com');

  function postYt(iframe, payload) {
    if (!iframe?.contentWindow) return;
    try { iframe.contentWindow.postMessage(JSON.stringify(payload), getYtOrigin(iframe)); } catch { return; }
  }

  const cmdYt = (iframe, func, args = '') => postYt(iframe, { event: 'command', func, args });

  function parseYtData(event) {
    if (!YT_ORIGINS.has(event.origin) || !event.data) return null;
    if (typeof event.data !== 'string') return event.data;
    try { return JSON.parse(event.data); } catch { return null; }
  }

  function handleYtMsg(event) {
    const data = parseYtData(event);
    if (!data || !YT_EVENTS.has(data.event)) return;
    const ytState = data.info?.playerState !== undefined ? data.info.playerState : data.info;
    if (ytState !== 0) return;
    const iframe = document.querySelector('.hero-slide.is-active iframe.hero-youtube-iframe')
      || document.querySelector('iframe.hero-youtube-iframe');
    cmdYt(iframe, 'seekTo', [0, true]);
    cmdYt(iframe, 'playVideo');
  }

  function initYouTube() {
    const iframes = document.querySelectorAll('iframe.hero-youtube-iframe');
    if (!iframes.length) return;
    iframes.forEach((el) => el.addEventListener('load', () => { cmdYt(el, 'mute'); cmdYt(el, 'playVideo'); postYt(el, { event: 'listening' }); }));
    window.addEventListener('message', handleYtMsg);
  }
  function toggleMedia(slide, entering) {
    const video = slide.querySelector('video');
    if (video && entering) { video.currentTime = 0; video.play().catch(() => undefined); }
    else if (video) video.pause();
    cmdYt(slide.querySelector('iframe.hero-youtube-iframe'), entering ? 'playVideo' : 'pauseVideo');
  }
  const promoteImg = (slide) => slide?.querySelectorAll('.hero-bg img[loading]').forEach((img) => img.removeAttribute('loading'));
  const promoteNeighbors = (s) => { promoteImg(s.slides[wrapIdx(s.idx - 1, s.total)]); promoteImg(s.slides[wrapIdx(s.idx + 1, s.total)]); };

  function preDecode(slide) {
    const img = slide?.querySelector('.hero-bg img');
    if (!img) return Promise.resolve();
    img.removeAttribute('loading');
    if ((img.complete && img.naturalWidth > 0) || typeof img.decode !== 'function') return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, PREDECODE_MS);
      img.decode().catch(() => undefined).finally(() => { clearTimeout(timer); resolve(); });
    });
  }

  function getTargets(slide) { return slide ? [slide, slide.querySelector('.hero-bg'), ...slide.querySelectorAll(ITEM_SEL)].filter(Boolean) : []; }

  function clearTargets(s, targets, props = CLEAR_PROPS) {
    const list = targets.filter(Boolean);
    if (!list.length) return;
    if (s.gsap) s.gsap.set(list, { clearProps: props });
    list.forEach((el) => { if (!el.getAttribute('style')?.trim()) el.removeAttribute('style'); });
  }

  function updateAria(s) {
    s.slides.forEach((el, i) => { const on = i === s.idx; el.classList.toggle('is-active', on); el.setAttribute('aria-hidden', String(!on)); });
    s.dots.forEach((dot, i) => { const on = i === s.idx; dot.classList.toggle('is-active', on); dot.setAttribute('aria-selected', String(on)); });
    if (s.numEl) s.numEl.textContent = String(s.idx + 1).padStart(2, '0');
  }
  function syncMobileHeight(s) {
    if (window.innerWidth > 768) { s.slider.style.removeProperty('--hero-mobile-h'); s.mobileH = 0; return; }
    let maxH = 0;
    s.slides.forEach((el) => {
      const content = el.querySelector('.hero-content');
      if (!content) return;
      const cs = window.getComputedStyle(el);
      maxH = Math.max(maxH, Math.ceil((parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) + content.offsetHeight));
    });
    const baseH = s.mobileH ? window.innerHeight : (s.slider.clientHeight || window.innerHeight);
    const nextH = maxH > baseH + 2 ? maxH : 0;
    if (nextH === s.mobileH) return;
    s.mobileH = nextH;
    if (nextH) s.slider.style.setProperty('--hero-mobile-h', `${nextH}px`);
    else s.slider.style.removeProperty('--hero-mobile-h');
  }
  function killProgress(s) { if (s.progressTl) { s.progressTl.kill(); s.progressTl = null; } clearTargets(s, s.fills, 'transform,willChange'); }
  function startProgress(s) {
    killProgress(s);
    const fill = s.fills[s.idx];
    if (!canAnimate(s) || s.total <= 1 || !fill) return;
    const tl = s.gsap.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: AUTOPLAY_SEC, ease: 'none', force3D: true, onComplete: () => { if (s.progressTl === tl) goToSlide(s, s.idx + 1, 1); } });
    s.progressTl = tl;
    if (s.pauseReasons.size > 0) tl.pause();
  }
  function setPause(s, reason, paused) {
    if (paused) s.pauseReasons.add(reason); else s.pauseReasons.delete(reason);
    if (!s.progressTl) { if (!paused && !s.pauseReasons.size && !s.activeTl && !s.decoding) startProgress(s); return; }
    if (s.pauseReasons.size) s.progressTl.pause(); else s.progressTl.play();
  }

  function killTransition(s) { if (s.activeTl) { s.activeTl.kill(); s.activeTl = null; } clearTargets(s, s.slides.flatMap(getTargets)); }
  function finishTransition(s, tl, targets, restartProgress = false) { if (s.activeTl !== tl) return; s.activeTl = null; clearTargets(s, targets); if (restartProgress) startProgress(s); }

  function addMediaAndText(tl, fromSlide, toSlide, dir) {
    const fromMedia = fromSlide.querySelector('.hero-bg');
    const toMedia = toSlide.querySelector('.hero-bg');
    const items = toSlide.querySelectorAll(ITEM_SEL);
    if (fromMedia) tl.to(fromMedia, { scale: 1.06, xPercent: -dir * 4, duration: 0.56, ease: 'power3.inOut', force3D: true }, 0);
    if (toMedia) tl.fromTo(toMedia, { scale: 1.08, xPercent: dir * 6 }, { scale: 1, xPercent: 0, duration: 0.72, ease: 'power3.out', force3D: true }, 0);
    if (items.length) tl.fromTo(items, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.44, stagger: 0.05, ease: 'power3.out', force3D: true }, 0.14);
  }

  function addStripDepth(tl, fromSlide, toSlide, dir, isDrag) {
    const fromMedia = fromSlide.querySelector('.hero-bg');
    const toMedia = toSlide.querySelector('.hero-bg');
    const items = toSlide.querySelectorAll(ITEM_SEL);
    if (isDrag) {
      if (toMedia) tl.fromTo(toMedia, { scale: 1.035 }, { scale: 1, duration: 0.78, ease: 'power3.out', force3D: true }, 0);
      return;
    }
    if (fromMedia) tl.to(fromMedia, { xPercent: dir * 12, scale: 1.035, duration: 1.1, ease: 'power3.inOut', force3D: true }, 0);
    if (toMedia) tl.fromTo(toMedia, { xPercent: -dir * 10, scale: 1.05 }, { xPercent: 0, scale: 1, duration: 1.18, ease: 'power3.out', force3D: true }, 0);
    if (items.length) tl.fromTo(items, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.64, stagger: 0.065, ease: 'power3.out', force3D: true }, 0.38);
  }

  function buildStripTl(s, fromSlide, toSlide, dir, dragX) {
    const g = s.gsap;
    const isDrag = dragX !== null;
    const width = s.slider.clientWidth || window.innerWidth;
    const dur = isDrag ? 0.68 : 1.1;
    const ease = isDrag ? 'power3.out' : 'power3.inOut';
    const startX = isDrag ? dragX : 0;
    const targets = [...getTargets(fromSlide), ...getTargets(toSlide)];
    const tl = g.timeline({ onComplete: () => finishTransition(s, tl, targets) });
    g.set([fromSlide, toSlide], { visibility: 'visible', opacity: 1, willChange: 'transform' });
    g.set(fromSlide, { zIndex: 1 });
    g.set(toSlide, { zIndex: 2 });
    tl.fromTo(fromSlide, { x: startX }, { x: -dir * width, duration: dur, ease, force3D: true }, 0);
    tl.fromTo(toSlide, { x: dir * width + startX }, { x: 0, duration: dur, ease, force3D: true }, 0);
    addStripDepth(tl, fromSlide, toSlide, dir, isDrag);
    return tl;
  }

  function buildTl(s, fromSlide, toSlide, dir, dragX) {
    if (dragX !== null || isMobile()) return buildStripTl(s, fromSlide, toSlide, dir, dragX);
    const g = s.gsap;
    const targets = [...getTargets(fromSlide), ...getTargets(toSlide)];
    const tl = g.timeline({ onComplete: () => finishTransition(s, tl, targets) });
    g.set(fromSlide, { visibility: 'visible', zIndex: 1, willChange: 'transform,opacity' });
    g.set(toSlide, { visibility: 'visible', zIndex: 2, willChange: 'transform,opacity' });
    tl.to(fromSlide, { xPercent: -dir * 8, opacity: 0, duration: 0.56, ease: 'power3.inOut', force3D: true }, 0);
    tl.fromTo(toSlide, { xPercent: dir * 12, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.62, ease: 'power3.out', force3D: true }, 0);
    addMediaAndText(tl, fromSlide, toSlide, dir);
    return tl;
  }

  function startTransition(s, fromIdx, toIdx, dir, dragX = null) {
    s.decoding = false;
    killTransition(s);
    killProgress(s);
    toggleMedia(s.slides[fromIdx], false);
    s.idx = toIdx;
    updateAria(s);
    toggleMedia(s.slides[toIdx], true);
    promoteNeighbors(s);
    if (!canAnimate(s)) { s.slider.classList.remove('is-gsap-ready'); return; }
    s.slider.classList.add('is-gsap-ready');
    startProgress(s);
    s.activeTl = buildTl(s, s.slides[fromIdx], s.slides[toIdx], dir, dragX);
  }

  const resumeSameSlide = (s) => { if (!s.progressTl && !s.activeTl) { ++s.token; s.decoding = false; startProgress(s); } };

  function goToSlide(s, rawTarget, explicitDir = 0, dragX = null) {
    const toIdx = wrapIdx(rawTarget, s.total);
    if (toIdx === s.idx) { resumeSameSlide(s); return; }
    const dir = explicitDir || (toIdx > s.idx ? 1 : -1);
    const token = ++s.token;
    killProgress(s);
    if (!canAnimate(s) || dragX !== null) { startTransition(s, s.idx, toIdx, dir, dragX); return; }
    s.decoding = true;
    preDecode(s.slides[toIdx]).then(() => {
      if (token !== s.token) return;
      s.decoding = false;
      startTransition(s, s.idx, toIdx, dir, null);
    });
  }

  const prepareDragSlide = (el, zIndex) => Object.assign(el.style, { visibility: 'visible', opacity: '1', zIndex, willChange: 'transform' });
  const didPassSwipe = (drag) => {
    const vel = drag.vx || Math.abs(drag.dx) / Math.max(1, performance.now() - drag.t0);
    return Math.abs(drag.dx) > Math.max(SWIPE_MIN_PX, drag.width * SWIPE_RATIO) || (vel > SWIPE_VELOCITY && Math.abs(drag.dx) > 20);
  };
  function flushDragFrame(s, drag) {
    drag.rafId = 0;
    const dx = drag.dx;
    const dir = dx < 0 ? 1 : -1;
    const nbrIdx = wrapIdx(s.idx + dir, s.total);
    if (drag.nbrIdx !== nbrIdx) {
      if (drag.nbrIdx >= 0) clearTargets(s, [s.slides[drag.nbrIdx]]);
      drag.nbrIdx = nbrIdx;
      promoteImg(s.slides[nbrIdx]);
      prepareDragSlide(s.slides[s.idx], '1');
      prepareDragSlide(s.slides[nbrIdx], '2');
    }
    drag.dir = dir;
    s.slides[s.idx].style.transform = `translate3d(${dx}px,0,0)`;
    s.slides[nbrIdx].style.transform = `translate3d(${dir * drag.width + dx}px,0,0)`;
  }
  function snapBack(s, drag) {
    const cur = s.slides[s.idx];
    const nbr = drag.nbrIdx >= 0 ? s.slides[drag.nbrIdx] : null;
    if (!nbr) { clearTargets(s, [cur]); startProgress(s); return; }
    const tl = s.gsap.timeline({ onComplete: () => finishTransition(s, tl, [cur, nbr], true) });
    s.activeTl = tl;
    tl.to(cur, { x: 0, duration: 0.48, ease: 'power3.out', force3D: true }, 0);
    tl.to(nbr, { x: drag.dir * drag.width, duration: 0.48, ease: 'power3.out', force3D: true }, 0);
  }
  const lockHorizontalDrag = (s, drag) => { ++s.token; s.decoding = false; killProgress(s); if (s.activeTl) killTransition(s); drag.locked = 'x'; };
  function resolveDragLock(drag, dx, dy) {
    if (drag.locked || (Math.abs(dx) < LOCK_PX && Math.abs(dy) < LOCK_PX)) return drag.locked;
    return (drag.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y');
  }
  function finishDrag(s, drag, cancelled = false) {
    if (!drag.active) return;
    drag.active = false;
    if (drag.rafId) { cancelAnimationFrame(drag.rafId); flushDragFrame(s, drag); }
    if (drag.locked !== 'x') { setPause(s, 'drag', false); return; }
    s.pauseReasons.delete('drag');
    if (!cancelled && didPassSwipe(drag) && drag.nbrIdx >= 0) goToSlide(s, drag.nbrIdx, drag.dir, drag.dx);
    else snapBack(s, drag);
  }
  function bindTouchDrag(s) {
    const drag = { active: false, locked: null, x0: 0, y0: 0, t0: 0, lastX: 0, lastT: 0, vx: 0, dx: 0, dir: 1, width: 0, nbrIdx: -1, rafId: 0 };
    s.slider.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || !canAnimate(s)) return;
      const now = performance.now();
      const { clientX: x0, clientY: y0 } = e.touches[0];
      Object.assign(drag, { active: true, locked: null, x0, y0, t0: now, lastX: x0, lastT: now, vx: 0, dx: 0, width: s.slider.clientWidth || window.innerWidth, nbrIdx: -1, rafId: 0 });
      setPause(s, 'drag', true);
    }, { passive: true });
    s.slider.addEventListener('touchmove', (e) => {
      if (!drag.active || e.touches.length !== 1) return;
      const x = e.touches[0].clientX;
      const prevLock = drag.locked;
      if (resolveDragLock(drag, x - drag.x0, e.touches[0].clientY - drag.y0) !== 'x') return;
      if (!prevLock) lockHorizontalDrag(s, drag);
      const now = performance.now();
      const dt = now - drag.lastT;
      if (dt > 0) { drag.vx = Math.abs(x - drag.lastX) / dt; drag.lastX = x; drag.lastT = now; }
      drag.dx = x - drag.x0;
      if (!drag.rafId) drag.rafId = requestAnimationFrame(() => flushDragFrame(s, drag));
    }, { passive: true });
    s.slider.addEventListener('touchend', () => finishDrag(s, drag, false), { passive: true });
    s.slider.addEventListener('touchcancel', () => finishDrag(s, drag, true), { passive: true });
  }

  function bindEvents(s) {
    s.nextBtn?.addEventListener('click', (e) => { e.preventDefault(); goToSlide(s, s.idx + 1, 1); });
    s.prevBtn?.addEventListener('click', (e) => { e.preventDefault(); goToSlide(s, s.idx - 1, -1); });
    s.dots.forEach((dot) => dot.addEventListener('click', (e) => {
      e.preventDefault();
      const target = parseInt(dot.getAttribute('data-slide-target'), 10);
      if (!Number.isNaN(target)) goToSlide(s, target);
    }));
    s.slider.addEventListener('focusin', (e) => setPause(s, 'focus', Boolean(e.target?.matches?.(':focus-visible'))));
    s.slider.addEventListener('focusout', (e) => { if (!s.slider.contains(e.relatedTarget)) setPause(s, 'focus', false); });
    document.addEventListener('visibilitychange', () => setPause(s, 'hidden', document.hidden));
    s.slider.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      goToSlide(s, s.idx + dir, dir);
    });
  }

  function initHeroSlider() {
    initYouTube();
    const slider = document.getElementById('heroSlider');
    const slides = slider ? Array.from(slider.querySelectorAll('.hero-slide')) : [];
    if (!slides.length) return;
    const s = {
      slider, slides, total: slides.length, idx: 0, gsap: window.gsap || null,
      activeTl: null, progressTl: null, decoding: false, token: 0, pauseReasons: new Set(), mobileH: 0,
      prevBtn: document.getElementById('heroPrevBtn'), nextBtn: document.getElementById('heroNextBtn'),
      dots: Array.from(slider.querySelectorAll('.hero-dot')),
      fills: Array.from(slider.querySelectorAll('.hero-dot-fill')),
      numEl: document.getElementById('heroCurrentNum')
    };
    let resizeTimer = null;
    window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => syncMobileHeight(s), RESIZE_MS); }, { passive: true });
    syncMobileHeight(s);
    if (s.total <= 1) return;
    promoteNeighbors(s);
    bindEvents(s);
    bindTouchDrag(s);
    if (canAnimate(s)) { slider.classList.add('is-gsap-ready'); startProgress(s); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHeroSlider);
  else initHeroSlider();
})();
