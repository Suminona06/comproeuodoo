import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import express from 'express';
import cookieParser from 'cookie-parser';
import {
  isBypassLocalePath,
  detectLangFromPath,
  stripLocalePrefix,
  localizePath,
  buildLocaleSwitchUrls,
  buildAlternateUrls
} from '../utils/localeUrl.js';
import { i18nMiddleware } from '../middleware/i18nMiddleware.js';

describe('T-510: utils/localeUrl.js helpers', () => {
  it('isBypassLocalePath detects admin, api, static assets, seo endpoints, lang switcher, and leads', () => {
    const bypassPaths = [
      '/admin',
      '/admin/',
      '/admin/login',
      '/admin/settings?tab=seo',
      '/api/health',
      '/uploads/products/bag.webp',
      '/css/layout.css',
      '/js/main.js',
      '/images/logo.webp',
      '/vendor/swiper.js',
      '/tinymce/tinymce.min.js',
      '/robots.txt',
      '/sitemap.xml',
      '/lang/en',
      '/lang/id',
      '/leads'
    ];
    for (const p of bypassPaths) {
      assert.equal(isBypassLocalePath(p), true, `Expected bypass=true for ${p}`);
    }

    const publicPaths = [
      '/',
      '/en',
      '/en/',
      '/products',
      '/en/products',
      '/about',
      '/capabilities',
      '/news/artikel-1',
      '/contact',
      '/admin-info',
      '/en/admin',
      '//evil.com/admin'
    ];
    for (const p of publicPaths) {
      assert.equal(isBypassLocalePath(p), false, `Expected bypass=false for ${p}`);
    }
  });

  it('detectLangFromPath returns en for /en or /en/* (case-insensitive first segment) and id otherwise', () => {
    assert.equal(detectLangFromPath('/en'), 'en');
    assert.equal(detectLangFromPath('/en/'), 'en');
    assert.equal(detectLangFromPath('/EN'), 'en');
    assert.equal(detectLangFromPath('/En/products'), 'en');
    assert.equal(detectLangFromPath('/en/news/slug?page=2'), 'en');

    assert.equal(detectLangFromPath('/'), 'id');
    assert.equal(detectLangFromPath('/products'), 'id');
    assert.equal(detectLangFromPath('/english'), 'id');
    assert.equal(detectLangFromPath('/english/courses'), 'id');
    assert.equal(detectLangFromPath(''), 'id');
    assert.equal(detectLangFromPath(null), 'id');
    assert.equal(detectLangFromPath('//en'), 'id');
  });

  it('stripLocalePrefix removes /en prefix and trailing slash except root', () => {
    assert.equal(stripLocalePrefix('/en'), '/');
    assert.equal(stripLocalePrefix('/en/'), '/');
    assert.equal(stripLocalePrefix('/EN/'), '/');
    assert.equal(stripLocalePrefix('/en/products'), '/products');
    assert.equal(stripLocalePrefix('/en/products/'), '/products');
    assert.equal(stripLocalePrefix('/products/'), '/products');
    assert.equal(stripLocalePrefix('/'), '/');
    assert.equal(stripLocalePrefix('/english'), '/english');
    assert.equal(stripLocalePrefix('/en/news/post-1/'), '/news/post-1');
  });

  it('localizePath formats internal public URLs and preserves external, anchor, protocol-relative, and bypass URLs', () => {
    assert.equal(localizePath('/', 'en'), '/en');
    assert.equal(localizePath('/', 'id'), '/');
    assert.equal(localizePath('/en', 'id'), '/');
    assert.equal(localizePath('/en/', 'en'), '/en');
    assert.equal(localizePath('/en/', 'id'), '/');
    assert.equal(localizePath('/products?category=hdpe#top', 'en'), '/en/products?category=hdpe#top');
    assert.equal(localizePath('/products?category=hdpe#top', 'id'), '/products?category=hdpe#top');
    assert.equal(localizePath('/en/products?category=hdpe', 'id'), '/products?category=hdpe');
    assert.equal(localizePath('/en/products/', 'en'), '/en/products');

    const preservedUrls = [
      'https://wa.me/628123456789',
      'http://example.com/test',
      'mailto:sales@euodoo.co.id',
      'tel:+62226012519',
      '#contact-form',
      '//evil.com/phish',
      '/\\evil.com',
      '/admin/settings',
      '/uploads/hero.webp',
      '/css/tokens.css',
      '/js/main.js',
      '/images/logo.webp',
      '/robots.txt',
      '/sitemap.xml',
      '/lang/en',
      '/leads'
    ];
    for (const url of preservedUrls) {
      assert.equal(localizePath(url, 'en'), url, `Expected unchanged URL for EN: ${url}`);
      assert.equal(localizePath(url, 'id'), url, `Expected unchanged URL for ID: ${url}`);
    }
  });

  it('buildLocaleSwitchUrls creates clean { id, en } URLs without ?lang and blocks open redirects', () => {
    assert.deepEqual(buildLocaleSwitchUrls('/products?category=hdpe&lang=en&sort=newest'), {
      id: '/products?category=hdpe&sort=newest',
      en: '/en/products?category=hdpe&sort=newest'
    });
    assert.deepEqual(buildLocaleSwitchUrls('/en/products?sort=newest'), {
      id: '/products?sort=newest',
      en: '/en/products?sort=newest'
    });
    assert.deepEqual(buildLocaleSwitchUrls('/'), { id: '/', en: '/en' });
    assert.deepEqual(buildLocaleSwitchUrls('/en/'), { id: '/', en: '/en' });
    assert.deepEqual(buildLocaleSwitchUrls('/en/about?tab=2#timeline'), {
      id: '/about?tab=2#timeline',
      en: '/en/about?tab=2#timeline'
    });
    assert.deepEqual(buildLocaleSwitchUrls('//evil.com?lang=en'), { id: '/', en: '/en' });
  });

  it('buildAlternateUrls returns clean { id, en, xDefault } URLs without query params', () => {
    assert.deepEqual(buildAlternateUrls('https://euodoo.co.id', '/'), {
      id: 'https://euodoo.co.id',
      en: 'https://euodoo.co.id/en',
      xDefault: 'https://euodoo.co.id'
    });
    assert.deepEqual(buildAlternateUrls('https://euodoo.co.id/', '/en/products'), {
      id: 'https://euodoo.co.id/products',
      en: 'https://euodoo.co.id/en/products',
      xDefault: 'https://euodoo.co.id/products'
    });
    assert.deepEqual(buildAlternateUrls('https://staging.euodoo.co.id', '/news/eco-bag'), {
      id: 'https://staging.euodoo.co.id/news/eco-bag',
      en: 'https://staging.euodoo.co.id/en/news/eco-bag',
      xDefault: 'https://staging.euodoo.co.id/news/eco-bag'
    });
  });
});

