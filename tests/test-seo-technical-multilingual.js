import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it, beforeEach, afterEach } from 'node:test';
import ejs from 'ejs';
import { seoMiddleware } from '../middleware/seoMiddleware.js';
import { generateSitemap, invalidateSitemapCache } from '../utils/sitemapGenerator.js';
import productModel from '../models/productModel.js';
import postModel from '../models/postModel.js';

const BASE_URL = 'https://euodoo.co.id';
const HEAD_TEMPLATE = path.resolve('views/partials/head.ejs');
const PRODUCT_DETAIL_TEMPLATE = path.resolve('views/public/product-detail.ejs');
const NEWS_DETAIL_TEMPLATE = path.resolve('views/public/news-detail.ejs');

const TEST_SETTINGS = {
  company_name: 'PT Euodoo Plastic',
  site_logo_header: '/uploads/settings/logo-header.webp',
  footer_desc_id: 'Produsen plastik ramah lingkungan Indonesia.',
  footer_desc_en: 'Eco-friendly plastic manufacturer in Indonesia.',
  seo_meta_home_title_id: 'Beranda | PT Euodoo Plastic',
  seo_meta_home_title_en: 'Home | PT Euodoo Plastic',
  seo_meta_about_title_id: 'Tentang Kami | PT Euodoo Plastic',
  seo_meta_about_title_en: 'About Us | PT Euodoo Plastic',
  seo_meta_products_title_id: 'Produk | PT Euodoo Plastic',
  seo_meta_products_title_en: 'Products | PT Euodoo Plastic',
  seo_meta_news_title_id: 'Berita | PT Euodoo Plastic',
  seo_meta_news_title_en: 'News | PT Euodoo Plastic',
  seo_meta_contact_title_id: 'Kontak | PT Euodoo Plastic',
  seo_meta_contact_title_en: 'Contact | PT Euodoo Plastic'
};

const SAMPLE_PRODUCT = {
  id: 101,
  slug: 'hdpe-shopping-bag',
  name_id: 'Kantong Belanja HDPE',
  name_en: 'HDPE Shopping Bag',
  short_description_id: 'Kantong belanja HDPE 100% degradable.',
  short_description_en: '100% degradable HDPE shopping bag.',
  category_name_id: 'Retail Modern',
  category_name_en: 'Modern Retail',
  category_slug: 'retail-modern',
  main_image: '/uploads/products/hdpe-bag.webp',
  gallery_images: ['/uploads/products/hdpe-bag.webp'],
  variants: [],
  robots: 'index, follow',
  is_active: 1,
  updated_at: '2026-12-10T00:00:00Z'
};

const SAMPLE_POST = {
  id: 202,
  slug: 'oxium-biodegradable-tech',
  title_id: 'Teknologi Plastik Biodegradable Oxium',
  title_en: 'Oxium Biodegradable Plastic Technology',
  excerpt_id: 'Ringkasan teknologi Oxium di Indonesia.',
  excerpt_en: 'Summary of Oxium technology in Indonesia.',
  content_id: '<p>Konten artikel bahasa Indonesia.</p>',
  content_en: '<p>English article content.</p>',
  cover_image: '/uploads/posts/oxium-cover.webp',
  robots: 'index, follow',
  published_at: '2026-12-11T08:00:00Z',
  updated_at: '2026-12-12T09:30:00Z'
};

function makeTranslator(lang) {
  const dict = {
    'product_detail.breadcrumb_aria': 'Breadcrumb',
    'product_detail.breadcrumb_home': lang === 'en' ? 'Home' : 'Beranda',
    'product_detail.breadcrumb_products': lang === 'en' ? 'Products' : 'Produk',
    'product_detail.cta_whatsapp_default': lang === 'en' ? 'Request Quote via WhatsApp' : 'Minta Penawaran via WhatsApp',
    'product_detail.submit_rfq': lang === 'en' ? 'Submit RFQ Form' : 'Kirim Formulir RFQ',
    'news_detail.breadcrumb_aria': 'Breadcrumb',
    'news_detail.breadcrumb_home': lang === 'en' ? 'Home' : 'Beranda',
    'news_detail.breadcrumb_news': lang === 'en' ? 'News' : 'Berita',
    'news_detail.author': 'PT Euodoo Plastic',
    'news_detail.empty_prose': '',
    'news_detail.share_label': 'Share',
    'news_detail.copy_success': 'Copied',
    'news_detail.copy_error': 'Error',
    'news_detail.copy_aria': 'Copy link',
    'news_detail.copy_title': 'Copy link',
    'news_detail.related_title': 'Related'
  };
  return (key) => dict[key] || key;
}

