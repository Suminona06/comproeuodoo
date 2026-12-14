import assert from 'assert';
import http from 'http';
import bcrypt from 'bcryptjs';
import 'dotenv/config';
import app from '../app.js';
import { pool } from '../config/database.js';
import { closeSessionStore } from '../config/session.js';
import userModel from '../models/userModel.js';
import sessionModel from '../models/sessionModel.js';
import { generateSitemap, invalidateSitemapCache } from '../utils/sitemapGenerator.js';

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

const STATIC_ID_ROUTES = ['/', '/about', '/products', '/news', '/contact'];
const STATIC_EN_ROUTES = ['/en', '/en/about', '/en/products', '/en/news', '/en/contact'];

function assertSitemapStaticLocs(xml, baseUrl) {
  for (const routePath of [...STATIC_ID_ROUTES, ...STATIC_EN_ROUTES]) {
    const expectedLoc = routePath === '/' ? baseUrl : `${baseUrl}${routePath}`;
    assert.ok(xml.includes(`<loc>${expectedLoc}</loc>`), `Sitemap must include <loc>${expectedLoc}</loc>`);
  }
  assert.ok(!xml.includes('?lang='), 'sitemap.xml must never contain ?lang= query parameters');
}

function mergeCookiesFromResponse(res, jar = new Map()) {
  const setCookies = typeof res.headers.getSetCookie === 'function'
    ? res.headers.getSetCookie()
    : [];
  for (const raw of setCookies) {
    const [pair] = raw.split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx > 0) {
      jar.set(pair.slice(0, eqIdx).trim(), pair.slice(eqIdx + 1).trim());
    }
  }
  return jar;
}

function formatCookieHeader(jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

async function loginAdminSessionCookie(baseUrl, email, password) {
  const jar = new Map();
  const getRes = await fetch(`${baseUrl}/admin/login`);
  assert.strictEqual(getRes.status, 200);
  mergeCookiesFromResponse(getRes, jar);
  const csrfToken = jar.get('_csrf_token') || '';
  assert.ok(csrfToken, 'Expected _csrf_token cookie on GET /admin/login');

  const body = new URLSearchParams({ email, password, _csrf: csrfToken }).toString();
  const postRes = await fetch(`${baseUrl}/admin/login`, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: formatCookieHeader(jar)
    },
    body
  });
  assert.strictEqual(postRes.status, 302, `Expected 302 redirect on login for ${email}`);
  assert.strictEqual(postRes.headers.get('location'), '/admin/dashboard');
  mergeCookiesFromResponse(postRes, jar);
  return formatCookieHeader(jar);
}

async function cleanupFr35Users(userIds) {
  for (const uid of userIds) {
    await sessionModel.deleteByUserId(uid).catch(() => {});
    await userModel.delete(uid).catch(() => {});
  }
}

async function assertCsrfGateOnEndpoint(endpointPath) {
  const postNoCsrf = await fetch(`${BASE_URL}${endpointPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'name=Hacker&email=hacker@evil.com&message=attack'
  });
  assert.strictEqual(postNoCsrf.status, 403, `Missing CSRF on ${endpointPath} must be rejected with 403 Forbidden`);

  const postBadCsrf = await fetch(`${BASE_URL}${endpointPath}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: '_csrf=invalid_token_12345&name=Hacker&email=hacker@evil.com&message=attack'
  });
  assert.strictEqual(postBadCsrf.status, 403, `Forged CSRF on ${endpointPath} must be rejected with 403 Forbidden`);
}

