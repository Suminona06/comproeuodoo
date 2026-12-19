import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import ejs from 'ejs';
import { pool } from '../config/database.js';
import { closeSessionStore } from '../config/session.js';
import { isSafeActionUrl } from '../services/pageHeroBannerService.js';
import postController from '../controllers/admin/postController.js';
import postModel from '../models/postModel.js';
import postCategoryModel from '../models/postCategoryModel.js';
import { uploadAndCreateMedia } from '../services/mediaService.js';
import {
  mediaFilter,
  saveSettingUpload,
  generateFaviconSet
} from '../middleware/uploadMiddleware.js';
import { applyFaviconUpdates } from '../services/settingMediaService.js';
import { SettingValidationError } from '../services/settingFooterService.js';
import { createAdminPost, updateAdminPost } from '../services/postService.js';
import { createAdminProduct, updateAdminProduct, deleteAdminProduct, bulkDeleteAdminProducts } from '../services/productCrudService.js';
import { createProductCategory, updateProductCategory } from '../services/productCategoryService.js';
import { createPostCategory, updatePostCategory } from '../services/postCategoryService.js';
import productCategoryController from '../controllers/admin/productCategoryController.js';
import productCategoryModel from '../models/productCategoryModel.js';
import { getProductDetailData } from '../services/publicProductService.js';
import publicProductController from '../controllers/public/productController.js';
import productModel from '../models/productModel.js';
import slugRedirectModel from '../models/slugRedirectModel.js';
import { AppValidationError } from '../utils/adminError.js';

function createMockRes() {
  return {
    statusCode: 200,
    locals: { csrfToken: 'test-csrf', currentLang: 'id', settings: {}, t: (k) => k },
    rendered: null,
    redirectedTo: null,
    redirectStatus: null,
    jsonPayload: null,
    status(code) { this.statusCode = code; return this; },
    render(view, data) { this.rendered = { view, data }; return this; },
    redirect(codeOrUrl, maybeUrl) {
      if (typeof codeOrUrl === 'number') {
        this.redirectStatus = codeOrUrl;
        this.redirectedTo = maybeUrl;
      } else {
        this.redirectStatus = 302;
        this.redirectedTo = codeOrUrl;
      }
      return this;
    },
    json(payload) { this.jsonPayload = payload; return this; }
  };
}

