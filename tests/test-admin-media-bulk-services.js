import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

process.env.NODE_ENV = 'test';

const {
  MEDIA_DEFAULT_PER_PAGE,
  getMediaLibraryViewData,
  buildEmptyMediaLibraryViewData,
  checkMediaUsageBatch,
  bulkDeleteMediaItems
} = await import('../services/mediaService.js');
const { default: mediaModel } = await import('../models/mediaModel.js');
const { default: storage } = await import('../config/storage.js');
const { default: mediaController } = await import('../controllers/admin/mediaController.js');

const DEFAULT_COUNTS = { all: 12, image: 6, video: 3, document: 2, youtube: 1 };

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

function stubLibraryModels(t, { list = [], total = 0, counts = DEFAULT_COUNTS } = {}) {
  const captured = { findAllArgs: null, countArgs: null };
  t.mock.method(mediaModel, 'findAll', async (args) => {
    captured.findAllArgs = args;
    return list;
  });
  t.mock.method(mediaModel, 'count', async (args) => {
    captured.countArgs = args;
    return total;
  });
  t.mock.method(mediaModel, 'countByType', async () => ({ ...counts }));
  return captured;
}

describe('Admin Media Library Pagination & Bulk Delete Service Tests (T-669)', () => {
  describe('1. getMediaLibraryViewData whitelist & pagination', () => {
    it('uses default type=all, page=1, perPage=25, offset=0 for empty query', async (t) => {
      const captured = stubLibraryModels(t, { list: [{ id: 1 }], total: 0 });
      const data = await getMediaLibraryViewData({});

      assert.equal(MEDIA_DEFAULT_PER_PAGE, 25);
      assert.equal(data.currentType, 'all');
      assert.equal(data.searchQuery, '');
      assert.equal(data.currentPage, 1);
      assert.equal(data.perPage, 25);
      assert.equal(data.totalPages, 1);
      assert.deepEqual(data.countsByType, DEFAULT_COUNTS);
      assert.deepEqual(captured.findAllArgs, { mediaType: 'all', search: '', limit: 25, offset: 0 });
      assert.deepEqual(captured.countArgs, { mediaType: 'all', search: '' });
    });

    it('accepts all whitelisted media types and normalizes case/whitespace', async (t) => {
      for (const type of ['all', 'image', 'video', 'document', 'youtube']) {
        const captured = stubLibraryModels(t, { total: 5 });
        const data = await getMediaLibraryViewData({ type: ` ${type.toUpperCase()} ` });
        assert.equal(data.currentType, type);
        assert.equal(captured.findAllArgs.mediaType, type);
        assert.equal(captured.countArgs.mediaType, type);
        t.mock.restoreAll();
      }
    });

    it('falls back to type=all for invalid media type values', async (t) => {
      for (const badType of ['exe', 'audio', '', null, 123]) {
        const captured = stubLibraryModels(t, { total: 0 });
        const data = await getMediaLibraryViewData({ type: badType });
        assert.equal(data.currentType, 'all');
        assert.equal(captured.findAllArgs.mediaType, 'all');
        t.mock.restoreAll();
      }
    });

    it('accepts whitelisted per_page values [10, 25, 50, 100] and calculates offset/totalPages', async (t) => {
      for (const perPage of [10, 25, 50, 100]) {
        const captured = stubLibraryModels(t, { total: perPage * 2 + 1 });
        const data = await getMediaLibraryViewData({ page: '3', per_page: String(perPage), search: '  hero  ' });
        assert.equal(data.perPage, perPage);
        assert.equal(data.currentPage, 3);
        assert.equal(data.searchQuery, 'hero');
        assert.equal(data.totalPages, 3);
        assert.equal(captured.findAllArgs.limit, perPage);
        assert.equal(captured.findAllArgs.offset, perPage * 2);
        assert.equal(captured.findAllArgs.search, 'hero');
        t.mock.restoreAll();
      }
    });

    it('falls back safely to page=1 and perPage=25 for invalid pagination values', async (t) => {
      const invalidCases = [
        { page: '0', per_page: '15' },
        { page: '-4', per_page: '0' },
        { page: 'abc', per_page: '-10' },
        { page: null, per_page: '999' },
        { page: undefined, per_page: 'invalid' }
      ];
      for (const query of invalidCases) {
        const captured = stubLibraryModels(t, { total: 26 });
        const data = await getMediaLibraryViewData(query);
        assert.equal(data.currentPage, 1);
        assert.equal(data.perPage, 25);
        assert.equal(data.totalPages, 2);
        assert.equal(captured.findAllArgs.limit, 25);
        assert.equal(captured.findAllArgs.offset, 0);
        t.mock.restoreAll();
      }
    });

    it('buildEmptyMediaLibraryViewData defaults to perPage=25', () => {
      const empty = buildEmptyMediaLibraryViewData('Gagal uji');
      assert.equal(empty.perPage, 25);
      assert.equal(empty.currentPage, 1);
      assert.equal(empty.totalPages, 1);
      assert.equal(empty.error, 'Gagal uji');
      assert.deepEqual(empty.countsByType, { all: 0, image: 0, video: 0, document: 0, youtube: 0 });
    });
  });

  describe('2. checkMediaUsageBatch', () => {
    it('rejects empty, invalid, and >100 ID payloads', async () => {
      const overLimit = Array.from({ length: 101 }, (_, i) => i + 1);
      for (const payload of [null, {}, { ids: [] }, { ids: '1,2' }, { ids: ['abc', -1] }, { ids: [0] }, { ids: overLimit }]) {
        const result = await checkMediaUsageBatch(payload);
        assert.equal(result.status, 'validation_error');
        assert.equal(typeof result.message, 'string');
      }
    });

    it('returns empty counts when none of the requested IDs exist', async (t) => {
      t.mock.method(mediaModel, 'findByIds', async () => []);
      const checkBatchSpy = t.mock.method(mediaModel, 'checkUsageBatch', async () => new Map());

      const result = await checkMediaUsageBatch({ ids: [101, 102, 101] });
      assert.equal(result.status, 'ok');
      assert.equal(result.totalRequested, 2);
      assert.equal(result.foundCount, 0);
      assert.equal(result.inUseCount, 0);
      assert.equal(result.safeCount, 0);
      assert.deepEqual(result.inUseItems, []);
      assert.deepEqual(result.safeIds, []);
      assert.equal(checkBatchSpy.mock.callCount(), 0);
    });

    it('separates inUseItems and safeIds accurately', async (t) => {
      const items = [
        { id: 1, filename: 'banner.webp', file_url: '/uploads/media/banner.webp', media_type: 'image' },
        { id: 2, filename: 'unused.pdf', file_url: '/uploads/media/unused.pdf', media_type: 'document' },
        { id: 3, filename: 'yt-clip', file_url: 'https://www.youtube.com/embed/abc123', media_type: 'youtube' }
      ];
      const usagesFor1 = [{ source: 'Banner', label: 'Hero Utama' }];
      const usagesFor3 = [{ source: 'Artikel Berita', label: 'Rilis Produk' }];

      t.mock.method(mediaModel, 'findByIds', async () => items);
      t.mock.method(mediaModel, 'checkUsageBatch', async () => new Map([
        [1, usagesFor1],
        [2, []],
        [3, usagesFor3]
      ]));

      const result = await checkMediaUsageBatch({ ids: [1, '2', 3, 999] });
      assert.equal(result.status, 'ok');
      assert.equal(result.totalRequested, 4);
      assert.equal(result.foundCount, 3);
      assert.equal(result.inUseCount, 2);
      assert.equal(result.safeCount, 1);
      assert.deepEqual(result.safeIds, [2]);
      assert.deepEqual(result.inUseItems, [
        { id: 1, filename: 'banner.webp', file_url: '/uploads/media/banner.webp', usages: usagesFor1 },
        { id: 3, filename: 'yt-clip', file_url: 'https://www.youtube.com/embed/abc123', usages: usagesFor3 }
      ]);
    });
  });

  describe('3. bulkDeleteMediaItems', () => {
    it('returns validation_error for empty, invalid, and >100 IDs', async () => {
      const overLimit = Array.from({ length: 101 }, (_, i) => i + 1);
      for (const payload of [{ ids: [] }, { ids: ['bad'] }, { ids: [-3] }, { ids: overLimit }]) {
        const result = await bulkDeleteMediaItems(payload);
        assert.equal(result.status, 'validation_error');
      }
    });

    it('returns not_found (404) when none of the IDs exist', async (t) => {
      t.mock.method(mediaModel, 'findByIds', async () => []);
      const result = await bulkDeleteMediaItems({ ids: [555, 666] });
      assert.equal(result.status, 'not_found');
      assert.equal(typeof result.message, 'string');
    });

    it('returns in_use (409) by default without calling storage.delete or deleteMany', async (t) => {
      const items = [
        { id: 1, filename: 'used.webp', file_url: '/uploads/media/used.webp', media_type: 'image' },
        { id: 2, filename: 'free.webp', file_url: '/uploads/media/free.webp', media_type: 'image' }
      ];
      t.mock.method(mediaModel, 'findByIds', async () => items);
      t.mock.method(mediaModel, 'checkUsageBatch', async () => new Map([
        [1, [{ source: 'Katalog Produk', label: 'Botol PET' }]],
        [2, []]
      ]));
      const storageSpy = t.mock.method(storage, 'delete', async () => true);
      const deleteManySpy = t.mock.method(mediaModel, 'deleteMany', async () => 0);

      const result = await bulkDeleteMediaItems({ ids: [1, 2] });
      assert.equal(result.status, 'in_use');
      assert.equal(result.safeCount, 1);
      assert.equal(result.inUseItems.length, 1);
      assert.equal(result.inUseItems[0].id, 1);
      assert.equal(storageSpy.mock.callCount(), 0);
      assert.equal(deleteManySpy.mock.callCount(), 0);
    });

    it('skipInUse=true skips active items, deletes only safeIds, ignores youtube storage, and returns countsByType', async (t) => {
      const items = [
        { id: 1, filename: 'used.webp', file_url: '/uploads/media/used.webp', media_type: 'image' },
        { id: 2, filename: 'safe.webp', file_url: '/uploads/media/safe.webp', media_type: 'image' },
        { id: 3, filename: 'safe-yt', file_url: 'https://www.youtube.com/embed/xyz789', media_type: 'youtube' }
      ];
      const updatedCounts = { all: 9, image: 5, video: 3, document: 1, youtube: 0 };
      let deletedTargetIds = null;
      const deletedUrls = [];

      t.mock.method(mediaModel, 'findByIds', async () => items);
      t.mock.method(mediaModel, 'checkUsageBatch', async () => new Map([
        [1, [{ source: 'Merek', label: 'Euodoo' }]],
        [2, []],
        [3, []]
      ]));
      t.mock.method(storage, 'delete', async (url) => {
        deletedUrls.push(url);
        return true;
      });
      t.mock.method(mediaModel, 'deleteMany', async (ids) => {
        deletedTargetIds = ids;
        return ids.length;
      });
      t.mock.method(mediaModel, 'countByType', async () => updatedCounts);

      const result = await bulkDeleteMediaItems({ ids: [1, 2, 3, 999] }, { skipInUse: true });
      assert.equal(result.status, 'ok');
      assert.equal(result.deletedCount, 2);
      assert.equal(result.requestedCount, 4);
      assert.deepEqual(result.skippedIds, [1, 999]);
      assert.deepEqual(deletedTargetIds, [2, 3]);
      assert.deepEqual(deletedUrls, ['/uploads/media/safe.webp']);
      assert.deepEqual(result.countsByType, updatedCounts);
      assert.equal(result.inUseItems.length, 1);
    });

    it('skipInUse=true returns deletedCount=0 without deleting when all items are active', async (t) => {
      const items = [{ id: 10, filename: 'active.webp', file_url: '/uploads/media/active.webp', media_type: 'image' }];
      const updatedCounts = { all: 1, image: 1, video: 0, document: 0, youtube: 0 };

      t.mock.method(mediaModel, 'findByIds', async () => items);
      t.mock.method(mediaModel, 'checkUsageBatch', async () => new Map([
        [10, [{ source: 'Pengaturan', label: 'site_logo' }]]
      ]));
      const storageSpy = t.mock.method(storage, 'delete', async () => true);
      const deleteManySpy = t.mock.method(mediaModel, 'deleteMany', async () => 0);
      t.mock.method(mediaModel, 'countByType', async () => updatedCounts);

      const result = await bulkDeleteMediaItems({ ids: [10] }, { skipInUse: true });
      assert.equal(result.status, 'ok');
      assert.equal(result.deletedCount, 0);
      assert.equal(result.requestedCount, 1);
      assert.deepEqual(result.skippedIds, [10]);
      assert.deepEqual(result.countsByType, updatedCounts);
      assert.equal(storageSpy.mock.callCount(), 0);
      assert.equal(deleteManySpy.mock.callCount(), 0);
    });

    it('force=true deletes all found items including active ones and skips youtube storage', async (t) => {
      const items = [
        { id: 1, filename: 'used-img.webp', file_url: '/uploads/media/used-img.webp', media_type: 'image' },
        { id: 2, filename: 'used-dup.webp', file_url: '/uploads/media/used-img.webp', media_type: 'image' },
        { id: 3, filename: 'used-vid.mp4', file_url: '/uploads/media/used-vid.mp4', media_type: 'video' },
        { id: 4, filename: 'used-yt', file_url: 'https://www.youtube.com/embed/force123', media_type: 'youtube' }
      ];
      const updatedCounts = { all: 0, image: 0, video: 0, document: 0, youtube: 0 };
      let deletedTargetIds = null;
      const deletedUrls = [];

      t.mock.method(mediaModel, 'findByIds', async () => items);
      t.mock.method(mediaModel, 'checkUsageBatch', async () => new Map([
        [1, [{ source: 'Banner', label: 'A' }]],
        [2, [{ source: 'Banner', label: 'B' }]],
        [3, [{ source: 'Banner', label: 'C' }]],
        [4, [{ source: 'Artikel Berita', label: 'D' }]]
      ]));
      t.mock.method(storage, 'delete', async (url) => {
        deletedUrls.push(url);
        return true;
      });
      t.mock.method(mediaModel, 'deleteMany', async (ids) => {
        deletedTargetIds = ids;
        return ids.length;
      });
      t.mock.method(mediaModel, 'countByType', async () => updatedCounts);

      const result = await bulkDeleteMediaItems({ ids: [1, 2, 3, 4] }, { force: true, skipInUse: true });
      assert.equal(result.status, 'ok');
      assert.equal(result.deletedCount, 4);
      assert.deepEqual(result.skippedIds, []);
      assert.deepEqual(deletedTargetIds, [1, 2, 3, 4]);
      assert.deepEqual(deletedUrls.sort(), ['/uploads/media/used-img.webp', '/uploads/media/used-vid.mp4']);
      assert.deepEqual(result.countsByType, updatedCounts);
    });
  });

  describe('4. mediaController bulkDestroy & apiCheckUsageBatch error mapping', () => {
    it('maps 400, 404, 409, 200 and masks 500 DB errors on bulkDestroy', async (t) => {
      const res400 = createMockRes();
      await mediaController.bulkDestroy({ body: { ids: [] } }, res400);
      assert.equal(res400.statusCode, 400);
      assert.equal(res400.body.success, false);

      t.mock.method(mediaModel, 'findByIds', async () => []);
      const res404 = createMockRes();
      await mediaController.bulkDestroy({ body: { ids: [1] } }, res404);
      assert.equal(res404.statusCode, 404);
      assert.equal(res404.body.success, false);

      t.mock.method(mediaModel, 'findByIds', async () => [{ id: 1, filename: 'a.webp', file_url: '/uploads/media/a.webp', media_type: 'image' }]);
      t.mock.method(mediaModel, 'checkUsageBatch', async () => new Map([[1, [{ source: 'Banner', label: 'Hero' }]]]));
      const res409 = createMockRes();
      await mediaController.bulkDestroy({ body: { ids: [1] } }, res409);
      assert.equal(res409.statusCode, 409);
      assert.equal(res409.body.success, false);
      assert.equal(res409.body.inUse, true);
      assert.equal(res409.body.safeCount, 0);

      t.mock.method(mediaModel, 'findByIds', async () => {
        throw new Error('ER_BAD_FIELD_ERROR: secret_media_sql_leak');
      });
      const res500 = createMockRes();
      await mediaController.bulkDestroy({ body: { ids: [1] } }, res500);
      assert.equal(res500.statusCode, 500);
      assert.equal(res500.body.success, false);
      assert.equal(res500.body.message.includes('secret_media_sql_leak'), false);
    });

    it('maps 400 and masks 500 DB errors on apiCheckUsageBatch', async (t) => {
      const res400 = createMockRes();
      await mediaController.apiCheckUsageBatch({ body: { ids: ['bad'] } }, res400);
      assert.equal(res400.statusCode, 400);
      assert.equal(res400.body.success, false);

      t.mock.method(mediaModel, 'findByIds', async () => {
        throw new Error('ER_LOCK_DEADLOCK: secret_usage_sql_leak');
      });
      const res500 = createMockRes();
      await mediaController.apiCheckUsageBatch({ body: { ids: [1] } }, res500);
      assert.equal(res500.statusCode, 500);
      assert.equal(res500.body.success, false);
      assert.equal(res500.body.message.includes('secret_usage_sql_leak'), false);
    });
  });
});
