import assert from 'node:assert/strict';
import 'dotenv/config';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../app.js');
const { default: pool } = await import('../config/database.js');
const { APP_CONFIG } = await import('../config/constants.js');
const { closeSessionStore } = await import('../config/session.js');
const { createTempAdminAndLogin } = await import('./helpers/adminSessionHelper.js');
const { default: productModel } = await import('../models/productModel.js');
const { default: postModel } = await import('../models/postModel.js');

const EXPECTED_X_ROBOTS = 'noindex, nofollow, noarchive, nosnippet';

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function fetchManual(url, options = {}) {
  return fetch(url, { redirect: 'manual', ...options });
}

async function verifyEnTrailingSlashRedirects(baseUrl) {
  const cases = [
    { path: '/en/', expectedLocation: '/en' },
    { path: '/en/?utm_source=smoke&ref=hero', expectedLocation: '/en?utm_source=smoke&ref=hero' }
  ];

  for (const item of cases) {
    const res = await fetchManual(`${baseUrl}${item.path}`);
    assert.strictEqual(res.status, 301, `${item.path} must return 301`);
    assert.strictEqual(res.headers.get('location'), item.expectedLocation, `${item.path} Location mismatch`);
  }
}

async function verifyLegacyLangQueryRedirects(baseUrl, productSlug, postSlug) {
  const cases = [
    { path: '/?lang=en', expectedLocation: '/en' },
    { path: '/?lang=id', expectedLocation: '/' },
    { path: '/en?lang=id', expectedLocation: '/' },
    { path: '/en?lang=en', expectedLocation: '/en' },
    { path: '/products?category=retail&lang=en', expectedLocation: '/en/products?category=retail' },
    { path: '/en/products?sort=alpha-asc&lang=id', expectedLocation: '/products?sort=alpha-asc' },
    { path: `/products/${productSlug}?lang=en`, expectedLocation: `/en/products/${productSlug}` },
    { path: `/en/news/${postSlug}?lang=id`, expectedLocation: `/news/${postSlug}` },
    { path: '/en/contact?lang=en', expectedLocation: '/en/contact' }
  ];

  for (const item of cases) {
    const res = await fetchManual(`${baseUrl}${item.path}`);
    assert.strictEqual(res.status, 301, `${item.path} must return 301`);
    assert.strictEqual(res.headers.get('location'), item.expectedLocation, `${item.path} Location mismatch`);
  }
}

async function verifyLangSwitcherEndpoint(baseUrl) {
  const enSwitch = await fetchManual(`${baseUrl}/lang/en`, {
    headers: { Referer: `${baseUrl}/products?sort=newest` }
  });
  assert.strictEqual(enSwitch.status, 302, 'GET /lang/en must return 302');
  assert.strictEqual(enSwitch.headers.get('location'), '/en/products?sort=newest');
  assert.ok(
    (enSwitch.headers.get('set-cookie') || '').includes(`${APP_CONFIG.LANG_COOKIE_NAME}=en`),
    'GET /lang/en must set euodoo_lang=en cookie'
  );

  const idSwitch = await fetchManual(`${baseUrl}/lang/id`, {
    headers: { Referer: `${baseUrl}/en/about` }
  });
  assert.strictEqual(idSwitch.status, 302, 'GET /lang/id must return 302');
  assert.strictEqual(idSwitch.headers.get('location'), '/about');
  assert.ok(
    (idSwitch.headers.get('set-cookie') || '').includes(`${APP_CONFIG.LANG_COOKIE_NAME}=id`),
    'GET /lang/id must set euodoo_lang=id cookie'
  );

  const openRedirectGuard = await fetchManual(`${baseUrl}/lang/en`, {
    headers: { Referer: 'https://evil.example/phishing' }
  });
  assert.strictEqual(openRedirectGuard.status, 302, 'GET /lang/en with external Referer must return 302');
  assert.strictEqual(openRedirectGuard.headers.get('location'), '/en', 'External Referer must fall back to /en');
}

async function verifyUrlPrecedenceOverCookie(baseUrl) {
  const resIdWithEnCookie = await fetchManual(`${baseUrl}/`, {
    headers: { Cookie: `${APP_CONFIG.LANG_COOKIE_NAME}=en` }
  });
  assert.strictEqual(resIdWithEnCookie.status, 200);
  const htmlId = await resIdWithEnCookie.text();
  assert.ok(htmlId.includes('<html lang="id">'), 'GET / must render lang="id" even when cookie is en');

  const resEnWithIdCookie = await fetchManual(`${baseUrl}/en`, {
    headers: { Cookie: `${APP_CONFIG.LANG_COOKIE_NAME}=id` }
  });
  assert.strictEqual(resEnWithIdCookie.status, 200);
  const htmlEn = await resEnWithIdCookie.text();
  assert.ok(htmlEn.includes('<html lang="en">'), 'GET /en must render lang="en" even when cookie is id');
}

