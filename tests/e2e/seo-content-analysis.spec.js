import { test, expect } from 'playwright/test';
import bcrypt from 'bcryptjs';
import 'dotenv/config';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../../app.js');
const { default: pool, execute } = await import('../../config/database.js');
const { closeSessionStore } = await import('../../config/session.js');
const { clearSettingsCache } = await import('../../middleware/settingsMiddleware.js');
const { default: userModel } = await import('../../models/userModel.js');
const { default: sessionModel } = await import('../../models/sessionModel.js');
const { default: settingModel } = await import('../../models/settingModel.js');
const { default: productModel } = await import('../../models/productModel.js');
const { default: postModel } = await import('../../models/postModel.js');
const { default: slugRedirectModel } = await import('../../models/slugRedirectModel.js');
const { SEO_PAGE_SLOTS } = await import('../../utils/pageSeoMeta.js');

const VIEWPORTS = [
  { name: '320px', width: 320, height: 700, expectedCols: 1, checkTouch: true },
  { name: '768px', width: 768, height: 1024, expectedCols: 1, checkTouch: true },
  { name: '1024px', width: 1024, height: 768, expectedCols: 1, checkTouch: false },
  { name: '1440px', width: 1440, height: 900, expectedCols: 2, checkTouch: false }
];

let server;
let baseUrl;
let tempAdmin;
let companyName;
let seoSnapshot;
const cleanup = { productIds: [], postIds: [], userIds: [] };

function getAll45SeoKeys() {
  return SEO_PAGE_SLOTS.flatMap((slot) => Object.values(slot.keys));
}

async function createTempSuperadmin() {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const email = `e2e-seo-analyzer-${suffix}@euodoo.local`;
  const password = 'E2eSeoAnalyzer!2026';
  const passwordHash = await bcrypt.hash(password, 10);
  const id = await userModel.create({
    name: `E2E SEO Analyzer ${suffix}`,
    email,
    password_hash: passwordHash,
    role: 'superadmin'
  });
  cleanup.userIds.push(id);
  return { id, email, password };
}

async function snapshotAllSeoSettings() {
  const all = await settingModel.getAll();
  const snap = {};
  for (const key of getAll45SeoKeys()) {
    snap[key] = Object.hasOwn(all, key) ? all[key] : null;
  }
  return snap;
}

async function restoreAllSeoSettings(snap) {
  if (!snap) return;
  for (const [key, value] of Object.entries(snap)) {
    if (value === null) {
      await execute('DELETE FROM settings WHERE setting_key = ?', [key]);
    } else {
      await settingModel.set(key, value);
    }
  }
  clearSettingsCache();
}

