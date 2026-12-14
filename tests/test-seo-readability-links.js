import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  splitSentences,
  analyzeReadability
} from '../utils/seoReadabilityAnalyzer.js';
import {
  evaluateKeyphraseDistributionCheck,
  evaluateInternalLinksCheck,
  evaluateExternalLinksCheck
} from '../utils/seoDistributionLinksChecks.js';

function repeatWords(word, count) {
  return Array.from({ length: count }, () => word).join(' ');
}

function getCheck(result, id) {
  return result.checks.find((c) => c.id === id);
}

describe('T-559: seoReadabilityAnalyzer', () => {
  it('splitSentences protects ID/EN abbreviations and decimal numbers', () => {
    const idSentences = splitSentences([
      'PT. Euodoo dan CV. Mitra berdiri di Jl. Raya No. 12 dengan harga Rp. 15.500 serta tebal 0.5 mm. Dr. Budi menyetujui uji kualitas ini!'
    ]);
    assert.equal(idSentences.length, 2);
    assert.ok(idSentences[0].includes('PT. Euodoo'));
    assert.ok(idSentences[0].includes('0.5 mm'));
    assert.ok(idSentences[1].startsWith('Dr. Budi'));

    const enSentences = splitSentences([
      'Mr. Smith and Mrs. Jane at Euodoo Inc. and Partner Ltd. test materials, e.g. HDPE and i.e. recyclable film at 10.5 microns. Is quality consistent?'
    ]);
    assert.equal(enSentences.length, 2);
    assert.ok(enSentences[0].includes('e.g. HDPE'));
    assert.ok(enSentences[0].includes('10.5 microns'));
    assert.equal(enSentences[1], 'Is quality consistent?');
  });

  it('applies short-content guard (< 3 sentences) with neutral ok status and no false red penalty', () => {
    const res = analyzeReadability({
      paragraphs: ['PT. Euodoo memproduksi kemasan plastik berkualitas. Hubungi tim sales kami.']
    }, 'id');

    assert.equal(res.isShortContent, true);
    assert.equal(res.metrics.sentenceCount, 2);
    assert.equal(res.metrics.paragraphCount, 1);
    assert.equal(res.summary.poor, 0);
    assert.equal(getCheck(res, 'readability-sentence-length').status, 'ok');
    assert.equal(getCheck(res, 'readability-transition-words').status, 'ok');
    assert.equal(getCheck(res, 'readability-passive-voice').status, 'ok');
    assert.equal(getCheck(res, 'readability-consecutive-sentences').status, 'ok');
    assert.equal(getCheck(res, 'readability-paragraph-length').status, 'good');
  });

  it('evaluates ID readability accurately including non-passive di- exclusions and preposition di', () => {
    const res = analyzeReadability({
      paragraphs: [
        'Direktur divisi digital memimpin diskusi strategi distribusi di Jakarta. Selain itu, tim disiplin menjaga dimensi produk di pabrik dingin.',
        'Distributor modern memilih display kemasan dinamis karena diskon menarik. Oleh karena itu, seluruh lini retail tumbuh pesat.',
        'Karyawan melatih diri sejak dini agar inovasi selalu terjaga. Akhirnya, dinding gudang menampung stok baru secara aman.'
      ]
    }, 'id');

    assert.equal(res.isShortContent, false);
    assert.equal(res.metrics.sentenceCount, 6);
    assert.equal(res.metrics.passiveRatio, 0);
    assert.ok(res.metrics.transitionRatio >= 30);
    assert.equal(res.metrics.longSentenceRatio, 0);
    assert.equal(res.metrics.longParagraphCount, 0);
    assert.equal(res.metrics.consecutiveStartsCount, 0);
    assert.equal(res.score, 100);
    assert.equal(res.grade, 'good');
    assert.deepEqual(res.checks.map((c) => c.labelKey), [
      'admin_seo_analyzer.check_readability_sentence_length',
      'admin_seo_analyzer.check_readability_paragraph_length',
      'admin_seo_analyzer.check_readability_transition_words',
      'admin_seo_analyzer.check_readability_passive_voice',
      'admin_seo_analyzer.check_readability_consecutive_sentences'
    ]);
    for (const chk of res.checks) {
      assert.equal(/<[^>]+>/.test(chk.detail), false);
    }

    const passiveRes = analyzeReadability({
      paragraphs: [
        'Kantong plastik diproduksi setiap hari. Bahan baku diuji oleh teknisi. Kemasan dikirim ke supermarket. Kualitas dijaga ketat.'
      ]
    }, 'id');
    assert.equal(passiveRes.metrics.passiveRatio, 100);
    assert.equal(getCheck(passiveRes, 'readability-passive-voice').status, 'poor');
  });

  it('evaluates EN passive voice with adjective exclusions, transitions, sentence/paragraph length, and consecutive starts', () => {
    const activeEn = analyzeReadability({
      paragraphs: [
        'Our factory is located in Tangerang and our team is dedicated to quality. However, buyers are interested in recyclable bags.',
        'Therefore, customers are satisfied with our consistent delivery. Finally, retailers trust our packaging solutions.'
      ]
    }, 'en');
    assert.equal(activeEn.metrics.passiveRatio, 0);
    assert.equal(getCheck(activeEn, 'readability-passive-voice').status, 'good');
    assert.equal(getCheck(activeEn, 'readability-transition-words').status, 'good');

    const passiveEn = analyzeReadability({
      paragraphs: [
        'Packaging film is produced daily. Orders are widely shipped nationwide. Quality is strictly tested. Bags are made from HDPE.'
      ]
    }, 'en');
    assert.equal(passiveEn.metrics.passiveRatio, 100);
    assert.equal(getCheck(passiveEn, 'readability-passive-voice').status, 'poor');

    const longSentence = `${repeatWords('packaging', 22)}.`;
    const poorSentences = analyzeReadability({
      paragraphs: [`${longSentence} ${longSentence} Short sentence.`]
    }, 'en');
    assert.ok(poorSentences.metrics.longSentenceRatio > 35);
    assert.equal(getCheck(poorSentences, 'readability-sentence-length').status, 'poor');

    const okPara = analyzeReadability({
      paragraphs: [`${repeatWords('quality', 165)}. Short line. Another line.`]
    }, 'en');
    assert.equal(okPara.metrics.longParagraphCount, 1);
    assert.equal(getCheck(okPara, 'readability-paragraph-length').status, 'ok');

    const poorPara = analyzeReadability({
      paragraphs: [`${repeatWords('quality', 210)}. Short line. Another line.`]
    }, 'en');
    assert.equal(getCheck(poorPara, 'readability-paragraph-length').status, 'poor');

    const consecOne = analyzeReadability({
      paragraphs: ['Euodoo makes bags. Euodoo ships fast. Euodoo tests quality. Retail partners grow.']
    }, 'en');
    assert.equal(consecOne.metrics.consecutiveStartsCount, 1);
    assert.equal(getCheck(consecOne, 'readability-consecutive-sentences').status, 'ok');

    const consecTwo = analyzeReadability({
      paragraphs: ['Euodoo makes bags. Euodoo ships fast. Euodoo tests quality. Buyers order bulk. Buyers trust quality. Buyers return often.']
    }, 'en');
    assert.equal(consecTwo.metrics.consecutiveStartsCount, 2);
    assert.equal(getCheck(consecTwo, 'readability-consecutive-sentences').status, 'poor');
  });
});

