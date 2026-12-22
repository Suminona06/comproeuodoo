import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  PAGE_SIZE as NEWS_PAGE_SIZE,
  parseNewsQuery,
  getNewsListData,
  buildNewsFallbackPayload,
  fetchRelatedPosts,
  getPostDetailData
} from '../services/publicPostService.js';
import {
  buildTicketAcronym,
  groupTimelineByYear,
  getAboutPageData,
  buildAboutFallbackPayload
} from '../services/publicPageService.js';
import {
  PAGE_SIZE as PRODUCT_PAGE_SIZE,
  INVALID_CATEGORY_ID,
  DEFAULT_WHATSAPP_NUMBER,
  parseCatalogQuery,
  resolveCatalogCategory,
  shouldNoIndexCatalog,
  getCatalogPageData,
  buildCatalogFallbackPayload,
  resolveProductGallery,
  buildProductSpecPayload,
  buildMetaDescription,
  buildWhatsappQuoteUrl,
  getProductDetailData
} from '../services/publicProductService.js';
import {
  DEFAULT_TURNSTILE_SITE_KEY,
  normalizeRfqPayload,
  validateRfqPayload,
  resolveProductSelection,
  persistAndNotifyInquiry,
  getContactPageData,
  buildContactFallbackPayload
} from '../services/publicContactService.js';
import { resolveBaseUrl } from '../middleware/seoMiddleware.js';
import productController from '../controllers/public/productController.js';
import postController from '../controllers/public/postController.js';
import contactController from '../controllers/public/contactController.js';
import productModel from '../models/productModel.js';
import postModel from '../models/postModel.js';
import slugRedirectModel from '../models/slugRedirectModel.js';
import inquiryModel from '../models/inquiryModel.js';

const mockTranslator = (dict = {}) => (key, params = {}) => {
  let val = dict[key] || key;
  for (const [k, v] of Object.entries(params)) {
    val = val.replace(`{${k}}`, v);
  }
  return val;
};

