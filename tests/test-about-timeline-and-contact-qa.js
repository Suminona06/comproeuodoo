import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { chromium } from 'playwright';
import app from '../app.js';
import pool, { query, execute } from '../config/database.js';
import { APP_CONFIG } from '../config/constants.js';
import { getJwtSecret } from '../config/secrets.js';
import settingModel from '../models/settingModel.js';
import { clearSettingsCache } from '../middleware/settingsMiddleware.js';

const VIEWPORTS = [
  { name: '320x640', width: 320, height: 640 },
  { name: '375x812', width: 375, height: 812 },
  { name: '390x844', width: 390, height: 844 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '1440x900', width: 1440, height: 900 }
];

const TRACKED_SETTING_KEYS = [
  'office_card_icon',
  'office_badge_id',
  'office_badge_en',
  'factory_card_icon',
  'factory_badge_id',
  'factory_badge_en',
  'office_card_visible',
  'factory_card_visible'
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
}

async function resolveSuperadminPayload() {
  const rows = await query(
    "SELECT id, email, full_name AS name, role FROM users WHERE role = 'superadmin' ORDER BY id ASC LIMIT 1"
  );
  if (rows.length > 0) return rows[0];
  return { id: 1, email: 'admin@euodoo.com', name: 'Super Administrator', role: 'superadmin' };
}

async function snapshotTrackedSettings() {
  const all = await settingModel.getAll();
  const snap = {};
  for (const key of TRACKED_SETTING_KEYS) {
    snap[key] = Object.hasOwn(all, key) ? all[key] : null;
  }
  return snap;
}

async function restoreTrackedSettings(snapshot) {
  for (const key of TRACKED_SETTING_KEYS) {
    if (snapshot[key] === null) {
      await execute('DELETE FROM settings WHERE setting_key = ?', [key]);
    } else {
      await settingModel.set(key, snapshot[key]);
    }
  }
  clearSettingsCache();
}

async function verifyMobileTimeline(page, label) {
  const metrics = await page.evaluate(() => {
    const nav = document.querySelector('.abt-htl-year-nav');
    const pills = [...document.querySelectorAll('.abt-htl-year-pill')];
    if (!nav || pills.length === 0) return null;
    const style = getComputedStyle(nav);
    const pillStats = pills.map((pill) => {
      const rect = pill.getBoundingClientRect();
      const after = getComputedStyle(pill, '::after');
      const topExtra = Math.abs(parseFloat(after.top) || 0);
      const bottomExtra = Math.abs(parseFloat(after.bottom) || 0);
      return {
        width: rect.width,
        height: rect.height,
        hitHeight: rect.height + topExtra + bottomExtra
      };
    });
    return {
      scrollHeight: nav.scrollHeight,
      clientHeight: nav.clientHeight,
      scrollWidth: nav.scrollWidth,
      clientWidth: nav.clientWidth,
      scrollTop: nav.scrollTop,
      overflowY: style.overflowY,
      overflowX: style.overflowX,
      touchAction: style.touchAction,
      pillStats
    };
  });

  assert.ok(metrics, `[${label}] .abt-htl-year-nav missing`);
  assert.ok(
    metrics.scrollHeight <= metrics.clientHeight,
    `[${label}] yearNav vertical overflow: scrollHeight=${metrics.scrollHeight} > clientHeight=${metrics.clientHeight}`
  );
  assert.equal(metrics.scrollTop, 0, `[${label}] yearNav scrollTop must be 0`);
  assert.equal(metrics.overflowY, 'hidden', `[${label}] yearNav overflowY must be hidden`);
  assert.equal(metrics.overflowX, 'auto', `[${label}] yearNav overflowX must be auto`);
  assert.equal(metrics.touchAction, 'pan-x pan-y', `[${label}] touchAction mismatch`);

  for (const p of metrics.pillStats) {
    assert.ok(p.width >= 44, `[${label}] year pill width ${p.width}px < 44px`);
    assert.ok(p.hitHeight >= 44, `[${label}] year pill hit height ${p.hitHeight}px < 44px`);
  }

  await page.evaluate(() => {
    const sidebar = document.querySelector('.abt-htl-sidebar');
    if (!sidebar) return;
    const targetTop = sidebar.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: targetTop + 200, behavior: 'instant' });
  });
  await page.waitForFunction(
    () => {
      const header = document.querySelector('.site-header');
      const sidebar = document.querySelector('.abt-htl-sidebar');
      if (!header || !sidebar) return true;
      return Math.abs(sidebar.getBoundingClientRect().top - header.getBoundingClientRect().bottom) <= 2;
    },
    null,
    { timeout: 2500 }
  );

  const pillCount = await page.locator('.abt-htl-year-pill').count();
  if (pillCount >= 2) {
    const targetIdx = pillCount >= 4 ? pillCount - 2 : pillCount - 1;
    await page.locator('.abt-htl-year-pill').nth(targetIdx).click();
    await page.waitForFunction(
      (idx) => {
        const nav = document.querySelector('.abt-htl-year-nav');
        const pills = [...document.querySelectorAll('.abt-htl-year-pill')];
        const target = pills[idx];
        if (!nav || !target || !target.classList.contains('is-active')) return false;
        const canScrollX = nav.scrollWidth > nav.clientWidth;
        return !canScrollX || nav.scrollLeft > 0;
      },
      targetIdx,
      { timeout: 3000 }
    );
    const afterClick = await page.evaluate(() => {
      const nav = document.querySelector('.abt-htl-year-nav');
      if (!nav) return { scrollTop: -1, canScrollX: false };
      if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = 40;
      return { scrollTop: nav.scrollTop, canScrollX: nav.scrollWidth > nav.clientWidth };
    });
    assert.equal(afterClick.scrollTop, 0, `[${label}] scrollTop changed after chip click/scroll`);
  }
}

