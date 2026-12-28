import mediaModel from '../models/mediaModel.js';
import {
  processAndSaveImage,
  processAndSaveVideo,
  processAndSaveDocument
} from '../middleware/uploadMiddleware.js';
import storage from '../config/storage.js';
import { extractYouTubeId } from '../utils/youtube.js';
import { parseBulkIds } from '../utils/bulkIdsHelper.js';

export const MEDIA_DEFAULT_PER_PAGE = 25;
export const ALLOWED_MEDIA_TYPES = new Set(['all', 'image', 'video', 'document', 'youtube']);
export const ALLOWED_PER_PAGE = new Set([10, 25, 50, 100]);
const EMPTY_MEDIA_COUNTS = { all: 0, image: 0, video: 0, document: 0, youtube: 0 };

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
]);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm']);

const MEDIA_PROCESSORS = [
  {
    match: (mime) => ALLOWED_IMAGE_MIMES.has(mime),
    mediaType: 'image',
    process: (source, file) => processAndSaveImage(source, 'media', file.originalname, file.mimetype)
  },
  {
    match: (mime) => ALLOWED_VIDEO_MIMES.has(mime),
    mediaType: 'video',
    process: (source, file) => processAndSaveVideo(source, file.originalname, file.mimetype, 'media')
  },
  {
    match: (mime) => mime === 'application/pdf',
    mediaType: 'document',
    process: (source, file) => processAndSaveDocument(source, file.originalname, file.mimetype, 'media')
  }
];

function parsePositiveInt(rawValue, fallback) {
  const parsed = parseInt(rawValue, 10);
  return parsed > 0 ? parsed : fallback;
}

function resolveMediaProcessor(mimeType) {
  const mime = String(mimeType || '').toLowerCase();
  return MEDIA_PROCESSORS.find((entry) => entry.match(mime));
}

async function findBlockingUsages(media, force) {
  if (force || (!media.file_url && !media.id)) return [];
  return await mediaModel.checkUsage(media.file_url, media.id);
}

function normalizeListFilters(rawQuery) {
  const query = rawQuery || {};
  const rawType = typeof query.type === 'string' ? query.type.trim().toLowerCase() : 'all';
  const type = ALLOWED_MEDIA_TYPES.has(rawType) ? rawType : 'all';
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const rawPerPage = parseInt(query.per_page, 10);
  const perPage = ALLOWED_PER_PAGE.has(rawPerPage) ? rawPerPage : MEDIA_DEFAULT_PER_PAGE;
  const page = parsePositiveInt(query.page, 1);
  return { type, search, page, perPage };
}

function partitionUsageResults(items, usageMap) {
  const inUseItems = [];
  const safeIds = [];
  for (const item of items) {
    const usages = usageMap.get(item.id) || [];
    if (usages.length > 0) {
      inUseItems.push({ id: item.id, filename: item.filename, file_url: item.file_url, usages });
    } else {
      safeIds.push(item.id);
    }
  }
  return { inUseItems, safeIds };
}

function resolveBulkDeleteTargets(existingItems, inUseItems, safeIds, flags) {
  if (inUseItems.length > 0 && !flags.force && !flags.skipInUse) {
    return { conflict: true, targetItems: [], targetIds: [] };
  }
  if (flags.skipInUse && !flags.force) {
    const safeSet = new Set(safeIds);
    return {
      conflict: false,
      targetItems: existingItems.filter((item) => safeSet.has(item.id)),
      targetIds: safeIds
    };
  }
  return { conflict: false, targetItems: existingItems, targetIds: existingItems.map((item) => item.id) };
}

async function cleanupNonYoutubeFiles(items) {
  const urls = new Set();
  for (const item of items) {
    if (item.media_type !== 'youtube' && item.file_url) urls.add(item.file_url);
  }
  await Promise.all([...urls].map((url) => storage.delete(url)));
}

export async function getMediaLibraryViewData(rawQuery) {
  const filters = normalizeListFilters(rawQuery);
  const offset = (filters.page - 1) * filters.perPage;

  const [mediaList, totalCount, countsByType] = await Promise.all([
    mediaModel.findAll({ mediaType: filters.type, search: filters.search, limit: filters.perPage, offset }),
    mediaModel.count({ mediaType: filters.type, search: filters.search }),
    mediaModel.countByType()
  ]);

  return {
    mediaList,
    totalCount,
    countsByType,
    currentType: filters.type,
    searchQuery: filters.search,
    currentPage: filters.page,
    perPage: filters.perPage,
    totalPages: Math.ceil(totalCount / filters.perPage) || 1,
    filters
  };
}

export function buildEmptyMediaLibraryViewData(errorMsg) {
  return {
    mediaList: [],
    totalCount: 0,
    countsByType: { ...EMPTY_MEDIA_COUNTS },
    currentType: 'all',
    searchQuery: '',
    currentPage: 1,
    perPage: MEDIA_DEFAULT_PER_PAGE,
    totalPages: 1,
    filters: { type: 'all', search: '', page: 1, perPage: MEDIA_DEFAULT_PER_PAGE },
    error: errorMsg || 'Gagal memuat media library.'
  };
}

export async function getMediaPickerList(rawQuery) {
  const query = rawQuery || {};
  const type = query.type || 'all';
  const search = query.search || '';
  const parsedLimit = Math.min(parsePositiveInt(query.limit, 24), 100);
  const parsedPage = parsePositiveInt(query.page, 1);
  const offset = (parsedPage - 1) * parsedLimit;

  const [list, total] = await Promise.all([
    mediaModel.findAll({ mediaType: type, search, limit: parsedLimit, offset }),
    mediaModel.count({ mediaType: type, search })
  ]);

  return {
    list,
    pagination: {
      page: parsedPage,
      limit: parsedLimit,
      total,
      totalPages: Math.ceil(total / parsedLimit) || 1
    }
  };
}

