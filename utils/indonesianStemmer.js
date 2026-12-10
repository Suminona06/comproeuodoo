import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Stemmer } = require('sastrawijs');

export const STEM_CACHE_MAX_ENTRIES = 2000;

const stemmer = new Stemmer();
const wordStemCache = new Map();

function stemWord(word) {
  if (!/^[a-z]+$/.test(word)) return word;
  const cached = wordStemCache.get(word);
  if (cached !== undefined) return cached;

  const stemmed = stemmer.stem(word) || word;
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
