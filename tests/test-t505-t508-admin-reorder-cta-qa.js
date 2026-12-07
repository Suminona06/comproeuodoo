import assert from 'node:assert/strict';
import path from 'node:path';
import http from 'node:http';
import { describe, it, before, after } from 'node:test';
import ejs from 'ejs';
import { chromium } from 'playwright';
import app from '../app.js';
import { pool } from '../config/database.js';
import { clearSettingsCache } from '../middleware/settingsMiddleware.js';

const VIEWPORTS = [
  { name: '320px', width: 320, height: 800 },
  { name: '375px', width: 375, height: 812 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1024px', width: 1024, height: 800 },
  { name: '1440px', width: 1440, height: 900 }
];

const LANGS = ['id', 'en'];
const CTA_PARTIAL = path.resolve('views/partials/cta-global.ejs');
const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL || 'admin@euodoo.com';
const ADMIN_PASS = process.env.TEST_ADMIN_PASS || 'AdminEuodoo2026!';

const BASE_CTA_DATA = {
  is_active: 1,
  title_id: 'Mulai Kemitraan',
  title_en: 'Start Partnership',
  subtitle_id: 'Konsultasi teknis kemasan.',
  subtitle_en: 'Packaging technical consultation.',
  btn1_title_id: 'Hubungi Kami',
  btn1_title_en: 'Contact Us',
  btn1_sub_id: 'RFQ',
  btn1_sub_en: 'RFQ',
  btn1_url: '/contact',
  btn2_title_id: 'WhatsApp',
  btn2_title_en: 'WhatsApp',
  btn2_sub_id: 'Cepat',
  btn2_sub_en: 'Fast',
  btn2_url: ''
};

function toLinear(channel) {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function parseRgb(rgbString) {
  const nums = rgbString.match(/\d+(\.\d+)?/g);
  assert.ok(nums && nums.length >= 3, `Invalid RGB value: ${rgbString}`);
  return nums.slice(0, 4).map(Number);
}

function blendOver(fgRgb, bgRgb) {
  const alpha = fgRgb.length === 4 ? fgRgb[3] : 1;
  if (alpha >= 0.999) return fgRgb.slice(0, 3);
  return [0, 1, 2].map((i) => fgRgb[i] * alpha + bgRgb[i] * (1 - alpha));
}

function contrastRatio(fgString, bgString) {
  const bg = parseRgb(bgString).slice(0, 3);
  const fg = blendOver(parseRgb(fgString), bg);
  const [r1, g1, b1] = fg.map(toLinear);
  const [r2, g2, b2] = bg.map(toLinear);
  const l1 = 0.2126 * r1 + 0.7152 * g1 + 0.0722 * b1;
  const l2 = 0.2126 * r2 + 0.7152 * g2 + 0.0722 * b2;
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

async function setGlobalCtaConfig(pagesObj, isActive = '1') {
  await pool.query('UPDATE settings SET setting_value = ? WHERE setting_key = ?', [
    JSON.stringify(pagesObj),
    'global_cta_pages_json'
  ]);
  await pool.query('UPDATE settings SET setting_value = ? WHERE setting_key = ?', [
    isActive,
    'global_cta_is_active'
  ]);
  clearSettingsCache();
}

async function createMonitoredPage(browser, viewport, authCookies = null) {
  const context = await browser.newContext({ viewport });
  if (authCookies) await context.addCookies(authCookies);
  const page = await context.newPage();
  const state = { consoleErrors: [], pageErrors: [], failedAssets: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      if (msg.text().includes('status of 404 (Not Found)')) return;
      state.consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => state.pageErrors.push(err.message));
  page.on('response', (res) => {
    const reqType = res.request().resourceType();
    if (reqType !== 'document' && res.status() === 404) {
      state.failedAssets.push(`${res.status()} ${res.url()}`);
    }
  });
  return { context, page, state };
}

async function loginAdminCookies(browser, baseUrl) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${baseUrl}/admin/login`, { waitUntil: 'networkidle' });
  await page.fill('input[name="email"]', ADMIN_EMAIL);
  await page.fill('input[name="password"]', ADMIN_PASS);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.click('button[type="submit"]')
  ]);
  assert.ok(!page.url().includes('/admin/login'), 'Admin login failed');
  const cookies = await context.cookies();
  await context.close();
  return cookies;
}

function assertCleanState(state, label) {
  assert.equal(state.consoleErrors.length, 0, `[${label}] Console errors: ${state.consoleErrors.join(' | ')}`);
  assert.equal(state.pageErrors.length, 0, `[${label}] Page errors: ${state.pageErrors.join(' | ')}`);
  assert.equal(state.failedAssets.length, 0, `[${label}] 404 assets: ${state.failedAssets.join(' | ')}`);
}

async function assertPublicRouteCta(page, url, expectedCtaVisible, activeNavHref, expectedNavLabel) {
  await page.goto(url, { waitUntil: 'load' });
  const result = await page.evaluate((navHref) => {
    const ctaEl = document.getElementById('global-cta');
    const activeLinks = Array.from(document.querySelectorAll('.nav-link.active')).map((a) => ({
      href: a.getAttribute('href'),
      text: a.textContent.trim()
    }));
    const targetNav = activeLinks.find((l) => l.href === navHref);
    return {
      ctaCount: ctaEl ? 1 : 0,
      activeLinks,
      hasTargetNavActive: Boolean(targetNav),
      targetNavText: targetNav?.text || ''
    };
  }, activeNavHref);

  assert.equal(result.ctaCount, expectedCtaVisible ? 1 : 0, `CTA visibility mismatch at ${url}`);
  if (activeNavHref) {
    assert.equal(result.hasTargetNavActive, true, `Expected .nav-link.active for ${activeNavHref} at ${url}, got ${JSON.stringify(result.activeLinks)}`);
    assert.equal(result.targetNavText, expectedNavLabel, `Nav label mismatch at ${url}`);
  }
}

async function collectOrderBtnMetrics(page, scopeSelector) {
  return page.evaluate((scope) => {
    const root = document.querySelector(scope);
    if (!root) return null;
    const pickStyle = (btn) => {
      if (!btn) return null;
      const rect = btn.getBoundingClientRect();
      const cs = getComputedStyle(btn);
      const svg = btn.querySelector('svg');
      return {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        borderRadius: cs.borderRadius,
        backgroundColor: cs.backgroundColor,
        borderColor: cs.borderColor,
        color: cs.color,
        ariaLabel: btn.getAttribute('aria-label') || '',
        title: btn.getAttribute('title') || '',
        disabled: btn.disabled,
        hasSvg: Boolean(svg),
        svgClass: svg?.getAttribute('class') || ''
      };
    };
    const moveEnabled = root.querySelector('.adm-order-btn--move:not(:disabled)');
    const moveDisabled = root.querySelector('.adm-order-btn--move:disabled');
    const delBtn = root.querySelector('.adm-order-btn--delete');
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      moveEnabled: pickStyle(moveEnabled),
      moveDisabled: pickStyle(moveDisabled),
      delBtn: pickStyle(delBtn)
    };
  }, scopeSelector);
}

function assertOrderMetricsValid(metrics, label, expectedSize) {
  assert.ok(metrics, `[${label}] Missing order button scope`);
  assert.ok(metrics.overflow <= 1, `[${label}] Horizontal overflow: ${metrics.overflow}px`);
  for (const [key, style] of [['moveEnabled', metrics.moveEnabled], ['moveDisabled', metrics.moveDisabled], ['delBtn', metrics.delBtn]]) {
    assert.ok(style, `[${label}] Missing ${key} button`);
    assert.equal(style.width, expectedSize, `[${label} ${key}] Expected width ${expectedSize}, got ${style.width}`);
    assert.equal(style.height, expectedSize, `[${label} ${key}] Expected height ${expectedSize}, got ${style.height}`);
    assert.ok(style.ariaLabel.length > 0, `[${label} ${key}] Empty aria-label`);
    assert.ok(style.title.length > 0, `[${label} ${key}] Empty title`);
    assert.equal(style.hasSvg, true, `[${label} ${key}] Missing SVG icon`);
  }
  assert.equal(metrics.moveDisabled.disabled, true, `[${label}] Boundary move button must be disabled`);
  assert.ok(
    contrastRatio(metrics.moveEnabled.color, metrics.moveEnabled.backgroundColor) >= 3.0,
    `[${label}] moveEnabled contrast < 3.0`
  );
  assert.ok(
    contrastRatio(metrics.delBtn.color, metrics.delBtn.backgroundColor) >= 3.0,
    `[${label}] delBtn contrast < 3.0`
  );
}

function assertComputedParity(a, b, label) {
  const keys = ['width', 'height', 'borderRadius', 'backgroundColor', 'borderColor', 'color'];
  for (const k of keys) {
    assert.equal(a[k], b[k], `[${label}] Computed style mismatch on "${k}": ${a[k]} !== ${b[k]}`);
  }
}

async function verifyHomeCtaTab(page, baseUrl) {
  await page.goto(`${baseUrl}/admin/home-content`, { waitUntil: 'networkidle' });
  await page.click('[data-tab="tab-home-cta"]');
  await page.waitForSelector('#tab-home-cta.active', { state: 'visible' });
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const ctaTabInfo = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      checkboxCount: document.querySelectorAll('#tab-home-cta input[name^="cta_page_"]').length
    }));
    assert.ok(ctaTabInfo.overflow <= 1, `Home CTA tab overflow at ${vp.name}: ${ctaTabInfo.overflow}px`);
    assert.equal(ctaTabInfo.checkboxCount, 9, 'Home CTA tab must display 9 page checkboxes');
  }
}

async function verifyProductsOrderButtons(page, baseUrl) {
  const prodMetricsByVp = new Map();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${baseUrl}/admin/products/create`, { waitUntil: 'networkidle' });
  await page.click('#btnAddSizeRow');

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const expectedSize = vp.width <= 640 ? 44 : 36;
    const varM = await collectOrderBtnMetrics(page, '.adm-var-opt-actions');
    const sizeM = await collectOrderBtnMetrics(page, '.prod-size-row-actions');
    assertOrderMetricsValid(varM, `Variants @ ${vp.name}`, expectedSize);
    assertOrderMetricsValid(sizeM, `SizeTable @ ${vp.name}`, expectedSize);
    assertComputedParity(varM.moveEnabled, sizeM.moveEnabled, `Variants vs SizeTable moveEnabled @ ${vp.name}`);
    assertComputedParity(varM.moveDisabled, sizeM.moveDisabled, `Variants vs SizeTable moveDisabled @ ${vp.name}`);
    assertComputedParity(varM.delBtn, sizeM.delBtn, `Variants vs SizeTable delBtn @ ${vp.name}`);
    prodMetricsByVp.set(vp.name, varM);
  }
  return prodMetricsByVp;
}

