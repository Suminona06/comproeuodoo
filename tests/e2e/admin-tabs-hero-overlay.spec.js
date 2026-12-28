import assert from 'node:assert/strict';
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { chromium } from 'playwright';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../../app.js');
const { default: pool } = await import('../../config/database.js');
const { closeSessionStore } = await import('../../config/session.js');
const { default: userModel } = await import('../../models/userModel.js');
const { default: sessionModel } = await import('../../models/sessionModel.js');
const { default: postModel } = await import('../../models/postModel.js');
const { default: slugRedirectModel } = await import('../../models/slugRedirectModel.js');
const { default: pageHeroBannerModel } = await import('../../models/pageHeroBannerModel.js');

const VIEWPORTS = [
  { name: '320px', width: 320, height: 700, mobileTouch: true },
  { name: '375px', width: 375, height: 812, mobileTouch: true },
  { name: '768px', width: 768, height: 1024, mobileTouch: true },
  { name: '1024px', width: 1024, height: 768, mobileTouch: false },
  { name: '1440px', width: 1440, height: 900, mobileTouch: false }
];

const PUBLIC_HERO_ROUTES = [
  '/about',
  '/products',
  '/news',
  '/contact',
  '/en/about',
  '/en/products',
  '/en/news',
  '/en/contact'
];

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

function attachPageMonitors(page, state) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      state.consoleErrors.push(`${page.url()}: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    state.pageErrors.push(`${page.url()}: ${err.message}`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (/\.(?:css|js)(?:[?#]|$)/i.test(url) && res.status() >= 400) {
      state.assetErrors.push(`${res.status()} ${url}`);
    }
  });
}

async function createTempSuperadmin(cleanup) {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const email = `e2e-t617-${suffix}@euodoo.local`;
  const password = 'E2eT617Pass!2026';
  const id = await userModel.create({
    name: `E2E T617 ${suffix}`,
    email,
    password_hash: await bcrypt.hash(password, 10),
    role: 'superadmin'
  });
  cleanup.userIds.push(id);
  return { id, email, password };
}

async function loginViaUi(page, baseUrl, user) {
  await page.goto(`${baseUrl}/admin/login`, { waitUntil: 'load' });
  await page.locator('#email').fill(user.email);
  await page.locator('#password').fill(user.password);
  await Promise.all([
    page.waitForURL(/\/admin\/dashboard$/),
    page.locator('button[aria-label="Masuk ke Sistem"]').click()
  ]);
}

async function clickTab(page, tabId) {
  await page.locator(`button[data-tab="${tabId}"]`).click();
  await page.locator(`#${tabId}.active`).waitFor({ state: 'visible' });
}

async function assertAdminTabsAndViewports(page, label, { expectStickyBar = false } = {}) {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const metrics = await page.evaluate((checkSticky) => {
      const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const tabBtns = Array.from(document.querySelectorAll('.about-tabs-nav .about-tab-btn'));
      const shortTabs = tabBtns
        .map((btn) => ({ id: btn.id, height: Math.round(btn.getBoundingClientRect().height) }))
        .filter((item) => item.height < 44);
      const sticky = document.querySelector('.about-sticky-actions');
      const stickyBox = sticky ? sticky.getBoundingClientRect() : null;
      const stickyVisible = !checkSticky || Boolean(
        sticky &&
        getComputedStyle(sticky).display !== 'none' &&
        stickyBox &&
        stickyBox.height > 0 &&
        stickyBox.width > 0
      );
      return { overflow, shortTabs, stickyVisible };
    }, expectStickyBar);

    assert.ok(metrics.overflow <= 0, `[${label} @ ${vp.name}] Horizontal overflow: ${metrics.overflow}px`);
    assert.strictEqual(metrics.stickyVisible, true, `[${label} @ ${vp.name}] Sticky action bar must be visible`);
    if (vp.mobileTouch) {
      assert.deepStrictEqual(
        metrics.shortTabs,
        [],
        `[${label} @ ${vp.name}] Tab buttons below 44px touch target: ${JSON.stringify(metrics.shortTabs)}`
      );
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function assertTinyMceEditorsInteractive(page, label) {
  await page.waitForFunction(() => {
    const cId = window.tinymce?.get('content_id');
    const cEn = window.tinymce?.get('content_en');
    return Boolean(cId && cEn && document.querySelectorAll('#post-tab-content .tox-tinymce').length === 2);
  });

  const editorMetrics = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('#post-tab-content .tox-tinymce')).map((el) => ({
      height: Math.round(el.getBoundingClientRect().height),
      visible: getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden'
    }));
  });

  assert.strictEqual(editorMetrics.length, 2, `[${label}] Both TinyMCE ID & EN containers must render`);
  for (const item of editorMetrics) {
    assert.strictEqual(item.visible, true, `[${label}] TinyMCE container must be visible`);
    assert.ok(item.height > 200, `[${label}] TinyMCE container height must be > 200px, got ${item.height}`);
  }
}

