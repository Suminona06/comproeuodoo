import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import { test, expect } from 'playwright/test';
import 'dotenv/config';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../../app.js');
const { pool } = await import('../../config/database.js');
const { APP_CONFIG } = await import('../../config/constants.js');
const { closeSessionStore } = await import('../../config/session.js');
const { default: userModel } = await import('../../models/userModel.js');
const { default: sessionModel } = await import('../../models/sessionModel.js');
const { default: productCategoryModel } = await import('../../models/productCategoryModel.js');
const { default: productModel } = await import('../../models/productModel.js');
const { default: postModel } = await import('../../models/postModel.js');
const { default: mediaModel } = await import('../../models/mediaModel.js');
const { default: inquiryModel } = await import('../../models/inquiryModel.js');
const { default: slugRedirectModel } = await import('../../models/slugRedirectModel.js');

const ROOT_DIR = process.cwd();
const TEST_PASSWORD = 'E2eSecPass!2026';
const UPDATED_PASSWORD = 'E2eSecPassNew!2026';

let server;
let baseUrl;

const cleanup = {
  userIds: [],
  productIds: [],
  postIds: [],
  categoryIds: [],
  mediaIds: [],
  inquiryIds: [],
  filePaths: []
};

async function installCspMonitor(context) {
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      if (typeof window.__recordCspViolation === 'function') {
        window.__recordCspViolation({
          violatedDirective: event.violatedDirective,
          blockedURI: event.blockedURI,
          sourceFile: event.sourceFile
        });
      }
    });
  });
}

function assertStrictScriptCspHeader(res, label = 'response') {
  const csp = res.headers()['content-security-policy'] || '';
  expect(csp, `${label}: missing Content-Security-Policy header`).toBeTruthy();
  const directives = Object.fromEntries(
    csp.split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...values] = part.split(/\s+/);
        return [name.toLowerCase(), values.join(' ')];
      })
  );
  expect(directives['script-src'], `${label}: missing script-src`).toBeTruthy();
  expect(directives['script-src'], `${label}: script-src must exclude 'unsafe-inline'`).not.toContain("'unsafe-inline'");
  expect(directives['script-src-attr'], `${label}: script-src-attr must enforce 'none'`).toContain("'none'");
  expect(directives['script-src-attr'], `${label}: script-src-attr must exclude 'unsafe-inline'`).not.toContain("'unsafe-inline'");
}

function listEuodooTempFiles() {
  return new Set(fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('euodoo-tmp-')));
}

async function buildTinyPngBuffer() {
  return await sharp({
    create: { width: 4, height: 4, channels: 4, background: { r: 0, g: 117, b: 90, alpha: 1 } }
  }).png().toBuffer();
}

async function attachMonitors(page) {
  const errors = { console: [], page: [], assets: [], csp: [] };
  await page.exposeFunction('__recordCspViolation', (violation) => {
    errors.csp.push(violation);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.console.push(msg.text());
  });
  page.on('pageerror', (err) => errors.page.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400 && !(res.request().resourceType() === 'document' && res.status() === 403)) {
      errors.assets.push(`${res.status()} ${res.url()}`);
    }
  });
  return errors;
}

function assertNoPageErrors(errors) {
  expect(errors.assets).toEqual([]);
  expect(errors.console).toEqual([]);
  expect(errors.page).toEqual([]);
  expect(errors.csp).toEqual([]);
}

async function createTempUser(role, label) {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const email = `e2e-${label}-${suffix}@euodoo.local`;
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
  const id = await userModel.create({
    name: `E2E ${label} ${suffix}`,
    email,
    password_hash: passwordHash,
    role
  });
  cleanup.userIds.push(id);
  return { id, email, password: TEST_PASSWORD };
}

