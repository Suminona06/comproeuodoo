import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import app from '../app.js';
import pool from '../config/database.js';

const QA_PREFIX = 'QA-485-';
const QA_SLUG_PREFIX = 'qa-485-';

const VIEWPORTS = [
  { name: '320px', width: 320, height: 800 },
  { name: '375px', width: 375, height: 812 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1024px', width: 1024, height: 800 },
  { name: '1440px', width: 1440, height: 900 },
  { name: 'zoom-125', width: 1024, height: 576 }
];

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function loginAsSuperadmin(page, baseUrl) {
  await page.goto(`${baseUrl}/admin/login`, { waitUntil: 'networkidle' });
  await page.fill('input[name="email"]', 'admin@euodoo.com');
  await page.fill('input[name="password"]', 'AdminEuodoo2026!');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.click('button[type="submit"]')
  ]);
  assert.ok(!page.url().includes('/admin/login'), 'Superadmin login must redirect away from /admin/login');
}

async function cleanupQaData() {
  await pool.query('DELETE FROM inquiries WHERE name LIKE ?', [`${QA_PREFIX}%`]);
  await pool.query('DELETE FROM banners WHERE title_id LIKE ?', [`${QA_PREFIX}%`]);
  await pool.query('DELETE FROM brands WHERE name LIKE ?', [`${QA_PREFIX}%`]);
  await pool.query('DELETE FROM products WHERE slug LIKE ?', [`${QA_SLUG_PREFIX}%`]);
  await pool.query('DELETE FROM product_categories WHERE slug LIKE ?', [`${QA_SLUG_PREFIX}%`]);
}

async function seedQaData() {
  await cleanupQaData();

  for (let i = 1; i <= 11; i++) {
    const num = String(i).padStart(2, '0');
    await pool.query(
      'INSERT INTO inquiries (type, name, company, email, phone, message, source, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ['inquiry', `${QA_PREFIX}INQ-${num}`, 'PT QA485', `qa485-${num}@euodoo.local`, `0812000485${num}`, 'QA test inquiry', 'contact_form', 'baru']
    );
  }

  for (let i = 1; i <= 2; i++) {
    await pool.query(
      'INSERT INTO banners (title_id, title_en, file_url, media_type, sort_order, is_active) VALUES (?, ?, ?, ?, 999, 0)',
      [`${QA_PREFIX}BANNER-${i}`, `${QA_PREFIX}BANNER-${i}`, '/images/hero-factory-precision.webp', 'image']
    );
    await pool.query(
      'INSERT INTO brands (name, logo_url, description_id, description_en, sort_order, is_active) VALUES (?, ?, ?, ?, 999, 0)',
      [`${QA_PREFIX}BRAND-${i}`, '/images/hero-factory-precision.webp', 'QA desc', 'QA desc']
    );
  }

  const [catRes] = await pool.query(
    'INSERT INTO product_categories (name_id, name_en, slug, sort_order, is_active) VALUES (?, ?, ?, 999, 1)',
    [`${QA_PREFIX}PCAT`, `${QA_PREFIX}PCAT`, `${QA_SLUG_PREFIX}pcat`]
  );
  const galleryJson = JSON.stringify([
    '/images/hero-factory-precision.webp?g=1',
    '/images/hero-factory-precision.webp?g=2',
    '/images/hero-factory-precision.webp?g=3'
  ]);
  const [prodRes] = await pool.query(
    'INSERT INTO products (category_id, name_id, name_en, slug, status, is_active, sort_order, gallery_images) VALUES (?, ?, ?, ?, ?, 1, 999, ?)',
    [catRes.insertId, `${QA_PREFIX}PROD-DND`, `${QA_PREFIX}PROD-DND`, `${QA_SLUG_PREFIX}prod-dnd`, 'published', galleryJson]
  );

  return { prodId: prodRes.insertId };
}

async function confirmBulkModal(page, { expectedStatus = 200, waitReload = false } = {}) {
  const popup = page.locator('.swal2-custom-popup');
  await popup.waitFor({ state: 'visible', timeout: 5000 });
  const resPromise = page.waitForResponse(
    (res) => res.url().includes('/bulk-delete') && res.request().method() === 'POST'
  );
  const navPromise = waitReload ? page.waitForNavigation({ waitUntil: 'networkidle' }) : Promise.resolve();
  await popup.locator('.swal2-confirm').click();
  const res = await resPromise;
  assert.equal(res.status(), expectedStatus, `Expected bulk-delete status ${expectedStatus}, got ${res.status()}`);
  if (waitReload) {
    await navPromise;
  } else {
    await page.locator('.swal2-toast-custom').waitFor({ state: 'visible', timeout: 5000 });
  }
  return res;
}