async function verifyPostFormTabs(page, baseUrl, cleanup) {
  const runId = Date.now();
  const titleId = `Artikel Tab T617 ${runId}`;
  const titleEn = `Article Tab T617 ${runId}`;
  const expectedSlug = `artikel-tab-t617-${runId}`;

  await page.goto(`${baseUrl}/admin/posts/create`, { waitUntil: 'load' });
  const tabCount = await page.locator('.about-tabs-nav[role="tablist"] .about-tab-btn[role="tab"]').count();
  assert.strictEqual(tabCount, 3, 'Posts form must have 3 Growing Underline tabs');

  await assertAdminTabsAndViewports(page, '/admin/posts/create', { expectStickyBar: true });

  // Keyboard navigation ARIA
  await page.locator('#post-btn-pub').focus();
  await page.keyboard.press('ArrowRight');
  assert.strictEqual(await page.locator('#post-btn-content').getAttribute('aria-selected'), 'true');
  await page.keyboard.press('End');
  assert.strictEqual(await page.locator('#post-btn-seo').getAttribute('aria-selected'), 'true');
  await page.keyboard.press('Home');
  assert.strictEqual(await page.locator('#post-btn-pub').getAttribute('aria-selected'), 'true');

  // Auto-open invalid tab when submitting empty from Tab 2 & Tab 3
  for (const startTab of ['post-tab-content', 'post-tab-seo']) {
    await clickTab(page, startTab);
    await page.locator('button[aria-label="Simpan dan publikasikan artikel"]').click();
    await page.locator('#post-tab-pub.active').waitFor({ state: 'visible' });
    assert.ok(page.url().includes('/admin/posts/create'), `Empty submit from ${startTab} must stay on create page`);
  }

  // Tab 1: Auto-slug & scheduled toggle
  await page.locator('#title_id').fill(titleId);
  assert.strictEqual(await page.locator('#slug').inputValue(), expectedSlug, 'Auto-slug must sync from title_id in Tab 1');
  await page.locator('#title_en').fill(titleEn);

  await page.locator('.eu-dd:has(#status) .eu-dd-trigger').click();
  await page.locator('.eu-dd:has(#status) .eu-dd-item[data-value="scheduled"]').click();
  const isScheduledOpen = await page.evaluate(() => !document.getElementById('scheduledRow')?.classList.contains('adm-d-none'));
  assert.strictEqual(isScheduledOpen, true, 'Scheduled row must appear when status=scheduled');

  await page.locator('.eu-dd:has(#status) .eu-dd-trigger').click();
  await page.locator('.eu-dd:has(#status) .eu-dd-item[data-value="published"]').click();
  const isScheduledClosed = await page.evaluate(() => document.getElementById('scheduledRow')?.classList.contains('adm-d-none'));
  assert.strictEqual(isScheduledClosed, true, 'Scheduled row must hide when status=published');

  // Tab 2: TinyMCE ID & EN interactive
  await clickTab(page, 'post-tab-content');
  await assertTinyMceEditorsInteractive(page, '/admin/posts/create');
  await page.evaluate(() => {
    window.tinymce.get('content_id').setContent('<p>Konten artikel uji tabulasi dan TinyMCE bahasa Indonesia untuk T617.</p>');
    window.tinymce.get('content_en').setContent('<p>Article content testing tabs and English TinyMCE editor for T617.</p>');
    window.tinymce.triggerSave();
  });

  // Tab 3: SEO live preview & analyzer sync
  const analyzePromise = page.waitForResponse(
    (res) => res.url().includes('/admin/seo-analyzer/analyze') && res.request().method() === 'POST'
  );
  await clickTab(page, 'post-tab-seo');
  const analyzeRes = await analyzePromise;
  assert.strictEqual(analyzeRes.status(), 200);

  const seoPanel = page.locator('[data-seo-preview-slot="post"]');
  await seoPanel.locator('[data-seo-audit-state][data-state="ready"]').waitFor({ state: 'visible' });
  assert.ok((await seoPanel.locator('[data-preview-title]').textContent()).includes(titleId));
  assert.ok((await seoPanel.locator('[data-preview-url]').textContent()).includes(`/news/${expectedSlug}`));

  await seoPanel.locator('.stg-seo-lang-btn[data-preview-lang="en"]').click();
  assert.ok((await seoPanel.locator('[data-preview-title]').textContent()).includes(titleEn));
  assert.ok((await seoPanel.locator('[data-preview-url]').textContent()).includes(`/en/news/${expectedSlug}`));
  await seoPanel.locator('.stg-seo-lang-btn[data-preview-lang="id"]').click();

  await Promise.all([
    page.waitForURL(/\/admin\/posts\?success=/),
    page.locator('button[aria-label="Simpan dan publikasikan artikel"]').click()
  ]);

  const saved = await postModel.findBySlug(expectedSlug);
  assert.ok(saved && saved.id, 'Created post must be persisted in DB');
  cleanup.postIds.push(saved.id);

  // Verify edit page tabs, sticky bar, TinyMCE & SEO sync
  await page.goto(`${baseUrl}/admin/posts/${saved.id}/edit`, { waitUntil: 'load' });
  assert.strictEqual(await page.locator('.about-tabs-nav .about-tab-btn').count(), 3);
  await assertAdminTabsAndViewports(page, `/admin/posts/${saved.id}/edit`, { expectStickyBar: true });

  await clickTab(page, 'post-tab-content');
  await assertTinyMceEditorsInteractive(page, `/admin/posts/${saved.id}/edit`);

  const editAnalyzePromise = page.waitForResponse(
    (res) => res.url().includes('/admin/seo-analyzer/analyze') && res.request().method() === 'POST'
  );
  await clickTab(page, 'post-tab-seo');
  await editAnalyzePromise;
  assert.ok((await page.locator('[data-seo-preview-slot="post"] [data-preview-title]').textContent()).includes(titleId));
}

