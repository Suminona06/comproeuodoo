import { analyzeContent } from '@power-seo/content-analysis';
import settingModel from '../models/settingModel.js';
import {
  SEO_META_TITLE_MAX_LEN, SEO_META_DESC_MAX_LEN, SEO_SECONDARY_KW_MAX_ITEMS,
  normalizeFocusKeyphrase, normalizeSecondaryKeywords
} from '../utils/pageSeoMeta.js';
import { resolveDefaultPageSeo } from '../utils/seoDefaultResolver.js';
import {
  FOCUS_KEYPHRASE_MIN_LEN, SCORE_CAP_INVALID_KEYPHRASE, SCORE_CAP_ZERO_OCCURRENCES,
  cleanPlainText, normalizeTokenText, hasPhraseMatch, countPhraseOccurrences, validateFocusKeyphrase
} from '../utils/seoKeyphraseMatcher.js';
import { extractStaticPageContent, extractEntityFormContent } from './seoPageContentService.js';
import { analyzeReadability } from '../utils/seoReadabilityAnalyzer.js';
import {
  evaluateKeyphraseDistributionCheck, evaluateInternalLinksCheck, evaluateExternalLinksCheck
} from '../utils/seoDistributionLinksChecks.js';
import logger from '../utils/logger.js';

export const TITLE_MAX_RECOMMENDED_PX = 580;
export const ALLOWED_SOURCE_TYPES = new Set(['page', 'product', 'post']);

const DEFAULT_COMPANY_NAME = 'PT Euodoo Plastic';
const DEFAULT_ENTITY_DESC =
  'PT. EUODOO memproduksi kantong plastik HDPE dan LLDPE 100% degradable ramah lingkungan sejak 1990 untuk retail modern, supermarket, dan sektor industri.';

const DISABLED_ENGINE_CHECKS = [
  'title-number', 'title-sentiment', 'title-power-word', 'canonical-url', 'nofollow-links',
  'table-of-contents', 'external-links', 'internal-links', 'url-length', 'keyphrase-slug',
  'keyphrase-length', 'keyphrase-title-position', 'text-presence', 'media-count', 'transition-words',
  'subheading-distribution', 'paragraph-length', 'sentence-length', 'keyphrase-distribution', 'heading-structure',
  'eeat-experience-depth', 'eeat-original-research', 'eeat-specificity-depth', 'eeat-multimedia-evidence',
  'eeat-case-study-patterns', 'eeat-author-schema', 'eeat-topical-authority', 'eeat-technical-vocabulary',
  'eeat-expert-hedging', 'eeat-methodology-transparency', 'eeat-author-social', 'eeat-organization',
  'eeat-published-works', 'eeat-expert-sourcing', 'eeat-editorial-review', 'eeat-source-quality',
  'eeat-ymyl-compliance', 'eeat-conflict-disclosure', 'intent-transactional-elements', 'intent-commercial-elements',
  'intent-navigational-clarity', 'intent-format-match', 'intent-signal-density', 'intent-signal-distribution',
  'intent-depth-match', 'intent-mixed-warning', 'intent-cta-alignment', 'intent-snippet-readiness',
  'intent-schema-readiness', 'intent-paa-coverage', 'intent-satisfaction-score', 'intent-funnel-position',
  'intent-related-coverage', 'intent-engagement-signals', 'aeo-direct-answer', 'aeo-faq-section',
  'aeo-fact-density', 'aeo-tldr-summary', 'aeo-concise-answers', 'aeo-structured-data-hints',
  'aeo-citation-readiness', 'aeo-entity-coverage'
];

const NARROW_CHARS = new Set('ijlI1|!.,:;\'"`()[] ');
const WIDE_CHARS = new Set('WMQGOm@#%&');

function pickMsg(lang, enMsg, idMsg) {
  return lang === 'en' ? enMsg : idMsg;
}

function createBadInputError(message, code) {
  const err = new Error(message);
  err.code = code;
  err.statusCode = 400;
  return err;
}

/**
 * Deterministically estimate Google SERP title width in pixels (20px Arial approximation).
 */
export function estimateTitlePixelWidth(title) {
  const clean = cleanPlainText(title);
  if (!clean) return 0;
  let width = 0;
  for (const ch of clean) {
    if (NARROW_CHARS.has(ch)) width += 5.5;
    else if (WIDE_CHARS.has(ch)) width += 16.5;
    else if (/[A-Z]/.test(ch)) width += 12.5;
    else width += 9.8;
  }
  return Math.round(width);
}