describe('Public Services & Thin Controllers Unit Tests (T-369..T-373)', () => {
  describe('1. publicPostService (T-369)', () => {
    it('1a. parses query filters with whitelist and loads headline only on page 1 without search', async () => {
      const parsed = parseNewsQuery({ page: '0', type: 'invalid', category: ' eco ', search: ' oxium ' });
      assert.equal(parsed.page, 1);
      assert.equal(parsed.type, 'all');
      assert.equal(parsed.categorySlug, 'eco');
      assert.equal(parsed.search, 'oxium');

      let headlineQueries = 0;
      const deps = {
        postCategoryModel: {
          async findBySlug(slug) { return slug === 'eco' ? { id: 12, slug: 'eco' } : null; },
          async findAll() { return [{ id: 12, slug: 'eco' }]; }
        },
        postModel: {
          async findAll(opts) {
            if (opts.isHeadline) {
              headlineQueries += 1;
              return [{ id: 99, title_id: 'Headline' }];
            }
            return [{ id: 1, title_id: 'Post 1' }];
          },
          async countAll() { return 19; }
        },
        pageHeroBannerModel: {
          async getByPageKey(key) { return { page_key: key, title_id: 'News Hero' }; }
        }
      };

      const withSearch = await getNewsListData(
        { page: '1', type: 'berita', category: 'eco', search: 'oxium' },
        { settings: { company_name: 'PT Euodoo Plastic' }, t: mockTranslator({ 'news.page_title': 'Publikasi' }) },
        deps
      );
      assert.equal(headlineQueries, 0);
      assert.deepEqual(withSearch.viewData.headlinePosts, []);
      assert.equal(withSearch.ajaxPayload.totalPages, Math.ceil(19 / NEWS_PAGE_SIZE));
      assert.equal(withSearch.ajaxPayload.activeType, 'berita');
      assert.equal(withSearch.viewData.heroBanner.page_key, 'news');

      const pageOne = await getNewsListData({ page: '1' }, {}, deps);
      assert.equal(headlineQueries, 1);
      assert.equal(pageOne.viewData.headlinePost.id, 99);
    });

    it('1b. builds symmetric fallback 500 payload with headlinePosts and heroBanner', () => {
      const fallback = buildNewsFallbackPayload({
        settings: { company_name: 'PT Euodoo Plastic' },
        t: mockTranslator({ 'news.page_title': 'News & Publications' })
      });
      assert.equal(fallback.title, 'News & Publications | PT Euodoo Plastic');
      assert.deepEqual(fallback.headlinePosts, []);
      assert.equal(fallback.headlinePost, null);
      assert.equal(fallback.heroBanner, null);
      assert.equal(fallback.totalPages, 1);
    });

    it('1c. fills related posts from other types when same type has fewer than 3 and handles 301/404', async () => {
      const deps = {
        postModel: {
          async findAll(opts) {
            if (opts.type === 'pers') return [{ id: 10 }, { id: 11 }];
            return [{ id: 10 }, { id: 11 }, { id: 12 }, { id: 13 }];
          },
          async findBySlug(slug) {
            if (slug === 'published-slug') return { id: 10, type: 'pers', status: 'published', title_id: 'Judul', title_en: 'Title' };
            if (slug === 'draft-slug') return { id: 20, type: 'berita', status: 'draft' };
            return null;
          }
        },
        slugRedirectModel: {
          async findRedirect(_entity, slug) {
            return slug === 'old-slug' ? { new_slug: 'published-slug' } : null;
          }
        }
      };

      const related = await fetchRelatedPosts({ id: 10, type: 'pers' }, deps);
      assert.deepEqual(related.map((p) => p.id), [11, 12, 13]);

      const redir = await getPostDetailData('old-slug', {}, deps);
      assert.equal(redir.status, 'redirect');
      assert.equal(redir.redirectUrl, '/news/published-slug');

      const draftRes = await getPostDetailData('draft-slug', { t: mockTranslator({ 'news.not_found_title': 'Article Not Found' }) }, deps);
      assert.equal(draftRes.status, 'not_found');
      assert.equal(draftRes.notFoundData.title, 'Article Not Found | PT Euodoo Plastic');
      assert.equal(draftRes.notFoundData.ctaPageKey, '404');

      const okRes = await getPostDetailData('published-slug', { currentLang: 'en' }, deps);
      assert.equal(okRes.status, 'ok');
      assert.equal(okRes.viewData.useSweetAlert, true);
      assert.equal(okRes.viewData.headerSolid, true);
      assert.equal(okRes.viewData.path, '/news/published-slug');
      assert.equal(okRes.viewData.ctaPageKey, 'news_detail');
      assert.equal(okRes.viewData.title, 'Title | PT Euodoo Plastic');
      assert.equal(okRes.viewData.recentPosts.length, 3);
    });

    it('1d. sanitizes XSS payloads (<script> and <img onerror>) from article content_id, content_en, and renderedArticleHtml (T-607)', async () => {
      const deps = {
        postModel: {
          async findBySlug() {
            return {
              id: 42,
              slug: 'xss-article',
              type: 'berita',
              status: 'published',
              title_id: 'Artikel Aman',
              title_en: 'Safe Article',
              content_id: '<p>Konten ID</p><script>alert(1)</script><img src=x onerror=alert(1)>',
              content_en: '<p>Content EN</p><script>alert(1)</script><img src=x onerror=alert(1)>'
            };
          },
          async findAll() { return []; }
        }
      };

      const resId = await getPostDetailData('xss-article', { currentLang: 'id' }, deps);
      assert.equal(resId.status, 'ok');
      assert.equal(resId.viewData.post.content_id.includes('<script>'), false);
      assert.equal(/onerror\s*=/i.test(resId.viewData.post.content_id), false);
      assert.equal(resId.viewData.post.content_en.includes('<script>'), false);
      assert.equal(/onerror\s*=/i.test(resId.viewData.post.content_en), false);
      assert.equal(resId.viewData.renderedArticleHtml.includes('<script>'), false);
      assert.equal(/onerror\s*=/i.test(resId.viewData.renderedArticleHtml), false);
      assert.ok(resId.viewData.renderedArticleHtml.includes('<p>Konten ID</p>'));

      const resEn = await getPostDetailData('xss-article', { currentLang: 'en' }, deps);
      assert.equal(resEn.status, 'ok');
      assert.equal(resEn.viewData.renderedArticleHtml.includes('<script>'), false);
      assert.equal(/onerror\s*=/i.test(resEn.viewData.renderedArticleHtml), false);
      assert.ok(resEn.viewData.renderedArticleHtml.includes('<p>Content EN</p>'));
    });
  });

  describe('2. publicPageService (T-370)', () => {
    it('2a. builds About page data, ticket acronym fallback, and 500 fallback payload', async () => {
      assert.equal(buildTicketAcronym({ values: [] }), 'T - I - C - K - E - T');
      assert.equal(buildTicketAcronym({ values: [{ letter: 'A' }, { letter: 'B' }] }), 'A - B');

      const mockAboutModel = {
        getDefaults: () => ({ slogan_id: 'Default', values: [{ letter: 'T' }] }),
        async getAboutData() { return { values: [{ letter: 'E' }, { letter: 'U' }] }; },
        async getGalleryHeader() { return { title_id: 'Galeri' }; },
        async getStoryHeader() { return { kicker_id: 'Kisah' }; },
        async getTimelineHeader() { return { title_id: 'Sejarah' }; },
        async getVisionMissionImages() { return { vision_image_url: '/v.webp', mission_image_url: '/m.webp' }; }
      };
      const deps = {
        aboutModel: mockAboutModel,
        pageHeroBannerModel: { async getByPageKey() { return { page_key: 'about' }; } },
        aboutGalleryModel: { async findAll() { return [{ id: 1 }]; } },
        aboutStatsModel: { async findAll() { return [{ id: 2 }]; } },
        aboutTimelineModel: { async findAll() { return [{ id: 3 }]; } }
      };

      const data = await getAboutPageData({ t: mockTranslator({ 'about.meta_title': 'Tentang Kami' }) }, deps);
      assert.equal(data.title, 'Tentang Kami | PT Euodoo Plastic');
      assert.equal(data.ticketAcronym, 'E - U');
      assert.equal(data.gallerySlides.length, 1);

      const fallback = buildAboutFallbackPayload({ t: mockTranslator({ 'about.meta_title': 'About Us' }) }, deps);
      assert.equal(fallback.title, 'About Us | PT Euodoo Plastic');
      assert.equal(fallback.heroBanner, null);
      assert.deepEqual(fallback.gallerySlides, []);
    });

    it('2c. groups timeline items by exact year label, sorts numerically (asc/desc), and resolves ID/EN fallbacks (T-395)', () => {
      assert.deepEqual(groupTimelineByYear([], 'id'), []);
      assert.deepEqual(groupTimelineByYear(null, 'en'), []);

      const items = [
        { id: 10, year_label_id: '2000-an', year_label_en: '2000s', title_id: 'Ekspansi 2', title_en: 'Expansion 2', description_id: 'D2', description_en: 'D2 EN', sort_order: 2 },
        { id: 11, year_label_id: 'Era Inovasi Hijau', year_label_en: '', title_id: 'Inovasi', title_en: '', description_id: 'Desc ID', description_en: '', sort_order: 5 },
        { id: 12, year_label_id: '1990', year_label_en: '1990', title_id: 'Berdiri', title_en: 'Founded', description_id: 'Awal', description_en: 'Start', sort_order: 1 },
        { id: 13, year_label_id: '2000-an', year_label_en: '2000s', title_id: 'Ekspansi 1', title_en: 'Expansion 1', description_id: 'D1', description_en: 'D1 EN', sort_order: 1 }
      ];
      const snapshot = JSON.stringify(items);

      const ascId = groupTimelineByYear(items, 'id', 'asc');
      assert.equal(JSON.stringify(items), snapshot);
      assert.deepEqual(ascId.map((g) => g.yearLabel), ['1990', '2000-an', 'Era Inovasi Hijau']);
      assert.deepEqual(ascId.map((g) => g.yearKey), ['1990', '2000-an', 'era-inovasi-hijau']);
      assert.equal(ascId[0].sortYear, 1990);
      assert.equal(ascId[1].count, 2);
      assert.deepEqual(ascId[1].milestones.map((m) => m.id), [13, 10]);
      assert.equal(ascId[2].sortYear, Infinity);

      const descEn = groupTimelineByYear(items, 'en', 'desc');
      assert.deepEqual(descEn.map((g) => g.yearLabel), ['Era Inovasi Hijau', '2000s', '1990']);
      assert.equal(descEn[0].milestones[0].title, 'Inovasi');
      assert.equal(descEn[0].milestones[0].description, 'Desc ID');
      assert.deepEqual(descEn[1].milestones.map((m) => m.id), [10, 13]);
    });
  });

  describe('3. publicProductService (T-371)', () => {
    it('3a. enforces sort whitelist, search max 100 chars, invalid category -> -1, and noindex policy', async () => {
      const longSearch = 'x'.repeat(150);
      const parsed = parseCatalogQuery({ sort: 'price-asc', search: `  ${longSearch}  `, page: '2' });
      assert.equal(parsed.sort, 'newest');
      assert.equal(parsed.search.length, 100);
      assert.equal(parsed.offset, PRODUCT_PAGE_SIZE);

      const catModel = {
        async findById(id) { return id === 5 ? { id: 5, slug: 'hdpe', is_active: 1 } : { id: 6, slug: 'off', is_active: 0 }; },
        async findBySlug(slug) { return slug === 'lldpe' ? { id: 7, slug: 'lldpe', is_active: null } : null; },
        async findAll() { return [{ id: 5, slug: 'hdpe' }]; }
      };

      assert.deepEqual(await resolveCatalogCategory('6', catModel), { selectedCategory: null, categoryId: INVALID_CATEGORY_ID });
      assert.deepEqual(await resolveCatalogCategory('missing', catModel), { selectedCategory: null, categoryId: INVALID_CATEGORY_ID });
      assert.deepEqual(await resolveCatalogCategory(['hdpe', 'lldpe'], catModel), { selectedCategory: null, categoryId: INVALID_CATEGORY_ID });
      assert.equal((await resolveCatalogCategory('lldpe', catModel)).categoryId, 7);

      assert.equal(shouldNoIndexCatalog({ page: 1, search: '', rawSort: 'newest', category: '' }, null), false);
      assert.equal(shouldNoIndexCatalog({ page: 2, search: '', rawSort: '', category: '' }, null), true);
      assert.equal(shouldNoIndexCatalog({ page: 1, search: 'bag', rawSort: '', category: '' }, null), true);
      assert.equal(shouldNoIndexCatalog({ page: 1, search: '', rawSort: 'alpha-asc', category: '' }, null), true);
      assert.equal(shouldNoIndexCatalog({ page: 1, search: '', rawSort: '', category: 'missing' }, null), true);

      const catalogRes = await getCatalogPageData(
        { page: '1', sort: 'alpha-asc' },
        { currentLang: 'en', t: mockTranslator({ 'products.catalog_title': 'Product Catalog' }) },
        {
          productCategoryModel: catModel,
          productModel: {
            async findAll() { return [{ id: 1, name_en: 'Bag' }]; },
            async countAll(opts) { return opts.sort ? 15 : 25; }
          },
          pageHeroBannerModel: { async getByPageKey() { return { page_key: 'products' }; } }
        }
      );
      assert.equal(catalogRes.noindex, true);
      assert.equal(catalogRes.fragmentHeaders['X-Has-More'], 'true');
      assert.equal(catalogRes.fragmentHeaders['X-Total-Count'], '15');
      assert.equal(catalogRes.fragmentHeaders['X-Total-All-Count'], '25');
      assert.equal(catalogRes.fragmentHeaders['X-Current-Page'], '1');
      assert.equal(catalogRes.fragmentHeaders['X-Total-Pages'], '2');
      assert.equal(catalogRes.viewData.title, 'Product Catalog | PT Euodoo Plastic');

      const fallback = buildCatalogFallbackPayload({ t: mockTranslator({ 'products.catalog_title': 'Katalog Produk' }) });
      assert.equal(fallback.heroBanner, null);
      assert.deepEqual(fallback.products, []);
    });

    it('3b. resolves gallery media IDs via mediaModel, builds meta description <= 160, WA URL, canonical, and max 4 related', async () => {
      let queriedIds = null;
      const mockMediaModel = {
        async findUrlsByIds(ids) {
          queriedIds = ids;
          return [
            { id: 10, file_url: '/uploads/10.webp' },
            { id: 20, file_url: '/uploads/20.webp' }
          ];
        }
      };

      const resolved = await resolveProductGallery(
        { main_image: '/images/main.webp', gallery_images: '[10, "20", "/images/direct.webp", 999]' },
        mockMediaModel
      );
      assert.deepEqual(queriedIds, [10, 20, 999]);
      assert.deepEqual(resolved, ['/images/main.webp', '/uploads/10.webp', '/uploads/20.webp', '/images/direct.webp']);

      const deduped = await resolveProductGallery(
        { main_image: '/uploads/10.webp', gallery_images: '[10, 20, "/uploads/10.webp"]' },
        mockMediaModel
      );
      assert.deepEqual(deduped, ['/uploads/10.webp', '/uploads/20.webp']);

      const fallbackGallery = await resolveProductGallery(
        { main_image: '/images/main.webp', gallery_images: '[999]' },
        { async findUrlsByIds() { return []; } }
      );
      assert.deepEqual(fallbackGallery, ['/images/main.webp']);

      const emptyGallery = await resolveProductGallery(
        { main_image: null, gallery_images: '[]' },
        mockMediaModel
      );
      assert.deepEqual(emptyGallery, []);

      const sizeTableSample = { columns: [{ id: 'col_1', label: 'Kode' }], rows: [{ col_1: 'A1' }] };
      const specHidden = buildProductSpecPayload(
        { show_description_tab: 0, description_id: '<p>Desc</p>', size_table: sizeTableSample },
        'id'
      );
      assert.equal(specHidden.specDisplayMode, 'size-only');

      const specTabs = buildProductSpecPayload(
        { show_description_tab: 1, description_id: '<p>Aman</p><script>alert(1)</script>', size_table: sizeTableSample },
        'id'
      );
      assert.equal(specTabs.specDisplayMode, 'tabs');
      assert.equal(specTabs.sanitizedDescription.includes('<script>'), false);

      const specDescOnly = buildProductSpecPayload(
        { show_description_tab: 1, description_id: '<p>Isi</p>', size_table: null },
        'id'
      );
      assert.equal(specDescOnly.specDisplayMode, 'description-only');

      const specSizeOnly = buildProductSpecPayload(
        { show_description_tab: 1, description_id: '<p>   </p>', size_table: sizeTableSample },
        'id'
      );
      assert.equal(specSizeOnly.specDisplayMode, 'size-only');

      const specNone = buildProductSpecPayload(
        { show_description_tab: 1, description_id: '', size_table: null },
        'id'
      );
      assert.equal(specNone.specDisplayMode, 'none');

      const meta = buildMetaDescription(
        { description_en: `<p>${'A'.repeat(180)}</p>   <b>tail</b>` },
        'en'
      );
      assert.equal(meta.includes('<'), false);
      assert.equal(meta.length, 160);

      const enPriorityMeta = buildMetaDescription(
        {
          meta_description_id: 'Deskripsi SEO Indonesia',
          meta_description_en: '',
          short_description_en: 'English product summary'
        },
        'en'
      );
      assert.equal(enPriorityMeta, 'English product summary');

      const defaultWa = buildWhatsappQuoteUrl('HDPE Bag', null, mockTranslator({
        'product_detail.whatsapp_quote_message': 'Hello, interested in {name}'
      }));
      assert.equal(defaultWa, `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}?text=Hello%2C%20interested%20in%20HDPE%20Bag`);

      const detail = await getProductDetailData(
        'hdpe-bag',
        {
          currentLang: 'en',
          baseUrl: 'https://euodoo.co.id',
          settings: { company_name: 'PT Euodoo Plastic', whatsapp_number: '+62 811-2233-44' },
          t: mockTranslator({ 'product_detail.whatsapp_quote_message': 'Quote {name}' })
        },
        {
          mediaModel: mockMediaModel,
          productModel: {
            async findBySlug() {
              return {
                id: 1,
                slug: 'hdpe-bag',
                category_id: 3,
                name_id: 'Tas HDPE',
                name_en: 'HDPE Bag',
                description_en: '<p>Eco bag</p>',
                gallery_images: [10],
                status: 'published',
                is_active: 1
              };
            },
            async findAll() {
              return [
                { id: 1, is_active: 1 },
                { id: 2, is_active: 1 },
                { id: 3, is_active: 0 },
                { id: 4, is_active: 1 },
                { id: 5, is_active: 1 },
                { id: 6, is_active: 1 },
                { id: 7, is_active: 1 }
              ];
            }
          }
        }
      );
      assert.equal(detail.status, 'ok');
      assert.equal(detail.viewData.path, '/products/hdpe-bag');
      assert.equal(detail.viewData.ctaPageKey, 'product_detail');
      assert.equal(detail.viewData.canonicalUrl, 'https://euodoo.co.id/en/products/hdpe-bag');
      assert.equal(detail.viewData.ogImage, 'https://euodoo.co.id/uploads/10.webp');
      assert.equal(detail.viewData.relatedProducts.length, 4);
      assert.equal(detail.viewData.relatedProducts.some((p) => p.id === 1 || p.id === 3), false);

      const draftDetail = await getProductDetailData(
        '99',
        { t: mockTranslator({ 'product_detail.not_found_title': 'Not Found', 'product_detail.not_found_message': 'Unavailable' }) },
        { productModel: { async findById() { return { id: 99, status: 'draft', is_active: 1 }; } } }
      );
      assert.equal(draftDetail.status, 'not_found');
      assert.equal(draftDetail.notFoundData.title, 'Not Found | PT Euodoo Plastic');
      assert.equal(draftDetail.notFoundData.ctaPageKey, '404');
    });

    it('3c. resolveBaseUrl and productController.detail reject spoofed Host headers', async () => {
      const prevBase = process.env.APP_BASE_URL;
      const origFindBySlug = productModel.findBySlug;
      const origFindRedirect = slugRedirectModel.findRedirect;
      delete process.env.APP_BASE_URL;
      productModel.findBySlug = async () => null;
      slugRedirectModel.findRedirect = async () => null;
      try {
        const safeBase = resolveBaseUrl({
          protocol: 'http',
          headers: {},
          get: () => 'evil.attacker.com'
        });
        assert.equal(safeBase.includes('evil.attacker.com'), false);

        let rendered = null;
        await productController.detail(
          { params: { slug: 'non-existent-slug-xyz' }, protocol: 'http', headers: {}, get: () => 'evil.attacker.com' },
          {
            locals: { currentLang: 'en', t: mockTranslator({ 'product_detail.not_found_title': 'Product Not Found' }) },
            statusCode: 200,
            status(c) { this.statusCode = c; return this; },
            render(view, data) { rendered = { view, data, statusCode: this.statusCode }; }
          }
        );
        assert.equal(rendered.statusCode, 404);
        assert.equal(rendered.view, 'public/404');
      } finally {
        productModel.findBySlug = origFindBySlug;
        slugRedirectModel.findRedirect = origFindRedirect;
        if (prevBase !== undefined) process.env.APP_BASE_URL = prevBase;
      }
    });

    it('3d. resolves 301 redirect for missing non-numeric product slug and localizes in productController.detail (T-626)', async () => {
      let redirectCalls = 0;
      const missingRes = await getProductDetailData(
        'old-hdpe-bag',
        { currentLang: 'id' },
        {
          productModel: {
            async findBySlug(slug) {
              return slug === 'new-hdpe-bag'
                ? { id: 1, slug: 'new-hdpe-bag', status: 'published', is_active: 1 }
                : null;
            }
          },
          slugRedirectModel: {
            async findRedirect(entityType, slug) {
              redirectCalls += 1;
              assert.equal(entityType, 'product');
              return slug === 'old-hdpe-bag' ? { new_slug: 'new-hdpe-bag' } : null;
            }
          }
        }
      );
      assert.equal(redirectCalls, 1);
      assert.deepEqual(missingRes, {
        status: 'redirect',
        redirectUrl: '/products/new-hdpe-bag',
        slug: 'old-hdpe-bag'
      });

      let numericRedirectCalls = 0;
      const numericRes = await getProductDetailData(
        '99',
        { currentLang: 'id' },
        {
          productModel: { async findById() { return null; } },
          slugRedirectModel: {
            async findRedirect() {
              numericRedirectCalls += 1;
              return { new_slug: 'should-not-redirect' };
            }
          }
        }
      );
      assert.equal(numericRedirectCalls, 0);
      assert.equal(numericRes.status, 'not_found');

      const selfRedirectRes = await getProductDetailData(
        'same-slug',
        { currentLang: 'id' },
        {
          productModel: { async findBySlug() { return null; } },
          slugRedirectModel: { async findRedirect() { return { new_slug: 'same-slug' }; } }
        }
      );
      assert.equal(selfRedirectRes.status, 'not_found');

      const noopFallbackRes = await getProductDetailData(
        'missing-without-redirect-dep',
        { currentLang: 'id' },
        { productModel: { async findBySlug() { return null; } } }
      );
      assert.equal(noopFallbackRes.status, 'not_found');

      const origFindBySlug = productModel.findBySlug;
      const origFindRedirect = slugRedirectModel.findRedirect;
      productModel.findBySlug = async (slug) => (
        slug === 'new-hdpe-bag'
          ? { id: 1, slug: 'new-hdpe-bag', status: 'published', is_active: 1 }
          : null
      );
      slugRedirectModel.findRedirect = async (entityType, slug) => {
        if (entityType === 'product' && slug === 'old-hdpe-bag') return { new_slug: 'new-hdpe-bag' };
        return null;
      };

      try {
        let redirectedId = null;
        await productController.detail(
          { params: { slug: 'old-hdpe-bag' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' },
          {
            locals: { currentLang: 'id', settings: {}, t: (k) => k },
            redirect(code, url) { redirectedId = { code, url }; }
          }
        );
        assert.deepEqual(redirectedId, { code: 301, url: '/products/new-hdpe-bag' });

        let redirectedEn = null;
        await productController.detail(
          { params: { slug: 'old-hdpe-bag' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' },
          {
            locals: { currentLang: 'en', settings: {}, t: (k) => k },
            redirect(code, url) { redirectedEn = { code, url }; }
          }
        );
        assert.deepEqual(redirectedEn, { code: 301, url: '/en/products/new-hdpe-bag' });
      } finally {
        productModel.findBySlug = origFindBySlug;
        slugRedirectModel.findRedirect = origFindRedirect;
      }
    });
  });

  describe('4. publicContactService (T-372)', () => {
    it('4a. normalizes and validates RFQ payload lengths and formats', () => {
      const normalized = normalizeRfqPayload({
        name: '  Budi ',
        company: '  PT Maju ',
        email: ' BUDI@EXAMPLE.COM ',
        phone: ' +62 812-3456-7890 ',
        type: 'unknown_type',
        message: '  Permintaan penawaran minimal sepuluh karakter.  '
      });
      assert.equal(normalized.email, 'budi@example.com');
      assert.equal(normalized.type, 'inquiry');
      assert.equal(validateRfqPayload(normalized), null);

      assert.equal(validateRfqPayload({ ...normalized, name: '' }), 'contact.err_required_fields');
      assert.equal(validateRfqPayload({ ...normalized, company: 'x'.repeat(101) }), 'contact.err_company_max');
      assert.equal(validateRfqPayload({ ...normalized, message: 'short' }), 'contact.err_message_length');
      assert.equal(validateRfqPayload({ ...normalized, message: 'a'.repeat(3001) }), 'contact.err_message_length');
      assert.equal(validateRfqPayload({ ...normalized, email: 'bad-email' }), 'contact.err_email_format');
      assert.equal(validateRfqPayload({ ...normalized, phone: '123' }), 'contact.err_phone_format');
    });

    it('4b. guards product_id selection and runs background mailer without blocking on SMTP failure', async () => {
      const mockProductModel = {
        async findById(id) {
          return id === 8 ? { id: 8, name_id: 'Tas ID', name_en: 'Bag EN' } : null;
        }
      };
      const t = mockTranslator({ 'contact.default_product_name': 'General' });

      const empty = await resolveProductSelection('', { t }, { productModel: mockProductModel });
      assert.deepEqual(empty, { valid: true, productId: null, productName: 'General' });

      const badNum = await resolveProductSelection('abc', { t }, { productModel: mockProductModel });
      assert.equal(badNum.valid, false);
      assert.equal(badNum.errorKey, 'contact.err_product_invalid');

      const missing = await resolveProductSelection('999', { t }, { productModel: mockProductModel });
      assert.equal(missing.valid, false);

      const validEn = await resolveProductSelection('8', { currentLang: 'en', t }, { productModel: mockProductModel });
      assert.deepEqual(validEn, { valid: true, productId: 8, productName: 'Bag EN' });

      let createdData = null;
      let loggedWarn = null;
      const inquiryId = await persistAndNotifyInquiry(
        {
          type: 'partnership',
          name: 'Budi',
          company: 'PT Test',
          email: 'budi@test.com',
          phone: '0812345678',
          quantity: '1000',
          message: 'Pesan panjang minimal sepuluh karakter'
        },
        validEn,
        '127.0.0.1',
        {
          inquiryModel: { async create(d) { createdData = d; return 55; } },
          mailer: { async sendLeadNotification() { throw new Error('SMTP down'); } },
          logger: { info() {}, warn(msg) { loggedWarn = msg; } }
        }
      );
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(inquiryId, 55);
      assert.equal(createdData.product_id, 8);
      assert.equal(loggedWarn, 'Background mailer error:');
    });

    it('4c. builds contact page data and fallback payload with default Turnstile constant', async () => {
      const data = await getContactPageData(
        { product: 'hdpe', success: '1', error: 'validation' },
        { t: mockTranslator({ 'contact.page_title': 'Contact', 'contact.err_validation': 'Invalid' }) },
        {
          productModel: { async findAll() { return [{ id: 3, slug: 'hdpe' }]; } },
          pageHeroBannerModel: { async getByPageKey() { return { page_key: 'contact' }; } }
        }
      );
      assert.equal(data.selectedProduct.id, 3);
      assert.equal(data.success, true);
      assert.equal(data.error, true);
      assert.equal(data.errorMsg, 'Invalid');
      assert.equal(data.turnstileSiteKey, DEFAULT_TURNSTILE_SITE_KEY);

      const fallback = buildContactFallbackPayload({ t: mockTranslator({ 'contact.err_system_load': 'Load err' }) });
      assert.equal(fallback.error, true);
      assert.equal(fallback.errorMsg, 'Load err');
      assert.equal(fallback.turnstileSiteKey, DEFAULT_TURNSTILE_SITE_KEY);
    });
  });

  describe('5. T-515: Bilingual Redirects & Dynamic Detail SEO on Controllers', () => {
    it('5a. productController.detail preserves dynamic product SEO & /en canonical without products slot overwrite', async () => {
      const prevBase = process.env.APP_BASE_URL;
      const origFindBySlug = productModel.findBySlug;
      const origFindAll = productModel.findAll;
      process.env.APP_BASE_URL = 'https://euodoo.co.id';
      productModel.findBySlug = async () => ({
        id: 11,
        slug: 'oxium-bag',
        category_id: 2,
        name_id: 'Tas Oxium',
        name_en: 'Oxium Bag',
        meta_description_en: 'Biodegradable Oxium HDPE Bag',
        main_image: '/uploads/products/oxium-bag.webp',
        gallery_images: '[]',
        status: 'published',
        is_active: 1
      });
      productModel.findAll = async () => [];

      try {
        let rendered = null;
        const res = {
          locals: {
            currentLang: 'en',
            settings: { company_name: 'PT Euodoo Plastic' },
            t: (k) => k,
            seo: {
              title: '',
              ogTitle: '',
              description: '',
              ogDescription: '',
              ogImage: 'https://euodoo.co.id/images/hero-factory-precision.webp',
              canonicalUrl: 'https://euodoo.co.id/en/products/oxium-bag'
            }
          },
          render(view, data) { rendered = { view, data }; }
        };
        await productController.detail(
          { params: { slug: 'oxium-bag' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' },
          res
        );
        assert.equal(rendered.view, 'public/product-detail');
        assert.equal(rendered.data.canonicalUrl, 'https://euodoo.co.id/en/products/oxium-bag');
        assert.equal(res.locals.seo.title, 'Oxium Bag | PT Euodoo Plastic');
        assert.equal(res.locals.seo.description, 'Biodegradable Oxium HDPE Bag');
        assert.equal(res.locals.seo.ogImage, 'https://euodoo.co.id/uploads/products/oxium-bag.webp');
        assert.equal(res.locals.seo.canonicalUrl, 'https://euodoo.co.id/en/products/oxium-bag');
      } finally {
        productModel.findBySlug = origFindBySlug;
        productModel.findAll = origFindAll;
        if (prevBase === undefined) delete process.env.APP_BASE_URL;
        else process.env.APP_BASE_URL = prevBase;
      }
    });

    it('5b. postController.detail localizes 301 redirect to /en/news/<newSlug> and preserves article detail SEO', async () => {
      const prevBase = process.env.APP_BASE_URL;
      const origFindBySlug = postModel.findBySlug;
      const origFindAll = postModel.findAll;
      const origFindRedirect = slugRedirectModel.findRedirect;
      process.env.APP_BASE_URL = 'https://euodoo.co.id';

      slugRedirectModel.findRedirect = async () => ({ new_slug: 'new-eco-post' });
      postModel.findBySlug = async (slug) => {
        if (slug === 'new-eco-post') {
          return {
            id: 5,
            slug: 'new-eco-post',
            type: 'berita',
            status: 'published',
            title_id: 'Berita Baru',
            title_en: 'New Eco Post',
            excerpt_en: 'English summary',
            cover_image: '/uploads/news/eco-post.webp'
          };
        }
        return null;
      };
      postModel.findAll = async () => [];

      try {
        let redirected = null;
        await postController.detail(
          { params: { slug: 'old-eco-post' } },
          {
            locals: { currentLang: 'en', settings: {}, t: (k) => k },
            redirect(code, url) { redirected = { code, url }; }
          }
        );
        assert.deepEqual(redirected, { code: 301, url: '/en/news/new-eco-post' });

        let rendered = null;
        const detailRes = {
          locals: {
            currentLang: 'en',
            settings: { company_name: 'PT Euodoo Plastic' },
            t: (k) => k,
            seo: {
              title: '',
              ogTitle: '',
              description: '',
              ogDescription: '',
              ogImage: 'https://euodoo.co.id/images/hero-factory-precision.webp',
              canonicalUrl: 'https://euodoo.co.id/en/news/new-eco-post'
            }
          },
          render(view, data) { rendered = { view, data }; }
        };
        await postController.detail(
          { params: { slug: 'new-eco-post' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' },
          detailRes
        );
        assert.equal(rendered.view, 'public/news-detail');
        assert.equal(detailRes.locals.seo.title, 'New Eco Post | PT Euodoo Plastic');
        assert.equal(detailRes.locals.seo.description, 'English summary');
        assert.equal(detailRes.locals.seo.ogImage, 'https://euodoo.co.id/uploads/news/eco-post.webp');
      } finally {
        postModel.findBySlug = origFindBySlug;
        postModel.findAll = origFindAll;
        slugRedirectModel.findRedirect = origFindRedirect;
        if (prevBase === undefined) delete process.env.APP_BASE_URL;
        else process.env.APP_BASE_URL = prevBase;
      }
    });

    it('5c. contactController.submit localizes non-AJAX error & honeypot/success redirects for /en/contact', async () => {
      const origCreate = inquiryModel.create;
      inquiryModel.create = async () => 101;
      try {
        let hpRedirect = null;
        await contactController.submit(
          { lang: 'en', body: { hp_website: 'https://spam.invalid', name: 'Bot' }, headers: {} },
          {
            locals: { currentLang: 'en', t: (k) => k },
            redirect(url) { hpRedirect = url; }
          }
        );
        assert.equal(hpRedirect, '/en/contact?success=1#form-status');

        let errRedirect = null;
        await contactController.submit(
          { lang: 'en', body: { name: '' }, headers: {} },
          {
            locals: { currentLang: 'en', t: (k) => k },
            redirect(url) { errRedirect = url; }
          }
        );
        assert.equal(errRedirect, '/en/contact?error=validation#form-status');

        let idRedirect = null;
        await contactController.submit(
          { lang: 'id', body: { name: '' }, headers: {} },
          {
            locals: { currentLang: 'id', t: (k) => k },
            redirect(url) { idRedirect = url; }
          }
        );
        assert.equal(idRedirect, '/contact?error=validation#form-status');
      } finally {
        inquiryModel.create = origCreate;
      }
    });
  });

  describe('6. T-529: Custom meta_title_* & og_image Priority on Public Detail', () => {
    it('6a. product detail renders custom meta_title_* verbatim, falls back to Name | Company, and prioritizes valid og_image', async () => {
      const mockMedia = {
        async findUrlsByIds() {
          return [{ id: 10, file_url: '/uploads/10.webp' }];
        }
      };
      const baseProduct = {
        id: 21,
        slug: 'oxium-bag',
        category_id: 2,
        name_id: 'Tas Oxium',
        name_en: 'Oxium Bag',
        main_image: '/uploads/products/main.webp',
        gallery_images: '[10]',
        status: 'published',
        is_active: 1
      };
      const ctx = {
        currentLang: 'en',
        baseUrl: 'https://euodoo.co.id/',
        settings: { company_name: 'PT Euodoo Plastic' },
        t: (k) => k
      };

      const customEn = await getProductDetailData(
        'oxium-bag',
        ctx,
        {
          mediaModel: mockMedia,
          productModel: {
            async findBySlug() {
              return {
                ...baseProduct,
                meta_title_id: 'Judul SEO ID',
                meta_title_en: '  <b>Custom Oxium EN</b>  ',
                og_image: '/uploads/seo/oxium-og.webp'
              };
            },
            async findAll() { return []; }
          }
        }
      );
      assert.equal(customEn.viewData.title, 'Custom Oxium EN');
      assert.equal(customEn.viewData.ogImage, 'https://euodoo.co.id/uploads/seo/oxium-og.webp');

      const customId = await getProductDetailData(
        'oxium-bag',
        { ...ctx, currentLang: 'id' },
        {
          mediaModel: mockMedia,
          productModel: {
            async findBySlug() {
              return {
                ...baseProduct,
                meta_title_id: 'Judul SEO Tas Oxium',
                og_image: 'https://cdn.euodoo.co.id/seo/oxium.png'
              };
            },
            async findAll() { return []; }
          }
        }
      );
      assert.equal(customId.viewData.title, 'Judul SEO Tas Oxium');
      assert.equal(customId.viewData.ogImage, 'https://cdn.euodoo.co.id/seo/oxium.png');

      const fallbackRes = await getProductDetailData(
        'oxium-bag',
        ctx,
        {
          mediaModel: mockMedia,
          productModel: {
            async findBySlug() {
              return {
                ...baseProduct,
                meta_title_id: 'Judul SEO ID',
                meta_title_en: '   ',
                og_image: 'javascript:alert(1)'
              };
            },
            async findAll() { return []; }
          }
        }
      );
      assert.equal(fallbackRes.viewData.title, 'Oxium Bag | PT Euodoo Plastic');
      assert.equal(fallbackRes.viewData.ogImage, 'https://euodoo.co.id/uploads/products/main.webp');

      const galleryFallback = await getProductDetailData(
        'oxium-bag',
        ctx,
        {
          mediaModel: mockMedia,
          productModel: {
            async findBySlug() {
              return {
                ...baseProduct,
                main_image: null,
                og_image: 'http://insecure.example/og.jpg'
              };
            },
            async findAll() { return []; }
          }
        }
      );
      assert.equal(galleryFallback.viewData.ogImage, 'https://euodoo.co.id/uploads/10.webp');
    });

    it('6b. article detail renders custom meta_title_* verbatim and prioritizes valid post.og_image over cover_image', async () => {
      const prevBase = process.env.APP_BASE_URL;
      const origFindBySlug = postModel.findBySlug;
      const origFindAll = postModel.findAll;
      process.env.APP_BASE_URL = 'https://euodoo.co.id';

      const basePost = {
        id: 55,
        slug: 'eco-packaging-trend',
        type: 'berita',
        status: 'published',
        title_id: 'Tren Kemasan Ramah Lingkungan',
        title_en: 'Eco Packaging Trend',
        meta_title_id: 'Judul Artikel SEO ID',
        meta_title_en: 'Custom Article EN Title',
        meta_description_id: 'Ringkasan SEO ID',
        meta_description_en: 'English SEO Summary',
        cover_image: '/uploads/news/cover.webp',
        og_image: '/uploads/seo/post-og.webp'
      };

      const makeRes = (lang) => ({
        locals: {
          currentLang: lang,
          settings: { company_name: 'PT Euodoo Plastic' },
          t: (k) => k,
          seo: {
            title: '',
            ogTitle: '',
            description: '',
            ogDescription: '',
            ogImage: 'https://euodoo.co.id/images/hero-factory-precision.webp',
            canonicalUrl: 'https://euodoo.co.id/news/eco-packaging-trend'
          }
        },
        render() {}
      });

      try {
        postModel.findAll = async () => [];

        postModel.findBySlug = async () => ({ ...basePost });
        const resEn = makeRes('en');
        await postController.detail({ params: { slug: 'eco-packaging-trend' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' }, resEn);
        assert.equal(resEn.locals.seo.title, 'Custom Article EN Title');
        assert.equal(resEn.locals.seo.ogTitle, 'Custom Article EN Title');
        assert.equal(resEn.locals.seo.ogImage, 'https://euodoo.co.id/uploads/seo/post-og.webp');

        const resId = makeRes('id');
        await postController.detail({ params: { slug: 'eco-packaging-trend' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' }, resId);
        assert.equal(resId.locals.seo.title, 'Judul Artikel SEO ID');
        assert.equal(resId.locals.seo.ogTitle, 'Judul Artikel SEO ID');

        postModel.findBySlug = async () => ({
          ...basePost,
          meta_title_en: '   ',
          og_image: 'https://cdn.euodoo.co.id/seo/article.png'
        });
        const resHttpsOg = makeRes('en');
        await postController.detail({ params: { slug: 'eco-packaging-trend' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' }, resHttpsOg);
        assert.equal(resHttpsOg.locals.seo.title, 'Eco Packaging Trend | PT Euodoo Plastic');
        assert.equal(resHttpsOg.locals.seo.ogImage, 'https://cdn.euodoo.co.id/seo/article.png');

        postModel.findBySlug = async () => ({
          ...basePost,
          og_image: 'javascript:alert(1)'
        });
        const resInvalidOg = makeRes('en');
        await postController.detail({ params: { slug: 'eco-packaging-trend' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' }, resInvalidOg);
        assert.equal(resInvalidOg.locals.seo.ogImage, 'https://euodoo.co.id/uploads/news/cover.webp');

        postModel.findBySlug = async () => ({
          ...basePost,
          og_image: 'http://insecure.example/bad.jpg',
          cover_image: ''
        });
        const resGlobalFallback = makeRes('en');
        await postController.detail({ params: { slug: 'eco-packaging-trend' }, protocol: 'https', headers: {}, get: () => 'euodoo.co.id' }, resGlobalFallback);
        assert.equal(resGlobalFallback.locals.seo.ogImage, 'https://euodoo.co.id/images/hero-factory-precision.webp');
      } finally {
        postModel.findBySlug = origFindBySlug;
        postModel.findAll = origFindAll;
        if (prevBase === undefined) delete process.env.APP_BASE_URL;
        else process.env.APP_BASE_URL = prevBase;
      }
    });
  });
});
