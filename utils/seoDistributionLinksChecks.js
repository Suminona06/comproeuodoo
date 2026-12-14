import { cleanPlainText, hasPhraseMatch } from './seoKeyphraseMatcher.js';

export const DISTRIBUTION_MIN_WORDS = 30;

function pickMsg(lang, enMsg, idMsg) {
  return lang === 'en' ? enMsg : idMsg;
}

function buildCheck(id, status, labelKey, detail, weight) {
  return { id, status, labelKey, detail: cleanPlainText(detail), weight };
}

function resolveLinkCount(links, key) {
  if (!links || typeof links !== 'object') return 0;
  const countField = `${key}Count`;
  if (typeof links[countField] === 'number' && Number.isFinite(links[countField])) {
    return Math.max(0, links[countField]);
  }
  return Array.isArray(links[key]) ? links[key].length : 0;
}

/**
 * Evaluate Focus Keyphrase distribution evenly across 3 content segments (start, middle, end).
 */
export function evaluateKeyphraseDistributionCheck(bodyText, focusKw, lang = 'id') {
  const safeLang = String(lang || '').toLowerCase() === 'en' ? 'en' : 'id';
  const words = cleanPlainText(bodyText).split(/\s+/).filter(Boolean);
  if (words.length < DISTRIBUTION_MIN_WORDS) {
    return buildCheck('keyphrase-distribution', 'ok', 'admin_seo_analyzer.check_keyphrase_distribution',
      pickMsg(safeLang,
        `Content has ${words.length} words (< ${DISTRIBUTION_MIN_WORDS}); keyphrase distribution is informational.`,
        `Konten berisi ${words.length} kata (< ${DISTRIBUTION_MIN_WORDS}); sebaran kata kunci bersifat informatif.`), 8);
  }
  const seg1End = Math.ceil(words.length / 3);
  const seg2End = Math.ceil((words.length * 2) / 3);
  const segments = [
    words.slice(0, seg1End).join(' '),
    words.slice(seg1End, seg2End).join(' '),
    words.slice(seg2End).join(' ')
  ];
  const matched = segments.filter((seg) => hasPhraseMatch(seg, focusKw, safeLang)).length;
  const status = matched === 3 ? 'good' : (matched === 2 ? 'ok' : 'poor');
  const detail = pickMsg(safeLang,
    `Focus keyphrase appears in ${matched} of 3 content sections (start, middle, end).`,
    `Focus Keyphrase muncul di ${matched} dari 3 bagian konten (awal, tengah, akhir).`);
  return buildCheck('keyphrase-distribution', status, 'admin_seo_analyzer.check_keyphrase_distribution', detail, 8);
}

/**
 * Evaluate internal link presence in main content (>= 1 good, 0 poor).
 */
export function evaluateInternalLinksCheck(links, lang = 'id') {
  const safeLang = String(lang || '').toLowerCase() === 'en' ? 'en' : 'id';
  const count = resolveLinkCount(links, 'internal');
  const status = count >= 1 ? 'good' : 'poor';
  const detail = count >= 1
    ? pickMsg(safeLang, `Found ${count} internal link(s) in main content.`, `Ditemukan ${count} tautan internal di konten utama.`)
    : pickMsg(safeLang, 'No internal links found in main content. Add at least 1 link to another site page.', 'Belum ada tautan internal di konten utama. Tambahkan minimal 1 tautan ke halaman lain situs.');
  return buildCheck('internal-links', status, 'admin_seo_analyzer.check_internal_links', detail, 6);
}

/**
 * Evaluate external link presence (>= 1 good; 0 poor for post, optional ok for page/product).
 */
export function evaluateExternalLinksCheck(links, sourceType = 'post', lang = 'id') {
  const safeLang = String(lang || '').toLowerCase() === 'en' ? 'en' : 'id';
  const count = resolveLinkCount(links, 'external');
  if (count >= 1) {
    return buildCheck('external-links', 'good', 'admin_seo_analyzer.check_external_links',
      pickMsg(safeLang, `Found ${count} external link(s) in main content.`, `Ditemukan ${count} tautan eksternal di konten utama.`), 6);
  }
  if (sourceType === 'post') {
    return buildCheck('external-links', 'poor', 'admin_seo_analyzer.check_external_links',
      pickMsg(safeLang, 'No external reference links found in this article. Add at least 1 credible source link.', 'Belum ada tautan eksternal di artikel ini. Tambahkan minimal 1 rujukan sumber kredibel.'), 6);
  }
  return buildCheck('external-links', 'ok', 'admin_seo_analyzer.check_external_links',
    pickMsg(safeLang, 'Optional: no external links found on this page/product.', 'Opsional: belum ada tautan eksternal pada halaman/produk ini.'), 6);
}
