import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const SLIDER_SCRIPT_PATH = new URL('../public/js/home-hero-slider.js', import.meta.url);
const HERO_CSS_PATH = new URL('../public/css/components/home-hero.css', import.meta.url);
const SLIDER_SCRIPT = fs.readFileSync(SLIDER_SCRIPT_PATH, 'utf8');
const HERO_CSS = fs.readFileSync(HERO_CSS_PATH, 'utf8');

function createClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...names) => names.forEach((n) => set.add(n)),
    remove: (...names) => names.forEach((n) => set.delete(n)),
    toggle: (name, force) => {
      const next = force === undefined ? !set.has(name) : Boolean(force);
      if (next) set.add(name);
      else set.delete(name);
      return next;
    },
    contains: (name) => set.has(name)
  };
}

function createEmitter() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, event = {}) {
      const list = listeners.get(type) || [];
      const evt = {
        preventDefault() {},
        target: this,
        relatedTarget: null,
        touches: [],
        ...event
      };
      list.forEach((fn) => fn.call(this, evt));
    }
  };
}

function createEl(tag, { id = '', classes = [], attrs = {}, matchesFn = null } = {}) {
  const emitter = createEmitter();
  const attrMap = new Map(Object.entries(attrs));
  const styleProps = new Map();
  const children = [];
  const style = {
    get transform() { return styleProps.get('transform') || ''; },
    set transform(val) { styleProps.set('transform', String(val)); },
    get visibility() { return styleProps.get('visibility') || ''; },
    set visibility(val) { styleProps.set('visibility', String(val)); },
    get opacity() { return styleProps.get('opacity') || ''; },
    set opacity(val) { styleProps.set('opacity', String(val)); },
    get zIndex() { return styleProps.get('zIndex') || ''; },
    set zIndex(val) { styleProps.set('zIndex', String(val)); },
    get willChange() { return styleProps.get('willChange') || ''; },
    set willChange(val) { styleProps.set('willChange', String(val)); },
    setProperty: (k, v) => styleProps.set(k, String(v)),
    removeProperty: (k) => styleProps.delete(k),
    _props: styleProps
  };

  const el = {
    tagName: tag.toUpperCase(),
    id,
    classList: createClassList(classes),
    style,
    textContent: '',
    clientWidth: 1200,
    clientHeight: 800,
    offsetHeight: 300,
    children,
    addEventListener: emitter.addEventListener.bind(emitter),
    dispatch: emitter.dispatch.bind(emitter),
    listeners: emitter.listeners,
    getAttribute(name) {
      if (name === 'style') {
        if (!styleProps.size) return null;
        return Array.from(styleProps.entries()).map(([k, v]) => `${k}:${v}`).join(';');
      }
      return attrMap.has(name) ? attrMap.get(name) : null;
    },
    setAttribute(name, val) {
      attrMap.set(name, String(val));
    },
    removeAttribute(name) {
      if (name === 'style') styleProps.clear();
      else attrMap.delete(name);
    },
    matches(selector) {
      if (matchesFn) return matchesFn(selector, el);
      return false;
    },
    contains(other) {
      if (!other) return false;
      if (other === el) return true;
      return children.some((child) => child.contains(other));
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    querySelector(sel) {
      return el.querySelectorAll(sel)[0] || null;
    },
    querySelectorAll(sel) {
      const parts = sel.split(',').map((s) => s.trim());
      const out = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (parts.some((p) => matchesSelector(child, p))) out.push(child);
          walk(child);
        }
      };
      walk(el);
      return out;
    }
  };
  return el;
}

function matchesSelector(el, sel) {
  if (sel === '.hero-bg img') return el.tagName === 'IMG';
  if (sel === '.hero-bg img[loading]') return el.tagName === 'IMG' && el.getAttribute('loading') !== null;
  if (sel === 'video') return el.tagName === 'VIDEO';
  if (sel === 'iframe.hero-youtube-iframe') return el.tagName === 'IFRAME';
  if (sel.startsWith('.')) return el.classList.contains(sel.slice(1));
  return false;
}

