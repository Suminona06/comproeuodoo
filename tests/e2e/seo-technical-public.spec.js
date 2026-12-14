import { test, expect } from 'playwright/test';
import 'dotenv/config';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../../app.js');
const { default: pool } = await import('../../config/database.js');
const { default: productModel } = await import('../../models/productModel.js');
const { default: postModel } = await import('../../models/postModel.js');
const { invalidateSitemapCache } = await import('../../utils/sitemapGenerator.js');

const VIEWPORTS = [
  { name: '320px', width: 320, height: 700 },
  { name: '768px', width: 768, height: 1024 },
  { name: '1440px', width: 1440, height: 900 }
];

let server;
let baseUrl;
let prevBaseUrl;
let routeSpecs = [];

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

function parseSitemapMap(xml) {
  const map = new Map();
  const blocks = [...xml.matchAll(/<url>[\s\S]*?<\/url>/g)].map((m) => m[0]);
  for (const block of blocks) {
    const loc = block.match(/<loc>(.*?)<\/loc>/)?.[1];
    if (!loc) continue;
    const alternates = [...block.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\s*\/>/g)]
      .map((m) => ({ hreflang: m[1], href: m[2] }));
    map.set(loc, alternates);
  }
  return map;
}

async function extractPageSeo(page) {
  return page.evaluate(() => {
    const canonicals = [...document.querySelectorAll('link[rel="canonical"]')]
      .map((el) => el.getAttribute('href') || '');
    const hreflangs = [...document.querySelectorAll('link[rel="alternate"][hreflang]')]
      .map((el) => ({ hreflang: el.getAttribute('hreflang') || '', href: el.getAttribute('href') || '' }));
    const rawJsonLd = [...document.querySelectorAll('script[type="application/ld+json"]')]
      .map((el) => el.textContent || '');
    return {
      htmlLang: document.documentElement.getAttribute('lang') || '',
      canonicals,
      hreflangs,
      rawJsonLd
    };
  });
}