async function auditAboutViewport(browser, baseUrl, lang, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await context.newPage();
  const errors = { console: [], page: [] };
  attachMonitors(page, errors);

  const res = await page.goto(`${baseUrl}${lang.path}`, { waitUntil: 'domcontentloaded' });
  assert.equal(res.status(), 200, `[about ${lang.code} ${vp.name}] Expected 200`);
  await page.locator('.abt-htl-year-nav').waitFor({ state: 'visible' });
  await page.evaluate(() => document.fonts?.ready);

  if (vp.width < 1024) {
    await verifyMobileTimeline(page, `about-${lang.code}-${vp.name}`);
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 0, `[about ${lang.code} ${vp.name}] Horizontal overflow: ${overflow}px`);
  assert.deepEqual(errors.console, [], `[about ${lang.code} ${vp.name}] Console errors: ${errors.console.join('; ')}`);
  assert.deepEqual(errors.page, [], `[about ${lang.code} ${vp.name}] Page errors: ${errors.page.join('; ')}`);
  await context.close();
}

async function auditAboutPage(browser, baseUrl) {
  const langs = [
    { code: 'id', path: '/about' },
    { code: 'en', path: '/about?lang=en' }
  ];
  for (const lang of langs) {
    for (const vp of VIEWPORTS) {
      await auditAboutViewport(browser, baseUrl, lang, vp);
    }
  }
}

async function ensureToggleChecked(page, inputName) {
  const input = page.locator(`input[name="${inputName}"]`);
  if (!(await input.isChecked())) {
    await input.locator('xpath=ancestor::label[contains(@class, "admin-toggle-switch")]').click();
  }
}

async function selectDropdownOption(page, selectId, value) {
  const dd = page.locator(`#${selectId}`).locator('xpath=ancestor::div[contains(@class, "eu-dd")]');
  assert.equal(await dd.count(), 1, `Missing .eu-dd wrapper for #${selectId}`);
  await dd.locator('.eu-dd-trigger').click();
  await dd.locator(`.eu-dd-item[data-value="${value}"]`).click();
}

async function collectSettingsMultipart(page, overrides = {}) {
  const fields = await page.evaluate(() => {
    const form = document.querySelector('form[action^="/admin/settings"]');
    const fd = new FormData(form);
    const out = {};
    for (const [k, v] of fd.entries()) {
      if (typeof v === 'string') out[k] = v;
    }
    return { action: form.getAttribute('action'), fields: out };
  });
  return {
    action: fields.action,
    multipart: { ...fields.fields, ...overrides }
  };
}