async function verifyNoHorizontalOverflow(page, routeLabel) {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(30);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `[${routeLabel} @ ${vp.name}] Horizontal overflow: ${overflow}px`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
}

async function verifyPaginationDropdown(page, routeUrl, routeLabel, { testFetch = false } = {}) {
  await page.goto(routeUrl, { waitUntil: 'networkidle' });

  // Desktop height check (34px)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(40);
  const desktopTrigger = page.locator('.pgn-bar .eu-dd--outlined .eu-dd-trigger').first();
  await desktopTrigger.waitFor({ state: 'visible', timeout: 5000 });
  const desktopRect = await desktopTrigger.boundingBox();
  assert.ok(
    desktopRect && desktopRect.height >= 32 && desktopRect.height <= 36,
    `[${routeLabel}] Desktop .eu-dd--outlined height expected ~34px, got ${desktopRect?.height}px`
  );

  // Mobile touch target height check (>= 44px)
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(40);
  const mobileRect = await desktopTrigger.boundingBox();
  assert.ok(
    mobileRect && mobileRect.height >= 44,
    `[${routeLabel}] Mobile .eu-dd--outlined height expected >= 44px, got ${mobileRect?.height}px`
  );

  // Auto-flip (.eu-dd-panel--top) and zero clipping check near bottom
  await page.setViewportSize({ width: 1280, height: 520 });
  await desktopTrigger.scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const trigger = document.querySelector('.pgn-bar .eu-dd--outlined .eu-dd-trigger');
    if (trigger) {
      const rect = trigger.getBoundingClientRect();
      window.scrollBy(0, rect.bottom - window.innerHeight + 24);
    }
  });
  await page.waitForTimeout(40);
  await desktopTrigger.click();
  const panelInfo = await page.evaluate(() => {
    const dd = document.querySelector('.pgn-bar .eu-dd--outlined');
    const panel = dd?.querySelector('.eu-dd-panel');
    if (!panel) return null;
    const rect = panel.getBoundingClientRect();
    return {
      isOpen: dd.classList.contains('is-open'),
      hasTopClass: panel.classList.contains('eu-dd-panel--top'),
      top: rect.top,
      bottom: rect.bottom,
      height: rect.height,
      viewportH: window.innerHeight
    };
  });
  assert.ok(panelInfo && panelInfo.isOpen, `[${routeLabel}] Dropdown panel must open`);
  assert.equal(panelInfo.hasTopClass, true, `[${routeLabel}] Dropdown panel near bottom must flip with .eu-dd-panel--top`);
  assert.ok(panelInfo.height > 60, `[${routeLabel}] Dropdown panel must not be clipped`);
  assert.ok(panelInfo.top >= 0 && panelInfo.bottom <= panelInfo.viewportH + 2, `[${routeLabel}] Flipped panel must stay inside viewport`);

  if (testFetch) {
    const fetchPromise = page.waitForResponse((res) => res.url().includes('per_page=25') && res.status() === 200);
    await page.locator('.pgn-bar .eu-dd--outlined .eu-dd-item[data-value="25"]').first().click();
    await fetchPromise;
    await page.waitForTimeout(100);
    const postFetchTrigger = page.locator('.pgn-bar .eu-dd--outlined .eu-dd-trigger').first();
    await postFetchTrigger.waitFor({ state: 'visible', timeout: 5000 });
    const selectedText = (await postFetchTrigger.innerText()).trim();
    assert.equal(selectedText, '25', `[${routeLabel}] Dropdown must remain active post-Fetch with value 25`);
  } else {
    await page.keyboard.press('Escape');
  }

  await page.setViewportSize({ width: 1280, height: 800 });
}