function assertJsonLdForRoute(schemas, spec, lang, expectedCanonical) {
  expect(schemas.map((s) => s['@type']), `${spec.path} (${lang}) JSON-LD @type`).toEqual(spec.expectedTypes);
  const serialized = JSON.stringify(schemas);
  expect(serialized, `${spec.path} (${lang}) must not reference /images/logo.png`).not.toContain('/images/logo.png');

  const expectedHome = lang === 'en' ? `${baseUrl}/en` : baseUrl;
  const expectedInLang = lang === 'en' ? 'en-US' : 'id-ID';

  if (spec.kind === 'home') {
    const org = schemas.find((s) => s['@type'] === 'Organization');
    const site = schemas.find((s) => s['@type'] === 'WebSite');
    expect(org.url).toBe(expectedHome);
    expect(org.logo).toMatch(/^https?:\/\//);
    expect(site.url).toBe(expectedHome);
    expect(site.inLanguage).toBe(expectedInLang);
    expect(site.publisher?.logo?.url).toMatch(/^https?:\/\//);
    return;
  }

  if (spec.kind === 'static') {
    const pageSchema = schemas[0];
    expect(pageSchema.url).toBe(expectedCanonical);
    expect(pageSchema.inLanguage).toBe(expectedInLang);
    expect(pageSchema.isPartOf?.url).toBe(expectedHome);
    return;
  }

  const breadcrumb = schemas.find((s) => s['@type'] === 'BreadcrumbList');
  expect(breadcrumb.itemListElement.length).toBeGreaterThanOrEqual(3);
  expect(breadcrumb.itemListElement[0].item).toBe(expectedHome);
  expect(breadcrumb.itemListElement.at(-1).item).toBe(expectedCanonical);

  if (spec.kind === 'product') {
    const product = schemas.find((s) => s['@type'] === 'Product');
    expect(product.url).toBe(expectedCanonical);
    expect(product.brand?.name).toBeTruthy();
    return;
  }

  if (spec.kind === 'news') {
    const article = schemas.find((s) => s['@type'] === 'Article');
    expect(article.url).toBe(expectedCanonical);
    expect(article.mainEntityOfPage?.['@id']).toBe(expectedCanonical);
    expect(article.publisher?.logo?.url).toMatch(/^https?:\/\//);
    expect(article.publisher?.logo?.url).not.toContain('/images/logo.png');
  }
}

async function assertNoHorizontalOverflow(page, label) {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const overflow = await page.evaluate(
      () => Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
    );
    expect(overflow, `${label} @ ${vp.name} horizontal overflow`).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

test.describe('T-566: Public Multilingual Technical SEO & JSON-LD E2E', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    prevBaseUrl = process.env.APP_BASE_URL;
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
    process.env.APP_BASE_URL = baseUrl;
    invalidateSitemapCache();

    const [products, posts] = await Promise.all([
      productModel.findAll({ activeOnly: true, limit: 1, offset: 0 }),
      postModel.findAll({ status: 'published', limit: 1, offset: 0 })
    ]);
    expect(products.length, 'Minimal 1 produk aktif dibutuhkan').toBeGreaterThan(0);
    expect(posts.length, 'Minimal 1 berita terbit dibutuhkan').toBeGreaterThan(0);

    routeSpecs = [
      { path: '/', kind: 'home', expectedTypes: ['Organization', 'WebSite'] },
      { path: '/about', kind: 'static', expectedTypes: ['AboutPage'] },
      { path: '/products', kind: 'static', expectedTypes: ['CollectionPage'] },
      { path: `/products/${products[0].slug}`, kind: 'product', expectedTypes: ['Product', 'BreadcrumbList'] },
      { path: '/news', kind: 'static', expectedTypes: ['CollectionPage'] },
      { path: `/news/${posts[0].slug}`, kind: 'news', expectedTypes: ['Article', 'BreadcrumbList'] },
      { path: '/contact', kind: 'static', expectedTypes: ['ContactPage'] }
    ];
  });

  test.afterAll(async () => {
    if (prevBaseUrl === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prevBaseUrl;
    invalidateSitemapCache();
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  });

  test('verifies canonical, hreflang, sitemap.xml parity, JSON-LD, and 320-1440px layout across all 7 public route types (ID & EN)', async ({ page }) => {
    const errors = attachMonitors(page);

    const sitemapRes = await page.request.get(`${baseUrl}/sitemap.xml`);
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).not.toContain('?lang=');
    expect(sitemapXml).not.toContain('/admin');
    const sitemapByLoc = parseSitemapMap(sitemapXml);

    for (const spec of routeSpecs) {
      const suffix = spec.path === '/' ? '' : spec.path;
      const expectedIdUrl = `${baseUrl}${suffix}`;
      const expectedEnUrl = `${baseUrl}/en${suffix}`;
      const expectedAlternates = [
        { hreflang: 'id', href: expectedIdUrl },
        { hreflang: 'en', href: expectedEnUrl },
        { hreflang: 'x-default', href: expectedIdUrl }
      ];

      for (const lang of ['id', 'en']) {
        const targetPath = lang === 'en' ? `/en${suffix}` : spec.path;
        const expectedCanonical = lang === 'en' ? expectedEnUrl : expectedIdUrl;
        const label = `${targetPath} (${lang})`;

        const res = await page.goto(`${baseUrl}${targetPath}`, { waitUntil: 'load' });
        expect(res?.status(), `${label} HTTP 200`).toBe(200);

        const seo = await extractPageSeo(page);
        expect(seo.htmlLang, `${label} html[lang]`).toBe(lang);
        expect(seo.canonicals, `${label} canonical`).toEqual([expectedCanonical]);
        expect(seo.hreflangs, `${label} hreflang`).toEqual(expectedAlternates);

        for (const href of [...seo.canonicals, ...seo.hreflangs.map((h) => h.href)]) {
          expect(href, `${label} no ?lang=`).not.toContain('?lang=');
        }

        expect(sitemapByLoc.has(expectedCanonical), `sitemap.xml must include ${expectedCanonical}`).toBe(true);
        expect(sitemapByLoc.get(expectedCanonical), `sitemap.xml alternates for ${expectedCanonical}`).toEqual(expectedAlternates);

        const schemas = seo.rawJsonLd.map((raw) => JSON.parse(raw));
        assertJsonLdForRoute(schemas, spec, lang, expectedCanonical);

        await assertNoHorizontalOverflow(page, label);
      }
    }

    expect(errors.console).toEqual([]);
    expect(errors.page).toEqual([]);
    expect(errors.assets).toEqual([]);
  });
});
