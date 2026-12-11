import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';

import {
  STEM_CACHE_MAX_ENTRIES,
  stemIndonesianText,
  stemIndonesianPhrase,
  clearStemCache,
  getStemCacheSize
} from '../utils/indonesianStemmer.js';
import {
  TITLE_MAX_RECOMMENDED_PX,
  analyzeSeoContent
} from '../services/seoContentAnalyzerService.js';
import {
  SCORE_CAP_INVALID_KEYPHRASE,
  SCORE_CAP_ZERO_OCCURRENCES,
  hasPhraseMatch,
  validateFocusKeyphrase
} from '../utils/seoKeyphraseMatcher.js';

function createStubContentDeps(overrides = {}) {
  return {
    settings: {
      company_name: 'PT Euodoo Plastic',
      meta_description_id: 'PT Euodoo Plastic memproduksi kantong plastik 100% degradable sejak 1990 untuk kebutuhan retail dan industri.',
      meta_description_en: 'PT Euodoo Plastic manufactures 100% degradable eco-friendly plastic bags since 1990 for retail and industrial needs.'
    },
    extractStaticPageContent: async (slot, lang) => ({
      htmlContent: lang === 'en'
        ? '<h1>Eco Friendly Plastic Bags</h1><p>We produce degradable plastic bags for modern retail.</p><h2>Product Advantages</h2><p>High quality manufacturing since 1990.</p>'
        : '<h1>Memproduksi Kantong Plastik Ramah Lingkungan</h1><p>Kami memproduksi kantong plastik degradable untuk retail modern dan industri.</p><h2>Keunggulan Memproduksi Kantong Plastik</h2><p>Manufaktur berkualitas tinggi sejak 1990 dengan teknologi ramah lingkungan.</p>',
      h1: [lang === 'en' ? 'Eco Friendly Plastic Bags' : 'Memproduksi Kantong Plastik Ramah Lingkungan'],
      h2h3: [lang === 'en' ? 'Product Advantages' : 'Keunggulan Memproduksi Kantong Plastik'],
      firstParagraph: lang === 'en'
        ? 'We produce degradable plastic bags for modern retail.'
        : 'Kami memproduksi kantong plastik degradable untuk retail modern dan industri.',
      bodyText: lang === 'en'
        ? 'Eco Friendly Plastic Bags We produce degradable plastic bags for modern retail. Product Advantages High quality manufacturing since 1990.'
        : 'Memproduksi Kantong Plastik Ramah Lingkungan Kami memproduksi kantong plastik degradable untuk retail modern dan industri. Keunggulan Kantong Plastik Manufaktur berkualitas tinggi sejak 1990 dengan teknologi ramah lingkungan.',
      wordCount: 320,
      images: [
        {
          src: '/images/hero.webp',
          alt: lang === 'en' ? 'Eco friendly plastic bag manufacturing' : 'Pabrik memproduksi kantong plastik'
        }
      ],
      cachedAt: 1000,
      degraded: false,
      ...overrides
    })
  };
}

