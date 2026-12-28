import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';
import app from '../app.js';
import { pool } from '../config/database.js';
import { closeSessionStore } from '../config/session.js';
import settingModel from '../models/settingModel.js';
import postModel from '../models/postModel.js';
import { clearSettingsCache } from '../middleware/settingsMiddleware.js';

const VIEWPORTS = [
  { width: 320, height: 667 },
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 }
];
const LANGS = ['id', 'en'];
const DETAIL_SLUG = 'pt-euodoo-raih-sertifikasi-ekolabel-indonesia-sni-7188';
const RICH_PROSE_SLUG = 't499-rich-prose-fixture';
const CTA_GRADIENT_STOPS = [
  [0, 87, 63],
  [0, 117, 90],
  [0, 148, 118]
];

const idDict = JSON.parse(fs.readFileSync(path.resolve('locales/id.json'), 'utf8'));
const enDict = JSON.parse(fs.readFileSync(path.resolve('locales/en.json'), 'utf8'));

function toLinear(channel) {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function parseColor(cssColor) {
  const srgbMatch = cssColor.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/i);
  if (srgbMatch) {
    return [
      Number(srgbMatch[1]) * 255,
      Number(srgbMatch[2]) * 255,
      Number(srgbMatch[3]) * 255,
      srgbMatch[4] !== undefined ? Number(srgbMatch[4]) : 1
    ];
  }
  const nums = cssColor.match(/\d+(\.\d+)?/g);
  assert.ok(nums && nums.length >= 3, `Invalid CSS color value: ${cssColor}`);
  const parsed = nums.slice(0, 4).map(Number);
  return parsed.length === 4 ? parsed : [...parsed, 1];
}

function blendOver(fgRgba, bgRgb) {
  const alpha = fgRgba[3] ?? 1;
  if (alpha >= 0.999) return fgRgba.slice(0, 3);
  return [0, 1, 2].map((i) => fgRgba[i] * alpha + bgRgb[i] * (1 - alpha));
}

function contrastRatioRgb(fgRgb, bgRgb) {
  const [r1, g1, b1] = fgRgb.map(toLinear);
  const [r2, g2, b2] = bgRgb.map(toLinear);
  const l1 = 0.2126 * r1 + 0.7152 * g1 + 0.0722 * b1;
  const l2 = 0.2126 * r2 + 0.7152 * g2 + 0.0722 * b2;
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function contrastRatio(fgCss, bgCss, baseRgb = [255, 255, 255]) {
  const bg = blendOver(parseColor(bgCss), baseRgb);
  const fg = blendOver(parseColor(fgCss), bg);
  return contrastRatioRgb(fg, bg);
}

function rectsOverlap(a, b) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

function buildRichProseFixture(basePost) {
  const html = [
    '<p>Pengujian regresi keterbacaan tipografi prose 72ch pada artikel berita multi-viewport PT Euodoo.</p>',
    '<blockquote>Standar keterbacaan optimal berada di kisaran 60 hingga 75 karakter per baris untuk mengurangi kelelahan mata pembaca.</blockquote>',
    '<img src="/images/wcu-botanical.svg" alt="Ilustrasi material ramah lingkungan">',
    '<pre><code>const maxMeasure = "72ch"; console.log("euodoo-prose-check", maxMeasure);</code></pre>',
    '<table><thead><tr><th>Kode</th><th>Material</th><th>Standar</th><th>Ketebalan</th><th>Aplikasi</th><th>Status</th></tr></thead>',
    '<tbody><tr><td>EU-01</td><td>Oxium Biodegradable HDPE</td><td>SNI 7188.7:2016</td><td>25 micron</td><td>Retail &amp; Industri</td><td>Tersertifikasi</td></tr></tbody></table>'
  ].join('');
  return {
    ...basePost,
    slug: RICH_PROSE_SLUG,
    title_id: 'Artikel Fixture Prose Kaya T-499',
    title_en: 'T-499 Rich Prose Fixture Article',
    content_id: html,
    content_en: html
  };
}

async function createMonitoredPage(browser, viewport, extraOpts = {}) {
  const context = await browser.newContext({ viewport, ...extraOpts });
  const page = await context.newPage();
  const state = { consoleErrors: [], pageErrors: [], serverErrors: [] };

  page.on('console', (msg) => {
    if (msg.type() === 'error') state.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => state.pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 500) state.serverErrors.push(`${res.status()} ${res.url()}`);
  });
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspViolations.push(`${e.violatedDirective}:${e.blockedURI}`);
    });
  });

  return { context, page, state };
}