describe('T-510: middleware/i18nMiddleware.js', () => {
  let server;
  let baseUrl;

  before(async () => {
    const app = express();
    app.use(cookieParser());
    app.use(i18nMiddleware);
    app.all('*', (req, res) => {
      res.json({
        reqLang: req.lang,
        reqCanonicalPath: req.canonicalPath,
        currentLang: res.locals.currentLang,
        otherLang: res.locals.otherLang,
        canonicalPath: res.locals.canonicalPath,
        localizedHome: res.locals.localePath('/'),
        localizedProducts: res.locals.localePath('/products?category=hdpe'),
        localizedExternal: res.locals.localePath('https://euodoo.co.id'),
        langSwitchUrls: res.locals.langSwitchUrls
      });
    });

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
  });

  it('gives URL priority over stale cookie on public routes and injects expected locals', async () => {
    const resId = await fetch(`${baseUrl}/`, { headers: { Cookie: 'euodoo_lang=en' } });
    assert.equal(resId.status, 200);
    const idPayload = await resId.json();
    assert.equal(idPayload.reqLang, 'id');
    assert.equal(idPayload.currentLang, 'id');
    assert.equal(idPayload.otherLang, 'en');
    assert.equal(idPayload.reqCanonicalPath, '/');
    assert.equal(idPayload.canonicalPath, '/');
    assert.equal(idPayload.localizedHome, '/');
    assert.equal(idPayload.localizedProducts, '/products?category=hdpe');
    assert.equal(idPayload.localizedExternal, 'https://euodoo.co.id');
    assert.deepEqual(idPayload.langSwitchUrls, { id: '/', en: '/en' });

    const resEn = await fetch(`${baseUrl}/en/products`, { headers: { Cookie: 'euodoo_lang=id' } });
    assert.equal(resEn.status, 200);
    const enPayload = await resEn.json();
    assert.equal(enPayload.reqLang, 'en');
    assert.equal(enPayload.currentLang, 'en');
    assert.equal(enPayload.otherLang, 'id');
    assert.equal(enPayload.reqCanonicalPath, '/products');
    assert.equal(enPayload.canonicalPath, '/products');
    assert.equal(enPayload.localizedHome, '/en');
    assert.equal(enPayload.localizedProducts, '/en/products?category=hdpe');
    assert.deepEqual(enPayload.langSwitchUrls, { id: '/products', en: '/en/products' });
  });

  it('redirects 301 for GET and HEAD requests with ?lang=en|id while preserving other query params', async () => {
    const r1 = await fetch(`${baseUrl}/products?lang=en&sort=newest`, { redirect: 'manual' });
    assert.equal(r1.status, 301);
    assert.equal(r1.headers.get('location'), '/en/products?sort=newest');

    const r2 = await fetch(`${baseUrl}/en/products?lang=id`, { redirect: 'manual' });
    assert.equal(r2.status, 301);
    assert.equal(r2.headers.get('location'), '/products');

    const r3 = await fetch(`${baseUrl}/?lang=en`, { redirect: 'manual' });
    assert.equal(r3.status, 301);
    assert.equal(r3.headers.get('location'), '/en');

    const r4 = await fetch(`${baseUrl}/en/?lang=id`, { redirect: 'manual' });
    assert.equal(r4.status, 301);
    assert.equal(r4.headers.get('location'), '/');

    const rHead = await fetch(`${baseUrl}/products?lang=en`, { method: 'HEAD', redirect: 'manual' });
    assert.equal(rHead.status, 301);
    assert.equal(rHead.headers.get('location'), '/en/products');

    const rInvalid = await fetch(`${baseUrl}/products?lang=fr`, { redirect: 'manual' });
    assert.equal(rInvalid.status, 200);
    const invalidPayload = await rInvalid.json();
    assert.equal(invalidPayload.currentLang, 'id');
  });

  it('preserves existing cookie/query behavior on /admin/* without redirecting', async () => {
    const rQuery = await fetch(`${baseUrl}/admin/settings?lang=en`, { redirect: 'manual' });
    assert.equal(rQuery.status, 200);
    const queryPayload = await rQuery.json();
    assert.equal(queryPayload.currentLang, 'en');
    assert.ok((rQuery.headers.get('set-cookie') || '').includes('euodoo_lang=en'));

    const rCookie = await fetch(`${baseUrl}/admin/products`, {
      redirect: 'manual',
      headers: { Cookie: 'euodoo_lang=en' }
    });
    assert.equal(rCookie.status, 200);
    const cookiePayload = await rCookie.json();
    assert.equal(cookiePayload.currentLang, 'en');

    const rDefault = await fetch(`${baseUrl}/admin/products`, { redirect: 'manual' });
    assert.equal(rDefault.status, 200);
    const defaultPayload = await rDefault.json();
    assert.equal(defaultPayload.currentLang, 'id');
  });
});