function makeLocalePath(lang) {
  return (u) => (lang === 'en' && typeof u === 'string' && u.startsWith('/') && !/^\/en(\/|$)/i.test(u)
    ? `/en${u === '/' ? '' : u}`
    : u);
}

function runSeoMiddleware(originalUrl, lang, canonicalPath, settings = TEST_SETTINGS) {
  const req = {
    originalUrl,
    lang,
    canonicalPath,
    protocol: 'https',
    headers: {},
    get: () => 'euodoo.co.id'
  };
  const res = { locals: { settings, currentLang: lang, canonicalPath } };
  seoMiddleware(req, res, () => {});
  return res.locals.seo;
}

function extractCanonicalLinks(html) {
  return [...html.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?>/g)].map((m) => m[1]);
}

function extractHreflangLinks(html) {
  return [...html.matchAll(/<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"\s*\/?>/g)]
    .map((m) => ({ hreflang: m[1], href: m[2] }));
}

function extractJsonLdSchemas(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)]
    .map((m) => JSON.parse(m[1]));
}

function extractSitemapMap(xml) {
  const map = new Map();
  const blocks = [...xml.matchAll(/<url>[\s\S]*?<\/url>/g)].map((m) => m[0]);
  for (const block of blocks) {
    const locMatch = block.match(/<loc>(.*?)<\/loc>/);
    const links = [...block.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\s*\/>/g)]
      .map((m) => ({ hreflang: m[1], href: m[2] }));
    if (locMatch) map.set(locMatch[1], links);
  }
  return map;
}

function renderRouteHtml(spec, commonLocals) {
  if (spec.kind === 'product') {
    return ejs.renderFile(PRODUCT_DETAIL_TEMPLATE, {
      ...commonLocals,
      product: SAMPLE_PRODUCT,
      relatedProducts: []
    });
  }
  if (spec.kind === 'news') {
    return ejs.renderFile(NEWS_DETAIL_TEMPLATE, {
      ...commonLocals,
      post: SAMPLE_POST,
      recentPosts: []
    });
  }
  return ejs.renderFile(HEAD_TEMPLATE, commonLocals);
}