async function verifyHeroBannersTabs(page, baseUrl) {
  await page.goto(`${baseUrl}/admin/hero-banners`, { waitUntil: 'load' });

  const tabCount = await page.locator('.about-tabs-nav[role="tablist"] .about-tab-btn[role="tab"]').count();
  assert.strictEqual(tabCount, 4, '/admin/hero-banners must have 4 Growing Underline tabs');
  assert.strictEqual(await page.locator('[name="overlay_opacity"]').count(), 0, 'overlay_opacity control must be removed');

  await assertAdminTabsAndViewports(page, '/admin/hero-banners');

  const mockupStyle = await page.evaluate(() => {
    const overlay = document.querySelector('.adm-hbn-mockup-overlay');
    const inner = document.querySelector('.adm-hbn-mockup-inner');
    const overlayStyle = overlay ? getComputedStyle(overlay) : null;
    const beforeStyle = inner ? getComputedStyle(inner, '::before') : null;
    return {
      overlayBgColor: overlayStyle?.backgroundColor || '',
      overlayBgImage: overlayStyle?.backgroundImage || '',
      beforeContent: beforeStyle?.content || '',
      beforeFilter: beforeStyle?.filter || ''
    };
  });

  assert.strictEqual(mockupStyle.overlayBgColor, 'rgba(0, 0, 0, 0)', 'Mockup overlay must not use solid full green block');
  assert.ok(mockupStyle.overlayBgImage.includes('linear-gradient'), 'Mockup overlay must use top scrim gradient');
  assert.notStrictEqual(mockupStyle.beforeContent, 'none', 'Mockup inner ::before ambient glow must be active');
  assert.ok(mockupStyle.beforeFilter.includes('blur('), 'Mockup inner ::before glow must apply blur filter');

  await clickTab(page, 'hbn-btn-products'.replace('-btn-', '-tab-'));
  const testTitle = `Katalog Produk Uji T617 ${Date.now()}`;
  await page.locator('#title_id_products').fill(testTitle);

  await Promise.all([
    page.waitForURL(/\/admin\/hero-banners\?success=.*&tab=hbn-tab-products/),
    page.locator('#card-products button[type="submit"]').click()
  ]);

  assert.strictEqual(await page.locator('#hbn-btn-products').getAttribute('aria-selected'), 'true');
  const isProductsActive = await page.evaluate(() => document.getElementById('hbn-tab-products')?.classList.contains('active'));
  assert.strictEqual(isProductsActive, true, 'hbn-tab-products must remain active after submit redirect');
  assert.strictEqual(await page.locator('#title_id_products').inputValue(), testTitle);
}

