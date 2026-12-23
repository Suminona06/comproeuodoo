import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ejs from 'ejs';
import { DomUtils, ElementType, parseDocument } from 'htmlparser2';
import { APP_CONFIG } from '../config/constants.js';
import settingModel from '../models/settingModel.js';
import { getHomePageData, buildHomeFallbackData, resolveHomePageTitle } from './homeService.js';
import { getCatalogPageData, buildCatalogFallbackPayload } from './publicProductService.js';
import { getAboutPageData, buildAboutFallbackPayload } from './publicPageService.js';
import { getNewsListData, buildNewsFallbackPayload } from './publicPostService.js';
import { getContactPageData, buildContactFallbackPayload } from './publicContactService.js';
import { buildAlternateUrls, buildLocaleSwitchUrls, localizePath } from '../utils/localeUrl.js';
import { safeJsonForHtml } from '../utils/sanitizer.js';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export const SEO_CONTENT_CACHE_TTL_MS = 60000;
export const SEO_CONTENT_CACHE_MAX_ENTRIES = 10;
export const MAX_RAW_HTML_BYTES = 200 * 1024;
export const ALLOWED_STATIC_SLOTS = new Set(['home', 'products', 'about', 'news', 'contact']);

const NOISE_TAGS = new Set(['header', 'nav', 'footer', 'script', 'style', 'noscript']);
const BLOCK_TAGS = new Set(['p', 'div', 'section', 'article', 'main', 'aside', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ul', 'ol', 'tr', 'td', 'th', 'dt', 'dd', 'blockquote', 'figcaption', 'br', 'hr']);
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const DEFAULT_SITE_HOSTS = ['euodoo.co.id', 'www.euodoo.co.id'];
const EXCLUDED_HREF_RE = /^(?:#|mailto:|tel:|javascript:|data:)/i;

const DEFAULT_LOCALES = {
  id: JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'locales', 'id.json'), 'utf8')),
  en: JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'locales', 'en.json'), 'utf8'))
};

const STATIC_SLOTS = {
  home: {
    view: 'views/public/index.ejs',
    path: '/',
    load: async (ctx) => ({ homeView: await getHomePageData(ctx), title: resolveHomePageTitle(ctx.settings, ctx.t), path: '/' }),
    fallback: (ctx) => ({ homeView: buildHomeFallbackData(ctx), title: resolveHomePageTitle(ctx.settings, ctx.t, true), path: '/' })
  },
  products: {
    view: 'views/public/products.ejs',
    path: '/products',
    load: async (ctx) => (await getCatalogPageData({}, ctx)).viewData,
    fallback: (ctx) => buildCatalogFallbackPayload(ctx)
  },
  about: {
    view: 'views/public/about.ejs',
    path: '/about',
    load: (ctx) => getAboutPageData(ctx),
    fallback: (ctx) => buildAboutFallbackPayload(ctx)
  },
  news: {
    view: 'views/public/news.ejs',
    path: '/news',
    load: async (ctx) => (await getNewsListData({}, ctx)).viewData,
    fallback: (ctx) => buildNewsFallbackPayload(ctx)
  },
  contact: {
    view: 'views/public/contact.ejs',
    path: '/contact',
    load: (ctx) => getContactPageData(ctx),
    fallback: (ctx) => buildContactFallbackPayload(ctx)
  }
};

const pageContentCache = new Map();

function createServiceError(message, code, statusCode = 400) {
  const err = new Error(message);
  err.code = code;
  err.statusCode = statusCode;
  return err;
}