async function configureAndVerifyAdminSettings(browser, baseUrl) {
  const adminUser = await resolveSuperadminPayload();
  const token = jwt.sign(
    { id: adminUser.id, email: adminUser.email, name: adminUser.name, role: 'superadmin' },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addCookies([{ name: APP_CONFIG.SESSION_COOKIE_NAME, value: token, domain: '127.0.0.1', path: '/' }]);
  const page = await context.newPage();
  const errors = { console: [], page: [] };
  attachMonitors(page, errors);

  try {
    const res = await page.goto(`${baseUrl}/admin/settings`, { waitUntil: 'domcontentloaded' });
    assert.equal(res.status(), 200, 'Expected 200 on /admin/settings');
    await page.locator('#office_card_icon').waitFor({ state: 'attached' });
    await page.waitForSelector('.eu-dd-trigger');

    const beforeOfficeSvg = await page.locator('#office_icon_preview').innerHTML();
    await selectDropdownOption(page, 'office_card_icon', 'truck');
    const afterOfficeSvg = await page.locator('#office_icon_preview').innerHTML();
    assert.notEqual(beforeOfficeSvg, afterOfficeSvg, 'Office icon live preview should update');
    assert.ok(afterOfficeSvg.includes('M14 18V6'), 'Office live preview should render truck SVG');

    await selectDropdownOption(page, 'factory_card_icon', 'warehouse');
    const afterFactorySvg = await page.locator('#factory_icon_preview').innerHTML();
    assert.ok(afterFactorySvg.includes('M22 8.35V20'), 'Factory live preview should render warehouse SVG');

    await ensureToggleChecked(page, 'office_card_visible');
    await ensureToggleChecked(page, 'factory_card_visible');
    await page.fill('#office_badge_id', 'Kantor QA Pusat');
    await page.fill('#office_badge_en', 'QA Head Office');
    await page.fill('#factory_badge_id', 'Pabrik QA Bandung');
    await page.fill('#factory_badge_en', 'QA Manufacturing Plant');

    await Promise.all([
      page.waitForURL(/\/admin\/settings\?success=/),
      page.locator('button[type="submit"].adm-btn-primary').click()
    ]);
    await page.locator('.alert-success').waitFor({ state: 'attached' });
    const successText = await page.locator('.alert-success').textContent();
    assert.ok(successText && successText.includes('berhasil'), 'Expected success alert text');

    await page.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(await page.inputValue('#office_card_icon'), 'truck');
    assert.equal(await page.inputValue('#factory_card_icon'), 'warehouse');
    assert.equal(await page.inputValue('#office_badge_id'), 'Kantor QA Pusat');
    assert.equal(await page.inputValue('#office_badge_en'), 'QA Head Office');
    assert.equal(await page.inputValue('#factory_badge_id'), 'Pabrik QA Bandung');
    assert.equal(await page.inputValue('#factory_badge_en'), 'QA Manufacturing Plant');

    const invalidIconForm = await collectSettingsMultipart(page, {
      office_card_icon: '<svg><script>alert(1)</script></svg>'
    });
    const invalidIconRes = await page.request.post(`${baseUrl}${invalidIconForm.action}`, {
      multipart: invalidIconForm.multipart
    });
    assert.ok(invalidIconRes.url().includes('/admin/settings?error='), 'Invalid icon key must redirect with error');
    const invalidIconBody = await invalidIconRes.text();
    assert.ok(invalidIconBody.includes('alert-error'), 'Invalid icon response must display alert-error');

    const invalidBadgeForm = await collectSettingsMultipart(page, {
      office_badge_id: 'X'.repeat(61)
    });
    const invalidBadgeRes = await page.request.post(`${baseUrl}${invalidBadgeForm.action}`, {
      multipart: invalidBadgeForm.multipart
    });
    assert.ok(invalidBadgeRes.url().includes('/admin/settings?error='), 'Badge > 60 chars must redirect with error');

    await page.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(await page.inputValue('#office_card_icon'), 'truck');
    assert.equal(await page.inputValue('#office_badge_id'), 'Kantor QA Pusat');

    assert.deepEqual(errors.console, [], `[admin/settings] Console errors: ${errors.console.join('; ')}`);
    assert.deepEqual(errors.page, [], `[admin/settings] Page errors: ${errors.page.join('; ')}`);
  } finally {
    await context.close();
  }
}

async function auditContactViewport(browser, baseUrl, lang, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await context.newPage();
  const errors = { console: [], page: [] };
  attachMonitors(page, errors);

  const res = await page.goto(`${baseUrl}${lang.path}`, { waitUntil: 'domcontentloaded' });
  assert.equal(res.status(), 200, `[contact ${lang.code} ${vp.name}] Expected 200`);
  await page.locator('.cf-office-card').first().waitFor({ state: 'visible' });
  await page.evaluate(() => document.fonts?.ready);

  const state = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.cf-office-card')];
    const badges = cards.map((c) => c.querySelector('.cf-office-badge')?.textContent.trim() || '');
    const svgs = cards.map((c) => {
      const svg = c.querySelector('.cf-office-icon-svg');
      const rect = svg?.getBoundingClientRect();
      return {
        html: svg ? svg.outerHTML : '',
        width: rect ? Math.round(rect.width) : 0,
        height: rect ? Math.round(rect.height) : 0
      };
    });
    const form = document.querySelector('#rfqForm');
    const map = document.querySelector('.cf-maps-iframe');
    const mapRect = map?.getBoundingClientRect();
    return {
      badges,
      svgs,
      hasForm: Boolean(form && form.querySelector('button[type="submit"]')),
      mapSrc: map?.getAttribute('src') || '',
      mapWidth: mapRect ? mapRect.width : 0,
      mapHeight: mapRect ? mapRect.height : 0,
      overflow: document.documentElement.scrollWidth - window.innerWidth
    };
  });

  assert.deepEqual(state.badges, [lang.expectedOffice, lang.expectedFactory], `[contact ${lang.code} ${vp.name}] Badge mismatch`);
  assert.ok(state.svgs[0].html.includes('M14 18V6'), `[contact ${lang.code} ${vp.name}] Expected truck icon`);
  assert.ok(state.svgs[1].html.includes('M22 8.35V20'), `[contact ${lang.code} ${vp.name}] Expected warehouse icon`);
  for (const s of state.svgs) {
    assert.equal(s.width, 20);
    assert.equal(s.height, 20);
  }
  assert.equal(state.hasForm, true, `[contact ${lang.code} ${vp.name}] #rfqForm missing`);
  assert.ok(state.mapSrc.startsWith('https://'), `[contact ${lang.code} ${vp.name}] Map iframe src invalid`);
  assert.ok(state.mapWidth > 0 && state.mapHeight > 0, `[contact ${lang.code} ${vp.name}] Map iframe not visible`);
  assert.ok(state.overflow <= 0, `[contact ${lang.code} ${vp.name}] Horizontal overflow: ${state.overflow}px`);
  assert.deepEqual(errors.console, [], `[contact ${lang.code} ${vp.name}] Console errors: ${errors.console.join('; ')}`);
  assert.deepEqual(errors.page, [], `[contact ${lang.code} ${vp.name}] Page errors: ${errors.page.join('; ')}`);
  await context.close();
}

async function auditContactPage(browser, baseUrl) {
  const langs = [
    { code: 'id', path: '/contact', expectedOffice: 'Kantor QA Pusat', expectedFactory: 'Pabrik QA Bandung' },
    { code: 'en', path: '/contact?lang=en', expectedOffice: 'QA Head Office', expectedFactory: 'QA Manufacturing Plant' }
  ];

  for (const lang of langs) {
    for (const vp of VIEWPORTS) {
      await auditContactViewport(browser, baseUrl, lang, vp);
    }
  }
}

async function runQaSuite() {
  const initialSnapshot = await snapshotTrackedSettings();
  const { server, baseUrl } = await startServer();
  const browser = await chromium.launch({ headless: true });

  try {
    await auditAboutPage(browser, baseUrl);
    await configureAndVerifyAdminSettings(browser, baseUrl);
    await auditContactPage(browser, baseUrl);
    console.log('About Timeline Mobile & Contact Card CMS Playwright QA PASSED across 6 viewports x 2 languages.');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    await restoreTrackedSettings(initialSnapshot);
    await pool.end();
  }
}

runQaSuite().catch((err) => {
  console.error('About Timeline & Contact Card CMS QA FAILED:', err);
  process.exit(1);
});
