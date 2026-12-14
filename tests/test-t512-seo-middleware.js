import assert from 'node:assert/strict';
import { describe, it, beforeEach, afterEach } from 'node:test';
import {
  SEO_META_TITLE_MAX_LEN,
  SEO_META_DESC_MAX_LEN,
  SEO_OG_IMAGE_MAX_LEN,
  SEO_PAGE_SLOTS,
  isAllowedSeoOgImageUrl,
  resolveSeoPageSlot,
  resolvePageSeoMeta
} from '../utils/pageSeoMeta.js';
import { seoMiddleware } from '../middleware/seoMiddleware.js';

function parseAllJsonLdSchemas(seo) {
  const html = seo.renderJsonLd();
  const matches = [...html.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)];
  return matches.map((m) => JSON.parse(m[1]));
}

function runSeoMiddleware({ originalUrl, lang, canonicalPath, cookies = {}, settings = {} }) {
  const req = {
    originalUrl,
    lang,
    canonicalPath,
    cookies,
    protocol: 'https',
    headers: {},
    get: () => 'euodoo.co.id'
  };
  const res = { locals: { settings, currentLang: lang, canonicalPath } };
  let nextCalled = false;
  seoMiddleware(req, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true, 'seoMiddleware must call next()');
  return res.locals.seo;
}

describe('T-512: utils/pageSeoMeta.js constants, slot registry, and validators', () => {
  it('exports exact length constants and 5 SEO page slots with 45 setting keys', () => {
    assert.equal(SEO_META_TITLE_MAX_LEN, 70);
    assert.equal(SEO_META_DESC_MAX_LEN, 160);
    assert.equal(SEO_OG_IMAGE_MAX_LEN, 255);
    assert.equal(SEO_PAGE_SLOTS.length, 5);

    const expected = [
      ['home', '/'],
      ['products', '/products'],
      ['about', '/about'],
      ['news', '/news'],
      ['contact', '/contact']
    ];
    assert.deepEqual(
      SEO_PAGE_SLOTS.map((item) => [item.slot, item.path]),
      expected
    );

    const allKeys = SEO_PAGE_SLOTS.flatMap((item) => Object.values(item.keys));
    assert.equal(allKeys.length, 45);
    for (const item of SEO_PAGE_SLOTS) {
      assert.deepEqual(item.keys, {
        title_id: `seo_meta_${item.slot}_title_id`,
        title_en: `seo_meta_${item.slot}_title_en`,
        desc_id: `seo_meta_${item.slot}_desc_id`,
        desc_en: `seo_meta_${item.slot}_desc_en`,
        og_image: `seo_meta_${item.slot}_og_image`,
        focus_kw_id: `seo_meta_${item.slot}_focus_kw_id`,
        focus_kw_en: `seo_meta_${item.slot}_focus_kw_en`,
        secondary_kw_id: `seo_meta_${item.slot}_secondary_kw_id`,
        secondary_kw_en: `seo_meta_${item.slot}_secondary_kw_en`
      });
    }
  });

  it('validates OG Image URLs against whitelist and rejects dangerous inputs', () => {
    const allowed = [
      '',
      '/uploads/settings/og-home.webp',
      '/uploads/media/banner-1200x630.jpg',
      '/images/hero-factory-precision.webp',
      '/images/og-cover.jpeg',
      '/uploads/cover.png',
      '/uploads/modern.avif',
      'https://cdn.euodoo.co.id/assets/og-home.webp'
    ];
    for (const url of allowed) {
      assert.equal(isAllowedSeoOgImageUrl(url), true, `Expected allowed OG URL: ${url}`);
    }

    const rejected = [
      null,
      123,
      'javascript:alert(1)',
      'data:image/png;base64,iVBORw0KGgo=',
      'http://euodoo.co.id/uploads/og.webp',
      '/uploads/../etc/passwd.png',
      '/uploads//double-slash.webp',
      '/uploads\\backslash.webp',
      '/uploads/vector.svg',
      '/admin/secret.png',
      'uploads/no-leading-slash.webp',
      '/uploads/with space.webp',
      `/uploads/${'a'.repeat(250)}.webp`,
      'https://cdn.example.com/<script>.png'
    ];
    for (const url of rejected) {
      assert.equal(isAllowedSeoOgImageUrl(url), false, `Expected rejected OG URL: ${String(url)}`);
    }
  });

  it('resolves exact 5 public page slots and returns null for detail/admin/unknown paths', () => {
    assert.equal(resolveSeoPageSlot('/'), 'home');
    assert.equal(resolveSeoPageSlot('/en'), 'home');
    assert.equal(resolveSeoPageSlot('/en/'), 'home');
    assert.equal(resolveSeoPageSlot('/products'), 'products');
    assert.equal(resolveSeoPageSlot('/en/products'), 'products');
    assert.equal(resolveSeoPageSlot('/about'), 'about');
    assert.equal(resolveSeoPageSlot('/news'), 'news');
    assert.equal(resolveSeoPageSlot('/contact'), 'contact');

    assert.equal(resolveSeoPageSlot('/capabilities'), null);
    assert.equal(resolveSeoPageSlot('/en/capabilities'), null);

    assert.equal(resolveSeoPageSlot('/products/soft-loop-bag'), null);
    assert.equal(resolveSeoPageSlot('/en/products/soft-loop-bag'), null);
    assert.equal(resolveSeoPageSlot('/news/oxium-technology'), null);
    assert.equal(resolveSeoPageSlot('/en/news/oxium-technology'), null);
    assert.equal(resolveSeoPageSlot('/admin'), null);
    assert.equal(resolveSeoPageSlot('/admin/settings'), null);
    assert.equal(resolveSeoPageSlot('//evil.com'), null);
    assert.equal(resolveSeoPageSlot(''), null);
    assert.equal(resolveSeoPageSlot(null), null);
  });

  it('resolvePageSeoMeta strips HTML, trims values, resolves absolute OG image URL, and isolates detail pages', () => {
    const settings = {
      seo_meta_products_title_id: '  <b>Katalog Produk</b> Euodoo  ',
      seo_meta_products_title_en: '  Euodoo <i>Product</i> Catalog  ',
      seo_meta_products_desc_id: '  <p>Daftar kemasan industri</p>  ',
      seo_meta_products_desc_en: '  <span>Industrial packaging catalog</span>  ',
      seo_meta_products_og_image: '/uploads/settings/og-products.webp'
    };

    const idMeta = resolvePageSeoMeta('/products', 'id', settings, 'https://euodoo.co.id/');
    assert.deepEqual(idMeta, {
      slot: 'products',
      customTitle: 'Katalog Produk Euodoo',
      customDescription: 'Daftar kemasan industri',
      customOgImage: 'https://euodoo.co.id/uploads/settings/og-products.webp'
    });

    const enMeta = resolvePageSeoMeta('/products', 'en', {
      ...settings,
      seo_meta_products_og_image: 'https://cdn.euodoo.co.id/og/products.png'
    }, 'https://euodoo.co.id');
    assert.deepEqual(enMeta, {
      slot: 'products',
      customTitle: 'Euodoo Product Catalog',
      customDescription: 'Industrial packaging catalog',
      customOgImage: 'https://cdn.euodoo.co.id/og/products.png'
    });

    const detailMeta = resolvePageSeoMeta('/products/hdpe-bag', 'en', settings, 'https://euodoo.co.id');
    assert.deepEqual(detailMeta, {
      slot: null,
      customTitle: '',
      customDescription: '',
      customOgImage: ''
    });

    const unsafeOgMeta = resolvePageSeoMeta('/products', 'id', {
      seo_meta_products_og_image: 'javascript:alert(1)'
    }, 'https://euodoo.co.id');
    assert.equal(unsafeOgMeta.customOgImage, '');
  });
});

