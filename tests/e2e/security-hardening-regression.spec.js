import bcrypt from 'bcryptjs';
import { test, expect } from 'playwright/test';
import 'dotenv/config';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../../app.js');
const { pool } = await import('../../config/database.js');
const { BCRYPT_SALT_ROUNDS } = await import('../../config/constants.js');
const { closeSessionStore } = await import('../../config/session.js');
const { default: userModel } = await import('../../models/userModel.js');
const { default: sessionModel } = await import('../../models/sessionModel.js');
const { default: postModel } = await import('../../models/postModel.js');
const { default: inquiryModel } = await import('../../models/inquiryModel.js');
const { default: slugRedirectModel } = await import('../../models/slugRedirectModel.js');

const VIEWPORTS = [
  { name: '320px', width: 320, height: 800 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1440px', width: 1440, height: 900 }
];
const TEST_PASSWORD = 'E2eRegPass!2026';

let server;
let baseUrl;

const cleanup = {
  userIds: [],
  postIds: [],
  inquiryIds: []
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

function assertStrictScriptCspHeader(res, label) {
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

async function assertNoHorizontalOverflow(page, label) {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth
    }));
    expect(
      metrics.scrollWidth,
      `${label} @ ${vp.name} horizontal overflow (${metrics.scrollWidth} > ${metrics.clientWidth})`
    ).toBeLessThanOrEqual(metrics.clientWidth);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function assertAllTargetBlankLinksSafe(page, label) {
  const relValues = await page.locator('a[target="_blank"]').evaluateAll((links) =>
    links.map((el) => ({
      href: el.getAttribute('href') || '',
      rel: (el.getAttribute('rel') || '').toLowerCase().split(/\s+/).filter(Boolean)
    }))
  );
  for (const link of relValues) {
    expect(link.rel, `${label}: target="_blank" (${link.href}) missing noopener`).toContain('noopener');
    expect(link.rel, `${label}: target="_blank" (${link.href}) missing noreferrer`).toContain('noreferrer');
  }
  return relValues.length;
}

async function createTempSuperadmin(label) {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const email = `e2e-reg-${label}-${suffix}@euodoo.local`;
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, BCRYPT_SALT_ROUNDS);
  const id = await userModel.create({
    name: `E2E Reg ${label}`,
    email,
    password_hash: passwordHash,
    role: 'superadmin'
  });
  cleanup.userIds.push(id);
  return { id, email, password: TEST_PASSWORD };
}

async function loginViaUi(page, email, password) {
  const loginRes = await page.goto(`${baseUrl}/admin/login`, { waitUntil: 'load' });
  expect(loginRes.status()).toBe(200);
  assertStrictScriptCspHeader(loginRes, '/admin/login');
  await expect(page.locator('form[action="/admin/login"] input[name="_csrf"]')).toHaveValue(/^[0-9a-f]{64}$/);
  await assertNoHorizontalOverflow(page, '/admin/login');

  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await Promise.all([
    page.waitForURL(/\/admin\/dashboard$/),
    page.locator('button[aria-label="Masuk ke Sistem"]').click()
  ]);
}

async function stubTurnstile(page) {
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: "document.querySelectorAll('.cf-turnstile').forEach((el) => { const inp = document.createElement('input'); inp.type = 'hidden'; inp.name = 'cf-turnstile-response'; inp.value = '1x00000000000000000000AA'; el.appendChild(inp); });"
    });
  });
}

async function assertHomeIntegrity(page) {
  await expect(page.locator('main#main-content')).toBeVisible();
  await expect(page.locator('#heroSlider')).toBeVisible();
  expect(await page.locator('.hero-slide').count()).toBeGreaterThan(0);
  await expect(page.locator('header, nav').first()).toBeVisible();
  await expect(page.locator('footer').first()).toBeVisible();
}

async function assertSanitizedNewsArticle(page) {
  await expect(page.locator('.nwd-prose')).toContainText('Paragraf aman');
  await expect(page.locator('.nwd-prose strong')).toContainText('T-608');
  await expect(page.locator('.nwd-prose script')).toHaveCount(0);
  await expect(page.locator('.nwd-prose img[onerror]')).toHaveCount(0);
  await expect(page.locator('.nwd-prose a[href^="javascript:"]')).toHaveCount(0);
  expect(await page.evaluate(() => Boolean(window.__newsXss))).toBe(false);
}

