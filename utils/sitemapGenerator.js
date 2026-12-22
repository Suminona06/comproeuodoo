import productModel from '../models/productModel.js';
import postModel from '../models/postModel.js';
import { buildAlternateUrls } from './localeUrl.js';
import logger from './logger.js';

let cachedXml = null;
let cachedBaseUrl = '';
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60 * 60 * 1000;

const STATIC_ROUTES = [
  { path: '/', priority: '1.0', changefreq: 'daily' },
  { path: '/about', priority: '0.8', changefreq: 'monthly' },
  { path: '/products', priority: '0.9', changefreq: 'weekly' },
  { path: '/news', priority: '0.8', changefreq: 'daily' },
  { path: '/contact', priority: '0.8', changefreq: 'monthly' },
  { path: '/terms-and-conditions', priority: '0.4', changefreq: 'yearly' },
  { path: '/privacy-policy', priority: '0.4', changefreq: 'yearly' }
];

export function invalidateSitemapCache() {
  cachedXml = null;
  cachedBaseUrl = '';
  cacheTimestamp = 0;
  logger.info('[Sitemap] In-memory sitemap cache invalidated.');
}

function renderAlternateLinks(alternates) {
  return [
    `    <xhtml:link rel="alternate" hreflang="id" href="${alternates.id}" />`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${alternates.en}" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${alternates.xDefault}" />`
  ].join('\n');
}

function renderUrlEntry(loc, meta, alternateBlock) {
  return [
    '  <url>',
    `    <loc>${loc}</loc>`,
    `    <lastmod>${meta.lastmod}</lastmod>`,
    `    <changefreq>${meta.changefreq}</changefreq>`,
    `    <priority>${meta.priority}</priority>`,
    alternateBlock,
    '  </url>'
  ].join('\n');
}

export function renderBilingualUrlPair(cleanBaseUrl, routePath, meta) {
  const alternates = buildAlternateUrls(cleanBaseUrl, routePath);
  const alternateBlock = renderAlternateLinks(alternates);
  return [
    renderUrlEntry(alternates.id, meta, alternateBlock),
    renderUrlEntry(alternates.en, meta, alternateBlock)
  ].join('\n');
}

function formatIsoDate(rawDate, fallbackDate) {
  if (!rawDate) return fallbackDate;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return fallbackDate;
  return parsed.toISOString().split('T')[0];
}

function isIndexableRecord(record, checkActive = false) {
  if (!record || !record.slug) return false;
  if (checkActive && (record.is_active === 0 || record.is_active === false)) return false;
  return !String(record.robots || '').includes('noindex');
}

function buildStaticEntries(cleanBaseUrl, today) {
  return STATIC_ROUTES.map((page) =>
    renderBilingualUrlPair(cleanBaseUrl, page.path, {
      lastmod: today,
      changefreq: page.changefreq,
      priority: page.priority
    })
  );
}

function buildProductEntries(products, cleanBaseUrl, today) {
  return (products || [])
    .filter((prod) => isIndexableRecord(prod, true))
    .map((prod) =>
      renderBilingualUrlPair(cleanBaseUrl, `/products/${encodeURIComponent(prod.slug)}`, {
        lastmod: formatIsoDate(prod.updated_at, today),
        changefreq: 'weekly',
        priority: '0.8'
      })
    );
}

function buildPostEntries(posts, cleanBaseUrl, today) {
  return (posts || [])
    .filter((post) => isIndexableRecord(post))
    .map((post) =>
      renderBilingualUrlPair(cleanBaseUrl, `/news/${encodeURIComponent(post.slug)}`, {
        lastmod: formatIsoDate(post.published_at, today),
        changefreq: 'monthly',
        priority: '0.7'
      })
    );
}

function isCacheValid(cleanBaseUrl, now, forceRefresh) {
  return !forceRefresh && cachedXml && cachedBaseUrl === cleanBaseUrl && (now - cacheTimestamp < CACHE_TTL_MS);
}

export async function generateSitemap(baseUrl, options = {}) {
  const now = Date.now();
  const cleanBaseUrl = (baseUrl || 'http://localhost:3000').replace(/\/+$/, '');
  if (isCacheValid(cleanBaseUrl, now, Boolean(options.forceRefresh))) {
    return cachedXml;
  }

  const today = new Date().toISOString().split('T')[0];
  const [products, posts] = await Promise.all([
    productModel.findAll({ status: 'published', activeOnly: true }),
    postModel.findAll({ status: 'published' })
  ]);

  const entries = [
    ...buildStaticEntries(cleanBaseUrl, today),
    ...buildProductEntries(products, cleanBaseUrl, today),
    ...buildPostEntries(posts, cleanBaseUrl, today)
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    '</urlset>'
  ].join('\n');

  cachedXml = xml;
  cachedBaseUrl = cleanBaseUrl;
  cacheTimestamp = now;
  return xml;
}

export default {
  generateSitemap,
  invalidateSitemapCache,
  renderBilingualUrlPair
};