function parseSecondaryItems(rawSecondary) {
  const norm = normalizeSecondaryKeywords(rawSecondary);
  if (!norm.error) return norm.items;
  return cleanPlainText(rawSecondary).split(',').map((s) => s.trim()).filter(Boolean).slice(0, SEO_SECONDARY_KW_MAX_ITEMS);
}

async function resolveSettingsSafe(deps) {
  if (deps.settings && typeof deps.settings === 'object') return { settings: deps.settings, degraded: false };
  try {
    return { settings: (await (deps.settingModel || settingModel).getAll()) || {}, degraded: false };
  } catch (err) {
    logger.warn(`seoContentAnalyzerService settings fallback: ${err.message}`);
    return { settings: {}, degraded: true };
  }
}

function resolvePageDefaultMeta(slot, lang, settings, locales) {
  const def = resolveDefaultPageSeo(slot, lang, settings, locales);
  if (!def) throw createBadInputError(`Slot halaman tidak valid: ${String(slot)}`, 'INVALID_SEO_SLOT');
  return { title: def.title, description: def.description };
}

function pickSiteDefaultDesc(settings, lang) {
  const safe = settings || {};
  const raw = lang === 'en' ? safe.meta_description_en : safe.meta_description_id;
  return raw || DEFAULT_ENTITY_DESC;
}

function resolveEntityDefaultMeta(input, lang, settings) {
  const company = settings?.company_name || DEFAULT_COMPANY_NAME;
  const heading = cleanPlainText(input.heading);
  const shortDesc = cleanPlainText(input.shortDescription);
  return {
    title: heading ? `${heading} | ${company}` : company,
    description: (shortDesc || pickSiteDefaultDesc(settings, lang)).slice(0, SEO_META_DESC_MAX_LEN)
  };
}

function resolveEffectiveMeta(input, lang, settings, locales) {
  const rawTitle = cleanPlainText(input.title);
  const rawDesc = cleanPlainText(input.description);
  const defaults = input.sourceType === 'page'
    ? resolvePageDefaultMeta(input.slot, lang, settings, locales)
    : resolveEntityDefaultMeta(input, lang, settings);
  return {
    title: rawTitle || defaults.title,
    description: rawDesc || defaults.description,
    usingDefaultTitle: !rawTitle,
    usingDefaultDescription: !rawDesc
  };
}

function buildCheck(id, status, labelKey, detail, weight) {
  return { id, status, labelKey, detail: cleanPlainText(detail), weight };
}

function evaluateTitleCheck(meta, pixelEst, lang) {
  const len = meta.title.length;
  if (!len) return buildCheck('title-length', 'poor', 'admin_seo_analyzer.check_title_length', pickMsg(lang, 'SEO title is empty.', 'Judul SEO masih kosong.'), 10);
  if (pixelEst.isWarning || len > SEO_META_TITLE_MAX_LEN) {
    return buildCheck('title-length', 'ok', 'admin_seo_analyzer.check_title_length',
      pickMsg(lang, `Title is ${len} chars (${pixelEst.px}px), exceeding ${TITLE_MAX_RECOMMENDED_PX}px SERP limit.`,
        `Judul ${len} karakter (${pixelEst.px}px), berisiko terpotong di atas ${TITLE_MAX_RECOMMENDED_PX}px.`), 10);
  }
  const status = len >= 30 ? 'good' : 'ok';
  const detail = len >= 30
    ? pickMsg(lang, `Title length is optimal (${len} chars, ${pixelEst.px}px).`, `Panjang judul optimal (${len} karakter, ${pixelEst.px}px).`)
    : pickMsg(lang, `Title is short (${len} chars). Aim for 30-70 chars.`, `Judul terlalu singkat (${len} karakter). Idealnya 30-70 karakter.`);
  return buildCheck('title-length', status, 'admin_seo_analyzer.check_title_length', detail, 10);
}