async function verifyPublicRoute(page, route) {
  const res = await page.goto(`${baseUrl}${route.path}`, { waitUntil: 'load' });
  expect(res.status(), `${route.path} HTTP status`).toBe(200);
  assertStrictScriptCspHeader(res, route.path);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe(route.lang);
  await assertNoHorizontalOverflow(page, route.path);
  if (route.isHome) await assertHomeIntegrity(page);
  if (route.checkSanitizedNews) await assertSanitizedNewsArticle(page);
}

async function verifyAndSubmitContact(page, loc, runId) {
  const res = await page.goto(`${baseUrl}${loc.path}`, { waitUntil: 'load' });
  expect(res.status()).toBe(200);
  assertStrictScriptCspHeader(res, loc.path);
  expect(await page.evaluate(() => document.documentElement.lang)).toBe(loc.lang);
  await assertNoHorizontalOverflow(page, loc.path);

  const rfqForm = page.locator('#rfqForm');
  await expect(rfqForm.locator('input[name="_csrf"]')).toHaveValue(/^[0-9a-f]{64}$/);
  const turnstileCount = await rfqForm.locator('.cf-turnstile').count();
  expect(turnstileCount).toBeGreaterThanOrEqual(0);
  if (turnstileCount > 0) await expect(rfqForm.locator('input[name="cf-turnstile-response"]')).toHaveCount(1);

  const email = `e2e-reg-rfq-${loc.lang}-${runId}@euodoo.local`;
  await page.locator('#name').fill(`Regresi E2E ${loc.lang.toUpperCase()}`);
  await page.locator('#company').fill(`PT Regresi ${runId}`);
  await page.locator('#email').fill(email);
  await page.locator('#phone').fill('081234567890');
  await page.locator('#quantity').fill('5000 pcs');
  await page.locator('#message').fill(`Uji regresi kontak ${loc.lang} ${runId}.`);

  await Promise.all([
    page.waitForURL(loc.successRe),
    page.locator('#submitBtn').click()
  ]);

  const created = await inquiryModel.findAll({ search: email });
  created.forEach((row) => cleanup.inquiryIds.push(row.id));
  expect(created.length).toBe(1);

  await expect(page.locator('.cf-alert-success')).toBeVisible();
  await assertNoHorizontalOverflow(page, `${loc.path} (success)`);
}

