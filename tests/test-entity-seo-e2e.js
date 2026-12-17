import assert from 'node:assert/strict';
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { chromium } from 'playwright';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../app.js');
const { default: pool, execute } = await import('../config/database.js');
const { closeSessionStore } = await import('../config/session.js');
const { clearSettingsCache } = await import('../middleware/settingsMiddleware.js');
const { default: userModel } = await import('../models/userModel.js');
const { default: sessionModel } = await import('../models/sessionModel.js');
const { default: settingModel } = await import('../models/settingModel.js');
const { default: productModel } = await import('../models/productModel.js');
const { default: postModel } = await import('../models/postModel.js');
const { default: slugRedirectModel } = await import('../models/slugRedirectModel.js');
const { SEO_PAGE_SLOTS } = await import('../utils/pageSeoMeta.js');

const ENTITY_VIEWPORTS = [
  { name: '320px', width: 320, height: 700, expectedCols: 1 },
  { name: '375px', width: 375, height: 750, expectedCols: 1 },
  { name: '768px', width: 768, height: 1024, expectedCols: 1 },
  { name: '1024px', width: 1024, height: 768, expectedCols: 1 },
  { name: '1440px', width: 1440, height: 900, expectedCols: 2 }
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
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (state.allowHttpErrorStatus && text.includes(`status of ${state.allowHttpErrorStatus}`)) return;
    state.consoleErrors.push(text);
  });
  page.on('pageerror', (err) => state.pageErrors.push(err.message));
  page.on('response', (res) => {
    const url = res.url();
    if (/\.(?:css|js)(?:[?#]|$)/i.test(url) && res.status() >= 400) {
      state.assetErrors.push(`${res.status()} ${url}`);
    }
  });
}

async function createTempSuperadmin(cleanup) {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const email = `e2e-entity-seo-${suffix}@euodoo.local`;
  const password = 'E2eEntitySeo!2026';
  const passwordHash = await bcrypt.hash(password, 10);
  const id = await userModel.create({
    name: `E2E Entity SEO ${suffix}`,
    email,
    password_hash: passwordHash,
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

async function clickPostTab(page, tabId) {
  await page.locator(`button[data-tab="${tabId}"]`).click();
  await page.locator(`#${tabId}.active`).waitFor({ state: 'visible' });
}

function getAllSeoSettingKeys() {
  return SEO_PAGE_SLOTS.flatMap((slot) => [
    slot.keys.title_id,
    slot.keys.title_en,
    slot.keys.desc_id,
    slot.keys.desc_en,
    slot.keys.og_image
  ]);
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

async function dismissSwalIfVisible(page) {
  const confirmBtn = page.locator('.swal2-confirm');
  if (await confirmBtn.isVisible()) {
    await confirmBtn.click();
    await page.waitForTimeout(80);
  }
}

async function assertSeoWorkspaceResponsive(page, label) {
  for (const vp of ENTITY_VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(50);

    const metrics = await page.evaluate(() => {
      const ws = document.querySelector('.stg-seo-workspace');
      const cols = ws ? getComputedStyle(ws).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length : 0;
      const overflow = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      return { cols, overflow };
    });

    assert.strictEqual(metrics.cols, vp.expectedCols, `[${label} @ ${vp.name}] Expected ${vp.expectedCols} grid cols, got ${metrics.cols}`);
    assert.ok(metrics.overflow <= 1, `[${label} @ ${vp.name}] Horizontal overflow: ${metrics.overflow}px`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function setRawFieldValue(locator, value) {
  await locator.evaluate((el, val) => {
    el.removeAttribute('maxlength');
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

async function assertEntityCountersAndSubmitBlock(page, submitSelector, expectedPathPart) {
  const titleInput = page.locator('#meta_title_id');
  const titleCount = page.locator('#meta_title_id_count');
  const descInput = page.locator('#meta_description_id');
  const descCount = page.locator('#meta_description_id_count');
  const submitBtn = page.locator(submitSelector);

  assert.strictEqual(await titleCount.textContent(), '0 / 70');
  assert.strictEqual(await descCount.textContent(), '0 / 160');

  await titleInput.fill('W'.repeat(60));
  assert.strictEqual(await titleCount.textContent(), '60 / 70');
  assert.ok(await titleCount.evaluate((el) => el.classList.contains('stg-seo-count--warn')));

  await setRawFieldValue(titleInput, 'T'.repeat(75));
  assert.strictEqual(await titleCount.textContent(), '75 / 70');
  assert.ok(await titleCount.evaluate((el) => el.classList.contains('stg-seo-count--over')));

  await submitBtn.click();
  await page.waitForTimeout(120);
  assert.ok(page.url().includes(expectedPathPart), 'Submit >70 char title must be blocked client-side');
  await dismissSwalIfVisible(page);
  await titleInput.fill('');

  await setRawFieldValue(descInput, 'D'.repeat(165));
  assert.strictEqual(await descCount.textContent(), '165 / 160');
  assert.ok(await descCount.evaluate((el) => el.classList.contains('stg-seo-count--over')));

  await submitBtn.click();
  await page.waitForTimeout(120);
  assert.ok(page.url().includes(expectedPathPart), 'Submit >160 char description must be blocked client-side');
  await dismissSwalIfVisible(page);
  await descInput.fill('');
}

async function pickSingleMediaViaModal(page, triggerSelector, targetInputSelector, preferredIndex = 0) {
  await page.locator(triggerSelector).click();
  await page.locator('#universalMediaPickerModal.open').waitFor({ state: 'visible' });
  const cards = page.locator('#mediaPickerGrid .media-picker-card');
  await cards.first().waitFor({ state: 'visible' });
  const total = await cards.count();
  const card = total > preferredIndex ? cards.nth(preferredIndex) : cards.first();
  const url = await card.getAttribute('data-url');
  assert.ok(url && url.startsWith('/uploads/'), `Invalid picked media URL: ${url}`);
  await card.click();
  await page.locator('#btnConfirmSelectMedia').click();
  await page.locator('#universalMediaPickerModal').waitFor({ state: 'hidden' });
  if (targetInputSelector) {
    assert.strictEqual(await page.locator(targetInputSelector).inputValue(), url);
  }
  return url;
}

async function clearOgMedia(page, ogInputId) {
  const clearBtn = page.locator(`.media-picker-component:has(#${ogInputId}) .btn-clear-media`);
  await clearBtn.click();
  assert.strictEqual(await page.locator(`#${ogInputId}`).inputValue(), '');
}

async function selectFirstDropdownOption(page, selectId) {
  const customDd = page.locator(`.eu-dd:has(#${selectId})`);
  if (await customDd.count() > 0) {
    await customDd.locator('.eu-dd-trigger').click();
    const firstItem = customDd.locator('.eu-dd-item[data-value]:not([data-value=""])').first();
    if (await firstItem.count() > 0) await firstItem.click();
    return;
  }
  const firstVal = await page.locator(`#${selectId} option`).evaluateAll((opts) => {
    const found = opts.find((o) => o.value && o.value.trim() !== '');
    return found ? found.value : '';
  });
  if (firstVal) await page.locator(`#${selectId}`).selectOption(firstVal);
}

async function extractPublicHeadSeo(page) {
  return page.evaluate(() => ({
    title: document.title || '',
    description: document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
    ogImage: document.querySelector('meta[property="og:image"]')?.getAttribute('content') || ''
  }));
}

async function assertPublicEntitySeo(page, baseUrl, urls, expected) {
  await page.goto(`${baseUrl}${urls.id}`, { waitUntil: 'load' });
  const seoId = await extractPublicHeadSeo(page);
  assert.strictEqual(seoId.title, expected.titleId);
  assert.strictEqual(seoId.description, expected.descId);
  assert.strictEqual(seoId.ogImage, expected.ogImageAbs);

  await page.goto(`${baseUrl}${urls.en}`, { waitUntil: 'load' });
  const seoEn = await extractPublicHeadSeo(page);
  assert.strictEqual(seoEn.title, expected.titleEn);
  assert.strictEqual(seoEn.description, expected.descEn);
  assert.strictEqual(seoEn.ogImage, expected.ogImageAbs);
}

async function verifyProductDynamicPreviewAndPickers(page, companyName) {
  const thumbUrl = await pickSingleMediaViaModal(page, '.btn-open-media-picker[data-target="product_image_url"]', '#product_image_url', 0);

  await page.locator('#btnOpenGalleryPicker').click();
  await page.locator('#universalMediaPickerModal.open').waitFor({ state: 'visible' });
  const galleryCard = page.locator('#mediaPickerGrid .media-picker-card').first();
  await galleryCard.waitFor({ state: 'visible' });
  await galleryCard.click();
  await page.locator('#btnConfirmSelectMedia').click();
  await page.locator('#universalMediaPickerModal').waitFor({ state: 'hidden' });
  const galleryVal = await page.locator('#gallery_images_input').inputValue();
  assert.notStrictEqual(galleryVal, '[]', 'Product gallery must retain picked item');

  await page.locator('#name_id').fill('Kantong Uji Dinamis');
  await page.locator('#name_en').fill('Dynamic Test Bag');
  await page.locator('#short_description_id').fill('Ringkasan produk ID untuk pratinjau real-time.');
  await page.locator('#short_description_en').fill('English summary for real-time SERP preview.');

  const panel = page.locator('[data-seo-preview-slot="product"]');
  assert.strictEqual(await panel.locator('[data-preview-title]').textContent(), `Kantong Uji Dinamis | ${companyName}`);
  assert.strictEqual(await panel.locator('[data-preview-desc]').textContent(), 'Ringkasan produk ID untuk pratinjau real-time.');
  assert.ok((await panel.locator('[data-preview-og-img]').getAttribute('src')).includes(thumbUrl));

  await panel.locator('.stg-seo-lang-btn[data-preview-lang="en"]').click();
  assert.strictEqual(await panel.locator('[data-preview-title]').textContent(), `Dynamic Test Bag | ${companyName}`);
  assert.strictEqual(await panel.locator('[data-preview-desc]').textContent(), 'English summary for real-time SERP preview.');
  await panel.locator('.stg-seo-lang-btn[data-preview-lang="id"]').click();

  await pickSingleMediaViaModal(page, '.btn-open-media-picker[data-target="product_og_image"]', '#product_og_image', 1);
  assert.strictEqual(await page.locator('#product_image_url').inputValue(), thumbUrl, 'Picking OG must not overwrite main thumbnail');
  assert.strictEqual(await page.locator('#gallery_images_input').inputValue(), galleryVal, 'Picking OG must not overwrite gallery');

  await clearOgMedia(page, 'product_og_image');
  assert.strictEqual(await page.locator('#product_image_url').inputValue(), thumbUrl, 'Clearing OG must not clear main thumbnail');
  assert.strictEqual(await page.locator('#gallery_images_input').inputValue(), galleryVal, 'Clearing OG must not clear gallery');

  return pickSingleMediaViaModal(page, '.btn-open-media-picker[data-target="product_og_image"]', '#product_og_image', 1);
}

async function verifyProductEntitySeoFlow(adminPage, pubPage, baseUrl, companyName, runId, cleanup) {
  await adminPage.goto(`${baseUrl}/admin/products/create`, { waitUntil: 'load' });
  await assertSeoWorkspaceResponsive(adminPage, '/admin/products/create');
  await assertEntityCountersAndSubmitBlock(adminPage, 'button[aria-label="Simpan produk baru"]', '/admin/products/create');

  const ogUrl = await verifyProductDynamicPreviewAndPickers(adminPage, companyName);
  const nameId = `Produk E2E SEO ${runId}`;
  const nameEn = `E2E SEO Product ${runId}`;
  const slug = `produk-e2e-seo-${runId}`;
  const seoFx = {
    titleId: `Judul Kustom Produk ID ${runId}`,
    titleEn: `Custom Product Title EN ${runId}`,
    descId: `Deskripsi meta kustom produk Indonesia ${runId}.`,
    descEn: `Custom English product meta description ${runId}.`
  };

  await selectFirstDropdownOption(adminPage, 'category_id');
  await adminPage.locator('#name_id').fill(nameId);
  await adminPage.locator('#name_en').fill(nameEn);
  await adminPage.locator('#meta_title_id').fill(seoFx.titleId);
  await adminPage.locator('#meta_title_en').fill(seoFx.titleEn);
  await adminPage.locator('#meta_description_id').fill(seoFx.descId);
  await adminPage.locator('#meta_description_en').fill(seoFx.descEn);

  await Promise.all([
    adminPage.waitForURL(/\/admin\/products\?success=/),
    adminPage.locator('button[aria-label="Simpan produk baru"]').click()
  ]);

  const saved = await productModel.findBySlug(slug);
  assert.ok(saved && saved.id, 'Created product must exist in DB');
  cleanup.productIds.push(saved.id);

  await adminPage.goto(`${baseUrl}/admin/products/${saved.id}/edit`, { waitUntil: 'load' });
  await assertSeoWorkspaceResponsive(adminPage, `/admin/products/${saved.id}/edit`);
  assert.strictEqual(await adminPage.locator('#meta_title_id').inputValue(), seoFx.titleId);
  assert.strictEqual(await adminPage.locator('#meta_title_en').inputValue(), seoFx.titleEn);
  assert.strictEqual(await adminPage.locator('#meta_description_id').inputValue(), seoFx.descId);
  assert.strictEqual(await adminPage.locator('#meta_description_en').inputValue(), seoFx.descEn);
  assert.strictEqual(await adminPage.locator('#product_og_image').inputValue(), ogUrl);

  const pubUrls = { id: `/products/${slug}`, en: `/en/products/${slug}` };
  await assertPublicEntitySeo(pubPage, baseUrl, pubUrls, { ...seoFx, ogImageAbs: `${baseUrl}${ogUrl}` });

  await adminPage.locator('#meta_title_id').fill('');
  await adminPage.locator('#meta_title_en').fill('');
  await Promise.all([
    adminPage.waitForURL(/\/admin\/products\?success=/),
    adminPage.locator('button[aria-label="Simpan perubahan produk"]').click()
  ]);
  await assertPublicEntitySeo(pubPage, baseUrl, pubUrls, {
    titleId: `${nameId} | ${companyName}`,
    titleEn: `${nameEn} | ${companyName}`,
    descId: seoFx.descId,
    descEn: seoFx.descEn,
    ogImageAbs: `${baseUrl}${ogUrl}`
  });
}

async function verifyPostDynamicPreviewAndPickers(page, companyName, runId) {
  await clickPostTab(page, 'post-tab-pub');
  const coverUrl = await pickSingleMediaViaModal(page, '.btn-open-media-picker[data-target="post_image_url"]', '#post_image_url', 0);
  const slug = `artikel-e2e-seo-${runId}`;

  await page.locator('#title_id').fill(`Artikel Uji Dinamis ${runId}`);
  await page.locator('#title_en').fill(`Dynamic Test Article ${runId}`);
  await page.locator('#slug').fill(slug);

  await clickPostTab(page, 'post-tab-seo');
  const panel = page.locator('[data-seo-preview-slot="post"]');
  assert.strictEqual(await panel.locator('[data-preview-title]').textContent(), `Artikel Uji Dinamis ${runId} | ${companyName}`);
  assert.strictEqual(await panel.locator('[data-preview-url]').textContent(), `euodoo.co.id/news/${slug}`);
  assert.ok((await panel.locator('[data-preview-og-img]').getAttribute('src')).includes(coverUrl));

  await panel.locator('.stg-seo-lang-btn[data-preview-lang="en"]').click();
  assert.strictEqual(await panel.locator('[data-preview-title]').textContent(), `Dynamic Test Article ${runId} | ${companyName}`);
  assert.strictEqual(await panel.locator('[data-preview-url]').textContent(), `euodoo.co.id/en/news/${slug}`);
  await panel.locator('.stg-seo-lang-btn[data-preview-lang="id"]').click();

  await pickSingleMediaViaModal(page, '.btn-open-media-picker[data-target="post_og_image"]', '#post_og_image', 1);
  assert.strictEqual(await page.locator('#post_image_url').inputValue(), coverUrl, 'Picking post OG must not overwrite cover');

  await clearOgMedia(page, 'post_og_image');
  assert.strictEqual(await page.locator('#post_image_url').inputValue(), coverUrl, 'Clearing post OG must not clear cover');

  return pickSingleMediaViaModal(page, '.btn-open-media-picker[data-target="post_og_image"]', '#post_og_image', 1);
}

async function verifyPostEntitySeoFlow(adminPage, pubPage, baseUrl, companyName, runId, cleanup) {
  await adminPage.goto(`${baseUrl}/admin/posts/create`, { waitUntil: 'load' });
  await clickPostTab(adminPage, 'post-tab-seo');
  await assertSeoWorkspaceResponsive(adminPage, '/admin/posts/create');
  await assertEntityCountersAndSubmitBlock(adminPage, 'button[aria-label="Simpan dan publikasikan artikel"]', '/admin/posts/create');

  const ogUrl = await verifyPostDynamicPreviewAndPickers(adminPage, companyName, runId);
  const titleId = `Artikel E2E SEO ${runId}`;
  const titleEn = `E2E SEO Article ${runId}`;
  const slug = `artikel-e2e-seo-${runId}`;
  const seoFx = {
    titleId: `Judul Kustom Artikel ID ${runId}`,
    titleEn: `Custom Article Title EN ${runId}`,
    descId: `Deskripsi meta kustom artikel Indonesia ${runId}.`,
    descEn: `Custom English article meta description ${runId}.`
  };

  await clickPostTab(adminPage, 'post-tab-pub');
  await adminPage.locator('#title_id').fill(titleId);
  await adminPage.locator('#title_en').fill(titleEn);
  await adminPage.locator('#slug').fill(slug);

  await clickPostTab(adminPage, 'post-tab-content');
  await adminPage.evaluate(() => {
    const html = '<p>Konten artikel E2E pengujian Entity SEO.</p>';
    const tiny = window.tinymce?.get('content_id');
    if (tiny) tiny.setContent(html);
    const cId = document.getElementById('content_id');
    if (cId) cId.value = html;
    if (window.tinymce) window.tinymce.triggerSave();
  });

  await clickPostTab(adminPage, 'post-tab-seo');
  await adminPage.locator('#meta_title_id').fill(seoFx.titleId);
  await adminPage.locator('#meta_title_en').fill(seoFx.titleEn);
  await adminPage.locator('#meta_description_id').fill(seoFx.descId);
  await adminPage.locator('#meta_description_en').fill(seoFx.descEn);

  await Promise.all([
    adminPage.waitForURL(/\/admin\/posts\?success=/),
    adminPage.locator('button[aria-label="Simpan dan publikasikan artikel"]').click()
  ]);

  const saved = await postModel.findBySlug(slug);
  assert.ok(saved && saved.id, 'Created post must exist in DB');
  cleanup.postIds.push(saved.id);

  await adminPage.goto(`${baseUrl}/admin/posts/${saved.id}/edit`, { waitUntil: 'load' });
  await clickPostTab(adminPage, 'post-tab-seo');
  await assertSeoWorkspaceResponsive(adminPage, `/admin/posts/${saved.id}/edit`);
  assert.strictEqual(await adminPage.locator('#meta_title_id').inputValue(), seoFx.titleId);
  assert.strictEqual(await adminPage.locator('#meta_title_en').inputValue(), seoFx.titleEn);
  assert.strictEqual(await adminPage.locator('#meta_description_id').inputValue(), seoFx.descId);
  assert.strictEqual(await adminPage.locator('#meta_description_en').inputValue(), seoFx.descEn);
  assert.strictEqual(await adminPage.locator('#post_og_image').inputValue(), ogUrl);

  const pubUrls = { id: `/news/${slug}`, en: `/en/news/${slug}` };
  await assertPublicEntitySeo(pubPage, baseUrl, pubUrls, { ...seoFx, ogImageAbs: `${baseUrl}${ogUrl}` });

  await adminPage.locator('#meta_title_id').fill('');
  await adminPage.locator('#meta_title_en').fill('');
  await Promise.all([
    adminPage.waitForURL(/\/admin\/posts\?success=/),
    adminPage.locator('button[aria-label="Simpan perubahan artikel"]').click()
  ]);
  await assertPublicEntitySeo(pubPage, baseUrl, pubUrls, {
    titleId: `${titleId} | ${companyName}`,
    titleEn: `${titleEn} | ${companyName}`,
    descId: seoFx.descId,
    descEn: seoFx.descEn,
    ogImageAbs: `${baseUrl}${ogUrl}`
  });
}

async function verifySeoSettingsAndCapabilitiesRemoval(adminPage, pubPage, baseUrl, state) {
  await adminPage.goto(`${baseUrl}/admin/seo-settings`, { waitUntil: 'load' });
  assert.strictEqual(await adminPage.locator('.about-tabs-nav .about-tab-btn').count(), 5, '/admin/seo-settings must have 5 tabs');
  assert.strictEqual(await adminPage.locator('#seo-btn-capabilities').count(), 0, 'Capabilities SEO tab must be removed');
  assert.strictEqual(await adminPage.locator('.app-sidebar a[href*="capabilities"]').count(), 0, 'Admin sidebar must not contain Capabilities link');

  const testTitle = 'QA E2E Home SEO Title';
  await adminPage.locator('#seo_meta_home_title_id').fill(testTitle);
  assert.strictEqual(await adminPage.locator('[data-seo-preview-slot="home"] [data-preview-title]').textContent(), testTitle);
  await Promise.all([
    adminPage.waitForURL(/\/admin\/seo-settings\?success=/),
    adminPage.locator('button[aria-label="Simpan seluruh pengaturan SEO halaman"]').click()
  ]);
  assert.strictEqual(await adminPage.locator('.alert-success').count(), 1);
  assert.strictEqual(await adminPage.locator('#seo_meta_home_title_id').inputValue(), testTitle);

  await adminPage.goto(`${baseUrl}/admin/home-content`, { waitUntil: 'load' });
  await adminPage.locator('.about-tab-btn[data-tab="tab-home-cta"]').click();
  await adminPage.locator('#tab-home-cta.active').waitFor({ state: 'visible' });
  assert.strictEqual(await adminPage.locator('#tab-home-cta input[name^="cta_page_"]').count(), 8, 'Global CTA must have exactly 8 page toggles');
  assert.strictEqual(await adminPage.locator('#tab-home-cta input[name="cta_page_capabilities"]').count(), 0);

  const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
  assert.strictEqual(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  assert.equal(sitemapXml.includes('/capabilities'), false, '/sitemap.xml must not list /capabilities');

  state.allowHttpErrorStatus = 404;
  for (const removedPath of ['/capabilities', '/en/capabilities', '/admin/capabilities']) {
    const targetPage = removedPath.startsWith('/admin') ? adminPage : pubPage;
    const res = await targetPage.goto(`${baseUrl}${removedPath}`, { waitUntil: 'load' });
    assert.strictEqual(res.status(), 404, `${removedPath} must return HTTP 404`);
  }
  state.allowHttpErrorStatus = null;
}

async function cleanupCreatedEntities(cleanup) {
  for (const id of cleanup.productIds) {
    await slugRedirectModel.deleteByEntity('product', id).catch(() => {});
    await productModel.delete(id).catch(() => {});
  }
  for (const id of cleanup.postIds) {
    await slugRedirectModel.deleteByEntity('post', id).catch(() => {});
    await postModel.delete(id).catch(() => {});
  }
  for (const uid of cleanup.userIds) {
    await sessionModel.deleteByUserId(uid).catch(() => {});
    await userModel.delete(uid).catch(() => {});
  }
}

async function runEntitySeoE2e() {
  console.log('=== STARTING T-546 PLAYWRIGHT E2E: ENTITY SEO & CAPABILITIES REMOVAL ===');
  const { server, baseUrl } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const seoSnapshot = await snapshotSeoSettings();
  const cleanup = { productIds: [], postIds: [], userIds: [] };
  const state = { consoleErrors: [], pageErrors: [], assetErrors: [], allowHttpErrorStatus: null };
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pubContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });

  try {
    const [tempAdmin, allSettings] = await Promise.all([createTempSuperadmin(cleanup), settingModel.getAll()]);
    const companyName = allSettings.company_name || 'PT Euodoo Plastic';
    const runId = Date.now();

    const adminPage = await adminContext.newPage();
    const pubPage = await pubContext.newPage();
    attachPageMonitors(adminPage, state);
    attachPageMonitors(pubPage, state);
    await loginViaUi(adminPage, baseUrl, tempAdmin);

    await verifyProductEntitySeoFlow(adminPage, pubPage, baseUrl, companyName, runId, cleanup);
    console.log('  [PASS] Product Add/Edit Entity SEO (2-col->1-col, 70/160 block, live fallback, isolated OG picker, Bug A1 & public meta)');

    await verifyPostEntitySeoFlow(adminPage, pubPage, baseUrl, companyName, runId, cleanup);
    console.log('  [PASS] Post Add/Edit Entity SEO (2-col->1-col, 70/160 block, live fallback, isolated OG picker, Bug A1 & public meta)');

    await verifySeoSettingsAndCapabilitiesRemoval(adminPage, pubPage, baseUrl, state);
    console.log('  [PASS] 5 SEO tabs, 8 Global CTA pages, clean sitemap/sidebar, and 404 on /capabilities routes');

    assert.deepStrictEqual(state.consoleErrors, [], `Console errors found: ${JSON.stringify(state.consoleErrors)}`);
    assert.deepStrictEqual(state.pageErrors, [], `Page errors found: ${JSON.stringify(state.pageErrors)}`);
    assert.deepStrictEqual(state.assetErrors, [], `Asset >=400 errors found: ${JSON.stringify(state.assetErrors)}`);
    console.log('=== ALL T-546 E2E CHECKS PASSED! ===');
  } finally {
    await cleanupCreatedEntities(cleanup);
    await restoreSeoSettings(seoSnapshot);
    await adminContext.close();
    await pubContext.close();
    await browser.close();
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await closeSessionStore();
    await pool.end();
  }
}

runEntitySeoE2e().catch((err) => {
  console.error('T-546 E2E Suite FAILED:', err);
  process.exit(1);
});