function createFakeGsap() {
  const progressTweens = [];
  const timelines = [];
  const setCalls = [];

  const clearPropsOn = (targets, propsCsv) => {
    const list = Array.isArray(targets) ? targets : [targets];
    const props = String(propsCsv).split(',').map((p) => p.trim());
    list.filter(Boolean).forEach((el) => {
      props.forEach((prop) => el.style._props.delete(prop));
    });
  };

  const gsap = {
    set(targets, vars) {
      setCalls.push({ targets, vars });
      if (vars && vars.clearProps) {
        clearPropsOn(targets, vars.clearProps);
        return;
      }
      const list = Array.isArray(targets) ? targets : [targets];
      list.filter(Boolean).forEach((el) => {
        Object.entries(vars || {}).forEach(([k, v]) => el.style._props.set(k, String(v)));
      });
    },
    fromTo(target, fromVars, toVars) {
      const tween = {
        target,
        fromVars,
        toVars,
        killed: false,
        paused: false,
        pauseCount: 0,
        playCount: 0,
        onComplete: toVars.onComplete || null,
        pause() { this.paused = true; this.pauseCount += 1; return this; },
        play() { this.paused = false; this.playCount += 1; return this; },
        kill() { this.killed = true; return this; },
        complete() { if (this.onComplete) this.onComplete(); }
      };
      if (fromVars && fromVars.scaleX !== undefined) {
        target.style._props.set('transform', `scaleX(${fromVars.scaleX})`);
      }
      progressTweens.push(tween);
      return tween;
    },
    timeline(opts = {}) {
      const tl = {
        opts,
        killed: false,
        ops: [],
        onComplete: opts.onComplete || null,
        to(target, vars, pos) { this.ops.push({ type: 'to', target, vars, pos }); return this; },
        fromTo(target, fromVars, toVars, pos) { this.ops.push({ type: 'fromTo', target, fromVars, toVars, pos }); return this; },
        kill() { this.killed = true; return this; },
        complete() { if (this.onComplete) this.onComplete(); }
      };
      timelines.push(tl);
      return tl;
    }
  };

  return { gsap, progressTweens, timelines, setCalls };
}

