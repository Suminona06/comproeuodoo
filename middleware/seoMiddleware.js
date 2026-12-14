import { APP_CONFIG } from '../config/constants.js';
import { safeJsonForHtml } from '../utils/sanitizer.js';
import { buildAlternateUrls, stripLocalePrefix } from '../utils/localeUrl.js';
import { resolvePageSeoMeta } from '../utils/pageSeoMeta.js';
import {
  resolveCompanyName,
  resolveOrgLogo,
  buildOrganizationSchema,
  buildWebsiteSchema,
  buildStaticPageSchema,
  buildBreadcrumbSchema
} from '../utils/seoSchemaBuilder.js';

const DEFAULT_ALLOWED_HOSTS = ['localhost', '127.0.0.1', 'euodoo.co.id', 'www.euodoo.co.id'];
const HOST_HEADER_RE = /^[a-z0-9.-]+(:\d{1,5})?$/i;

function parseSafeBaseUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const valid = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    return valid ? parsed.origin : null;
  } catch {
    return null;
  }
}

function getAllowedHosts() {
  const extra = String(process.env.ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_ALLOWED_HOSTS, ...extra]);
}

function resolveProtocol(req) {
  const forwarded = String(req.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (forwarded === 'https' || forwarded === 'http') return forwarded;
  return req.protocol === 'https' ? 'https' : 'http';
}

export function resolveBaseUrl(req) {
  const configured = parseSafeBaseUrl(process.env.APP_BASE_URL);
  if (configured) return configured;
  const fallback = process.env.NODE_ENV === 'production' ? 'https://euodoo.co.id' : 'http://localhost:3000';
  const rawHost = typeof req.get === 'function' ? String(req.get('host') || '').trim() : '';
  if (!rawHost || !HOST_HEADER_RE.test(rawHost)) return fallback;
  const hostname = rawHost.split(':')[0].toLowerCase();
  if (!getAllowedHosts().has(hostname)) return fallback;
  return `${resolveProtocol(req)}://${rawHost}`;
}

function renderJsonLdScripts(schemas) {
  if (schemas.length === 0) return '';
  return schemas
    .map((s) => `<script type="application/ld+json">\n${safeJsonForHtml(s, 2)}\n</script>`)
    .join('\n');
}

function createSeoObject(ctx) {
  const { baseUrl, canonicalUrl, currentLang, alternateUrls, schemas, pageMeta, isAdmin, settings } = ctx;
  const title = pageMeta?.customTitle || '';
  const description = pageMeta?.customDescription || '';
  const ogImage = pageMeta?.customOgImage || `${baseUrl}/images/hero-factory-precision.webp`;
  const companyName = resolveCompanyName(settings);

  return {
    title,
    description,
    keywords: 'kantong plastik ramah lingkungan, 100% degradable, oxium, kantong belanja hdpe, lldpe industri, karung woven, pt euodoo',
    author: companyName,
    companyName,
    orgLogoUrl: resolveOrgLogo(baseUrl, settings),
    robots: isAdmin ? 'noindex, nofollow' : 'index, follow',
    canonicalUrl,
    ogType: 'website',
    ogImage,
    ogTitle: title,
    ogDescription: description,
    currentLang,
    alternateUrls,
    schemas,
    buildBreadcrumbSchema,
    addSchema(schemaObj) {
      if (schemaObj) schemas.push(schemaObj);
    },
    renderJsonLd() {
      return renderJsonLdScripts(schemas);
    }
  };
}

function isAdminPath(rawPath) {
  const normalized = String(rawPath || '/').toLowerCase();
  return normalized === '/admin' || normalized.startsWith('/admin/');
}

function extractRawPath(req) {
  const url = typeof req.originalUrl === 'string' && req.originalUrl ? req.originalUrl : '/';
  return url.split(/[?#]/)[0] || '/';
}

function resolveRequestLang(req, res) {
  return req.lang || res.locals?.currentLang || APP_CONFIG.DEFAULT_LANG;
}

function resolveCanonicalPath(req, res, rawPath) {
  return req.canonicalPath || res.locals?.canonicalPath || stripLocalePrefix(rawPath);
}

function resolveCanonicalUrl(baseUrl, rawPath, currentLang, alternateUrls, isAdmin) {
  if (isAdmin) return `${baseUrl}${rawPath === '/' ? '' : rawPath}`;
  return currentLang === 'en' ? alternateUrls.en : alternateUrls.id;
}

function resolvePageMetaIfPublic(isAdmin, canonicalPath, currentLang, settings, baseUrl) {
  if (isAdmin) return null;
  return resolvePageSeoMeta(canonicalPath, currentLang, settings, baseUrl);
}

function resolveInitialSchemas(isAdmin, canonicalPath, baseUrl, currentLang, settings, pageMeta) {
  if (isAdmin) return [];
  if (canonicalPath === '/') {
    return [
      buildOrganizationSchema(baseUrl, currentLang, settings),
      buildWebsiteSchema(baseUrl, currentLang, settings)
    ];
  }
  const staticSchema = buildStaticPageSchema(canonicalPath, baseUrl, currentLang, settings, pageMeta);
  return staticSchema ? [staticSchema] : [];
}

/**
 * Dynamic SEO Engine Middleware
 * Injects meta tags, Open Graph, Twitter Cards, canonical links, hreflang, and JSON-LD schema into res.locals.seo
 */
export const seoMiddleware = (req, res, next) => {
  const currentLang = resolveRequestLang(req, res);
  const baseUrl = resolveBaseUrl(req);
  const rawPath = extractRawPath(req);
  const canonicalPath = resolveCanonicalPath(req, res, rawPath);
  const isAdmin = isAdminPath(rawPath) || isAdminPath(canonicalPath);
  const alternateUrls = buildAlternateUrls(baseUrl, canonicalPath);
  const canonicalUrl = resolveCanonicalUrl(baseUrl, rawPath, currentLang, alternateUrls, isAdmin);
  const settings = res.locals?.settings || {};
  const pageMeta = resolvePageMetaIfPublic(isAdmin, canonicalPath, currentLang, settings, baseUrl);
  const schemas = resolveInitialSchemas(isAdmin, canonicalPath, baseUrl, currentLang, settings, pageMeta);

  res.locals.seo = createSeoObject({
    baseUrl,
    canonicalUrl,
    currentLang,
    alternateUrls,
    schemas,
    pageMeta,
    isAdmin,
    settings
  });
  next();
};

export default seoMiddleware;
