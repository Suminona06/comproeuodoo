(function () {
  'use strict';

  const CLEAR_PROPS = 'transform,opacity,willChange';
  const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
  const HOVER_QUERY = '(hover: hover) and (pointer: fine)';

  function getTargets(state) {
    return [state.ring, state.iconTarget].filter(Boolean);
  }

  function clearTargets(state) {
    const targets = getTargets(state);
    if (!targets.length) return;
    state.gsap.set(targets, { clearProps: CLEAR_PROPS });
    targets.forEach((el) => {
      if (!el.getAttribute('style')?.trim()) el.removeAttribute('style');
    });
  }

  function buildPulseTimeline(state) {
    if (!state.ring) return null;
    const tl = state.gsap.timeline({ repeat: -1, repeatDelay: 0.65, paused: true });
    tl.fromTo(
      state.ring,
      { scale: 0.85, opacity: 0 },
      { scale: 1.1, opacity: 0.72, duration: 0.35, ease: 'power1.out', force3D: true }
    ).to(
      state.ring,
      { scale: 1.9, opacity: 0, duration: 1.45, ease: 'power2.out', force3D: true }
    );
    return tl;
  }

  function syncPulsePlayback(state) {
    if (!state.pulseTl) return;
    const canPlay = state.inView && !state.pageHidden && !state.isReduced;
    if (canPlay) state.pulseTl.play();
    else state.pulseTl.pause();
  }

  function stopMotion(state) {
    if (state.pulseTl) { state.pulseTl.kill(); state.pulseTl = null; }
    if (state.hoverTl) { state.hoverTl.kill(); state.hoverTl = null; }
    state.section.classList.remove('is-wcu-gsap-ready');
    clearTargets(state);
  }

  function startMotion(state) {
    if (state.isReduced) { stopMotion(state); return; }
    state.section.classList.add('is-wcu-gsap-ready');
    if (!state.pulseTl) state.pulseTl = buildPulseTimeline(state);
    syncPulsePlayback(state);
  }

  function playIconHover(state) {
    if (state.isReduced || !state.iconTarget) return;
    if (state.hoverTl) state.hoverTl.kill();
    const tl = state.gsap.timeline({ defaults: { overwrite: 'auto', force3D: true } });
    tl.to(state.iconTarget, { rotation: -12, scale: 1.12, y: -1.5, duration: 0.22, ease: 'power2.out' })
      .to(state.iconTarget, { rotation: 8, scale: 1.1, y: -1, duration: 0.24, ease: 'sine.inOut' })
      .to(state.iconTarget, { rotation: -3, scale: 1.08, y: -1, duration: 0.2, ease: 'sine.out' });
    state.hoverTl = tl;
  }

  function resetIconHover(state) {
    if (!state.iconTarget) return;
    if (state.hoverTl) { state.hoverTl.kill(); state.hoverTl = null; }
    if (state.isReduced) return;
    state.gsap.to(state.iconTarget, {
      rotation: 0, scale: 1, y: 0, duration: 0.26, ease: 'power2.out', overwrite: 'auto', force3D: true
    });
  }

  function bindHover(state, hoverMq) {
    if (!state.kicker || !state.iconTarget || !hoverMq?.matches) return;
    state.kicker.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch' || !hoverMq.matches) return;
      playIconHover(state);
    });
    state.kicker.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'touch') return;
      resetIconHover(state);
    });
  }

  function bindLifecycle(state, reducedMq) {
    document.addEventListener('visibilitychange', () => {
      state.pageHidden = document.hidden;
      syncPulsePlayback(state);
    });

    if (typeof IntersectionObserver === 'function') {
      const observer = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        state.inView = entry.isIntersecting;
        syncPulsePlayback(state);
      }, { threshold: 0.05 });
      observer.observe(state.section);
    }

    if (reducedMq?.addEventListener) {
      reducedMq.addEventListener('change', (event) => {
        state.isReduced = event.matches;
        startMotion(state);
      });
    }
  }

  function queryMedia(query) {
    return typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
  }

  function createState(gsapInstance, section, reducedMq) {
    return {
      gsap: gsapInstance,
      section,
      ring: section.querySelector('.wcu-eyebrow-ring'),
      kicker: section.querySelector('.wcu-kicker'),
      iconTarget: section.querySelector('.wcu-kicker-svg') || section.querySelector('.wcu-kicker-icon'),
      pulseTl: null,
      hoverTl: null,
      inView: typeof IntersectionObserver !== 'function',
      pageHidden: Boolean(document.hidden),
      isReduced: Boolean(reducedMq && reducedMq.matches)
    };
  }

  function initWcuMotion() {
    const gsapInstance = window.gsap;
    const section = document.getElementById('why-us');
    if (!gsapInstance || !section) return;

    const reducedMq = queryMedia(REDUCED_QUERY);
    const hoverMq = queryMedia(HOVER_QUERY);
    const state = createState(gsapInstance, section, reducedMq);

    bindHover(state, hoverMq);
    bindLifecycle(state, reducedMq);
    startMotion(state);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initWcuMotion);
  else initWcuMotion();
})();