async function runModul13Tests() {
  console.log('--- STARTING MODUL 13 (SEO ENGINE, AUDIT & DELIVERY GATE) TESTS ---');

  // ==========================================
  // SECTION 1: robots.txt & Dynamic sitemap.xml
  // ==========================================
  console.log('\n[TEST 1] Testing robots.txt pointer & crawler directives...');
  const resRobots = await fetch(`${BASE_URL}/robots.txt`);
  assert.strictEqual(resRobots.status, 200, 'robots.txt must return HTTP 200');
  assert.ok(resRobots.headers.get('content-type')?.includes('text/plain'), 'Content-type must be text/plain');
  const robotsText = await resRobots.text();
  assert.ok(robotsText.includes('User-agent: *'), 'Must declare User-agent');
  assert.ok(robotsText.includes('Disallow: /admin'), 'Must disallow admin area');
  assert.ok(robotsText.includes('Disallow: /admin/*'), 'Must disallow admin wildcard routes');
  assert.ok(robotsText.includes('Disallow: /api/*'), 'Must disallow api routes');
  assert.ok(robotsText.includes('/sitemap.xml'), 'Must reference sitemap.xml location');
  console.log('  1a. robots.txt structure and crawler directives verified: PASSED');

  console.log('\n[TEST 2] Testing dynamic sitemap.xml generator & hreflang...');
  const resSitemap = await fetch(`${BASE_URL}/sitemap.xml`);
  assert.strictEqual(resSitemap.status, 200, 'sitemap.xml must return HTTP 200');
  assert.ok(resSitemap.headers.get('content-type')?.includes('xml'), 'Content-type must be xml');
  const sitemapXml = await resSitemap.text();
  assert.ok(sitemapXml.includes('<?xml version="1.0" encoding="UTF-8"?>'), 'Must contain XML declaration');
  assert.ok(sitemapXml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'), 'Must have sitemaps namespace');
  assert.ok(sitemapXml.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'), 'Must have xhtml namespace for hreflang');

  // Verify static ID & EN routes in sitemap and ensure zero ?lang= query params
  assertSitemapStaticLocs(sitemapXml, BASE_URL);

  // Verify bilingual alternates
  assert.ok(sitemapXml.includes('hreflang="id"'), 'Must include Indonesian hreflang');
  assert.ok(sitemapXml.includes('hreflang="en"'), 'Must include English hreflang');
  assert.ok(sitemapXml.includes('hreflang="x-default"'), 'Must include x-default hreflang');

  // Verify dynamic products & news in sitemap
  assert.ok(sitemapXml.includes('/products/soft-loop-handle-shopping-bag'), 'Must include published product');
  assert.ok(sitemapXml.includes('/news/mengenal-teknologi-oxium-plastik-biodegradable'), 'Must include published post');
  assert.ok(!sitemapXml.includes('/admin'), 'sitemap.xml must never contain /admin URLs');
  console.log('  2a. sitemap.xml dynamic routes and bilingual alternates verified: PASSED');

  console.log('\n[TEST 3] Testing sitemap cache invalidation & noindex filter...');
  invalidateSitemapCache();
  const directXml = await generateSitemap('https://euodoo.com', { forceRefresh: true });
  assert.ok(directXml.includes('<loc>https://euodoo.com</loc>'), 'Direct generator must format baseUrl correctly');
  assert.ok(directXml.includes('<loc>https://euodoo.com/en</loc>'), 'Direct generator must include EN home');
  assert.ok(directXml.includes('https://euodoo.com/products/'), 'Must prefix dynamic products with domain');
  assert.ok(!directXml.includes('?lang='), 'Direct generated sitemap must never contain ?lang=');
  console.log('  3a. Cache invalidation and domain prefixing verified: PASSED');

  // ==========================================
  // SECTION 2: Security & Header Defense Audit
  // ==========================================
  console.log('\n[TEST 4] Testing Helmet Security Headers...');
  const resSecurity = await fetch(`${BASE_URL}/`);
  const headers = resSecurity.headers;
  assert.strictEqual(headers.get('x-content-type-options'), 'nosniff', 'Must enforce nosniff');
  assert.strictEqual(headers.get('x-frame-options'), 'SAMEORIGIN', 'Must enforce SAMEORIGIN');
  assert.ok(headers.get('content-security-policy'), 'Must have Content-Security-Policy');
  assert.strictEqual(headers.get('origin-agent-cluster'), '?1', 'Must have Origin-Agent-Cluster');
  console.log('  4a. Helmet security headers (CSP, nosniff, SAMEORIGIN) verified: PASSED');

  console.log('\n[TEST 5] Testing CSRF Protection Gate on POST endpoints (/contact & /en/contact)...');
  await assertCsrfGateOnEndpoint('/contact');
  await assertCsrfGateOnEndpoint('/en/contact');
  console.log('  5a. CSRF attack protection gate verified on /contact & /en/contact: PASSED');

  // ==========================================
  // SECTION 3: Performance, WebP & Caching Audit
  // ==========================================
  console.log('\n[TEST 6] Testing Static Asset Caching & Compression...');
  const resStatic = await fetch(`${BASE_URL}/css/tokens.css`);
  assert.strictEqual(resStatic.status, 200, 'Static CSS must return HTTP 200');
  assert.ok(resStatic.headers.get('cache-control')?.includes('max-age'), 'Static assets must have Cache-Control header');

  const resGzip = await fetch(`${BASE_URL}/`, {
    headers: { 'Accept-Encoding': 'gzip, deflate, br' }
  });
  assert.strictEqual(resGzip.status, 200);
  assert.ok(resGzip.headers.get('vary')?.includes('Accept-Encoding'), 'Must send Vary: Accept-Encoding');
  console.log('  6a. Static caching headers and compression negotiation verified: PASSED');

  console.log('\n[TEST 7] Testing Native Lazy-Loading & Media Best Practices in Views...');
  const homeHtml = await (await fetch(`${BASE_URL}/`)).text();
  assert.ok(homeHtml.includes('loading="lazy"'), 'Homepage must contain native loading="lazy" for below-fold images');

  // Verify video banner specification: thin index -> hero-slider -> hero-slide enforces preload="metadata" and poster fallback
  const fs = await import('fs');
  const indexTemplate = fs.readFileSync(new URL('../views/public/index.ejs', import.meta.url), 'utf8');
  const heroSliderTemplate = fs.readFileSync(new URL('../views/partials/home/hero-slider.ejs', import.meta.url), 'utf8');
  const heroSlideTemplate = fs.readFileSync(new URL('../views/partials/home/hero-slide.ejs', import.meta.url), 'utf8');
  assert.ok(indexTemplate.includes('hero-slider'), 'Homepage index template must include hero-slider partial');
  assert.ok(heroSliderTemplate.includes('hero-slide'), 'hero-slider partial must include hero-slide partial');
  assert.ok(heroSlideTemplate.includes('preload="metadata"'), 'Video banners in template must use preload="metadata" for bandwidth efficiency');
  assert.ok(heroSlideTemplate.includes('poster='), 'Video banners in template must provide a poster image');
  if (homeHtml.includes('<video')) {
    assert.ok(homeHtml.includes('preload="metadata"'), 'Rendered video must include preload="metadata"');
    assert.ok(homeHtml.includes('poster='), 'Rendered video must include poster attribute');
  }

  const newsHtml = await (await fetch(`${BASE_URL}/news`)).text();
  assert.ok(newsHtml.includes('loading="lazy"'), 'News listing must apply loading="lazy" on cards');
  console.log('  7a. Native lazy-loading and video metadata preloading verified: PASSED');

  // ==========================================
  // SECTION 4: Structured Data (JSON-LD) Audit
  // ==========================================
  console.log('\n[TEST 8] Testing Schema.org Structured Data (JSON-LD)...');
  // 8a: Organization Schema on Homepage
  assert.ok(homeHtml.includes('"@type": "Organization"') || homeHtml.includes('"@type":"Organization"'), 'Homepage must inject Organization schema');
  assert.ok(/"name"\s*:\s*"PT\.?\s*Euodoo[^"]*"/i.test(homeHtml), 'Organization schema must declare company name');

  // 8b: Article Schema on News Detail
  const newsDetailHtml = await (await fetch(`${BASE_URL}/news/mengenal-teknologi-oxium-plastik-biodegradable`)).text();
  assert.ok(newsDetailHtml.includes('"@type": "Article"'), 'Article detail must inject Article schema');
  assert.ok(newsDetailHtml.includes('"headline":'), 'Article schema must contain headline');
  assert.ok(newsDetailHtml.includes('"datePublished":'), 'Article schema must contain datePublished');
  console.log('  8a. Organization and Article JSON-LD structured data verified: PASSED');

  // ==========================================
  // SECTION 5: Admin Noindex Defense-in-Depth (FR-35)
  // ==========================================
  console.log('\n[TEST 9] Testing FR-35 X-Robots-Tag & Meta Robots across /admin*...');
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const localBase = `http://127.0.0.1:${server.address().port}`;
  try {
    const EXPECTED_X_ROBOTS = 'noindex, nofollow, noarchive, nosnippet';
    const runId = Date.now();
    const tempPassword = 'Fr35AuditPass!2026';
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const createdUserIds = [];

    const superId = await userModel.create({
      name: 'FR35 Super Test',
      email: `fr35-super-${runId}@euodoo.local`,
      password_hash: passwordHash,
      role: 'superadmin'
    });
    createdUserIds.push(superId);

    const editorId = await userModel.create({
      name: 'FR35 Editor Test',
      email: `fr35-editor-${runId}@euodoo.local`,
      password_hash: passwordHash,
      role: 'editor'
    });
    createdUserIds.push(editorId);

    try {
      const superCookie = await loginAdminSessionCookie(localBase, `fr35-super-${runId}@euodoo.local`, tempPassword);
      const editorCookie = await loginAdminSessionCookie(localBase, `fr35-editor-${runId}@euodoo.local`, tempPassword);

      const resAdminRoot = await fetch(`${localBase}/admin`, { redirect: 'manual' });
      assert.strictEqual(resAdminRoot.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS, '/admin redirect must carry X-Robots-Tag');

      const resLogin = await fetch(`${localBase}/admin/login`);
      assert.strictEqual(resLogin.status, 200);
      assert.strictEqual(resLogin.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS, '/admin/login must carry X-Robots-Tag');
      const loginHtml = await resLogin.text();
      assert.ok(loginHtml.includes('<meta name="robots" content="noindex, nofollow">'), '/admin/login must contain meta robots noindex');

      const resCsrfFail = await fetch(`${localBase}/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'email=a@b.c&password=x'
      });
      assert.strictEqual(resCsrfFail.status, 403);
      assert.strictEqual(resCsrfFail.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS, 'POST /admin/login CSRF 403 must carry X-Robots-Tag');
      const csrfHtml = await resCsrfFail.text();
      assert.ok(csrfHtml.includes('<meta name="robots" content="noindex, nofollow">'), 'CSRF 403 HTML must include meta robots noindex');

      const resDash = await fetch(`${localBase}/admin/dashboard`, {
        headers: { Cookie: superCookie }
      });
      assert.strictEqual(resDash.status, 200);
      assert.strictEqual(resDash.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS, '/admin/dashboard must carry X-Robots-Tag');
      const dashHtml = await resDash.text();
      assert.ok(dashHtml.includes('<meta name="robots" content="noindex, nofollow">'), 'Admin dashboard must include meta robots noindex');

      const resForbidden = await fetch(`${localBase}/admin/users`, {
        headers: { Cookie: editorCookie }
      });
      assert.strictEqual(resForbidden.status, 403);
      assert.strictEqual(resForbidden.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS, '/admin/users 403 must carry X-Robots-Tag');
      const html403 = await resForbidden.text();
      assert.ok(html403.includes('<meta name="robots" content="noindex, nofollow">'), 'Admin 403 page must include meta robots noindex');

      const resJsonApi = await fetch(`${localBase}/admin/api/media`, {
        headers: { Cookie: superCookie, Accept: 'application/json' }
      });
      assert.strictEqual(resJsonApi.status, 200);
      assert.strictEqual(resJsonApi.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS, '/admin/api/media JSON must carry X-Robots-Tag');

      const resCsv = await fetch(`${localBase}/admin/inquiries/export`, {
        headers: { Cookie: superCookie }
      });
      assert.strictEqual(resCsv.status, 200);
      assert.strictEqual(resCsv.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS, '/admin/inquiries/export CSV must carry X-Robots-Tag');

      const resAdmin404 = await fetch(`${localBase}/admin/nonexistent-route-fr35`);
      assert.strictEqual(resAdmin404.status, 404);
      assert.strictEqual(resAdmin404.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS, '/admin/* 404 must carry X-Robots-Tag');
      const html404 = await resAdmin404.text();
      assert.ok(html404.includes('<meta name="robots" content="noindex, nofollow">'), '/admin/* 404 HTML must have meta robots noindex');

      const resPublic = await fetch(`${localBase}/`);
      assert.strictEqual(resPublic.headers.get('x-robots-tag'), null, 'Public homepage must NOT carry X-Robots-Tag');
      console.log('  9a. All /admin* endpoints (HTML, 403, CSRF, 404, JSON, CSV) enforce noindex: PASSED');
    } finally {
      await cleanupFr35Users(createdUserIds);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await closeSessionStore();
    await pool.end();
  }

  console.log('\n--- ALL MODUL 13 TESTS PASSED SUCCESSFULLY! ---');
  process.exit(0);
}

runModul13Tests().catch(err => {
  console.error('\nFAILED MODUL 13 TEST:', err);
  process.exit(1);
});