function attachMonitors(page) {
  const errors = { console: [], page: [], assets: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.console.push(msg.text());
  });
  page.on('pageerror', (err) => errors.page.push(err.message));
  page.on('response', (res) => {
    const url = res.url();
    if (/\.(?:css|js)(?:[?#]|$)/i.test(url) && res.status() >= 400) {
      errors.assets.push(`${res.status()} ${url}`);
    }
  });
  return errors;
}

function assertNoPageErrors(errors) {
  expect(errors.console).toEqual([]);
  expect(errors.page).toEqual([]);
  expect(errors.assets).toEqual([]);
}

async function loginViaUi(page) {
  await page.goto(`${baseUrl}/admin/login`, { waitUntil: 'load' });
  await page.locator('#email').fill(tempAdmin.email);
  await page.locator('#password').fill(tempAdmin.password);
  await Promise.all([
    page.waitForURL(/\/admin\/dashboard$/),
    page.locator('button[aria-label="Masuk ke Sistem"]').click()
  ]);
}

async function clickPostTab(page, tabId) {
  await page.locator(`button[data-tab="${tabId}"]`).click();
  await expect(page.locator(`#${tabId}`)).toHaveClass(/active/);
}

async function waitForAnalyzeResponse(page, actionFn) {
  const resPromise = page.waitForResponse(
    (res) => res.url().includes('/admin/seo-analyzer/analyze') && res.request().method() === 'POST'
  );
  await actionFn();
  const res = await resPromise;
  expect(res.status()).toBe(200);
}

async function waitForDuplicateResponse(page, actionFn) {
  const resPromise = page.waitForResponse(
    (res) => res.url().includes('/admin/seo-analyzer/check-duplicate') && res.request().method() === 'POST'
  );
  await actionFn();
  const res = await resPromise;
  expect(res.status()).toBe(200);
}

async function assertMultiViewportAndTouch(page, workspaceSelector, label) {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const metrics = await page.evaluate((sel) => {
      const ws = document.querySelector(sel);
      const cols = ws ? getComputedStyle(ws).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length : 0;
      const overflow = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      const targets = ws ? [...ws.querySelectorAll('.stg-seo-lang-btn, .stg-seo-audit-tab, .stg-seo-audit-retry, .media-picker-ctrls .btn-open-media-picker, .stg-seo-audit-dup-link')] : [];
      const shortTargets = targets
        .filter((el) => {
          const style = getComputedStyle(el);
          return style.display !== 'none' && style.visibility !== 'hidden' && el.getBoundingClientRect().width > 0;
        })
        .map((el) => ({ cls: el.className, height: Math.round(el.getBoundingClientRect().height) }))
        .filter((item) => item.height < 44);
      return { cols, overflow, shortTargets };
    }, workspaceSelector);

    expect(metrics.cols, `${label} @ ${vp.name} grid columns`).toBe(vp.expectedCols);
    expect(metrics.overflow, `${label} @ ${vp.name} horizontal overflow`).toBeLessThanOrEqual(1);
    if (vp.checkTouch) {
      expect(metrics.shortTargets, `${label} @ ${vp.name} touch targets < 44px`).toEqual([]);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function pickOgViaModal(page, targetInputId, preferredIndex = 0) {
  await page.locator(`.btn-open-media-picker[data-target="${targetInputId}"]`).click();
  await expect(page.locator('#universalMediaPickerModal')).toHaveClass(/open/);
  const cards = page.locator('#mediaPickerGrid .media-picker-card');
  await expect(cards.first()).toBeVisible();
  const total = await cards.count();
  const card = total > preferredIndex ? cards.nth(preferredIndex) : cards.first();
  const url = await card.getAttribute('data-url');
  expect(url).toMatch(/^\/uploads\//);
  await card.click();
  await page.locator('#btnConfirmSelectMedia').click();
  await expect(page.locator('#universalMediaPickerModal')).not.toHaveClass(/open/);
  await expect(page.locator(`#${targetInputId}`)).toHaveValue(url);
  return url;
}

async function selectFirstCategory(page, selectId) {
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

async function verifySerpPixelAndSystemDefault(page, panel, titleInput, countEl, pxEl, descInput) {
  await titleInput.fill('');
  await descInput.fill('');
  await expect(countEl).toHaveText('0 / 70');
  await expect(titleInput).toHaveAttribute('placeholder', 'Bawaan sistem');
  const defaultPxText = (await pxEl.textContent()) || '';

  await waitForAnalyzeResponse(page, () => titleInput.fill('W'.repeat(60)));
  await expect(countEl).toHaveText('60 / 70');
  await expect(pxEl).toHaveClass(/stg-seo-audit-px--warn/);
  await expect(pxEl).toContainText('580 px');
  await expect(pxEl).not.toHaveText(defaultPxText);

  await waitForAnalyzeResponse(page, async () => {
    await titleInput.fill('');
    await descInput.fill('');
  });
  await expect(countEl).toHaveText('0 / 70');
  await expect(pxEl).toHaveText(defaultPxText);
  await expect(panel.locator('[data-seo-audit-state]')).toHaveAttribute('data-state', 'ready');
  await expect(panel.locator('[data-seo-audit-state-text]')).toContainText('bawaan sistem');
}

const NEW_SEO_LINK_CHECKS = ['internal-links', 'external-links'];
const READABILITY_CHECKS = [
  'readability-sentence-length',
  'readability-paragraph-length',
  'readability-transition-words',
  'readability-passive-voice',
  'readability-consecutive-sentences'
];

async function verifyAuditTabsAndKeyboard(page, panel, { expectShortContent = false, expectKeyphraseDistribution = false } = {}) {
  const seoTab = panel.locator('[data-seo-audit-tab="seo"]');
  const readTab = panel.locator('[data-seo-audit-tab="readability"]');
  const seoPanel = panel.locator('[data-seo-audit-tabpanel="seo"]');
  const readPanel = panel.locator('[data-seo-audit-tabpanel="readability"]');
  const meter = panel.locator('[data-seo-audit-meter]');
  const scoreEl = panel.locator('[data-seo-audit-score]');
  const seoBadgeText = panel.locator('[data-seo-audit-tab-badge-text="seo"]');
  const readBadgeText = panel.locator('[data-seo-audit-tab-badge-text="readability"]');

  await expect(seoBadgeText).toHaveText(/^\d{1,3}$/);
  await expect(readBadgeText).toHaveText(/^\d{1,3}$/);
  const seoScore = (await seoBadgeText.textContent())?.trim() || '0';
  const readScore = (await readBadgeText.textContent())?.trim() || '0';

  await expect(seoTab).toHaveAttribute('aria-selected', 'true');
  await expect(readTab).toHaveAttribute('aria-selected', 'false');
  await expect(seoPanel).toBeVisible();
  await expect(readPanel).toBeHidden();

  for (const id of NEW_SEO_LINK_CHECKS) {
    await expect(panel.locator(`[data-seo-audit-list="seo"] [data-check-id="${id}"]`)).toBeVisible();
  }
  if (expectKeyphraseDistribution) {
    await expect(panel.locator('[data-seo-audit-list="seo"] [data-check-id="keyphrase-distribution"]')).toBeVisible();
  }

  await readTab.click();
  await expect(readTab).toHaveAttribute('aria-selected', 'true');
  await expect(readTab).toHaveAttribute('tabindex', '0');
  await expect(seoTab).toHaveAttribute('aria-selected', 'false');
  await expect(seoTab).toHaveAttribute('tabindex', '-1');
  await expect(readPanel).toBeVisible();
  await expect(seoPanel).toBeHidden();
  await expect(meter).toHaveAttribute('aria-label', 'Skor keterbacaan konten');
  await expect(scoreEl).toHaveText(`${readScore} / 100`);

  for (const id of READABILITY_CHECKS) {
    await expect(panel.locator(`[data-seo-audit-list="readability"] [data-check-id="${id}"]`)).toBeVisible();
  }
  if (expectShortContent) {
    await expect(panel.locator('[data-seo-audit-state-text]')).toContainText('Konten kurang dari 3 kalimat');
  }

  await readTab.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(seoTab).toHaveAttribute('aria-selected', 'true');
  await expect(seoTab).toBeFocused();
  await expect(meter).toHaveAttribute('aria-label', 'Skor analisis SEO');
  await expect(scoreEl).toHaveText(`${seoScore} / 100`);

  await page.keyboard.press('ArrowRight');
  await expect(readTab).toHaveAttribute('aria-selected', 'true');
  await expect(readTab).toBeFocused();

  await page.keyboard.press('Home');
  await expect(seoTab).toHaveAttribute('aria-selected', 'true');
  await expect(seoTab).toBeFocused();

  await page.keyboard.press('End');
  await expect(readTab).toHaveAttribute('aria-selected', 'true');
  await expect(readTab).toBeFocused();

  await seoTab.click();
  await expect(seoTab).toHaveAttribute('aria-selected', 'true');
}

async function verifyLangToggleSync(page, panel, expectedEnUrlPart, expectedIdUrlPart) {
  await waitForAnalyzeResponse(page, () => panel.locator('.stg-seo-lang-btn[data-preview-lang="en"]').click());
  await expect(panel.locator('[data-preview-url]')).toContainText(expectedEnUrlPart);
  await expect(panel.locator('[data-seo-audit-state]')).toHaveAttribute('data-state', 'ready');
  const enSeoText = await panel.locator('[data-seo-audit-list="seo"]').textContent();
  const enReadText = await panel.locator('[data-seo-audit-list="readability"]').textContent();
  expect(enSeoText).toMatch(/Title|Meta description|Content|Focus keyphrase/i);
  expect(enReadText).toMatch(/sentence|paragraph|transition|passive|consecutive/i);

  await waitForAnalyzeResponse(page, () => panel.locator('.stg-seo-lang-btn[data-preview-lang="id"]').click());
  await expect(panel.locator('[data-preview-url]')).toContainText(expectedIdUrlPart);
  await expect(panel.locator('[data-seo-audit-state]')).toHaveAttribute('data-state', 'ready');
  const idSeoText = await panel.locator('[data-seo-audit-list="seo"]').textContent();
  const idReadText = await panel.locator('[data-seo-audit-list="readability"]').textContent();
  expect(idSeoText).toMatch(/Judul|Deskripsi|Konten|Focus Keyphrase/i);
  expect(idReadText).toMatch(/kalimat|paragraf|transisi|pasif|awal/i);
}

test.describe('T-566: SEO Content Analysis & Readability Multi-Viewport E2E', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
    const [user, allSettings] = await Promise.all([createTempSuperadmin(), settingModel.getAll()]);
    tempAdmin = user;
    companyName = allSettings.company_name || 'PT Euodoo Plastic';
    seoSnapshot = await snapshotAllSeoSettings();
  });

  test.afterAll(async () => {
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
    await restoreAllSeoSettings(seoSnapshot);
    if (server) {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
    await closeSessionStore();
    await pool.end();
  });

  test('/admin/seo-settings: 5 tabs (no Capabilities), keywords save, Bawaan sistem, >580px, ID/EN sync, OG picker, 320-1440px', async ({ page }) => {
    const errors = attachMonitors(page);
    await loginViaUi(page);

    await waitForAnalyzeResponse(page, () => page.goto(`${baseUrl}/admin/seo-settings`, { waitUntil: 'load' }));
    await expect(page.locator('.about-tabs-nav .about-tab-btn')).toHaveCount(5);
    await expect(page.locator('#seo-btn-capabilities')).toHaveCount(0);
    await expect(page.locator('.app-sidebar a[href*="capabilities"]')).toHaveCount(0);

    const homePanel = page.locator('[data-seo-preview-slot="home"]');
    await expect(homePanel.locator('[data-seo-audit-state]')).toHaveAttribute('data-state', 'ready');

    await verifySerpPixelAndSystemDefault(
      page,
      homePanel,
      page.locator('#seo_meta_home_title_id'),
      page.locator('#seo_meta_home_title_id_count'),
      page.locator('#seo_meta_home_title_id_px'),
      page.locator('#seo_meta_home_desc_id')
    );

    await verifyLangToggleSync(page, homePanel, 'euodoo.co.id/en', 'euodoo.co.id');
    await verifyAuditTabsAndKeyboard(page, homePanel);

    const pickedOg = await pickOgViaModal(page, 'seo_meta_home_og_image', 0);
    await expect(homePanel.locator('[data-preview-og-img]')).toHaveAttribute('src', pickedOg);

    await assertMultiViewportAndTouch(page, '#seo-tab-home .stg-seo-workspace', '/admin/seo-settings (home)');

    await waitForAnalyzeResponse(page, () => page.locator('#seo-btn-products').click());
    await expect(page.locator('#seo-tab-products')).toHaveClass(/active/);
    const productsPanel = page.locator('[data-seo-preview-slot="products"]');
    await expect(productsPanel.locator('[data-seo-audit-state]')).toHaveAttribute('data-state', 'ready');

    const runId = Date.now();
    await waitForAnalyzeResponse(page, () => page.locator('#seo_meta_products_focus_kw_id').fill(`kantong industri ${runId}`));
    await verifyAuditTabsAndKeyboard(page, productsPanel, { expectKeyphraseDistribution: true });
    await page.locator('#seo_meta_products_focus_kw_en').fill(`industrial bag ${runId}`);
    await page.locator('#seo_meta_products_secondary_kw_id').fill('kemasan retail, plastik degradable');
    await page.locator('#seo_meta_products_secondary_kw_en').fill('retail packaging, degradable plastic');

    await Promise.all([
      page.waitForURL(/\/admin\/seo-settings\?success=/),
      page.locator('button[aria-label="Simpan seluruh pengaturan SEO halaman"]').click()
    ]);

    await page.locator('#seo-btn-products').click();
    await expect(page.locator('#seo_meta_products_focus_kw_id')).toHaveValue(`kantong industri ${runId}`);
    await expect(page.locator('#seo_meta_products_focus_kw_en')).toHaveValue(`industrial bag ${runId}`);
    await expect(page.locator('#seo_meta_products_secondary_kw_id')).toHaveValue('kemasan retail, plastik degradable');
    await expect(page.locator('#seo_meta_products_secondary_kw_en')).toHaveValue('retail packaging, degradable plastic');

    assertNoPageErrors(errors);
  });

  test('/admin/products/create & edit: tabs, short-content guard, inactive duplicate badge, keywords persist, 320-1440px', async ({ page }) => {
    const errors = attachMonitors(page);
    await loginViaUi(page);

    const runId = Date.now();
    const inactiveDupKw = `frasa produk nonaktif ${runId}`;
    const inactiveProductId = await productModel.create({
      name_id: `Produk Nonaktif Duplikat ${runId}`,
      name_en: `Inactive Duplicate Product ${runId}`,
      slug: `produk-nonaktif-duplikat-${runId}`,
      short_description_id: 'Produk nonaktif untuk uji duplikasi.',
      focus_keyphrase_id: inactiveDupKw,
      is_active: 0
    });
    cleanup.productIds.push(inactiveProductId);

    await waitForAnalyzeResponse(page, () => page.goto(`${baseUrl}/admin/products/create`, { waitUntil: 'load' }));
    const panel = page.locator('[data-seo-preview-slot="product"]');
    await expect(panel.locator('[data-seo-audit-state]')).toHaveAttribute('data-state', 'ready');

    await verifyAuditTabsAndKeyboard(page, panel, { expectShortContent: true });
    await assertMultiViewportAndTouch(page, '.stg-seo-workspace', '/admin/products/create');

    await verifySerpPixelAndSystemDefault(
      page,
      panel,
      page.locator('#meta_title_id'),
      page.locator('#meta_title_id_count'),
      page.locator('#meta_title_id_px'),
      page.locator('#meta_description_id')
    );

    const thumbUrl = await pickOgViaModal(page, 'product_image_url', 0);
    const ogUrl = await pickOgViaModal(page, 'product_og_image', 1);
    await expect(page.locator('#product_image_url')).toHaveValue(thumbUrl);
    await expect(panel.locator('[data-preview-og-img]')).toHaveAttribute('src', ogUrl);

    const nameId = `Kantong Uji Analyzer ${runId}`;
    const nameEn = `Analyzer Test Bag ${runId}`;
    await selectFirstCategory(page, 'category_id');
    await page.locator('#name_id').fill(nameId);
    await page.locator('#name_en').fill(nameEn);
    await page.locator('#short_description_id').fill('Ringkasan produk untuk verifikasi SEO analyzer.');
    await page.locator('#short_description_en').fill('Product summary for SEO analyzer verification.');

    await expect(panel.locator('[data-preview-title]')).toHaveText(`${nameId} | ${companyName}`);
    await verifyLangToggleSync(page, panel, '/en/products/', '/products/');

    await waitForDuplicateResponse(page, () => page.locator('#focus_keyphrase_id').fill(inactiveDupKw));
    const dupBox = page.locator('[data-seo-dup-box]');
    await expect(dupBox).not.toHaveClass(/adm-d-none/);
    await expect(dupBox).toContainText('[Nonaktif]');

    await waitForDuplicateResponse(page, () => page.locator('#focus_keyphrase_id').fill(`kantong uji ${runId}`));
    await expect(dupBox).toHaveClass(/adm-d-none/);
    await page.locator('#focus_keyphrase_en').fill(`test bag ${runId}`);
    await page.locator('#secondary_keywords_id').fill('plastik hdpe, kemasan ramah lingkungan');
    await page.locator('#secondary_keywords_en').fill('hdpe plastic, eco packaging');

    await Promise.all([
      page.waitForURL(/\/admin\/products\?success=/),
      page.locator('button[aria-label="Simpan produk baru"]').click()
    ]);

    const saved = await productModel.findBySlug(`kantong-uji-analyzer-${runId}`);
    expect(saved?.id).toBeTruthy();
    cleanup.productIds.push(saved.id);

    await waitForAnalyzeResponse(page, () => page.goto(`${baseUrl}/admin/products/${saved.id}/edit`, { waitUntil: 'load' }));
    await expect(page.locator('#focus_keyphrase_id')).toHaveValue(`kantong uji ${runId}`);
    await expect(page.locator('#focus_keyphrase_en')).toHaveValue(`test bag ${runId}`);
    await expect(page.locator('#secondary_keywords_id')).toHaveValue('plastik hdpe, kemasan ramah lingkungan');
    await expect(page.locator('#secondary_keywords_en')).toHaveValue('hdpe plastic, eco packaging');
    await expect(page.locator('[data-seo-audit-state]')).toHaveAttribute('data-state', 'ready');
    await assertMultiViewportAndTouch(page, '.stg-seo-workspace', '/admin/products/:id/edit');

    assertNoPageErrors(errors);
  });

  test('/admin/posts/create & edit: TinyMCE analysis, ID/EN sync, inline & SweetAlert2 duplicate flow, 320-1440px', async ({ page }) => {
    const errors = attachMonitors(page);
    await loginViaUi(page);

    const runId = Date.now();
    const dupTitle = `Judul Duplikat E2E ${runId}`;
    const dupFocusKw = `frasa duplikat e2e ${runId}`;
    const existingPostId = await postModel.create({
      type: 'berita',
      title_id: `Artikel Sumber Duplikat ${runId}`,
      title_en: `Duplicate Source Article ${runId}`,
      slug: `artikel-sumber-duplikat-${runId}`,
      content_id: '<p>Konten artikel sumber untuk uji duplikasi.</p>',
      status: 'draft',
      meta_title_id: dupTitle,
      focus_keyphrase_id: dupFocusKw
    });
    cleanup.postIds.push(existingPostId);

    await page.goto(`${baseUrl}/admin/posts/create`, { waitUntil: 'load' });
    await waitForAnalyzeResponse(page, () => clickPostTab(page, 'post-tab-seo'));
    const panel = page.locator('[data-seo-preview-slot="post"]');
    await expect(panel.locator('[data-seo-audit-state]')).toHaveAttribute('data-state', 'ready');

    await assertMultiViewportAndTouch(page, '.stg-seo-workspace', '/admin/posts/create');

    await verifySerpPixelAndSystemDefault(
      page,
      panel,
      page.locator('#meta_title_id'),
      page.locator('#meta_title_id_count'),
      page.locator('#meta_title_id_px'),
      page.locator('#meta_description_id')
    );

    await clickPostTab(page, 'post-tab-pub');
    const coverUrl = await pickOgViaModal(page, 'post_image_url', 0);
    await clickPostTab(page, 'post-tab-seo');
    const ogUrl = await pickOgViaModal(page, 'post_og_image', 1);
    await expect(page.locator('#post_image_url')).toHaveValue(coverUrl);
    await expect(panel.locator('[data-preview-og-img]')).toHaveAttribute('src', ogUrl);

    await clickPostTab(page, 'post-tab-pub');
    const slug = `artikel-e2e-analyzer-${runId}`;
    await page.locator('#title_id').fill(`Artikel Analyzer ${runId}`);
    await page.locator('#title_en').fill(`Analyzer Article ${runId}`);
    await page.locator('#slug').fill(slug);

    await clickPostTab(page, 'post-tab-content');
    await waitForAnalyzeResponse(page, async () => {
      await page.evaluate((kw) => {
        const html = `<p>Paragraf pembuka membahas ${kw} dengan kemasan ramah lingkungan. Selain itu, <a href="/products">katalog produk kami</a> mendukung kebutuhan retail modern.</p><h2>Subjudul ${kw}</h2><p>Detail produksi plastik degradable terus ditingkatkan setiap tahun. Oleh karena itu, standar mutu kami merujuk pada <a href="https://example.org/eco-standard">panduan ramah lingkungan</a>. Akhirnya, ${kw} siap digunakan berbagai industri.</p>`;
        const tiny = window.tinymce?.get('content_id');
        if (tiny) {
          tiny.setContent(html);
          tiny.fire('input');
          window.tinymce.triggerSave();
        } else {
          const el = document.getElementById('content_id');
          if (el) {
            el.value = html;
            el.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
      }, dupFocusKw);
    });
    await waitForAnalyzeResponse(page, () => clickPostTab(page, 'post-tab-seo'));
    await expect(panel.locator('[data-seo-audit-state]')).toHaveAttribute('data-state', 'ready');

    await verifyLangToggleSync(page, panel, `/en/news/${slug}`, `/news/${slug}`);

    await Promise.all([
      waitForAnalyzeResponse(page, async () => {
        await page.locator('#meta_title_id').fill(dupTitle);
        await page.locator('#focus_keyphrase_id').fill(dupFocusKw);
      }),
      page.waitForResponse((res) => res.url().includes('/admin/seo-analyzer/check-duplicate') && res.request().method() === 'POST')
    ]);

    await verifyAuditTabsAndKeyboard(page, panel, { expectShortContent: false, expectKeyphraseDistribution: true });

    const dupBox = page.locator('[data-seo-dup-box]');
    await expect(dupBox).not.toHaveClass(/adm-d-none/);
    await expect(dupBox).toContainText('Terdeteksi potensi duplikasi metadata SEO');
    await expect(dupBox).toContainText('[Draft]');
    await expect(dupBox.locator('.stg-seo-audit-dup-link')).toHaveCount(2);
    await expect(dupBox.locator('.stg-seo-audit-dup-link').first()).toHaveAttribute('href', `/admin/posts/${existingPostId}/edit`);

    await page.setViewportSize({ width: 320, height: 700 });
    const dupLinkHeight = await dupBox.locator('.stg-seo-audit-dup-link').first().evaluate((el) => Math.round(el.getBoundingClientRect().height));
    expect(dupLinkHeight).toBeGreaterThanOrEqual(44);
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.locator('#focus_keyphrase_en').fill(`analyzer en ${runId}`);
    await page.locator('#secondary_keywords_id').fill('kemasan ramah lingkungan, plastik degradable');
    await page.locator('#secondary_keywords_en').fill('eco packaging, degradable plastic');

    const submitBtn = page.locator('button[aria-label="Simpan dan publikasikan artikel"]');
    await submitBtn.click();
    await expect(page.locator('.swal2-popup')).toBeVisible();
    await expect(page.locator('.swal2-title')).toContainText('Potensi Duplikasi SEO Terdeteksi');
    await page.locator('.swal2-cancel').click();
    await expect(page.locator('.swal2-popup')).toBeHidden();
    expect(page.url()).toContain('/admin/posts/create');

    await submitBtn.click();
    await expect(page.locator('.swal2-popup')).toBeVisible();
    await Promise.all([
      page.waitForURL(/\/admin\/posts\?success=/),
      page.locator('.swal2-confirm').click()
    ]);

    const saved = await postModel.findBySlug(slug);
    expect(saved?.id).toBeTruthy();
    cleanup.postIds.push(saved.id);

    await page.goto(`${baseUrl}/admin/posts/${saved.id}/edit`, { waitUntil: 'load' });
    await waitForAnalyzeResponse(page, () => clickPostTab(page, 'post-tab-seo'));
    await expect(page.locator('#focus_keyphrase_id')).toHaveValue(dupFocusKw);
    await expect(page.locator('#focus_keyphrase_en')).toHaveValue(`analyzer en ${runId}`);
    await expect(page.locator('#secondary_keywords_id')).toHaveValue('kemasan ramah lingkungan, plastik degradable');
    await expect(page.locator('#secondary_keywords_en')).toHaveValue('eco packaging, degradable plastic');
    await assertMultiViewportAndTouch(page, '.stg-seo-workspace', '/admin/posts/:id/edit');

    assertNoPageErrors(errors);
  });
});