async function openAndAssertClean(browser, url, viewport, extraOpts = {}) {
  const { context, page, state } = await createMonitoredPage(browser, viewport, extraOpts);
  await page.goto(url, { waitUntil: 'load' });
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    csp: window.__cspViolations || []
  }));

  assert.equal(state.consoleErrors.length, 0, `Console errors on ${url} (${viewport.width}px): ${state.consoleErrors.join(' | ')}`);
  assert.equal(state.pageErrors.length, 0, `Page errors on ${url} (${viewport.width}px): ${state.pageErrors.join(' | ')}`);
  assert.equal(state.serverErrors.length, 0, `500+ responses on ${url} (${viewport.width}px): ${state.serverErrors.join(' | ')}`);
  assert.equal(metrics.csp.length, 0, `CSP violations on ${url} (${viewport.width}px): ${metrics.csp.join(' | ')}`);
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth,
    `Horizontal overflow on ${url} at ${viewport.width}px (${metrics.scrollWidth} > ${metrics.innerWidth})`
  );
  return { context, page };
}

async function verifyWhyChooseUs(page, viewport, url) {
  const wcu = await page.evaluate(() => {
    const card = document.querySelector('.sec-why-us .wcu-card');
    const layout = document.querySelector('.sec-why-us .wcu-layout');
    const copy = document.querySelector('.sec-why-us .wcu-copy');
    const header = document.querySelector('.sec-why-us .wcu-header');
    const title = document.querySelector('.sec-why-us .wcu-title');
    const headline = document.querySelector('.sec-why-us .wcu-headline');
    const accent = document.querySelector('.sec-why-us .wcu-title .wcu-accent');
    const kicker = document.querySelector('.sec-why-us .wcu-kicker');
    const artbox = document.querySelector('.sec-why-us .wcu-artbox');
    const artLabel = document.querySelector('.sec-why-us .wcu-art-label');
    const floatCard = document.querySelector('.sec-why-us .wcu-float-card');
    const floatEyebrow = document.querySelector('.sec-why-us .wcu-float-eyebrow');
    const floatDesc = document.querySelector('.sec-why-us .wcu-float-desc');
    return {
      cardBg: card ? getComputedStyle(card).backgroundColor : null,
      headerInsideCopy: Boolean(copy && header && copy.contains(header)),
      copyInsideLayout: Boolean(layout && copy && layout.contains(copy)),
      headerRect: header ? header.getBoundingClientRect() : null,
      titleRect: title ? title.getBoundingClientRect() : null,
      headlineRect: headline ? headline.getBoundingClientRect() : null,
      accentColor: accent ? getComputedStyle(accent).color : null,
      kickerTabindex: kicker ? kicker.getAttribute('tabindex') : 'missing',
      kickerRole: kicker ? kicker.getAttribute('role') : 'missing',
      kickerAriaLabel: kicker ? kicker.getAttribute('aria-label') : 'missing',
      kickerCursor: kicker ? getComputedStyle(kicker).cursor : null,
      artLabelFontSize: artLabel ? parseFloat(getComputedStyle(artLabel).fontSize) : null,
      artLabelDisplay: artLabel ? getComputedStyle(artLabel).display : null,
      artLabelRect: artLabel ? artLabel.getBoundingClientRect() : null,
      floatEyebrowFontSize: floatEyebrow ? parseFloat(getComputedStyle(floatEyebrow).fontSize) : null,
      floatDescFontSize: floatDesc ? parseFloat(getComputedStyle(floatDesc).fontSize) : null,
      floatCardDisplay: floatCard ? getComputedStyle(floatCard).display : null,
      floatCardRect: floatCard ? floatCard.getBoundingClientRect() : null,
      artboxRect: artbox ? artbox.getBoundingClientRect() : null
    };
  });

  assert.ok(wcu.cardBg && wcu.accentColor, `WCU card/accent missing on ${url}`);
  assert.equal(wcu.headerInsideCopy, true, `.wcu-header must sit inside .wcu-copy on ${url}`);
  assert.equal(wcu.copyInsideLayout, true, `.wcu-copy must sit inside .wcu-layout on ${url}`);
  if (wcu.headerRect && wcu.headlineRect) {
    assert.ok(
      wcu.headerRect.bottom <= wcu.headlineRect.top + 1,
      `.wcu-header must precede .wcu-headline inside .wcu-copy on ${url}`
    );
  }
  const accentRatio = contrastRatio(wcu.accentColor, wcu.cardBg);
  assert.ok(accentRatio >= 4.5, `span.wcu-accent contrast ${accentRatio.toFixed(2)} < 4.5 on ${url}`);

  assert.equal(wcu.kickerTabindex, null, `.wcu-kicker must not have tabindex on ${url}`);
  assert.equal(wcu.kickerRole, null, `.wcu-kicker must not have role on ${url}`);
  assert.equal(wcu.kickerAriaLabel, null, `.wcu-kicker must not have aria-label on ${url}`);
  assert.notEqual(wcu.kickerCursor, 'pointer', `.wcu-kicker must not use pointer cursor on ${url}`);

  if (viewport.width <= 768) {
    assert.equal(wcu.floatCardDisplay, 'none', `.wcu-float-card must be hidden <= 860px on ${url}`);
    assert.equal(wcu.artLabelDisplay, 'none', `.wcu-art-label must be hidden <= 860px on ${url}`);
    return;
  }

  if (viewport.width > 860 && wcu.headerRect && wcu.artboxRect) {
    assert.ok(
      wcu.headerRect.right <= wcu.artboxRect.left + 1,
      `.wcu-header must sit in left column beside .wcu-artbox at ${viewport.width}px on ${url}`
    );
    assert.equal(
      rectsOverlap(wcu.headerRect, wcu.artboxRect),
      false,
      `.wcu-header collides with .wcu-artbox at ${viewport.width}px on ${url}`
    );
  }

  assert.ok(wcu.artLabelFontSize >= 11, `.wcu-art-label font-size ${wcu.artLabelFontSize} < 11px on ${url}`);
  assert.ok(wcu.floatEyebrowFontSize >= 9, `.wcu-float-eyebrow font-size ${wcu.floatEyebrowFontSize} < 9px on ${url}`);
  assert.ok(wcu.floatDescFontSize >= 11, `.wcu-float-desc font-size ${wcu.floatDescFontSize} < 11px on ${url}`);
  assert.ok(
    wcu.floatCardRect.left >= wcu.artboxRect.left - 1 &&
      wcu.floatCardRect.right <= wcu.artboxRect.right + 1 &&
      wcu.floatCardRect.top >= wcu.artboxRect.top - 1 &&
      wcu.floatCardRect.bottom <= wcu.artboxRect.bottom + 1,
    `.wcu-float-card overflows .wcu-artbox at ${viewport.width}px on ${url}`
  );
  assert.equal(
    rectsOverlap(wcu.floatCardRect, wcu.artLabelRect),
    false,
    `.wcu-float-card collides with .wcu-art-label at ${viewport.width}px on ${url}`
  );
}

