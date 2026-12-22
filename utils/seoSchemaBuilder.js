const DEFAULT_COMPANY_NAME = 'PT Euodoo Plastic';
const DEFAULT_ORG_LOGO_PATH = '/images/brands/brand-euodoo.webp';

const STATIC_PAGE_SCHEMAS = Object.freeze({
  '/about': { type: 'AboutPage', nameId: 'Tentang Kami', nameEn: 'About Us' },
  '/products': { type: 'CollectionPage', nameId: 'Produk', nameEn: 'Products' },
  '/news': { type: 'CollectionPage', nameId: 'Berita & Artikel', nameEn: 'News & Articles' },
  '/contact': { type: 'ContactPage', nameId: 'Kontak', nameEn: 'Contact Us' },
  '/terms-and-conditions': { type: 'WebPage', nameId: 'Syarat & Ketentuan', nameEn: 'Terms & Conditions' },
  '/privacy-policy': { type: 'WebPage', nameId: 'Kebijakan Privasi', nameEn: 'Privacy Policy' }
});

function cleanBaseUrl(baseUrl) {
  return String(baseUrl || '').trim().replace(/\/+$/, '');
}

function resolveSiteHomeUrl(baseUrl, currentLang) {
  const cleanBase = cleanBaseUrl(baseUrl);
  return currentLang === 'en' ? `${cleanBase}/en` : cleanBase;
}

function resolveInLanguage(currentLang) {
  return currentLang === 'en' ? 'en-US' : 'id-ID';
}

function isCardEnabled(val) {
  return val !== '0' && val !== 0;
}

export function resolveCompanyName(settings = {}) {
  const raw = settings && typeof settings === 'object' ? settings.company_name : '';
  return String(raw || '').trim() || DEFAULT_COMPANY_NAME;
}

export function resolveOrgLogo(baseUrl, settings = {}) {
  const safe = settings && typeof settings === 'object' ? settings : {};
  const raw = safe.site_logo_header || safe.site_logo_footer || DEFAULT_ORG_LOGO_PATH;
  const cleanBase = cleanBaseUrl(baseUrl);
  return raw.startsWith('/') ? `${cleanBase}${raw}` : raw;
}

function resolveOrgDescription(currentLang, settings = {}) {
  const isEn = currentLang === 'en';
  const keys = isEn
    ? ['footer_desc_en', 'seo_meta_home_desc_en', 'meta_description_en']
    : ['footer_desc_id', 'seo_meta_home_desc_id', 'meta_description_id'];
  const found = keys.map((key) => settings[key]).find(Boolean);
  if (found) return found;
  return isEn
    ? '100% degradable eco-friendly HDPE and LLDPE plastic bags manufacturer based in Bandung, Indonesia.'
    : 'Produsen manufaktur kantong plastik ramah lingkungan 100% degradable HDPE dan LLDPE di Bandung, Indonesia.';
}

function buildOrgAddresses(settings) {
  const addresses = [];
  if (isCardEnabled(settings.office_card_visible) && settings.office_address) {
    addresses.push({ '@type': 'PostalAddress', streetAddress: settings.office_address, addressCountry: 'ID' });
  }
  if (isCardEnabled(settings.factory_card_visible) && settings.factory_address) {
    addresses.push({ '@type': 'PostalAddress', streetAddress: settings.factory_address, addressCountry: 'ID' });
  }
  if (addresses.length > 0) return addresses;
  return [{
    '@type': 'PostalAddress',
    addressLocality: 'Bandung',
    postalCode: '40214',
    streetAddress: 'Jl. Paralon II No. 21 Cijerah',
    addressCountry: 'ID'
  }];
}

function buildOrgContactPoints(settings) {
  const candidates = [
    [settings.factory_card_visible, settings.factory_phone],
    [settings.office_card_visible, settings.office_phone || settings.company_phone]
  ];
  const points = candidates
    .filter(([visible, phone]) => isCardEnabled(visible) && phone)
    .map(([, telephone]) => ({
      '@type': 'ContactPoint',
      telephone,
      contactType: 'customer service',
      availableLanguage: ['Indonesian', 'English']
    }));
  if (points.length > 0) return points;
  return [{
    '@type': 'ContactPoint',
    telephone: settings.company_phone || '+6222-6012519',
    contactType: 'customer service',
    availableLanguage: ['Indonesian', 'English']
  }];
}

export function buildOrganizationSchema(baseUrl, currentLang, settings = {}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: resolveCompanyName(settings),
    alternateName: 'PT Euodoo',
    url: resolveSiteHomeUrl(baseUrl, currentLang),
    logo: resolveOrgLogo(baseUrl, settings),
    description: resolveOrgDescription(currentLang, settings),
    address: buildOrgAddresses(settings),
    contactPoint: buildOrgContactPoints(settings)
  };
}

export function buildWebsiteSchema(baseUrl, currentLang, settings = {}) {
  const companyName = resolveCompanyName(settings);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: companyName,
    url: resolveSiteHomeUrl(baseUrl, currentLang),
    inLanguage: resolveInLanguage(currentLang),
    description: resolveOrgDescription(currentLang, settings),
    publisher: {
      '@type': 'Organization',
      name: companyName,
      logo: {
        '@type': 'ImageObject',
        url: resolveOrgLogo(baseUrl, settings)
      }
    }
  };
}

function resolveStaticPageUrl(cleanBase, canonicalPath, currentLang) {
  return currentLang === 'en' ? `${cleanBase}/en${canonicalPath}` : `${cleanBase}${canonicalPath}`;
}

function resolveStaticPageTitle(config, currentLang, companyName, pageMeta) {
  if (pageMeta && pageMeta.customTitle) return pageMeta.customTitle;
  const label = currentLang === 'en' ? config.nameEn : config.nameId;
  return `${label} | ${companyName}`;
}

export function buildStaticPageSchema(canonicalPath, baseUrl, currentLang, settings = {}, pageMeta = null) {
  const config = STATIC_PAGE_SCHEMAS[canonicalPath];
  if (!config) return null;
  const companyName = resolveCompanyName(settings);
  const cleanBase = cleanBaseUrl(baseUrl);
  return {
    '@context': 'https://schema.org',
    '@type': config.type,
    name: resolveStaticPageTitle(config, currentLang, companyName, pageMeta),
    description: (pageMeta && pageMeta.customDescription) || resolveOrgDescription(currentLang, settings),
    url: resolveStaticPageUrl(cleanBase, canonicalPath, currentLang),
    inLanguage: resolveInLanguage(currentLang),
    isPartOf: {
      '@type': 'WebSite',
      name: companyName,
      url: resolveSiteHomeUrl(cleanBase, currentLang)
    }
  };
}

export function buildBreadcrumbSchema(items) {
  if (!Array.isArray(items)) return null;
  const valid = items.filter((entry) => {
    if (!entry || typeof entry !== 'object') return false;
    const name = String(entry.name || '').trim();
    const url = String(entry.url || entry.item || '').trim();
    return Boolean(name && url);
  });
  if (valid.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: valid.map((entry, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: String(entry.name).trim(),
      item: String(entry.url || entry.item).trim()
    }))
  };
}
