import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bulkDeleteInquiries } from '../services/inquiryService.js';
import { bulkDeleteBanners } from '../services/bannerBulkService.js';
import { bulkDeleteBrands } from '../services/brandService.js';
import inquiryModel from '../models/inquiryModel.js';
import bannerModel from '../models/bannerModel.js';
import brandModel from '../models/brandModel.js';
import inquiryController from '../controllers/admin/inquiryController.js';
import bannerController from '../controllers/admin/bannerController.js';
import brandController from '../controllers/admin/brandController.js';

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

describe('Admin Bulk Delete 3-Module Unit Tests (T-485)', () => {
  describe('1. bulkDeleteInquiries', () => {
    it('returns validation_error for empty, invalid, or >100 IDs', async () => {
      const empty = await bulkDeleteInquiries({ ids: [] });
      assert.equal(empty.status, 'validation_error');

      const invalid = await bulkDeleteInquiries({ ids: ['abc', -1] });
      assert.equal(invalid.status, 'validation_error');

      const overLimit = Array.from({ length: 101 }, (_, i) => i + 1);
      const tooMany = await bulkDeleteInquiries({ ids: overLimit });
      assert.equal(tooMany.status, 'validation_error');
    });

    it('returns not_found when none of the IDs exist', async () => {
      const res = await bulkDeleteInquiries(
        { ids: [999] },
        { inquiryModel: { async findByIds() { return []; } } }
      );
      assert.equal(res.status, 'not_found');
      assert.equal(typeof res.message, 'string');
    });

    it('deletes inquiries, reports skippedIds, and returns refreshed stats', async () => {
      let deletedTargetIds = null;
      const expectedStats = { total: 5, baru: 2, dibaca: 1, ditindaklanjuti: 1, ditolak: 1 };

      const res = await bulkDeleteInquiries(
        { ids: [10, '11', 999, 10] },
        {
          inquiryModel: {
            async findByIds() {
              return [{ id: 10 }, { id: 11 }];
            },
            async deleteMany(ids) {
              deletedTargetIds = ids;
              return ids.length;
            },
            async getStats() {
              return expectedStats;
            }
          }
        }
      );

      assert.equal(res.status, 'ok');
      assert.equal(res.deletedCount, 2);
      assert.equal(res.requestedCount, 3);
      assert.deepEqual(res.skippedIds, [999]);
      assert.deepEqual(deletedTargetIds, [10, 11]);
      assert.deepEqual(res.stats, expectedStats);
      assert.match(res.message, /2/);
    });
  });

  describe('2. bulkDeleteBanners', () => {
    it('returns validation_error and not_found appropriately', async () => {
      const invalid = await bulkDeleteBanners({ ids: [0] });
      assert.equal(invalid.status, 'validation_error');

      const notFound = await bulkDeleteBanners(
        { ids: [404] },
        { bannerModel: { async findByIds() { return []; } } }
      );
      assert.equal(notFound.status, 'not_found');
    });

    it('returns conflict (409) and aborts deleteMany when remaining active banners < 1', async () => {
      let deleteCalled = false;

      const res = await bulkDeleteBanners(
        { ids: [1, 2] },
        {
          bannerModel: {
            async findByIds() {
              return [
                { id: 1, is_active: 1, file_url: '/uploads/banners/a.webp' },
                { id: 2, is_active: true, file_url: '/uploads/banners/b.webp' }
              ];
            },
            async countActive() {
              return 2;
            },
            async deleteMany() {
              deleteCalled = true;
              return 2;
            }
          }
        }
      );

      assert.equal(res.status, 'conflict');
      assert.equal(deleteCalled, false);
      assert.match(res.message, /1 banner aktif/i);
    });

    it('allows deleting inactive banners even when only 1 active banner exists', async () => {
      let deletedTargetIds = null;
      const cleanedUrls = [];

      const res = await bulkDeleteBanners(
        { ids: [3] },
        {
          bannerModel: {
            async findByIds() {
              return [{ id: 3, is_active: 0, file_url: '/uploads/banners/inactive.webp', poster_url: null }];
            },
            async countActive() {
              return 1;
            },
            async deleteMany(ids) {
              deletedTargetIds = ids;
              return ids.length;
            }
          },
          deleteOrphanUploadFile: async (url) => {
            cleanedUrls.push(url);
            return true;
          }
        }
      );

      assert.equal(res.status, 'ok');
      assert.equal(res.deletedCount, 1);
      assert.deepEqual(deletedTargetIds, [3]);
      assert.deepEqual(cleanedUrls, ['/uploads/banners/inactive.webp']);
    });

    it('deletes banners, cleans orphan file_url & poster_url, and skips Media Library registered files', async () => {
      const deletedFromStorage = [];
      const registeredUrls = new Set(['/uploads/banners/registered.webp']);

      const res = await bulkDeleteBanners(
        { ids: [1, 2, 777] },
        {
          bannerModel: {
            async findByIds() {
              return [
                {
                  id: 1,
                  is_active: 1,
                  file_url: '/uploads/banners/orphan-video.mp4',
                  poster_url: '/uploads/banners/orphan-poster.webp'
                },
                {
                  id: 2,
                  is_active: 0,
                  file_url: '/uploads/banners/registered.webp',
                  poster_url: 'dQw4w9WgXcQ'
                }
              ];
            },
            async countActive() {
              return 3;
            },
            async deleteMany(ids) {
              return ids.length;
            }
          },
          mediaModel: {
            async isRegisteredByUrl(url) {
              return registeredUrls.has(url);
            },
            async checkUsage() {
              return [];
            }
          },
          storage: {
            async delete(url) {
              deletedFromStorage.push(url);
            }
          }
        }
      );

      assert.equal(res.status, 'ok');
      assert.equal(res.deletedCount, 2);
      assert.equal(res.requestedCount, 3);
      assert.deepEqual(res.skippedIds, [777]);
      assert.deepEqual(deletedFromStorage.sort(), [
        '/uploads/banners/orphan-poster.webp',
        '/uploads/banners/orphan-video.mp4'
      ]);
    });
  });

  describe('3. bulkDeleteBrands', () => {
    it('returns validation_error and not_found appropriately', async () => {
      const invalid = await bulkDeleteBrands({ ids: '1,2' });
      assert.equal(invalid.status, 'validation_error');

      const notFound = await bulkDeleteBrands(
        { ids: [999] },
        { brandModel: { async findByIds() { return []; } } }
      );
      assert.equal(notFound.status, 'not_found');
    });

    it('deletes brands, deduplicates logo cleanup, and skips registered Media Library assets', async () => {
      const deletedFromStorage = [];
      let deletedTargetIds = null;

      const res = await bulkDeleteBrands(
        { ids: [5, 6, 7, 888] },
        {
          brandModel: {
            async findByIds() {
              return [
                { id: 5, logo_url: '/uploads/brands/orphan-logo.webp' },
                { id: 6, logo_url: '/uploads/brands/orphan-logo.webp' },
                { id: 7, logo_url: '/uploads/brands/library-logo.webp' }
              ];
            },
            async deleteMany(ids) {
              deletedTargetIds = ids;
              return ids.length;
            }
          },
          mediaModel: {
            async isRegisteredByUrl(url) {
              return url === '/uploads/brands/library-logo.webp';
            },
            async checkUsage() {
              return [];
            }
          },
          storage: {
            async delete(url) {
              deletedFromStorage.push(url);
            }
          }
        }
      );

      assert.equal(res.status, 'ok');
      assert.equal(res.deletedCount, 3);
      assert.equal(res.requestedCount, 4);
      assert.deepEqual(res.skippedIds, [888]);
      assert.deepEqual(deletedTargetIds, [5, 6, 7]);
      assert.deepEqual(deletedFromStorage, ['/uploads/brands/orphan-logo.webp']);
    });
  });

  describe('4. Controllers bulkDestroy (400/404/409/200 & 500 DB error masking)', () => {
    it('inquiryController.bulkDestroy maps 400, 404, 200 and masks 500 DB errors', async (t) => {
      const res400 = createMockRes();
      await inquiryController.bulkDestroy({ body: { ids: [] } }, res400);
      assert.equal(res400.statusCode, 400);
      assert.equal(res400.body.success, false);

      t.mock.method(inquiryModel, 'findByIds', async () => []);
      const res404 = createMockRes();
      await inquiryController.bulkDestroy({ body: { ids: [1] } }, res404);
      assert.equal(res404.statusCode, 404);
      assert.equal(res404.body.success, false);

      t.mock.method(inquiryModel, 'findByIds', async () => [{ id: 1 }]);
      t.mock.method(inquiryModel, 'deleteMany', async () => 1);
      t.mock.method(inquiryModel, 'getStats', async () => ({ total: 0, baru: 0, dibaca: 0, ditindaklanjuti: 0, ditolak: 0 }));
      const res200 = createMockRes();
      await inquiryController.bulkDestroy({ body: { ids: [1] } }, res200);
      assert.equal(res200.statusCode, 200);
      assert.equal(res200.body.success, true);
      assert.equal(res200.body.deletedCount, 1);
      assert.equal(res200.body.stats.total, 0);

      t.mock.method(inquiryModel, 'findByIds', async () => {
        throw new Error('ER_BAD_FIELD_ERROR: secret_inquiry_sql_leak');
      });
      const res500 = createMockRes();
      await inquiryController.bulkDestroy({ body: { ids: [1] } }, res500);
      assert.equal(res500.statusCode, 500);
      assert.equal(res500.body.success, false);
      assert.equal(res500.body.message.includes('secret_inquiry_sql_leak'), false);
    });

    it('bannerController.bulkDestroy maps 400, 404, 409 and masks 500 DB errors', async (t) => {
      const res400 = createMockRes();
      await bannerController.bulkDestroy({ body: { ids: ['x'] } }, res400);
      assert.equal(res400.statusCode, 400);
      assert.equal(res400.body.success, false);

      t.mock.method(bannerModel, 'findByIds', async () => []);
      const res404 = createMockRes();
      await bannerController.bulkDestroy({ body: { ids: [1] } }, res404);
      assert.equal(res404.statusCode, 404);
      assert.equal(res404.body.success, false);

      t.mock.method(bannerModel, 'findByIds', async () => [{ id: 1, is_active: 1 }]);
      t.mock.method(bannerModel, 'countActive', async () => 1);
      const res409 = createMockRes();
      await bannerController.bulkDestroy({ body: { ids: [1] } }, res409);
      assert.equal(res409.statusCode, 409);
      assert.equal(res409.body.success, false);

      t.mock.method(bannerModel, 'findByIds', async () => {
        throw new Error('ER_LOCK_DEADLOCK: secret_banner_sql_leak');
      });
      const res500 = createMockRes();
      await bannerController.bulkDestroy({ body: { ids: [1] } }, res500);
      assert.equal(res500.statusCode, 500);
      assert.equal(res500.body.success, false);
      assert.equal(res500.body.message.includes('secret_banner_sql_leak'), false);
    });

    it('brandController.bulkDestroy maps 400, 404, 200 and masks 500 DB errors', async (t) => {
      const res400 = createMockRes();
      await brandController.bulkDestroy({ body: { ids: [] } }, res400);
      assert.equal(res400.statusCode, 400);
      assert.equal(res400.body.success, false);

      t.mock.method(brandModel, 'findByIds', async () => []);
      const res404 = createMockRes();
      await brandController.bulkDestroy({ body: { ids: [1] } }, res404);
      assert.equal(res404.statusCode, 404);
      assert.equal(res404.body.success, false);

      t.mock.method(brandModel, 'findByIds', async () => [{ id: 1, logo_url: null }]);
      t.mock.method(brandModel, 'deleteMany', async () => 1);
      const res200 = createMockRes();
      await brandController.bulkDestroy({ body: { ids: [1] } }, res200);
      assert.equal(res200.statusCode, 200);
      assert.equal(res200.body.success, true);
      assert.equal(res200.body.deletedCount, 1);

      t.mock.method(brandModel, 'findByIds', async () => {
        throw new Error('ER_NO_SUCH_TABLE: secret_brand_sql_leak');
      });
      const res500 = createMockRes();
      await brandController.bulkDestroy({ body: { ids: [1] } }, res500);
      assert.equal(res500.statusCode, 500);
      assert.equal(res500.body.success, false);
      assert.equal(res500.body.message.includes('secret_brand_sql_leak'), false);
    });
  });
});