describe('T-550: indonesianStemmer & seoContentAnalyzerService', () => {
  beforeEach(() => {
    clearStemCache();
  });

  it('stems Indonesian affixed words with cache cap <= 2000 and preserves alphanumeric codes', () => {
    assert.equal(STEM_CACHE_MAX_ENTRIES, 2000);
    assert.equal(stemIndonesianPhrase('Memproduksi Kemasan Berkelanjutan'), 'produksi kemas lanjut');
    assert.equal(stemIndonesianText('ISO 9001 untuk bisnis B2B dan 100% degradable'), 'iso 9001 untuk bisnis b2b dan 100 degradable');
    assert.ok(getStemCacheSize() > 0 && getStemCacheSize() <= STEM_CACHE_MAX_ENTRIES);

    for (let i = 0; i < 2050; i += 1) {
      stemIndonesianText(`katauji${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + ((i >> 4) % 26))}${i}`);
    }
    assert.ok(getStemCacheSize() <= STEM_CACHE_MAX_ENTRIES);
  });

  it('evaluates Indonesian affixed words via sastrawijs stemming across title, desc, headings, intro, density, and alt', async () => {
    const deps = createStubContentDeps();
    const result = await analyzeSeoContent({
      sourceType: 'page',
      slot: 'home',
      lang: 'id',
      title: 'Memproduksi Kantong Plastik Terbaik | PT Euodoo Plastic',
      description: 'PT Euodoo memproduksi kantong plastik ramah lingkungan berkualitas tinggi untuk kebutuhan supermarket dan industri modern Indonesia.',
      focusKeyphrase: 'produksi kantong',
      secondaryKeywords: 'ramah lingkungan, manufaktur berkualitas'
    }, deps);

    assert.equal(result.lang, 'id');
    assert.equal(result.degraded, false);
    assert.ok(result.score >= 80 && result.score <= 100, `Expected good score, got ${result.score}`);
    assert.equal(result.grade, 'good');
    assert.equal(result.effectiveMeta.usingDefaultTitle, false);
    assert.equal(result.effectiveMeta.usingDefaultDescription, false);
    assert.equal(result.titlePixelEstimate.maxRecommendedPx, TITLE_MAX_RECOMMENDED_PX);
    assert.equal(result.titlePixelEstimate.isWarning, false);

    const byId = new Map(result.checks.map((c) => [c.id, c]));
    assert.equal(byId.get('title-keyphrase')?.status, 'good');
    assert.equal(byId.get('meta-description-keyphrase')?.status, 'good');
    assert.equal(byId.get('h1-keyphrase')?.status, 'good');
    assert.equal(byId.get('heading-keyphrase')?.status, 'good');
    assert.equal(byId.get('keyphrase-introduction')?.status, 'good');
    assert.equal(byId.get('image-keyphrase')?.status, 'good');
    assert.equal(byId.get('secondary-keyphrases')?.status, 'good');
  });

  it('evaluates English content using @power-seo/content-analysis without Indonesian stemming', async () => {
    const deps = createStubContentDeps();
    const result = await analyzeSeoContent({
      sourceType: 'page',
      slot: 'products',
      lang: 'en',
      title: 'Eco Friendly Plastic Bags Catalog | PT Euodoo Plastic',
      description: 'Explore our eco friendly plastic bags catalog manufactured with 100% degradable technology for modern retail and industrial sectors.',
      focusKeyphrase: 'plastic bags',
      secondaryKeywords: 'degradable, modern retail'
    }, deps);

    assert.equal(result.lang, 'en');
    assert.ok(result.score >= 0 && result.score <= 100);
    assert.ok(['poor', 'ok', 'good'].includes(result.grade));
    const byId = new Map(result.checks.map((c) => [c.id, c]));
    assert.equal(byId.get('title-keyphrase')?.status, 'good');
    assert.equal(byId.get('secondary-keyphrases')?.status, 'good');
    assert.equal(result.summary.good + result.summary.ok + result.summary.poor, result.checks.length);
  });

  it('resolves system default title and description when custom meta fields are empty', async () => {
    const deps = createStubContentDeps();
    const result = await analyzeSeoContent({
      sourceType: 'page',
      slot: 'about',
      lang: 'id',
      title: '',
      description: '',
      focusKeyphrase: 'pt euodoo',
      secondaryKeywords: ''
    }, deps);

    assert.equal(result.effectiveMeta.usingDefaultTitle, true);
    assert.equal(result.effectiveMeta.usingDefaultDescription, true);
    assert.ok(result.effectiveMeta.title.includes('PT Euodoo Plastic'));
    assert.ok(result.effectiveMeta.description.includes('degradable'));
  });

  it('analyzes entity form content (product & post), evaluates secondary keywords partial/poor, and flags >580px title', async () => {
    const longPixelTitle = 'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW';
    const richParagraph = Array(110).fill('kantong plastik ramah lingkungan').join(' ');

    const productResult = await analyzeSeoContent({
      sourceType: 'product',
      entityId: 42,
      lang: 'id',
      title: longPixelTitle,
      description: '',
      focusKeyphrase: 'kantong plastik',
      secondaryKeywords: 'ramah lingkungan, tidak ditemukan sama sekali',
      heading: 'Kantong Plastik Ramah Lingkungan',
      shortDescription: 'Kantong plastik 100% degradable untuk supermarket.',
      rawHtml: `<h2>Spesifikasi Kantong Plastik</h2><p>${richParagraph}</p>`,
      coverImage: '/uploads/hdpe.webp',
      coverAlt: 'Foto kantong plastik'
    }, createStubContentDeps());

    assert.equal(productResult.titlePixelEstimate.maxRecommendedPx, 580);
    assert.equal(productResult.titlePixelEstimate.isWarning, true);
    assert.equal(productResult.effectiveMeta.usingDefaultDescription, true);
    assert.equal(productResult.effectiveMeta.description, 'Kantong plastik 100% degradable untuk supermarket.');

    const byId = new Map(productResult.checks.map((c) => [c.id, c]));
    assert.equal(byId.get('secondary-keyphrases')?.status, 'ok');
    assert.equal(byId.get('title-length')?.status, 'ok');

    for (const check of productResult.checks) {
      assert.equal(typeof check.id, 'string');
      assert.equal(typeof check.labelKey, 'string');
      assert.ok(['good', 'ok', 'poor'].includes(check.status));
      assert.equal(/[<>]/.test(check.detail), false, `Detail must be plain CSP-safe text: ${check.detail}`);
    }

    const poorResult = await analyzeSeoContent({
      sourceType: 'post',
      lang: 'id',
      title: '',
      description: '',
      focusKeyphrase: '',
      secondaryKeywords: 'tidak ada',
      heading: 'Berita',
      rawHtml: '<p>Singkat.</p>'
    }, createStubContentDeps());

    assert.equal(poorResult.grade, 'poor');
    assert.ok(poorResult.score < 50);
  });

  it('Bug 1: enforces strict whole-word boundary matching across all placement checks and density without substring contradiction', async () => {
    assert.equal(hasPhraseMatch('PT Euodoo Plastic memproduksi kantong plastik', 'pl', 'id'), false);
    assert.equal(hasPhraseMatch('PT Euodoo Plastic memproduksi kantong plastik', 'plas', 'id'), false);
    assert.equal(hasPhraseMatch('Eco Friendly Plastic Bags', 'pl', 'en'), false);
    assert.equal(hasPhraseMatch('Eco Friendly Plastic Bags', 'plas', 'en'), false);
    assert.equal(hasPhraseMatch('PT Euodoo Plastic memproduksi kantong plastik', 'plastik', 'id'), true);

    const deps = createStubContentDeps();
    const res = await analyzeSeoContent({
      sourceType: 'page',
      slot: 'home',
      lang: 'id',
      title: 'Produsen Kantong Plastik Terbaik | PT Euodoo Plastic',
      description: 'PT Euodoo memproduksi kantong plastik ramah lingkungan berkualitas tinggi untuk kebutuhan supermarket dan industri modern Indonesia.',
      focusKeyphrase: 'plas',
      secondaryKeywords: 'plas'
    }, deps);

    const byId = new Map(res.checks.map((c) => [c.id, c]));
    assert.equal(byId.get('title-keyphrase')?.status, 'poor');
    assert.equal(byId.get('meta-description-keyphrase')?.status, 'poor');
    assert.equal(byId.get('h1-keyphrase')?.status, 'poor');
    assert.equal(byId.get('heading-keyphrase')?.status, 'poor');
    assert.equal(byId.get('keyphrase-introduction')?.status, 'poor');
    assert.equal(byId.get('keyphrase-density')?.status, 'poor');
    assert.match(byId.get('keyphrase-density')?.detail || '', /0% \(0 kemunculan\)/);
    assert.equal(byId.get('image-keyphrase')?.status, 'ok');
    assert.equal(byId.get('secondary-keyphrases')?.status, 'poor');
    assert.ok(res.score <= SCORE_CAP_ZERO_OCCURRENCES, `Expected score <= 48, got ${res.score}`);
    assert.equal(res.grade, 'poor');
  });

  it('Bug 2: rejects <3-char or stop-word keyphrases (cap <= 35) and caps valid 0-occurrence keyphrases at <= 48', async () => {
    assert.deepEqual(validateFocusKeyphrase('pl', 'id'), { valid: false, reason: 'too_short' });
    assert.deepEqual(validateFocusKeyphrase('a b', 'id'), { valid: false, reason: 'too_short' });
    assert.deepEqual(validateFocusKeyphrase('---', 'id'), { valid: false, reason: 'too_short' });
    assert.deepEqual(validateFocusKeyphrase('dan', 'id'), { valid: false, reason: 'stopword' });
    assert.deepEqual(validateFocusKeyphrase('yang', 'id'), { valid: false, reason: 'stopword' });
    assert.deepEqual(validateFocusKeyphrase('untuk', 'id'), { valid: false, reason: 'stopword' });
    assert.deepEqual(validateFocusKeyphrase('dan atau', 'id'), { valid: false, reason: 'stopword' });
    assert.deepEqual(validateFocusKeyphrase('and', 'en'), { valid: false, reason: 'stopword' });
    assert.deepEqual(validateFocusKeyphrase('the', 'en'), { valid: false, reason: 'stopword' });
    assert.deepEqual(validateFocusKeyphrase('for the', 'en'), { valid: false, reason: 'stopword' });
    assert.deepEqual(validateFocusKeyphrase('kantong plastik untuk retail', 'id'), { valid: true, reason: null });

    const deps = createStubContentDeps();
    const shortRes = await analyzeSeoContent({
      sourceType: 'page',
      slot: 'home',
      lang: 'id',
      title: 'Produsen Kantong Plastik Terbaik | PT Euodoo Plastic',
      description: 'PT Euodoo memproduksi kantong plastik ramah lingkungan berkualitas tinggi untuk kebutuhan supermarket dan industri modern Indonesia.',
      focusKeyphrase: 'pl',
      secondaryKeywords: 'kantong plastik'
    }, deps);
    assert.ok(shortRes.score <= SCORE_CAP_INVALID_KEYPHRASE, `Expected score <= 35 for 'pl', got ${shortRes.score}`);
    assert.equal(shortRes.grade, 'poor');
    assert.equal(shortRes.checks.find((c) => c.id === 'focus-keyphrase')?.status, 'poor');
    assert.equal(shortRes.checks.find((c) => c.id === 'title-keyphrase'), undefined);

    const stopwordRes = await analyzeSeoContent({
      sourceType: 'page',
      slot: 'home',
      lang: 'id',
      title: 'Produsen Kantong Plastik Terbaik | PT Euodoo Plastic',
      description: 'PT Euodoo memproduksi kantong plastik ramah lingkungan berkualitas tinggi untuk kebutuhan supermarket dan industri modern Indonesia.',
      focusKeyphrase: 'dan',
      secondaryKeywords: 'kantong plastik'
    }, deps);
    assert.ok(stopwordRes.score <= SCORE_CAP_INVALID_KEYPHRASE, `Expected score <= 35 for 'dan', got ${stopwordRes.score}`);
    assert.equal(stopwordRes.grade, 'poor');
    assert.equal(stopwordRes.checks.find((c) => c.id === 'focus-keyphrase')?.status, 'poor');

    const zeroOccurrenceRes = await analyzeSeoContent({
      sourceType: 'page',
      slot: 'home',
      lang: 'id',
      title: 'Sepatu Olahraga Terbaik | PT Euodoo Plastic Indonesia',
      description: 'Temukan sepatu olahraga berkualitas tinggi dengan bahan pilihan terbaik untuk kebutuhan retail modern dan industri nasional masa kini.',
      focusKeyphrase: 'sepatu olahraga',
      secondaryKeywords: 'kantong plastik'
    }, deps);
    assert.ok(zeroOccurrenceRes.score <= SCORE_CAP_ZERO_OCCURRENCES, `Expected score <= 48 for 0 body occurrences, got ${zeroOccurrenceRes.score}`);
    assert.equal(zeroOccurrenceRes.grade, 'poor');
    assert.match(zeroOccurrenceRes.checks.find((c) => c.id === 'keyphrase-density')?.detail || '', /0% \(0 kemunculan\)/);
  });

  it('Bug 3: recognizes Indonesian affixed words via sastrawijs including K/S nasal assimilation and ter- prefixes', async () => {
    assert.equal(stemIndonesianText('mengemas pengemasan terkemas kemasan'), 'kemas kemas kemas kemas');
    assert.equal(stemIndonesianText('mengenal pengenalan terkenal dikenal'), 'kenal kenal kenal kenal');
    assert.equal(stemIndonesianText('mengendalikan pengendalian terkendali dikendalikan'), 'kendali kendali kendali kendali');
    assert.equal(stemIndonesianText('menyambut penyambutan tersambut'), 'sambut sambut sambut');
    assert.equal(stemIndonesianText('terpenuhi memenuhi pemenuhan'), 'penuh penuh penuh');
    assert.equal(stemIndonesianText('mengisi pengisian menguji mengelola'), 'isi isi uji kelola');

    const affixedDeps = createStubContentDeps({
      htmlContent: '<h1>Solusi Mengemas Produk Modern</h1><p>Layanan pengemasan ramah lingkungan untuk bisnis Anda.</p><h2>Standar Terkemas Higienis</h2><p>Setiap kemasan dikemas rapi.</p>',
      h1: ['Solusi Mengemas Produk Modern'],
      h2h3: ['Standar Terkemas Higienis'],
      firstParagraph: 'Layanan pengemasan ramah lingkungan untuk bisnis Anda.',
      bodyText: 'Solusi Mengemas Produk Modern Layanan pengemasan ramah lingkungan untuk bisnis Anda. Standar Terkemas Higienis Setiap kemasan dikemas rapi.',
      wordCount: 320,
      images: [{ src: '/images/pack.webp', alt: 'Proses pengemasan kantong modern' }]
    });

    const result = await analyzeSeoContent({
      sourceType: 'page',
      slot: 'home',
      lang: 'id',
      title: 'Solusi Mengemas Ramah Lingkungan | PT Euodoo Plastic',
      description: 'PT Euodoo menyediakan layanan pengemasan modern yang terkemas higienis dan ramah lingkungan bagi retail modern serta sektor industri.',
      focusKeyphrase: 'kemas',
      secondaryKeywords: 'lingkungan, higienis'
    }, affixedDeps);

    const byId = new Map(result.checks.map((c) => [c.id, c]));
    assert.equal(byId.get('title-keyphrase')?.status, 'good');
    assert.equal(byId.get('meta-description-keyphrase')?.status, 'good');
    assert.equal(byId.get('h1-keyphrase')?.status, 'good');
    assert.equal(byId.get('heading-keyphrase')?.status, 'good');
    assert.equal(byId.get('keyphrase-introduction')?.status, 'good');
    assert.equal(byId.get('image-keyphrase')?.status, 'good');
    assert.equal(byId.get('keyphrase-density')?.status, 'good');
    assert.ok(result.score >= 80, `Expected good score with affixed matches, got ${result.score}`);
    assert.equal(result.grade, 'good');
  });
});
