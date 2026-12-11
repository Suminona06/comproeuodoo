import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEO_PAGE_SLOTS } from './pageSeoMeta.js';
import { localizePath } from './localeUrl.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const DEFAULT_COMPANY_NAME = 'PT Euodoo Plastic';
const DEFAULT_META_DESCRIPTION =
  'PT. EUODOO memproduksi kantong plastik HDPE dan LLDPE 100% degradable ramah lingkungan sejak 1990 untuk retail modern, supermarket, dan sektor industri.';
const DEFAULT_OG_IMAGE = '/images/hero-factory-precision.webp';

const DEFAULT_LOCALES = {
  id: JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'locales', 'id.json'), 'utf8')),
  en: JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'locales', 'en.json'), 'utf8'))
};

const SLOT_PATH_MAP = new Map(SEO_PAGE_SLOTS.map((item) => [item.slot, item.path]));

const SLOT_TITLE_BUILDERS = {
  home: (companyName, t) => `${companyName} | ${t('home.meta_title_suffix')}`,
  products: (companyName, t) => `${t('products.catalog_title')} | ${companyName}`,
  about: (companyName, t) => `${t('about.meta_title')} | ${companyName}`,
  news: (companyName, t) => `${t('news.page_title')} | ${companyName}`,
  contact: (companyName, t) => `${t('contact.page_title')} | ${companyName}`
};

function getNestedLocaleValue(obj, keyPath) {
  if (!obj || !keyPath) return null;
  let current = obj;
  for (const part of keyPath.split('.')) {
    if (!current || typeof current !== 'object' || !(part in current)) return null;
    current = current[part];
  }
  return typeof current === 'string' ? current : null;
}

function createTranslator(lang, locales) {
  if (typeof locales === 'function') return locales;
  const primary = locales?.[lang] || DEFAULT_LOCALES[lang];
  const fallback = locales?.id || DEFAULT_LOCALES.id;
  return (key) => getNestedLocaleValue(primary, key) || getNestedLocaleValue(fallback, key) || key;
}

function normalizeLang(lang) {
  return String(lang || '').toLowerCase() === 'en' ? 'en' : 'id';
}

function resolveCompanyName(settings) {
  return settings?.company_name || DEFAULT_COMPANY_NAME;
}

function resolveDefaultDescription(safeSettings, safeLang) {
  const rawDesc = safeLang === 'en' ? safeSettings.meta_description_en : safeSettings.meta_description_id;
  const trimmed = typeof rawDesc === 'string' ? rawDesc.trim() : '';
  return trimmed || DEFAULT_META_DESCRIPTION;
}

/**
 * Resolve default SEO metadata for one of the 5 static public page slots.
 */
export function resolveDefaultPageSeo(slot, lang = 'id', settings = {}, locales) {
  const slotPath = SLOT_PATH_MAP.get(slot);
  const titleBuilder = SLOT_TITLE_BUILDERS[slot];
  if (!slotPath || !titleBuilder) return null;

  const safeLang = normalizeLang(lang);
  const safeSettings = settings && typeof settings === 'object' ? settings : {};
  const companyName = resolveCompanyName(safeSettings);
  const t = createTranslator(safeLang, locales);

  return {
    title: titleBuilder(companyName, t),
    description: resolveDefaultDescription(safeSettings, safeLang),
    ogImage: DEFAULT_OG_IMAGE,
    path: localizePath(slotPath, safeLang)
  };
}

/**
 * Build bilingual default SEO metadata map keyed by static page slot.
 */
export function buildAllDefaultPageSeoMap(settings = {}, locales) {
  const map = {};
  for (const item of SEO_PAGE_SLOTS) {
    map[item.slot] = {
      id: resolveDefaultPageSeo(item.slot, 'id', settings, locales),
      en: resolveDefaultPageSeo(item.slot, 'en', settings, locales)
    };
  }
  return map;
}
