import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import http from 'node:http';
import { chromium } from 'playwright';
import app from '../app.js';
import { pool } from '../config/database.js';
import { closeSessionStore } from '../config/session.js';

const DESKTOP_VIEWPORTS = [
  { width: 1024, height: 768 },
  { width: 1440, height: 900 }
];
const MOBILE_VIEWPORTS = [
  { width: 320, height: 667 },
  { width: 375, height: 812 },
  { width: 768, height: 1024 }
];
const ALL_VIEWPORTS = [...MOBILE_VIEWPORTS, ...DESKTOP_VIEWPORTS];
const LANGS = ['id', 'en'];
const MAX_TITLE_TO_HEADLINE_GAP_PX = 96;

function rectsOverlap(a, b) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

function isNeutralTransform(value) {
  if (!value || value === 'none') return true;
  const nums = value.match(/-?\d+(\.\d+)?(e[-+]?\d+)?/gi);
  if (!nums) return false;
  const parsed = nums.map(Number);
  if (value.startsWith('matrix3d(') && parsed.length === 16) {
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    return identity.every((expected, idx) => Math.abs(parsed[idx] - expected) < 0.01);
  }
  if (value.startsWith('matrix(') && parsed.length === 6) {
    const identity = [1, 0, 0, 1, 0, 0];
    return identity.every((expected, idx) => Math.abs(parsed[idx] - expected) < 0.01);
  }
  return false;
}

