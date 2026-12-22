import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { slugify } from '../utils/slugHelper.js';
import {
  parseSortOrder,
  parseShowDescriptionTab,
  createSlug,
  buildProductCreateData,
  buildProductUpdateData
} from '../services/productService.js';
import {
  getAdminProductList,
  prepareProductCsvStream,
  getProductSizeTableColumns,
  createAdminProduct,
  updateAdminProduct,
  deleteAdminProduct,
  bulkDeleteAdminProducts
} from '../services/productCrudService.js';
import productController, {
  parseDynamicSizeTable,
  parseSizeTable,
  getProductsWithSizeTable
} from '../controllers/admin/productController.js';
import {
  createProductCategory,
  updateProductCategory,
  toggleProductCategoryStatus,
  deleteProductCategory
} from '../services/productCategoryService.js';
import {
  ALLOWED_EDITOR_MIMES,
  formatSlug,
  isValidPostSlug,
  createAdminPost,
  updateAdminPost,
  deleteAdminPost,
  uploadPostEditorImage
} from '../services/postService.js';
import {
  POST_CATEGORY_TYPES,
  listPostCategories,
  createPostCategory,
  updatePostCategory,
  deletePostCategory
} from '../services/postCategoryService.js';
import postCategoryController from '../controllers/admin/postCategoryController.js';

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    locals: { csrfToken: 'csrf-test-token' },
    rendered: null,
    redirectedTo: null,
    jsonPayload: null,
    status(code) { this.statusCode = code; return this; },
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    json(obj) { this.jsonPayload = obj; return this; },
    render(view, data) { this.rendered = { view, data }; return this; },
    redirect(url) { this.redirectedTo = url; return this; }
  };
}

