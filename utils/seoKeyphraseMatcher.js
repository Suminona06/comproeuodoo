import { stripControlChars } from './pageSeoMeta.js';
import { stemIndonesianText } from './indonesianStemmer.js';

export const FOCUS_KEYPHRASE_MIN_LEN = 3;
export const SCORE_CAP_INVALID_KEYPHRASE = 35;
export const SCORE_CAP_ZERO_OCCURRENCES = 48;

export const INDONESIAN_STOP_WORDS = new Set([
  'dan', 'atau', 'tetapi', 'tapi', 'namun', 'melainkan', 'sedangkan', 'sementara',
  'serta', 'karena', 'sebab', 'sehingga', 'akibatnya', 'maka', 'agar', 'supaya',
  'jika', 'jikalau', 'kalau', 'bila', 'apabila', 'andaikan', 'walaupun', 'meskipun',
  'walau', 'meski', 'biarpun', 'kendati', 'padahal', 'ketika', 'tatkala', 'sewaktu',
  'selama', 'sebelum', 'sesudah', 'setelah', 'sejak', 'semenjak', 'hingga', 'sampai',
  'lalu', 'kemudian', 'selanjutnya', 'bahwa', 'yakni', 'yaitu', 'seperti', 'bagai',
  'ibarat', 'laksana', 'selain', 'kecuali', 'daripada', 'yang', 'untuk', 'dengan',
  'dari', 'pada', 'dalam', 'oleh', 'kepada', 'terhadap', 'bagi', 'demi', 'tanpa',
  'tentang', 'antara', 'sebagai', 'secara', 'di', 'ke', 'adalah', 'ialah', 'merupakan',
  'ini', 'itu', 'tersebut', 'tertentu', 'juga', 'hanya', 'saja', 'pun', 'akan',
  'telah', 'sudah', 'sedang', 'masih', 'tidak', 'tak', 'bukan', 'belum', 'jangan',
  'para', 'sang', 'si', 'nya', 'lah', 'kah'
]);

export const ENGLISH_STOP_WORDS = new Set([
  'and', 'or', 'nor', 'but', 'yet', 'so', 'for', 'the', 'a', 'an', 'of', 'in', 'on',
  'at', 'to', 'by', 'with', 'from', 'into', 'onto', 'upon', 'about', 'above', 'after',
  'before', 'between', 'under', 'over', 'through', 'during', 'without', 'within',
  'against', 'among', 'around', 'since', 'until', 'unless', 'although', 'though',
  'because', 'while', 'whereas', 'whether', 'that', 'this', 'these', 'those', 'which',
  'who', 'whom', 'whose', 'what', 'when', 'where', 'why', 'how', 'than', 'then',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can', 'could', 'may',
  'might', 'must', 'not', 'also', 'just', 'only', 'very', 'too', 'such', 'its',
  'our', 'your', 'their', 'they', 'them', 'you', 'we', 'he', 'she', 'him', 'her',
  'his', 'here', 'there'
]);

/**
 * Strip HTML tags, control characters, and collapse whitespace to plain text.
 */
export function cleanPlainText(raw) {
  if (raw === undefined || raw === null) return '';
  return stripControlChars(String(raw).replace(/<[^>]*>?/gm, ' ')).replace(/\s+/g, ' ').trim();
}

/**
 * Extract lowercase alphanumeric whole-word tokens joined by single spaces.
 */
export function normalizeTokenText(text) {
  const tokens = cleanPlainText(text).toLowerCase().match(/[a-z0-9]+/g);
  return tokens ? tokens.join(' ') : '';
}

/**
 * Normalize text for whole-word phrase matching (Indonesian uses sastrawijs stemming).
 */
export function normalizeForMatch(text, lang) {
  const cleaned = cleanPlainText(text);
  if (!cleaned) return '';
  return lang === 'id' ? stemIndonesianText(cleaned) : normalizeTokenText(cleaned);
}

/**
 * Count non-overlapping whole-word phrase occurrences with language-aware normalization.
 */
export function countPhraseOccurrences(text, phrase, lang) {
  const normText = normalizeForMatch(text, lang);
  const normPhrase = normalizeForMatch(phrase, lang);
  if (!normText || !normPhrase) return 0;
  const hay = ` ${normText} `;
  const needle = ` ${normPhrase} `;
  let count = 0;
  let pos = 0;
  while ((pos = hay.indexOf(needle, pos)) !== -1) {
    count += 1;
    pos += normPhrase.length + 1;
  }
  return count;
}

/**
 * Check whether phrase appears in text using strict whole-word boundaries.
 */
export function hasPhraseMatch(text, phrase, lang) {
  return countPhraseOccurrences(text, phrase, lang) > 0;
}

/**
 * Validate a Focus Keyphrase against minimum length (>=3) and common stop-word rules.
 */
export function validateFocusKeyphrase(focusKw, lang) {
  const clean = cleanPlainText(focusKw);
  if (!clean) return { valid: false, reason: 'empty' };
  const tokens = normalizeTokenText(clean).split(' ').filter(Boolean);
  const alnumLen = tokens.join('').length;
  if (clean.length < FOCUS_KEYPHRASE_MIN_LEN || alnumLen < FOCUS_KEYPHRASE_MIN_LEN) {
    return { valid: false, reason: 'too_short' };
  }
  const stopWords = lang === 'en' ? ENGLISH_STOP_WORDS : INDONESIAN_STOP_WORDS;
  if (tokens.every((token) => stopWords.has(token))) {
    return { valid: false, reason: 'stopword' };
  }
  return { valid: true, reason: null };
}
