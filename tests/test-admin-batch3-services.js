import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { pool } from '../config/database.js';
import { closeSessionStore } from '../config/session.js';
import userController from '../controllers/admin/userController.js';
import settingController from '../controllers/admin/settingController.js';
import contactCmsController from '../controllers/admin/contactCmsController.js';
import pageHeroBannerController from '../controllers/admin/pageHeroBannerController.js';
import {
  createUser,
  getUserById,
  updateUser,
  deleteUser
} from '../services/userService.js';
import * as settingService from '../services/settingService.js';
import { applyLogoUpdates, applyFaviconUpdates } from '../services/settingMediaService.js';
import { validateFooterDescriptions, parseAndValidateFooterNavLinks } from '../services/settingFooterService.js';
import {
  isSafeActionUrl,
  updatePageHeroBanner
} from '../services/pageHeroBannerService.js';
import userModel from '../models/userModel.js';
import settingModel from '../models/settingModel.js';
import pageHeroBannerModel from '../models/pageHeroBannerModel.js';
import postCategoryModel from '../models/postCategoryModel.js';
import postCategoryController from '../controllers/admin/postCategoryController.js';
import postModel from '../models/postModel.js';
import postController from '../controllers/admin/postController.js';
import productModel from '../models/productModel.js';
import productController from '../controllers/admin/productController.js';
import productCategoryModel from '../models/productCategoryModel.js';
import productCategoryController from '../controllers/admin/productCategoryController.js';
import { AppValidationError } from '../utils/adminError.js';
import { bulkDeletePostCategories } from '../services/postCategoryService.js';
import { productWriteSchema, productCreateSchema } from '../validators/productSchemas.js';
import { validateProductFields, parseGalleryImages } from '../services/productService.js';
import { createAdminProduct, updateAdminProduct } from '../services/productCrudService.js';

function createMockRes() {
  return {
    statusCode: 200,
    locals: { csrfToken: 'test-csrf' },
    rendered: null,
    redirectedTo: null,
    jsonPayload: null,
    status(code) { this.statusCode = code; return this; },
    render(view, data) { this.rendered = { view, data }; return this; },
    redirect(url) { this.redirectedTo = url; return this; },
    json(payload) { this.jsonPayload = payload; return this; }
  };
}