export async function uploadAndCreateMedia(file, userId, options) {
  if (!file) return { status: 'missing_file', id: null, media: null };
  const handler = resolveMediaProcessor(file.mimetype);
  if (!handler) return { status: 'unsupported_type', id: null, media: null };

  const source = file.path || file.buffer;
  const result = await handler.process(source, file);
  const id = await mediaModel.create({
    filename: file.originalname,
    file_url: result.url,
    mime_type: file.mimetype,
    file_size: file.size,
    media_type: handler.mediaType,
    created_by: userId || null
  });
  const media = options?.includeRecord ? await mediaModel.findById(id) : null;
  return { status: 'created', id, media };
}

export async function registerYoutubeMedia(input) {
  const { youtubeUrl, title, userId } = input || {};
  const youtubeId = extractYouTubeId(youtubeUrl);
  if (!youtubeId) return { status: 'invalid_url', id: null };

  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  const filename = trimmedTitle || `YouTube Video (${youtubeId})`;
  const id = await mediaModel.create({
    filename,
    file_url: `https://www.youtube.com/embed/${youtubeId}`,
    mime_type: 'video/youtube',
    file_size: 0,
    media_type: 'youtube',
    youtube_id: youtubeId,
    created_by: userId || null
  });
  return { status: 'created', id };
}

export async function checkMediaUsage(fileUrl, mediaId = null) {
  if (!fileUrl && !mediaId) return { inUse: false, usages: [] };
  const usages = await mediaModel.checkUsage(fileUrl, mediaId);
  return { inUse: usages.length > 0, usages };
}

export async function deleteMediaItem(id, options) {
  const media = await mediaModel.findById(id);
  if (!media) return { status: 'not_found', usages: [] };

  const usages = await findBlockingUsages(media, Boolean(options?.force));
  if (usages.length > 0) return { status: 'in_use', usages };

  if (media.media_type !== 'youtube' && media.file_url) {
    await storage.delete(media.file_url);
  }
  await mediaModel.delete(id);
  return { status: 'deleted', usages: [] };
}

export async function checkMediaUsageBatch(rawBody) {
  const parsed = parseBulkIds(rawBody);
  if (parsed.status !== 'ok') return { status: 'validation_error', message: parsed.error };

  const existingItems = await mediaModel.findByIds(parsed.ids);
  if (existingItems.length === 0) {
    return { status: 'ok', totalRequested: parsed.ids.length, foundCount: 0, inUseCount: 0, safeCount: 0, inUseItems: [], safeIds: [] };
  }
  const usageMap = await mediaModel.checkUsageBatch(existingItems);
  const { inUseItems, safeIds } = partitionUsageResults(existingItems, usageMap);
  return {
    status: 'ok',
    totalRequested: parsed.ids.length,
    foundCount: existingItems.length,
    inUseCount: inUseItems.length,
    safeCount: safeIds.length,
    inUseItems,
    safeIds
  };
}

async function executeBulkDeletePlan(plan, requestedIds, inUseItems) {
  const targetIdSet = new Set(plan.targetIds);
  const skippedIds = requestedIds.filter((id) => !targetIdSet.has(id));
  if (plan.targetIds.length === 0) {
    const countsByType = await mediaModel.countByType();
    return { status: 'ok', deletedCount: 0, requestedCount: requestedIds.length, skippedIds, inUseItems, countsByType, message: 'Tidak ada media yang dihapus karena seluruh item masih digunakan.' };
  }
  await cleanupNonYoutubeFiles(plan.targetItems);
  const deletedCount = await mediaModel.deleteMany(plan.targetIds);
  const countsByType = await mediaModel.countByType();
  return { status: 'ok', deletedCount, requestedCount: requestedIds.length, skippedIds, inUseItems, countsByType, message: `${deletedCount} media berhasil dihapus.` };
}

export async function bulkDeleteMediaItems(rawBody, options = {}) {
  const parsed = parseBulkIds(rawBody);
  if (parsed.status !== 'ok') return { status: 'validation_error', message: parsed.error };

  const existingItems = await mediaModel.findByIds(parsed.ids);
  if (!Array.isArray(existingItems) || existingItems.length === 0) {
    return { status: 'not_found', message: 'Media yang dipilih tidak ditemukan.' };
  }
  const usageMap = await mediaModel.checkUsageBatch(existingItems);
  const { inUseItems, safeIds } = partitionUsageResults(existingItems, usageMap);
  const flags = { force: Boolean(options?.force), skipInUse: Boolean(options?.skipInUse) };
  const plan = resolveBulkDeleteTargets(existingItems, inUseItems, safeIds, flags);
  if (plan.conflict) {
    return { status: 'in_use', inUseItems, safeCount: safeIds.length, message: `${inUseItems.length} media sedang aktif digunakan pada konten lain.` };
  }
  return await executeBulkDeletePlan(plan, parsed.ids, inUseItems);
}

export default {
  MEDIA_DEFAULT_PER_PAGE,
  ALLOWED_MEDIA_TYPES,
  ALLOWED_PER_PAGE,
  getMediaLibraryViewData,
  buildEmptyMediaLibraryViewData,
  getMediaPickerList,
  uploadAndCreateMedia,
  registerYoutubeMedia,
  checkMediaUsage,
  checkMediaUsageBatch,
  deleteMediaItem,
  bulkDeleteMediaItems
};
