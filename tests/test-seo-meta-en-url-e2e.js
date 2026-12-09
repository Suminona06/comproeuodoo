import assert from 'node:assert/strict';
import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { chromium } from 'playwright';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../app.js');
const { default: pool, query, execute } = await import('../config/database.js');
const { APP_CONFIG } = await import('../config/constants.js');
const { getJwtSecret } = await import('../config/secrets.js');
const { clearSettingsCache } = await import('../middleware/settingsMiddleware.js');
const { default: settingModel } = await import('../models/settingModel.js');
const { default: productModel } = await import('../models/productModel.js');
const { default: postModel } = await import('../models/postModel.js');
const { default: inquiryModel } = await import('../models/inquiryModel.js');
const { SEO_PAGE_SLOTS } = await import('../utils/pageSeoMeta.js');

const VIEWPORTS = [
  { name: '320px', width: 320, height: 700 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1024px', width: 1024, height: 768 },
  { name: '1440px', width: 1440, height: 900 }
];

const EXPECTED_X_ROBOTS = 'noindex, nofollow, noarchive, nosnippet';
const TEST_RFQ_EMAIL = 'e2e-rfq-t526@euodoo-test.local';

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
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (state.allowHttpErrorStatus && text.includes(`status of ${state.allowHttpErrorStatus}`)) return;
    state.consoleErrors.push(text);
  });
  page.on('pageerror', (err) => {
    state.pageErrors.push(err.message);
  });
  page.on('response', (res) => {
    const url = res.url();
    const isStaticAsset = /\.(?:css|js)(?:[?#]|$)/i.test(url);
    if (isStaticAsset && res.status() >= 400) {
      state.assetErrors.push(`${res.status()} ${url}`);
    }
  });
}

async function resolveSuperadminPayload() {
  const rows = await query(
    "SELECT id, email, full_name AS name, role FROM users WHERE role = 'superadmin' ORDER BY id ASC LIMIT 1"
  );
  if (rows.length > 0) return rows[0];
  return { id: 1, email: 'admin@euodoo.com', name: 'Super Administrator', role: 'superadmin' };
}

async function addAuthCookie(context, baseUrl, userPayload) {
  const token = jwt.sign(userPayload, getJwtSecret(), { expiresIn: '1h' });
  await context.addCookies([{
    name: APP_CONFIG.SESSION_COOKIE_NAME,
    value: token,
    url: baseUrl
  }]);
}

function getAllSeoSettingKeys() {
  const keys = [];
  for (const slot of SEO_PAGE_SLOTS) {
    keys.push(
      slot.keys.title_id,
      slot.keys.title_en,
      slot.keys.desc_id,
      slot.keys.desc_en,
      slot.keys.og_image
    );
  }
  return keys;
}

async function snapshotSeoSettings() {
  const all = await settingModel.getAll();
  const snapshot = {};
  for (const key of getAllSeoSettingKeys()) {
    snapshot[key] = Object.hasOwn(all, key) ? all[key] : null;
  }
  return snapshot;
}

async function restoreSeoSettings(snapshot) {
  for (const [key, value] of Object.entries(snapshot)) {
    if (value === null) {
      await execute('DELETE FROM settings WHERE setting_key = ?', [key]);
    } else {
      await settingModel.set(key, value);
    }
  }
  clearSettingsCache();
}

async function cleanupTestInquiries() {
  const rows = await inquiryModel.findAll({ search: TEST_RFQ_EMAIL, limit: 20 });
  for (const row of rows) {
    await inquiryModel.delete(row.id);
  }
}

async function installTurnstileStub(page) {
  await page.route('https://challenges.cloudflare.com/**', async (route) => {
    const reqUrl = route.request().url();
    if (reqUrl.includes('/turnstile/v0/api.js')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: `
          (function () {
            document.querySelectorAll('.cf-turnstile').forEach(function (el) {
              if (el.querySelector('input[name="cf-turnstile-response"]')) return;
              var input = document.createElement('input');
              input.type = 'hidden';
              input.name = 'cf-turnstile-response';
              input.value = 'XXXX.DUMMY.TOKEN.XXXX';
              el.appendChild(input);
            });
          })();
        `
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
}

async function extractSeoSnapshot(page) {
  return page.evaluate(() => {
    const meta = (selector) => document.querySelector(selector)?.getAttribute('content') || '';
    const link = (selector) => document.querySelector(selector)?.getAttribute('href') || '';
    const jsonLdScripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
    const schemas = jsonLdScripts.map((el) => {
      try {
        return JSON.parse(el.textContent || '{}');
      } catch {
        return null;
      }
    }).filter(Boolean);

    const headerLinks = [...document.querySelectorAll('header.site-header a.nav-link')]
      .map((a) => a.getAttribute('href') || '');
    const footerNavLinks = [...document.querySelectorAll('footer.site-footer a.ft-nav-link, footer.site-footer a.ft-contact-cta')]
      .map((a) => a.getAttribute('href') || '');

    return {
      htmlLang: document.documentElement.getAttribute('lang') || '',
      title: document.title || '',
      description: meta('meta[name="description"]'),
      robots: meta('meta[name="robots"]'),
      ogTitle: meta('meta[property="og:title"]'),
      ogDescription: meta('meta[property="og:description"]'),
      ogImage: meta('meta[property="og:image"]'),
      ogUrl: meta('meta[property="og:url"]'),
      twitterTitle: meta('meta[name="twitter:title"]'),
      twitterDescription: meta('meta[name="twitter:description"]'),
      twitterImage: meta('meta[name="twitter:image"]'),
      canonical: link('link[rel="canonical"]'),
      hreflangId: link('link[rel="alternate"][hreflang="id"]'),
      hreflangEn: link('link[rel="alternate"][hreflang="en"]'),
      hreflangXDefault: link('link[rel="alternate"][hreflang="x-default"]'),
      schemas,
      headerLinks,
      footerNavLinks
    };
  });
}

function assertLocaleLinks(hrefs, lang, label) {
  for (const href of hrefs) {
    if (!href.startsWith('/') || href === '/sitemap.xml') continue;
    assert.ok(!href.includes('?lang='), `[${label}] Link must not include ?lang=: ${href}`);
    if (lang === 'en') {
      const isEn = href === '/en' || href.startsWith('/en/');
      assert.ok(isEn, `[${label}] EN link must have /en prefix: ${href}`);
    } else {
      const hasEn = href === '/en' || href.startsWith('/en/');
      assert.ok(!hasEn, `[${label}] ID link must not have /en prefix: ${href}`);
    }
  }
}

function assertJsonLdContract(schemas, route, lang, baseUrl) {
  if (!route.jsonLdType) return;
  const target = schemas.find((s) => s['@type'] === route.jsonLdType);
  assert.ok(target, `[${route.idPath} (${lang})] Missing JSON-LD @type=${route.jsonLdType}`);

  const expectedUrl = lang === 'en' ? `${baseUrl}${route.enPath}` : `${baseUrl}${route.idPath === '/' ? '' : route.idPath}`;
  if (route.jsonLdType === 'Organization') {
    assert.strictEqual(target.url, expectedUrl, `[Organization (${lang})] url mismatch`);
    assert.ok(target.description && target.description.length > 10, `[Organization (${lang})] description missing`);
  } else {
    assert.strictEqual(target.url, expectedUrl, `[${route.jsonLdType} (${lang})] url mismatch`);
  }
}

function assertSeoMetaContract(seo, route, lang, baseUrl) {
  const label = `${route.idPath} (${lang})`;
  const idSuffix = route.idPath === '/' ? '' : route.idPath;
  const expectedIdHref = `${baseUrl}${idSuffix}`;
  const expectedEnHref = `${baseUrl}${route.enPath}`;
  const expectedCanonical = lang === 'en' ? expectedEnHref : expectedIdHref;

  assert.strictEqual(seo.htmlLang, lang, `[${label}] <html lang> mismatch`);
  assert.ok(seo.title.length > 0, `[${label}] <title> must be non-empty`);
  assert.ok(seo.description.length > 0, `[${label}] meta description must be non-empty`);
  assert.strictEqual(seo.ogTitle, seo.title, `[${label}] og:title must match <title>`);
  assert.strictEqual(seo.ogDescription, seo.description, `[${label}] og:description must match description`);
  assert.ok(/^https?:\/\//i.test(seo.ogImage), `[${label}] og:image must be absolute URL: ${seo.ogImage}`);
  assert.strictEqual(seo.ogUrl, seo.canonical, `[${label}] og:url must match canonical`);
  assert.strictEqual(seo.twitterTitle, seo.ogTitle, `[${label}] twitter:title must match og:title`);
  assert.strictEqual(seo.twitterDescription, seo.ogDescription, `[${label}] twitter:description must match og:description`);
  assert.strictEqual(seo.twitterImage, seo.ogImage, `[${label}] twitter:image must match og:image`);
  assert.strictEqual(seo.canonical, expectedCanonical, `[${label}] canonical URL mismatch`);
  assert.strictEqual(seo.hreflangId, expectedIdHref, `[${label}] hreflang="id" mismatch`);
  assert.strictEqual(seo.hreflangEn, expectedEnHref, `[${label}] hreflang="en" mismatch`);
  assert.strictEqual(seo.hreflangXDefault, expectedIdHref, `[${label}] hreflang="x-default" mismatch`);

  for (const val of [seo.canonical, seo.hreflangId, seo.hreflangEn, seo.hreflangXDefault, seo.ogUrl]) {
    assert.ok(!val.includes('?lang='), `[${label}] SEO URL must not include ?lang=: ${val}`);
  }

  assertLocaleLinks([...seo.headerLinks, ...seo.footerNavLinks], lang, label);
  assertJsonLdContract(seo.schemas, route, lang, baseUrl);
}

async function assertViewportsNoOverflow(page, label) {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(40);
    const overflow = await page.evaluate(
      () => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
    );
    assert.ok(overflow <= 1, `[${label} @ ${vp.name}] Horizontal overflow detected: ${overflow}px`);
  }
}

async function ensureTopBarVisible(page) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForFunction(() => !document.getElementById('headerWrap')?.classList.contains('is-scrolled'));
  await page.waitForTimeout(300);
}

async function verifyRoutesMultiViewportAndSwitcher(browser, baseUrl, routes, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  attachPageMonitors(page, state);

  try {
    for (const route of routes) {
      await page.setViewportSize({ width: 1440, height: 900 });
      const resId = await page.goto(`${baseUrl}${route.idPath}`, { waitUntil: 'load' });
      assert.strictEqual(resId.status(), 200, `[${route.idPath}] HTTP status must be 200`);
      assertSeoMetaContract(await extractSeoSnapshot(page), route, 'id', baseUrl);
      await assertViewportsNoOverflow(page, `${route.idPath} (id)`);

      await page.setViewportSize({ width: 1440, height: 900 });
      await ensureTopBarVisible(page);
      await Promise.all([
        page.waitForURL(`${baseUrl}${route.enPath}`),
        page.locator('.lang-sw a[hreflang="en"]').click()
      ]);
      assertSeoMetaContract(await extractSeoSnapshot(page), route, 'en', baseUrl);
      await assertViewportsNoOverflow(page, `${route.enPath} (en)`);

      await page.setViewportSize({ width: 1440, height: 900 });
      await ensureTopBarVisible(page);
      await Promise.all([
        page.waitForURL(`${baseUrl}${route.idPath}`),
        page.locator('.lang-sw a[hreflang="id"]').click()
      ]);
    }

    await verifyHeaderAndFooterNavigation(page, baseUrl);
  } finally {
    await context.close();
  }
}

async function verifyHeaderAndFooterNavigation(page, baseUrl) {
  const navTargets = ['/products', '/about', '/news', '/contact', '/'];
  for (const lang of ['id', 'en']) {
    const startPath = lang === 'en' ? '/en' : '/';
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${baseUrl}${startPath}`, { waitUntil: 'load' });

    for (const target of navTargets) {
      const expectedPath = lang === 'en' ? (target === '/' ? '/en' : `/en${target}`) : target;
      const selector = `header.site-header .nav-menu a.nav-link[href="${expectedPath}"]`;
      await Promise.all([
        page.waitForURL(`${baseUrl}${expectedPath}`),
        page.locator(selector).first().click()
      ]);
      assert.strictEqual(await page.evaluate(() => document.documentElement.lang), lang);
    }

    const ctaHref = lang === 'en' ? '/en/contact' : '/contact';
    await Promise.all([
      page.waitForURL(`${baseUrl}${ctaHref}`),
      page.locator(`footer.site-footer a.ft-contact-cta[href="${ctaHref}"]`).click()
    ]);

    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(`${baseUrl}${startPath}`, { waitUntil: 'load' });
    await page.locator('#mobileToggle').click();
    await page.waitForTimeout(150);
    assert.strictEqual(await page.locator('#mobileToggle').getAttribute('aria-expanded'), 'true');
  }
}

async function verifyAdminSeoLiveCounterAndValidation(page, baseUrl, superTokenCookie) {
  const titleInput = page.locator('#seo_meta_home_title_id');
  const titleCount = page.locator('#seo_meta_home_title_id_count');
  await titleInput.fill('A'.repeat(62));
  assert.strictEqual(await titleCount.textContent(), '62 / 70');
  assert.ok(await titleCount.evaluate((el) => el.classList.contains('stg-seo-count--warn')));

  await titleInput.evaluate((el) => {
    el.removeAttribute('maxlength');
    el.value = 'T'.repeat(75);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.strictEqual(await titleCount.textContent(), '75 / 70');
  assert.ok(await titleCount.evaluate((el) => el.classList.contains('stg-seo-count--over')));

  const submitBtn = page.locator('button[aria-label="Simpan seluruh pengaturan SEO halaman"]');
  await submitBtn.click();
  await page.waitForTimeout(120);
  assert.ok(page.url().includes('/admin/seo-settings') && !page.url().includes('success='), 'Submit >70 char title must be blocked client-side');
  await dismissSwalIfVisible(page);

  const descEnInput = page.locator('#seo_meta_home_desc_en');
  const descEnCount = page.locator('#seo_meta_home_desc_en_count');
  await titleInput.fill('Valid Title');
  await descEnInput.evaluate((el) => {
    el.removeAttribute('maxlength');
    el.value = 'D'.repeat(165);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.strictEqual(await descEnCount.textContent(), '165 / 160');
  assert.ok(await descEnCount.evaluate((el) => el.classList.contains('stg-seo-count--over')));
  await submitBtn.click();
  await page.waitForTimeout(120);
  assert.ok(page.url().includes('/admin/seo-settings') && !page.url().includes('success='), 'Submit >160 char desc must be blocked client-side');
  await dismissSwalIfVisible(page);

  await verifyServerSideSeoLengthRejection(baseUrl, superTokenCookie);
}

async function dismissSwalIfVisible(page) {
  const confirmBtn = page.locator('.swal2-confirm');
  if (await confirmBtn.isVisible()) {
    await confirmBtn.click();
    await page.waitForTimeout(80);
  }
}

async function verifyServerSideSeoLengthRejection(baseUrl, cookieHeader) {
  const getRes = await fetch(`${baseUrl}/admin/seo-settings`, { headers: { Cookie: cookieHeader } });
  const html = await getRes.text();
  const csrfMatch = html.match(/name="_csrf" value="([^"]+)"/);
  const csrf = csrfMatch ? csrfMatch[1] : '';
  const setCookies = getRes.headers.getSetCookie ? getRes.headers.getSetCookie() : [];
  const csrfCookie = setCookies.find((c) => c.startsWith('_csrf_token='))?.split(';')[0] || '';
  const fullCookie = csrfCookie ? `${cookieHeader}; ${csrfCookie}` : cookieHeader;

  const badTitleRes = await fetch(`${baseUrl}/admin/seo-settings`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: fullCookie },
    body: new URLSearchParams({ _csrf: csrf, seo_meta_home_title_id: 'X'.repeat(71) }).toString()
  });
  assert.strictEqual(badTitleRes.status, 302);
  assert.ok((badTitleRes.headers.get('location') || '').includes('/admin/seo-settings?error='), 'Server must reject >70 char title');

  const badDescRes = await fetch(`${baseUrl}/admin/seo-settings`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: fullCookie },
    body: new URLSearchParams({ _csrf: csrf, seo_meta_home_desc_en: 'Y'.repeat(161) }).toString()
  });
  assert.strictEqual(badDescRes.status, 302);
  assert.ok((badDescRes.headers.get('location') || '').includes('/admin/seo-settings?error='), 'Server must reject >160 char description');
}

function buildCustomSeoFixtures(pickedOgPath) {
  const map = {};
  for (const item of SEO_PAGE_SLOTS) {
    map[item.slot] = {
      pathId: item.path,
      pathEn: item.path === '/' ? '/en' : `/en${item.path}`,
      titleId: `QA Custom ID ${item.label}`,
      titleEn: `QA Custom EN ${item.label}`,
      descId: `Deskripsi SEO kustom ID untuk halaman ${item.label} pada pengujian E2E.`,
      descEn: `Custom English SEO description for ${item.label} page during E2E test.`,
      ogImage: item.slot === 'home' ? pickedOgPath : ''
    };
  }
  return map;
}

async function pickOgImageViaMediaPicker(page, slotKey) {
  await page.locator(`.btn-open-media-picker[data-target="${slotKey}"]`).click();
  await page.locator('#universalMediaPickerModal.open').waitFor({ state: 'visible' });
  const firstCard = page.locator('#mediaPickerGrid .media-picker-card').first();
  await firstCard.waitFor({ state: 'visible' });
  const pickedUrl = await firstCard.getAttribute('data-url');
  assert.ok(pickedUrl && pickedUrl.startsWith('/uploads/'), `Picked media URL invalid: ${pickedUrl}`);
  await firstCard.click();
  await page.locator('#btnConfirmSelectMedia').click();
  await page.locator('#universalMediaPickerModal').waitFor({ state: 'hidden' });
  assert.strictEqual(await page.locator(`#${slotKey}`).inputValue(), pickedUrl);
  return pickedUrl;
}

async function verifyAdminSettingsSeoCardAndReflection(browser, baseUrl, superuser, productSlug, postSlug, state) {
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await addAuthCookie(adminContext, baseUrl, superuser);
  const page = await adminContext.newPage();
  attachPageMonitors(page, state);

  try {
    await page.goto(`${baseUrl}/admin/settings`, { waitUntil: 'load' });
    assert.strictEqual(await page.locator('#seo_meta_home_title_id').count(), 0, '/admin/settings must not contain SEO fields');

    const seoMenuLink = page.locator('.app-sidebar a.nav-item[href="/admin/seo-settings"]');
    assert.strictEqual(await seoMenuLink.count(), 1, 'Sidebar must contain SEO Settings menu link');
    await Promise.all([
      page.waitForURL(`${baseUrl}/admin/seo-settings`),
      seoMenuLink.click()
    ]);

    const res = await page.goto(`${baseUrl}/admin/seo-settings`, { waitUntil: 'load' });
    assert.strictEqual(res.status(), 200);
    assert.strictEqual(res.headers()['x-robots-tag'], EXPECTED_X_ROBOTS);
    assert.strictEqual(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');
    assert.ok(await seoMenuLink.evaluate((el) => el.classList.contains('active')), 'SEO Settings menu must be active');
    await assertViewportsNoOverflow(page, '/admin/seo-settings');
    await page.setViewportSize({ width: 1440, height: 900 });

    const superToken = jwt.sign(superuser, getJwtSecret(), { expiresIn: '1h' });
    await verifyAdminSeoLiveCounterAndValidation(page, baseUrl, `${APP_CONFIG.SESSION_COOKIE_NAME}=${superToken}`);

    await page.goto(`${baseUrl}/admin/seo-settings`, { waitUntil: 'load' });
    await page.locator('#seo-btn-home').click();
    const pickedOgPath = await pickOgImageViaMediaPicker(page, 'seo_meta_home_og_image');
    const fixtures = buildCustomSeoFixtures(pickedOgPath);

    for (const item of SEO_PAGE_SLOTS) {
      const fx = fixtures[item.slot];
      await page.locator(`#seo-btn-${item.slot}`).click();
      await page.locator(`#seo-tab-${item.slot}.active`).waitFor({ state: 'visible' });
      await page.locator(`#${item.keys.title_id}`).fill(fx.titleId);
      await page.locator(`#${item.keys.title_en}`).fill(fx.titleEn);
      await page.locator(`#${item.keys.desc_id}`).fill(fx.descId);
      await page.locator(`#${item.keys.desc_en}`).fill(fx.descEn);

      const previewPanel = page.locator(`[data-seo-preview-slot="${item.slot}"]`);
      assert.strictEqual(await previewPanel.locator('[data-preview-title]').textContent(), fx.titleId);
      await previewPanel.locator('.stg-seo-lang-btn[data-preview-lang="en"]').click();
      assert.strictEqual(await previewPanel.locator('[data-preview-title]').textContent(), fx.titleEn);
      assert.ok((await previewPanel.locator('[data-preview-url]').textContent()).includes(fx.pathEn));
    }

    await Promise.all([
      page.waitForURL(/\/admin\/seo-settings\?success=/),
      page.locator('button[aria-label="Simpan seluruh pengaturan SEO halaman"]').click()
    ]);
    assert.strictEqual(await page.locator('.alert-success').count(), 1, 'Success alert must be rendered after saving SEO settings');
    assert.strictEqual(await page.locator('#seo_meta_home_title_id').inputValue(), fixtures.home.titleId, 'Saved home title_id must persist on reload');

    await verifyCustomSeoReflectionOnPublicPages(browser, baseUrl, fixtures, pickedOgPath, productSlug, postSlug, state);
  } finally {
    await adminContext.close();
  }
}

async function verifySingleCustomSlotLang(page, baseUrl, fx, lang, pickedOgPath) {
  const targetPath = lang === 'en' ? fx.pathEn : fx.pathId;
  const expectedTitle = lang === 'en' ? fx.titleEn : fx.titleId;
  const expectedDesc = lang === 'en' ? fx.descEn : fx.descId;

  await page.goto(`${baseUrl}${targetPath}`, { waitUntil: 'load' });
  const seo = await extractSeoSnapshot(page);
  assert.strictEqual(seo.title, expectedTitle, `[${targetPath}] Custom title must render exact without auto-append`);
  assert.strictEqual(seo.ogTitle, expectedTitle);
  assert.strictEqual(seo.twitterTitle, expectedTitle);
  assert.strictEqual(seo.description, expectedDesc);
  assert.strictEqual(seo.ogDescription, expectedDesc);
  assert.strictEqual(seo.twitterDescription, expectedDesc);

  if (fx.ogImage) {
    assert.strictEqual(seo.ogImage, `${baseUrl}${pickedOgPath}`, `[${targetPath}] og:image must reflect Media Picker selection`);
    assert.strictEqual(seo.twitterImage, `${baseUrl}${pickedOgPath}`, `[${targetPath}] twitter:image must reflect Media Picker selection`);
  }
}

async function verifyCustomSeoReflectionOnPublicPages(browser, baseUrl, fixtures, pickedOgPath, productSlug, postSlug, state) {
  const pubContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await pubContext.newPage();
  attachPageMonitors(page, state);

  try {
    for (const fx of Object.values(fixtures)) {
      await verifySingleCustomSlotLang(page, baseUrl, fx, 'id', pickedOgPath);
      await verifySingleCustomSlotLang(page, baseUrl, fx, 'en', pickedOgPath);
    }

    await page.goto(`${baseUrl}/en/products/${productSlug}`, { waitUntil: 'load' });
    const prodTitle = await page.title();
    assert.notStrictEqual(prodTitle, fixtures.products.titleEn, 'Product detail must not be overwritten by products listing slot');

    await page.goto(`${baseUrl}/en/news/${postSlug}`, { waitUntil: 'load' });
    const postTitle = await page.title();
    assert.notStrictEqual(postTitle, fixtures.news.titleEn, 'News detail must not be overwritten by news listing slot');
  } finally {
    await pubContext.close();
  }
}

async function verifyEnAjaxFilters(browser, baseUrl, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  attachPageMonitors(page, state);

  try {
    await page.goto(`${baseUrl}/en/products`, { waitUntil: 'load' });
    const catLink = page.locator('#plp-sidebar-list a.plp-sidebar-link[data-category]:not([data-category=""])').first();
    const catSlug = await catLink.getAttribute('data-category');
    assert.ok(catSlug, 'At least 1 product category is required for AJAX filter test');

    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/en/products') && res.url().includes('format=fragment') && res.status() === 200),
      catLink.click()
    ]);
    await page.waitForFunction(
      (slug) => window.location.search.includes(`category=${encodeURIComponent(slug)}`),
      catSlug
    );
    assert.ok(page.url().includes(`/en/products?category=${encodeURIComponent(catSlug)}`), `Product AJAX URL mismatch: ${page.url()}`);
    assert.ok(!page.url().includes('?lang='), 'Product AJAX URL must not contain ?lang=');

    const productHrefs = await page.locator('#plp-products-grid a[href*="/products/"]').evaluateAll(
      (els) => els.map((a) => a.getAttribute('href') || '')
    );
    for (const href of productHrefs) {
      assert.ok(href.startsWith('/en/products/'), `Product AJAX card link must keep /en prefix: ${href}`);
    }

    await page.goto(`${baseUrl}/en/news`, { waitUntil: 'load' });
    const beritaTab = page.locator('.nwl-tab-item[data-type="berita"]');
    await Promise.all([
      page.waitForResponse((res) => res.url().includes('/en/news') && res.url().includes('ajax=1') && res.status() === 200),
      beritaTab.click()
    ]);
    await page.waitForFunction(() => window.location.search.includes('type=berita'));
    assert.ok(page.url().includes('/en/news?type=berita'), `News AJAX URL mismatch: ${page.url()}`);
    assert.ok(!page.url().includes('?lang='), 'News AJAX URL must not contain ?lang=');

    const newsHrefs = await page.locator('#newsGrid a.nwl-card-title-link').evaluateAll(
      (els) => els.map((a) => a.getAttribute('href') || '')
    );
    for (const href of newsHrefs) {
      assert.ok(href.startsWith('/en/news/'), `News AJAX card link must keep /en prefix: ${href}`);
    }
  } finally {
    await context.close();
  }
}

async function verifyEnRfqAndTurnstile(browser, baseUrl, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  attachPageMonitors(page, state);
  await installTurnstileStub(page);

  try {
    await page.goto(`${baseUrl}/en/contact`, { waitUntil: 'load' });
    const formAction = await page.locator('#rfqForm').getAttribute('action');
    assert.strictEqual(formAction, '/en/contact', 'RFQ form action on /en/contact must be /en/contact');

    await page.locator('#submitBtn').click();
    assert.ok(await page.locator('#name.is-invalid').count() > 0, 'Empty RFQ submit must mark #name invalid');
    assert.ok(page.url().endsWith('/en/contact'), 'Invalid RFQ submit must remain on /en/contact');

    await page.locator('#name').fill('E2E Test Buyer');
    await page.locator('#company').fill('PT E2E Automation');
    await page.locator('#email').fill(TEST_RFQ_EMAIL);
    await page.locator('#phone').fill('+628123456789');
    await page.locator('#quantity').fill('5000 pcs');
    await page.locator('#message').fill('Requesting quotation for biodegradable retail shopping bags on EN page.');

    const hasTokenInput = await page.locator('#rfqForm input[name="cf-turnstile-response"]').count();
    if (hasTokenInput === 0) {
      await page.evaluate(() => {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = 'cf-turnstile-response';
        input.value = 'XXXX.DUMMY.TOKEN.XXXX';
        document.getElementById('rfqForm')?.appendChild(input);
      });
    }

    await Promise.all([
      page.waitForURL(/\/en\/contact\?success=1/),
      page.locator('#submitBtn').click()
    ]);
    assert.ok(await page.locator('.cf-alert-success').isVisible(), 'RFQ success alert must be visible on /en/contact');

    const created = await inquiryModel.findAll({ search: TEST_RFQ_EMAIL, limit: 5 });
    assert.ok(created.length >= 1, 'RFQ submission must persist inquiry in DB');

    await verifyRfqNegativeSecurityChecks(baseUrl);
  } finally {
    await cleanupTestInquiries();
    await context.close();
  }
}

async function verifyRfqNegativeSecurityChecks(baseUrl) {
  const noCsrf = await fetch(`${baseUrl}/en/contact`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'name=Bot&email=bot@evil.test&phone=081234567&message=Unauthorized'
  });
  assert.strictEqual(noCsrf.status, 403, 'POST /en/contact without CSRF must return 403');

  const getContact = await fetch(`${baseUrl}/en/contact`);
  const html = await getContact.text();
  const csrfMatch = html.match(/name="_csrf" value="([^"]+)"/);
  const csrf = csrfMatch ? csrfMatch[1] : '';
  const csrfCookie = (getContact.headers.getSetCookie?.() || [])
    .find((c) => c.startsWith('_csrf_token='))?.split(';')[0] || '';

  const badTurnstile = await fetch(`${baseUrl}/en/contact`, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: csrfCookie
    },
    body: new URLSearchParams({
      _csrf: csrf,
      name: 'Valid Name',
      email: 'valid@example.com',
      phone: '08123456789',
      message: 'Valid length inquiry message without turnstile token.',
      'cf-turnstile-response': ''
    }).toString()
  });
  assert.strictEqual(badTurnstile.status, 302, 'Missing Turnstile token must redirect with error');
  assert.ok((badTurnstile.headers.get('location') || '').includes('/en/contact?error=turnstile'));
}

