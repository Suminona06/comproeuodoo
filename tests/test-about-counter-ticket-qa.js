import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import app from '../app.js';
import pool from '../config/database.js';

const VIEWPORTS = [
  { name: '320x640', width: 320, height: 640 },
  { name: '375x812', width: 375, height: 812 },
  { name: '480x800', width: 480, height: 800 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '1440x900', width: 1440, height: 900 }
];

const LANGS = [
  { code: 'id', path: '/about' },
  { code: 'en', path: '/about?lang=en' }
];

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

function attachMonitors(page, errors) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.console.push(msg.text());
  });
  page.on('pageerror', (err) => {
    errors.page.push(err.message);
  });
  page.on('response', (res) => {
    if (res.url().includes('.css') && res.status() >= 400) {
      errors.css.push(`${res.status()} ${res.url()}`);
    }
  });
}

function relativeLuminance(rgb) {
  const lin = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(fgRgb, bgRgb) {
  const l1 = relativeLuminance(fgRgb);
  const l2 = relativeLuminance(bgRgb);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function compositeOver(fgRgb, alpha, bgRgb) {
  return fgRgb.map((c, idx) => c * alpha + bgRgb[idx] * (1 - alpha));
}

function verifyTicketContrast() {
  const white = [255, 255, 255];
  const scrim = [7, 31, 23];
  const lightSample = [248, 250, 252];
  const darkSample = [7, 31, 23];
  const alphas = [
    { label: 'idle-bottom', alpha: 0.60 },
    { label: 'active-bottom', alpha: 0.78 }
  ];
  for (const { label, alpha } of alphas) {
    for (const bg of [lightSample, darkSample]) {
      const composited = compositeOver(scrim, alpha, bg);
      const ratio = contrastRatio(white, composited);
      assert.ok(ratio >= 4.5, `WCAG AA contrast failed for ${label}: ${ratio.toFixed(2)}`);
    }
  }
}

async function measureCounterGeometry(page) {
  return page.evaluate(() => {
    const q1 = document.querySelector('.abt-cnt-card--q1')?.getBoundingClientRect();
    const q2 = document.querySelector('.abt-cnt-card--q2')?.getBoundingClientRect();
    const q3 = document.querySelector('.abt-cnt-card--q3')?.getBoundingClientRect();
    const q4 = document.querySelector('.abt-cnt-card--q4')?.getBoundingClientRect();
    const badges = document.querySelector('.abt-cnt-badges')?.getBoundingClientRect();
    if (!q1 || !q2 || !q3 || !q4 || !badges) return null;

    const gapCenterX = (q1.right + q2.left) / 2;
    const gapCenterY = (q1.bottom + q3.top) / 2;
    const badgesCenterX = (badges.left + badges.right) / 2;
    const badgesCenterY = (badges.top + badges.bottom) / 2;
    return {
      row1Delta: Math.abs(q1.height - q2.height),
      row2Delta: Math.abs(q3.height - q4.height),
      rowCrossDelta: Math.abs(q1.height - q3.height),
      offsetX: Math.abs(badgesCenterX - gapCenterX),
      offsetY: Math.abs(badgesCenterY - gapCenterY)
    };
  });
}

async function assertCounterSymmetry(page, label) {
  const m = await measureCounterGeometry(page);
  assert.ok(m, `[${label}] Counter 2x2 elements missing`);
  assert.ok(m.row1Delta <= 0.5, `[${label}] Row 1 height delta ${m.row1Delta}px > 0.5px`);
  assert.ok(m.row2Delta <= 0.5, `[${label}] Row 2 height delta ${m.row2Delta}px > 0.5px`);
  assert.ok(m.rowCrossDelta <= 0.5, `[${label}] Row 1 vs 2 height delta ${m.rowCrossDelta}px > 0.5px`);
  assert.ok(m.offsetX <= 1, `[${label}] Badge X offset ${m.offsetX}px > 1px`);
  assert.ok(m.offsetY <= 1, `[${label}] Badge Y offset ${m.offsetY}px > 1px`);
}

async function testCounterEdgeCases(page, label) {
  const originalLabel = await page.locator('.abt-cnt-card--q1 .abt-cnt-label').textContent();
  await page.evaluate(() => {
    const el = document.querySelector('.abt-cnt-card--q1 .abt-cnt-label');
    if (el) el.textContent = 'Label Simulasi Panjang Tiga Baris Untuk Uji Simetri';
  });
  await assertCounterSymmetry(page, `${label}-long-label`);
  await page.evaluate((orig) => {
    const el = document.querySelector('.abt-cnt-card--q1 .abt-cnt-label');
    if (el && orig !== null) el.textContent = orig;
  }, originalLabel);

  const card = page.locator('.abt-cnt-card--q1');
  await card.scrollIntoViewIfNeeded();
  const beforeTop = await card.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await card.hover();
  const afterTop = await card.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  assert.equal(Math.abs(afterTop - beforeTop), 0, `[${label}] Counter hover vertical drift detected`);

  const quadOff = await page.evaluate(() => {
    const grid = document.querySelector('.abt-cnt-grid');
    const q4 = document.querySelector('.abt-cnt-card--q4');
    const badges = document.querySelector('.abt-cnt-badges');
    if (!grid || !q4 || !badges) return null;
    grid.classList.remove('abt-cnt-grid--quad');
    q4.hidden = true;
    badges.hidden = true;
    const mask = getComputedStyle(document.querySelector('.abt-cnt-card--q1')).maskImage;
    const badgesHidden = badges.hidden;
    grid.classList.add('abt-cnt-grid--quad');
    q4.hidden = false;
    badges.hidden = false;
    return { mask, badgesHidden };
  });
  assert.ok(quadOff && quadOff.mask === 'none' && quadOff.badgesHidden, `[${label}] <4 stats fallback check failed`);
}

async function testTicketOverlayAndInteraction(page, label, isDesktop) {
  const overlays = await page.evaluate(() => {
    const idle = document.querySelector('.abt-tkt-panel:not(.is-active) .abt-tkt-overlay');
    const active = document.querySelector('.abt-tkt-panel.is-active .abt-tkt-overlay');
    return {
      idleBg: idle ? getComputedStyle(idle).backgroundImage : '',
      activeBg: active ? getComputedStyle(active).backgroundImage : ''
    };
  });
  assert.ok(overlays.idleBg && overlays.activeBg, `[${label}] Missing T-I-C-K-E-T overlay background`);
  assert.notEqual(overlays.idleBg, overlays.activeBg, `[${label}] Inactive vs active overlay must differ`);
  if (isDesktop) {
    assert.ok(overlays.activeBg.includes('0.1'), `[${label}] Active desktop overlay should clear subject zone`);
  }

  await page.locator('.abt-tkt-panel[data-index="0"]').click();
  await assertPanelActive(page, 0, `${label}-click`);

  await page.locator('.abt-tkt-panel[data-index="0"]').focus();
  await page.keyboard.press('ArrowRight');
  await assertPanelActive(page, 1, `${label}-ArrowRight`);

  await page.keyboard.press('ArrowLeft');
  await assertPanelActive(page, 0, `${label}-ArrowLeft`);

  await page.locator('.abt-tkt-panel[data-index="3"]').focus();
  await page.keyboard.press('Space');
  await assertPanelActive(page, 3, `${label}-Space`);

  await page.locator('.abt-tkt-dot[data-dot-index="4"]').focus();
  await page.keyboard.press('Enter');
  await assertPanelActive(page, 4, `${label}-dot-Enter`);

  await page.locator('.abt-tkt-dot[data-dot-index="2"]').click();
  await assertPanelActive(page, 2, `${label}-dot-click`);
}

async function assertPanelActive(page, idx, label) {
  const isActive = await page.locator(`.abt-tkt-panel[data-index="${idx}"]`).evaluate((el) =>
    el.classList.contains('is-active') && el.getAttribute('aria-selected') === 'true'
  );
  assert.equal(isActive, true, `[${label}] Panel ${idx} should be active`);
}

async function testAboutRegressionSections(page, label) {
  await assertVisible(page, 'header, .navbar', `${label}-navbar`);
  await assertVisible(page, 'footer', `${label}-footer`);
  await assertVisible(page, '.sec-vm', `${label}-vision-mission`);

  const descBtn = page.locator('.abt-htl-sort-btn[data-sort-dir="desc"]');
  if (await descBtn.count()) {
    await descBtn.click();
    assert.equal(await descBtn.getAttribute('aria-pressed'), 'true', `[${label}] Timeline sort failed`);
  }
  const yearPill = page.locator('.abt-htl-year-pill').nth(1);
  if (await yearPill.count()) {
    await yearPill.click();
    await page.waitForFunction(
      () => document.querySelectorAll('.abt-htl-year-pill')[1]?.classList.contains('is-active'),
      null,
      { timeout: 3000 }
    );
    assert.equal(await yearPill.evaluate((el) => el.classList.contains('is-active')), true, `[${label}] Year pill failed`);
  }

  const nextBtn = page.locator('#bentoNext');
  if (await nextBtn.count() && await nextBtn.isEnabled()) {
    await nextBtn.click();
    assert.equal(await page.locator('#bentoCur').textContent(), '02', `[${label}] Bento pagination failed`);
  }

  const tile = page.locator('.abt-gal-tile').first();
  if (await tile.count()) {
    await tile.click();
    await page.locator('.pswp--open').waitFor({ state: 'visible', timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.locator('.pswp--open').waitFor({ state: 'hidden', timeout: 5000 });
  }
}

async function assertVisible(page, selector, label) {
  const visible = await page.locator(selector).first().isVisible();
  assert.equal(visible, true, `[${label}] Expected ${selector} to be visible`);
}

async function testReducedMotion(browser, baseUrl) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${baseUrl}/about`, { waitUntil: 'load' });
  const durations = await page.evaluate(() => ({
    card: getComputedStyle(document.querySelector('.abt-cnt-card')).transitionDuration,
    panel: getComputedStyle(document.querySelector('.abt-tkt-panel')).transitionDuration
  }));
  assert.ok(parseFloat(durations.card) <= 0.001, `Counter card transition too long: ${durations.card}`);
  assert.ok(parseFloat(durations.panel) <= 0.001, `Ticket panel transition too long: ${durations.panel}`);
  await context.close();
}

async function runViewportAudit(browser, baseUrl, lang, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await context.newPage();
  const errors = { console: [], page: [], css: [] };
  attachMonitors(page, errors);

  const res = await page.goto(`${baseUrl}${lang.path}`, { waitUntil: 'load' });
  assert.equal(res.status(), 200, `[${lang.code} ${vp.name}] Expected 200`);
  await page.evaluate(() => document.fonts?.ready);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 0, `[${lang.code} ${vp.name}] Horizontal overflow: ${overflow}px`);

  const label = `${lang.code}-${vp.name}`;
  await assertCounterSymmetry(page, label);
  if (vp.width === 1440 || vp.width === 375) {
    await testCounterEdgeCases(page, label);
    await testTicketOverlayAndInteraction(page, label, vp.width >= 1025);
  }
  if (vp.width === 1440) {
    await testAboutRegressionSections(page, label);
  }

  assert.deepEqual(errors.console, [], `[${label}] Console errors: ${errors.console.join('; ')}`);
  assert.deepEqual(errors.page, [], `[${label}] Page errors: ${errors.page.join('; ')}`);
  assert.deepEqual(errors.css, [], `[${label}] Failed CSS: ${errors.css.join('; ')}`);
  await context.close();
}

async function runAllViewports(browser, baseUrl) {
  for (const lang of LANGS) {
    for (const vp of VIEWPORTS) {
      await runViewportAudit(browser, baseUrl, lang, vp);
    }
  }
}

async function runAboutQa() {
  verifyTicketContrast();
  const { server, baseUrl } = await startServer();
  const browser = await chromium.launch({ headless: true });

  try {
    await runAllViewports(browser, baseUrl);
    await testReducedMotion(browser, baseUrl);
    console.log('About Counter & T-I-C-K-E-T Playwright QA PASSED across 6 viewports x 2 languages.');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
}

runAboutQa().catch((err) => {
  console.error('About Counter & T-I-C-K-E-T QA FAILED:', err);
  process.exit(1);
});
