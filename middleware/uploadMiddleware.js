import multer from 'multer';
import sharp from 'sharp';
import os from 'node:os';
import path from 'path';
import fs from 'fs';
import { UPLOAD_CONFIG } from '../config/constants.js';
import storage from '../config/storage.js';
import logger from '../utils/logger.js';
import { sanitizeSafePath } from '../utils/sanitizer.js';

const memoryStorage = multer.memoryStorage();
const tempDiskStorage = multer.diskStorage({
  destination: os.tmpdir(),
  filename: (_req, file, cb) => {
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const ext = /^\.[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : '';
    cb(null, `euodoo-tmp-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});

// Supported MIME types (SVG excluded to prevent same-origin stored XSS)
const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon'
];

const SVG_EXTENSION_RE = /\.svgz?$/i;

function isSvgUpload(originalName = '', mimeType = '') {
  const ext = path.extname(originalName).toLowerCase();
  return SVG_EXTENSION_RE.test(ext) || String(mimeType).toLowerCase().includes('svg');
}

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.gif', '.ico']);
const VIDEO_MIME_TO_EXT = { 'video/mp4': '.mp4', 'video/webm': '.webm' };
const VIDEO_EXT_TO_MIME = { '.mp4': 'video/mp4', '.webm': 'video/webm', '': 'video/mp4' };
const ALLOWED_DOCUMENT_TYPES = ['application/pdf'];
const ALLOWED_DOCUMENT_EXTS = new Set(['.pdf']);

function isAllowedImageUpload(ext, mime) {
  if (ALLOWED_IMAGE_TYPES.includes(mime) && ALLOWED_IMAGE_EXTS.has(ext)) return true;
  return ext === '.ico' && (ALLOWED_IMAGE_TYPES.includes(mime) || mime === 'application/octet-stream');
}

function isAllowedVideoUpload(ext, mime) {
  return Boolean(VIDEO_MIME_TO_EXT[mime]) && VIDEO_MIME_TO_EXT[mime] === ext;
}

function isAllowedDocumentUpload(ext, mime) {
  return ALLOWED_DOCUMENT_TYPES.includes(mime) && ALLOWED_DOCUMENT_EXTS.has(ext);
}

// File filter validator
export const mediaFilter = (req, file, cb) => {
  if (isSvgUpload(file.originalname, file.mimetype)) {
    return cb(new Error('Format berkas SVG tidak diizinkan demi keamanan.'), false);
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();
  const allowed = isAllowedImageUpload(ext, mime)
    || isAllowedVideoUpload(ext, mime)
    || isAllowedDocumentUpload(ext, mime);

  if (allowed) return cb(null, true);
  return cb(
    new Error(
      'Format berkas tidak didukung. Harap unggah gambar (JPG, PNG, WebP, ICO), video (MP4, WebM), atau PDF.'
    ),
    false
  );
};

export const uploadMedia = multer({
  storage: memoryStorage,
  limits: { fileSize: UPLOAD_CONFIG.MAX_FILE_SIZE },
  fileFilter: mediaFilter
});

export const uploadLargeMedia = multer({
  storage: tempDiskStorage,
  limits: { fileSize: UPLOAD_CONFIG.MAX_MEDIA_STREAM_SIZE },
  fileFilter: mediaFilter
});

export const cleanupTempFile = async (file) => {
  if (file?.path) await fs.promises.unlink(file.path).catch(() => {});
};

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBM_SIGNATURE = [0x1a, 0x45, 0xdf, 0xa3];
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d];
const ICO_SIGNATURE = [0x00, 0x00, 0x01, 0x00];
const MP4_FTYP_BYTES = [0x66, 0x74, 0x79, 0x70];

function matchesBytesAt(buf, signature, offset = 0) {
  if (!Buffer.isBuffer(buf) || buf.length < offset + signature.length) return false;
  return signature.every((byte, idx) => buf[offset + idx] === byte);
}

export const readFileHeaderBytes = async (source, byteLength = 64) => {
  if (Buffer.isBuffer(source)) {
    return source.subarray(0, byteLength);
  }
  if (typeof source !== 'string' || !source) {
    return Buffer.alloc(0);
  }
  const handle = await fs.promises.open(source, 'r');
  try {
    const headerBuf = Buffer.alloc(byteLength);
    const { bytesRead } = await handle.read(headerBuf, 0, byteLength, 0);
    return headerBuf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
};

export function validateMagicBytes(headerBuf, expectedKind) {
  if (!Buffer.isBuffer(headerBuf)) return false;
  if (expectedKind === 'pdf') return matchesBytesAt(headerBuf, PDF_SIGNATURE);
  if (expectedKind === 'webm') return matchesBytesAt(headerBuf, WEBM_SIGNATURE);
  if (expectedKind === 'png') return matchesBytesAt(headerBuf, PNG_SIGNATURE);
  if (expectedKind === 'mp4') {
    return headerBuf.length >= 8
      && headerBuf.readUInt32BE(0) >= 8
      && matchesBytesAt(headerBuf, MP4_FTYP_BYTES, 4);
  }
  if (expectedKind === 'ico') {
    if (!matchesBytesAt(headerBuf, ICO_SIGNATURE) || headerBuf.length < 6) return false;
    const imageCount = headerBuf.readUInt16LE(4);
    return imageCount >= 1 && headerBuf.length >= 6 + imageCount * 16;
  }
  return false;
}

async function assertValidMagicBytes(source, expectedKind, errorMessage, byteLength = 64) {
  let headerBuf;
  try {
    headerBuf = await readFileHeaderBytes(source, byteLength);
  } catch {
    if (typeof source === 'string') await cleanupTempFile({ path: source });
    throw new Error(errorMessage);
  }
  if (validateMagicBytes(headerBuf, expectedKind)) return;
  if (typeof source === 'string') await cleanupTempFile({ path: source });
  throw new Error(errorMessage);
}

function persistUploadSource(source, filename, mimeType, subFolder) {
  return typeof source === 'string'
    ? storage.saveFromFile(source, filename, mimeType, subFolder)
    : storage.save(source, filename, mimeType, subFolder);
}

// Dimension presets based on context
const DIMENSION_PRESETS = {
  banners: { maxWidth: 1920, maxHeight: 1080, quality: 80 },
  products: { maxWidth: 800, maxHeight: 800, quality: 80 },
  brands: { maxWidth: 400, maxHeight: 400, quality: 80 },
  posts: { maxWidth: 1200, maxHeight: 800, quality: 80 },
  pages: { maxWidth: 1920, maxHeight: 1080, quality: 80 },
  media: { maxWidth: 1600, maxHeight: 1600, quality: 80 },
  settings: { maxWidth: 800, maxHeight: 800, quality: 90 }
};

async function saveWebpAsset(buffer, subFolder = 'media', options = {}) {
  const preset = DIMENSION_PRESETS[subFolder] || DIMENSION_PRESETS.media;
  const maxWidth = options.maxWidth || preset.maxWidth;
  const maxHeight = options.maxHeight || preset.maxHeight;
  const quality = options.quality || preset.quality;
  const filename = `${subFolder}-${Date.now()}-${Math.round(Math.random() * 1e9)}.webp`;

  const processedBuffer = await sharp(buffer)
    .resize(maxWidth, maxHeight, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality, effort: 4 })
    .toBuffer();

  return await storage.save(processedBuffer, filename, 'image/webp', subFolder);
}

/**
 * Process image buffer through Sharp and save via storage driver as WebP
 * @param {Buffer} buffer
 * @param {string} subFolder 'banners' | 'products' | 'posts' | 'brands' | 'pages' | 'media'
 * @param {Object} options custom override for dimensions/quality
 * @returns {Promise<string>} public URL path
 */
export const processAndSaveWebP = async (buffer, subFolder = 'media', options = {}) => {
  const saved = await saveWebpAsset(buffer, subFolder, options);
  logger.info(`Processed and saved WebP: ${saved.url} (${saved.size} bytes via ${saved.driver})`);
  return saved.url;
};

/**
 * Process raster image buffer via Sharp and return metadata
 * @param {Buffer} buffer
 * @param {string} subFolder
 * @param {string} originalName
 * @param {string} mimeType
 * @param {Object} options
 * @returns {Promise<Object>} storage result object { url, filename, size, driver, mimeType }
 */
export const processAndSaveImage = async (buffer, subFolder = 'media', originalName = '', mimeType = 'image/jpeg', options = {}) => {
  if (isSvgUpload(originalName, mimeType)) {
    throw new Error('Format berkas SVG tidak diizinkan.');
  }
  return await saveWebpAsset(buffer, subFolder, options);
};

function resolveVideoFormat(originalName = '', mimeType = '') {
  if (mimeType) {
    const normalizedMime = String(mimeType).toLowerCase();
    const ext = VIDEO_MIME_TO_EXT[normalizedMime];
    if (!ext) throw new Error('Format video tidak didukung. Hanya MP4 dan WebM yang diizinkan.');
    return { ext, mimeType: normalizedMime };
  }
  const rawExt = path.extname(originalName).toLowerCase();
  const fallbackMime = VIDEO_EXT_TO_MIME[rawExt];
  if (!fallbackMime) throw new Error('Ekstensi video tidak didukung. Hanya .mp4 dan .webm yang diizinkan.');
  return { ext: rawExt || '.mp4', mimeType: fallbackMime };
}

export const saveVideoFile = async (source, originalName = '', subFolder = 'banners', mimeType = '') => {
  const { ext, mimeType: resolvedMime } = resolveVideoFormat(originalName, mimeType);
  const expectedKind = resolvedMime === 'video/webm' ? 'webm' : 'mp4';
  await assertValidMagicBytes(
    source,
    expectedKind,
    'Isi berkas video tidak valid atau tidak sesuai format MP4/WebM.'
  );
  const filename = `video-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;

  const saved = await persistUploadSource(source, filename, resolvedMime, subFolder);
  logger.info(`Saved video file: ${saved.url} (${saved.size} bytes via ${saved.driver})`);
  return saved.url;
};

export const saveDocumentFile = async (source, _originalName = '', subFolder = 'media') => {
  await assertValidMagicBytes(
    source,
    'pdf',
    'Isi berkas dokumen tidak valid atau bukan berkas PDF yang sah.'
  );
  const filename = `doc-${Date.now()}-${Math.round(Math.random() * 1e9)}.pdf`;

  const saved = await persistUploadSource(source, filename, 'application/pdf', subFolder);
  logger.info(`Saved document file: ${saved.url} (${saved.size} bytes via ${saved.driver})`);
  return saved;
};

export const processAndSaveVideo = async (source, originalName = '', mimeType = 'video/mp4', subFolder = 'media') => {
  const url = await saveVideoFile(source, originalName, subFolder, mimeType);
  return { url };
};

export const processAndSaveDocument = async (source, originalName = '', mimeType = 'application/pdf', subFolder = 'media') => {
  if (String(mimeType || '').toLowerCase() !== 'application/pdf') {
    throw new Error('Hanya dokumen PDF yang diizinkan.');
  }
  return await saveDocumentFile(source, originalName, subFolder);
};

/**
 * Delete uploaded file by URL or path
 * @param {string} fileUrl
 * @returns {Promise<boolean>}
 */
export const deleteUploadedFile = async (fileUrl) => {
  return await storage.delete(fileUrl);
};

async function saveSettingIco(buffer, prefix) {
  await assertValidMagicBytes(
    buffer,
    'ico',
    'Isi berkas ikon (.ico) tidak valid.',
    Math.max(64, buffer.length)
  );
  const saved = await storage.save(buffer, `${prefix}-${Date.now()}.ico`, 'image/x-icon', 'settings');
  return saved.url;
}

async function saveSettingPng(buffer, prefix) {
  await assertValidMagicBytes(buffer, 'png', 'Isi berkas PNG tidak valid.');
  const processedPng = await sharp(buffer)
    .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer();
  const saved = await storage.save(processedPng, `${prefix}-${Date.now()}.png`, 'image/png', 'settings');
  return saved.url;
}

/**
 * Save settings media (favicon, logo header, logo footer)
 * Preserves transparency and supports ICO, PNG, WebP
 */
export const saveSettingUpload = async (file, prefix = 'setting') => {
  if (!file || !file.buffer) return null;
  if (isSvgUpload(file.originalname, file.mimetype)) {
    throw new Error('Format berkas SVG tidak diizinkan.');
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();

  if (ext === '.ico' || mime === 'image/x-icon' || mime === 'image/vnd.microsoft.icon') {
    return await saveSettingIco(file.buffer, prefix);
  }
  if (ext === '.png' || mime === 'image/png') {
    return await saveSettingPng(file.buffer, prefix);
  }
  return await processAndSaveWebP(file.buffer, 'settings', { maxWidth: 800, maxHeight: 800, quality: 90 });
};

async function readFaviconSourceBuffer(source) {
  if (Buffer.isBuffer(source)) return source;
  const safeUrl = sanitizeSafePath(source, '');
  if (!safeUrl) {
    throw new Error('Sumber berkas favicon tidak valid atau tidak ditemukan.');
  }
  const publicDir = path.resolve(process.cwd(), 'public');
  const uploadsDir = path.resolve(publicDir, 'uploads');
  const imagesDir = path.resolve(publicDir, 'images');
  const resolvedPath = path.resolve(publicDir, safeUrl.slice(1));
  const inAllowedDir = resolvedPath.startsWith(uploadsDir + path.sep)
    || resolvedPath.startsWith(imagesDir + path.sep);
  if (!inAllowedDir || !fs.existsSync(resolvedPath)) {
    throw new Error('Sumber berkas favicon tidak valid atau tidak ditemukan.');
  }
  const stat = await fs.promises.stat(resolvedPath);
  if (!stat.isFile()) {
    throw new Error('Sumber berkas favicon tidak valid atau tidak ditemukan.');
  }
  return await fs.promises.readFile(resolvedPath);
}

async function syncRootFavicon(pngBuffer) {
  try {
    const rootFaviconPath = path.join(process.cwd(), 'public', 'favicon.ico');
    await fs.promises.writeFile(rootFaviconPath, pngBuffer);
  } catch (err) {
    logger.warn(`Could not sync public/favicon.ico: ${err.message}`);
  }
}

/**
 * Generate multi-size square favicon package (16, 32, 180, 192, 512)
 * Preserves transparency and uses Sharp fit: 'contain' with balanced optical padding
 * @param {Buffer|string} source Buffer or file path / URL
 * @returns {Promise<{ favicon: string, sizes: Object }>}
 */
export const generateFaviconSet = async (source) => {
  const inputBuffer = await readFaviconSourceBuffer(source);
  const sourceToProcess = await sharp(inputBuffer).trim().toBuffer().catch(() => inputBuffer);
  const sizes = [16, 32, 180, 192, 512];
  const results = {};

  for (const size of sizes) {
    const finalBuffer = await sharp(sourceToProcess)
      .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toBuffer();

    const saved = await storage.save(finalBuffer, `favicon-${size}x${size}.png`, 'image/png', 'settings');
    results[size] = saved.url;
    if (size === 32) await syncRootFavicon(finalBuffer);
  }

  logger.info(`Generated multi-size favicon package: ${Object.values(results).join(', ')}`);
  return { favicon: results[32], sizes: results };
};

export default {
  mediaFilter,
  uploadMedia,
  uploadLargeMedia,
  cleanupTempFile,
  readFileHeaderBytes,
  validateMagicBytes,
  processAndSaveWebP,
  processAndSaveImage,
  saveSettingUpload,
  generateFaviconSet,
  saveVideoFile,
  saveDocumentFile,
  deleteUploadedFile
};