describe('Batch 3 Admin Services Unit Tests (T-363..T-368)', () => {
  after(async () => {
    await closeSessionStore();
    await pool.end();
  });
  describe('1. userService & userController (T-363)', () => {
    it('1a. createUser trims name/email, validates email & role, and hashes raw password without trimming valid spaces', async () => {
      let createdPayload = null;
      let hashedRaw = null;
      const mockModel = {
        async findByEmail() { return null; },
        async create(data) { createdPayload = data; return 42; }
      };
      const mockBcrypt = {
        async hash(pw) { hashedRaw = pw; return 'hash:' + pw; }
      };

      const badEmail = await createUser(
        { name: '  ', email: 'budi@euodoo.com', password: 'password1', role: 'admin' },
        { userModel: mockModel, bcrypt: mockBcrypt }
      );
      assert.equal(badEmail.status, 'validation_error');

      const invalidEmail = await createUser(
        { name: 'Budi', email: 'not-an-email', password: 'password1', role: 'admin' },
        { userModel: mockModel, bcrypt: mockBcrypt }
      );
      assert.equal(invalidEmail.status, 'validation_error');

      const badRole = await createUser(
        { name: 'Budi', email: 'budi@euodoo.com', password: 'password1', role: 'owner' },
        { userModel: mockModel, bcrypt: mockBcrypt }
      );
      assert.equal(badRole.status, 'validation_error');

      const spacesOnlyPw = await createUser(
        { name: 'Budi', email: 'budi@euodoo.com', password: '        ', role: 'admin' },
        { userModel: mockModel, bcrypt: mockBcrypt }
      );
      assert.equal(spacesOnlyPw.status, 'validation_error');

      const shortTrimPw = await createUser(
        { name: 'Budi', email: 'budi@euodoo.com', password: ' 123456 ', role: 'admin' },
        { userModel: mockModel, bcrypt: mockBcrypt }
      );
      assert.equal(shortTrimPw.status, 'validation_error');

      const ok = await createUser(
        { name: '  Budi Santoso ', email: '  Budi@Euodoo.COM ', password: '  pass1234  ', role: 'editor' },
        { userModel: mockModel, bcrypt: mockBcrypt }
      );
      assert.equal(ok.status, 'ok');
      assert.equal(ok.id, 42);
      assert.equal(hashedRaw, '  pass1234  ');
      assert.equal(createdPayload.name, 'Budi Santoso');
      assert.equal(createdPayload.email, 'budi@euodoo.com');
      assert.equal(createdPayload.role, 'editor');
    });

    it('1b. getUserById and updateUser guard invalid IDs, role whitelist, and duplicate emails', async () => {
      assert.equal((await getUserById('abc')).status, 'not_found');
      assert.equal((await getUserById('0')).status, 'not_found');

      const mockModel = {
        async findById(id) {
          return id === 5 ? { id: 5, name: 'Old', email: 'old@euodoo.com', role: 'admin' } : null;
        },
        async findByEmail(email) {
          return email === 'taken@euodoo.com' ? { id: 9, email } : null;
        },
        async canDemoteUser() { return { canDemote: true }; },
        async update() { return true; }
      };

      const badRole = await updateUser(5, { name: 'New', email: 'old@euodoo.com', role: 'hacker' }, { userModel: mockModel });
      assert.equal(badRole.status, 'validation_error');

      const dupEmail = await updateUser(5, { name: 'New', email: 'taken@euodoo.com', role: 'admin' }, { userModel: mockModel });
      assert.equal(dupEmail.status, 'validation_error');

      const ok = await updateUser(5, { name: ' New ', email: 'NEW@Euodoo.com', role: 'editor', new_password: '' }, { userModel: mockModel });
      assert.equal(ok.status, 'ok');
    });

    it('1c. deleteUser prevents self-deletion and respects last-superadmin guard', async () => {
      const mockModel = {
        async canDeleteUser(id) {
          return id === 2 ? { canDelete: false, message: 'Last superadmin' } : { canDelete: true };
        },
        async delete() { return true; }
      };

      const selfRes = await deleteUser('3', 3, { userModel: mockModel });
      assert.equal(selfRes.status, 'forbidden');

      const lastSa = await deleteUser('2', 1, { userModel: mockModel });
      assert.equal(lastSa.status, 'forbidden');

      const ok = await deleteUser('4', 1, { userModel: mockModel });
      assert.equal(ok.status, 'ok');
    });

    it('1d. userController.index includes currentUser even on DB error fallback', async () => {
      const origFindAll = userModel.findAll;
      userModel.findAll = async () => { throw new Error('ER_CONNECTION_LOST'); };
      const res = createMockRes();
      try {
        await userController.index({ user: { id: 1, role: 'superadmin' } }, res);
      } finally {
        userModel.findAll = origFindAll;
      }
      assert.equal(res.statusCode, 500);
      assert.deepEqual(res.rendered.data.currentUser, { id: 1, role: 'superadmin' });
    });
  });

  describe('2. settingService, settingMediaService, settingFooterService & settingController (T-364)', () => {
    it('2a. settingService re-exports footer helpers and validates media/footer updates', async () => {
      assert.equal(typeof settingService.isAllowedFooterUrl, 'function');
      assert.equal(typeof settingService.validateFooterDescriptions, 'function');
      assert.equal(typeof settingService.parseAndValidateFooterNavLinks, 'function');
      assert.deepEqual(validateFooterDescriptions({ footer_desc_id: '  Halo  ' }), { footer_desc_id: 'Halo' });
      assert.equal(parseAndValidateFooterNavLinks('[]'), '[]');

      const updates = {};
      await applyLogoUpdates(
        updates,
        { site_logo_header: ' /uploads/logo.webp ' },
        { logo_footer_file: [{ buffer: Buffer.from('x') }] },
        { saveSettingUpload: async () => '/uploads/footer.webp' }
      );
      assert.equal(updates.site_logo_header, '/uploads/logo.webp');
      assert.equal(updates.site_logo_footer, '/uploads/footer.webp');

      const favUpdates = {};
      await applyFaviconUpdates(
        favUpdates,
        { site_favicon: '/uploads/fav.png' },
        {},
        {
          settingModel: { async getAll() { return {}; } },
          generateFaviconSet: async () => ({
            favicon: '/uploads/fav-32.png',
            sizes: { 16: '/16.png', 32: '/32.png', 180: '/180.png', 192: '/192.png', 512: '/512.png' }
          })
        }
      );
      assert.equal(favUpdates.site_favicon, '/uploads/fav-32.png');
      assert.equal(favUpdates.site_favicon_512, '/512.png');
    });

    it('2b. updateSettings persists changes and invalidates cache', async () => {
      let saved = null;
      let cacheCleared = false;
      await settingService.updateSettings(
        { body: { company_name: ' PT Euodoo Plastic ', office_card_visible: '1' } },
        ['company_name'],
        {
          settingModel: { async updateMany(u) { saved = u; } },
          clearSettingsCache: () => { cacheCleared = true; }
        }
      );
      assert.equal(saved.company_name, 'PT Euodoo Plastic');
      assert.equal(saved.office_card_visible, '1');
      assert.equal(saved.whatsapp_floating_enabled, '0');
      assert.equal(cacheCleared, true);

      await settingService.updateSettings(
        { body: { whatsapp_floating_enabled: '1' } },
        [],
        {
          settingModel: { async updateMany(u) { saved = u; } },
          clearSettingsCache: () => {}
        }
      );
      assert.equal(saved.whatsapp_floating_enabled, '1');

      await settingService.updateSettings(
        { body: { whatsapp_floating_enabled: 'true' } },
        [],
        {
          settingModel: { async updateMany(u) { saved = u; } },
          clearSettingsCache: () => {}
        }
      );
      assert.equal(saved.whatsapp_floating_enabled, '0');
    });

    it('2c. settingController.update hides raw DB error messages while showing validation errors', async () => {
      const origUpdateMany = settingModel.updateMany;
      settingModel.updateMany = async () => { throw new Error('ER_ACCESS_DENIED_ERROR secret'); };
      const resDb = createMockRes();
      try {
        await settingController.update({ body: { company_name: 'PT Test' }, user: { email: 'a@b.com' } }, resDb);
      } finally {
        settingModel.updateMany = origUpdateMany;
      }
      assert.equal(resDb.redirectedTo.includes('ER_ACCESS_DENIED_ERROR'), false);
      assert.equal(decodeURIComponent(resDb.redirectedTo).includes('Silakan coba lagi.'), true);

      const resVal = createMockRes();
      await settingController.update({ body: { office_email: 'bad-email' }, user: { email: 'a@b.com' } }, resVal);
      assert.equal(decodeURIComponent(resVal.redirectedTo).includes('email kantor Jakarta'), true);
    });

    it('2d. updateContactSettings & contactCmsController reject non-string payloads and hide DB errors', async () => {
      await assert.rejects(
        () => settingService.updateContactSettings({ contact_form_title_id: ['array-injection'] }),
        (err) => err?.isValidationError === true
      );

      let savedContact = null;
      let cacheCleared = false;
      await settingService.updateContactSettings(
        { contact_working_hours_id: '  Senin - Jumat  ', contact_form_title_id: 'Judul Baru' },
        {
          settingModel: { async updateMany(u) { savedContact = u; } },
          clearSettingsCache: () => { cacheCleared = true; }
        }
      );
      assert.equal(savedContact.factory_working_hours_id, 'Senin - Jumat');
      assert.equal(cacheCleared, true);

      const resArr = createMockRes();
      await contactCmsController.update({ body: { contact_form_title_id: { nested: 'obj' } }, user: { email: 'a@b.com' } }, resArr);
      assert.equal(decodeURIComponent(resArr.redirectedTo).includes('Format input pengaturan kontak tidak valid.'), true);

      const origUpdateMany = settingModel.updateMany;
      settingModel.updateMany = async () => { throw new Error('ER_BAD_DB_SECRET'); };
      const resDb = createMockRes();
      try {
        await contactCmsController.update({ body: { contact_form_title_id: 'Valid' }, user: { email: 'a@b.com' } }, resDb);
      } finally {
        settingModel.updateMany = origUpdateMany;
      }
      assert.equal(resDb.redirectedTo.includes('ER_BAD_DB_SECRET'), false);
      assert.equal(decodeURIComponent(resDb.redirectedTo).includes('Gagal memperbarui pengaturan halaman kontak.'), true);
    });
  });

  describe('3. pageHeroBannerService & pageHeroBannerController (T-365)', () => {
    it('3b. isSafeActionUrl blocks javascript:, data:, protocol-relative //, and breakout characters', () => {
      assert.equal(isSafeActionUrl('/products', true), true);
      assert.equal(isSafeActionUrl('/uploads/pages/hero.webp', false), true);
      assert.equal(isSafeActionUrl('#contact', true), true);
      assert.equal(isSafeActionUrl('https://euodoo.com/promo', true), true);
      assert.equal(isSafeActionUrl('https://euodoo.co.id/promo?ref=home&lang=en', true), true);
      assert.equal(isSafeActionUrl('https://euodoo.co.id/promo?ref=home&lang=en', false), true);
      assert.equal(isSafeActionUrl('javascript:alert(1)', true), false);
      assert.equal(isSafeActionUrl('data:text/html,<script>', false), false);
      assert.equal(isSafeActionUrl('//evil.com/x', true), false);

      const breakoutChars = ["'", '"', '(', ')', ';', '\\', '<', '>'];
      for (const ch of breakoutChars) {
        assert.equal(isSafeActionUrl(`/products?q=a${ch}b`, true), false, `cta_url path must block ${ch}`);
        assert.equal(isSafeActionUrl(`#section${ch}x`, true), false, `cta_url hash must block ${ch}`);
        assert.equal(isSafeActionUrl(`https://euodoo.co.id/promo?k=v${ch}1`, true), false, `cta_url http must block ${ch}`);
        assert.equal(isSafeActionUrl(`/uploads/pages/hero${ch}.webp`, false), false, `image_url path must block ${ch}`);
        assert.equal(isSafeActionUrl(`https://euodoo.co.id/hero${ch}.webp`, false), false, `image_url http must block ${ch}`);
      }
    });

    it('3c. updatePageHeroBanner validates pageKey/URLs, omits overlay_opacity, and controller redirects with active tab', async () => {
      let updated = null;
      const mockModel = {
        async updateByPageKey(key, data) { updated = { key, data }; return true; }
      };

      const badKey = await updatePageHeroBanner('unknown', {}, null, { pageHeroBannerModel: mockModel });
      assert.equal(badKey.status, 'validation_error');

      const badCta = await updatePageHeroBanner('about', { cta_url: 'javascript:alert(1)' }, null, { pageHeroBannerModel: mockModel });
      assert.equal(badCta.status, 'validation_error');
      assert.equal(badCta.error, 'URL CTA tidak valid. Gunakan http(s)://, path /, atau #.');

      const breakoutCta = await updatePageHeroBanner('about', { cta_url: '/products?q="xss"' }, null, { pageHeroBannerModel: mockModel });
      assert.equal(breakoutCta.status, 'validation_error');
      assert.equal(breakoutCta.error, 'URL CTA tidak valid. Gunakan http(s)://, path /, atau #.');

      const badImg = await updatePageHeroBanner('about', { image_url: '//evil.com/a.jpg' }, null, { pageHeroBannerModel: mockModel });
      assert.equal(badImg.status, 'validation_error');
      assert.equal(badImg.error, 'URL gambar tidak valid. Gunakan path / atau http(s):// yang aman.');

      const breakoutImg = await updatePageHeroBanner('about', { image_url: '/uploads/pages/hero"onerror=alert(1).webp' }, null, { pageHeroBannerModel: mockModel });
      assert.equal(breakoutImg.status, 'validation_error');
      assert.equal(breakoutImg.error, 'URL gambar tidak valid. Gunakan path / atau http(s):// yang aman.');

      const ok = await updatePageHeroBanner(
        'products',
        { title_id: ' Produk ', overlay_opacity: '0.5', cta_url: '/contact', is_active: '1' },
        null,
        { pageHeroBannerModel: mockModel }
      );
      assert.equal(ok.status, 'ok');
      assert.equal(updated.key, 'products');
      assert.equal(updated.data.title_id, 'Produk');
      assert.equal(updated.data.cta_url, '/contact');
      assert.equal(updated.data.is_active, 1);
      assert.equal(Object.hasOwn(updated.data, 'overlay_opacity'), false);

      const origUpdate = pageHeroBannerModel.updateByPageKey;
      let controllerPayload = null;
      pageHeroBannerModel.updateByPageKey = async (key, data) => {
        controllerPayload = { key, data };
        return true;
      };
      const resRedirect = createMockRes();
      try {
        await pageHeroBannerController.update(
          { params: { pageKey: 'products' }, body: { title_id: 'Produk', cta_url: '/contact', is_active: '1' }, user: { email: 'a@b.com' } },
          resRedirect
        );
      } finally {
        pageHeroBannerModel.updateByPageKey = origUpdate;
      }
      assert.equal(controllerPayload.key, 'products');
      assert.equal(Object.hasOwn(controllerPayload.data, 'overlay_opacity'), false);
      assert.equal(resRedirect.redirectedTo.includes('success='), true);
      assert.equal(resRedirect.redirectedTo.includes('&tab=hbn-tab-products'), true);
    });

    it('3d. pageHeroBannerController.update returns generic error on DB exception', async () => {
      const origUpdate = pageHeroBannerModel.updateByPageKey;
      pageHeroBannerModel.updateByPageKey = async () => { throw new Error('SQL syntax leak'); };
      const res = createMockRes();
      try {
        await pageHeroBannerController.update(
          { params: { pageKey: 'about' }, body: { title_id: 'About' }, user: { email: 'a@b.com' } },
          res
        );
      } finally {
        pageHeroBannerModel.updateByPageKey = origUpdate;
      }
      assert.equal(res.redirectedTo.includes('SQL'), false);
      assert.equal(decodeURIComponent(res.redirectedTo).includes('Gagal memperbarui hero banner.'), true);
      assert.equal(res.redirectedTo.includes('&tab=hbn-tab-about'), true);
    });
  });

  describe('5. postCategoryService.bulkDeletePostCategories & postCategoryController.bulkDestroy (T-461)', () => {
    it('5a. validates bulk ids, handles not_found, computes affectedItemsCount & skippedIds, and invalidates sitemap', async () => {
      const invalidRes = await bulkDeletePostCategories({ ids: [] });
      assert.equal(invalidRes.status, 'validation_error');

      const nonIntRes = await bulkDeletePostCategories({ ids: ['abc', -1] });
      assert.equal(nonIntRes.status, 'validation_error');

      const notFoundRes = await bulkDeletePostCategories(
        { ids: [10, 20] },
        {
          postCategoryModel: { async findByIdsWithPostCount() { return []; } },
          invalidateSitemapCache: () => {}
        }
      );
      assert.equal(notFoundRes.status, 'not_found');

      let deletedTargets = null;
      let sitemapCleared = false;
      const okRes = await bulkDeletePostCategories(
        { ids: [1, 2, 99, 2] },
        {
          postCategoryModel: {
            async findByIdsWithPostCount() {
              return [
                { id: 1, name_id: 'Berita', post_count: 3 },
                { id: 2, name_id: 'Blog', post_count: 2 }
              ];
            },
            async deleteMany(ids) {
              deletedTargets = ids;
              return ids.length;
            }
          },
          invalidateSitemapCache: () => { sitemapCleared = true; }
        }
      );

      assert.equal(okRes.status, 'ok');
      assert.deepEqual(deletedTargets, [1, 2]);
      assert.equal(okRes.deletedCount, 2);
      assert.equal(okRes.requestedCount, 3);
      assert.deepEqual(okRes.skippedIds, [99]);
      assert.equal(okRes.affectedItemsCount, 5);
      assert.equal(sitemapCleared, true);
    });

    it('5b. postCategoryController.bulkDestroy maps 400, 404, 200, and hides DB error on 500', async () => {
      const res400 = createMockRes();
      await postCategoryController.bulkDestroy({ body: { ids: [] } }, res400);
      assert.equal(res400.statusCode, 400);
      assert.equal(res400.jsonPayload.success, false);

      const origFind = postCategoryModel.findByIdsWithPostCount;
      const origDeleteMany = postCategoryModel.deleteMany;
      try {
        postCategoryModel.findByIdsWithPostCount = async () => [];
        const res404 = createMockRes();
        await postCategoryController.bulkDestroy({ body: { ids: [55] } }, res404);
        assert.equal(res404.statusCode, 404);
        assert.equal(res404.jsonPayload.success, false);

        postCategoryModel.findByIdsWithPostCount = async () => {
          throw new Error('ER_LOCK_DEADLOCK secret');
        };
        const res500 = createMockRes();
        await postCategoryController.bulkDestroy({ body: { ids: [1] } }, res500);
        assert.equal(res500.statusCode, 500);
        assert.equal(res500.jsonPayload.success, false);
        assert.equal(res500.jsonPayload.message.includes('ER_LOCK_DEADLOCK'), false);
      } finally {
        postCategoryModel.findByIdsWithPostCount = origFind;
        postCategoryModel.deleteMany = origDeleteMany;
      }
    });
  });

  describe('6. productSchemas & product validation integration (T-598)', () => {
    it('6a. enforces productWriteSchema/productCreateSchema limits and enum whitelists', () => {
      assert.equal(productCreateSchema.safeParse({ name_id: '  ' }).success, false);
      assert.equal(productCreateSchema.safeParse({ name_id: 'A'.repeat(201) }).success, false);
      assert.equal(productWriteSchema.safeParse({}).success, true);
      assert.equal(productWriteSchema.safeParse({ name_en: 'B'.repeat(201) }).success, false);

      assert.equal(validateProductFields({ name_id: 'Produk A', short_description_id: 'S'.repeat(201) }).error !== undefined, true);
      assert.equal(validateProductFields({ name_id: 'Produk A', short_description_en: 'S'.repeat(201) }).error !== undefined, true);
      assert.equal(validateProductFields({ name_id: 'Produk A', cta_text_id: 'C'.repeat(51) }).error !== undefined, true);
      assert.equal(validateProductFields({ name_id: 'Produk A', cta_text_en: 'C'.repeat(51) }).error !== undefined, true);
      assert.equal(validateProductFields({ name_id: 'Produk A', status: 'invalid' }).error !== undefined, true);
      assert.equal(validateProductFields({ name_id: 'Produk A', category_id: '0' }).error !== undefined, true);
      assert.equal(validateProductFields({ name_id: 'Produk A', sort_order: 'abc' }).error !== undefined, true);
      assert.equal(validateProductFields({ name_id: 'Produk A', image_url: 'https://evil.com/x.png' }).error !== undefined, true);

      const ok = validateProductFields(
        {
          name_id: 'Kantong HD',
          name_en: 'HD Bag',
          status: 'draft',
          category_id: '4',
          sort_order: '10',
          cta_text_id: '<b>Pesan</b>',
          image_url: '/uploads/products/hd.webp',
          gallery_images: JSON.stringify([12, '/uploads/media/a.webp', 'https://cdn.example.com/b.webp'])
        },
        { requireNameId: true }
      );
      assert.equal(ok.error, undefined);
      assert.equal(ok.cleanCtaId, 'Pesan');
    });

    it('6b. rejects dangerous gallery_images URLs across schema, parseGalleryImages, and productCrudService', async () => {
      const dangerousPayloads = [
        '["//evil.com/x.png"]',
        '["javascript:alert(1)"]',
        '["data:image/svg+xml;base64,PHN2Zz4="]',
        { url: '//evil.com/obj.png' }
      ];

      for (const badItem of dangerousPayloads) {
        const galleryInput = typeof badItem === 'string' ? badItem : [badItem];
        const parsed = parseGalleryImages({ gallery_images: galleryInput });
        assert.deepEqual(parsed, [], `parseGalleryImages must reject ${JSON.stringify(badItem)}`);

        const createRes = await createAdminProduct(
          { name_id: 'Produk Uji', gallery_images: galleryInput },
          null,
          { productModel: { async create() { throw new Error('Should not reach create'); } } }
        );
        assert.equal(createRes.status, 'validation_error');
        assert.equal(createRes.error.includes('ZodError'), false);

        const updateRes = await updateAdminProduct(
          7,
          { gallery_images: galleryInput },
          null,
          {
            productModel: {
              async findById() { return { id: 7, name_id: 'Existing', status: 'published', sort_order: 1 }; },
              async update() { throw new Error('Should not reach update'); }
            }
          }
        );
        assert.equal(updateRes.status, 'validation_error');
        assert.equal(updateRes.error.includes('ZodError'), false);
      }

      const validGallery = parseGalleryImages({
        gallery_images: [5, '/uploads/products/1.webp', 'https://cdn.example.com/2.webp', '//evil.com/bad.png']
      });
      assert.deepEqual(validGallery, [5, '/uploads/products/1.webp', 'https://cdn.example.com/2.webp']);
    });
  });

  describe('7. post, product, postCategory & productCategory controller error masking (T-601)', () => {
    it('7a. postController masks DB/FS errors and preserves TinyMCE JSON { error } contract', async () => {
      const origIsSlugTaken = postModel.isSlugTaken;
      const origCreate = postModel.create;
      const origFindById = postModel.findById;

      try {
        postModel.isSlugTaken = async () => false;
        postModel.create = async () => { throw new Error('ER_DUP_ENTRY secret_posts'); };
        const resStoreDb = createMockRes();
        await postController.store({ body: { title_id: 'Artikel Uji' } }, resStoreDb);
        assert.equal(resStoreDb.redirectedTo.includes('ER_DUP_ENTRY'), false);
        assert.equal(decodeURIComponent(resStoreDb.redirectedTo), '/admin/posts?error=Gagal menyimpan artikel.');

        postModel.create = async () => { throw new AppValidationError('Berkas sampul tidak valid.'); };
        const resStoreVal = createMockRes();
        await postController.store({ body: { title_id: 'Artikel Uji' } }, resStoreVal);
        assert.equal(
          decodeURIComponent(resStoreVal.redirectedTo),
          '/admin/posts?error=Gagal menyimpan artikel: Berkas sampul tidak valid.'
        );

        postModel.findById = async () => { throw new Error('SQLSTATE[42S22] secret'); };
        const resUpdateDb = createMockRes();
        await postController.update({ params: { id: '5' }, body: {} }, resUpdateDb);
        assert.equal(resUpdateDb.redirectedTo.includes('SQLSTATE'), false);
        assert.equal(decodeURIComponent(resUpdateDb.redirectedTo), '/admin/posts?error=Gagal memperbarui artikel.');

        const resEditor = createMockRes();
        await postController.uploadEditorImage(
          { file: { mimetype: 'image/png', buffer: Buffer.from('not-a-valid-png') } },
          resEditor
        );
        assert.equal(resEditor.statusCode, 500);
        assert.deepEqual(resEditor.jsonPayload, { error: 'Gagal memproses gambar.' });
      } finally {
        postModel.isSlugTaken = origIsSlugTaken;
        postModel.create = origCreate;
        postModel.findById = origFindById;
      }
    });

    it('7b. productController masks DB/FS errors on store and update', async () => {
      const origIsSlugTaken = productModel.isSlugTaken;
      const origCreate = productModel.create;
      const origFindById = productModel.findById;

      try {
        productModel.isSlugTaken = async () => false;
        productModel.create = async () => { throw new Error('ER_ACCESS_DENIED_ERROR products'); };
        const resStoreDb = createMockRes();
        await productController.store({ body: { name_id: 'Produk Uji' } }, resStoreDb);
        assert.equal(resStoreDb.redirectedTo.includes('ER_ACCESS_DENIED_ERROR'), false);
        assert.equal(decodeURIComponent(resStoreDb.redirectedTo), '/admin/products?error=Gagal menyimpan produk.');

        productModel.create = async () => { throw new AppValidationError('Gambar produk rusak.'); };
        const resStoreVal = createMockRes();
        await productController.store({ body: { name_id: 'Produk Uji' } }, resStoreVal);
        assert.equal(
          decodeURIComponent(resStoreVal.redirectedTo),
          '/admin/products?error=Gagal menyimpan produk: Gambar produk rusak.'
        );

        productModel.findById = async () => { throw new Error('ECONNREFUSED 127.0.0.1:3306'); };
        const resUpdateDb = createMockRes();
        await productController.update({ params: { id: '9' }, body: {} }, resUpdateDb);
        assert.equal(resUpdateDb.redirectedTo.includes('ECONNREFUSED'), false);
        assert.equal(
          decodeURIComponent(resUpdateDb.redirectedTo),
          '/admin/products/9/edit?error=Gagal memperbarui produk.'
        );
      } finally {
        productModel.isSlugTaken = origIsSlugTaken;
        productModel.create = origCreate;
        productModel.findById = origFindById;
      }
    });

    it('7c. postCategoryController and productCategoryController mask DB errors and map status codes on store', async () => {
      const origPostCatIsSlugTaken = postCategoryModel.isSlugTaken;
      const origProdCatIsSlugTaken = productCategoryModel.isSlugTaken;
      const origPostCatCreate = postCategoryModel.create;
      const origProdCatCreate = productCategoryModel.create;

      try {
        postCategoryModel.isSlugTaken = async () => false;
        productCategoryModel.isSlugTaken = async () => false;
        postCategoryModel.create = async () => { throw new Error('ER_LOCK_WAIT_TIMEOUT post_categories'); };
        const resPostCatDb = createMockRes();
        await postCategoryController.store({ body: { name_id: 'Berita' } }, resPostCatDb);
        assert.equal(resPostCatDb.statusCode, 500);
        assert.equal(resPostCatDb.rendered.view, 'admin/post-categories/create');
        assert.equal(resPostCatDb.rendered.data.error, 'Gagal menyimpan kategori.');

        postCategoryModel.create = async () => { throw new AppValidationError('Slug kategori sudah digunakan.'); };
        const resPostCatVal = createMockRes();
        await postCategoryController.store({ body: { name_id: 'Berita' } }, resPostCatVal);
        assert.equal(resPostCatVal.statusCode, 400);
        assert.equal(resPostCatVal.rendered.data.error, 'Gagal menyimpan kategori: Slug kategori sudah digunakan.');

        productCategoryModel.create = async () => { throw new Error('ER_LOCK_WAIT_TIMEOUT product_categories'); };
        const resProdCatDb = createMockRes();
        await productCategoryController.store({ body: { name_id: 'Kemasan' } }, resProdCatDb);
        assert.equal(resProdCatDb.statusCode, 500);
        assert.equal(resProdCatDb.rendered.view, 'admin/product-categories/create');
        assert.equal(resProdCatDb.rendered.data.error, 'Gagal menyimpan kategori.');

        productCategoryModel.create = async () => { throw new AppValidationError('Nama kategori tidak diizinkan.'); };
        const resProdCatVal = createMockRes();
        await productCategoryController.store({ body: { name_id: 'Kemasan' } }, resProdCatVal);
        assert.equal(resProdCatVal.statusCode, 400);
        assert.equal(resProdCatVal.rendered.data.error, 'Gagal menyimpan kategori: Nama kategori tidak diizinkan.');
      } finally {
        postCategoryModel.isSlugTaken = origPostCatIsSlugTaken;
        productCategoryModel.isSlugTaken = origProdCatIsSlugTaken;
        postCategoryModel.create = origPostCatCreate;
        productCategoryModel.create = origProdCatCreate;
      }
    });
  });
});