describe('T-563: Multilingual canonical, hreflang, sitemap.xml & JSON-LD parity across all 9 public route types', () => {
  let prevBaseUrl;
  let origProductFindAll;
  let origPostFindAll;

  beforeEach(() => {
    prevBaseUrl = process.env.APP_BASE_URL;
    process.env.APP_BASE_URL = BASE_URL;
    origProductFindAll = productModel.findAll;
    origPostFindAll = postModel.findAll;
    invalidateSitemapCache();
  });

  afterEach(() => {
    if (prevBaseUrl === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prevBaseUrl;
    productModel.findAll = origProductFindAll;
    postModel.findAll = origPostFindAll;
    invalidateSitemapCache();
  });

  it('aligns canonical, hreflang, and sitemap.xml 100% character-for-character across all 18 public URLs (9 types x ID/EN)', async () => {
    productModel.findAll = async () => [SAMPLE_PRODUCT];
    postModel.findAll = async () => [SAMPLE_POST];

    const sitemapXml = await generateSitemap(BASE_URL, { forceRefresh: true });
    assert.equal(sitemapXml.includes('?lang='), false);
    assert.equal(sitemapXml.includes('/admin'), false);
    const sitemapByLoc = extractSitemapMap(sitemapXml);
    assert.equal(sitemapByLoc.size, 18);

    const routeSpecs = [
      { canonicalPath: '/', pageStyle: 'home', kind: 'static', expectedTypes: ['Organization', 'WebSite'] },
      { canonicalPath: '/about', pageStyle: 'about', kind: 'static', expectedTypes: ['AboutPage'] },
      { canonicalPath: '/products', pageStyle: 'products', kind: 'static', expectedTypes: ['CollectionPage'] },
      { canonicalPath: `/products/${SAMPLE_PRODUCT.slug}`, pageStyle: 'product-detail', kind: 'product', expectedTypes: ['Product', 'BreadcrumbList'] },
      { canonicalPath: '/news', pageStyle: 'news', kind: 'static', expectedTypes: ['CollectionPage'] },
      { canonicalPath: `/news/${SAMPLE_POST.slug}`, pageStyle: 'news-detail', kind: 'news', expectedTypes: ['Article', 'BreadcrumbList'] },
      { canonicalPath: '/contact', pageStyle: 'contact', kind: 'static', expectedTypes: ['ContactPage'] },
      { canonicalPath: '/terms-and-conditions', pageStyle: 'legal', kind: 'static', expectedTypes: ['WebPage'] },
      { canonicalPath: '/privacy-policy', pageStyle: 'legal', kind: 'static', expectedTypes: ['WebPage'] }
    ];

    for (const spec of routeSpecs) {
      for (const lang of ['id', 'en']) {
        const suffix = spec.canonicalPath === '/' ? '' : spec.canonicalPath;
        const originalUrl = lang === 'en' ? `/en${suffix}` : spec.canonicalPath;
        const expectedCanonical = lang === 'en' ? `${BASE_URL}/en${suffix}` : `${BASE_URL}${suffix}`;
        const expectedAlternates = [
          { hreflang: 'id', href: `${BASE_URL}${suffix}` },
          { hreflang: 'en', href: `${BASE_URL}/en${suffix}` },
          { hreflang: 'x-default', href: `${BASE_URL}${suffix}` }
        ];

        const seo = runSeoMiddleware(originalUrl, lang, spec.canonicalPath);
        const commonLocals = {
          currentLang: lang,
          otherLang: lang === 'en' ? 'id' : 'en',
          canonicalPath: spec.canonicalPath,
          path: originalUrl,
          pageStyle: spec.pageStyle,
          seo,
          settings: TEST_SETTINGS,
          t: makeTranslator(lang),
          localePath: makeLocalePath(lang),
          langSwitchUrls: { id: spec.canonicalPath, en: `/en${suffix}` }
        };

        const html = await renderRouteHtml(spec, commonLocals);

        assert.equal(html.includes('?lang='), false, `${originalUrl} must not contain ?lang=`);
        assert.equal(html.includes('/images/logo.png'), false, `${originalUrl} must not reference broken /images/logo.png`);

        const canonicals = extractCanonicalLinks(html);
        assert.deepEqual(canonicals, [expectedCanonical], `${originalUrl} must have exact single canonical`);

        const hreflangs = extractHreflangLinks(html);
        assert.deepEqual(hreflangs, expectedAlternates, `${originalUrl} must have exact 3 hreflang links`);

        assert.ok(sitemapByLoc.has(expectedCanonical), `sitemap.xml must include <loc>${expectedCanonical}</loc>`);
        assert.deepEqual(
          sitemapByLoc.get(expectedCanonical),
          expectedAlternates,
          `sitemap.xml xhtml:link alternates for ${expectedCanonical} must match HTML hreflang`
        );

        const schemas = extractJsonLdSchemas(html);
        assert.deepEqual(
          schemas.map((s) => s['@type']),
          spec.expectedTypes,
          `${originalUrl} must render expected JSON-LD @type list`
        );
      }
    }
  });

  it('renders complete Article + BreadcrumbList JSON-LD on news-detail (ID & EN) with dynamic logo & fallback description', async () => {
    const postWithoutExcerpt = { ...SAMPLE_POST, excerpt_id: '', excerpt_en: '' };
    const seo = runSeoMiddleware(`/en/news/${SAMPLE_POST.slug}`, 'en', `/news/${SAMPLE_POST.slug}`);
    seo.description = 'SEO fallback description for article.';

    const html = await ejs.renderFile(NEWS_DETAIL_TEMPLATE, {
      currentLang: 'en',
      otherLang: 'id',
      canonicalPath: `/news/${SAMPLE_POST.slug}`,
      path: `/en/news/${SAMPLE_POST.slug}`,
      seo,
      settings: TEST_SETTINGS,
      t: makeTranslator('en'),
      localePath: makeLocalePath('en'),
      langSwitchUrls: { id: `/news/${SAMPLE_POST.slug}`, en: `/en/news/${SAMPLE_POST.slug}` },
      post: postWithoutExcerpt,
      recentPosts: []
    });

    const [article, breadcrumb] = extractJsonLdSchemas(html);
    assert.equal(article['@type'], 'Article');
    assert.equal(article.headline, SAMPLE_POST.title_en);
    assert.equal(article.url, `${BASE_URL}/en/news/${SAMPLE_POST.slug}`);
    assert.deepEqual(article.mainEntityOfPage, {
      '@type': 'WebPage',
      '@id': `${BASE_URL}/en/news/${SAMPLE_POST.slug}`
    });
    assert.equal(article.description, 'SEO fallback description for article.');
    assert.equal(article.author.name, 'PT Euodoo Plastic');
    assert.equal(article.author.url, `${BASE_URL}/en`);
    assert.equal(article.publisher.name, 'PT Euodoo Plastic');
    assert.equal(article.publisher.logo.url, `${BASE_URL}/uploads/settings/logo-header.webp`);

    assert.equal(breadcrumb['@type'], 'BreadcrumbList');
    assert.deepEqual(breadcrumb.itemListElement, [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/en` },
      { '@type': 'ListItem', position: 2, name: 'News', item: `${BASE_URL}/en/news` },
      { '@type': 'ListItem', position: 3, name: SAMPLE_POST.title_en, item: `${BASE_URL}/en/news/${SAMPLE_POST.slug}` }
    ]);
  });

  it('renders complete Product + BreadcrumbList JSON-LD on product-detail (with and without category)', async () => {
    const seo = runSeoMiddleware(`/products/${SAMPLE_PRODUCT.slug}`, 'id', `/products/${SAMPLE_PRODUCT.slug}`);
    const htmlWithCat = await ejs.renderFile(PRODUCT_DETAIL_TEMPLATE, {
      currentLang: 'id',
      otherLang: 'en',
      canonicalPath: `/products/${SAMPLE_PRODUCT.slug}`,
      path: `/products/${SAMPLE_PRODUCT.slug}`,
      seo,
      settings: TEST_SETTINGS,
      t: makeTranslator('id'),
      localePath: makeLocalePath('id'),
      langSwitchUrls: { id: `/products/${SAMPLE_PRODUCT.slug}`, en: `/en/products/${SAMPLE_PRODUCT.slug}` },
      product: SAMPLE_PRODUCT,
      relatedProducts: []
    });

    const [prodSchema, crumbWithCat] = extractJsonLdSchemas(htmlWithCat);
    assert.equal(prodSchema['@type'], 'Product');
    assert.equal(prodSchema.name, SAMPLE_PRODUCT.name_id);
    assert.equal(prodSchema.brand.name, 'PT Euodoo Plastic');
    assert.equal(prodSchema.category, SAMPLE_PRODUCT.category_name_id);
    assert.ok(prodSchema.image[0].startsWith('https://'));
    assert.equal(crumbWithCat['@type'], 'BreadcrumbList');
    assert.deepEqual(crumbWithCat.itemListElement, [
      { '@type': 'ListItem', position: 1, name: 'Beranda', item: BASE_URL },
      { '@type': 'ListItem', position: 2, name: 'Produk', item: `${BASE_URL}/products` },
      { '@type': 'ListItem', position: 3, name: 'Retail Modern', item: `${BASE_URL}/products?category=retail-modern` },
      { '@type': 'ListItem', position: 4, name: SAMPLE_PRODUCT.name_id, item: `${BASE_URL}/products/${SAMPLE_PRODUCT.slug}` }
    ]);

    const seoNoCat = runSeoMiddleware(`/en/products/${SAMPLE_PRODUCT.slug}`, 'en', `/products/${SAMPLE_PRODUCT.slug}`);
    const htmlNoCat = await ejs.renderFile(PRODUCT_DETAIL_TEMPLATE, {
      currentLang: 'en',
      otherLang: 'id',
      canonicalPath: `/products/${SAMPLE_PRODUCT.slug}`,
      path: `/en/products/${SAMPLE_PRODUCT.slug}`,
      seo: seoNoCat,
      settings: TEST_SETTINGS,
      t: makeTranslator('en'),
      localePath: makeLocalePath('en'),
      langSwitchUrls: { id: `/products/${SAMPLE_PRODUCT.slug}`, en: `/en/products/${SAMPLE_PRODUCT.slug}` },
      product: { ...SAMPLE_PRODUCT, category_name_id: '', category_name_en: '', category_slug: '' },
      relatedProducts: []
    });
    const [, crumbNoCat] = extractJsonLdSchemas(htmlNoCat);
    assert.deepEqual(crumbNoCat.itemListElement, [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/en` },
      { '@type': 'ListItem', position: 2, name: 'Products', item: `${BASE_URL}/en/products` },
      { '@type': 'ListItem', position: 3, name: SAMPLE_PRODUCT.name_en, item: `${BASE_URL}/en/products/${SAMPLE_PRODUCT.slug}` }
    ]);
  });

  it('renders WebPage JSON-LD with inLanguage and isPartOf WebSite for legal pages (ID & EN)', async () => {
    const legalCases = [
      { canonicalPath: '/terms-and-conditions', lang: 'id', name: 'Syarat & Ketentuan | PT Euodoo Plastic', inLanguage: 'id-ID', url: `${BASE_URL}/terms-and-conditions`, siteUrl: BASE_URL },
      { canonicalPath: '/terms-and-conditions', lang: 'en', name: 'Terms & Conditions | PT Euodoo Plastic', inLanguage: 'en-US', url: `${BASE_URL}/en/terms-and-conditions`, siteUrl: `${BASE_URL}/en` },
      { canonicalPath: '/privacy-policy', lang: 'id', name: 'Kebijakan Privasi | PT Euodoo Plastic', inLanguage: 'id-ID', url: `${BASE_URL}/privacy-policy`, siteUrl: BASE_URL },
      { canonicalPath: '/privacy-policy', lang: 'en', name: 'Privacy Policy | PT Euodoo Plastic', inLanguage: 'en-US', url: `${BASE_URL}/en/privacy-policy`, siteUrl: `${BASE_URL}/en` }
    ];

    for (const tc of legalCases) {
      const originalUrl = tc.lang === 'en' ? `/en${tc.canonicalPath}` : tc.canonicalPath;
      const seo = runSeoMiddleware(originalUrl, tc.lang, tc.canonicalPath);
      const html = await ejs.renderFile(HEAD_TEMPLATE, {
        currentLang: tc.lang,
        otherLang: tc.lang === 'en' ? 'id' : 'en',
        canonicalPath: tc.canonicalPath,
        path: originalUrl,
        pageStyle: 'legal',
        seo,
        settings: TEST_SETTINGS,
        t: makeTranslator(tc.lang),
        localePath: makeLocalePath(tc.lang),
        langSwitchUrls: { id: tc.canonicalPath, en: `/en${tc.canonicalPath}` }
      });

      const [schema] = extractJsonLdSchemas(html);
      assert.equal(schema['@type'], 'WebPage');
      assert.equal(schema.name, tc.name);
      assert.equal(schema.inLanguage, tc.inLanguage);
      assert.equal(schema.url, tc.url);
      assert.deepEqual(schema.isPartOf, {
        '@type': 'WebSite',
        name: 'PT Euodoo Plastic',
        url: tc.siteUrl
      });
    }
  });
});
