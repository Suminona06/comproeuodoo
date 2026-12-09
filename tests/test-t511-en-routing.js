import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import app from '../app.js';
import { pool } from '../config/database.js';

describe('T-511: /en route mounting, /lang/:code redirect, and app.js guards', () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  });

  it('serves /en and normalizes /en/ with 301 redirect to /en', async () => {
    const resHome = await fetch(`${baseUrl}/en`, { redirect: 'manual' });
    assert.equal(resHome.status, 200);
    const html = await resHome.text();
    assert.ok(html.includes('lang="en"'), 'Expected English HTML lang attribute on /en');

    const resTrailing = await fetch(`${baseUrl}/en/`, { redirect: 'manual' });
    assert.equal(resTrailing.status, 301);
    assert.equal(resTrailing.headers.get('location'), '/en');

    const resTrailingQuery = await fetch(`${baseUrl}/en/?utm_source=test`, { redirect: 'manual' });
    assert.equal(resTrailingQuery.status, 301);
    assert.equal(resTrailingQuery.headers.get('location'), '/en?utm_source=test');
  });

  it('serves all English public subpages (/en/about, /en/products, /en/news, /en/contact) and returns 404 for removed capabilities routes', async () => {
    const routes = ['/en/about', '/en/products', '/en/news', '/en/contact'];
    for (const route of routes) {
      const res = await fetch(`${baseUrl}${route}`, { redirect: 'manual' });
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
      const html = await res.text();
      assert.ok(html.includes('lang="en"'), `Expected lang="en" on ${route}`);
    }

    for (const removedRoute of ['/capabilities', '/en/capabilities']) {
      const res404 = await fetch(`${baseUrl}${removedRoute}`, { redirect: 'manual' });
      assert.equal(res404.status, 404, `Expected 404 for removed route ${removedRoute}`);
    }
  });

  it('handles /lang/:code with 302 localized redirect, Cache-Control: no-store, and open-redirect protection', async () => {
    const toEn = await fetch(`${baseUrl}/lang/en`, {
      redirect: 'manual',
      headers: { Referrer: `${baseUrl}/products?page=2` }
    });
    assert.equal(toEn.status, 302);
    assert.equal(toEn.headers.get('location'), '/en/products?page=2');
    assert.equal(toEn.headers.get('cache-control'), 'no-store');
    assert.ok((toEn.headers.get('set-cookie') || '').includes('euodoo_lang=en'));

    const toIdAbout = await fetch(`${baseUrl}/lang/id`, {
      redirect: 'manual',
      headers: { Referrer: `${baseUrl}/en/about` }
    });
    assert.equal(toIdAbout.status, 302);
    assert.equal(toIdAbout.headers.get('location'), '/about');
    assert.equal(toIdAbout.headers.get('cache-control'), 'no-store');
    assert.ok((toIdAbout.headers.get('set-cookie') || '').includes('euodoo_lang=id'));

    const toIdProducts = await fetch(`${baseUrl}/lang/id`, {
      redirect: 'manual',
      headers: { Referrer: `${baseUrl}/en/products?page=2` }
    });
    assert.equal(toIdProducts.status, 302);
    assert.equal(toIdProducts.headers.get('location'), '/products?page=2');

    const evilRedirect = await fetch(`${baseUrl}/lang/en`, {
      redirect: 'manual',
      headers: { Referrer: 'https://evil.com/phish' }
    });
    assert.equal(evilRedirect.status, 302);
    assert.equal(evilRedirect.headers.get('location'), '/en');

    const protoRelRedirect = await fetch(`${baseUrl}/lang/en`, {
      redirect: 'manual',
      headers: { Referrer: '//evil.com' }
    });
    assert.equal(protoRelRedirect.status, 302);
    assert.equal(protoRelRedirect.headers.get('location'), '/en');
  });

  it('serves /robots.txt and /sitemap.xml only on root and returns 404 under /en', async () => {
    const robotsRoot = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robotsRoot.status, 200);

    const sitemapRoot = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemapRoot.status, 200);

    const robotsEn = await fetch(`${baseUrl}/en/robots.txt`);
    assert.equal(robotsEn.status, 404);

    const sitemapEn = await fetch(`${baseUrl}/en/sitemap.xml`);
    assert.equal(sitemapEn.status, 404);
  });

  it('enforces CSRF protection on POST /en/contact and POST /en/leads', async () => {
    const resContact = await fetch(`${baseUrl}/en/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ name: 'Test' })
    });
    assert.equal(resContact.status, 403);

    const resLeads = await fetch(`${baseUrl}/en/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ name: 'Test' })
    });
    assert.equal(resLeads.status, 403);
  });

  it('keeps /admin noindex isolated and returns 404 for /en/admin*', async () => {
    const resAdminLogin = await fetch(`${baseUrl}/admin/login`, { redirect: 'manual' });
    assert.equal(resAdminLogin.status, 200);
    assert.equal(resAdminLogin.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive, nosnippet');

    const resAdminRoot = await fetch(`${baseUrl}/admin`, { redirect: 'manual' });
    assert.equal(resAdminRoot.status, 302);
    assert.equal(resAdminRoot.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive, nosnippet');

    const resEnAdmin = await fetch(`${baseUrl}/en/admin`, { redirect: 'manual' });
    assert.equal(resEnAdmin.status, 404);

    const resEnAdminLogin = await fetch(`${baseUrl}/en/admin/login`, { redirect: 'manual' });
    assert.equal(resEnAdminLogin.status, 404);
  });
});
