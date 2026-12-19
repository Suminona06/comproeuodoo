import postModel from '../models/postModel.js';
import postCategoryModel from '../models/postCategoryModel.js';
import slugRedirectModel from '../models/slugRedirectModel.js';
import mediaModel from '../models/mediaModel.js';
import { processAndSaveWebP } from '../middleware/uploadMiddleware.js';
import storage from '../config/storage.js';
import { invalidateSitemapCache } from '../utils/sitemapGenerator.js';
import { sanitizeArticleHtml } from '../utils/sanitizer.js';
import { parseBulkIds } from '../utils/bulkIdsHelper.js';
import { validateEntitySeoFields, pickPresentEntitySeoFields } from '../utils/entitySeoHelper.js';
import { deleteOrphanUploadFile } from './bannerService.js';
import { postCreateSchema, postUpdateSchema, validatePostPayload } from '../validators/contentSchemas.js';

export const ALLOWED_EDITOR_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEADLINE_VALUES = new Set(['on', '1', true]);
const CREATE_INVALID_SLUG_MSG = 'Format slug URL tidak valid. Gunakan huruf kecil, angka, dan tanda hubung (-) tanpa spasi.';
const UPDATE_INVALID_SLUG_MSG = 'Format slug URL tidak valid. Gunakan huruf kecil, angka, dan tanda hubung (-).';
const MISSING_SCHEDULE_MSG = 'Tanggal dan waktu jadwal publikasi wajib diisi untuk artikel terjadwal.';
const INVALID_SCHEDULE_MSG = 'Format tanggal dan waktu jadwal publikasi tidak valid.';

const NOOP_MEDIA_MODEL = { isRegisteredByUrl: async () => false, checkUsage: async () => [] };

const DEFAULT_DEPS = {
  postModel, postCategoryModel, slugRedirectModel, mediaModel, processAndSaveWebP,
  storage, deleteOrphanUploadFile, invalidateSitemapCache, sanitizeArticleHtml
};

function useDeps(deps) {
  if (!deps) return DEFAULT_DEPS;
  const fallbackMedia = deps.postModel ? NOOP_MEDIA_MODEL : mediaModel;
  return { ...DEFAULT_DEPS, ...deps, mediaModel: deps.mediaModel || fallbackMedia };
}
const trimOrNull = (val) => (val ? String(val).trim() : null);
const isBlank = (val) => val == null || String(val).trim() === '';
const parseHeadlineFlag = (val) => HEADLINE_VALUES.has(Array.isArray(val) ? val[val.length - 1] : val);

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