async function verifyBrandsToggleStatic(page, dict, viewport, url) {
  const brand = await page.evaluate(() => {
    const header = document.querySelector('.brand-strip-header');
    const wrapper = document.querySelector('.brand-strip-wrapper');
    const btn = document.getElementById('brandMarqueeToggle');
    const label = btn ? btn.querySelector('.brand-strip-toggle-label') : null;
    if (!header || !wrapper || !btn) return null;
    const cs = getComputedStyle(btn);
    return {
      insideHeader: header.contains(btn),
      outsideWrapper: !wrapper.contains(btn),
      rect: btn.getBoundingClientRect(),
      ariaPressed: btn.getAttribute('aria-pressed'),
      ariaControls: btn.getAttribute('aria-controls'),
      ariaLabel: btn.getAttribute('aria-label'),
      labelText: label ? label.textContent.trim() : '',
      color: cs.color,
      bg: cs.backgroundColor
    };
  });

  assert.ok(brand, `Brand marquee toggle missing on ${url}`);
  assert.equal(brand.insideHeader, true, '#brandMarqueeToggle must sit inside .brand-strip-header');
  assert.equal(brand.outsideWrapper, true, '#brandMarqueeToggle must sit outside .brand-strip-wrapper');
  assert.ok(
    brand.rect.width >= 44 && brand.rect.height >= 44,
    `#brandMarqueeToggle tap target ${brand.rect.width}x${brand.rect.height} < 44x44 at ${viewport.width}px`
  );
  assert.equal(brand.ariaPressed, 'false');
  assert.equal(brand.ariaControls, 'brandStripMarquee');
  assert.equal(brand.labelText, dict.home.brands_marquee_pause);
  assert.equal(brand.ariaLabel, dict.home.brands_marquee_pause_aria);
  assert.ok(contrastRatio(brand.color, brand.bg) >= 4.5, '#brandMarqueeToggle default contrast < 4.5');
}

