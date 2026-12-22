import assert from 'node:assert/strict';
import { describe, it, beforeEach, afterEach } from 'node:test';
import {
  generateSitemap,
  invalidateSitemapCache,
  renderBilingualUrlPair
} from '../utils/sitemapGenerator.js';
import { seoController } from '../controllers/public/seoController.js';
import productModel from '../models/productModel.js';
import postModel from '../models/postModel.js';

function extractUrlBlocks(xml) {
  return [...xml.matchAll(/<url>[\s\S]*?<\/url>/g)].map((m) => m[0]);
}

function extractLoc(urlBlock) {
  const m = urlBlock.match(/<loc>(.*?)<\/loc>/);
  return m ? m[1] : null;
}

function extractAlternateLinks(urlBlock) {
  return [...urlBlock.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\s*\/>/g)]
    .map((m) => ({ hreflang: m[1], href: m[2] }));
}

describe('T-513: utils/sitemapGenerator.js bilingual pairs & hreflang', () => {
  let origProductFindAll;
  let origPostFindAll;

  beforeEach(() => {
    origProductFindAll = productModel.findAll;
    origPostFindAll = postModel.findAll;
    invalidateSitemapCache();
  });

  afterEach(() => {
    productModel.findAll = origProductFindAll;
    postModel.findAll = origPostFindAll;
    invalidateSitemapCache();
  });

  it('renderBilingualUrlPair emits ID & EN <url> blocks with 3 reciprocal xhtml:link tags and zero ?lang=', () => {
    const homePair = renderBilingualUrlPair('https://euodoo.co.id', '/', {
      lastmod: '2026-12-07',
      changefreq: 'daily',
      priority: '1.0'
    });
    const homeBlocks = extractUrlBlocks(homePair);
    assert.equal(homeBlocks.length, 2);
    assert.equal(extractLoc(homeBlocks[0]), 'https://euodoo.co.id');
    assert.equal(extractLoc(homeBlocks[1]), 'https://euodoo.co.id/en');

    const expectedHomeLinks = [
      { hreflang: 'id', href: 'https://euodoo.co.id' },
      { hreflang: 'en', href: 'https://euodoo.co.id/en' },
      { hreflang: 'x-default', href: 'https://euodoo.co.id' }
    ];
    assert.deepEqual(extractAlternateLinks(homeBlocks[0]), expectedHomeLinks);
    assert.deepEqual(extractAlternateLinks(homeBlocks[1]), expectedHomeLinks);
    assert.equal(homePair.includes('?lang='), false);

    const prodPair = renderBilingualUrlPair('https://euodoo.co.id', '/products/hdpe-bag', {
      lastmod: '2026-12-07',
      changefreq: 'weekly',
      priority: '0.8'
    });
    const prodBlocks = extractUrlBlocks(prodPair);
    assert.equal(prodBlocks.length, 2);
    assert.equal(extractLoc(prodBlocks[0]), 'https://euodoo.co.id/products/hdpe-bag');
    assert.equal(extractLoc(prodBlocks[1]), 'https://euodoo.co.id/en/products/hdpe-bag');
    const expectedProdLinks = [
      { hreflang: 'id', href: 'https://euodoo.co.id/products/hdpe-bag' },
      { hreflang: 'en', href: 'https://euodoo.co.id/en/products/hdpe-bag' },
      { hreflang: 'x-default', href: 'https://euodoo.co.id/products/hdpe-bag' }
    ];
    assert.deepEqual(extractAlternateLinks(prodBlocks[0]), expectedProdLinks);
    assert.deepEqual(extractAlternateLinks(prodBlocks[1]), expectedProdLinks);
  });

  it('generateSitemap emits bilingual pairs for 7 static routes + published indexable products/posts, filters noindex & inactive, and excludes /admin, /capabilities & ?lang=', async () => {
    productModel.findAll = async () => [
      { slug: 'hdpe-shopping-bag', robots: 'index, follow', is_active: 1, updated_at: '2026-12-01T00:00:00Z' },
      { slug: 'hidden-noindex-bag', robots: 'noindex, follow', is_active: 1, updated_at: '2026-12-01T00:00:00Z' },
      { slug: 'inactive-bag', robots: 'index, follow', is_active: 0, updated_at: '2026-12-01T00:00:00Z' }
    ];
    postModel.findAll = async () => [
      { slug: 'oxium-biodegradable', robots: 'index, follow', published_at: '2026-12-02T00:00:00Z' },
      { slug: 'internal-draft-note', robots: 'noindex, nofollow', published_at: '2026-12-02T00:00:00Z' }
    ];

    const xml = await generateSitemap('https://euodoo.co.id/', { forceRefresh: true });
    assert.equal(xml.includes('?lang='), false);
    assert.equal(xml.includes('/admin'), false);
    assert.equal(xml.includes('/capabilities'), false);
    assert.equal(xml.includes('/en/capabilities'), false);
    assert.equal(xml.includes('hidden-noindex-bag'), false);
    assert.equal(xml.includes('inactive-bag'), false);
    assert.equal(xml.includes('internal-draft-note'), false);

    const blocks = extractUrlBlocks(xml);
    // 7 static + 1 product + 1 post = 9 routes * 2 languages = 18 <url> blocks
    assert.equal(blocks.length, 18);

    const locs = blocks.map(extractLoc);
    assert.deepEqual(locs, [
      'https://euodoo.co.id',
      'https://euodoo.co.id/en',
      'https://euodoo.co.id/about',
      'https://euodoo.co.id/en/about',
      'https://euodoo.co.id/products',
      'https://euodoo.co.id/en/products',
      'https://euodoo.co.id/news',
      'https://euodoo.co.id/en/news',
      'https://euodoo.co.id/contact',
      'https://euodoo.co.id/en/contact',
      'https://euodoo.co.id/terms-and-conditions',
      'https://euodoo.co.id/en/terms-and-conditions',
      'https://euodoo.co.id/privacy-policy',
      'https://euodoo.co.id/en/privacy-policy',
      'https://euodoo.co.id/products/hdpe-shopping-bag',
      'https://euodoo.co.id/en/products/hdpe-shopping-bag',
      'https://euodoo.co.id/news/oxium-biodegradable',
      'https://euodoo.co.id/en/news/oxium-biodegradable'
    ]);

    for (const block of blocks) {
      const links = extractAlternateLinks(block);
      assert.equal(links.length, 3);
      assert.deepEqual(links.map((l) => l.hreflang), ['id', 'en', 'x-default']);
    }
  });
});

