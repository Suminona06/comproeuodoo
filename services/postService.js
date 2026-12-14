import postModel from '../models/postModel.js';
import postCategoryModel from '../models/postCategoryModel.js';
import slugRedirectModel from '../models/slugRedirectModel.js';
import mediaModel from '../models/mediaModel.js';
import { processAndSaveWebP } from '../middleware/uploadMiddleware.js';
import storage from '../config/storage.js';
import { invalidateSitemapCache } from '../utils/sitemapGenerator.js';
import { sanitizeArticleHtml, sanitizeSafePath } from '../utils/sanitizer.js';
import { parseBulkIds } from '../utils/bulkIdsHelper.js';
import { validateEntitySeoFields, pickPresentEntitySeoFields } from '../utils/entitySeoHelper.js';
import { deleteOrphanUploadFile } from './bannerService.js';

export const ALLOWED_EDITOR_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEADLINE_VALUES = new Set(['on', '1', true]);
const CREATE_INVALID_SLUG_MSG = 'Format slug URL tidak valid. Gunakan huruf kecil, angka, dan tanda hubung (-) tanpa spasi.';
const UPDATE_INVALID_SLUG_MSG = 'Format slug URL tidak valid. Gunakan huruf kecil, angka, dan tanda hubung (-).';
const INVALID_POST_IMAGE_MSG = 'Path gambar tidak valid. Gunakan berkas dari Media Library atau unggah gambar baru.';

const NOOP_MEDIA_MODEL = { isRegisteredByUrl: async () => false, checkUsage: async () => [] };

const DEFAULT_DEPS = {
  postModel,
  postCategoryModel,
  slugRedirectModel,
  mediaModel,
  processAndSaveWebP,
  storage,
  deleteOrphanUploadFile,
  invalidateSitemapCache,
  sanitizeArticleHtml
};

function useDeps(deps) {
  if (!deps) return DEFAULT_DEPS;
  const fallbackMedia = deps.postModel ? NOOP_MEDIA_MODEL : mediaModel;
  return { ...DEFAULT_DEPS, ...deps, mediaModel: deps.mediaModel || fallbackMedia };
}
const trimOrNull = (val) => (val ? String(val).trim() : null);
const parseHeadlineFlag = (val) => HEADLINE_VALUES.has(val);

export function formatSlug(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/--+/g, '-');
}

export function isValidPostSlug(slug) {
  return Boolean(slug && SLUG_REGEX.test(slug));
}