async function verifyGlobalCtaContrast(page, viewport, url) {
  const defaultState = await page.evaluate(() => {
    const card = document.querySelector('#global-cta .cta-card');
    const title = card ? card.querySelector('.cta-card-title') : null;
    const sub = card ? card.querySelector('.cta-card-sub') : null;
    if (!card || !title || !sub) return null;
    return {
      cardBg: getComputedStyle(card).backgroundColor,
      titleColor: getComputedStyle(title).color,
      subColor: getComputedStyle(sub).color
    };
  });
  assert.ok(defaultState, `#global-cta .cta-card missing on ${url}`);

  for (const [idx, stop] of CTA_GRADIENT_STOPS.entries()) {
    const minRatio = idx < CTA_GRADIENT_STOPS.length - 1 ? 4.5 : 3.0;
    const bg = blendOver(parseColor(defaultState.cardBg), stop);
    const titleRatio = contrastRatioRgb(blendOver(parseColor(defaultState.titleColor), bg), bg);
    const subRatio = contrastRatioRgb(blendOver(parseColor(defaultState.subColor), bg), bg);
    assert.ok(titleRatio >= minRatio, `#global-cta default title contrast ${titleRatio.toFixed(2)} < ${minRatio} on ${url}`);
    assert.ok(subRatio >= minRatio, `#global-cta default sub contrast ${subRatio.toFixed(2)} < ${minRatio} on ${url}`);
  }

  await page.locator('#global-cta .cta-card').first().scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const card = document.querySelector('#global-cta .cta-card');
    const sentinel = document.createElement('button');
    sentinel.type = 'button';
    sentinel.id = 't499-focus-sentinel';
    sentinel.textContent = 'sentinel';
    card.parentNode.insertBefore(sentinel, card);
    sentinel.focus();
  });
  await page.keyboard.press('Tab');
  await page.waitForFunction(
    () => {
      const card = document.querySelector('#global-cta .cta-card');
      return card && getComputedStyle(card).backgroundColor === 'rgb(255, 255, 255)';
    },
    null,
    { timeout: 2000 }
  );

  const focusState = await page.evaluate(() => {
    const card = document.querySelector('#global-cta .cta-card');
    const sentinel = document.getElementById('t499-focus-sentinel');
    const isFocusVisible = card.matches(':focus-visible');
    const cardCs = getComputedStyle(card);
    const titleCs = getComputedStyle(card.querySelector('.cta-card-title'));
    const subCs = getComputedStyle(card.querySelector('.cta-card-sub'));
    if (sentinel) sentinel.remove();
    return {
      isFocusVisible,
      cardBg: cardCs.backgroundColor,
      outlineStyle: cardCs.outlineStyle,
      outlineWidth: parseFloat(cardCs.outlineWidth),
      titleColor: titleCs.color,
      subColor: subCs.color
    };
  });

  assert.equal(focusState.isFocusVisible, true, `#global-cta .cta-card did not enter :focus-visible on Tab (${url})`);
  assert.notEqual(focusState.outlineStyle, 'none', `#global-cta :focus-visible outline missing (${url})`);
  assert.ok(focusState.outlineWidth >= 2, `#global-cta :focus-visible outlineWidth < 2px (${url})`);
  assert.ok(contrastRatio(focusState.titleColor, focusState.cardBg) >= 4.5, `#global-cta :focus-visible title contrast < 4.5 (${url})`);
  assert.ok(contrastRatio(focusState.subColor, focusState.cardBg) >= 4.5, `#global-cta :focus-visible sub contrast < 4.5 (${url})`);

  if (viewport.width < 1440) return;

  await page.evaluate(() => {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  });
  await page.waitForFunction(
    () => {
      const card = document.querySelector('#global-cta .cta-card');
      return card && getComputedStyle(card).backgroundColor !== 'rgb(255, 255, 255)';
    },
    null,
    { timeout: 2000 }
  );
  await page.locator('#global-cta .cta-card').first().hover();
  await page.waitForFunction(
    () => {
      const card = document.querySelector('#global-cta .cta-card');
      return card && getComputedStyle(card).backgroundColor === 'rgb(255, 255, 255)';
    },
    null,
    { timeout: 2000 }
  );

  const hoverState = await page.evaluate(() => {
    const card = document.querySelector('#global-cta .cta-card');
    return {
      cardBg: getComputedStyle(card).backgroundColor,
      titleColor: getComputedStyle(card.querySelector('.cta-card-title')).color,
      subColor: getComputedStyle(card.querySelector('.cta-card-sub')).color
    };
  });
  assert.ok(contrastRatio(hoverState.titleColor, hoverState.cardBg) >= 4.5, `#global-cta :hover title contrast < 4.5 (${url})`);
  assert.ok(contrastRatio(hoverState.subColor, hoverState.cardBg) >= 4.5, `#global-cta :hover sub contrast < 4.5 (${url})`);
}