function evaluateMetaDescCheck(meta, lang) {
  const len = meta.description.length;
  if (!len) return buildCheck('meta-description-length', 'poor', 'admin_seo_analyzer.check_meta_desc_length', pickMsg(lang, 'Meta description is empty.', 'Deskripsi SEO masih kosong.'), 10);
  const optimal = len >= 120 && len <= SEO_META_DESC_MAX_LEN;
  const detail = optimal
    ? pickMsg(lang, `Meta description length is optimal (${len} chars).`, `Panjang deskripsi SEO optimal (${len} karakter).`)
    : pickMsg(lang, `Meta description is ${len} chars. Aim for 120-160 chars.`, `Deskripsi SEO ${len} karakter. Disarankan 120-160 karakter.`);
  return buildCheck('meta-description-length', optimal ? 'good' : 'ok', 'admin_seo_analyzer.check_meta_desc_length', detail, 10);
}

function evaluateH1Check(h1List, lang) {
  const count = h1List.length;
  if (count === 1) return buildCheck('h1-presence', 'good', 'admin_seo_analyzer.check_h1_presence', pickMsg(lang, 'Page has exactly one H1 heading.', 'Halaman memiliki tepat satu heading H1.'), 10);
  return buildCheck('h1-presence', count === 0 ? 'poor' : 'ok', 'admin_seo_analyzer.check_h1_presence',
    pickMsg(lang, `Found ${count} H1 headings; aim for exactly one.`, `Ditemukan ${count} heading H1; idealnya tepat satu.`), 10);
}

function evaluateWordCountCheck(wordCount, lang) {
  const words = wordCount || 0;
  const status = words >= 300 ? 'good' : (words >= 100 ? 'ok' : 'poor');
  return buildCheck('word-count', status, 'admin_seo_analyzer.check_word_count', pickMsg(lang, `Content has ${words} words.`, `Konten berisi ${words} kata.`), 10);
}

function evaluateImageAltCheck(images, engineMap, lang) {
  if (images.length === 0) return buildCheck('image-alt', 'poor', 'admin_seo_analyzer.check_image_alt', pickMsg(lang, 'No images found in content.', 'Belum ada gambar terdeteksi di konten.'), 10);
  const eng = engineMap.get('image-alt')?.status;
  const status = eng === 'good' || eng === 'ok' ? eng : 'poor';
  const detail = status === 'good'
    ? pickMsg(lang, 'All images include alt text.', 'Semua gambar sudah memiliki atribut alt.')
    : pickMsg(lang, 'Some images are missing alt attributes.', 'Sebagian gambar belum memiliki atribut alt.');
  return buildCheck('image-alt', status, 'admin_seo_analyzer.check_image_alt', detail, 10);
}

function evaluateDensityCheck(bodyText, wordCount, focusKw, lang) {
  const bodyWords = normalizeTokenText(bodyText).split(/\s+/).filter(Boolean).length;
  const totalWords = Math.max(wordCount || 0, bodyWords);
  const kwWords = Math.max(1, normalizeTokenText(focusKw).split(/\s+/).filter(Boolean).length);
  const hits = countPhraseOccurrences(bodyText, focusKw, lang);
  const density = totalWords > 0 ? Math.round(((hits * kwWords) / totalWords) * 1000) / 10 : 0;
  const poor = hits === 0 || density > 3.5;
  const status = poor ? 'poor' : (density >= 0.5 && density <= 2.5 ? 'good' : 'ok');
  const check = buildCheck('keyphrase-density', status, 'admin_seo_analyzer.check_keyphrase_density',
    pickMsg(lang, `Keyphrase density is ${density}% (${hits} matches).`, `Kepadatan kata kunci ${density}% (${hits} kemunculan).`), 8);
  return { check, hits };
}

function buildInvalidKeyphraseCheck(reason, lang) {
  if (reason === 'too_short') {
    return buildCheck('focus-keyphrase', 'poor', 'admin_seo_analyzer.check_focus_keyphrase',
      pickMsg(lang, `Focus keyphrase must be at least ${FOCUS_KEYPHRASE_MIN_LEN} characters.`,
        `Focus Keyphrase tidak valid: minimal ${FOCUS_KEYPHRASE_MIN_LEN} karakter.`), 35);
  }
  if (reason === 'stopword') {
    return buildCheck('focus-keyphrase', 'poor', 'admin_seo_analyzer.check_focus_keyphrase',
      pickMsg(lang, 'Focus keyphrase cannot consist only of common conjunctions or stop words.',
        'Focus Keyphrase tidak valid: tidak boleh hanya berupa kata sambung umum.'), 35);
  }
  return buildCheck('focus-keyphrase', 'poor', 'admin_seo_analyzer.check_focus_keyphrase',
    pickMsg(lang, 'Focus keyphrase is not set yet.', 'Focus Keyphrase belum diisi.'), 35);
}