async function openMonitoredPage(browser, url, viewport, extraOpts = {}) {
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

async function withMonitoredPage(browser, url, viewport, extraOpts, fn) {
  const { context, page } = await openMonitoredPage(browser, url, viewport, extraOpts);
  try {
    return await fn(page);
  } finally {
    await context.close();
  }
}

async function readWcuLayoutMetrics(page) {
  return page.evaluate(() => {
    const layout = document.querySelector('.sec-why-us .wcu-layout');
    const copy = document.querySelector('.sec-why-us .wcu-copy');
    const header = document.querySelector('.sec-why-us .wcu-header');
    const title = document.querySelector('.sec-why-us .wcu-title');
    const headline = document.querySelector('.sec-why-us .wcu-headline');
    const artbox = document.querySelector('.sec-why-us .wcu-artbox');
    return {
      headerInCopy: Boolean(copy && header && copy.contains(header)),
      copyInLayout: Boolean(layout && copy && layout.contains(copy)),
      copyRect: copy ? copy.getBoundingClientRect() : null,
      headerRect: header ? header.getBoundingClientRect() : null,
      titleRect: title ? title.getBoundingClientRect() : null,
      headlineRect: headline ? headline.getBoundingClientRect() : null,
      artboxRect: artbox ? artbox.getBoundingClientRect() : null
    };
  });
}

function assertDesktopLayout(m, viewport, url) {
  assert.ok(m.headerRect && m.artboxRect && m.copyRect, `Missing WCU rects on ${url}`);
  assert.ok(
    m.headerRect.right <= m.artboxRect.left + 1,
    `.wcu-header must sit in left column beside .wcu-artbox at ${viewport.width}px on ${url}`
  );
  assert.equal(
    rectsOverlap(m.headerRect, m.artboxRect),
    false,
    `.wcu-header overlaps .wcu-artbox at ${viewport.width}px on ${url}`
  );
  assert.ok(
    m.copyRect.top < m.artboxRect.bottom && m.copyRect.bottom > m.artboxRect.top,
    `.wcu-copy must align vertically beside .wcu-artbox at ${viewport.width}px on ${url}`
  );
  assert.ok(m.titleRect && m.headlineRect, `Missing .wcu-title or .wcu-headline on ${url}`);
  const titleToHeadlineGap = m.headlineRect.top - m.titleRect.bottom;
  assert.ok(
    titleToHeadlineGap >= 0 && titleToHeadlineGap <= MAX_TITLE_TO_HEADLINE_GAP_PX,
    `Unexpected gap (${titleToHeadlineGap.toFixed(1)}px) between .wcu-title and .wcu-headline at ${viewport.width}px on ${url}`
  );
}

function assertMobileLayout(m, viewport, url) {
  assert.ok(m.copyRect && m.artboxRect, `Missing mobile WCU rects on ${url}`);
  assert.ok(
    m.copyRect.bottom <= m.artboxRect.top + 1,
    `.wcu-copy should stack above .wcu-artbox at ${viewport.width}px on ${url}`
  );
}

async function sampleRingStyles(page, sampleCount = 6, intervalMs = 110) {
  const samples = [];
  for (let i = 0; i < sampleCount; i += 1) {
    const snap = await page.evaluate(() => {
      const ring = document.querySelector('.sec-why-us .wcu-eyebrow-ring');
      if (!ring) return null;
      const cs = getComputedStyle(ring);
      return { transform: cs.transform, opacity: cs.opacity };
    });
    assert.ok(snap, 'Missing .wcu-eyebrow-ring');
    samples.push(snap);
    if (i < sampleCount - 1) await page.waitForTimeout(intervalMs);
  }
  return samples;
}

async function readIconTransform(page) {
  return page.evaluate(() => {
    const target = document.querySelector('.sec-why-us .wcu-kicker-svg') ||
      document.querySelector('.sec-why-us .wcu-kicker-icon');
    return target ? getComputedStyle(target).transform : null;
  });
}

describe('T-675: Verifikasi Layout Desktop/Mobile & Animasi GSAP Seksi WCU', () => {
  let server;
  let baseUrl;
  let browser;

  before(async () => {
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

  it('1. Layout WCU bebas overflow/error pada Desktop (1024, 1440) & Mobile (320, 375, 768) untuk ID & EN', async () => {
    for (const viewport of ALL_VIEWPORTS) {
      for (const lang of LANGS) {
        const url = `${baseUrl}/?lang=${lang}`;
        await withMonitoredPage(browser, url, viewport, {}, async (page) => {
          const m = await readWcuLayoutMetrics(page);
          assert.equal(m.headerInCopy, true, `.wcu-header must live inside .wcu-copy on ${url}`);
          assert.equal(m.copyInLayout, true, `.wcu-copy must live inside .wcu-layout on ${url}`);
          if (viewport.width > 860) assertDesktopLayout(m, viewport, url);
          else assertMobileLayout(m, viewport, url);
        });
      }
    }
  });

  it('2. Kontrak GSAP bullet .wcu-eyebrow-ring aktif di viewport & statis pada reducedMotion: reduce', async () => {
    const url = `${baseUrl}/?lang=id`;

    await withMonitoredPage(browser, url, { width: 1440, height: 900 }, { reducedMotion: 'no-preference' }, async (page) => {
      const domContract = await page.evaluate(() => {
        const section = document.querySelector('.sec-why-us');
        const dot = section ? section.querySelector('.wcu-eyebrow-dot') : null;
        const ring = dot ? dot.querySelector('.wcu-eyebrow-ring') : null;
        const core = dot ? dot.querySelector('.wcu-eyebrow-core') : null;
        return {
          hasGsapReady: Boolean(section && section.classList.contains('is-wcu-gsap-ready')),
          dotAriaHidden: dot ? dot.getAttribute('aria-hidden') : null,
          hasRing: Boolean(ring),
          hasCore: Boolean(core)
        };
      });

      assert.equal(domContract.dotAriaHidden, 'true', '.wcu-eyebrow-dot must have aria-hidden="true"');
      assert.equal(domContract.hasRing, true, '.wcu-eyebrow-ring must be rendered inside .wcu-eyebrow-dot');
      assert.equal(domContract.hasCore, true, '.wcu-eyebrow-core must be rendered inside .wcu-eyebrow-dot');
      assert.equal(domContract.hasGsapReady, true, '.sec-why-us must have .is-wcu-gsap-ready in normal motion');

      await page.locator('.sec-why-us').scrollIntoViewIfNeeded();
      await page.waitForTimeout(180);
      const samples = await sampleRingStyles(page, 6, 120);
      const uniqueTransforms = new Set(samples.map((s) => s.transform));
      const uniqueOpacities = new Set(samples.map((s) => s.opacity));

      assert.ok(
        uniqueTransforms.size > 1 || uniqueOpacities.size > 1,
        `Expected .wcu-eyebrow-ring transform/opacity to animate in viewport, got: ${JSON.stringify(samples)}`
      );
    });

    await withMonitoredPage(browser, url, { width: 1440, height: 900 }, { reducedMotion: 'reduce' }, async (page) => {
      await page.locator('.sec-why-us').scrollIntoViewIfNeeded();
      await page.waitForTimeout(320);

      const reduced = await page.evaluate(() => {
        const section = document.querySelector('.sec-why-us');
        const ring = section ? section.querySelector('.wcu-eyebrow-ring') : null;
        return {
          hasGsapReady: Boolean(section && section.classList.contains('is-wcu-gsap-ready')),
          transform: ring ? getComputedStyle(ring).transform : null
        };
      });

      assert.equal(reduced.hasGsapReady, false, '.is-wcu-gsap-ready must be inactive under reducedMotion: reduce');
      assert.equal(reduced.transform, 'none', '.wcu-eyebrow-ring must stay transform: none under reducedMotion: reduce');
    });
  });

  it('3. Kontrak GSAP hover .wcu-kicker-icon aktif di desktop & bebas sticky hover di mobile touch (375px)', async () => {
    const url = `${baseUrl}/?lang=id`;

    await withMonitoredPage(browser, url, { width: 1440, height: 900 }, { hasTouch: false }, async (page) => {
      const kicker = page.locator('.sec-why-us .wcu-kicker');
      await kicker.scrollIntoViewIfNeeded();

      const beforeTransform = await readIconTransform(page);
      assert.equal(isNeutralTransform(beforeTransform), true, `Expected neutral icon transform before hover, got ${beforeTransform}`);

      await kicker.hover();
      await page.waitForTimeout(180);
      const hoverTransform = await readIconTransform(page);
      assert.equal(
        isNeutralTransform(hoverTransform),
        false,
        `Expected .wcu-kicker-icon/.wcu-kicker-svg transform to animate on desktop hover, got ${hoverTransform}`
      );

      await page.mouse.move(12, 12);
      await page.waitForTimeout(420);
      const afterTransform = await readIconTransform(page);
      assert.equal(
        isNeutralTransform(afterTransform),
        true,
        `Expected .wcu-kicker-icon/.wcu-kicker-svg transform to return neutral on mouse leave, got ${afterTransform}`
      );
    });

    await withMonitoredPage(
      browser,
      url,
      { width: 375, height: 812 },
      { hasTouch: true, isMobile: true },
      async (page) => {
        const kicker = page.locator('.sec-why-us .wcu-kicker');
        await kicker.scrollIntoViewIfNeeded();
        await kicker.tap();
        await page.waitForTimeout(300);

        const afterTapTransform = await readIconTransform(page);
        assert.equal(
          isNeutralTransform(afterTapTransform),
          true,
          `Mobile touch tap must not trigger sticky hover on .wcu-kicker-icon, got ${afterTapTransform}`
        );
      }
    );
  });
});