async function verifyNewsDetailProse(page, viewport, url, checkRichElements = false) {
  const prose = await page.evaluate((withRich) => {
    const el = document.querySelector('.nwd-prose');
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const result = {
      width: rect.width,
      maxWidthCss: getComputedStyle(el).maxWidth,
      overflowChildren: []
    };
    if (!withRich) return result;
    const selectors = ['blockquote', 'pre', 'img', 'table'];
    for (const sel of selectors) {
      const child = el.querySelector(sel);
      if (!child) continue;
      const cRect = child.getBoundingClientRect();
      const cs = getComputedStyle(child);
      result.overflowChildren.push({
        sel,
        rightOverflow: cRect.right > rect.right + 1,
        display: cs.display,
        overflowX: cs.overflowX
      });
    }
    return result;
  }, checkRichElements);

  assert.ok(prose, `.nwd-prose missing on ${url}`);
  if (viewport.width === 1440) {
    assert.ok(prose.width < 840 && prose.width > 300, `.nwd-prose width ${prose.width}px outside ~72ch target on ${url}`);
  }
  if (!checkRichElements) return;

  assert.equal(prose.overflowChildren.length, 4, `Expected blockquote, pre, img, table inside rich prose on ${url}`);
  for (const child of prose.overflowChildren) {
    assert.equal(child.rightOverflow, false, `${child.sel} overflows .nwd-prose at ${viewport.width}px on ${url}`);
    if (child.sel === 'table') {
      assert.equal(child.display, 'block', `.nwd-prose table must be display:block on ${url}`);
      assert.equal(child.overflowX, 'auto', `.nwd-prose table must allow overflow-x:auto on ${url}`);
    }
  }
}

async function withMonitoredPage(browser, url, viewport, extraOpts, fn) {
  const { context, page } = await openAndAssertClean(browser, url, viewport, extraOpts);
  try {
    return await fn(page);
  } finally {
    await context.close();
  }
}

async function runHomepageChecks(browser, baseUrl, viewport, lang) {
  const dict = lang === 'en' ? enDict : idDict;
  const url = `${baseUrl}/?lang=${lang}`;
  await withMonitoredPage(browser, url, viewport, {}, async (page) => {
    await verifyWhyChooseUs(page, viewport, url);
    await verifyBrandsToggleStatic(page, dict, viewport, url);
    await verifyGlobalCtaContrast(page, viewport, url);
  });
}

async function runReducedMotionBrandsCheck(browser, url, viewport) {
  await withMonitoredPage(browser, url, viewport, { reducedMotion: 'reduce' }, async (page) => {
    const rmState = await page.evaluate(() => {
      const btn = document.getElementById('brandMarqueeToggle');
      const track = document.querySelector('.brand-strip-track');
      const dupTrack = document.querySelector('.brand-strip-track[aria-hidden="true"]');
      const marquee = document.getElementById('brandStripMarquee');
      return {
        toggleDisplay: getComputedStyle(btn).display,
        trackAnim: getComputedStyle(track).animationName,
        dupDisplay: dupTrack ? getComputedStyle(dupTrack).display : 'none',
        marqueeWrap: getComputedStyle(marquee).flexWrap
      };
    });
    assert.equal(rmState.toggleDisplay, 'none', 'Toggle must hide under prefers-reduced-motion: reduce');
    assert.equal(rmState.trackAnim, 'none');
    assert.equal(rmState.dupDisplay, 'none');
    assert.equal(rmState.marqueeWrap, 'wrap');
  });
}

