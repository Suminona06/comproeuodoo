import bannerModel from '../models/bannerModel.js';
import { deleteOrphanUploadFile } from './bannerService.js';
import { parseBulkIds } from '../utils/bulkIdsHelper.js';

const MIN_ACTIVE_BANNER_MSG = 'Minimal harus tersisa 1 banner aktif di sistem.';

const isActiveBanner = (banner) => banner.is_active === 1 || banner.is_active === true;

async function violatesMinActiveBanner(existing, model) {
  const selectedActiveCount = existing.filter(isActiveBanner).length;
  if (selectedActiveCount === 0) return false;
  const activeCount = await model.countActive();
  return activeCount - selectedActiveCount < 1;
}

function collectUniqueBannerUrls(banners) {
  const urls = new Set();
  for (const banner of banners) {
    if (banner.file_url) urls.add(banner.file_url);
    if (banner.poster_url) urls.add(banner.poster_url);
  }
  return [...urls];
}

async function cleanupDeletedBannerFiles(banners, deps) {
  const cleaner = deps.deleteOrphanUploadFile || deleteOrphanUploadFile;
  const urls = collectUniqueBannerUrls(banners);
  await Promise.all(urls.map((url) => cleaner(url, deps)));
}

export async function bulkDeleteBanners(rawBody, deps = {}) {
  const model = deps.bannerModel || bannerModel;
  const parsed = parseBulkIds(rawBody);
  if (parsed.status !== 'ok') {
    return { status: 'validation_error', error: parsed.error, message: parsed.error };
  }

  const ids = parsed.ids;
  const existing = await model.findByIds(ids);
  if (!Array.isArray(existing) || existing.length === 0) {
    const msg = 'Banner yang dipilih tidak ditemukan.';
    return { status: 'not_found', error: msg, message: msg };
  }

  if (await violatesMinActiveBanner(existing, model)) {
    return { status: 'conflict', error: MIN_ACTIVE_BANNER_MSG, message: MIN_ACTIVE_BANNER_MSG };
  }

  const foundSet = new Set(existing.map((item) => item.id));
  const targetIds = existing.map((item) => item.id);
  const skippedIds = ids.filter((id) => !foundSet.has(id));
  const deletedCount = await model.deleteMany(targetIds);

  if (deletedCount > 0) {
    await cleanupDeletedBannerFiles(existing, deps);
  }

  return {
    status: 'ok',
    deletedCount,
    requestedCount: ids.length,
    skippedIds,
    message: `${deletedCount} banner berhasil dihapus.`
  };
}

export default {
  bulkDeleteBanners
};