async function verifyInquiriesBulkDelete(page, baseUrl) {
  await page.goto(`${baseUrl}/admin/inquiries?search=${encodeURIComponent(`${QA_PREFIX}INQ`)}&page=2&per_page=10`, {
    waitUntil: 'networkidle'
  });

  const readMetrics = () => page.evaluate(() => ({
    statBaru: parseInt(document.querySelector('[data-inq-stat="baru"]')?.textContent || '0', 10),
    statDibaca: parseInt(document.querySelector('[data-inq-stat="dibaca"]')?.textContent || '0', 10),
    statSelesai: parseInt(document.querySelector('[data-inq-stat="ditindaklanjuti"]')?.textContent || '0', 10),
    statTotal: parseInt(document.querySelector('[data-inq-stat="total"]')?.textContent || '0', 10),
    tabAll: parseInt(document.querySelector('[data-inq-tab-count="all"]')?.textContent || '0', 10),
    tabBaru: parseInt(document.querySelector('[data-inq-tab-count="baru"]')?.textContent || '0', 10),
    tabDibaca: parseInt(document.querySelector('[data-inq-tab-count="dibaca"]')?.textContent || '0', 10),
    tabSelesai: parseInt(document.querySelector('[data-inq-tab-count="ditindaklanjuti"]')?.textContent || '0', 10),
    tabDitolak: parseInt(document.querySelector('[data-inq-tab-count="ditolak"]')?.textContent || '0', 10),
    sidePending: parseInt(document.getElementById('sidePendingCount')?.textContent || '0', 10),
    page: parseInt(document.querySelector('#inquiryPaginationWrap .pgn-bar')?.getAttribute('data-current-page') || '0', 10),
    rowCount: document.querySelectorAll('#inquiryTableBody [data-bulk-id]').length
  }));

  const before = await readMetrics();
  assert.equal(before.page, 2, 'Inquiries QA should start on page 2');
  assert.equal(before.rowCount, 1, 'Page 2 of 11 QA inquiries should have 1 row');

  await page.locator('#inquiryTableBody [data-bulk-id]').first().check();
  await page.locator('[data-bulk-delete-btn]').click();
  await confirmBulkModal(page, { expectedStatus: 200, waitReload: false });

  await page.waitForFunction(
    (expectedTotal) => {
      const total = parseInt(document.querySelector('[data-inq-stat="total"]')?.textContent || '0', 10);
      const curPage = parseInt(document.querySelector('#inquiryPaginationWrap .pgn-bar')?.getAttribute('data-current-page') || '0', 10);
      return total === expectedTotal && curPage === 1;
    },
    before.statTotal - 1,
    { timeout: 5000 }
  );

  const after = await readMetrics();
  assert.equal(after.page, 1, 'Deleting sole row on page 2 must step back to page 1');
  assert.equal(after.statBaru, before.statBaru - 1, 'Metric card baru must decrement');
  assert.equal(after.statTotal, before.statTotal - 1, 'Metric card total must decrement');
  assert.equal(after.tabAll, before.tabAll - 1, 'Tab all count must decrement');
  assert.equal(after.tabBaru, before.tabBaru - 1, 'Tab baru count must decrement');
  assert.equal(after.sidePending, after.statBaru, '#sidePendingCount must match updated stats.baru');
  assert.equal(after.rowCount, 10, 'Page 1 must now display 10 remaining QA inquiries');

  // Verify pagination dropdown still works after bulk-delete Fetch
  const ddVisible = await page.locator('#inquiryPaginationWrap .pgn-bar .eu-dd--outlined .eu-dd-trigger').isVisible();
  assert.equal(ddVisible, true, 'Pagination .eu-dd--outlined must stay active after bulk-delete Fetch');
}

async function verifyBannersBulkDelete(page, baseUrl, setAllow409) {
  await page.goto(`${baseUrl}/admin/banners`, { waitUntil: 'networkidle' });

  // 1. Select all active banners -> expect 409 rejection
  const activeCount = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('table.data-table tbody tr'));
    let checked = 0;
    rows.forEach((tr) => {
      if (tr.querySelector('.btn-action-status.active')) {
        const cb = tr.querySelector('[data-bulk-id]');
        if (cb) {
          cb.click();
          checked++;
        }
      }
    });
    return checked;
  });
  assert.ok(activeCount >= 1, 'Expected at least 1 active banner row');

  setAllow409(true);
  await page.locator('[data-bulk-delete-btn]').click();
  await confirmBulkModal(page, { expectedStatus: 409, waitReload: false });
  setAllow409(false);

  // 2. Uncheck all, then select only the 2 QA inactive banners -> expect 200 + reload
  await page.evaluate(() => {
    document.querySelectorAll('[data-bulk-id]:checked').forEach((cb) => cb.click());
  });

  const qaChecked = await page.evaluate((prefix) => {
    const rows = Array.from(document.querySelectorAll('table.data-table tbody tr'));
    let count = 0;
    rows.forEach((tr) => {
      if (tr.textContent.includes(prefix)) {
        const cb = tr.querySelector('[data-bulk-id]');
        if (cb) {
          cb.click();
          count++;
        }
      }
    });
    return count;
  }, `${QA_PREFIX}BANNER-`);
  assert.equal(qaChecked, 2, 'Expected 2 QA inactive banners to select');

  await page.locator('[data-bulk-delete-btn]').click();
  await confirmBulkModal(page, { expectedStatus: 200, waitReload: true });

  const remaining = await page.evaluate(
    (prefix) => document.body.innerText.includes(prefix),
    `${QA_PREFIX}BANNER-`
  );
  assert.equal(remaining, false, 'Deleted QA banners must no longer appear after reload');
}