describe('T-512: middleware/seoMiddleware.js Fix A.1 & 5-page custom meta injection', () => {
  let prevBaseUrl;

  beforeEach(() => {
    prevBaseUrl = process.env.APP_BASE_URL;
    process.env.APP_BASE_URL = 'https://euodoo.co.id';
  });

  afterEach(() => {
    if (prevBaseUrl === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prevBaseUrl;
  });

  it('reads language from req.lang instead of req.cookies and avoids ?lang= in alternateUrls', () => {
    const enSeo = runSeoMiddleware({
      originalUrl: '/en/products?sort=newest',
      lang: 'en',
      canonicalPath: '/products',
      cookies: { euodoo_lang: 'id' }
    });
    assert.equal(enSeo.currentLang, 'en');
    assert.equal(enSeo.canonicalUrl, 'https://euodoo.co.id/en/products');
    assert.deepEqual(enSeo.alternateUrls, {
      id: 'https://euodoo.co.id/products',
      en: 'https://euodoo.co.id/en/products',
      xDefault: 'https://euodoo.co.id/products'
    });
    assert.equal(JSON.stringify(enSeo.alternateUrls).includes('?lang='), false);

    const idSeo = runSeoMiddleware({
      originalUrl: '/about',
      lang: 'id',
      canonicalPath: '/about',
      cookies: { euodoo_lang: 'en' }
    });
    assert.equal(idSeo.currentLang, 'id');
    assert.equal(idSeo.canonicalUrl, 'https://euodoo.co.id/about');

    const noReqLangSeo = runSeoMiddleware({
      originalUrl: '/',
      cookies: { euodoo_lang: 'en' }
    });
    assert.equal(noReqLangSeo.currentLang, 'id', 'Must ignore req.cookies when req.lang is absent');
  });

  it('injects language-aware Organization + WebSite JSON-LD on / & /en, static schemas on 4 static pages, and none on detail routes', () => {
    const settings = {
      company_name: 'PT Euodoo Plastic',
      site_logo_header: '/uploads/settings/logo-header.webp',
      footer_desc_id: 'Produsen plastik biodegradable Indonesia.',
      footer_desc_en: 'Indonesian biodegradable plastic manufacturer.'
    };

    const idHomeSeo = runSeoMiddleware({
      originalUrl: '/',
      lang: 'id',
      canonicalPath: '/',
      settings
    });
    assert.equal(idHomeSeo.canonicalUrl, 'https://euodoo.co.id');
    const idHomeSchemas = parseAllJsonLdSchemas(idHomeSeo);
    assert.deepEqual(idHomeSchemas.map((s) => s['@type']), ['Organization', 'WebSite']);
    const [idOrg, idWebSite] = idHomeSchemas;
    assert.equal(idOrg.url, 'https://euodoo.co.id');
    assert.equal(idOrg.logo, 'https://euodoo.co.id/uploads/settings/logo-header.webp');
    assert.equal(idOrg.description, 'Produsen plastik biodegradable Indonesia.');
    assert.equal(idWebSite.url, 'https://euodoo.co.id');
    assert.equal(idWebSite.inLanguage, 'id-ID');
    assert.equal(idWebSite.description, 'Produsen plastik biodegradable Indonesia.');
    assert.equal(idWebSite.publisher.logo.url, 'https://euodoo.co.id/uploads/settings/logo-header.webp');

    const enHomeSeo = runSeoMiddleware({
      originalUrl: '/en',
      lang: 'en',
      canonicalPath: '/',
      settings
    });
    assert.equal(enHomeSeo.canonicalUrl, 'https://euodoo.co.id/en');
    const enHomeSchemas = parseAllJsonLdSchemas(enHomeSeo);
    assert.deepEqual(enHomeSchemas.map((s) => s['@type']), ['Organization', 'WebSite']);
    const [enOrg, enWebSite] = enHomeSchemas;
    assert.equal(enOrg.url, 'https://euodoo.co.id/en');
    assert.equal(enOrg.description, 'Indonesian biodegradable plastic manufacturer.');
    assert.equal(enWebSite.url, 'https://euodoo.co.id/en');
    assert.equal(enWebSite.inLanguage, 'en-US');
    assert.equal(enWebSite.description, 'Indonesian biodegradable plastic manufacturer.');

    const staticCases = [
      ['/about', 'AboutPage'],
      ['/products', 'CollectionPage'],
      ['/news', 'CollectionPage'],
      ['/contact', 'ContactPage']
    ];
    for (const [routePath, expectedType] of staticCases) {
      const idStaticSeo = runSeoMiddleware({
        originalUrl: routePath,
        lang: 'id',
        canonicalPath: routePath,
        settings
      });
      const idSchemas = parseAllJsonLdSchemas(idStaticSeo);
      assert.equal(idSchemas.length, 1);
      assert.equal(idSchemas[0]['@type'], expectedType);
      assert.equal(idSchemas[0].url, `https://euodoo.co.id${routePath}`);
      assert.equal(idSchemas[0].inLanguage, 'id-ID');
      assert.equal(idSchemas[0].isPartOf['@type'], 'WebSite');
      assert.equal(idSchemas[0].isPartOf.url, 'https://euodoo.co.id');

      const enStaticSeo = runSeoMiddleware({
        originalUrl: `/en${routePath}`,
        lang: 'en',
        canonicalPath: routePath,
        settings
      });
      const enSchemas = parseAllJsonLdSchemas(enStaticSeo);
      assert.equal(enSchemas.length, 1);
      assert.equal(enSchemas[0]['@type'], expectedType);
      assert.equal(enSchemas[0].url, `https://euodoo.co.id/en${routePath}`);
      assert.equal(enSchemas[0].inLanguage, 'en-US');
      assert.equal(enSchemas[0].isPartOf.url, 'https://euodoo.co.id/en');
    }

    const detailSeo = runSeoMiddleware({
      originalUrl: '/en/products/hdpe-bag',
      lang: 'en',
      canonicalPath: '/products/hdpe-bag',
      settings
    });
    assert.equal(detailSeo.renderJsonLd(), '');
    assert.equal(detailSeo.companyName, 'PT Euodoo Plastic');
    assert.equal(detailSeo.orgLogoUrl, 'https://euodoo.co.id/uploads/settings/logo-header.webp');
    assert.equal(typeof detailSeo.buildBreadcrumbSchema, 'function');
  });

  it('applies custom title verbatim (no auto-append), description, and absolute ogImage across all 5 pages', () => {
    for (const { slot, path } of SEO_PAGE_SLOTS) {
      const settings = {
        [`seo_meta_${slot}_title_id`]: `Judul Kustom ${slot}`,
        [`seo_meta_${slot}_title_en`]: `Custom Title ${slot}`,
        [`seo_meta_${slot}_desc_id`]: `Deskripsi kustom ${slot}`,
        [`seo_meta_${slot}_desc_en`]: `Custom description ${slot}`,
        [`seo_meta_${slot}_og_image`]: `/uploads/settings/og-${slot}.webp`
      };

      const idSeo = runSeoMiddleware({
        originalUrl: path,
        lang: 'id',
        canonicalPath: path,
        settings
      });
      assert.equal(idSeo.title, `Judul Kustom ${slot}`);
      assert.equal(idSeo.ogTitle, `Judul Kustom ${slot}`);
      assert.equal(idSeo.title.includes('| PT Euodoo Plastic'), false);
      assert.equal(idSeo.description, `Deskripsi kustom ${slot}`);
      assert.equal(idSeo.ogDescription, `Deskripsi kustom ${slot}`);
      assert.equal(idSeo.ogImage, `https://euodoo.co.id/uploads/settings/og-${slot}.webp`);

      const enUrl = path === '/' ? '/en' : `/en${path}`;
      const enSeo = runSeoMiddleware({
        originalUrl: enUrl,
        lang: 'en',
        canonicalPath: path,
        settings
      });
      assert.equal(enSeo.title, `Custom Title ${slot}`);
      assert.equal(enSeo.ogTitle, `Custom Title ${slot}`);
      assert.equal(enSeo.description, `Custom description ${slot}`);
      assert.equal(enSeo.ogDescription, `Custom description ${slot}`);
      assert.equal(enSeo.ogImage, `https://euodoo.co.id/uploads/settings/og-${slot}.webp`);
    }
  });

  it('falls back cleanly when settings are empty and isolates /products/:slug and /news/:slug', () => {
    const settings = {
      seo_meta_products_title_en: 'Products Listing Custom',
      seo_meta_products_desc_en: 'Products Listing Desc',
      seo_meta_products_og_image: '/uploads/settings/og-products.webp',
      seo_meta_news_title_id: 'Berita Listing Kustom',
      seo_meta_news_desc_id: 'Berita Listing Desc',
      seo_meta_news_og_image: '/uploads/settings/og-news.webp'
    };

    const emptyAboutSeo = runSeoMiddleware({
      originalUrl: '/about',
      lang: 'id',
      canonicalPath: '/about',
      settings: {}
    });
    assert.equal(emptyAboutSeo.title, '');
    assert.equal(emptyAboutSeo.description, '');
    assert.equal(emptyAboutSeo.ogImage, 'https://euodoo.co.id/images/hero-factory-precision.webp');

    const productDetailSeo = runSeoMiddleware({
      originalUrl: '/en/products/hdpe-shopping-bag',
      lang: 'en',
      canonicalPath: '/products/hdpe-shopping-bag',
      settings
    });
    assert.equal(productDetailSeo.title, '');
    assert.equal(productDetailSeo.description, '');
    assert.equal(productDetailSeo.ogImage, 'https://euodoo.co.id/images/hero-factory-precision.webp');
    assert.equal(productDetailSeo.canonicalUrl, 'https://euodoo.co.id/en/products/hdpe-shopping-bag');

    const newsDetailSeo = runSeoMiddleware({
      originalUrl: '/news/oxium-eco-plastic',
      lang: 'id',
      canonicalPath: '/news/oxium-eco-plastic',
      settings
    });
    assert.equal(newsDetailSeo.title, '');
    assert.equal(newsDetailSeo.description, '');
    assert.equal(newsDetailSeo.ogImage, 'https://euodoo.co.id/images/hero-factory-precision.webp');
    assert.equal(newsDetailSeo.canonicalUrl, 'https://euodoo.co.id/news/oxium-eco-plastic');
  });

  it('keeps /admin* as noindex, nofollow with zero JSON-LD', () => {
    for (const adminUrl of ['/admin', '/admin/login', '/admin/settings']) {
      const seo = runSeoMiddleware({
        originalUrl: adminUrl,
        lang: 'en',
        canonicalPath: adminUrl,
        settings: { seo_meta_home_title_en: 'Should Not Leak' }
      });
      assert.equal(seo.robots, 'noindex, nofollow');
      assert.equal(seo.renderJsonLd(), '');
      assert.equal(seo.title, '');
      assert.equal(seo.canonicalUrl, `https://euodoo.co.id${adminUrl}`);
    }
  });
});