async function runNewsProseChecks(browser, baseUrl, viewport, lang) {
  const liveUrl = `${baseUrl}/news/${DETAIL_SLUG}?lang=${lang}`;
  await withMonitoredPage(browser, liveUrl, viewport, {}, async (page) => {
    await verifyNewsDetailProse(page, viewport, liveUrl, false);
  });

  const richUrl = `${baseUrl}/news/${RICH_PROSE_SLUG}?lang=${lang}`;
  await withMonitoredPage(browser, richUrl, viewport, {}, async (page) => {
    await verifyNewsDetailProse(page, viewport, richUrl, true);
  });
}

async function runSecondaryCtaChecks(browser, baseUrl, route, viewport, lang) {
  const url = `${baseUrl}${route}?lang=${lang}`;
  await withMonitoredPage(browser, url, viewport, {}, async (page) => {
    await verifyGlobalCtaContrast(page, viewport, url);
  });
}

async function runContactZeroCardsCheck(browser, baseUrl, viewport, lang) {
  const url = `${baseUrl}/contact?lang=${lang}`;
  await withMonitoredPage(browser, url, viewport, {}, async (page) => {
    const m = await page.evaluate(() => {
      const form = document.querySelector('.contact-card-box')?.getBoundingClientRect();
      const wrap = document.querySelector('.cf-maps-wrap')?.getBoundingClientRect();
      const iframe = document.querySelector('.cf-maps-iframe')?.getBoundingClientRect();
      return {
        officeCount: document.querySelectorAll('.cf-office-card').length,
        formH: form ? form.height : 0,
        wrapH: wrap ? wrap.height : 0,
        iframeH: iframe ? iframe.height : 0
      };
    });
    assert.equal(m.officeCount, 0, `Expected 0 office cards on ${url}`);
    assert.ok(m.wrapH >= 240, `.cf-maps-wrap height ${m.wrapH} < 240px on ${url} (${viewport.width}px)`);
    assert.ok(
      m.iframeH >= m.wrapH - 4,
      `.cf-maps-iframe height ${m.iframeH}px must fill .cf-maps-wrap ${m.wrapH}px on ${url} (${viewport.width}px)`
    );
    if (viewport.width > 1024) {
      assert.ok(
        m.wrapH >= m.formH - 2,
        `.cf-maps-wrap:only-child height ${m.wrapH}px must stretch to form height ${m.formH}px on ${url}`
      );
    }
  });
}

async function runForAllViewportsAndLangs(fn) {
  for (const viewport of VIEWPORTS) {
    for (const lang of LANGS) {
      await fn(viewport, lang);
    }
  }
}