async function verifyBrandsBulkDelete(page, baseUrl) {
  await page.goto(`${baseUrl}/admin/brands`, { waitUntil: 'networkidle' });

  await page.fill('#liveSearchInput', `${QA_PREFIX}BRAND-`);
  await page.waitForFunction((prefix) => {
    const visibleRows = Array.from(document.querySelectorAll('table.data-table tbody tr'))
      .filter((tr) => tr.style.display !== 'none' && !tr.hidden);
    return visibleRows.length === 2 && visibleRows.every((tr) => tr.textContent.includes(prefix));
  }, `${QA_PREFIX}BRAND-`);

  await page.locator('[data-bulk-select-all]').click();
  const btnText = await page.locator('[data-bulk-delete-btn]').innerText();
  assert.ok(btnText.includes('2'), `Select-all after #liveSearchInput must select only 2 visible rows, got "${btnText}"`);

  await page.locator('[data-bulk-delete-btn]').click();
  await confirmBulkModal(page, { expectedStatus: 200, waitReload: true });

  const remaining = await page.evaluate(
    (prefix) => document.body.innerText.includes(prefix),
    `${QA_PREFIX}BRAND-`
  );
  assert.equal(remaining, false, 'Deleted QA brands must no longer appear after reload');
}

async function verifyProductGalleryDnd(page, baseUrl, prodId) {
  // 1. Check /admin/products/create baseline (no ▲/▼ buttons)
  await page.goto(`${baseUrl}/admin/products/create`, { waitUntil: 'networkidle' });
  const createState = await page.evaluate(() => ({
    hasStrip: Boolean(document.getElementById('prodGalleryStrip')),
    hasInput: Boolean(document.getElementById('gallery_images_input')),
    moveButtons: document.querySelectorAll('.prod-gallery-btn-move').length
  }));
  assert.equal(createState.hasStrip, true, 'Create page must have #prodGalleryStrip');
  assert.equal(createState.hasInput, true, 'Create page must have #gallery_images_input');
  assert.equal(createState.moveButtons, 0, 'Legacy ▲/▼ move buttons must not exist on create page');

  // 2. Check /admin/products/:id/edit with 3 seeded gallery items
  await page.goto(`${baseUrl}/admin/products/${prodId}/edit`, { waitUntil: 'networkidle' });
  await page.locator('#prodGalleryStrip .prod-gallery-item').first().waitFor({ state: 'visible', timeout: 5000 });

  const readGallery = () => page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#prodGalleryStrip .prod-gallery-item'));
    return {
      urls: cards.map((c) => c.getAttribute('data-url')),
      badges: cards.map((c) => c.querySelector('.prod-gallery-order-badge')?.textContent?.trim()),
      moveButtons: document.querySelectorAll('.prod-gallery-btn-move').length,
      inputVal: JSON.parse(document.getElementById('gallery_images_input')?.value || '[]'),
      liveText: document.getElementById('prodGalleryLive')?.textContent?.trim() || ''
    };
  });

  const initial = await readGallery();
  assert.equal(initial.moveButtons, 0, 'Legacy ▲/▼ move buttons must not exist on edit page');
  assert.deepEqual(initial.badges, ['1', '2', '3']);
  assert.deepEqual(initial.urls, [
    '/images/hero-factory-precision.webp?g=1',
    '/images/hero-factory-precision.webp?g=2',
    '/images/hero-factory-precision.webp?g=3'
  ]);
  assert.deepEqual(initial.inputVal, initial.urls);

  // 3. Mouse Pointer Events drag: card 0 -> after card 2
  await page.locator('#prodGalleryStrip').scrollIntoViewIfNeeded();
  await page.waitForTimeout(50);
  const card0Box = await page.locator('#prodGalleryStrip .prod-gallery-item').nth(0).boundingBox();
  const card2Box = await page.locator('#prodGalleryStrip .prod-gallery-item').nth(2).boundingBox();
  await page.mouse.move(card0Box.x + card0Box.width / 2, card0Box.y + card0Box.height / 2);
  await page.mouse.down();
  await page.mouse.move(card2Box.x + card2Box.width * 0.85, card2Box.y + card2Box.height / 2, { steps: 8 });
  const dragClasses = await page.evaluate(() => ({
    sorting: document.getElementById('prodGalleryStrip')?.classList.contains('is-sorting'),
    dragging: Boolean(document.querySelector('#prodGalleryStrip .prod-gallery-item.is-dragging')),
    dropTarget: Boolean(document.querySelector('#prodGalleryStrip .prod-gallery-item.is-drop-target'))
  }));
  assert.equal(dragClasses.sorting, true, 'Strip must have .is-sorting during drag');
  assert.equal(dragClasses.dragging, true, 'Dragged card must have .is-dragging');
  assert.equal(dragClasses.dropTarget, true, 'Hovered target must have .is-drop-target');
  await page.mouse.up();

  const afterMouse = await readGallery();
  assert.deepEqual(afterMouse.urls, [
    '/images/hero-factory-precision.webp?g=2',
    '/images/hero-factory-precision.webp?g=3',
    '/images/hero-factory-precision.webp?g=1'
  ]);
  assert.deepEqual(afterMouse.badges, ['1', '2', '3']);
  assert.deepEqual(afterMouse.inputVal, afterMouse.urls);

  // 4. Touch Pointer Events drag: card 2 (g=1) -> before card 0 (g=2)
  await page.evaluate(() => {
    const strip = document.getElementById('prodGalleryStrip');
    const cards = strip.querySelectorAll('.prod-gallery-item');
    const src = cards[2].getBoundingClientRect();
    const dst = cards[0].getBoundingClientRect();
    const mk = (type, x, y) => new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 42, pointerType: 'touch', clientX: x, clientY: y
    });
    cards[2].dispatchEvent(mk('pointerdown', src.left + src.width / 2, src.top + src.height / 2));
    strip.dispatchEvent(mk('pointermove', src.left + src.width / 2 - 12, src.top + src.height / 2));
    strip.dispatchEvent(mk('pointermove', dst.left + dst.width * 0.15, dst.top + dst.height / 2));
    strip.dispatchEvent(mk('pointerup', dst.left + dst.width * 0.15, dst.top + dst.height / 2));
  });

  const afterTouch = await readGallery();
  assert.deepEqual(afterTouch.urls, [
    '/images/hero-factory-precision.webp?g=1',
    '/images/hero-factory-precision.webp?g=2',
    '/images/hero-factory-precision.webp?g=3'
  ]);
  assert.deepEqual(afterTouch.inputVal, afterTouch.urls);

  // 5. Keyboard ArrowRight & ArrowLeft + aria-live
  await page.locator('#prodGalleryStrip .prod-gallery-item').nth(0).focus();
  await page.keyboard.press('ArrowRight');
  const afterKeyRight = await readGallery();
  assert.deepEqual(afterKeyRight.urls, [
    '/images/hero-factory-precision.webp?g=2',
    '/images/hero-factory-precision.webp?g=1',
    '/images/hero-factory-precision.webp?g=3'
  ]);
  assert.ok(afterKeyRight.liveText.length > 0, 'aria-live region must announce keyboard reorder');
  assert.deepEqual(afterKeyRight.inputVal, afterKeyRight.urls);

  await page.keyboard.press('ArrowLeft');
  const afterKeyLeft = await readGallery();
  assert.deepEqual(afterKeyLeft.urls, [
    '/images/hero-factory-precision.webp?g=1',
    '/images/hero-factory-precision.webp?g=2',
    '/images/hero-factory-precision.webp?g=3'
  ]);

  // 6. Click × delete button must remove item without triggering drag
  await page.locator('#prodGalleryStrip .prod-gallery-item').nth(2).locator('.prod-gallery-btn-del').click();
  const afterDelete = await readGallery();
  assert.deepEqual(afterDelete.urls, [
    '/images/hero-factory-precision.webp?g=1',
    '/images/hero-factory-precision.webp?g=2'
  ]);
  assert.deepEqual(afterDelete.badges, ['1', '2']);
  assert.deepEqual(afterDelete.inputVal, afterDelete.urls);
}