function parseNullableInt(val) {
  if (!val) return null;
  const parsed = parseInt(val, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function parseScheduledAt(status, rawScheduledAt) {
  return status === 'scheduled' && rawScheduledAt ? new Date(rawScheduledAt) : null;
}

function resolvePostSeoFields(body, seoFields) {
  if (seoFields) return seoFields;
  return validateEntitySeoFields(body).seoFields || {};
}

function resolveOptionalHtml(rawVal, fallback, sanitizeFn) {
  if (rawVal === undefined) return fallback;
  return rawVal ? sanitizeFn(rawVal) : null;
}

async function validationFail(categoryModel, error, extra = {}) {
  const categories = await categoryModel.findAll();
  return { status: 'validation_error', error, categories, ...extra };
}

async function validateSlugAvailability(cleanSlug, invalidMsg, takenMsg, excludeId, d) {
  if (!isValidPostSlug(cleanSlug)) return { error: invalidMsg };
  const slugTaken = await d.postModel.isSlugTaken(cleanSlug, excludeId);
  if (slugTaken) return { error: takenMsg(cleanSlug) };
  return { slug: cleanSlug };
}

function validateOptionalPostImageUrl(rawImageUrl) {
  if (rawImageUrl === undefined) return { imageUrl: undefined };
  if (rawImageUrl === null) return { imageUrl: null };
  if (typeof rawImageUrl !== 'string') return { error: INVALID_POST_IMAGE_MSG };
  const trimmed = rawImageUrl.trim();
  if (!trimmed) return { imageUrl: null };
  const safePath = sanitizeSafePath(trimmed, '');
  return safePath ? { imageUrl: safePath } : { error: INVALID_POST_IMAGE_MSG };
}

async function resolveCoverForCreate(body, file, d) {
  if (file) {
    const imageUrl = await d.processAndSaveWebP(file.buffer, 'posts', { maxWidth: 1200, maxHeight: 800, quality: 80 });
    return { imageUrl };
  }
  const checked = validateOptionalPostImageUrl(body.image_url);
  if (checked.error) return { error: checked.error };
  return { imageUrl: checked.imageUrl ?? null };
}

async function resolveCoverForUpdate(body, file, d) {
  if (file) {
    const imageUrl = await d.processAndSaveWebP(file.buffer, 'posts', { maxWidth: 1200, maxHeight: 800, quality: 80 });
    return { imageUrl };
  }
  return validateOptionalPostImageUrl(body.image_url);
}

function buildCreatePostPayload(body, titleId, cleanSlug, imageUrl, sanitizeFn, seoFields) {
  const postStatus = body.status || 'draft';
  return {
    title_id: titleId,
    title_en: trimOrNull(body.title_en) || titleId,
    slug: cleanSlug,
    type: body.type || 'berita',
    category_id: parseNullableInt(body.category_id),
    content_id: body.content_id ? sanitizeFn(body.content_id) : null,
    content_en: body.content_en ? sanitizeFn(body.content_en) : null,
    image_url: imageUrl,
    status: postStatus,
    scheduled_at: parseScheduledAt(postStatus, body.scheduled_at),
    is_headline: parseHeadlineFlag(body.is_headline),
    ...resolvePostSeoFields(body, seoFields)
  };
}

function buildUpdatePostPayload(body, post, sanitizeFn, seoFields) {
  const postStatus = body.status || post.status;
  return {
    title_id: trimOrNull(body.title_id) || post.title_id,
    title_en: trimOrNull(body.title_en) || post.title_en,
    type: body.type || post.type,
    category_id: parseNullableInt(body.category_id),
    content_id: resolveOptionalHtml(body.content_id, post.content_id, sanitizeFn),
    content_en: resolveOptionalHtml(body.content_en, post.content_en, sanitizeFn),
    status: postStatus,
    scheduled_at: parseScheduledAt(body.status, body.scheduled_at),
    is_headline: parseHeadlineFlag(body.is_headline),
    ...pickPresentEntitySeoFields(body, seoFields)
  };
}

function preparePostUpdateData(body, post, cleanSlug, nextImageUrl, d, seoFields) {
  const updateData = buildUpdatePostPayload(body, post, d.sanitizeArticleHtml, seoFields);
  if (cleanSlug !== post.slug) updateData.slug = cleanSlug;
  if (nextImageUrl !== undefined) updateData.image_url = nextImageUrl;
  return updateData;
}

async function finalizePostUpdate(post, cleanSlug, nextImageUrl, d) {
  if (cleanSlug !== post.slug) {
    await d.slugRedirectModel.createRedirect('post', post.id, post.slug, cleanSlug);
  }
  const oldImageUrl = post.display_image || post.image_url;
  const imageChanged = nextImageUrl !== undefined && nextImageUrl !== oldImageUrl;
  if (oldImageUrl && imageChanged) {
    await d.deleteOrphanUploadFile(oldImageUrl, { storage: d.storage, mediaModel: d.mediaModel });
  }
  d.invalidateSitemapCache();
}

export async function getAdminPostList(rawQuery, deps = {}) {
  const d = useDeps(deps);
  const query = rawQuery || {};
  const type = query.type || null;
  const status = query.status || null;
  const search = query.search || null;

  const [posts, categories] = await Promise.all([
    d.postModel.findAll({ type, status, search }),
    d.postCategoryModel.findAll()
  ]);

  return { posts, categories, currentType: type, currentStatus: status, searchQuery: search };
}

export async function getPostFormCategories(deps = {}) {
  return useDeps(deps).postCategoryModel.findAll();
}

export async function getPostEditData(id, deps = {}) {
  const d = useDeps(deps);
  const [post, categories] = await Promise.all([
    d.postModel.findById(id),
    d.postCategoryModel.findAll()
  ]);
  if (!post) return { status: 'not_found', error: 'Artikel tidak ditemukan.' };
  return { status: 'ok', post, categories };
}

export async function createAdminPost(rawBody, file, deps = {}) {
  const d = useDeps(deps);
  const body = rawBody || {};
  const titleId = trimOrNull(body.title_id);
  if (!titleId) {
    return validationFail(d.postCategoryModel, 'Judul artikel (Bahasa Indonesia) wajib diisi.');
  }

  const candidateSlug = trimOrNull(body.slug) ? formatSlug(body.slug) : formatSlug(titleId);
  const slugCheck = await validateSlugAvailability(
    candidateSlug,
    CREATE_INVALID_SLUG_MSG,
    (s) => `Slug URL "${s}" sudah digunakan oleh artikel lain. Silakan ubah slug artikel.`,
    null,
    d
  );
  if (slugCheck.error) return validationFail(d.postCategoryModel, slugCheck.error);

  const seoCheck = validateEntitySeoFields(body);
  if (seoCheck.error) return validationFail(d.postCategoryModel, seoCheck.error);

  const coverResult = await resolveCoverForCreate(body, file, d);
  if (coverResult.error) return validationFail(d.postCategoryModel, coverResult.error);

  const id = await d.postModel.create(
    buildCreatePostPayload(body, titleId, slugCheck.slug, coverResult.imageUrl, d.sanitizeArticleHtml, seoCheck.seoFields)
  );
  d.invalidateSitemapCache();
  return { status: 'ok', id, message: 'Artikel berhasil disimpan.' };
}

export async function updateAdminPost(id, rawBody, file, deps = {}) {
  const d = useDeps(deps);
  const body = rawBody || {};
  const post = await d.postModel.findById(id);
  if (!post) return { status: 'not_found', error: 'Artikel tidak ditemukan.' };

  const candidateSlug = trimOrNull(body.slug) ? formatSlug(body.slug) : post.slug;
  const slugCheck = await validateSlugAvailability(
    candidateSlug,
    UPDATE_INVALID_SLUG_MSG,
    (s) => `Slug URL "${s}" sudah digunakan oleh artikel lain. Silakan gunakan slug yang berbeda.`,
    id,
    d
  );
  if (slugCheck.error) return validationFail(d.postCategoryModel, slugCheck.error, { post });

  const seoCheck = validateEntitySeoFields(body);
  if (seoCheck.error) return validationFail(d.postCategoryModel, seoCheck.error, { post });

  const coverResult = await resolveCoverForUpdate(body, file, d);
  if (coverResult.error) return validationFail(d.postCategoryModel, coverResult.error, { post });

  const updateData = preparePostUpdateData(body, post, slugCheck.slug, coverResult.imageUrl, d, seoCheck.seoFields);
  await d.postModel.update(id, updateData);
  await finalizePostUpdate(post, slugCheck.slug, coverResult.imageUrl, d);
  return { status: 'ok', message: 'Artikel berhasil diperbarui.' };
}

export async function deleteAdminPost(id, deps = {}) {
  const d = useDeps(deps);
  const post = await d.postModel.findById(id);
  if (!post) return { status: 'not_found', error: 'Artikel tidak ditemukan.' };

  await Promise.all([
    d.postModel.delete(id),
    d.slugRedirectModel.deleteByEntity('post', id)
  ]);
  const oldImageUrl = post.display_image || post.image_url;
  if (oldImageUrl) {
    await d.deleteOrphanUploadFile(oldImageUrl, { storage: d.storage, mediaModel: d.mediaModel });
  }
  d.invalidateSitemapCache();
  return { status: 'ok', message: 'Artikel berhasil dihapus.' };
}

export async function bulkDeleteAdminPosts(rawBody, deps = {}) {
  const d = useDeps(deps);
  const parsed = parseBulkIds(rawBody);
  if (parsed.status !== 'ok') {
    return { status: 'validation_error', error: parsed.error, message: parsed.error };
  }

  const ids = parsed.ids;
  const existing = await d.postModel.findByIds(ids);
  if (!Array.isArray(existing) || existing.length === 0) {
    const msg = 'Artikel yang dipilih tidak ditemukan.';
    return { status: 'not_found', error: msg, message: msg };
  }

  const foundSet = new Set(existing.map((item) => item.id));
  const targetIds = existing.map((item) => item.id);
  const skippedIds = ids.filter((id) => !foundSet.has(id));
  const [deletedCount] = await Promise.all([
    d.postModel.deleteMany(targetIds),
    d.slugRedirectModel.deleteByEntityIds('post', targetIds)
  ]);

  const uniqueImages = [...new Set(existing.map((item) => item.display_image || item.image_url).filter(Boolean))];
  await Promise.all(
    uniqueImages.map((imgUrl) => d.deleteOrphanUploadFile(imgUrl, { storage: d.storage, mediaModel: d.mediaModel }))
  );
  d.invalidateSitemapCache();

  return {
    status: 'ok',
    deletedCount,
    requestedCount: ids.length,
    skippedIds,
    message: `${deletedCount} artikel berhasil dihapus.`
  };
}

export async function uploadPostEditorImage(file, deps = {}) {
  if (!file || !file.buffer) {
    return { status: 'validation_error', error: 'Tidak ada berkas gambar yang diunggah.' };
  }
  if (!ALLOWED_EDITOR_MIMES.includes(file.mimetype)) {
    return {
      status: 'validation_error',
      error: 'Format berkas tidak didukung. Harap unggah gambar JPG, PNG, WebP, atau GIF.'
    };
  }

  const d = useDeps(deps);
  const location = await d.processAndSaveWebP(file.buffer, 'posts', {
    maxWidth: 1600,
    maxHeight: 1600,
    quality: 82
  });
  return { status: 'ok', location };
}

export default {
  ALLOWED_EDITOR_MIMES, formatSlug, isValidPostSlug, getAdminPostList, getPostFormCategories,
  getPostEditData, createAdminPost, updateAdminPost, deleteAdminPost, bulkDeleteAdminPosts, uploadPostEditorImage
};