function evaluateKeyphrasePlacementChecks(meta, content, focusKw, lang) {
  const validation = validateFocusKeyphrase(focusKw, lang);
  if (!validation.valid) {
    return { checks: [buildInvalidKeyphraseCheck(validation.reason, lang)], scoreCap: SCORE_CAP_INVALID_KEYPHRASE };
  }
  const specs = [
    ['title-keyphrase', 'admin_seo_analyzer.check_title_keyphrase', hasPhraseMatch(meta.title, focusKw, lang), 10, 'SEO title', 'judul SEO'],
    ['meta-description-keyphrase', 'admin_seo_analyzer.check_meta_desc_keyphrase', hasPhraseMatch(meta.description, focusKw, lang), 10, 'meta description', 'deskripsi SEO'],
    ['h1-keyphrase', 'admin_seo_analyzer.check_h1_keyphrase', content.h1.some((h) => hasPhraseMatch(h, focusKw, lang)), 10, 'H1 heading', 'heading H1'],
    ['heading-keyphrase', 'admin_seo_analyzer.check_heading_keyphrase', content.h2h3.some((h) => hasPhraseMatch(h, focusKw, lang)), 8, 'H2/H3 subheadings', 'subjudul H2/H3'],
    ['keyphrase-introduction', 'admin_seo_analyzer.check_keyphrase_intro', hasPhraseMatch(content.firstParagraph, focusKw, lang), 8, 'first paragraph', 'paragraf pembuka']
  ];
  const list = specs.map(([id, key, matched, weight, enLbl, idLbl]) => buildCheck(
    id, matched ? 'good' : 'poor', key,
    pickMsg(lang, `Focus keyphrase ${matched ? 'found' : 'missing'} in ${enLbl}.`, `Focus Keyphrase ${matched ? 'ditemukan' : 'belum ada'} di ${idLbl}.`),
    weight
  ));
  const { check: densityCheck, hits } = evaluateDensityCheck(content.bodyText, content.wordCount, focusKw, lang);
  list.push(densityCheck);
  list.push(evaluateKeyphraseDistributionCheck(content.bodyText, focusKw, lang));
  if (content.images.length > 0) {
    const altMatch = content.images.some((img) => hasPhraseMatch(img.alt, focusKw, lang));
    list.push(buildCheck('image-keyphrase', altMatch ? 'good' : 'ok', 'admin_seo_analyzer.check_image_keyphrase',
      pickMsg(lang, `Focus keyphrase ${altMatch ? 'found' : 'not found'} in image alt.`, `Focus Keyphrase ${altMatch ? 'ditemukan' : 'belum ada'} di alt gambar.`), 6));
  }
  return { checks: list, scoreCap: hits === 0 ? SCORE_CAP_ZERO_OCCURRENCES : null };
}

function evaluateSecondaryCheck(meta, content, items, lang) {
  if (items.length === 0) {
    return buildCheck('secondary-keyphrases', 'ok', 'admin_seo_analyzer.check_secondary_keyphrases',
      pickMsg(lang, 'Optional: add up to 5 secondary keywords.', 'Opsional: tambahkan hingga 5 Secondary Keywords.'), 6);
  }
  const combined = [meta.title, meta.description, ...content.h1, ...content.h2h3, content.bodyText, ...content.images.map((i) => i.alt)].join(' ');
  const matched = items.filter((kw) => hasPhraseMatch(combined, kw, lang));
  const status = matched.length === items.length ? 'good' : (matched.length > 0 ? 'ok' : 'poor');
  return buildCheck('secondary-keyphrases', status, 'admin_seo_analyzer.check_secondary_keyphrases',
    pickMsg(lang, `${matched.length} of ${items.length} secondary keywords found.`, `${matched.length} dari ${items.length} Secondary Keywords ditemukan di halaman.`), 10);
}