describe('T-559: seoDistributionLinksChecks', () => {
  it('evaluates keyphrase distribution across 3 segments with <30-word guard and ID stemmer support', () => {
    const shortCheck = evaluateKeyphraseDistributionCheck('Kantong plastik ramah lingkungan untuk retail.', 'kantong plastik', 'id');
    assert.equal(shortCheck.id, 'keyphrase-distribution');
    assert.equal(shortCheck.labelKey, 'admin_seo_analyzer.check_keyphrase_distribution');
    assert.equal(shortCheck.status, 'ok');

    const filler = repeatWords('kemasan industri modern berkualitas tinggi', 3);
    const idAllThree = [
      `Kami memproduksi kantong ramah lingkungan ${filler}`,
      `Setiap pabrik memproduksi kantong ramah lingkungan ${filler}`,
      `Retail modern memilih produksi kantong ramah lingkungan ${filler}`
    ].join(' ');
    const goodDist = evaluateKeyphraseDistributionCheck(idAllThree, 'produksi kantong', 'id');
    assert.equal(goodDist.status, 'good');

    const idTwoOfThree = [
      `Kami memproduksi kantong ramah lingkungan ${filler}`,
      `${filler} ${filler}`,
      `Retail modern memilih produksi kantong ramah lingkungan ${filler}`
    ].join(' ');
    const okDist = evaluateKeyphraseDistributionCheck(idTwoOfThree, 'produksi kantong', 'id');
    assert.equal(okDist.status, 'ok');

    const enOneOfThree = [
      `Our biodegradable bag leads the market ${repeatWords('modern retail supply chain', 4)}`,
      `${repeatWords('durable packaging film quality', 5)}`,
      `${repeatWords('nationwide logistics warehouse partner', 5)}`
    ].join(' ');
    const poorDist = evaluateKeyphraseDistributionCheck(enOneOfThree, 'biodegradable bag', 'en');
    assert.equal(poorDist.status, 'poor');
  });

  it('evaluates internal and external links according to sourceType rules (Keputusan 5c)', () => {
    const internalGood = evaluateInternalLinksCheck({ internalCount: 2, internal: [{ href: '/products', text: 'Produk' }] }, 'id');
    assert.equal(internalGood.id, 'internal-links');
    assert.equal(internalGood.labelKey, 'admin_seo_analyzer.check_internal_links');
    assert.equal(internalGood.status, 'good');

    const internalPoor = evaluateInternalLinksCheck({ internalCount: 0, internal: [] }, 'en');
    assert.equal(internalPoor.status, 'poor');

    const extGood = evaluateExternalLinksCheck({ externalCount: 1 }, 'post', 'en');
    assert.equal(extGood.id, 'external-links');
    assert.equal(extGood.labelKey, 'admin_seo_analyzer.check_external_links');
    assert.equal(extGood.status, 'good');

    const extPoorPost = evaluateExternalLinksCheck({ externalCount: 0 }, 'post', 'id');
    assert.equal(extPoorPost.status, 'poor');

    const extOkPage = evaluateExternalLinksCheck({ externalCount: 0 }, 'page', 'id');
    assert.equal(extOkPage.status, 'ok');

    const extOkProduct = evaluateExternalLinksCheck({ externalCount: 0 }, 'product', 'en');
    assert.equal(extOkProduct.status, 'ok');
  });
});