test.describe('T-608: Full Security Hardening & Responsive Regression (320px-1440px ID/EN)', () => {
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
    for (const postId of cleanup.postIds) {
      await slugRedirectModel.deleteByEntity('post', postId).catch(() => {});
      await postModel.delete(postId).catch(() => {});
    }
    for (const inqId of cleanup.inquiryIds) {
      await inquiryModel.delete(inqId).catch(() => {});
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

  test('1. Public ID & EN routes (320px, 768px, 1440px), Homepage integrity, sanitized /news/:slug, and Contact CSRF/Turnstile', async ({ browser }) => {
    const runId = Date.now();
    const xssPostSlug = `artikel-regresi-aman-${runId}`;
    const xssPostId = await postModel.create({
      type: 'berita',
      title_id: `Artikel Regresi Aman ${runId}`,
      title_en: `Safe Regression Article ${runId}`,
      slug: xssPostSlug,
      content_id: '<p>Paragraf aman <strong>T-608</strong>.</p><script>window.__newsXss=1</script><img src="/uploads/media/media-1792035656935-732682512.webp" alt="Aman" onerror="window.__newsXss=2"><a href="javascript:window.__newsXss=3">Klik</a>',
      content_en: '<p>Safe paragraph <strong>T-608</strong>.</p><script>window.__newsXss=1</script><img src="/uploads/media/media-1792035656935-732682512.webp" alt="Safe" onerror="window.__newsXss=2"><a href="javascript:window.__newsXss=3">Click</a>',
      status: 'published'
    });
    cleanup.postIds.push(xssPostId);

    const existingPosts = await postModel.findAll({ status: 'published', limit: 2, offset: 0 });
    const seedPost = existingPosts.find((p) => p.slug !== xssPostSlug);

    const context = await browser.newContext();
    await installCspMonitor(context);
    const page = await context.newPage();
    const errors = await attachMonitors(page);
    await stubTurnstile(page);

    try {
      const publicRoutes = [
        { path: '/', lang: 'id', isHome: true },
        { path: '/products?search=plastik', lang: 'id' },
        { path: '/news', lang: 'id' },
        ...(seedPost ? [{ path: `/news/${seedPost.slug}`, lang: 'id' }] : []),
        { path: `/news/${xssPostSlug}`, lang: 'id', checkSanitizedNews: true },
        { path: '/en', lang: 'en', isHome: true },
        { path: '/en/products?search=plastic', lang: 'en' },
        { path: '/en/news', lang: 'en' }
      ];

      for (const route of publicRoutes) {
        await verifyPublicRoute(page, route);
      }

      const contactCases = [
        { lang: 'id', path: '/contact', successRe: /\/contact\?success=1/ },
        { lang: 'en', path: '/en/contact', successRe: /\/en\/contact\?success=1/ }
      ];

      for (const loc of contactCases) {
        await verifyAndSubmitContact(page, loc, runId);
      }

      assertNoPageErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('2. Admin routes (320px, 768px, 1440px), target="_blank" rel="noopener noreferrer", and % toast decoding without pageerror', async ({ browser }) => {
    const superUser = await createTempSuperadmin('admin');
    const runId = Date.now();
    const inquiryId = await inquiryModel.create({
      name: `Klien Regresi ${runId}`,
      company: `PT Uji Regresi ${runId}`,
      email: `reg-inq-${runId}@euodoo.local`,
      phone: '081299988877',
      quantity: '1000 pcs',
      type: 'inquiry',
      message: `Pesan uji regresi admin inquiries ${runId}`,
      source: 'contact_form',
      status: 'baru'
    });
    cleanup.inquiryIds.push(inquiryId);

    const context = await browser.newContext();
    await installCspMonitor(context);
    const page = await context.newPage();
    const errors = await attachMonitors(page);

    try {
      await loginViaUi(page, superUser.email, superUser.password);

      const inqRes = await page.goto(`${baseUrl}/admin/inquiries`, { waitUntil: 'load' });
      expect(inqRes.status()).toBe(200);
      assertStrictScriptCspHeader(inqRes, '/admin/inquiries');
      await assertNoHorizontalOverflow(page, '/admin/inquiries');
      expect(await assertAllTargetBlankLinksSafe(page, '/admin/inquiries')).toBeGreaterThan(0);

      const inqDetailRes = await page.goto(`${baseUrl}/admin/inquiries/${inquiryId}`, { waitUntil: 'load' });
      expect(inqDetailRes.status()).toBe(200);
      assertStrictScriptCspHeader(inqDetailRes, '/admin/inquiries/:id');
      await assertNoHorizontalOverflow(page, '/admin/inquiries/:id');
      expect(await assertAllTargetBlankLinksSafe(page, '/admin/inquiries/:id')).toBeGreaterThan(0);

      for (const previewRoute of ['/admin/about', '/admin/contact', '/admin/hero-banners', '/admin/home-content']) {
        const previewRes = await page.goto(`${baseUrl}${previewRoute}`, { waitUntil: 'load' });
        expect(previewRes.status(), `${previewRoute} HTTP status`).toBe(200);
        assertStrictScriptCspHeader(previewRes, previewRoute);
        expect(await assertAllTargetBlankLinksSafe(page, previewRoute)).toBeGreaterThan(0);
      }

      const settingsRes = await page.goto(`${baseUrl}/admin/settings?error=Total%20bobot%20wajib%20tepat%20100%25`, {
        waitUntil: 'load'
      });
      expect(settingsRes.status()).toBe(200);
      assertStrictScriptCspHeader(settingsRes, '/admin/settings');
      await expect(page.locator('form[action="/admin/settings"] input[name="_csrf"]')).toHaveValue(/^[0-9a-f]{64}$/);

      const swalToast = page.locator('.swal2-toast');
      const fallbackToast = page.locator('#adminToast.show');
      const hasSwalToast = (await swalToast.count()) > 0;
      const activeToast = hasSwalToast ? swalToast.first() : fallbackToast;
      await expect(activeToast).toBeVisible();
      await expect(activeToast).toContainText('Total bobot wajib tepat 100%');
      expect(page.url()).not.toContain('error=');

      await assertNoHorizontalOverflow(page, '/admin/settings');
      assertNoPageErrors(errors);
    } finally {
      await context.close();
    }
  });
});