describe('Security, Stability & Slug Hardening Regression Suite (T-627)', () => {
  after(async () => {
    await closeSessionStore();
    await pool.end();
  });

  describe('Domain 1: Safe Action URL (isSafeActionUrl)', () => {
    it('rejects breakout characters for both image_url and cta_url while accepting valid URLs', () => {
      const forbiddenChars = ["'", '"', '(', ')', ';', '\\', '<', '>'];
      for (const ch of forbiddenChars) {
        assert.equal(isSafeActionUrl(`/uploads/hero${ch}.webp`, false), false, `image_url path should reject ${ch}`);
        assert.equal(isSafeActionUrl(`https://euodoo.co.id/hero${ch}.webp`, false), false, `image_url URL should reject ${ch}`);
        assert.equal(isSafeActionUrl(`/products?q=${ch}`, true), false, `cta_url path should reject ${ch}`);
        assert.equal(isSafeActionUrl(`https://euodoo.co.id/promo?q=${ch}`, true), false, `cta_url URL should reject ${ch}`);
        assert.equal(isSafeActionUrl(`#section${ch}`, true), false, `cta_url hash should reject ${ch}`);
      }

      assert.equal(isSafeActionUrl('/uploads/pages/hero.webp', false), true);
      assert.equal(isSafeActionUrl('https://euodoo.co.id/uploads/hero.webp', false), true);
      assert.equal(isSafeActionUrl('/products', true), true);
      assert.equal(isSafeActionUrl('https://euodoo.co.id/products?cat=hdpe', true), true);
      assert.equal(isSafeActionUrl('#contact', true), true);
      assert.equal(isSafeActionUrl('#contact', false), false);
    });
  });

  describe('Domain 2: postController.store Without MySQL', () => {
    it('executes postController.store error masking and AppValidationError forwarding cleanly under DB_PORT=1', async () => {
      const origIsSlugTaken = postModel.isSlugTaken;
      const origCreate = postModel.create;

      try {
        postModel.isSlugTaken = async () => false;
        postModel.create = async () => { throw new Error('ER_DUP_ENTRY secret_posts'); };

        const dbErrRes = createMockRes();
        await postController.store({ body: { title_id: 'Artikel Aman' } }, dbErrRes);
        assert.equal(dbErrRes.redirectedTo.includes('ER_DUP_ENTRY'), false);
        assert.equal(decodeURIComponent(dbErrRes.redirectedTo), '/admin/posts?error=Gagal menyimpan artikel.');

        postModel.create = async () => { throw new AppValidationError('Sampul tidak valid.'); };
        const appErrRes = createMockRes();
        await postController.store({ body: { title_id: 'Artikel Aman' } }, appErrRes);
        assert.equal(
          decodeURIComponent(appErrRes.redirectedTo),
          '/admin/posts?error=Gagal menyimpan artikel: Sampul tidak valid.'
        );
      } finally {
        postModel.isSlugTaken = origIsSlugTaken;
        postModel.create = origCreate;
      }
    });
  });

  describe('Domain 3: Strict ICO Rejection & Explicit Favicon Validation', () => {
    it('rejects .ico uploads across uploadAndCreateMedia, mediaFilter, saveSettingUpload, and generateFaviconSet', async () => {
      for (const mime of ['image/x-icon', 'image/vnd.microsoft.icon']) {
        const mediaRes = await uploadAndCreateMedia(
          { originalname: 'favicon.ico', mimetype: mime, buffer: Buffer.from([0x00, 0x00, 0x01, 0x00]), size: 4 },
          1
        );
        assert.deepEqual(mediaRes, { status: 'unsupported_type', id: null, media: null });

        let filterErr = null;
        mediaFilter({}, { originalname: 'favicon.ico', mimetype: mime }, (err) => { filterErr = err; });
        assert.equal(filterErr instanceof AppValidationError, true);
        assert.equal(filterErr.statusCode, 400);

        await assert.rejects(
          () => saveSettingUpload({ originalname: 'favicon.ico', mimetype: mime, buffer: Buffer.from([0x00, 0x00, 0x01, 0x00]) }),
          (err) => err instanceof AppValidationError && err.statusCode === 400
        );
      }

      const icoBuffer = Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01, 0x00]);
      await assert.rejects(
        () => saveSettingUpload({ originalname: 'disguised.png', mimetype: 'image/png', buffer: icoBuffer }),
        (err) => err instanceof AppValidationError && err.statusCode === 400
      );

      await assert.rejects(
        () => saveSettingUpload({ originalname: null, mimetype: 'image/png', buffer: icoBuffer }),
        (err) => err instanceof AppValidationError && err.statusCode === 400
      );

      await assert.rejects(
        () => saveSettingUpload({ originalname: null, mimetype: 'image/webp', buffer: icoBuffer }),
        (err) => err instanceof AppValidationError && err.statusCode === 400
      );

      await assert.rejects(
        () => generateFaviconSet('/uploads/settings/favicon.ico'),
        (err) => err instanceof AppValidationError && err.statusCode === 400
      );

      await assert.rejects(
        () => generateFaviconSet(icoBuffer),
        (err) => err instanceof AppValidationError && err.statusCode === 400
      );
    });

    it('applyFaviconUpdates throws SettingValidationError on explicit favicon failure and stores no raw path', async () => {
      const updatesFromPath = {};
      await assert.rejects(
        () => applyFaviconUpdates(
          updatesFromPath,
          { site_favicon: '/uploads/settings/missing-or-ico.ico' },
          {},
          {
            settingModel: { async getAll() { return {}; } },
            generateFaviconSet: async () => {
              throw new AppValidationError('Format .ico tidak didukung sebagai sumber favicon. Gunakan PNG, JPG, atau WebP.');
            }
          }
        ),
        (err) => err instanceof SettingValidationError && err.isValidationError === true
      );
      assert.equal(updatesFromPath.site_favicon, undefined);
      assert.equal(updatesFromPath.site_favicon_source, undefined);

      const updatesFromUpload = {};
      await assert.rejects(
        () => applyFaviconUpdates(
          updatesFromUpload,
          {},
          { favicon_file: [{ buffer: Buffer.from('corrupt-bytes') }] },
          {
            settingModel: { async getAll() { return {}; } },
            generateFaviconSet: async () => {
              throw new Error('Input buffer contains unsupported image format');
            }
          }
        ),
        (err) => err instanceof SettingValidationError && err.isValidationError === true
      );
      assert.equal(updatesFromUpload.site_favicon, undefined);
      assert.equal(updatesFromUpload.site_favicon_source, undefined);
    });
  });

  describe('Domain 4: Scheduled Post Partial Update, Date Validation & Headline Flag', () => {
    it('preserves scheduled_at, category_id, and is_headline on partial update, validates scheduled_at, and maps checkbox array', async () => {
      const existingScheduledAt = '2026-12-28T09:00:00.000Z';
      const existingPost = {
        id: 31,
        title_id: 'Rilis Terjadwal',
        title_en: 'Scheduled Release',
        slug: 'rilis-terjadwal',
        type: 'berita',
        category_id: 7,
        content_id: '<p>Isi</p>',
        content_en: '<p>Body</p>',
        status: 'scheduled',
        scheduled_at: existingScheduledAt,
        is_headline: 1
      };

      let lastUpdatePayload = null;
      let updateCalls = 0;
      const deps = {
        postCategoryModel: { async findAll() { return [{ id: 7, name_id: 'Berita' }]; } },
        postModel: {
          async findById() { return existingPost; },
          async isSlugTaken() { return false; },
          async create() { throw new Error('must not create'); },
          async update(_id, data) {
            updateCalls += 1;
            lastUpdatePayload = data;
            return true;
          }
        },
        slugRedirectModel: { async createRedirect() {} },
        invalidateSitemapCache() {}
      };

      const partialRes = await updateAdminPost(31, { title_id: 'Judul Baru Parsial' }, null, deps);
      assert.equal(partialRes.status, 'ok');
      assert.equal(updateCalls, 1);
      assert.equal(lastUpdatePayload.status, 'scheduled');
      assert.equal(lastUpdatePayload.scheduled_at instanceof Date, true);
      assert.equal(lastUpdatePayload.scheduled_at.toISOString(), existingScheduledAt);
      assert.equal(lastUpdatePayload.category_id, 7);
      assert.equal(lastUpdatePayload.is_headline, true);

      const uncheckRes = await updateAdminPost(31, { is_headline: '0' }, null, deps);
      assert.equal(uncheckRes.status, 'ok');
      assert.equal(lastUpdatePayload.is_headline, false);

      const checkArrayRes = await updateAdminPost(31, { is_headline: ['0', '1'] }, null, deps);
      assert.equal(checkArrayRes.status, 'ok');
      assert.equal(lastUpdatePayload.is_headline, true);

      const invalidCreateEmpty = await createAdminPost({ title_id: 'Jadwal Kosong', status: 'scheduled', scheduled_at: '' }, null, deps);
      assert.equal(invalidCreateEmpty.status, 'validation_error');

      const invalidCreateDate = await createAdminPost({ title_id: 'Jadwal Salah', status: 'scheduled', scheduled_at: 'invalid-date' }, null, deps);
      assert.equal(invalidCreateDate.status, 'validation_error');

      const invalidUpdateDate = await updateAdminPost(31, { status: 'scheduled', scheduled_at: 'not-a-date' }, null, deps);
      assert.equal(invalidUpdateDate.status, 'validation_error');
      assert.equal(updateCalls, 3);

      const origFindAllCats = postCategoryModel.findAll;
      const origFindPostById = postModel.findById;
      postCategoryModel.findAll = async () => [{ id: 7, name_id: 'Berita' }];
      postModel.findById = async () => existingPost;
      try {
        const res400 = createMockRes();
        await postController.store({ body: { title_id: 'Jadwal Salah', status: 'scheduled', scheduled_at: 'invalid' } }, res400);
        assert.equal(res400.statusCode, 400);
        assert.equal(res400.rendered.view, 'admin/posts/create');

        const editErrRes = createMockRes();
        await postController.update(
          { params: { id: 31 }, body: { status: 'scheduled', scheduled_at: 'not-a-date', is_headline: '0' } },
          editErrRes
        );
        assert.equal(editErrRes.statusCode, 400);
        assert.equal(editErrRes.rendered.view, 'admin/posts/edit');
        const renderedUnchecked = await ejs.renderFile('views/admin/posts/edit.ejs', {
          ...editErrRes.rendered.data,
          t: (k) => k,
          user: {},
          settings: {},
          currentLang: 'id',
          currentUrl: '/admin/posts/31/edit',
          siteName: 'Euodoo'
        });
        assert.match(renderedUnchecked, /id="scheduled_at"[^>]*value=""/);
        assert.equal(/name="is_headline" value="1"[^>]*checked/.test(renderedUnchecked), false);

        const renderedChecked = await ejs.renderFile('views/admin/posts/edit.ejs', {
          ...editErrRes.rendered.data,
          post: { ...editErrRes.rendered.data.post, is_headline: ['0', '1'] },
          t: (k) => k,
          user: {},
          settings: {},
          currentLang: 'id',
          currentUrl: '/admin/posts/31/edit',
          siteName: 'Euodoo'
        });
        assert.equal(/name="is_headline" value="1"[^>]*checked/.test(renderedChecked), true);
      } finally {
        postCategoryModel.findAll = origFindAllCats;
        postModel.findById = origFindPostById;
      }
    });
  });

  describe('Domain 5: Duplicate Slugs & Product 301 Redirect Lifecycle', () => {
    it('blocks duplicate slugs before upload/DB write across product, productCategory, and postCategory', async () => {
      let uploadCalls = 0;
      let dbWriteCalls = 0;
      const failUpload = async () => { uploadCalls += 1; return '/uploads/never.webp'; };

      const dupProdCreate = await createAdminProduct(
        { name_id: 'Kantong HDPE' },
        { buffer: Buffer.from('img') },
        {
          productModel: {
            async isSlugTaken() { return true; },
            async create() { dbWriteCalls += 1; return 1; }
          },
          processAndSaveWebP: failUpload
        }
      );
      assert.equal(dupProdCreate.status, 'validation_error');

      const dupProdUpdate = await updateAdminProduct(
        10,
        { name_id: 'Kantong HDPE' },
        { buffer: Buffer.from('img') },
        {
          productModel: {
            async findById() { return { id: 10, name_id: 'Lama', name_en: 'Old', slug: 'lama', status: 'published', sort_order: 1 }; },
            async isSlugTaken() { return true; },
            async update() { dbWriteCalls += 1; return true; }
          },
          processAndSaveWebP: failUpload
        }
      );
      assert.equal(dupProdUpdate.status, 'validation_error');

      const dupProdCatCreate = await createProductCategory(
        { name_id: 'Kemasan' },
        {
          productCategoryModel: {
            async isSlugTaken() { return true; },
            async create() { dbWriteCalls += 1; return 1; }
          }
        }
      );
      assert.equal(dupProdCatCreate.status, 'validation_error');

      const dupProdCatUpdate = await updateProductCategory(
        2,
        { name_id: 'Kemasan' },
        {
          productCategoryModel: {
            async findById() { return { id: 2, name_id: 'Lama', name_en: 'Old', slug: 'lama', sort_order: 1 }; },
            async isSlugTaken() { return true; },
            async update() { dbWriteCalls += 1; return true; }
          }
        }
      );
      assert.equal(dupProdCatUpdate.status, 'validation_error');

      const dupPostCatCreate = await createPostCategory(
        { name_id: 'Berita', type: 'berita' },
        {
          postCategoryModel: {
            async isSlugTaken() { return true; },
            async create() { dbWriteCalls += 1; return 1; }
          }
        }
      );
      assert.equal(dupPostCatCreate.status, 'validation_error');

      const dupPostCatUpdate = await updatePostCategory(
        3,
        { name_id: 'Berita' },
        {
          postCategoryModel: {
            async findById() { return { id: 3, name_id: 'Lama', name_en: 'Old', slug: 'lama', type: 'berita', sort_order: 1 }; },
            async isSlugTaken() { return true; },
            async update() { dbWriteCalls += 1; return true; }
          }
        }
      );
      assert.equal(dupPostCatUpdate.status, 'validation_error');
      assert.equal(uploadCalls, 0);
      assert.equal(dbWriteCalls, 0);

      const origFindCatById = productCategoryModel.findById;
      const origIsCatSlugTaken = productCategoryModel.isSlugTaken;
      productCategoryModel.findById = async () => ({ id: 2, name_id: 'Lama', name_en: 'Old', slug: 'lama', sort_order: 1 });
      productCategoryModel.isSlugTaken = async () => true;
      try {
        const res = createMockRes();
        await productCategoryController.update({ params: { id: 2 }, body: { name_id: 'Kemasan' } }, res);
        assert.ok(res.redirectedTo.startsWith('/admin/product-categories?error='));
        assert.equal(res.redirectedTo.includes('success='), false);
      } finally {
        productCategoryModel.findById = origFindCatById;
        productCategoryModel.isSlugTaken = origIsCatSlugTaken;
      }
    });

    it('records redirect on product rename, cleans up on single/bulk delete, and resolves 301 localized public redirects', async () => {
      const recorded = [];
      const cleaned = [];

      const updRes = await updateAdminProduct(
        44,
        { name_id: 'Produk Rename Baru' },
        null,
        {
          productModel: {
            async findById() { return { id: 44, name_id: 'Produk Lama', name_en: 'Old', slug: 'produk-lama', status: 'published', sort_order: 1 }; },
            async isSlugTaken() { return false; },
            async update() { return true; }
          },
          slugRedirectModel: {
            async createRedirect(type, id, oldSlug, newSlug) {
              recorded.push({ type, id, oldSlug, newSlug });
              return true;
            }
          },
          invalidateSitemapCache() {}
        }
      );
      assert.equal(updRes.status, 'ok');
      assert.deepEqual(recorded, [{ type: 'product', id: 44, oldSlug: 'produk-lama', newSlug: 'produk-rename-baru' }]);

      await deleteAdminProduct(44, {
        productModel: {
          async findById() { return { id: 44, image_url: null }; },
          async delete() { return true; }
        },
        slugRedirectModel: {
          async deleteByEntity(type, id) { cleaned.push({ op: 'single', type, id }); return true; }
        },
        invalidateSitemapCache() {}
      });

      await bulkDeleteAdminProducts(
        { ids: [44, 45] },
        {
          productModel: {
            async findByIds() { return [{ id: 44 }, { id: 45 }]; },
            async deleteMany(ids) { return ids.length; }
          },
          slugRedirectModel: {
            async deleteByEntityIds(type, ids) { cleaned.push({ op: 'bulk', type, ids }); return true; }
          },
          invalidateSitemapCache() {}
        }
      );
      await assert.rejects(
        () => deleteAdminProduct(44, {
          productModel: {
            async findById() { return { id: 44, image_url: null }; },
            async delete() { throw new Error('db delete failed'); }
          },
          slugRedirectModel: {
            async deleteByEntity(type, id) { cleaned.push({ op: 'fail-single', type, id }); return true; }
          },
          invalidateSitemapCache() {}
        }),
        /db delete failed/
      );

      await assert.rejects(
        () => bulkDeleteAdminProducts(
          { ids: [44, 45] },
          {
            productModel: {
              async findByIds() { return [{ id: 44 }, { id: 45 }]; },
              async deleteMany() { throw new Error('db bulk delete failed'); }
            },
            slugRedirectModel: {
              async deleteByEntityIds(type, ids) { cleaned.push({ op: 'fail-bulk', type, ids }); return true; }
            },
            invalidateSitemapCache() {}
          }
        ),
        /db bulk delete failed/
      );
      assert.deepEqual(cleaned, [
        { op: 'single', type: 'product', id: 44 },
        { op: 'bulk', type: 'product', ids: [44, 45] }
      ]);

      const detailRedirect = await getProductDetailData(
        'produk-lama',
        { currentLang: 'id' },
        {
          productModel: {
            async findBySlug(slug) {
              return slug === 'produk-rename-baru'
                ? { id: 44, slug: 'produk-rename-baru', status: 'published', is_active: 1 }
                : null;
            }
          },
          slugRedirectModel: { async findRedirect() { return { new_slug: 'produk-rename-baru' }; } }
        }
      );
      assert.deepEqual(detailRedirect, {
        status: 'redirect',
        redirectUrl: '/products/produk-rename-baru',
        slug: 'produk-lama'
      });

      const draftTargetRes = await getProductDetailData(
        'produk-lama',
        { currentLang: 'id' },
        {
          productModel: {
            async findBySlug(slug) {
              return slug === 'produk-rename-baru'
                ? { id: 44, slug: 'produk-rename-baru', status: 'draft', is_active: 1 }
                : null;
            }
          },
          slugRedirectModel: { async findRedirect() { return { new_slug: 'produk-rename-baru' }; } }
        }
      );
      assert.equal(draftTargetRes.status, 'not_found');

      const missingTargetRes = await getProductDetailData(
        'produk-lama',
        { currentLang: 'id' },
        {
          productModel: { async findBySlug() { return null; } },
          slugRedirectModel: { async findRedirect() { return { new_slug: 'produk-hilang' }; } }
        }
      );
      assert.equal(missingTargetRes.status, 'not_found');

      const origFindBySlug = productModel.findBySlug;
      const origFindRedirect = slugRedirectModel.findRedirect;
      productModel.findBySlug = async (slug) => (
        slug === 'produk-rename-baru'
          ? { id: 44, slug: 'produk-rename-baru', status: 'published', is_active: 1 }
          : null
      );
      slugRedirectModel.findRedirect = async (entityType, slug) => (
        entityType === 'product' && slug === 'produk-lama' ? { new_slug: 'produk-rename-baru' } : null
      );

      try {
        const resId = createMockRes();
        resId.locals.currentLang = 'id';
        await publicProductController.detail(
          { params: { slug: 'produk-lama' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' },
          resId
        );
        assert.equal(resId.redirectStatus, 301);
        assert.equal(resId.redirectedTo, '/products/produk-rename-baru');

        const resEn = createMockRes();
        resEn.locals.currentLang = 'en';
        await publicProductController.detail(
          { params: { slug: 'produk-lama' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' },
          resEn
        );
        assert.equal(resEn.redirectStatus, 301);
        assert.equal(resEn.redirectedTo, '/en/products/produk-rename-baru');
      } finally {
        productModel.findBySlug = origFindBySlug;
        slugRedirectModel.findRedirect = origFindRedirect;
      }

      const queries = [];
      const origPoolQuery = pool.query;
      pool.query = async (sql, params) => { queries.push({ sql, params }); return [[]]; };
      try {
        const created = await slugRedirectModel.createRedirect('product', 44, 'produk-b', 'produk-a');
        assert.equal(created, true);
        assert.equal(queries.length, 3);
        assert.match(queries[0].sql, /^DELETE FROM slug_redirects WHERE entity_type = \? AND old_slug = \?$/);
        assert.deepEqual(queries[0].params, ['product', 'produk-a']);
        assert.match(queries[1].sql, /^INSERT INTO slug_redirects/);
        assert.match(queries[2].sql, /^UPDATE slug_redirects SET new_slug = \?/);
      } finally {
        pool.query = origPoolQuery;
      }
    });
  });
});
