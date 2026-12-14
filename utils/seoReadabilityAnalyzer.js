import { cleanPlainText, normalizeTokenText } from './seoKeyphraseMatcher.js';

export const MIN_SENTENCES_FOR_READABILITY = 3;
export const LONG_SENTENCE_MAX_WORDS = 20;
export const LONG_PARAGRAPH_MAX_WORDS = 150;
export const OK_PARAGRAPH_MAX_WORDS = 200;

const DOT_TOKEN = '\uE000';
const MULTI_DOT_ABBREV_RE = /\b(e\.g|i\.e)\./gi;
const SINGLE_ABBREV_RE = /\b(pt|cv|no|jl|rp|dr|mr|mrs|ms|prof|inc|ltd|co|etc|vs)\./gi;

const ID_TRANSITIONS = [
  'selain itu', 'oleh karena itu', 'oleh sebab itu', 'akan tetapi', 'sementara itu',
  'sebagai contoh', 'dengan demikian', 'terlebih lagi', 'di sisi lain', 'sebagai hasilnya',
  'setelah itu', 'tentu saja', 'namun', 'tetapi', 'sehingga', 'akibatnya', 'karena',
  'sebab', 'meskipun', 'walaupun', 'sebaliknya', 'kemudian', 'selanjutnya', 'pertama',
  'kedua', 'ketiga', 'akhirnya', 'misalnya', 'contohnya', 'jadi', 'singkatnya',
  'kesimpulannya', 'bahkan', 'padahal', 'sedangkan', 'justru', 'alhasil', 'sebelumnya',
  'artinya', 'yakni', 'yaitu', 'agar', 'supaya'
];

const EN_TRANSITIONS = [
  'for example', 'for instance', 'in addition', 'as a result', 'on the other hand',
  'in contrast', 'in conclusion', 'in summary', 'in fact', 'in particular', 'as well as',
  'due to', 'even though', 'above all', 'after all', 'however', 'therefore', 'moreover',
  'furthermore', 'additionally', 'consequently', 'meanwhile', 'nevertheless', 'nonetheless',
  'otherwise', 'instead', 'finally', 'firstly', 'secondly', 'thirdly', 'next', 'then',
  'because', 'since', 'although', 'though', 'while', 'whereas', 'unless', 'thus',
  'hence', 'besides', 'similarly', 'likewise', 'specifically', 'notably', 'indeed'
];

const ID_NON_PASSIVE_DI_WORDS = new Set([
  'diri', 'dirinya', 'dini', 'dinding', 'dingin', 'dinas', 'dinamis', 'dinamika',
  'direktur', 'direksi', 'direktori', 'distribusi', 'distributor', 'digital',
  'digitalisasi', 'dimensi', 'diskon', 'diskusi', 'disiplin', 'display', 'divisi',
  'diagram', 'dialog', 'diam', 'diameter', 'diare', 'diet', 'diesel', 'diklat',
  'diksi', 'dilema', 'dinosaurus', 'dioda', 'diploma', 'diplomat', 'diplomasi',
  'disabilitas', 'disertasi', 'disket', 'disko', 'diskriminasi', 'dispenser',
  'disposisi', 'distrik', 'dividen', 'disini', 'disana', 'disitu', 'dimana'
]);

const EN_BE_AUXILIARIES = new Set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being']);

const EN_PASSIVE_ADVERBS = new Set([
  'not', 'never', 'always', 'often', 'also', 'already', 'still', 'just', 'well', 'now'
]);

const EN_NON_PASSIVE_ADJECTIVES = new Set([
  'interested', 'located', 'based', 'related', 'dedicated', 'satisfied', 'committed',
  'experienced', 'excited', 'tired', 'bored', 'worried', 'pleased', 'surprised',
  'confused', 'concerned', 'crowded', 'limited', 'advanced', 'qualified', 'trusted'
]);