function normalizeText(raw) {
  if (raw === undefined || raw === null) return '';
  return String(raw).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function escapeHtml(raw) {
  return String(raw || '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

function countWords(text) {
  return text ? text.split(/\s+/).filter(Boolean).length : 0;
}

function getNestedValue(obj, keyPath) {
  if (!obj || !keyPath) return null;
  let current = obj;
  for (const part of keyPath.split('.')) {
    if (!current || typeof current !== 'object' || !(part in current)) return null;
    current = current[part];
  }
  return typeof current === 'string' ? current : null;
}

function applyParams(text, params) {
  if (!params || typeof params !== 'object') return text;
  let result = text;
  for (const [key, val] of Object.entries(params)) {
    result = result.replace(new RegExp(`\\{\\{?\\s*${key}\\s*\\}?}`, 'g'), val);
  }
  return result;
}

function createTranslator(lang, locales) {
  if (typeof locales === 'function') return locales;
  const primary = locales?.[lang] || DEFAULT_LOCALES[lang];
  const fallback = locales?.id || DEFAULT_LOCALES.id;
  return (key, params = {}) => {
    const text = getNestedValue(primary, key) || getNestedValue(fallback, key);
    return text ? applyParams(text, params) : key;
  };
}

function getTagName(node) {
  if (!node) return '';
  if (node.type === ElementType.Tag || node.type === ElementType.Script || node.type === ElementType.Style) {
    return String(node.name || '').toLowerCase();
  }
  return '';
}

function pushChildren(stack, node) {
  const children = node?.children;
  if (!children?.length) return;
  for (let i = children.length - 1; i >= 0; i -= 1) stack.push(children[i]);
}

function findFirstElement(root, tagName) {
  const stack = [];
  pushChildren(stack, root);
  while (stack.length > 0) {
    const node = stack.pop();
    if (getTagName(node) === tagName) return node;
    pushChildren(stack, node);
  }
  return null;
}

function collectElements(root, tagSet) {
  const matches = [];
  const stack = [];
  pushChildren(stack, root);
  while (stack.length > 0) {
    const node = stack.pop();
    if (tagSet.has(getTagName(node))) matches.push(node);
    pushChildren(stack, node);
  }
  return matches;
}

function removeNoiseElements(scope) {
  const stack = [scope];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node?.children?.length) continue;
    node.children = node.children.filter((child) => !NOISE_TAGS.has(getTagName(child)));
    pushChildren(stack, node);
  }
}

function appendBlockNode(stack, parts, node, blockSeparator) {
  const isBlock = Boolean(blockSeparator) && BLOCK_TAGS.has(getTagName(node));
  if (isBlock) parts.push(blockSeparator);
  if (isBlock && node?.children?.length) stack.push(blockSeparator);
  pushChildren(stack, node);
}

function extractNodeText(root, blockSeparator = '') {
  const parts = [];
  const stack = [];
  pushChildren(stack, root);
  while (stack.length > 0) {
    const node = stack.pop();
    if (typeof node === 'string') {
      parts.push(node);
      continue;
    }
    if (node?.type === ElementType.Text) {
      parts.push(node.data || '');
      continue;
    }
    appendBlockNode(stack, parts, node, blockSeparator);
  }
  return parts.join('');
}

function selectParseScope(doc, scopeMode) {
  const bodyEl = findFirstElement(doc, 'body');
  if (scopeMode === 'fragment') return bodyEl || doc;
  const mainEl = findFirstElement(doc, 'main');
  return mainEl || bodyEl || doc;
}

function extractTextsByTags(scope, tagSet) {
  return collectElements(scope, tagSet)
    .map((el) => normalizeText(extractNodeText(el)))
    .filter(Boolean);
}

function extractFirstParagraph(scope) {
  for (const el of collectElements(scope, new Set(['p']))) {
    const text = normalizeText(extractNodeText(el));
    if (text) return text;
  }
  return '';
}

function extractImages(scope) {
  return collectElements(scope, new Set(['img']))
    .map((el) => ({ src: normalizeText(el.attribs?.src), alt: normalizeText(el.attribs?.alt) }))
    .filter((img) => Boolean(img.src));
}

function createEmptyLinks() {
  return { internal: [], external: [], internalCount: 0, externalCount: 0 };
}

function parseHttpHostname(href) {
  const urlInput = href.startsWith('//') ? `https:${href}` : href;
  if (!/^https?:\/\//i.test(urlInput)) return '';
  try {
    return new URL(urlInput).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function resolveSiteHosts(customHosts) {
  const hosts = new Set(DEFAULT_SITE_HOSTS);
  const extra = Array.isArray(customHosts) || customHosts instanceof Set ? [...customHosts] : [];
  for (const host of extra) {
    const normalized = normalizeText(host).toLowerCase();
    if (normalized) hosts.add(normalized);
  }
  const baseHost = parseHttpHostname(normalizeText(process.env.APP_BASE_URL));
  if (baseHost) hosts.add(baseHost);
  return hosts;
}

function classifyLinkHref(href, siteHosts) {
  if (!href || EXCLUDED_HREF_RE.test(href)) return null;
  if (href.startsWith('/') && !href.startsWith('//')) return 'internal';
  const hostname = parseHttpHostname(href);
  if (!hostname) return null;
  return siteHosts.has(hostname) ? 'internal' : 'external';
}

function extractFallbackParagraphs(scope, bodyText) {
  const blocks = extractNodeText(scope, '\n').split(/\r?\n+/).map((part) => normalizeText(part)).filter(Boolean);
  if (blocks.length > 0) return blocks;
  return bodyText ? [bodyText] : [];
}

function extractParagraphs(scope, bodyText = '') {
  const paragraphs = extractTextsByTags(scope, new Set(['p']));
  if (paragraphs.length > 0) return paragraphs;
  if (!bodyText) return [];
  return extractFallbackParagraphs(scope, bodyText);
}

function extractLinks(scope, siteHosts) {
  const hosts = siteHosts instanceof Set ? siteHosts : resolveSiteHosts(siteHosts);
  const internal = [];
  const external = [];
  for (const el of collectElements(scope, new Set(['a']))) {
    if (!el.attribs || !Object.prototype.hasOwnProperty.call(el.attribs, 'href')) continue;
    const href = normalizeText(el.attribs.href);
    const kind = classifyLinkHref(href, hosts);
    if (!kind) continue;
    const item = { href, text: normalizeText(extractNodeText(el)) };
    if (kind === 'internal') internal.push(item);
    else external.push(item);
  }
  return { internal, external, internalCount: internal.length, externalCount: external.length };
}

function extractBodyText(scope) {
  return normalizeText(extractNodeText(scope, ' '));
}

/**
 * Parse raw HTML (full SSR document or entity body fragment) into structured SEO metrics.
 */
export function parseHtmlForSeo(rawHtml, options = {}) {
  if (typeof rawHtml !== 'string' || !rawHtml.trim()) {
    return { htmlContent: '', cleanHtml: '', h1: [], h2h3: [], firstParagraph: '', paragraphs: [], links: createEmptyLinks(), bodyText: '', wordCount: 0, images: [] };
  }
  const doc = parseDocument(rawHtml);
  const scope = selectParseScope(doc, options.scope === 'fragment' ? 'fragment' : 'main');
  removeNoiseElements(scope);

  const cleanHtml = (DomUtils.getInnerHTML(scope) || '').trim();
  const bodyText = extractBodyText(scope);

  return {
    htmlContent: cleanHtml,
    cleanHtml,
    h1: extractTextsByTags(scope, new Set(['h1'])),
    h2h3: extractTextsByTags(scope, new Set(['h2', 'h3'])),
    firstParagraph: extractFirstParagraph(scope),
    paragraphs: extractParagraphs(scope, bodyText),
    links: extractLinks(scope, options.siteHosts),
    bodyText,
    wordCount: countWords(bodyText),
    images: extractImages(scope)
  };
}

function mergeEntityParagraphs(parsedParagraphs, shortDescription) {
  if (!shortDescription) return parsedParagraphs;
  const lower = shortDescription.toLowerCase();
  if (parsedParagraphs.some((p) => p.toLowerCase() === lower)) return parsedParagraphs;
  return [shortDescription, ...parsedParagraphs];
}

function mergeCoverImage(parsedImages, coverImage, coverAlt) {
  if (!coverImage || parsedImages.some((img) => img.src === coverImage)) return parsedImages;
  return [{ src: coverImage, alt: coverAlt }, ...parsedImages];
}

function buildEntityHtmlContent(injectedHeading, shortDescription, cleanHtml) {
  return [
    injectedHeading ? `<h1>${escapeHtml(injectedHeading)}</h1>` : '',
    shortDescription ? `<p>${escapeHtml(shortDescription)}</p>` : '',
    cleanHtml
  ].filter(Boolean).join('\n');
}

function normalizeEntityInput(input) {
  const safe = input && typeof input === 'object' ? input : {};
  const rawHtml = typeof safe.rawHtml === 'string' ? safe.rawHtml : '';
  if (Buffer.byteLength(rawHtml, 'utf8') > MAX_RAW_HTML_BYTES) {
    throw createServiceError('Konten HTML melebihi batas maksimal 200KB.', 'RAW_HTML_TOO_LARGE', 400);
  }
  return {
    rawHtml,
    heading: normalizeText(safe.heading),
    shortDescription: normalizeText(safe.shortDescription),
    coverImage: normalizeText(safe.coverImage),
    coverAlt: normalizeText(safe.coverAlt)
  };
}

/**
 * Extract structured SEO content from entity form fields (Product / Post TinyMCE payload).
 */
export function extractEntityFormContent(input = {}) {
  const fields = normalizeEntityInput(input);
  const parsed = parseHtmlForSeo(fields.rawHtml, { scope: 'fragment' });
  const needsInjectedH1 = parsed.h1.length === 0 && Boolean(fields.heading);
  const injectedHeading = needsInjectedH1 ? fields.heading : '';
  const bodyText = normalizeText([injectedHeading, fields.shortDescription, parsed.bodyText].filter(Boolean).join(' '));

  return {
    htmlContent: buildEntityHtmlContent(injectedHeading, fields.shortDescription, parsed.cleanHtml),
    h1: needsInjectedH1 ? [fields.heading] : parsed.h1,
    h2h3: parsed.h2h3,
    firstParagraph: parsed.firstParagraph || fields.shortDescription || '',
    paragraphs: mergeEntityParagraphs(parsed.paragraphs, fields.shortDescription),
    links: parsed.links,
    bodyText,
    wordCount: countWords(bodyText),
    images: mergeCoverImage(parsed.images, fields.coverImage, fields.coverAlt),
    cachedAt: null,
    degraded: false
  };
}

function readCacheEntry(cacheKey, now) {
  const entry = pageContentCache.get(cacheKey);
  if (!entry) return null;
  if ((now - entry.cachedAt) >= SEO_CONTENT_CACHE_TTL_MS) {
    pageContentCache.delete(cacheKey);
    return null;
  }
  return entry.value;
}

function writeCacheEntry(cacheKey, value, now) {
  if (pageContentCache.has(cacheKey)) {
    pageContentCache.delete(cacheKey);
  } else if (pageContentCache.size >= SEO_CONTENT_CACHE_MAX_ENTRIES) {
    pageContentCache.delete(pageContentCache.keys().next().value);
  }
  pageContentCache.set(cacheKey, { cachedAt: now, value });
}

async function resolveEffectiveSettings(deps) {
  if (deps.settings && typeof deps.settings === 'object') return { settings: deps.settings, degraded: false };
  try {
    const settings = await (deps.settingModel || settingModel).getAll();
    return { settings: settings || {}, degraded: false };
  } catch (err) {
    logger.warn(`seoPageContentService settings fallback: ${err.message}`);
    return { settings: {}, degraded: true };
  }
}

async function loadStaticSlotViewData(slot, context, deps) {
  const customLoader = deps.loaders?.[slot];
  const loader = typeof customLoader === 'function' ? customLoader : STATIC_SLOTS[slot].load;
  try {
    return { pageData: (await loader(context)) || {}, degraded: false };
  } catch (err) {
    logger.warn(`seoPageContentService loader fallback (${slot}): ${err.message}`);
    return { pageData: STATIC_SLOTS[slot].fallback(context), degraded: true };
  }
}

function buildSsrLocals(slot, lang, context, pageData) {
  const slotPath = STATIC_SLOTS[slot].path;
  return {
    appName: APP_CONFIG.NAME,
    currentYear: new Date().getFullYear(),
    currentLang: lang,
    otherLang: lang === 'id' ? 'en' : 'id',
    canonicalPath: slotPath,
    path: slotPath,
    localePath: (u) => localizePath(u, lang),
    langSwitchUrls: buildLocaleSwitchUrls(slotPath),
    t: context.t,
    __: context.t,
    settings: context.settings,
    globalCta: context.settings?.globalCta,
    footerNavLinks: context.settings?.footer_nav_links,
    seo: { alternateUrls: buildAlternateUrls('', slotPath), renderJsonLd: () => '' },
    user: null,
    csrfToken: '',
    safeJson: safeJsonForHtml,
    ...pageData
  };
}

function validateStaticSlot(slot) {
  const normalized = typeof slot === 'string' ? slot.trim().toLowerCase() : '';
  if (!ALLOWED_STATIC_SLOTS.has(normalized)) {
    throw createServiceError(`Slot halaman SEO tidak valid: ${String(slot)}`, 'INVALID_SEO_SLOT', 400);
  }
  return normalized;
}

async function renderFreshStaticContent(slot, lang, cacheKey, now, deps) {
  const { settings, degraded: settingsDegraded } = await resolveEffectiveSettings(deps);
  const t = typeof deps.t === 'function' ? deps.t : createTranslator(lang, deps.locales);
  const context = { currentLang: lang, settings, t };
  const { pageData, degraded: loaderDegraded } = await loadStaticSlotViewData(slot, context, deps);

  try {
    const renderFn = typeof deps.renderFile === 'function' ? deps.renderFile : ejs.renderFile;
    const rawHtml = await renderFn(path.join(ROOT_DIR, STATIC_SLOTS[slot].view), buildSsrLocals(slot, lang, context, pageData));
    const parsed = parseHtmlForSeo(rawHtml, { scope: 'main' });
    const degraded = settingsDegraded || loaderDegraded;
    const result = {
      htmlContent: parsed.cleanHtml,
      h1: parsed.h1,
      h2h3: parsed.h2h3,
      firstParagraph: parsed.firstParagraph,
      paragraphs: parsed.paragraphs,
      links: parsed.links,
      bodyText: parsed.bodyText,
      wordCount: parsed.wordCount,
      images: parsed.images,
      cachedAt: degraded ? null : now,
      degraded
    };
    if (!degraded && !deps.bypassCache) writeCacheEntry(cacheKey, result, now);
    return result;
  } catch (err) {
    logger.warn(`seoPageContentService SSR render fallback (${slot}): ${err.message}`);
    return { htmlContent: '', h1: [], h2h3: [], firstParagraph: '', paragraphs: [], links: createEmptyLinks(), bodyText: '', wordCount: 0, images: [], cachedAt: null, degraded: true };
  }
}

/**
 * Render and parse one of the 5 whitelisted static public pages via internal SSR.
 */
export async function extractStaticPageContent(slot, lang = 'id', deps = {}) {
  const normalizedSlot = validateStaticSlot(slot);
  const normalizedLang = String(lang || '').toLowerCase() === 'en' ? 'en' : 'id';
  const now = typeof deps.now === 'function' ? deps.now() : Date.now();
  const cacheKey = `${normalizedSlot}:${normalizedLang}`;

  if (!deps.bypassCache) {
    const cached = readCacheEntry(cacheKey, now);
    if (cached) return cached;
  }
  return renderFreshStaticContent(normalizedSlot, normalizedLang, cacheKey, now, deps);
}

/**
 * Clear the in-memory SSR page content cache.
 */
export function clearSeoPageContentCache() {
  pageContentCache.clear();
}