function computeScoreAndSummary(weightedChecks, scoreCap = null) {
  let earned = 0;
  let totalWeight = 0;
  const summary = { good: 0, ok: 0, poor: 0 };
  const checks = weightedChecks.map((item) => {
    summary[item.status] += 1;
    totalWeight += item.weight;
    if (item.status === 'good') earned += item.weight;
    else if (item.status === 'ok') earned += item.weight * 0.5;
    return { id: item.id, status: item.status, labelKey: item.labelKey, detail: item.detail };
  });
  let score = totalWeight > 0 ? Math.max(0, Math.min(100, Math.round((earned / totalWeight) * 100))) : 0;
  if (typeof scoreCap === 'number') score = Math.min(score, scoreCap);
  const grade = score >= 80 ? 'good' : (score >= 50 ? 'ok' : 'poor');
  return { score, grade, checks, summary };
}

async function loadTargetContent(input, lang, deps) {
  if (input.sourceType === 'page') return (deps.extractStaticPageContent || extractStaticPageContent)(input.slot, lang, deps.contentDeps);
  return (deps.extractEntityFormContent || extractEntityFormContent)({
    heading: input.heading, shortDescription: input.shortDescription, rawHtml: input.rawHtml, coverImage: input.coverImage, coverAlt: input.coverAlt
  });
}

function runEngineAndChecks({ meta, content, focusKw, secondaryItems, slot, sourceType, lang, deps }) {
  const engineFn = deps.analyzeContent || analyzeContent;
  const engineRes = engineFn({
    title: meta.title, metaDescription: meta.description, focusKeyphrase: focusKw,
    secondaryKeyphrases: secondaryItems, content: content.htmlContent, images: content.images, slug: slot || ''
  }, { disabledChecks: DISABLED_ENGINE_CHECKS });
  const engineMap = new Map((engineRes?.results || []).map((r) => [r.id, r]));
  const px = estimateTitlePixelWidth(meta.title);
  const titlePixelEstimate = { px, maxRecommendedPx: TITLE_MAX_RECOMMENDED_PX, isWarning: px > TITLE_MAX_RECOMMENDED_PX };
  const { checks: keyphraseChecks, scoreCap } = evaluateKeyphrasePlacementChecks(meta, content, focusKw, lang);
  const weighted = [
    evaluateTitleCheck(meta, titlePixelEstimate, lang),
    evaluateMetaDescCheck(meta, lang),
    evaluateH1Check(content.h1, lang),
    evaluateWordCountCheck(content.wordCount, lang),
    evaluateImageAltCheck(content.images, engineMap, lang),
    ...keyphraseChecks,
    evaluateSecondaryCheck(meta, content, secondaryItems, lang),
    evaluateInternalLinksCheck(content.links, lang),
    evaluateExternalLinksCheck(content.links, sourceType, lang)
  ];
  return { titlePixelEstimate, ...computeScoreAndSummary(weighted, scoreCap) };
}

function normalizeAnalyzeInput(input) {
  const safeInput = input && typeof input === 'object' ? input : {};
  if (!ALLOWED_SOURCE_TYPES.has(safeInput.sourceType)) {
    throw createBadInputError(`sourceType tidak valid: ${String(safeInput.sourceType)}`, 'INVALID_SOURCE_TYPE');
  }
  return { safeInput, lang: String(safeInput.lang || '').toLowerCase() === 'en' ? 'en' : 'id' };
}

/**
 * Analyze SEO quality for a static page or entity form payload (ID/EN).
 */
export async function analyzeSeoContent(input = {}, deps = {}) {
  const { safeInput, lang } = normalizeAnalyzeInput(input);
  const { settings, degraded: settingsDegraded } = await resolveSettingsSafe(deps);
  const effectiveMeta = resolveEffectiveMeta(safeInput, lang, settings, deps.locales);
  const content = await loadTargetContent(safeInput, lang, deps);
  const focusKw = normalizeFocusKeyphrase(safeInput.focusKeyphrase).value;
  const secondaryItems = parseSecondaryItems(safeInput.secondaryKeywords);
  const analysis = runEngineAndChecks({
    meta: effectiveMeta, content, focusKw, secondaryItems,
    slot: safeInput.slot, sourceType: safeInput.sourceType, lang, deps
  });
  const readability = (deps.analyzeReadability || analyzeReadability)(content, lang, { sourceType: safeInput.sourceType });

  return {
    score: analysis.score, grade: analysis.grade, lang, effectiveMeta,
    titlePixelEstimate: analysis.titlePixelEstimate, checks: analysis.checks,
    summary: analysis.summary, readability,
    degraded: Boolean(settingsDegraded || content.degraded)
  };
}