const EN_IRREGULAR_PARTICIPLES = new Set([
  'made', 'built', 'sold', 'sent', 'given', 'taken', 'seen', 'known', 'shown', 'grown',
  'drawn', 'chosen', 'driven', 'written', 'spoken', 'broken', 'kept', 'held', 'left',
  'found', 'brought', 'bought', 'thought', 'taught', 'caught', 'felt', 'met', 'paid',
  'said', 'laid', 'led', 'fed', 'put', 'cut', 'set', 'hit', 'let', 'run', 'done',
  'gone', 'begun', 'worn', 'torn', 'born', 'borne', 'told', 'understood', 'frozen',
  'proven', 'hidden', 'forgiven', 'forgotten', 'beaten', 'eaten', 'fallen', 'spent'
]);

function pickMsg(lang, enMsg, idMsg) {
  return lang === 'en' ? enMsg : idMsg;
}

function getWordTokens(text) {
  const norm = normalizeTokenText(text);
  return norm ? norm.split(' ') : [];
}

function roundPercent(part, total) {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

function protectDots(text) {
  return text
    .replace(MULTI_DOT_ABBREV_RE, (m) => m.replace(/\./g, DOT_TOKEN))
    .replace(SINGLE_ABBREV_RE, `$1${DOT_TOKEN}`)
    .replace(/(\d)\.(\d)/g, `$1${DOT_TOKEN}$2`);
}

function splitParagraphSentences(raw) {
  const cleaned = cleanPlainText(raw);
  if (!cleaned) return [];
  return protectDots(cleaned)
    .split(/(?<=[.!?])\s+/)
    .map((part) => cleanPlainText(part.replaceAll(DOT_TOKEN, '.')))
    .filter((s) => s && /[a-z0-9]/i.test(s));
}

/**
 * Split paragraphs into sentences while protecting common abbreviations and decimal numbers.
 */
export function splitSentences(paragraphs) {
  const list = Array.isArray(paragraphs) ? paragraphs : [paragraphs];
  return list.flatMap((raw) => splitParagraphSentences(raw));
}

function hasTransitionWord(sentence, lang) {
  const hay = ` ${normalizeTokenText(sentence)} `;
  if (hay.length <= 2) return false;
  const dict = lang === 'en' ? EN_TRANSITIONS : ID_TRANSITIONS;
  return dict.some((phrase) => hay.includes(` ${phrase} `));
}

function isIndonesianPassiveSentence(tokens) {
  return tokens.some((tok) => /^di[a-z]{2,}$/.test(tok) && !ID_NON_PASSIVE_DI_WORDS.has(tok));
}

function isEnglishParticiple(token) {
  if (!token || EN_NON_PASSIVE_ADJECTIVES.has(token)) return false;
  if (EN_IRREGULAR_PARTICIPLES.has(token)) return true;
  return token.length >= 4 && token.endsWith('ed');
}

function isOptionalAdverb(token) {
  return EN_PASSIVE_ADVERBS.has(token) || (token.length >= 4 && token.endsWith('ly'));
}

function isEnglishPassiveSentence(tokens) {
  for (let i = 0; i < tokens.length - 1; i += 1) {
    if (!EN_BE_AUXILIARIES.has(tokens[i])) continue;
    let nextIdx = i + 1;
    if (nextIdx < tokens.length && isOptionalAdverb(tokens[nextIdx])) nextIdx += 1;
    if (nextIdx < tokens.length && isEnglishParticiple(tokens[nextIdx])) return true;
  }
  return false;
}

function isPassiveSentence(sentence, lang) {
  const tokens = getWordTokens(sentence);
  return lang === 'en' ? isEnglishPassiveSentence(tokens) : isIndonesianPassiveSentence(tokens);
}

function countConsecutiveStarts(sentences) {
  let runs = 0;
  let prev = '';
  let streak = 0;
  for (const sentence of sentences) {
    const first = getWordTokens(sentence)[0] || '';
    streak = first && first === prev ? streak + 1 : (first ? 1 : 0);
    if (streak === 3) runs += 1;
    prev = first;
  }
  return runs;
}

function buildCheck(id, status, labelKey, detail, weight = 20) {
  return { id, status, labelKey, detail: cleanPlainText(detail), weight };
}

function shortContentDetail(lang, sentenceCount, metricEn, metricId) {
  return pickMsg(lang,
    `Content has fewer than ${MIN_SENTENCES_FOR_READABILITY} sentences (${sentenceCount}); ${metricEn} check is informational.`,
    `Konten memiliki kurang dari ${MIN_SENTENCES_FOR_READABILITY} kalimat (${sentenceCount}); evaluasi ${metricId} bersifat informatif.`);
}

function evalSentenceLength(sentences, lang, isShort) {
  const longCount = sentences.filter((s) => getWordTokens(s).length > LONG_SENTENCE_MAX_WORDS).length;
  const ratio = roundPercent(longCount, sentences.length);
  if (isShort) {
    return { ratio, check: buildCheck('readability-sentence-length', 'ok', 'admin_seo_analyzer.check_readability_sentence_length', shortContentDetail(lang, sentences.length, 'sentence length', 'panjang kalimat')) };
  }
  const status = ratio <= 25 ? 'good' : (ratio <= 35 ? 'ok' : 'poor');
  const detail = pickMsg(lang,
    `${ratio}% of sentences exceed ${LONG_SENTENCE_MAX_WORDS} words (recommended <= 25%).`,
    `${ratio}% kalimat melebihi ${LONG_SENTENCE_MAX_WORDS} kata (disarankan <= 25%).`);
  return { ratio, check: buildCheck('readability-sentence-length', status, 'admin_seo_analyzer.check_readability_sentence_length', detail) };
}

function evalParagraphLength(paragraphs, lang) {
  const lengths = paragraphs.map((p) => getWordTokens(p).length);
  const longCount = lengths.filter((len) => len > LONG_PARAGRAPH_MAX_WORDS).length;
  const maxLen = lengths.length > 0 ? Math.max(...lengths) : 0;
  if (paragraphs.length === 0) {
    return { longCount: 0, check: buildCheck('readability-paragraph-length', 'ok', 'admin_seo_analyzer.check_readability_paragraph_length', pickMsg(lang, 'No paragraphs detected yet.', 'Belum ada paragraf terdeteksi.')) };
  }
  const status = longCount === 0 ? 'good' : (longCount === 1 && maxLen <= OK_PARAGRAPH_MAX_WORDS ? 'ok' : 'poor');
  const detail = longCount === 0
    ? pickMsg(lang, `All paragraphs are concise (<= ${LONG_PARAGRAPH_MAX_WORDS} words).`, `Semua paragraf ringkas (<= ${LONG_PARAGRAPH_MAX_WORDS} kata).`)
    : pickMsg(lang, `${longCount} paragraph(s) exceed ${LONG_PARAGRAPH_MAX_WORDS} words (longest: ${maxLen} words).`, `${longCount} paragraf melebihi ${LONG_PARAGRAPH_MAX_WORDS} kata (terpanjang: ${maxLen} kata).`);
  return { longCount, check: buildCheck('readability-paragraph-length', status, 'admin_seo_analyzer.check_readability_paragraph_length', detail) };
}

function evalTransitionWords(sentences, lang, isShort) {
  const matched = sentences.filter((s) => hasTransitionWord(s, lang)).length;
  const ratio = roundPercent(matched, sentences.length);
  if (isShort) {
    return { ratio, check: buildCheck('readability-transition-words', 'ok', 'admin_seo_analyzer.check_readability_transition_words', shortContentDetail(lang, sentences.length, 'transition words', 'kata transisi')) };
  }
  const status = ratio >= 30 ? 'good' : (ratio >= 20 ? 'ok' : 'poor');
  const detail = pickMsg(lang,
    `${ratio}% of sentences contain transition words (recommended >= 30%).`,
    `${ratio}% kalimat menggunakan kata transisi (disarankan >= 30%).`);
  return { ratio, check: buildCheck('readability-transition-words', status, 'admin_seo_analyzer.check_readability_transition_words', detail) };
}

function evalPassiveVoice(sentences, lang, isShort) {
  const passiveCount = sentences.filter((s) => isPassiveSentence(s, lang)).length;
  const ratio = roundPercent(passiveCount, sentences.length);
  if (isShort) {
    return { ratio, check: buildCheck('readability-passive-voice', 'ok', 'admin_seo_analyzer.check_readability_passive_voice', shortContentDetail(lang, sentences.length, 'passive voice', 'kalimat pasif')) };
  }
  const status = ratio <= 10 ? 'good' : (ratio <= 15 ? 'ok' : 'poor');
  const detail = pickMsg(lang,
    `${ratio}% of sentences use passive voice (recommended <= 10%).`,
    `${ratio}% kalimat menggunakan bentuk pasif (disarankan <= 10%).`);
  return { ratio, check: buildCheck('readability-passive-voice', status, 'admin_seo_analyzer.check_readability_passive_voice', detail) };
}

function evalConsecutiveStarts(sentences, lang, isShort) {
  const count = countConsecutiveStarts(sentences);
  if (isShort) {
    return { count, check: buildCheck('readability-consecutive-sentences', 'ok', 'admin_seo_analyzer.check_readability_consecutive_sentences', shortContentDetail(lang, sentences.length, 'consecutive sentence starts', 'pengulangan awal kalimat')) };
  }
  const status = count === 0 ? 'good' : (count === 1 ? 'ok' : 'poor');
  const detail = count === 0
    ? pickMsg(lang, 'No 3+ consecutive sentences start with the same word.', 'Tidak ada 3+ kalimat berurutan berawalan kata sama.')
    : pickMsg(lang, `Found ${count} group(s) of 3+ consecutive sentences starting with the same word.`, `Ditemukan ${count} kelompok 3+ kalimat berurutan berawalan kata sama.`);
  return { count, check: buildCheck('readability-consecutive-sentences', status, 'admin_seo_analyzer.check_readability_consecutive_sentences', detail) };
}

function resolveParagraphs(content) {
  if (Array.isArray(content?.paragraphs)) return content.paragraphs.map((p) => cleanPlainText(p)).filter(Boolean);
  const rawBody = typeof content === 'string' ? content : content?.bodyText;
  const cleaned = cleanPlainText(rawBody);
  return cleaned ? [cleaned] : [];
}

function summarizeReadability(weightedChecks) {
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
  const score = totalWeight > 0 ? Math.max(0, Math.min(100, Math.round((earned / totalWeight) * 100))) : 0;
  const grade = score >= 80 ? 'good' : (score >= 50 ? 'ok' : 'poor');
  return { score, grade, checks, summary };
}

/**
 * Evaluate bilingual (ID/EN) content readability with short-content guard (<3 sentences).
 */
export function analyzeReadability(content = {}, lang = 'id') {
  const safeLang = String(lang || '').toLowerCase() === 'en' ? 'en' : 'id';
  const paragraphs = resolveParagraphs(content);
  const sentences = splitSentences(paragraphs);
  const isShortContent = sentences.length < MIN_SENTENCES_FOR_READABILITY;

  const sentLen = evalSentenceLength(sentences, safeLang, isShortContent);
  const paraLen = evalParagraphLength(paragraphs, safeLang);
  const trans = evalTransitionWords(sentences, safeLang, isShortContent);
  const passive = evalPassiveVoice(sentences, safeLang, isShortContent);
  const consec = evalConsecutiveStarts(sentences, safeLang, isShortContent);
  const scored = summarizeReadability([sentLen.check, paraLen.check, trans.check, passive.check, consec.check]);

  return {
    ...scored,
    metrics: {
      sentenceCount: sentences.length,
      paragraphCount: paragraphs.length,
      longSentenceRatio: sentLen.ratio,
      longParagraphCount: paraLen.longCount,
      transitionRatio: trans.ratio,
      passiveRatio: passive.ratio,
      consecutiveStartsCount: consec.count
    },
    isShortContent
  };
}