async function verifyAdminNoindexAndIsolation(baseUrl) {
  let superSession;
  let adminSession;
  try {
    superSession = await createTempAdminAndLogin(baseUrl, { role: 'superadmin', emailPrefix: 'seo-smoke-super' });
    adminSession = await createTempAdminAndLogin(baseUrl, { role: 'admin', emailPrefix: 'seo-smoke-admin' });

    const adminRoot = await fetchManual(`${baseUrl}/admin`);
    assert.strictEqual(adminRoot.status, 302, 'GET /admin without session must redirect 302');
    assert.strictEqual(adminRoot.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS);

    const adminLogin = await fetchManual(`${baseUrl}/admin/login`);
    assert.strictEqual(adminLogin.status, 200);
    assert.strictEqual(adminLogin.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS);
    const loginHtml = await adminLogin.text();
    assert.ok(loginHtml.includes('<meta name="robots" content="noindex, nofollow">'));

    const adminSettings = await fetchManual(`${baseUrl}/admin/settings`, {
      headers: { Cookie: superSession.sessionCookie }
    });
    assert.strictEqual(adminSettings.status, 200);
    assert.strictEqual(adminSettings.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS);
    const settingsHtml = await adminSettings.text();
    assert.ok(settingsHtml.includes('<meta name="robots" content="noindex, nofollow">'));
    assert.ok(!settingsHtml.includes('seo_meta_home_title_id'), '/admin/settings must no longer render SEO page meta fields');

    const seoSettings = await fetchManual(`${baseUrl}/admin/seo-settings`, {
      headers: { Cookie: superSession.sessionCookie }
    });
    assert.strictEqual(seoSettings.status, 200);
    assert.strictEqual(seoSettings.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS);
    const seoHtml = await seoSettings.text();
    assert.ok(seoHtml.includes('<meta name="robots" content="noindex, nofollow">'));
    assert.ok(seoHtml.includes('seo_meta_home_title_id'), '/admin/seo-settings must render SEO page meta fields');

    const seoForbidden = await fetchManual(`${baseUrl}/admin/seo-settings`, {
      headers: { Cookie: adminSession.sessionCookie }
    });
    assert.strictEqual(seoForbidden.status, 403, '/admin/seo-settings must reject non-superadmin with 403');
    assert.strictEqual(seoForbidden.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS);

    const enAdmin = await fetchManual(`${baseUrl}/en/admin`);
    assert.strictEqual(enAdmin.status, 404, '/en/admin must not mount admin routes (must return 404)');
    const enSeoAdmin = await fetchManual(`${baseUrl}/en/admin/seo-settings`);
    assert.strictEqual(enSeoAdmin.status, 404, '/en/admin/seo-settings must return 404');
  } finally {
    if (superSession) await superSession.cleanup().catch(() => {});
    if (adminSession) await adminSession.cleanup().catch(() => {});
  }
}

async function verifyRobotsAndSitemap(baseUrl, productSlug, postSlug) {
  const resRobots = await fetchManual(`${baseUrl}/robots.txt`);
  assert.strictEqual(resRobots.status, 200);
  const robotsText = await resRobots.text();
  assert.ok(robotsText.includes('Disallow: /admin'));
  assert.ok(robotsText.includes('Disallow: /admin/*'));
  assert.ok(robotsText.includes(`Sitemap: ${baseUrl}/sitemap.xml`));

  const resSitemap = await fetchManual(`${baseUrl}/sitemap.xml`);
  assert.strictEqual(resSitemap.status, 200);
  const xml = await resSitemap.text();
  assert.ok(!xml.includes('?lang='), 'sitemap.xml must have zero ?lang= parameters');
  assert.ok(!xml.includes('/admin'), 'sitemap.xml must exclude /admin');
  assert.ok(xml.includes(`<loc>${baseUrl}/</loc>`));
  assert.ok(xml.includes(`<loc>${baseUrl}/en</loc>`));
  assert.ok(xml.includes(`<loc>${baseUrl}/products/${productSlug}</loc>`));
  assert.ok(xml.includes(`<loc>${baseUrl}/en/products/${productSlug}</loc>`));
  assert.ok(xml.includes(`<loc>${baseUrl}/news/${postSlug}</loc>`));
  assert.ok(xml.includes(`<loc>${baseUrl}/en/news/${postSlug}</loc>`));
}

async function runSmokeTests() {
  console.log('=== STARTING T-526 SMOKE TESTS (HTTP / REDIRECTS / NOINDEX) ===');
  const { server, baseUrl } = await startServer();

  try {
    const [products, posts] = await Promise.all([
      productModel.findAll({ activeOnly: true, limit: 1, offset: 0 }),
      postModel.findAll({ status: 'published', limit: 1, offset: 0 })
    ]);
    assert.ok(products.length > 0 && products[0].slug, 'Minimal 1 produk aktif dibutuhkan');
    assert.ok(posts.length > 0 && posts[0].slug, 'Minimal 1 berita terbit dibutuhkan');

    const productSlug = products[0].slug;
    const postSlug = posts[0].slug;

    await verifyEnTrailingSlashRedirects(baseUrl);
    console.log('  [PASS] 301 /en/ trailing slash normalization');

    await verifyLegacyLangQueryRedirects(baseUrl, productSlug, postSlug);
    console.log('  [PASS] 301 ?lang=en|id clean URL redirects');

    await verifyLangSwitcherEndpoint(baseUrl);
    console.log('  [PASS] 302 /lang/:code cookie, localization & anti-open-redirect');

    await verifyUrlPrecedenceOverCookie(baseUrl);
    console.log('  [PASS] URL locale wins over euodoo_lang cookie');

    await verifyAdminNoindexAndIsolation(baseUrl);
    console.log('  [PASS] /admin* X-Robots-Tag + meta noindex & /en/admin 404 isolation');

    await verifyRobotsAndSitemap(baseUrl, productSlug, postSlug);
    console.log('  [PASS] /robots.txt & /sitemap.xml bilingual clean paths');

    console.log('=== ALL T-526 SMOKE TESTS PASSED! ===');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await closeSessionStore();
    await pool.end();
  }
}

runSmokeTests().catch((err) => {
  console.error('T-526 Smoke Test FAILED:', err);
  process.exit(1);
});
