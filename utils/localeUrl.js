const BYPASS_PREFIXES = ['/admin', '/api', '/uploads', '/css', '/js', '/images', '/vendor', '/tinymce', '/lang'];
const BYPASS_EXACT = new Set(['/robots.txt', '/sitemap.xml', '/leads']);
const EXTERNAL_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
const EN_PREFIX_RE = /^\/en(?=\/|$)/i;
const UNSAFE_URL_RE = /[\\\r\n\0]/;

function splitUrlParts(rawUrl) {
  const hashIdx = rawUrl.indexOf('#');
  const beforeHash = hashIdx === -1 ? rawUrl : rawUrl.slice(0, hashIdx);
  const hash = hashIdx === -1 ? '' : rawUrl.slice(hashIdx);
  const queryIdx = beforeHash.indexOf('?');
  const pathname = queryIdx === -1 ? beforeHash : beforeHash.slice(0, queryIdx);
  const search = queryIdx === -1 ? '' : beforeHash.slice(queryIdx);
  return { pathname, search, hash };
}

function normalizePathname(rawPath) {
  if (typeof rawPath !== 'string') return '/';
  const { pathname } = splitUrlParts(rawPath.trim());
  if (!pathname || pathname.startsWith('//')) return '/';
  const leading = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return leading.replace(/\/{2,}/g, '/').replace(/\/+$/, '') || '/';
}

function isUntouchedUrl(trimmed) {
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) return true;
  if (UNSAFE_URL_RE.test(trimmed)) return true;
  return EXTERNAL_SCHEME_RE.test(trimmed) || !trimmed.startsWith('/');
}

function formatEnPath(cleanPath) {
  return cleanPath === '/' ? '/en' : `/en${cleanPath}`;
}

function stripLangQueryParams(searchParams) {
  for (const key of [...searchParams.keys()]) {
    if (key.toLowerCase() === 'lang') searchParams.delete(key);
  }
}

function isValidRelativeInput(trimmed) {
  if (!trimmed || !trimmed.startsWith('/') || trimmed.startsWith('//')) return false;
  return !UNSAFE_URL_RE.test(trimmed);
}

function parseSafeRelativeUrl(originalUrl) {
  if (typeof originalUrl !== 'string') return '/';
  const trimmed = originalUrl.trim();
  if (!isValidRelativeInput(trimmed)) return '/';
  try {
    const parsed = new URL(trimmed, 'http://local.invalid');
    if (parsed.host !== 'local.invalid') return '/';
    stripLangQueryParams(parsed.searchParams);
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}

export function isBypassLocalePath(rawPath) {
  if (typeof rawPath !== 'string') return false;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.startsWith('//') || UNSAFE_URL_RE.test(trimmed)) return false;
  const { pathname } = splitUrlParts(trimmed);
  const clean = pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '').toLowerCase();
  if (BYPASS_EXACT.has(clean)) return true;
  return BYPASS_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}

export function detectLangFromPath(rawPath) {
  if (typeof rawPath !== 'string') return 'id';
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.startsWith('//') || UNSAFE_URL_RE.test(trimmed)) return 'id';
  const { pathname } = splitUrlParts(trimmed);
  const lower = pathname.toLowerCase();
  return lower === '/en' || lower.startsWith('/en/') ? 'en' : 'id';
}

export function stripLocalePrefix(rawPath) {
  const clean = normalizePathname(rawPath);
  const stripped = clean.replace(EN_PREFIX_RE, '') || '/';
  return stripped === '/' ? '/' : stripped.replace(/\/+$/, '') || '/';
}

export function localizePath(rawUrl, lang) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (isUntouchedUrl(trimmed)) return rawUrl;
  const { pathname, search, hash } = splitUrlParts(trimmed);
  if (isBypassLocalePath(pathname)) return trimmed;
  const cleanPath = stripLocalePrefix(pathname);
  const targetLang = String(lang || '').toLowerCase() === 'en' ? 'en' : 'id';
  const localized = targetLang === 'en' ? formatEnPath(cleanPath) : cleanPath;
  return `${localized}${search}${hash}`;
}

export function buildLocaleSwitchUrls(originalUrl) {
  const cleanRelative = parseSafeRelativeUrl(originalUrl);
  return {
    id: localizePath(cleanRelative, 'id'),
    en: localizePath(cleanRelative, 'en')
  };
}

export function buildAlternateUrls(baseUrl, canonicalPath) {
  const cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
  const cleanPath = stripLocalePrefix(canonicalPath || '/');
  const suffix = cleanPath === '/' ? '' : cleanPath;
  const idUrl = `${cleanBase}${suffix}`;
  return {
    id: idUrl,
    en: `${cleanBase}/en${suffix}`,
    xDefault: idUrl
  };
}
