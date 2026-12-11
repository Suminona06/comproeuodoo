import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Stemmer } = require('sastrawijs');

export const STEM_CACHE_MAX_ENTRIES = 2000;

const stemmer = new Stemmer();
const wordStemCache = new Map();

const BASIC_SUFFIXES = ['kan', 'an', 'i'];
const MENGE_PREFIX_RE = /^(?:m|p)enge/;
const MENG_PREFIX_RE = /^(?:m|p)eng/;
const MENY_PREFIX_RE = /^(?:m|p)eny/;

function stripBasicSuffix(candidate) {
  for (const suffix of BASIC_SUFFIXES) {
    if (!candidate.endsWith(suffix) || candidate.length - suffix.length < 3) continue;
    const stripped = candidate.slice(0, -suffix.length);
    if (stemmer.find(stripped)) return stripped;
  }
  return null;
}

function findStemInDict(candidate) {
  if (!candidate || candidate.length < 3) return null;
  if (stemmer.find(candidate)) return candidate;
  const sub = stemmer.stem(candidate);
  if (sub && sub.length >= 3 && stemmer.find(sub)) return sub;
  return stripBasicSuffix(candidate);
}

function tryNasalRecovery(word, stemmed, cfg) {
  if (!cfg.prefixRe.test(word) || word.length <= 6) return null;
  const overStripped = cfg.overRe.test(word) && stemmed.length <= 3 && word.slice(cfg.overSlice).startsWith(stemmed);
  if (stemmed !== word && !overStripped) return null;
  return findStemInDict(`${cfg.initial}${word.slice(4)}`);
}

const NASAL_K_CFG = { prefixRe: MENG_PREFIX_RE, overRe: MENGE_PREFIX_RE, overSlice: 5, initial: 'k' };
const NASAL_S_CFG = { prefixRe: MENY_PREFIX_RE, overRe: MENY_PREFIX_RE, overSlice: 4, initial: 's' };

function recoverNasalsOrTer(word, stemmed) {
  const nasalStem = tryNasalRecovery(word, stemmed, NASAL_K_CFG) || tryNasalRecovery(word, stemmed, NASAL_S_CFG);
  if (nasalStem) return nasalStem;
  if (stemmed === word && word.startsWith('ter') && word.length > 5) {
    return findStemInDict(word.slice(3)) || stemmed;
  }
  return stemmed;
}

function stemWord(word) {
  if (!/^[a-z]+$/.test(word)) return word;
  const cached = wordStemCache.get(word);
  if (cached !== undefined) return cached;

  const base = stemmer.stem(word) || word;
  const stemmed = stemmer.find(word) ? word : recoverNasalsOrTer(word, base);
  if (wordStemCache.size >= STEM_CACHE_MAX_ENTRIES) {
    wordStemCache.delete(wordStemCache.keys().next().value);
  }
  wordStemCache.set(word, stemmed);
  return stemmed;
}

/**
 * Normalize and stem Indonesian text into space-separated base tokens.
 */
export function stemIndonesianText(text) {
  if (typeof text !== 'string' || !text.trim()) return '';
  const tokens = text.toLowerCase().match(/[a-z0-9]+/g);
  if (!tokens || tokens.length === 0) return '';
  return tokens.map(stemWord).join(' ');
}

/**
 * Normalize and stem an Indonesian keyphrase into space-separated base tokens.
 */
export function stemIndonesianPhrase(phrase) {
  return stemIndonesianText(phrase);
}

/**
 * Clear the in-memory Indonesian word stem cache.
 */
export function clearStemCache() {
  wordStemCache.clear();
}

/**
 * Return current entry count in the Indonesian stem cache.
 */
export function getStemCacheSize() {
  return wordStemCache.size;
}