async function verifyPublicZeroRegression(page, baseUrl) {
  await page.goto(`${baseUrl}/news`, { waitUntil: 'load' });
  const newsPgn = await page.evaluate(() => {
    const bar = document.querySelector('.pgn-bar--public');
    if (!bar) return { present: false };
    return {
      present: true,
      hasPgnLeft: Boolean(bar.querySelector('.pgn-left')),
      hasEuDd: Boolean(bar.querySelector('.eu-dd'))
    };
  });
  if (newsPgn.present) {
    assert.equal(newsPgn.hasPgnLeft, false, '/news .pgn-bar--public must not render .pgn-left');
    assert.equal(newsPgn.hasEuDd, false, '/news .pgn-bar--public must not render .eu-dd');
  }
  await verifyNoHorizontalOverflow(page, '/news');

  await page.goto(`${baseUrl}/`, { waitUntil: 'load' });
  await verifyNoHorizontalOverflow(page, '/');
}

async function runQa() {
  const { server, baseUrl } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const consoleErrors = [];
  const pageErrors = [];
  const failedCss = [];
  const failedResources = [];
  let allowExpected409 = false;

  try {
    const { prodId } = await seedQaData();

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (allowExpected409 && txt.includes('409')) return;
        consoleErrors.push(txt);
      }
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400) {
        if (allowExpected409 && res.status() === 409) return;
        failedResources.push(`${res.status()} ${res.url()}`);
      }
      if (res.url().includes('/css/') && res.status() >= 400) {
        failedCss.push(`${res.status()} ${res.url()}`);
      }
    });

    await loginAsSuperadmin(page, baseUrl);

    // 1. Bulk select & delete across 3 modules
    await verifyInquiriesBulkDelete(page, baseUrl);
    await verifyBannersBulkDelete(page, baseUrl, (flag) => { allowExpected409 = flag; });
    await verifyBrandsBulkDelete(page, baseUrl);

    // 2. Compact .eu-dd--outlined pagination dropdown on /admin/inquiries & /admin/products
    await verifyPaginationDropdown(page, `${baseUrl}/admin/inquiries`, 'admin/inquiries', { testFetch: true });
    await verifyPaginationDropdown(page, `${baseUrl}/admin/products`, 'admin/products', { testFetch: true });

    // 3. Product gallery DnD (Mouse, Touch, Keyboard + aria-live, Delete ×)
    await verifyProductGalleryDnd(page, baseUrl, prodId);

    // 4. Multi-viewport overflow audit (ID & EN)
    await page.goto(`${baseUrl}/admin/inquiries`, { waitUntil: 'networkidle' });
    await verifyNoHorizontalOverflow(page, 'admin/inquiries (ID)');

    await page.goto(`${baseUrl}/admin/banners`, { waitUntil: 'networkidle' });
    await verifyNoHorizontalOverflow(page, 'admin/banners (ID)');

    await page.goto(`${baseUrl}/admin/brands`, { waitUntil: 'networkidle' });
    await verifyNoHorizontalOverflow(page, 'admin/brands (ID)');

    await page.goto(`${baseUrl}/admin/products/${prodId}/edit`, { waitUntil: 'networkidle' });
    await verifyNoHorizontalOverflow(page, 'admin/products/edit (ID)');

    // EN language verification on admin & public
    await page.goto(`${baseUrl}/admin/inquiries?lang=en`, { waitUntil: 'networkidle' });
    await verifyNoHorizontalOverflow(page, 'admin/inquiries (EN)');
    await page.goto(`${baseUrl}/admin/inquiries?lang=id`, { waitUntil: 'networkidle' });

    // 5. Public zero-regression (/news & /)
    await verifyPublicZeroRegression(page, baseUrl);

    assert.deepEqual(failedCss, [], `Failed CSS responses: ${failedCss.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Unhandled page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')} | Resources: ${failedResources.join('; ')}`);

    console.log('ALL PLAYWRIGHT QA CHECKS PASSED (T-485)');
  } finally {
    await browser.close();
    await cleanupQaData();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
}

runQa().catch((err) => {
  console.error('QA FAILED:', err);
  process.exit(1);
});