async function verifySettingsFooterButtons(page, baseUrl, prodMetricsByVp) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${baseUrl}/admin/settings`, { waitUntil: 'networkidle' });
  while ((await page.locator('#footerNavList .stg-footer-item').count()) < 2) {
    await page.click('#btnAddFooterNav');
  }

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const expectedSize = vp.width <= 640 ? 44 : 36;
    const footerM = await collectOrderBtnMetrics(page, '#footerNavList .stg-footer-item-controls');
    const refM = prodMetricsByVp.get(vp.name);
    assertOrderMetricsValid(footerM, `SettingsFooter @ ${vp.name}`, expectedSize);
    assertComputedParity(footerM.moveEnabled, refM.moveEnabled, `Footer vs Variants moveEnabled @ ${vp.name}`);
    assertComputedParity(footerM.moveDisabled, refM.moveDisabled, `Footer vs Variants moveDisabled @ ${vp.name}`);
    assertComputedParity(footerM.delBtn, refM.delBtn, `Footer vs Variants delBtn @ ${vp.name}`);
  }
}

async function verifyFooterKeyboardAndReorder(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const firstLabelBefore = await page.inputValue('#footerNavList .stg-footer-item:first-child .stg-fn-label-id');
  const downBtn = page.locator('#footerNavList .stg-footer-item:first-child [data-action="down"]');
  await downBtn.focus();
  await page.keyboard.press('Tab');
  const delOutline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  assert.notEqual(delOutline, 'none', 'Delete button must expose visible keyboard focus outline');

  await downBtn.focus();
  await page.keyboard.press('Enter');
  const afterMove = await page.evaluate(() => ({
    firstLabelAfter: document.querySelector('#footerNavList .stg-footer-item:first-child .stg-fn-label-id')?.value || '',
    secondLabelAfter: document.querySelector('#footerNavList .stg-footer-item:nth-child(2) .stg-fn-label-id')?.value || '',
    activeAction: document.activeElement?.dataset?.action || '',
    activeAria: document.activeElement?.getAttribute('aria-label') || '',
    activeTitle: document.activeElement?.getAttribute('title') || ''
  }));
  assert.equal(afterMove.secondLabelAfter, firstLabelBefore);
  assert.notEqual(afterMove.firstLabelAfter, firstLabelBefore);
  assert.equal(afterMove.activeAction, 'down');
  assert.equal(afterMove.activeAria, 'Turunkan menu ke-2');
  assert.equal(afterMove.activeTitle, 'Turunkan menu ke-2');

  const countBeforeDel = await page.locator('#footerNavList .stg-footer-item').count();
  await page.locator('#footerNavList .stg-footer-item:last-child [data-action="delete"]').click();
  assert.equal(await page.locator('#footerNavList .stg-footer-item').count(), countBeforeDel - 1);
}

async function verifyProductsKeyboardAndReorder(page, baseUrl) {
  await page.goto(`${baseUrl}/admin/products/create`, { waitUntil: 'networkidle' });
  await page.click('#btnAddSizeRow');
  await page.click('#btnAddSizeRow');
  const sizeDownRow1 = page.locator('.prod-size-row-actions').first().locator('[data-action="down"]');
  await sizeDownRow1.focus();
  await page.keyboard.press('Enter');
  const midState = await page.evaluate(() => ({
    secondCell: document.querySelector('.prod-size-table tbody tr:nth-child(2) .prod-size-cell')?.value || '',
    activeAction: document.activeElement?.dataset?.action || ''
  }));
  assert.equal(midState.secondCell, 'SL-3040');
  assert.equal(midState.activeAction, 'down');

  await page.keyboard.press('Enter');
  const endState = await page.evaluate(() => ({
    thirdCell: document.querySelector('.prod-size-table tbody tr:nth-child(3) .prod-size-cell')?.value || '',
    activeAction: document.activeElement?.dataset?.action || ''
  }));
  assert.equal(endState.thirdCell, 'SL-3040');
  assert.equal(endState.activeAction, 'up');

  await page.locator('.prod-size-row-actions').first().locator('[data-action="delete"]').click();
  await page.locator('.prod-size-row-actions').first().locator('[data-action="delete"]').click();
  assert.equal(await page.locator('.prod-size-table tbody tr').count(), 1);
}

async function verifyCtaMatrixGroup(page, baseUrl, { listKey, detailKey, basePath, slug, labels }) {
  for (const [listOn, detailOn] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    await setGlobalCtaConfig({ [listKey]: listOn, [detailKey]: detailOn });
    for (const lang of LANGS) {
      await assertPublicRouteCta(page, `${baseUrl}${basePath}?lang=${lang}`, Boolean(listOn), basePath, labels[lang]);
      await assertPublicRouteCta(page, `${baseUrl}${basePath}/${slug}?lang=${lang}`, Boolean(detailOn), basePath, labels[lang]);
    }
  }
}

describe('T-509: Unit & E2E Playwright QA Regresi (Admin Reorder Buttons + Matriks CTA Global)', () => {
  let server;
  let baseUrl;
  let browser;
  let adminCookies;
  let savedCtaRows = [];
  let sampleProdSlug = '';
  let samplePostSlug = '';

  before(async () => {
    const [ctaRows] = await pool.query(
      "SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('global_cta_pages_json', 'global_cta_is_active')"
    );
    savedCtaRows = ctaRows;
    const [prods] = await pool.query("SELECT slug FROM products WHERE status = 'published' AND is_active = 1 LIMIT 1");
    const [posts] = await pool.query("SELECT slug FROM posts WHERE status = 'published' LIMIT 1");
    assert.ok(prods.length > 0, 'Need at least 1 published active product for CTA matrix test');
    assert.ok(posts.length > 0, 'Need at least 1 published post for CTA matrix test');
    sampleProdSlug = prods[0].slug;
    samplePostSlug = posts[0].slug;

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ headless: true });
    adminCookies = await loginAdminCookies(browser, baseUrl);
  });

  after(async () => {
    try {
      for (const row of savedCtaRows) {
        await pool.query('UPDATE settings SET setting_value = ? WHERE setting_key = ?', [
          row.setting_value,
          row.setting_key
        ]);
      }
      clearSettingsCache();
    } finally {
      if (browser) await browser.close();
      if (server) await new Promise((resolve) => server.close(resolve));
      await pool.end();
    }
  });

  it('1. EJS unit rendering of cta-global.ejs covers 4x2 ON/OFF matrix, trailing slash/query, 404 & ID/EN', async () => {
    const combos = [[0, 0], [0, 1], [1, 0], [1, 1]];
    for (const [listOn, detailOn] of combos) {
      const pages = { home: 0, about: 0, products: listOn, product_detail: detailOn, capabilities: 0, news: listOn, news_detail: detailOn, contact: 0, '404': 0 };
      const htmlProdList = await ejs.renderFile(CTA_PARTIAL, { path: '/products/?sort=newest', currentLang: 'id', globalCta: { ...BASE_CTA_DATA, pages } });
      const htmlProdDetail = await ejs.renderFile(CTA_PARTIAL, { path: '/products/hdpe-bag/', ctaPageKey: 'product_detail', currentLang: 'en', globalCta: { ...BASE_CTA_DATA, pages } });
      const htmlNewsList = await ejs.renderFile(CTA_PARTIAL, { path: '/news/?page=2', currentLang: 'id', globalCta: { ...BASE_CTA_DATA, pages } });
      const htmlNewsDetail = await ejs.renderFile(CTA_PARTIAL, { path: '/news/artikel-uji/', ctaPageKey: 'news_detail', currentLang: 'en', globalCta: { ...BASE_CTA_DATA, pages } });

      assert.equal(htmlProdList.includes('id="global-cta"'), Boolean(listOn));
      assert.equal(htmlProdDetail.includes('id="global-cta"'), Boolean(detailOn));
      assert.equal(htmlNewsList.includes('id="global-cta"'), Boolean(listOn));
      assert.equal(htmlNewsDetail.includes('id="global-cta"'), Boolean(detailOn));
      if (detailOn) assert.equal(htmlProdDetail.includes('Start Partnership'), true);
      if (listOn) assert.equal(htmlNewsList.includes('Mulai Kemitraan'), true);
    }

    const html404Off = await ejs.renderFile(CTA_PARTIAL, { path: '/products/tidak-ada', ctaPageKey: '404', currentLang: 'id', globalCta: { ...BASE_CTA_DATA, pages: { product_detail: 1, '404': 0 } } });
    const html404On = await ejs.renderFile(CTA_PARTIAL, { path: '/tidak-ada', ctaPageKey: '404', currentLang: 'en', globalCta: { ...BASE_CTA_DATA, pages: { '404': 1 } } });
    assert.equal(html404Off.includes('id="global-cta"'), false);
    assert.equal(html404On.includes('id="global-cta"'), true);
  });

  it('2. E2E Global CTA 4x2 matrix (products/product_detail & news/news_detail), 404, edge URLs & navbar active state (ID/EN)', async () => {
    const { context, page, state } = await createMonitoredPage(browser, { width: 1280, height: 800 });
    try {
      await verifyCtaMatrixGroup(page, baseUrl, {
        listKey: 'products', detailKey: 'product_detail', basePath: '/products', slug: sampleProdSlug,
        labels: { id: 'Produk', en: 'Products' }
      });
      await verifyCtaMatrixGroup(page, baseUrl, {
        listKey: 'news', detailKey: 'news_detail', basePath: '/news', slug: samplePostSlug,
        labels: { id: 'Berita', en: 'News' }
      });

      await setGlobalCtaConfig({ home: 0, about: 0, products: 1, product_detail: 0, capabilities: 0, news: 0, news_detail: 1, contact: 0, '404': 0 });
      await assertPublicRouteCta(page, `${baseUrl}/products/?sort=newest&lang=id`, true, '/products', 'Produk');
      await assertPublicRouteCta(page, `${baseUrl}/products/${sampleProdSlug}/?ref=qa&lang=en`, false, '/products', 'Products');
      await assertPublicRouteCta(page, `${baseUrl}/news/?page=1&lang=id`, false, '/news', 'Berita');
      await assertPublicRouteCta(page, `${baseUrl}/news/${samplePostSlug}/?ref=qa&lang=en`, true, '/news', 'News');

      for (const nfPath of ['/halaman-tidak-ada', '/products/tidak-ada', '/news/tidak-ada']) {
        await setGlobalCtaConfig({ products: 1, product_detail: 1, news: 1, news_detail: 1, '404': 0 });
        await assertPublicRouteCta(page, `${baseUrl}${nfPath}?lang=id`, false, null, '');
        await setGlobalCtaConfig({ products: 0, product_detail: 0, news: 0, news_detail: 0, '404': 1 });
        await assertPublicRouteCta(page, `${baseUrl}${nfPath}?lang=en`, true, null, '');
      }
      assertCleanState(state, 'Public CTA Matrix');
    } finally {
      await context.close();
    }
  });

  it('3. Admin Order Buttons parity across 5 viewports (Variants, Size Table, Footer Nav), Home CTA Tab & keyboard/reorder QA', async () => {
    const { context, page, state } = await createMonitoredPage(browser, { width: 1440, height: 900 }, adminCookies);
    try {
      await verifyHomeCtaTab(page, baseUrl);
      const prodMetricsByVp = await verifyProductsOrderButtons(page, baseUrl);
      await verifySettingsFooterButtons(page, baseUrl, prodMetricsByVp);
      await verifyFooterKeyboardAndReorder(page);
      await verifyProductsKeyboardAndReorder(page, baseUrl);
      assertCleanState(state, 'Admin Reorder Buttons QA');
    } finally {
      await context.close();
    }
  });
});