function toValidDate(raw) {
  if (isBlank(raw)) return null;
  const parsed = raw instanceof Date ? raw : new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function resolveScheduledAt(postStatus, body, existingScheduledAt = null) {
  if (postStatus !== 'scheduled') return { value: null };
  if (!Object.hasOwn(body, 'scheduled_at')) {
    const preserved = toValidDate(existingScheduledAt);
    return preserved ? { value: preserved } : { error: MISSING_SCHEDULE_MSG };
  }
  if (isBlank(body.scheduled_at)) return { error: MISSING_SCHEDULE_MSG };
  const parsed = new Date(body.scheduled_at);
  if (Number.isNaN(parsed.getTime())) return { error: INVALID_SCHEDULE_MSG };
  return { value: parsed };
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

async function resolveCoverImage(body, file, d, fallbackUndefined) {
  if (file) {
    const imageUrl = await d.processAndSaveWebP(file.buffer, 'posts', { maxWidth: 1200, maxHeight: 800, quality: 80 });
    return { imageUrl };
  }
  if (body.image_url === undefined) return { imageUrl: fallbackUndefined };
  return { imageUrl: body.image_url || null };
}

function buildCreatePostPayload(body, cleanSlug, imageUrl, scheduledAt, sanitizeFn, seoFields) {
  return {
    title_id: body.title_id,
    title_en: trimOrNull(body.title_en) || body.title_id,
    slug: cleanSlug,
    type: body.type || 'berita',
    category_id: parseNullableInt(body.category_id),
    content_id: body.content_id ? sanitizeFn(body.content_id) : null,
    content_en: body.content_en ? sanitizeFn(body.content_en) : null,
    image_url: imageUrl,
    status: body.status || 'draft',
    scheduled_at: scheduledAt,
    is_headline: parseHeadlineFlag(body.is_headline),
    ...resolvePostSeoFields(body, seoFields)
  };
}

function buildUpdatePostPayload(body, post, scheduledAt, sanitizeFn, seoFields) {
  const postStatus = body.status || post.status;
  return {
    title_id: trimOrNull(body.title_id) || post.title_id,
    title_en: trimOrNull(body.title_en) || post.title_en,
    type: body.type || post.type,
    category_id: Object.hasOwn(body, 'category_id') ? parseNullableInt(body.category_id) : post.category_id,
    content_id: resolveOptionalHtml(body.content_id, post.content_id, sanitizeFn),
    content_en: resolveOptionalHtml(body.content_en, post.content_en, sanitizeFn),
    status: postStatus,
    scheduled_at: scheduledAt,
    is_headline: Object.hasOwn(body, 'is_headline') ? parseHeadlineFlag(body.is_headline) : Boolean(post.is_headline),
    ...pickPresentEntitySeoFields(body, seoFields)
  };
}

function preparePostUpdateData(body, post, cleanSlug, nextImageUrl, scheduledAt, d, seoFields) {
  const updateData = buildUpdatePostPayload(body, post, scheduledAt, d.sanitizeArticleHtml, seoFields);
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

const CREATE_TAKEN_SLUG_MSG = (s) => `Slug URL "${s}" sudah digunakan oleh artikel lain. Silakan ubah slug artikel.`;
const UPDATE_TAKEN_SLUG_MSG = (s) => `Slug URL "${s}" sudah digunakan oleh artikel lain. Silakan gunakan slug yang berbeda.`;

async function validatePostSlugAndSeo(body, slugOpts, extra, d) {
  const candidateSlug = body.slug || slugOpts.fallbackSlug;
  const slugCheck = await validateSlugAvailability(candidateSlug, slugOpts.invalidMsg, slugOpts.takenMsg, slugOpts.excludeId, d);
  if (slugCheck.error) return { fail: await validationFail(d.postCategoryModel, slugCheck.error, extra) };
  const seoCheck = validateEntitySeoFields(body);
  if (seoCheck.error) return { fail: await validationFail(d.postCategoryModel, seoCheck.error, extra) };
  return { slug: slugCheck.slug, seoFields: seoCheck.seoFields };
}

export async function createAdminPost(rawBody, file, deps = {}) {
  const d = useDeps(deps);
  const schemaCheck = validatePostPayload(postCreateSchema, rawBody, formatSlug);
  if (!schemaCheck.success) return validationFail(d.postCategoryModel, schemaCheck.error);
  const body = schemaCheck.data;
  const scheduleCheck = resolveScheduledAt(body.status || 'draft', body);
  if (scheduleCheck.error) return validationFail(d.postCategoryModel, scheduleCheck.error);

  const slugOpts = { fallbackSlug: formatSlug(body.title_id), invalidMsg: CREATE_INVALID_SLUG_MSG, takenMsg: CREATE_TAKEN_SLUG_MSG, excludeId: null };
  const check = await validatePostSlugAndSeo(body, slugOpts, {}, d);
  if (check.fail) return check.fail;

  const coverResult = await resolveCoverImage(body, file, d, null);
  const payload = buildCreatePostPayload(body, check.slug, coverResult.imageUrl, scheduleCheck.value, d.sanitizeArticleHtml, check.seoFields);
  const id = await d.postModel.create(payload);
  d.invalidateSitemapCache();
  return { status: 'ok', id, message: 'Artikel berhasil disimpan.' };
}

export async function updateAdminPost(id, rawBody, file, deps = {}) {
  const d = useDeps(deps);
  const post = await d.postModel.findById(id);
  if (!post) return { status: 'not_found', error: 'Artikel tidak ditemukan.' };

  const schemaCheck = validatePostPayload(postUpdateSchema, rawBody, formatSlug);
  if (!schemaCheck.success) return validationFail(d.postCategoryModel, schemaCheck.error, { post });
  const body = schemaCheck.data;
  const scheduleCheck = resolveScheduledAt(body.status || post.status, body, post.scheduled_at);
  if (scheduleCheck.error) return validationFail(d.postCategoryModel, scheduleCheck.error, { post });

  const slugOpts = { fallbackSlug: post.slug, invalidMsg: UPDATE_INVALID_SLUG_MSG, takenMsg: UPDATE_TAKEN_SLUG_MSG, excludeId: id };
  const check = await validatePostSlugAndSeo(body, slugOpts, { post }, d);
  if (check.fail) return check.fail;

  const coverResult = await resolveCoverImage(body, file, d, undefined);
  const updateData = preparePostUpdateData(body, post, check.slug, coverResult.imageUrl, scheduleCheck.value, d, check.seoFields);
  await d.postModel.update(id, updateData);
  await finalizePostUpdate(post, check.slug, coverResult.imageUrl, d);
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
    return { status: 'validation_error', error: 'Format berkas tidak didukung. Harap unggah gambar JPG, PNG, WebP, atau GIF.' };
  }
  const location = await useDeps(deps).processAndSaveWebP(file.buffer, 'posts', { maxWidth: 1600, maxHeight: 1600, quality: 82 });
  return { status: 'ok', location };
}

export default {
  ALLOWED_EDITOR_MIMES, formatSlug, isValidPostSlug, getAdminPostList, getPostFormCategories,
  getPostEditData, createAdminPost, updateAdminPost, deleteAdminPost, bulkDeleteAdminPosts, uploadPostEditorImage
};