function setupHarness({ slideCount = 3, reduced = false, hoverCapable = true, imgDecodes = {}, gsapEnabled = true } = {}) {
  const docEmitter = createEmitter();
  const winEmitter = createEmitter();
  const focusVisibleSet = new Set();
  const matchesFocus = (sel, el) => (sel === ':focus-visible' ? focusVisibleSet.has(el) : false);

  const slider = createEl('section', { id: 'heroSlider', classes: ['hero', 'hero-slider'], attrs: { tabindex: '0' }, matchesFn: matchesFocus });
  const slides = [];
  const dots = [];
  const fills = [];

  for (let i = 0; i < slideCount; i++) {
    const slide = createEl('div', { classes: i === 0 ? ['hero-slide', 'is-active'] : ['hero-slide'], attrs: { 'aria-hidden': String(i !== 0) } });
    const bg = createEl('div', { classes: ['hero-bg'] });
    const img = createEl('img', { attrs: i === 0 ? {} : { loading: 'lazy' } });
    img.complete = !imgDecodes[i];
    img.naturalWidth = imgDecodes[i] ? 0 : 1200;
    img.decode = imgDecodes[i] || (() => Promise.resolve());
    bg.appendChild(img);
    slide.appendChild(bg);

    const content = createEl('div', { classes: ['hero-content'] });
    content.appendChild(createEl('h2', { classes: ['hero-heading'] }));
    content.appendChild(createEl('p', { classes: ['hero-body'] }));
    content.appendChild(createEl('div', { classes: ['hero-actions'] }));
    slide.appendChild(content);

    slider.appendChild(slide);
    slides.push(slide);

    const dot = createEl('button', {
      classes: i === 0 ? ['hero-dot', 'is-active'] : ['hero-dot'],
      attrs: { 'data-slide-target': String(i), 'aria-selected': String(i === 0) },
      matchesFn: matchesFocus
    });
    const fill = createEl('span', { classes: ['hero-dot-fill'] });
    dot.appendChild(fill);
    slider.appendChild(dot);
    dots.push(dot);
    fills.push(fill);
  }

  const prevBtn = createEl('button', { id: 'heroPrevBtn', matchesFn: matchesFocus });
  const nextBtn = createEl('button', { id: 'heroNextBtn', matchesFn: matchesFocus });
  const numEl = createEl('span', { id: 'heroCurrentNum' });
  numEl.textContent = '01';
  slider.appendChild(prevBtn);
  slider.appendChild(nextBtn);
  slider.appendChild(numEl);

  const byId = { heroSlider: slider, heroPrevBtn: prevBtn, heroNextBtn: nextBtn, heroCurrentNum: numEl };
  const fakeGsap = createFakeGsap();
  let nowMs = 100;
  let rafId = 0;
  const rafQueue = new Map();

  const document = {
    readyState: 'complete',
    hidden: false,
    getElementById: (id) => byId[id] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: docEmitter.addEventListener.bind(docEmitter),
    dispatch: docEmitter.dispatch.bind(docEmitter)
  };

  const window = {
    innerWidth: 1440,
    innerHeight: 900,
    gsap: gsapEnabled ? fakeGsap.gsap : undefined,
    matchMedia: (q) => ({
      matches: q.includes('reduced-motion') ? reduced : (q.includes('hover: hover') ? hoverCapable : false)
    }),
    getComputedStyle: () => ({ paddingTop: '0px', paddingBottom: '0px' }),
    addEventListener: winEmitter.addEventListener.bind(winEmitter),
    dispatch: winEmitter.dispatch.bind(winEmitter)
  };

  const ctx = {
    window,
    document,
    Set,
    Map,
    Array,
    Math,
    Number,
    String,
    Object,
    JSON,
    Promise,
    parseInt,
    parseFloat,
    setTimeout,
    clearTimeout,
    performance: { now: () => nowMs },
    requestAnimationFrame: (cb) => {
      const id = ++rafId;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame: (id) => rafQueue.delete(id)
  };

  vm.runInNewContext(SLIDER_SCRIPT, ctx);

  const flushRaf = () => {
    const entries = Array.from(rafQueue.entries());
    rafQueue.clear();
    entries.forEach(([, cb]) => cb(nowMs));
  };

  const flushMicrotasks = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  const advanceTime = (ms) => { nowMs += ms; };

  return {
    slider,
    slides,
    dots,
    fills,
    prevBtn,
    nextBtn,
    numEl,
    document,
    window,
    focusVisibleSet,
    fakeGsap,
    flushRaf,
    flushMicrotasks,
    advanceTime
  };
}

test('syncs counter, active dot, and progress bar immediately at slide change without restarting on transition complete', async () => {
  const h = setupHarness();
  assert.equal(h.slider.classList.contains('is-gsap-ready'), true);
  assert.equal(h.fakeGsap.progressTweens.length, 1);
  assert.equal(h.fakeGsap.progressTweens[0].target, h.fills[0]);
  assert.equal(h.fakeGsap.progressTweens[0].toVars.duration, 5);
  assert.equal(h.fakeGsap.progressTweens[0].toVars.scaleX, 1);
  assert.equal(h.fakeGsap.progressTweens[0].toVars.force3D, true);

  h.nextBtn.dispatch('click');
  await h.flushMicrotasks();

  assert.equal(h.numEl.textContent, '02');
  assert.equal(h.dots[1].classList.contains('is-active'), true);
  assert.equal(h.dots[1].getAttribute('aria-selected'), 'true');
  assert.equal(h.slides[1].getAttribute('aria-hidden'), 'false');
  assert.equal(h.slides[0].getAttribute('aria-hidden'), 'true');

  // Progress bar for slide 2 starts immediately with counter/dot switch
  assert.equal(h.fakeGsap.progressTweens.length, 2);
  const dot2Progress = h.fakeGsap.progressTweens[1];
  assert.equal(dot2Progress.target, h.fills[1]);
  assert.equal(dot2Progress.killed, false);
  assert.equal(dot2Progress.paused, false);

  // Completing activeTl clears slide inline styles and does NOT reset dot 2 progress
  const activeTl = h.fakeGsap.timelines[0];
  activeTl.complete();
  assert.equal(h.fakeGsap.progressTweens.length, 2);
  assert.equal(dot2Progress.killed, false);
  assert.equal(h.slides[0].getAttribute('style'), null);
  assert.equal(h.slides[1].getAttribute('style'), null);
});

test('prevents double-advance when preDecode is pending and stale progressTl onComplete fires', async () => {
  let resolveDecode;
  const decodePromise = new Promise((r) => { resolveDecode = r; });
  const h = setupHarness({ imgDecodes: { 1: () => decodePromise } });

  const initialProgress = h.fakeGsap.progressTweens[0];
  h.nextBtn.dispatch('click');

  // progressTl must be killed immediately before preDecode finishes
  assert.equal(initialProgress.killed, true);
  // Stale callback from killed progressTl must be ignored
  initialProgress.complete();

  resolveDecode();
  await h.flushMicrotasks();

  assert.equal(h.numEl.textContent, '02');
  assert.equal(h.dots[1].classList.contains('is-active'), true);
  assert.equal(h.fakeGsap.timelines.length, 1);
  assert.equal(h.fakeGsap.progressTweens.length, 2);
  assert.equal(h.fakeGsap.progressTweens[1].target, h.fills[1]);
});

test('ignores stale activeTl onComplete after rapid interruption', async () => {
  const h = setupHarness();
  h.nextBtn.dispatch('click');
  await h.flushMicrotasks();
  const tl1 = h.fakeGsap.timelines[0];

  h.dots[2].dispatch('click');
  await h.flushMicrotasks();
  const tl2 = h.fakeGsap.timelines[1];
  const progress3 = h.fakeGsap.progressTweens[2];

  assert.equal(tl1.killed, true);
  assert.equal(h.numEl.textContent, '03');

  // Firing stale tl1.onComplete must not touch tl2 or restart progress
  tl1.complete();
  assert.equal(h.fakeGsap.progressTweens.length, 3);
  assert.equal(progress3.killed, false);

  tl2.complete();
  assert.equal(h.slides[2].getAttribute('style'), null);
});

test('does not bind mouseenter/mouseleave hover pause on hero slider (Decision 1a)', () => {
  const h = setupHarness({ hoverCapable: true });
  const progress = h.fakeGsap.progressTweens[0];

  assert.equal(h.slider.listeners.has('mouseenter'), false);
  assert.equal(h.slider.listeners.has('mouseleave'), false);

  h.slider.dispatch('mouseenter');
  assert.equal(progress.paused, false);
  assert.equal(progress.pauseCount, 0);
});

test('pauses autoplay only on :focus-visible and never locks on pointer clicks (Decision 1a)', async () => {
  const h = setupHarness();
  const progress0 = h.fakeGsap.progressTweens[0];

  // Pointer click on nextBtn: focusin fires WITHOUT :focus-visible
  h.slider.dispatch('focusin', { target: h.nextBtn });
  assert.equal(progress0.paused, false);
  h.nextBtn.dispatch('click');
  await h.flushMicrotasks();

  const progress1 = h.fakeGsap.progressTweens[1];
  assert.equal(progress1.paused, false);

  // Keyboard focus on nextBtn: focusin WITH :focus-visible pauses
  h.focusVisibleSet.add(h.nextBtn);
  h.slider.dispatch('focusin', { target: h.nextBtn });
  assert.equal(progress1.paused, true);

  // Pointer click on prevBtn clears previous keyboard focus pause
  h.focusVisibleSet.delete(h.prevBtn);
  h.slider.dispatch('focusin', { target: h.prevBtn });
  assert.equal(progress1.paused, false);

  // Keyboard focus then focusout leaving hero resumes
  h.focusVisibleSet.add(h.dots[0]);
  h.slider.dispatch('focusin', { target: h.dots[0] });
  assert.equal(progress1.paused, true);
  h.slider.dispatch('focusout', { relatedTarget: null });
  assert.equal(progress1.paused, false);
});

test('handles vertical scroll, swipe advance, snapBack, and touchcancel without stalling autoplay', async () => {
  const h = setupHarness();
  const p0 = h.fakeGsap.progressTweens[0];

  // Vertical scroll pauses on touchstart and resumes on touchend without killing progress
  h.slider.dispatch('touchstart', { touches: [{ clientX: 200, clientY: 200 }] });
  assert.equal(p0.paused, true);
  h.slider.dispatch('touchmove', { touches: [{ clientX: 202, clientY: 280 }] });
  h.slider.dispatch('touchend');
  assert.equal(p0.killed, false);
  assert.equal(p0.paused, false);

  // Short horizontal drag triggers snapBack and restarts progress on complete
  h.slider.dispatch('touchstart', { touches: [{ clientX: 200, clientY: 200 }] });
  h.advanceTime(100);
  h.slider.dispatch('touchmove', { touches: [{ clientX: 170, clientY: 202 }] });
  h.flushRaf();
  assert.equal(p0.killed, true);
  h.slider.dispatch('touchend');

  assert.equal(h.numEl.textContent, '01');
  const snapTl = h.fakeGsap.timelines[0];
  snapTl.complete();
  const pAfterSnap = h.fakeGsap.progressTweens[1];
  assert.equal(pAfterSnap.target, h.fills[0]);
  assert.equal(pAfterSnap.paused, false);
  assert.equal(h.slides[0].getAttribute('style'), null);

  // touchcancel past threshold snaps back instead of advancing
  h.slider.dispatch('touchstart', { touches: [{ clientX: 300, clientY: 200 }] });
  h.advanceTime(100);
  h.slider.dispatch('touchmove', { touches: [{ clientX: 100, clientY: 200 }] });
  h.flushRaf();
  h.slider.dispatch('touchcancel');
  assert.equal(h.numEl.textContent, '01');
  h.fakeGsap.timelines[1].complete();
  assert.equal(h.fakeGsap.progressTweens[2].target, h.fills[0]);

  // Valid horizontal swipe advances and starts new progress immediately
  h.slider.dispatch('touchstart', { touches: [{ clientX: 500, clientY: 200 }] });
  h.advanceTime(80);
  h.slider.dispatch('touchmove', { touches: [{ clientX: 200, clientY: 200 }] });
  h.flushRaf();
  h.slider.dispatch('touchend');
  assert.equal(h.numEl.textContent, '02');
  const pAfterSwipe = h.fakeGsap.progressTweens[3];
  assert.equal(pAfterSwipe.target, h.fills[1]);
  assert.equal(pAfterSwipe.paused, false);
});

test('cancels pending preDecode when horizontal drag begins', async () => {
  let resolveDecode;
  const h = setupHarness({ imgDecodes: { 1: () => new Promise((r) => { resolveDecode = r; }) } });

  h.nextBtn.dispatch('click');
  h.slider.dispatch('touchstart', { touches: [{ clientX: 300, clientY: 200 }] });
  h.advanceTime(50);
  h.slider.dispatch('touchmove', { touches: [{ clientX: 280, clientY: 200 }] });
  h.flushRaf();

  resolveDecode();
  await h.flushMicrotasks();

  // Pending click transition must have been cancelled by drag lock
  assert.equal(h.numEl.textContent, '01');
  h.slider.dispatch('touchend');
  h.fakeGsap.timelines[0].complete();
  assert.equal(h.fakeGsap.progressTweens[1].target, h.fills[0]);
});

test('cancels pending preDecode and resumes progress when clicking active dot', async () => {
  let resolveDecode;
  const h = setupHarness({ imgDecodes: { 1: () => new Promise((r) => { resolveDecode = r; }) } });

  h.nextBtn.dispatch('click');
  assert.equal(h.fakeGsap.progressTweens[0].killed, true);

  h.dots[0].dispatch('click');
  resolveDecode();
  await h.flushMicrotasks();

  assert.equal(h.numEl.textContent, '01');
  assert.equal(h.fakeGsap.progressTweens.length, 2);
  assert.equal(h.fakeGsap.progressTweens[1].target, h.fills[0]);
});

test('pauses on visibilitychange hidden and resumes when visible', () => {
  const h = setupHarness();
  const p0 = h.fakeGsap.progressTweens[0];

  h.document.hidden = true;
  h.document.dispatch('visibilitychange');
  assert.equal(p0.paused, true);

  h.document.hidden = false;
  h.document.dispatch('visibilitychange');
  assert.equal(p0.paused, false);
});

test('respects prefers-reduced-motion: reduce and CSS dot-fill contract', () => {
  const h = setupHarness({ reduced: true });
  assert.equal(h.slider.classList.contains('is-gsap-ready'), false);
  assert.equal(h.fakeGsap.progressTweens.length, 0);

  h.nextBtn.dispatch('click');
  assert.equal(h.numEl.textContent, '02');
  assert.equal(h.dots[1].classList.contains('is-active'), true);
  assert.equal(h.fakeGsap.timelines.length, 0);
  assert.equal(h.fakeGsap.progressTweens.length, 0);

  // CSS contract assertions
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(HERO_CSS), false, 'home-hero.css must not contain raw hex colors');
  assert.equal(/will-change/.test(HERO_CSS), false, 'home-hero.css must not contain static will-change');
  assert.match(HERO_CSS, /\.hero-dot-fill\s*\{[^}]*transition:\s*none;/);
  assert.match(HERO_CSS, /\.hero-slider:not\(\.is-gsap-ready\)\s+\.hero-dot\.is-active\s+\.hero-dot-fill\s*\{\s*transform:\s*scaleX\(1\);\s*\}/);
  assert.match(HERO_CSS, /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.hero-slider\.is-gsap-ready\s+\.hero-dot\.is-active\s+\.hero-dot-fill\s*\{\s*transform:\s*scaleX\(1\)\s*!important;/);
});