describe('T-513: controllers/public/seoController.js resolveBaseUrl integration', () => {
  let prevAppBaseUrl;
  let origProductFindAll;
  let origPostFindAll;

  beforeEach(() => {
    prevAppBaseUrl = process.env.APP_BASE_URL;
    origProductFindAll = productModel.findAll;
    origPostFindAll = postModel.findAll;
    invalidateSitemapCache();
  });

  afterEach(() => {
    if (prevAppBaseUrl === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prevAppBaseUrl;
    productModel.findAll = origProductFindAll;
    postModel.findAll = origPostFindAll;
    invalidateSitemapCache();
  });

  it('robots() uses APP_BASE_URL via resolveBaseUrl and keeps admin/api disallows', () => {
    process.env.APP_BASE_URL = 'https://euodoo.co.id/';
    const headers = {};
    let body = '';
    const req = { protocol: 'http', headers: {}, get: () => 'evil.attacker.com' };
    const res = {
      header(k, v) { headers[k.toLowerCase()] = v; },
      send(v) { body = v; return v; }
    };

    seoController.robots(req, res);
    assert.equal(headers['content-type'], 'text/plain; charset=utf-8');
    assert.ok(body.includes('Disallow: /admin\n'));
    assert.ok(body.includes('Disallow: /admin/*\n'));
    assert.ok(body.includes('Disallow: /api/*\n'));
    assert.ok(body.includes('Sitemap: https://euodoo.co.id/sitemap.xml'));
    assert.equal(body.includes('evil.attacker.com'), false);
  });

  it('sitemap() uses resolveBaseUrl and rejects spoofed Host header', async () => {
    delete process.env.APP_BASE_URL;
    productModel.findAll = async () => [];
    postModel.findAll = async () => [];

    const headers = {};
    let body = '';
    const req = { protocol: 'http', headers: { 'x-forwarded-proto': 'javascript' }, get: () => 'evil.attacker.com' };
    const res = {
      header(k, v) { headers[k.toLowerCase()] = v; },
      send(v) { body = v; return v; },
      status() { return this; }
    };

    await seoController.sitemap(req, res);
    assert.equal(headers['content-type'], 'application/xml; charset=utf-8');
    assert.equal(body.includes('evil.attacker.com'), false);
    assert.equal(body.includes('javascript:'), false);
    assert.ok(body.includes('<loc>http://localhost:3000</loc>'));
    assert.ok(body.includes('<loc>http://localhost:3000/en</loc>'));
  });
});