async function loginViaUi(page, email, password) {
  const loginRes = await page.goto(`${baseUrl}/admin/login`, { waitUntil: 'load' });
  expect(loginRes.status()).toBe(200);
  assertStrictScriptCspHeader(loginRes, '/admin/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await Promise.all([
    page.waitForURL(/\/admin\/dashboard$/),
    page.locator('button[aria-label="Masuk ke Sistem"]').click()
  ]);
}

async function assertNoHorizontalOverflow(page, label) {
  for (const vp of [{ width: 320, height: 800 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(vp);
    const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
    expect(overflow, `${label} @ ${vp.width}px horizontal overflow`).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

test.describe('T-574 & T-592: Admin Security Hardening E2E Regression', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  test.afterAll(async () => {
    for (const pid of cleanup.productIds) {
      await slugRedirectModel.deleteByEntity('product', pid).catch(() => {});
      await productModel.delete(pid).catch(() => {});
    }
    for (const postId of cleanup.postIds) {
      await slugRedirectModel.deleteByEntity('post', postId).catch(() => {});
      await postModel.delete(postId).catch(() => {});
    }
    for (const cid of cleanup.categoryIds) {
      await productCategoryModel.delete(cid).catch(() => {});
    }
    for (const mid of cleanup.mediaIds) {
      await mediaModel.delete(mid).catch(() => {});
    }
    for (const inqId of cleanup.inquiryIds) {
      await inquiryModel.delete(inqId).catch(() => {});
    }
    for (const absPath of cleanup.filePaths) {
      if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
    }
    for (const uid of cleanup.userIds) {
      await sessionModel.deleteByUserId(uid).catch(() => {});
      await userModel.delete(uid).catch(() => {});
    }
    if (server) {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
    await closeSessionStore();
    await pool.end();
  });

  test('1. Login -> Logout rejects copied session cookie across 320px and 1440px', async ({ browser }) => {
    const user = await createTempUser('admin', 'logout');
    const context = await browser.newContext();
    await installCspMonitor(context);
    const page = await context.newPage();
    const errors = await attachMonitors(page);

    try {
      await assertNoHorizontalOverflow(page, '/admin/login');
      await loginViaUi(page, user.email, user.password);
      await assertNoHorizontalOverflow(page, '/admin/dashboard');

      const signoutForm = page.locator('form.user-signout-form');
      await expect(signoutForm).toHaveAttribute('action', '/admin/logout');
      await expect(signoutForm).toHaveAttribute('method', 'POST');
      await expect(signoutForm.locator('input[name="_csrf"]')).toHaveValue(/^[0-9a-f]{64}$/);

      const cookiesBeforeLogout = await context.cookies(baseUrl);
      const sessionBefore = cookiesBeforeLogout.find((c) => c.name === APP_CONFIG.SESSION_COOKIE_NAME);
      expect(sessionBefore?.value).toBeTruthy();

      await Promise.all([
        page.waitForURL(/\/admin\/login$/),
        page.locator('.user-signout-btn').click()
      ]);

      const replayContext = await browser.newContext();
      try {
        await replayContext.addCookies(cookiesBeforeLogout);
        const replayPage = await replayContext.newPage();
        await replayPage.goto(`${baseUrl}/admin/dashboard`, { waitUntil: 'load' });
        expect(replayPage.url()).toContain('/admin/login');

        const apiRes = await replayContext.request.get(`${baseUrl}/admin/api/media`, {
          headers: { Accept: 'application/json' }
        });
        expect(apiRes.status()).toBe(401);
      } finally {
        await replayContext.close();
      }

      assertNoPageErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('2. Change password keeps active browser authenticated while terminating second device session', async ({ browser }) => {
    const user = await createTempUser('admin', 'chpwd');
    const ctxDeviceA = await browser.newContext();
    const ctxDeviceB = await browser.newContext();
    await installCspMonitor(ctxDeviceA);
    await installCspMonitor(ctxDeviceB);
    const pageA = await ctxDeviceA.newPage();
    const pageB = await ctxDeviceB.newPage();
    const errorsA = await attachMonitors(pageA);
    const errorsB = await attachMonitors(pageB);

    try {
      await loginViaUi(pageA, user.email, user.password);
      await loginViaUi(pageB, user.email, user.password);
      expect(await sessionModel.countByUserId(user.id)).toBe(2);

      await pageA.goto(`${baseUrl}/admin/change-password`, { waitUntil: 'load' });
      await assertNoHorizontalOverflow(pageA, '/admin/change-password');

      await pageA.locator('#current_password').fill(TEST_PASSWORD);
      await pageA.locator('#new_password').fill(UPDATED_PASSWORD);
      await pageA.locator('#confirm_password').fill(UPDATED_PASSWORD);
      await Promise.all([
        pageA.waitForLoadState('load'),
        pageA.locator('button[aria-label="Simpan kata sandi baru"]').click()
      ]);

      await expect(pageA.locator('.alert-success')).toContainText('Kata sandi berhasil diperbarui dengan aman.');
      await pageA.goto(`${baseUrl}/admin/dashboard`, { waitUntil: 'load' });
      expect(pageA.url()).toContain('/admin/dashboard');

      await pageB.goto(`${baseUrl}/admin/dashboard`, { waitUntil: 'load' });
      expect(pageB.url()).toContain('/admin/login');
      const apiB = await ctxDeviceB.request.get(`${baseUrl}/admin/api/media`, {
        headers: { Accept: 'application/json' }
      });
      expect(apiB.status()).toBe(401);

      expect(await sessionModel.countByUserId(user.id)).toBe(1);
      assertNoPageErrors(errorsA);
      assertNoPageErrors(errorsB);
    } finally {
      await ctxDeviceA.close();
      await ctxDeviceB.close();
    }
  });

  test('3. Delete dialogs preserve pre-line newlines (ID & EN) and escape media-in-use HTML without XSS', async ({ browser }) => {
    const superUser = await createTempUser('superadmin', 'dialogs');
    const runId = Date.now();
    const filename = `e2e-sec-media-${runId}.png`;
    const fileUrl = `/uploads/media/${filename}`;
    const absFilePath = path.join(ROOT_DIR, 'public/uploads/media', filename);
    fs.mkdirSync(path.dirname(absFilePath), { recursive: true });
    fs.writeFileSync(absFilePath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
    cleanup.filePaths.push(absFilePath);

    const mediaId = await mediaModel.create({
      filename,
      original_name: filename,
      file_url: fileUrl,
      mime_type: 'image/png',
      file_size: 68
    });
    cleanup.mediaIds.push(mediaId);

    const categoryId = await productCategoryModel.create({
      name_id: `Kategori Uji XSS ${runId}`,
      name_en: `XSS Test Category ${runId}`,
      slug: `kategori-uji-xss-${runId}`,
      sort_order: 99,
      is_active: 1
    });
    cleanup.categoryIds.push(categoryId);

    const xssProdName = `Produk <img src=x onerror="window.__xssTriggered=true"> ${runId}`;
    const productId = await productModel.create({
      category_id: categoryId,
      name_id: xssProdName,
      name_en: xssProdName,
      slug: `produk-uji-xss-${runId}`,
      image_url: fileUrl,
      status: 'published',
      is_active: 1
    });
    cleanup.productIds.push(productId);

    const context = await browser.newContext();
    await installCspMonitor(context);
    const page = await context.newPage();
    const errors = await attachMonitors(page);

    try {
      await loginViaUi(page, superUser.email, superUser.password);

      // ID bulk delete dialog with multiline text (\n + adm-swal-preline)
      await page.goto(`${baseUrl}/admin/product-categories?lang=id`, { waitUntil: 'load' });
      await page.locator(`input[data-bulk-id="${categoryId}"]`).check();
      await page.locator('[data-bulk-delete-btn]').click();

      const popup = page.locator('.swal2-popup');
      const htmlBox = page.locator('.swal2-html-container');
      await expect(popup).toBeVisible();
      await expect(htmlBox).toHaveClass(/adm-swal-preline/);
      await expect(htmlBox).toContainText('kategori produk terpilih');
      await expect(htmlBox).toContainText('produk terkait akan tetap ada');
      const idWhiteSpace = await htmlBox.evaluate((el) => getComputedStyle(el).whiteSpace);
      expect(idWhiteSpace).toBe('pre-line');
      await assertNoHorizontalOverflow(page, '/admin/product-categories (ID dialog)');
      await page.locator('.swal2-cancel').click();
      await expect(popup).toBeHidden();

      // EN bulk delete dialog with multiline text
      await page.goto(`${baseUrl}/admin/product-categories?lang=en`, { waitUntil: 'load' });
      await page.locator(`input[data-bulk-id="${categoryId}"]`).check();
      await page.locator('[data-bulk-delete-btn]').click();

      await expect(popup).toBeVisible();
      await expect(htmlBox).toHaveClass(/adm-swal-preline/);
      await expect(htmlBox).toContainText('selected product categories');
      await expect(htmlBox).toContainText('related products will remain as uncategorized');
      await page.locator('.swal2-cancel').click();
      await expect(popup).toBeHidden();

      // Media-in-use dialog escapes XSS payload in usage label without executing script
      await page.goto(`${baseUrl}/admin/media?search=${encodeURIComponent(filename)}`, { waitUntil: 'load' });
      const mediaForm = page.locator(`form.adm-media-delete-form[data-media-id="${mediaId}"]`);
      await expect(mediaForm).toBeVisible();

      const checkUsageRes = page.waitForResponse(
        (res) => res.url().includes('/admin/api/media/check-usage') && res.request().method() === 'POST'
      );
      await mediaForm.locator('button[type="submit"]').click();
      await checkUsageRes;

      await expect(popup).toBeVisible();
      await expect(page.locator('.adm-picker-usage-list')).toContainText('<img src=x');
      await expect(htmlBox.locator('img')).toHaveCount(0);
      const xssFlag = await page.evaluate(() => Boolean(window.__xssTriggered));
      expect(xssFlag).toBe(false);
      await assertNoHorizontalOverflow(page, '/admin/media (in-use dialog)');
      await page.locator('.swal2-cancel').click();
      await expect(popup).toBeHidden();

      assertNoPageErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('4. Save & reload product size table containing quotes and XSS payload without breakout', async ({ browser }) => {
    const superUser = await createTempUser('superadmin', 'sizetable');
    const runId = Date.now();
    const categoryId = await productCategoryModel.create({
      name_id: `Kat Size ${runId}`,
      name_en: `Size Cat ${runId}`,
      slug: `kat-size-${runId}`,
      sort_order: 98,
      is_active: 1
    });
    cleanup.categoryIds.push(categoryId);

    const colPayload = `Ukuran 'XL' <img src=x onerror=1`;
    const cellPayload = `30' x 40"><img src=x onerror=window.__sizeXss=1>`;
    const expectedSavedCell = `30' x 40">`;
    const prodName = `Produk Size XSS ${runId}`;

    const context = await browser.newContext();
    await installCspMonitor(context);
    const page = await context.newPage();
    const errors = await attachMonitors(page);

    try {
      await loginViaUi(page, superUser.email, superUser.password);
      const prodCreateRes = await page.goto(`${baseUrl}/admin/products/create`, { waitUntil: 'load' });
      expect(prodCreateRes.status()).toBe(200);
      assertStrictScriptCspHeader(prodCreateRes, '/admin/products/create');

      await page.locator('#name_id').fill(prodName);
      await page.locator('#name_en').fill(`Size XSS Product ${runId}`);
      const customDd = page.locator('.eu-dd:has(#category_id)');
      if (await customDd.count() > 0) {
        await customDd.locator('.eu-dd-trigger').click();
        await customDd.locator(`.eu-dd-item[data-value="${categoryId}"]`).click();
      } else {
        await page.locator('#category_id').selectOption(String(categoryId));
      }

      const firstColInput = page.locator('#dynamicSizeEditor .prod-size-col-label').first();
      const firstCellInput = page.locator('#dynamicSizeEditor .prod-size-cell').first();
      await firstColInput.fill(colPayload);
      await firstCellInput.fill(cellPayload);

      await Promise.all([
        page.waitForURL(/\/admin\/products\?success=/),
        page.locator('button[aria-label="Simpan produk baru"]').click()
      ]);

      const toast = page.locator('.swal2-toast');
      await expect(toast).toBeVisible();
      await page.evaluate(() => window.showToast('<img src=x onerror="window.__toastXss=1">'));
      const fallbackToast = page.locator('#adminToast');
      await expect(fallbackToast).toHaveClass(/show/);
      await expect(fallbackToast.locator('.adm-toast-icon')).toHaveCount(1);
      await expect(fallbackToast).toContainText('<img src=x');
      expect(await page.evaluate(() => Boolean(window.__toastXss))).toBe(false);

      const saved = await productModel.findBySlug(`produk-size-xss-${runId}`);
      expect(saved?.id).toBeTruthy();
      cleanup.productIds.push(saved.id);

      await page.goto(`${baseUrl}/admin/products/${saved.id}/edit`, { waitUntil: 'load' });
      const sizeXssFlag = await page.evaluate(() => Boolean(window.__sizeXss));
      expect(sizeXssFlag).toBe(false);

      const rawDataInitial = await page.locator('#dynamicSizeEditor').getAttribute('data-initial');
      expect(rawDataInitial).toBeTruthy();
      const parsed = JSON.parse(rawDataInitial);
      expect(parsed.columns[0].label).toBe(colPayload);
      expect(parsed.rows[0].col_1).toBe(expectedSavedCell);

      await expect(page.locator('#dynamicSizeEditor .prod-size-col-label').first()).toHaveValue(colPayload);
      await expect(page.locator('#dynamicSizeEditor .prod-size-cell').first()).toHaveValue(expectedSavedCell);
      await assertNoHorizontalOverflow(page, '/admin/products/:id/edit (size table)');

      assertNoPageErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('5. Strict CSP, .eu-dd dropdown, TinyMCE X-CSRF-Token upload, Post CRUD, /admin/403 logout, and GET /admin/logout 404', async ({ browser }) => {
    const superUser = await createTempUser('superadmin', 'postcrud');
    const editorUser = await createTempUser('editor', 'rbac403');
    const runId = Date.now();
    const postSlug = `artikel-e2e-sec-${runId}`;

    const ctxSuper = await browser.newContext();
    await installCspMonitor(ctxSuper);
    const page = await ctxSuper.newPage();
    const errors = await attachMonitors(page);

    try {
      await loginViaUi(page, superUser.email, superUser.password);
      const dashRes = await page.goto(`${baseUrl}/admin/dashboard`, { waitUntil: 'load' });
      expect(dashRes.status()).toBe(200);
      assertStrictScriptCspHeader(dashRes, '/admin/dashboard');

      const getLogoutRes = await ctxSuper.request.get(`${baseUrl}/admin/logout`);
      expect(getLogoutRes.status()).toBe(404);
      const stillAuthRes = await page.goto(`${baseUrl}/admin/dashboard`, { waitUntil: 'load' });
      expect(stillAuthRes.status()).toBe(200);
      expect(page.url()).toContain('/admin/dashboard');

      const postCreateRes = await page.goto(`${baseUrl}/admin/posts/create`, { waitUntil: 'load' });
      expect(postCreateRes.status()).toBe(200);
      assertStrictScriptCspHeader(postCreateRes, '/admin/posts/create');
      await assertNoHorizontalOverflow(page, '/admin/posts/create');

      const typeDd = page.locator('.eu-dd:has(#type)');
      await expect(typeDd).toBeVisible();
      await typeDd.locator('.eu-dd-trigger').click();
      await expect(typeDd).toHaveClass(/is-open/);
      await typeDd.locator('.eu-dd-item[data-value="blog"]').click();
      await expect(page.locator('#type')).toHaveValue('blog');

      await page.waitForFunction(() => Boolean(window.tinymce?.get('content_id')?.initialized));
      const formCsrf = await page.locator('form[action="/admin/posts"] input[name="_csrf"]').inputValue();
      expect(formCsrf).toMatch(/^[0-9a-f]{64}$/);

      const uploadResPromise = page.waitForResponse(
        (res) => res.url().includes('/admin/posts/upload-image') && res.request().method() === 'POST'
      );
      const [uploadRes, uploadResults] = await Promise.all([
        uploadResPromise,
        page.evaluate(async () => {
          const editor = window.tinymce.get('content_id');
          const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
          const binary = atob(base64);
          const pngBytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
          const blob = new Blob([pngBytes], { type: 'image/png' });
          const blobInfo = editor.editorUpload.blobCache.create(`e2e-tiny-${Date.now()}`, blob, base64, 'tinymce-e2e.png');
          editor.editorUpload.blobCache.add(blobInfo);
          editor.setContent(`<p>Artikel E2E TinyMCE <img src="${blobInfo.blobUri()}" alt="E2E"></p>`);
          const results = await editor.uploadImages();
          editor.save();
          return results.map((r) => ({ status: r.status, uploadUri: r.uploadUri }));
        })
      ]);
      const uploadJson = await uploadRes.json().catch(() => null);
      if (uploadJson?.location) {
        cleanup.filePaths.push(path.join(ROOT_DIR, 'public', uploadJson.location));
      }
      expect(uploadRes.status()).toBe(200);
      expect(uploadRes.request().url()).not.toContain('_csrf=');
      expect(uploadRes.request().headers()['x-csrf-token']).toBe(formCsrf);
      expect(uploadJson?.location).toMatch(/^\/uploads\/posts\/.+\.webp$/);
      expect(uploadResults[0]?.status).toBe(true);

      await page.locator('#title_id').fill(`Artikel Uji E2E ${runId}`);
      await page.locator('#title_en').fill(`E2E Security Article ${runId}`);
      await page.locator('#slug').fill(postSlug);
      await Promise.all([
        page.waitForURL(/\/admin\/posts\?success=/),
        page.locator('button[aria-label="Simpan dan publikasikan artikel"]').click()
      ]);

      const savedPost = await postModel.findBySlug(postSlug);
      expect(savedPost?.id).toBeTruthy();
      cleanup.postIds.push(savedPost.id);

      const postEditRes = await page.goto(`${baseUrl}/admin/posts/${savedPost.id}/edit`, { waitUntil: 'load' });
      expect(postEditRes.status()).toBe(200);
      assertStrictScriptCspHeader(postEditRes, '/admin/posts/:id/edit');
      await assertNoHorizontalOverflow(page, '/admin/posts/:id/edit');

      await page.locator('#title_en').fill(`E2E Security Article Updated ${runId}`);
      await Promise.all([
        page.waitForURL(/\/admin\/posts\?success=/),
        page.locator('button[aria-label="Simpan perubahan artikel"]').click()
      ]);

      assertNoPageErrors(errors);
    } finally {
      await ctxSuper.close();
    }

    const ctxEditor = await browser.newContext();
    await installCspMonitor(ctxEditor);
    const editorPage = await ctxEditor.newPage();
    const editorErrors = await attachMonitors(editorPage);

    try {
      await loginViaUi(editorPage, editorUser.email, editorUser.password);
      assertNoPageErrors(editorErrors);

      const res403 = await editorPage.goto(`${baseUrl}/admin/users`, { waitUntil: 'load' });
      expect(res403.status()).toBe(403);
      assertStrictScriptCspHeader(res403, '/admin/403');
      await assertNoHorizontalOverflow(editorPage, '/admin/403');
      expect(
        editorErrors.console.filter((msg) => !msg.includes('status of 403 (Forbidden)'))
      ).toEqual([]);
      editorErrors.console.length = 0;

      const form403 = editorPage.locator('form.err403-logout-form');
      await expect(form403).toHaveAttribute('action', '/admin/logout');
      await expect(form403).toHaveAttribute('method', 'POST');
      await expect(form403.locator('input[name="_csrf"]')).toHaveValue(/^[0-9a-f]{64}$/);

      await Promise.all([
        editorPage.waitForURL(/\/admin\/login$/),
        editorPage.locator('.err403-logout-link').click()
      ]);

      await editorPage.goto(`${baseUrl}/admin/dashboard`, { waitUntil: 'load' });
      expect(editorPage.url()).toContain('/admin/login');
      assertNoPageErrors(editorErrors);
    } finally {
      await ctxEditor.close();
    }
  });

  test('6. Multipart CSRF rejection (403 without leaked temp files) and fake magic bytes rejection', async ({ browser }) => {
    const adminUser = await createTempUser('admin', 'uploadsec');
    const runId = Date.now();
    const pngBuffer = await buildTinyPngBuffer();
    const context = await browser.newContext();
    await installCspMonitor(context);
    const page = await context.newPage();
    const errors = await attachMonitors(page);

    try {
      await loginViaUi(page, adminUser.email, adminUser.password);
      await page.goto(`${baseUrl}/admin/media`, { waitUntil: 'load' });
      const csrfToken = await page.locator('form[action="/admin/media/upload"] input[name="_csrf"]').inputValue();
      expect(csrfToken).toMatch(/^[0-9a-f]{64}$/);

      const beforeTmp = listEuodooTempFiles();

      const noCsrfRes = await context.request.post(`${baseUrl}/admin/api/media/upload`, {
        headers: { Accept: 'application/json' },
        multipart: {
          file: { name: `e2e-nocsrf-${runId}.png`, mimeType: 'image/png', buffer: pngBuffer }
        }
      });
      expect(noCsrfRes.status()).toBe(403);
      expect((await noCsrfRes.json()).success).toBe(false);

      const wrongCsrfRes = await context.request.post(`${baseUrl}/admin/api/media/upload`, {
        headers: { Accept: 'application/json', 'X-CSRF-Token': 'invalid-csrf-token' },
        multipart: {
          _csrf: 'invalid-csrf-token',
          file: { name: `e2e-badcsrf-${runId}.png`, mimeType: 'image/png', buffer: pngBuffer }
        }
      });
      expect(wrongCsrfRes.status()).toBe(403);
      expect((await wrongCsrfRes.json()).success).toBe(false);

      const wrongHtmlCsrfRes = await context.request.post(`${baseUrl}/admin/media/upload`, {
        headers: { Accept: 'text/html', 'X-CSRF-Token': 'invalid-csrf-token' },
        multipart: {
          file: { name: `e2e-badhtml-${runId}.png`, mimeType: 'image/png', buffer: pngBuffer }
        }
      });
      expect(wrongHtmlCsrfRes.status()).toBe(403);
      const html403Body = await wrongHtmlCsrfRes.text();
      expect(html403Body).toContain('Permintaan Ditolak (403)');
      expect(html403Body).not.toContain('javascript:');

      const fakeMagicCases = [
        { name: `e2e-fake-pdf-${runId}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('NOT_A_REAL_PDF_FILE') },
        { name: `e2e-fake-mp4-${runId}.mp4`, mimeType: 'video/mp4', buffer: Buffer.from('NOT_A_REAL_MP4_FILE') },
        { name: `e2e-fake-png-${runId}.png`, mimeType: 'image/png', buffer: Buffer.from('NOT_A_REAL_PNG_FILE') }
      ];
      for (const fakeCase of fakeMagicCases) {
        const fakeRes = await context.request.post(`${baseUrl}/admin/api/media/upload`, {
          headers: { Accept: 'application/json', 'X-CSRF-Token': csrfToken },
          multipart: { file: fakeCase }
        });
        expect(fakeRes.status()).toBe(500);
        const fakeJson = await fakeRes.json();
        expect(fakeJson.success).toBe(false);
      }

      const afterTmp = listEuodooTempFiles();
      const leakedTmp = [...afterTmp].filter((name) => !beforeTmp.has(name));
      expect(leakedTmp).toEqual([]);

      const leftoverMedia = await mediaModel.findAll({ search: String(runId) });
      expect(leftoverMedia).toEqual([]);

      assertNoPageErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('7. Public RFQ flow (/contact & /en/contact) across 320px and 1440px with zero console/CSP errors', async ({ browser }) => {
    const runId = Date.now();
    const context = await browser.newContext();
    await installCspMonitor(context);
    const page = await context.newPage();
    const errors = await attachMonitors(page);

    await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: "document.querySelectorAll('.cf-turnstile').forEach((el) => { const inp = document.createElement('input'); inp.type = 'hidden'; inp.name = 'cf-turnstile-response'; inp.value = '1x00000000000000000000AA'; el.appendChild(inp); });"
      });
    });

    try {
      const locales = [
        { lang: 'id', path: '/contact', successUrlRe: /\/contact\?success=1/ },
        { lang: 'en', path: '/en/contact', successUrlRe: /\/en\/contact\?success=1/ }
      ];

      for (const loc of locales) {
        const res = await page.goto(`${baseUrl}${loc.path}`, { waitUntil: 'load' });
        expect(res.status()).toBe(200);
        assertStrictScriptCspHeader(res, loc.path);
        expect(await page.evaluate(() => document.documentElement.lang)).toBe(loc.lang);
        await assertNoHorizontalOverflow(page, loc.path);

        const rfqForm = page.locator('#rfqForm');
        const formAction = await rfqForm.getAttribute('action');
        expect(formAction).not.toContain('_csrf=');
        await expect(rfqForm.locator('input[name="_csrf"]')).toHaveValue(/^[0-9a-f]{64}$/);

        const inquiryDd = page.locator('.eu-dd:has(#inquiry_type)');
        await inquiryDd.locator('.eu-dd-trigger').click();
        await expect(inquiryDd).toHaveClass(/is-open/);
        await inquiryDd.locator('.eu-dd-item[data-value="partnership"]').click();
        await expect(page.locator('#inquiry_type')).toHaveValue('partnership');

        const email = `e2e-rfq-${loc.lang}-${runId}@euodoo.local`;
        await page.locator('#name').fill(`Budi E2E ${loc.lang.toUpperCase()}`);
        await page.locator('#company').fill(`PT Uji E2E ${runId}`);
        await page.locator('#email').fill(email);
        await page.locator('#phone').fill('081234567890');
        await page.locator('#quantity').fill('10000 pcs');
        await page.locator('#message').fill(`Permintaan penawaran uji regresi E2E (${loc.lang}) ${runId}.`);
        await expect(rfqForm.locator('input[name="cf-turnstile-response"]')).toHaveCount(1);

        await Promise.all([
          page.waitForURL(loc.successUrlRe),
          page.locator('#submitBtn').click()
        ]);

        const created = await inquiryModel.findAll({ search: email });
        created.forEach((row) => cleanup.inquiryIds.push(row.id));
        expect(created.length).toBe(1);

        await expect(page.locator('.cf-alert-success')).toBeVisible();
        await assertNoHorizontalOverflow(page, `${loc.path} (success)`);
      }

      assertNoPageErrors(errors);
    } finally {
      await context.close();
    }
  });
});
