const DEFAULT_COMPANY_NAME = 'PT Euodoo Plastic';
const DEFAULT_FACTORY_ADDRESS = 'Jl. Paralon II No. 21 Cijerah Bandung 40214 - Indonesia';
const DEFAULT_EMAIL = 'info@euodoo.com';
const DEFAULT_PHONE = '(022) 6012519';

const LEGAL_DOCS = Object.freeze({
  terms: {
    docType: 'terms',
    path: '/terms-and-conditions',
    siblingPath: '/privacy-policy',
    sectionKeys: [
      'scope',
      'product_info',
      'rfq_commercial',
      'intellectual_property',
      'prohibited_use',
      'third_party_links',
      'liability',
      'changes',
      'governing_law',
      'official_contact'
    ]
  },
  privacy: {
    docType: 'privacy',
    path: '/privacy-policy',
    siblingPath: '/terms-and-conditions',
    sectionKeys: [
      'scope',
      'data_collected',
      'data_usage',
      'security',
      'data_sharing',
      'data_retention',
      'data_rights',
      'policy_updates',
      'official_contact'
    ]
  }
});

function translate(t, key, params = {}) {
  return typeof t === 'function' ? t(key, params) : key;
}

function cleanText(value, fallback) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed || fallback;
}

function resolveLegalContact(settings) {
  const safe = settings && typeof settings === 'object' ? settings : {};
  const companyName = cleanText(safe.company_name, DEFAULT_COMPANY_NAME);
  const factoryAddress = cleanText(safe.factory_address, DEFAULT_FACTORY_ADDRESS);
  const email = cleanText(safe.factory_email || safe.company_email, DEFAULT_EMAIL);
  const phone = cleanText(safe.factory_phone || safe.company_phone, DEFAULT_PHONE);
  return {
    companyName,
    factoryAddress,
    email,
    phone,
    emailHref: `mailto:${email}`,
    phoneHref: `tel:${phone.replace(/[^0-9+]/g, '')}`
  };
}

function splitParagraphs(text) {
  return String(text || '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function buildSections(docType, sectionKeys, t, params) {
  return sectionKeys.map((key, idx) => {
    const baseKey = `legal.${docType}.sections.${key}`;
    return {
      id: `pasal-${key.replace(/_/g, '-')}`,
      index: idx + 1,
      title: translate(t, `${baseKey}.title`, params),
      paragraphs: splitParagraphs(translate(t, `${baseKey}.body`, params))
    };
  });
}

export function buildLegalPagePayload(docType, context = {}) {
  const config = LEGAL_DOCS[docType];
  if (!config) {
    throw new Error(`Unsupported legal document type: ${String(docType)}`);
  }

  const contactInfo = resolveLegalContact(context.settings);
  const params = {
    company_name: contactInfo.companyName,
    factory_address: contactInfo.factoryAddress,
    email: contactInfo.email,
    phone: contactInfo.phone
  };
  const prefix = `legal.${config.docType}`;
  const t = context.t;
  const metaTitleBase = translate(t, `${prefix}.meta_title`, params);

  return {
    docType: config.docType,
    path: config.path,
    title: translate(t, `${prefix}.title`, params),
    metaTitle: `${metaTitleBase} | ${contactInfo.companyName}`,
    metaDescription: translate(t, `${prefix}.meta_description`, params),
    heroDesc: translate(t, `${prefix}.hero_desc`, params),
    effectiveDate: translate(t, `${prefix}.effective_date`, params),
    sections: buildSections(config.docType, config.sectionKeys, t, params),
    contactInfo,
    siblingLink: {
      path: config.siblingPath,
      title: translate(t, `${prefix}.cross_link_title`, params),
      description: translate(t, `${prefix}.cross_link_desc`, params)
    }
  };
}

export default {
  buildLegalPagePayload
};