const LEGAL_HERO_ROUTES = [
  '/privacy-policy',
  '/en/privacy-policy'
];

async function verifyPublicHeroOverlay(page, baseUrl) {
  for (const route of PUBLIC_HERO_ROUTES) {
    const res = await page.goto(`${baseUrl}${route}`, { waitUntil: 'load' });
    assert.strictEqual(res.status(), 200, `${route} must return HTTP 200`);

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      assert.ok(overflow <= 0, `[${route} @ ${vp.name}] Horizontal overflow: ${overflow}px`);
    }

    for (const vp of [VIEWPORTS[1], VIEWPORTS[4]]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const hero = await page.evaluate(() => {
        const section = document.querySelector('.page-hero');
        const img = document.querySelector('.page-hero-bg-img');
        const scrim = document.querySelector('.page-hero-scrim');
        const inner = document.querySelector('.page-hero-inner');
        const title = document.querySelector('.page-hero-title');
        const desc = document.querySelector('.page-hero-desc');
        const scrimStyle = scrim ? getComputedStyle(scrim) : null;
        const innerBefore = inner ? getComputedStyle(inner, '::before') : null;
        return {
          hasSection: Boolean(section),
          hasBgClass: Boolean(section && section.classList.contains('page-hero--has-bg')),
          scrimLevelCount: document.querySelectorAll('[data-scrim-level]').length,
          inlineStyleCount: document.querySelectorAll('.page-hero[style], .page-hero [style]').length,
          hasImg: Boolean(img),
          imgLoaded: Boolean(img && img.complete && img.naturalWidth > 0),
          hasScrim: Boolean(scrim),
          scrimBgImage: scrimStyle?.backgroundImage || '',
          hasInner: Boolean(inner),
          beforeContent: innerBefore?.content || '',
          beforeBgImage: innerBefore?.backgroundImage || '',
          beforeFilter: innerBefore?.filter || '',
          titleShadow: title ? getComputedStyle(title).textShadow : '',
          descShadow: desc ? getComputedStyle(desc).textShadow : ''
        };
      });

      assert.strictEqual(hero.hasSection, true, `[${route}] .page-hero must exist`);
      assert.strictEqual(hero.hasBgClass, true, `[${route}] .page-hero must have .page-hero--has-bg`);
      assert.strictEqual(hero.scrimLevelCount, 0, `[${route}] must have 0 [data-scrim-level]`);
      assert.strictEqual(hero.inlineStyleCount, 0, `[${route}] .page-hero must have 0 inline styles`);
      assert.strictEqual(hero.hasImg, true, `[${route}] <img class="page-hero-bg-img"> must exist`);
      assert.strictEqual(hero.imgLoaded, true, `[${route}] hero image must load cleanly (naturalWidth > 0)`);
      assert.strictEqual(hero.hasScrim, true, `[${route}] .page-hero-scrim must exist`);
      const linearCount = (hero.scrimBgImage.match(/linear-gradient\(/g) || []).length;
      assert.ok(linearCount >= 2, `[${route}] .page-hero-scrim must render top scrim + overlay gradients, got ${hero.scrimBgImage}`);
      assert.strictEqual(hero.hasInner, true, `[${route}] .page-hero-inner must exist`);
      assert.notStrictEqual(hero.beforeContent, 'none', `[${route} @ ${vp.name}] .page-hero-inner::before must be active`);
      assert.ok(hero.beforeBgImage.includes('radial-gradient'), `[${route} @ ${vp.name}] .page-hero-inner::before must render radial contrast scrim`);
      assert.strictEqual(hero.beforeFilter, 'none', `[${route} @ ${vp.name}] .page-hero-inner::before must not use heavy blur filter`);
      assert.notStrictEqual(hero.titleShadow, 'none', `[${route} @ ${vp.name}] .page-hero-title must apply text-shadow`);
      assert.notStrictEqual(hero.descShadow, 'none', `[${route} @ ${vp.name}] .page-hero-desc must apply text-shadow`);
    }
  }

  for (const route of LEGAL_HERO_ROUTES) {
    const res = await page.goto(`${baseUrl}${route}`, { waitUntil: 'load' });
    assert.strictEqual(res.status(), 200, `${route} must return HTTP 200`);
    await page.setViewportSize({ width: 1440, height: 900 });
    const legalHero = await page.evaluate(() => {
      const section = document.querySelector('.page-hero');
      const inner = document.querySelector('.page-hero-inner');
      const innerBefore = inner ? getComputedStyle(inner, '::before') : null;
      return {
        hasSection: Boolean(section),
        hasBgClass: Boolean(section && section.classList.contains('page-hero--has-bg')),
        scrimCount: document.querySelectorAll('.page-hero-scrim').length,
        beforeContent: innerBefore?.content || '',
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    assert.strictEqual(legalHero.hasSection, true, `[${route}] .page-hero must exist`);
    assert.strictEqual(legalHero.hasBgClass, false, `[${route}] legal .page-hero must not have .page-hero--has-bg`);
    assert.strictEqual(legalHero.scrimCount, 0, `[${route}] legal .page-hero must not render .page-hero-scrim`);
    assert.strictEqual(legalHero.beforeContent, 'none', `[${route}] legal .page-hero-inner::before must not render glow`);
    assert.ok(legalHero.overflow <= 0, `[${route}] Horizontal overflow: ${legalHero.overflow}px`);
  }
}

async function runSuite() {
  console.log('=== STARTING T-617 E2E SUITE: ADMIN TABS & PUBLIC HERO OVERLAY ===');
  const { server, baseUrl } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const cleanup = { userIds: [], postIds: [] };
  const state = { consoleErrors: [], pageErrors: [], assetErrors: [] };
  const productsHeroSnapshot = await pageHeroBannerModel.getByPageKey('products');

  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pubContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });

  try {
    const tempAdmin = await createTempSuperadmin(cleanup);
    const adminPage = await adminContext.newPage();
    const pubPage = await pubContext.newPage();
    attachPageMonitors(adminPage, state);
    attachPageMonitors(pubPage, state);

    await loginViaUi(adminPage, baseUrl, tempAdmin);

    await verifyPostFormTabs(adminPage, baseUrl, cleanup);
    console.log('  [PASS] /admin/posts/create & edit: 3 tabs, sticky bar, >=44px mobile tabs, TinyMCE >200px, SEO sync, auto-open invalid tab');

    await verifyHeroBannersTabs(adminPage, baseUrl);
    console.log('  [PASS] /admin/hero-banners: 4 tabs, 0 overlay_opacity, ?tab=hbn-tab-products persistence, localized mockup');

    await verifyPublicHeroOverlay(pubPage, baseUrl);
    console.log('  [PASS] 4 public pages (ID & EN x 5 viewports): <img> loaded, scrim + glow active, 0 inline style, 0 overflow');

    assert.deepStrictEqual(state.consoleErrors, [], `Console errors: ${JSON.stringify(state.consoleErrors)}`);
    assert.deepStrictEqual(state.pageErrors, [], `Page errors: ${JSON.stringify(state.pageErrors)}`);
    assert.deepStrictEqual(state.assetErrors, [], `Asset HTTP >= 400 errors: ${JSON.stringify(state.assetErrors)}`);
    console.log('=== ALL T-617 PLAYWRIGHT CHECKS PASSED! ===');
  } finally {
    for (const id of cleanup.postIds) {
      await slugRedirectModel.deleteByEntity('post', id).catch(() => {});
      await postModel.delete(id).catch(() => {});
    }
    if (productsHeroSnapshot) {
      await pageHeroBannerModel.updateByPageKey('products', productsHeroSnapshot).catch(() => {});
    }
    for (const uid of cleanup.userIds) {
      await sessionModel.deleteByUserId(uid).catch(() => {});
      await userModel.delete(uid).catch(() => {});
    }
    await adminContext.close();
    await pubContext.close();
    await browser.close();
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await closeSessionStore();
    await pool.end();
  }
}

runSuite().catch((err) => {
  console.error('T-617 Suite FAILED:', err);
  process.exit(1);
});
