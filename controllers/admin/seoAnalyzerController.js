import {
  ALLOWED_SOURCE_TYPES,
  analyzeSeoContent
} from '../../services/seoContentAnalyzerService.js';
import {
  ALLOWED_STATIC_SLOTS,
  MAX_RAW_HTML_BYTES
} from '../../services/seoPageContentService.js';
import { checkSeoCannibalization } from '../../services/seoCannibalizationService.js';
import logger from '../../utils/logger.js';

const ALLOWED_ROLES_BY_SOURCE = Object.freeze({
  page: new Set(['superadmin']),
  product: new Set(['superadmin', 'admin']),
  post: new Set(['superadmin', 'admin', 'editor'])
});

const OPTIONAL_SCALAR_FIELDS = [
  'title', 'description', 'focusKeyphrase', 'secondaryKeywords',
  'ogImage', 'heading', 'shortDescription', 'coverImage', 'coverAlt'
];

function createRequestError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function validateLangField(rawLang) {
  if (rawLang === undefined || rawLang === null || String(rawLang).trim() === '') return 'id';
  const normalized = String(rawLang).trim().toLowerCase();
  if (normalized !== 'id' && normalized !== 'en') {
    throw createRequestError(400, 'Parameter lang tidak valid. Gunakan id atau en.');
  }
  return normalized;
}

function validateOptionalScalarFields(body) {
  for (const key of OPTIONAL_SCALAR_FIELDS) {
    const val = body[key];
    if (val === undefined || val === null) continue;
    if (typeof val !== 'string' && typeof val !== 'number') {
      throw createRequestError(400, `Format field ${key} tidak valid.`);
    }
  }
}

function assertSourceAccess(body, user) {
  const sourceType = typeof body.sourceType === 'string' ? body.sourceType.trim() : '';
  if (!ALLOWED_SOURCE_TYPES.has(sourceType)) {
    throw createRequestError(400, 'Parameter sourceType tidak valid. Gunakan page, product, atau post.');
  }
  const allowedRoles = ALLOWED_ROLES_BY_SOURCE[sourceType];
  if (!user || !allowedRoles.has(user.role)) {
    throw createRequestError(403, 'Akses ditolak: Anda tidak memiliki wewenang untuk menganalisis tipe konten ini.');
  }
  return sourceType;
}

function validateBasePayload(req) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createRequestError(400, 'Payload permintaan harus berupa objek JSON.');
  }
  const sourceType = assertSourceAccess(body, req.user);
  const lang = validateLangField(body.lang);
  const slot = typeof body.slot === 'string' ? body.slot.trim().toLowerCase() : '';
  if (sourceType === 'page' && !ALLOWED_STATIC_SLOTS.has(slot)) {
    throw createRequestError(400, 'Parameter slot halaman SEO tidak valid.');
  }
  validateOptionalScalarFields(body);
  return { body, sourceType, slot, lang };
}

function validateAnalyzeRawHtml(rawHtml) {
  if (rawHtml === undefined || rawHtml === null) return '';
  if (typeof rawHtml !== 'string') {
    throw createRequestError(400, 'Format rawHtml harus berupa string.');
  }
  if (Buffer.byteLength(rawHtml, 'utf8') > MAX_RAW_HTML_BYTES) {
    throw createRequestError(400, 'Konten HTML melebihi batas maksimal 200KB.');
  }
  return rawHtml;
}

function handleControllerError(res, contextLabel, err, fallbackMessage) {
  const status = err?.statusCode;
  if (status === 400 || status === 403) {
    return res.status(status).json({ success: false, error: err.message });
  }
  logger.error(`${contextLabel} error:`, err);
  return res.status(500).json({ success: false, error: fallbackMessage });
}

function buildAnalyzePayload(body, sourceType, slot, lang, rawHtml) {
  return {
    sourceType,
    slot,
    entityId: body.entityId,
    lang,
    title: body.title,
    description: body.description,
    focusKeyphrase: body.focusKeyphrase,
    secondaryKeywords: body.secondaryKeywords,
    ogImage: body.ogImage,
    heading: body.heading,
    shortDescription: body.shortDescription,
    rawHtml,
    coverImage: body.coverImage,
    coverAlt: body.coverAlt
  };
}

/**
 * Create SEO Analyzer admin API controller with optional service dependency injection.
 */
export function createSeoAnalyzerController(deps = {}) {
  const analyzeFn = deps.analyzeSeoContent || analyzeSeoContent;
  const checkDupFn = deps.checkSeoCannibalization || checkSeoCannibalization;

  return {
    async analyze(req, res) {
      try {
        const { body, sourceType, slot, lang } = validateBasePayload(req);
        const rawHtml = validateAnalyzeRawHtml(body.rawHtml);
        const data = await analyzeFn(buildAnalyzePayload(body, sourceType, slot, lang, rawHtml));
        return res.status(200).json({ success: true, data });
      } catch (err) {
        return handleControllerError(res, 'seoAnalyzerController.analyze', err, 'Gagal menjalankan analisis konten SEO.');
      }
    },

    async checkDuplicate(req, res) {
      try {
        const { body, sourceType, slot, lang } = validateBasePayload(req);
        const data = await checkDupFn({
          sourceType,
          slot,
          entityId: body.entityId,
          lang,
          title: body.title,
          focusKeyphrase: body.focusKeyphrase,
          heading: body.heading,
          draftPages: body.draftPages,
          userRole: req.user?.role || ''
        });
        return res.status(200).json({ success: true, data });
      } catch (err) {
        return handleControllerError(res, 'seoAnalyzerController.checkDuplicate', err, 'Gagal memeriksa duplikasi metadata SEO.');
      }
    }
  };
}

export const seoAnalyzerController = createSeoAnalyzerController();
export default seoAnalyzerController;