describe('Batch 2 Refactored Admin Services & Controllers Unit Tests (T-356..T-360)', () => {
  describe('0. utils/slugHelper.js', () => {
    it('normalizes whitespace, case, symbols, and repeated dashes', () => {
      assert.equal(slugify('  Plastik HDPE & Ramah Lingkungan! '), 'plastik-hdpe-ramah-lingkungan');
      assert.equal(slugify('Foo---Bar   Baz'), 'foo-bar-baz');
      assert.equal(slugify(''), '');
      assert.equal(slugify(null), '');
    });
  });

  describe('1. Product services & controller (T-356)', () => {
    it('1a. guards NaN sort_order across create and update payloads', () => {
      assert.equal(parseSortOrder('abc', 0), 0);
      assert.equal(parseSortOrder('', 7), 7);
      assert.equal(parseSortOrder(null, 5), 5);
      assert.equal(parseSortOrder(undefined, 3), 3);
      assert.equal(parseSortOrder('0', 9), 0);
      assert.equal(parseSortOrder('12', 0), 12);

      const created = buildProductCreateData(
        { name_id: 'Kantong HD', sort_order: 'not-a-num' },
        { cleanCtaId: null, cleanCtaEn: null, imageUrl: null, sizeTable: null }
      );
      assert.equal(created.sort_order, 0);

      const updated = buildProductUpdateData(
        { sort_order: 'invalid' },
        { name_id: 'Old', name_en: 'Old', slug: 'old', status: 'published', sort_order: 8 },
        { cleanCtaId: null, cleanCtaEn: null }
      );
      assert.equal(updated.sort_order, 8);
      assert.equal(updated.show_description_tab, 0);
      assert.equal(Object.hasOwn(updated, 'og_image'), false);
      assert.equal(Object.hasOwn(updated, 'meta_title_id'), false);

      assert.equal(parseShowDescriptionTab('1'), 1);
      assert.equal(parseShowDescriptionTab(1), 1);
      assert.equal(parseShowDescriptionTab(true), 1);
      assert.equal(parseShowDescriptionTab(undefined), 0);
      assert.equal(parseShowDescriptionTab('0'), 0);
      assert.equal(parseShowDescriptionTab('99'), 0);

      const createdWithTab = buildProductCreateData(
        { name_id: 'Tas HDPE', show_description_tab: '1' },
        { cleanCtaId: null, cleanCtaEn: null, imageUrl: null, sizeTable: null }
      );
      assert.equal(createdWithTab.show_description_tab, 1);
    });

    it('1b. normalizes pagination, exports CSV with dynamic size columns, and returns size columns', async () => {
      let capturedFindArgs = null;
      const listRes = await getAdminProductList(
        { per_page: '999', page: '10', status: 'published', q: 'hdpe' },
        {
          productModel: {
            async countAll() { return 25; },
            async findAll(args) { capturedFindArgs = args; return [{ id: 1, name_id: 'HDPE' }]; }
          },
          productCategoryModel: { async findAll() { return [{ id: 2, name_id: 'Bags' }]; } }
        }
      );
      assert.equal(listRes.perPage, 10);
      assert.equal(listRes.totalPages, 3);
      assert.equal(listRes.currentPage, 3);
      assert.equal(capturedFindArgs.offset, 20);

      const csvRes = await prepareProductCsvStream({
        date: new Date('2026-11-19T00:00:00Z'),
        productModel: {
          async findSizeTableBatch() {
            return [{
              id: 1,
              size_table: { columns: [{ id: 'col_1', label: 'Lebar' }], rows: [{ col_1: '30 cm' }] }
            }];
          },
          async findExportBatch() {
            return [{
              id: 1,
              slug: 'hdpe-bag',
              name_id: 'Kantong HDPE',
              name_en: 'HDPE Bag',
              status: 'published',
              size_table: { columns: [{ id: 'col_1', label: 'Lebar' }], rows: [{ col_1: '30 cm' }] }
            }];
          }
        }
      });
      const csvRows = [];
      for await (const row of csvRes.rowStream) csvRows.push(row);
      assert.equal(csvRes.filename, 'katalog-produk-euodoo-2026-11-19.csv');
      assert.ok(csvRes.columns.some((c) => c.label === 'Lebar'));
      assert.equal(csvRows[0].__dyn_lebar, '30 cm');

      const missingCols = await getProductSizeTableColumns(999, { productModel: { async findById() { return null; } } });
      assert.equal(missingCols.status, 'not_found');

      const foundCols = await getProductSizeTableColumns(1, {
        productModel: {
          async findById() {
            return { id: 1, size_table: { columns: [{ id: 'c1', label: 'Panjang' }], rows: [] } };
          }
        }
      });
      assert.deepEqual(foundCols, { status: 'ok', columns: [{ id: 'col_1', label: 'Panjang' }] });
    });

    it('1c. validates createAdminProduct, preserves safe update order, and checks deleteAdminProduct', async () => {
      const noName = await createAdminProduct({}, null, {});
      assert.equal(noName.status, 'validation_error');

      const badJson = await createAdminProduct({ name_id: 'Produk A', size_table: '{bad-json' }, null, {});
      assert.equal(badJson.status, 'validation_error');

      let sitemapCalls = 0;
      const created = await createAdminProduct(
        { name_id: 'Produk A' },
        { buffer: Buffer.from('img') },
        {
          processAndSaveWebP: async () => '/uploads/products/a.webp',
          productModel: {
            async isSlugTaken() { return false; },
            async create() { return 55; }
          },
          invalidateSitemapCache: () => { sitemapCalls += 1; }
        }
      );
      assert.equal(created.status, 'ok');
      assert.equal(created.id, 55);
      assert.equal(sitemapCalls, 1);

      const events = [];
      await updateAdminProduct(
        5,
        { name_id: 'Produk Baru' },
        { buffer: Buffer.from('new-img') },
        {
          productModel: {
            async findById() {
              return { id: 5, name_id: 'Lama', name_en: 'Old', slug: 'lama', status: 'published', sort_order: 1, image_url: '/uploads/products/old.webp' };
            },
            async isSlugTaken() { return false; },
            async update() { events.push('db_update'); return true; }
          },
          processAndSaveWebP: async () => { events.push('save_webp'); return '/uploads/products/new.webp'; },
          storage: { async delete(url) { events.push(`delete:${url}`); } },
          invalidateSitemapCache: () => { events.push('sitemap'); }
        }
      );
      assert.deepEqual(events, ['save_webp', 'db_update', 'delete:/uploads/products/old.webp', 'sitemap']);

      const deletedUrls = [];
      await assert.rejects(
        () => updateAdminProduct(
          5,
          { name_id: 'Produk Baru' },
          { buffer: Buffer.from('bad-img') },
          {
            productModel: {
              async findById() {
                return { id: 5, name_id: 'Lama', name_en: 'Old', slug: 'lama', status: 'published', sort_order: 1, image_url: '/uploads/products/old.webp' };
              },
              async isSlugTaken() { return false; },
              async update() { throw new Error('must not reach update'); }
            },
            processAndSaveWebP: async () => { throw new Error('webp fail'); },
            storage: { async delete(url) { deletedUrls.push(url); } }
          }
        ),
        /webp fail/
      );
      assert.equal(deletedUrls.length, 0);

      const missingUpd = await updateAdminProduct(99, {}, null, { productModel: { async findById() { return null; } } });
      assert.equal(missingUpd.status, 'not_found');

      const missingDel = await deleteAdminProduct(99, { productModel: { async findById() { return null; } } });
      assert.equal(missingDel.status, 'not_found');

      const delOrder = [];
      const delOk = await deleteAdminProduct(5, {
        productModel: {
          async findById() { return { id: 5, image_url: '/uploads/products/old.webp' }; },
          async delete() { delOrder.push('db_delete'); return true; }
        },
        storage: { async delete(url) { delOrder.push(`storage_delete:${url}`); } },
        invalidateSitemapCache: () => { delOrder.push('sitemap'); }
      });
      assert.equal(delOk.status, 'ok');
      assert.deepEqual(delOrder, ['db_delete', 'storage_delete:/uploads/products/old.webp', 'sitemap']);
    });

    it('1d. keeps productController re-exports and returns 404/redirect on destroy not_found', async () => {
      assert.equal(typeof parseDynamicSizeTable, 'function');
      assert.equal(typeof parseSizeTable, 'function');
      assert.equal(typeof getProductsWithSizeTable, 'function');
      assert.equal(typeof productController.getProductsWithSizeTable, 'function');

      const { default: productModel } = await import('../models/productModel.js');
      const origFindById = productModel.findById;
      productModel.findById = async () => null;
      try {
        const jsonRes = createMockRes();
        await productController.destroy({ params: { id: 999 }, headers: { accept: 'application/json' }, query: {} }, jsonRes);
        assert.equal(jsonRes.statusCode, 404);
        assert.equal(jsonRes.jsonPayload.success, false);

        const ssrRes = createMockRes();
        await productController.destroy({ params: { id: 999 }, headers: {}, query: {} }, ssrRes);
        assert.ok(ssrRes.redirectedTo.startsWith('/admin/products?error='));
      } finally {
        productModel.findById = origFindById;
      }
    });

    it('1e. rejects empty/duplicate product slugs before upload, records 301 redirect on rename, and cleans redirects on delete (T-625)', async () => {
      assert.equal(createSlug('---'), '');
      assert.equal(createSlug('  --- Kantong HDPE ---  '), 'kantong-hdpe');

      let uploadCalls = 0;
      let createCalls = 0;
      const dupModel = {
        async isSlugTaken(slug) { return slug === 'kantong-hdpe'; },
        async create() { createCalls += 1; return 77; }
      };

      const emptyCreate = await createAdminProduct(
        { name_id: '---' },
        { buffer: Buffer.from('img') },
        { productModel: dupModel, processAndSaveWebP: async () => { uploadCalls += 1; return '/uploads/products/x.webp'; } }
      );
      assert.equal(emptyCreate.status, 'validation_error');

      const dupCreate = await createAdminProduct(
        { name_id: 'Kantong HDPE' },
        { buffer: Buffer.from('img') },
        { productModel: dupModel, processAndSaveWebP: async () => { uploadCalls += 1; return '/uploads/products/x.webp'; } }
      );
      assert.equal(dupCreate.status, 'validation_error');
      assert.equal(dupCreate.error, 'Slug produk "kantong-hdpe" sudah digunakan oleh produk lain. Silakan ubah nama produk.');
      assert.equal(uploadCalls, 0);
      assert.equal(createCalls, 0);

      let checkedExcludeId = null;
      let updateCalls = 0;
      const recordedRedirects = [];
      const updateEvents = [];
      const updModel = {
        async findById() { return { id: 12, name_id: 'Produk Lama', name_en: 'Old', slug: 'produk-lama', status: 'published', sort_order: 1 }; },
        async isSlugTaken(slug, excludeId) {
          checkedExcludeId = excludeId;
          return slug === 'kantong-hdpe';
        },
        async update() { updateCalls += 1; updateEvents.push('db_update'); return true; }
      };

      const emptyUpdate = await updateAdminProduct(
        12,
        { name_id: '---' },
        { buffer: Buffer.from('img') },
        { productModel: updModel, processAndSaveWebP: async () => { uploadCalls += 1; return '/uploads/products/y.webp'; } }
      );
      assert.equal(emptyUpdate.status, 'validation_error');

      const dupUpdate = await updateAdminProduct(
        12,
        { name_id: 'Kantong HDPE' },
        { buffer: Buffer.from('img') },
        { productModel: updModel, processAndSaveWebP: async () => { uploadCalls += 1; return '/uploads/products/y.webp'; } }
      );
      assert.equal(dupUpdate.status, 'validation_error');
      assert.equal(checkedExcludeId, 12);
      assert.equal(dupUpdate.error, 'Slug produk "kantong-hdpe" sudah digunakan oleh produk lain. Silakan ubah nama produk.');
      assert.equal(uploadCalls, 0);
      assert.equal(updateCalls, 0);

      const okUpdate = await updateAdminProduct(
        12,
        { name_id: 'Produk Baru' },
        null,
        {
          productModel: updModel,
          slugRedirectModel: {
            async createRedirect(type, id, oldSlug, newSlug) {
              updateEvents.push('create_redirect');
              recordedRedirects.push({ type, id, oldSlug, newSlug });
              return true;
            }
          },
          invalidateSitemapCache: () => updateEvents.push('sitemap')
        }
      );
      assert.equal(okUpdate.status, 'ok');
      assert.deepEqual(recordedRedirects, [{ type: 'product', id: 12, oldSlug: 'produk-lama', newSlug: 'produk-baru' }]);
      assert.deepEqual(updateEvents, ['db_update', 'create_redirect', 'sitemap']);

      const cleanupCalls = [];
      await deleteAdminProduct(12, {
        productModel: {
          async findById() { return { id: 12, image_url: null }; },
          async delete() { return true; }
        },
        slugRedirectModel: {
          async deleteByEntity(type, id) { cleanupCalls.push({ op: 'single', type, id }); return true; }
        },
        invalidateSitemapCache: () => {}
      });

      await bulkDeleteAdminProducts(
        { ids: [12, 13] },
        {
          productModel: {
            async findByIds() { return [{ id: 12 }, { id: 13 }]; },
            async deleteMany(ids) { return ids.length; }
          },
          slugRedirectModel: {
            async deleteByEntityIds(type, ids) { cleanupCalls.push({ op: 'bulk', type, ids }); return true; }
          },
          invalidateSitemapCache: () => {}
        }
      );
      assert.deepEqual(cleanupCalls, [
        { op: 'single', type: 'product', id: 12 },
        { op: 'bulk', type: 'product', ids: [12, 13] }
      ]);

      const { default: productModel } = await import('../models/productModel.js');
      assert.equal(typeof productModel.isSlugTaken, 'function');
    });
  });

  describe('2. productCategoryService (T-357)', () => {
    it('validates name_id, guards NaN sort_order, preserves slug on partial update, and guards not_found', async () => {
      const invalid = await createProductCategory({ name_id: '   ' }, {});
      assert.equal(invalid.status, 'validation_error');

      let createdPayload = null;
      const created = await createProductCategory(
        { name_id: 'Kemasan HDPE', sort_order: 'bad', is_active: 'on' },
        {
          productCategoryModel: {
            async isSlugTaken() { return false; },
            async create(data) { createdPayload = data; return 11; }
          }
        }
      );
      assert.equal(created.status, 'ok');
      assert.equal(createdPayload.slug, 'kemasan-hdpe');
      assert.equal(createdPayload.sort_order, 0);
      assert.equal(createdPayload.is_active, 1);

      let updatedPayload = null;
      const updMissing = await updateProductCategory(99, {}, { productCategoryModel: { async findById() { return null; } } });
      assert.equal(updMissing.status, 'not_found');

      const updOk = await updateProductCategory(
        11,
        { name_en: 'HDPE Packaging', sort_order: 'oops', is_active: '' },
        {
          productCategoryModel: {
            async findById() {
              return { id: 11, name_id: 'Kemasan HDPE', name_en: 'Old', slug: 'kemasan-hdpe', sort_order: 6 };
            },
            async isSlugTaken() { return false; },
            async update(_id, data) { updatedPayload = data; return true; }
          }
        }
      );
      assert.equal(updOk.status, 'ok');
      assert.equal(updatedPayload.slug, 'kemasan-hdpe');
      assert.equal(updatedPayload.sort_order, 6);
      assert.equal(updatedPayload.is_active, 0);

      const toggleMissing = await toggleProductCategoryStatus(99, { productCategoryModel: { async toggleActive() { return null; } } });
      assert.equal(toggleMissing.status, 'not_found');

      const toggleOk = await toggleProductCategoryStatus(11, {
        productCategoryModel: { async toggleActive() { return { id: 11, name_id: 'Kemasan HDPE', is_active: 0 }; } }
      });
      assert.equal(toggleOk.status, 'ok');

      const delMissing = await deleteProductCategory(99, { productCategoryModel: { async findById() { return null; } } });
      assert.equal(delMissing.status, 'not_found');

      const delOk = await deleteProductCategory(11, {
        productCategoryModel: {
          async findById() { return { id: 11 }; },
          async delete() { return true; }
        }
      });
      assert.equal(delOk.status, 'ok');
    });

    it('2b. rejects empty/duplicate category slugs on create/update and redirects validation_error on controller update (T-623)', async () => {
      let createCalls = 0;
      const dupCreateModel = {
        async isSlugTaken(slug) { return slug === 'kemasan-hdpe'; },
        async create() { createCalls += 1; return 99; }
      };

      const emptySlugCreate = await createProductCategory({ name_id: '!!!' }, { productCategoryModel: dupCreateModel });
      assert.equal(emptySlugCreate.status, 'validation_error');

      const dupCreate = await createProductCategory({ name_id: 'Kemasan HDPE' }, { productCategoryModel: dupCreateModel });
      assert.equal(dupCreate.status, 'validation_error');
      assert.equal(dupCreate.error, 'Slug kategori "kemasan-hdpe" sudah digunakan. Gunakan nama kategori lain.');
      assert.equal(createCalls, 0);

      let updateCalls = 0;
      let checkedExcludeId = null;
      const dupUpdateModel = {
        async findById() { return { id: 11, name_id: 'Lama', name_en: 'Old', slug: 'lama', sort_order: 1 }; },
        async isSlugTaken(slug, excludeId) {
          checkedExcludeId = excludeId;
          return slug === 'kemasan-lldpe';
        },
        async update() { updateCalls += 1; return true; }
      };

      const emptySlugUpdate = await updateProductCategory(11, { name_id: '!!!' }, { productCategoryModel: dupUpdateModel });
      assert.equal(emptySlugUpdate.status, 'validation_error');

      const dupUpdate = await updateProductCategory(11, { name_id: 'Kemasan LLDPE' }, { productCategoryModel: dupUpdateModel });
      assert.equal(dupUpdate.status, 'validation_error');
      assert.equal(checkedExcludeId, 11);
      assert.equal(dupUpdate.error, 'Slug kategori "kemasan-lldpe" sudah digunakan. Gunakan nama kategori lain.');
      assert.equal(updateCalls, 0);

      const [{ default: productCategoryModel }, { default: productCategoryController }] = await Promise.all([
        import('../models/productCategoryModel.js'),
        import('../controllers/admin/productCategoryController.js')
      ]);
      assert.equal(typeof productCategoryModel.isSlugTaken, 'function');
      const origFindById = productCategoryModel.findById;
      const origIsSlugTaken = productCategoryModel.isSlugTaken;
      productCategoryModel.findById = async () => ({ id: 11, name_id: 'Lama', name_en: 'Old', slug: 'lama', sort_order: 1 });
      productCategoryModel.isSlugTaken = async () => true;
      try {
        const res = createMockRes();
        await productCategoryController.update({ params: { id: 11 }, body: { name_id: 'Kemasan LLDPE' } }, res);
        assert.ok(res.redirectedTo.startsWith('/admin/product-categories?error='));
        assert.equal(res.redirectedTo.includes('success='), false);
      } finally {
        productCategoryModel.findById = origFindById;
        productCategoryModel.isSlugTaken = origIsSlugTaken;
      }
    });
  });

  describe('4. postService (T-359)', () => {
    it('4a. enforces isolated formatSlug, validates before upload, sanitizes HTML, and invalidates sitemap', async () => {
      assert.equal(formatSlug('Berita Baru 2026!!'), 'berita-baru-2026');
      assert.equal(isValidPostSlug('berita-baru-2026'), true);
      assert.equal(isValidPostSlug('Invalid_Slug'), false);

      let uploadCalls = 0;
      const baseFailDeps = {
        postCategoryModel: { async findAll() { return [{ id: 1, name_id: 'Berita' }]; } },
        postModel: { async isSlugTaken(s) { return s === 'sudah-ada'; } },
        processAndSaveWebP: async () => { uploadCalls += 1; return '/uploads/posts/x.webp'; }
      };

      const emptyTitle = await createAdminPost({ title_id: '  ' }, { buffer: Buffer.from('img') }, baseFailDeps);
      assert.equal(emptyTitle.status, 'validation_error');

      const invalidSlug = await createAdminPost({ title_id: 'Judul', slug: '---' }, { buffer: Buffer.from('img') }, baseFailDeps);
      assert.equal(invalidSlug.status, 'validation_error');

      const dupSlug = await createAdminPost({ title_id: 'Judul', slug: 'sudah-ada' }, { buffer: Buffer.from('img') }, baseFailDeps);
      assert.equal(dupSlug.status, 'validation_error');
      assert.equal(uploadCalls, 0);

      let createdData = null;
      let sitemapCalls = 0;
      const okCreate = await createAdminPost(
        {
          title_id: 'Artikel Uji',
          content_id: '<p>Aman</p><script>alert(1)</script><img src="https://x.test/a.png" onerror="alert(1)">'
        },
        null,
        {
          postCategoryModel: { async findAll() { return []; } },
          postModel: {
            async isSlugTaken() { return false; },
            async create(data) { createdData = data; return 77; }
          },
          invalidateSitemapCache: () => { sitemapCalls += 1; }
        }
      );
      assert.equal(okCreate.status, 'ok');
      assert.equal(createdData.slug, 'artikel-uji');
      assert.equal(createdData.content_id.includes('<script>'), false);
      assert.equal(createdData.content_id.includes('onerror'), false);
      assert.equal(sitemapCalls, 1);
    });

    it('4b. orders updateAdminPost safely (DB update before redirect/delete), deleteAdminPost, and uploadPostEditorImage', async () => {
      const missing = await updateAdminPost(99, {}, null, { postModel: { async findById() { return null; } } });
      assert.equal(missing.status, 'not_found');

      const events = [];
      const okUpdate = await updateAdminPost(
        10,
        { title_id: 'Judul Baru', slug: 'slug-baru' },
        { buffer: Buffer.from('cover') },
        {
          postModel: {
            async findById() {
              return { id: 10, title_id: 'Lama', title_en: 'Old', slug: 'slug-lama', type: 'berita', status: 'published', display_image: '/uploads/posts/old.webp' };
            },
            async isSlugTaken() { return false; },
            async update() { events.push('db_update'); return true; }
          },
          processAndSaveWebP: async () => { events.push('save_webp'); return '/uploads/posts/new.webp'; },
          slugRedirectModel: { async createRedirect(_t, _id, oldS, newS) { events.push(`redirect:${oldS}->${newS}`); } },
          storage: { async delete(url) { events.push(`delete:${url}`); } },
          invalidateSitemapCache: () => { events.push('sitemap'); }
        }
      );
      assert.equal(okUpdate.status, 'ok');
      assert.deepEqual(events, [
        'save_webp',
        'db_update',
        'redirect:slug-lama->slug-baru',
        'delete:/uploads/posts/old.webp',
        'sitemap'
      ]);

      const sideEffects = [];
      await assert.rejects(
        () => updateAdminPost(
          10,
          { slug: 'slug-baru' },
          { buffer: Buffer.from('cover') },
          {
            postModel: {
              async findById() { return { id: 10, title_id: 'Lama', title_en: 'Old', slug: 'slug-lama', type: 'berita', status: 'published', display_image: '/uploads/posts/old.webp' }; },
              async isSlugTaken() { return false; },
              async update() { throw new Error('db fail'); }
            },
            processAndSaveWebP: async () => '/uploads/posts/new.webp',
            slugRedirectModel: { async createRedirect() { sideEffects.push('redirect'); } },
            storage: { async delete() { sideEffects.push('delete'); } }
          }
        ),
        /db fail/
      );
      assert.equal(sideEffects.length, 0);

      const delMissing = await deleteAdminPost(99, {
        postModel: {
          async findById() { return null; },
          async delete() { sideEffects.push('del'); }
        },
        storage: { async delete() { sideEffects.push('storage'); } },
        slugRedirectModel: { async deleteByEntity() { sideEffects.push('redir'); } }
      });
      assert.equal(delMissing.status, 'not_found');
      assert.equal(sideEffects.length, 0);

      const delOrder = [];
      const delOk = await deleteAdminPost(10, {
        postModel: {
          async findById() { return { id: 10, display_image: '/uploads/posts/old.webp' }; },
          async delete() { delOrder.push('db_delete'); return true; }
        },
        slugRedirectModel: { async deleteByEntity() { delOrder.push('redir_delete'); return true; } },
        storage: { async delete(url) { delOrder.push(`storage_delete:${url}`); } },
        invalidateSitemapCache: () => { delOrder.push('sitemap'); }
      });
      assert.equal(delOk.status, 'ok');
      assert.deepEqual(delOrder, ['db_delete', 'redir_delete', 'storage_delete:/uploads/posts/old.webp', 'sitemap']);

      assert.deepEqual(ALLOWED_EDITOR_MIMES, ['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
      assert.equal((await uploadPostEditorImage(null, {})).status, 'validation_error');
      assert.equal((await uploadPostEditorImage({ buffer: Buffer.from('x'), mimetype: 'image/svg+xml' }, {})).status, 'validation_error');

      let webpOpts = null;
      const uploadOk = await uploadPostEditorImage(
        { buffer: Buffer.from('png'), mimetype: 'image/png' },
        {
          processAndSaveWebP: async (_buf, dir, opts) => {
            webpOpts = { dir, opts };
            return '/uploads/posts/inline.webp';
          }
        }
      );
      assert.deepEqual(uploadOk, { status: 'ok', location: '/uploads/posts/inline.webp' });
      assert.deepEqual(webpOpts, { dir: 'posts', opts: { maxWidth: 1600, maxHeight: 1600, quality: 82 } });
    });

    it('4c. validates scheduled_at and preserves partial update fields & headline flag array (T-622)', async () => {
      const existingScheduledAt = '2026-12-25T10:30:00.000Z';
      const existingPost = {
        id: 25,
        title_id: 'Artikel Terjadwal',
        title_en: 'Scheduled Post',
        slug: 'artikel-terjadwal',
        type: 'berita',
        category_id: 5,
        content_id: '<p>Konten</p>',
        content_en: '<p>Content</p>',
        status: 'scheduled',
        scheduled_at: existingScheduledAt,
        is_headline: 1
      };
      const cats = [{ id: 5, name_id: 'Berita' }];

      let createUploadCalls = 0;
      let createDbCalls = 0;
      const createDeps = {
        postCategoryModel: { async findAll() { return cats; } },
        postModel: {
          async isSlugTaken() { return false; },
          async create() { createDbCalls += 1; return 88; }
        },
        processAndSaveWebP: async () => { createUploadCalls += 1; return '/uploads/posts/c.webp'; }
      };

      const emptyScheduleCreate = await createAdminPost(
        { title_id: 'Jadwal Kosong', status: 'scheduled', scheduled_at: '' },
        { buffer: Buffer.from('img') },
        createDeps
      );
      assert.equal(emptyScheduleCreate.status, 'validation_error');

      const invalidScheduleCreate = await createAdminPost(
        { title_id: 'Jadwal Invalid', status: 'scheduled', scheduled_at: 'bukan-tanggal' },
        { buffer: Buffer.from('img') },
        createDeps
      );
      assert.equal(invalidScheduleCreate.status, 'validation_error');
      assert.equal(createUploadCalls, 0);
      assert.equal(createDbCalls, 0);

      let updateCalls = 0;
      let updateUploadCalls = 0;
      let lastUpdateData = null;
      const updateDeps = {
        postCategoryModel: { async findAll() { return cats; } },
        postModel: {
          async findById() { return existingPost; },
          async isSlugTaken() { return false; },
          async update(_id, data) { updateCalls += 1; lastUpdateData = data; return true; }
        },
        processAndSaveWebP: async () => { updateUploadCalls += 1; return '/uploads/posts/u.webp'; },
        slugRedirectModel: { async createRedirect() {} },
        invalidateSitemapCache() {}
      };

      const badUpdate = await updateAdminPost(
        25,
        { status: 'scheduled', scheduled_at: 'not-a-date' },
        { buffer: Buffer.from('img') },
        updateDeps
      );
      assert.equal(badUpdate.status, 'validation_error');
      assert.ok(badUpdate.post);
      assert.equal(updateUploadCalls, 0);
      assert.equal(updateCalls, 0);

      const partialUpdate = await updateAdminPost(25, { title_id: 'Judul Parsial' }, null, updateDeps);
      assert.equal(partialUpdate.status, 'ok');
      assert.equal(lastUpdateData.status, 'scheduled');
      assert.equal(lastUpdateData.scheduled_at instanceof Date, true);
      assert.equal(lastUpdateData.scheduled_at.toISOString(), existingScheduledAt);
      assert.equal(lastUpdateData.category_id, 5);
      assert.equal(lastUpdateData.is_headline, true);

      const uncheckHeadlineUpdate = await updateAdminPost(
        25,
        { is_headline: '0', category_id: '' },
        null,
        updateDeps
      );
      assert.equal(uncheckHeadlineUpdate.status, 'ok');
      assert.equal(lastUpdateData.is_headline, false);
      assert.equal(lastUpdateData.category_id, null);

      const checkedHeadlineUpdate = await updateAdminPost(
        25,
        { status: 'published', scheduled_at: 'invalid-ignored', is_headline: ['0', '1'] },
        null,
        updateDeps
      );
      assert.equal(checkedHeadlineUpdate.status, 'ok');
      assert.equal(lastUpdateData.status, 'published');
      assert.equal(lastUpdateData.scheduled_at, null);
      assert.equal(lastUpdateData.is_headline, true);
    });
  });

  describe('5. postCategoryService & postCategoryController (T-360)', () => {
    it('enforces type whitelist, guards NaN sort_order, handles not_found, and passes csrfToken', async () => {
      assert.deepEqual(POST_CATEGORY_TYPES, ['berita', 'blog']);

      let filterArg = null;
      const listInvalid = await listPostCategories(
        { type: 'pers' },
        { postCategoryModel: { async findAll(arg) { filterArg = arg; return []; } } }
      );
      assert.deepEqual(filterArg, { type: null });
      assert.equal(listInvalid.currentType, null);

      const badCreate = await createPostCategory({ name_id: 'Kat', type: 'pers' }, {});
      assert.equal(badCreate.status, 'validation_error');

      let createdPayload = null;
      const okCreate = await createPostCategory(
        { name_id: 'Edukasi Industri', sort_order: 'bad-num' },
        {
          postCategoryModel: {
            async isSlugTaken() { return false; },
            async create(data) { createdPayload = data; return 3; }
          }
        }
      );
      assert.equal(okCreate.status, 'ok');
      assert.equal(createdPayload.type, 'berita');
      assert.equal(createdPayload.slug, 'edukasi-industri');
      assert.equal(createdPayload.sort_order, 0);

      let updatedPayload = null;
      const okUpdate = await updatePostCategory(
        3,
        { sort_order: 'nan' },
        {
          postCategoryModel: {
            async findById() { return { id: 3, name_id: 'Edukasi', name_en: 'Edu', slug: 'edukasi', type: 'blog', sort_order: 4 }; },
            async isSlugTaken() { return false; },
            async update(_id, data) { updatedPayload = data; return true; }
          }
        }
      );
      assert.equal(okUpdate.status, 'ok');
      assert.equal(updatedPayload.type, 'blog');
      assert.equal(updatedPayload.sort_order, 4);

      const delMissing = await deletePostCategory(99, { postCategoryModel: { async findById() { return null; } } });
      assert.equal(delMissing.status, 'not_found');

      const { default: postCategoryModel } = await import('../models/postCategoryModel.js');
      const origFindAll = postCategoryModel.findAll;
      const origFindById = postCategoryModel.findById;
      postCategoryModel.findAll = async () => [];
      postCategoryModel.findById = async () => ({ id: 3, name_id: 'Edukasi', type: 'blog', sort_order: 4 });
      try {
        const resIndex = createMockRes();
        await postCategoryController.index({ query: {} }, resIndex);
        assert.equal(resIndex.rendered.data.csrfToken, 'csrf-test-token');

        const resCreate = createMockRes();
        postCategoryController.createView({}, resCreate);
        assert.equal(resCreate.rendered.data.csrfToken, 'csrf-test-token');

        const resStoreErr = createMockRes();
        await postCategoryController.store({ body: {} }, resStoreErr);
        assert.equal(resStoreErr.statusCode, 400);
        assert.equal(resStoreErr.rendered.data.csrfToken, 'csrf-test-token');

        const resEdit = createMockRes();
        await postCategoryController.editView({ params: { id: 3 } }, resEdit);
        assert.equal(resEdit.rendered.data.csrfToken, 'csrf-test-token');
      } finally {
        postCategoryModel.findAll = origFindAll;
        postCategoryModel.findById = origFindById;
      }
    });

    it('5b. rejects empty/duplicate post category slugs on create/update and maps validation_error on controller store/update (T-624)', async () => {
      let createCalls = 0;
      const dupCreateModel = {
        async isSlugTaken(slug) { return slug === 'edukasi-industri'; },
        async create() { createCalls += 1; return 99; }
      };

      const emptySlugCreate = await createPostCategory({ name_id: '!!!' }, { postCategoryModel: dupCreateModel });
      assert.equal(emptySlugCreate.status, 'validation_error');
      assert.equal(createCalls, 0);

      const dupCreate = await createPostCategory({ name_id: 'Edukasi Industri' }, { postCategoryModel: dupCreateModel });
      assert.equal(dupCreate.status, 'validation_error');
      assert.equal(dupCreate.error, 'Slug kategori berita "edukasi-industri" sudah digunakan. Gunakan nama kategori lain.');
      assert.equal(createCalls, 0);

      let updateCalls = 0;
      let checkedExcludeId = null;
      const dupUpdateModel = {
        async findById() { return { id: 3, name_id: 'Edukasi', name_en: 'Edu', slug: 'edukasi', type: 'berita', sort_order: 1 }; },
        async isSlugTaken(slug, excludeId) {
          checkedExcludeId = excludeId;
          return slug === 'kabar-pabrik';
        },
        async update() { updateCalls += 1; return true; }
      };

      const emptySlugUpdate = await updatePostCategory(3, { name_id: '!!!' }, { postCategoryModel: dupUpdateModel });
      assert.equal(emptySlugUpdate.status, 'validation_error');
      assert.equal(updateCalls, 0);

      const dupUpdate = await updatePostCategory(3, { name_id: 'Kabar Pabrik' }, { postCategoryModel: dupUpdateModel });
      assert.equal(dupUpdate.status, 'validation_error');
      assert.equal(checkedExcludeId, 3);
      assert.equal(dupUpdate.error, 'Slug kategori berita "kabar-pabrik" sudah digunakan. Gunakan nama kategori lain.');
      assert.equal(updateCalls, 0);

      const { default: postCategoryModel } = await import('../models/postCategoryModel.js');
      assert.equal(typeof postCategoryModel.isSlugTaken, 'function');
      const origFindById = postCategoryModel.findById;
      const origIsSlugTaken = postCategoryModel.isSlugTaken;
      postCategoryModel.findById = async () => ({ id: 3, name_id: 'Edukasi', name_en: 'Edu', slug: 'edukasi', type: 'berita', sort_order: 1 });
      postCategoryModel.isSlugTaken = async () => true;
      try {
        const resStore = createMockRes();
        await postCategoryController.store({ body: { name_id: 'Kabar Pabrik', type: 'berita' } }, resStore);
        assert.equal(resStore.statusCode, 400);
        assert.equal(resStore.rendered.view, 'admin/post-categories/create');
        assert.equal(resStore.rendered.data.error, 'Slug kategori berita "kabar-pabrik" sudah digunakan. Gunakan nama kategori lain.');

        const resUpdate = createMockRes();
        await postCategoryController.update({ params: { id: 3 }, body: { name_id: 'Kabar Pabrik' } }, resUpdate);
        assert.ok(resUpdate.redirectedTo.startsWith('/admin/post-categories?error='));
        assert.equal(resUpdate.redirectedTo.includes('success='), false);
      } finally {
        postCategoryModel.findById = origFindById;
        postCategoryModel.isSlugTaken = origIsSlugTaken;
      }
    });
  });

  describe('6. eslint.config.js strict block (T-361)', () => {
    it('enforces strict error rules on all active Batch 2 files', async () => {
      const { default: eslintConfig } = await import('../eslint.config.js');
      const batch2Targets = [
        'controllers/admin/postCategoryController.js',
        'controllers/admin/postController.js',
        'controllers/admin/productCategoryController.js',
        'controllers/admin/productController.js',
        'services/postCategoryService.js',
        'services/postService.js',
        'services/productCategoryService.js',
        'services/productCrudService.js',
        'services/productService.js',
        'services/productSizeTableService.js',
        'utils/slugHelper.js'
      ];
      const strictBlock = eslintConfig.find(
        (entry) => Array.isArray(entry.files) && batch2Targets.every((f) => entry.files.includes(f))
      );
      assert.ok(strictBlock, 'Strict override block must include all active Batch 2 files');
      for (const ruleName of ['max-lines', 'max-lines-per-function', 'max-depth', 'complexity', 'no-unused-vars']) {
        const ruleVal = strictBlock.rules?.[ruleName];
        assert.equal(Array.isArray(ruleVal) ? ruleVal[0] : ruleVal, 'error');
      }
    });
  });
});