async function verifyAdminNoindexInBrowser(browser, baseUrl, superuser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  attachPageMonitors(page, state);

  try {
    const loginRes = await page.goto(`${baseUrl}/admin/login`, { waitUntil: 'load' });
    assert.strictEqual(loginRes.status(), 200);
    assert.strictEqual(loginRes.headers()['x-robots-tag'], EXPECTED_X_ROBOTS);
    assert.strictEqual(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');

    await addAuthCookie(context, baseUrl, superuser);
    for (const adminPath of ['/admin/dashboard', '/admin/settings', '/admin/seo-settings']) {
      const res = await page.goto(`${baseUrl}${adminPath}`, { waitUntil: 'load' });
      assert.strictEqual(res.status(), 200);
      assert.strictEqual(res.headers()['x-robots-tag'], EXPECTED_X_ROBOTS);
      assert.strictEqual(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');
    }

    await addAuthCookie(context, baseUrl, { id: 999, email: 'editor@euodoo.com', name: 'Editor QA', role: 'editor' });
    state.allowHttpErrorStatus = 403;
    const forbiddenRes = await page.goto(`${baseUrl}/admin/users`, { waitUntil: 'load' });
    assert.strictEqual(forbiddenRes.status(), 403);
    assert.strictEqual(forbiddenRes.headers()['x-robots-tag'], EXPECTED_X_ROBOTS);
    assert.strictEqual(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow');
    state.allowHttpErrorStatus = null;
  } finally {
    await context.close();
  }
}

async function runE2eSuite() {
  console.log('=== STARTING T-526 PLAYWRIGHT E2E REGRESSION & MULTI-VIEWPORT QA ===');
  const { server, baseUrl } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const seoSnapshot = await snapshotSeoSettings();
  const state = {
    consoleErrors: [],
    pageErrors: [],
    assetErrors: [],
    allowHttpErrorStatus: null
  };

  try {
    const [products, posts, superuser] = await Promise.all([
      productModel.findAll({ activeOnly: true, limit: 1, offset: 0 }),
      postModel.findAll({ status: 'published', limit: 1, offset: 0 }),
      resolveSuperadminPayload()
    ]);
    assert.ok(products.length > 0 && products[0].slug, 'Minimal 1 produk aktif dibutuhkan');
    assert.ok(posts.length > 0 && posts[0].slug, 'Minimal 1 berita terbit dibutuhkan');

    const productSlug = products[0].slug;
    const postSlug = posts[0].slug;
    const routes = [
      { slot: 'home', idPath: '/', enPath: '/en', jsonLdType: 'Organization' },
      { slot: 'products', idPath: '/products', enPath: '/en/products', jsonLdType: null },
      { slot: null, idPath: `/products/${productSlug}`, enPath: `/en/products/${productSlug}`, jsonLdType: 'Product' },
      { slot: 'about', idPath: '/about', enPath: '/en/about', jsonLdType: null },
      { slot: 'capabilities', idPath: '/capabilities', enPath: '/en/capabilities', jsonLdType: null },
      { slot: 'news', idPath: '/news', enPath: '/en/news', jsonLdType: null },
      { slot: null, idPath: `/news/${postSlug}`, enPath: `/en/news/${postSlug}`, jsonLdType: 'Article' },
      { slot: 'contact', idPath: '/contact', enPath: '/en/contact', jsonLdType: null }
    ];

    await verifyRoutesMultiViewportAndSwitcher(browser, baseUrl, routes, state);
    console.log('  [PASS] 8 public routes x [320, 768, 1024, 1440] x [id, en] SEO, JSON-LD, switcher & 0 overflow');

    await verifyAdminSettingsSeoCardAndReflection(browser, baseUrl, superuser, productSlug, postSlug, state);
    console.log('  [PASS] /admin/seo-settings (sidebar nav, live counter, >70/>160 rejection, Media Picker OG, 6-page reflection)');

    await verifyEnAjaxFilters(browser, baseUrl, state);
    console.log('  [PASS] AJAX filters on /en/products & /en/news preserve /en prefix');

    await verifyEnRfqAndTurnstile(browser, baseUrl, state);
    console.log('  [PASS] RFQ validation, CSRF & Turnstile on /en/contact + DB cleanup');

    await verifyAdminNoindexInBrowser(browser, baseUrl, superuser, state);
    console.log('  [PASS] /admin/* X-Robots-Tag & meta robots noindex verified in browser');

    assert.deepStrictEqual(state.consoleErrors, [], `Console errors found: ${JSON.stringify(state.consoleErrors)}`);
    assert.deepStrictEqual(state.pageErrors, [], `Page errors found: ${JSON.stringify(state.pageErrors)}`);
    assert.deepStrictEqual(state.assetErrors, [], `CSS/JS >=400 errors found: ${JSON.stringify(state.assetErrors)}`);
    console.log('  [PASS] 0 console errors, 0 page errors, 0 CSS/JS 404s');
    console.log('=== ALL T-526 E2E REGRESSION CHECKS PASSED! ===');
  } finally {
    await restoreSeoSettings(seoSnapshot);
    await cleanupTestInquiries();
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
}

runE2eSuite().catch((err) => {
  console.error('T-526 E2E Suite FAILED:', err);
  process.exit(1);
});