describe('QA Regresi T-494..T-499: WCU, Global CTA, Brands Marquee & News Prose', () => {
  let server;
  let baseUrl;
  let browser;
  let richFixturePost;

  before(async () => {
    const basePost = await postModel.findBySlug(DETAIL_SLUG);
    assert.ok(basePost, `Expected seeded post ${DETAIL_SLUG}`);
    richFixturePost = buildRichProseFixture(basePost);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ headless: true });
  });

  after(async () => {
    try {
      if (browser) await browser.close();
      if (server) await new Promise((resolve) => server.close(resolve));
    } finally {
      await closeSessionStore();
      await pool.end();
    }
  });

  it('1. Homepage 4 viewports x ID/EN passes WCU, Brands toggle, Global CTA contrast & zero overflow/errors', async () => {
    await runForAllViewportsAndLangs((viewport, lang) => runHomepageChecks(browser, baseUrl, viewport, lang));
  });

  it('2. Brands marquee manual pause persists across modal open/close & respects prefers-reduced-motion (ID/EN)', async () => {
    for (const lang of LANGS) {
      const dict = lang === 'en' ? enDict : idDict;
      const url = `${baseUrl}/?lang=${lang}`;
      await withMonitoredPage(browser, url, { width: 1440, height: 900 }, {}, async (page) => {
        await page.locator('#brandMarqueeToggle').click();
        const pausedState = await page.evaluate(() => {
          const btn = document.getElementById('brandMarqueeToggle');
          const wrapper = document.querySelector('.brand-strip-wrapper');
          const track = document.querySelector('.brand-strip-track');
          const label = btn.querySelector('.brand-strip-toggle-label');
          const cs = getComputedStyle(btn);
          return {
            isPaused: wrapper.classList.contains('is-paused'),
            ariaPressed: btn.getAttribute('aria-pressed'),
            ariaLabel: btn.getAttribute('aria-label'),
            labelText: label.textContent.trim(),
            animState: getComputedStyle(track).animationPlayState,
            color: cs.color,
            bg: cs.backgroundColor
          };
        });
        assert.equal(pausedState.isPaused, true);
        assert.equal(pausedState.ariaPressed, 'true');
        assert.equal(pausedState.labelText, dict.home.brands_marquee_play);
        assert.equal(pausedState.ariaLabel, dict.home.brands_marquee_play_aria);
        assert.equal(pausedState.animState, 'paused');
        assert.ok(contrastRatio(pausedState.color, pausedState.bg) >= 4.5, 'Paused toggle contrast < 4.5');

        await page.locator('.brand-strip-track:not([aria-hidden="true"]) .js-brand-preview-trigger').first().click();
        await page.waitForSelector('#brandPreviewModal.is-open', { state: 'visible', timeout: 2000 });
        await page.locator('#brandModalCloseBtn').click();
        await page.waitForFunction(
          () => !document.getElementById('brandPreviewModal').classList.contains('is-open'),
          null,
          { timeout: 2000 }
        );

        const afterModal = await page.evaluate(() => {
          const btn = document.getElementById('brandMarqueeToggle');
          const wrapper = document.querySelector('.brand-strip-wrapper');
          const track = document.querySelector('.brand-strip-track');
          return {
            isPaused: wrapper.classList.contains('is-paused'),
            ariaPressed: btn.getAttribute('aria-pressed'),
            animState: getComputedStyle(track).animationPlayState
          };
        });
        assert.equal(afterModal.isPaused, true, 'Manual pause must persist after modal closes');
        assert.equal(afterModal.ariaPressed, 'true');
        assert.equal(afterModal.animState, 'paused');

        await page.locator('#brandMarqueeToggle').click();
        const resumedPressed = await page.getAttribute('#brandMarqueeToggle', 'aria-pressed');
        assert.equal(resumedPressed, 'false');
      });

      for (const vp of [{ width: 320, height: 667 }, { width: 1440, height: 900 }]) {
        await runReducedMotionBrandsCheck(browser, url, vp);
      }
    }
  });

  it('3. News detail /news/:slug & rich prose fixture stay <= 72ch on 1440px with 0 overflow across 320-1440px', async () => {
    const origFindBySlug = postModel.findBySlug;
    postModel.findBySlug = async (slug) => {
      if (slug === RICH_PROSE_SLUG) return richFixturePost;
      return origFindBySlug.call(postModel, slug);
    };

    try {
      await runForAllViewportsAndLangs((viewport, lang) => runNewsProseChecks(browser, baseUrl, viewport, lang));
    } finally {
      postModel.findBySlug = origFindBySlug;
    }
  });

  it('4. Secondary public pages (/about & /products, ID/EN) pass zero overflow and #global-cta contrast across 320-1440px', async () => {
    const origGetAll = settingModel.getAll;
    settingModel.getAll = async () => {
      const settings = await origGetAll.call(settingModel);
      const pages = JSON.parse(settings.global_cta_pages_json || '{}');
      return {
        ...settings,
        global_cta_pages_json: JSON.stringify({ ...pages, about: 1, products: 1 })
      };
    };
    clearSettingsCache();

    try {
      await runForAllViewportsAndLangs(async (viewport, lang) => {
        await runSecondaryCtaChecks(browser, baseUrl, '/about', viewport, lang);
        await runSecondaryCtaChecks(browser, baseUrl, '/products', viewport, lang);
      });
    } finally {
      settingModel.getAll = origGetAll;
      clearSettingsCache();
    }
  });

  it('5. Contact page with 0 active address cards fills .cf-maps-wrap cleanly across 320-1440px (ID/EN)', async () => {
    const origGetAll = settingModel.getAll;
    settingModel.getAll = async () => {
      const settings = await origGetAll.call(settingModel);
      return { ...settings, office_card_visible: '0', factory_card_visible: '0' };
    };
    clearSettingsCache();

    try {
      for (const viewport of [...VIEWPORTS, { width: 1024, height: 768 }]) {
        await runContactZeroCardsCheck(browser, baseUrl, viewport, 'id');
        await runContactZeroCardsCheck(browser, baseUrl, viewport, 'en');
      }
    } finally {
      settingModel.getAll = origGetAll;
      clearSettingsCache();
    }
  });
});
