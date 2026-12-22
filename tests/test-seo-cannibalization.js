import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { checkSeoCannibalization } from '../services/seoCannibalizationService.js';

function createFixtureDeps() {
  return {
    settings: {
      company_name: 'PT Euodoo Plastic',
      seo_meta_home_title_id: 'Beranda Kantong Plastik | PT Euodoo Plastic',
      seo_meta_home_focus_kw_id: 'kantong plastik',
      seo_meta_home_title_en: 'Plastic Bags Home | PT Euodoo Plastic',
      seo_meta_home_focus_kw_en: 'plastic bags',
      seo_meta_products_title_id: 'Katalog Produk HDPE | PT Euodoo Plastic',
      seo_meta_products_focus_kw_id: 'produk hdpe',
      seo_meta_about_title_en: 'About Euodoo Packaging | PT Euodoo Plastic',
      seo_meta_about_focus_kw_en: 'euodoo packaging'
    },
    products: [
      {
        id: 101,
        slug: 'kantong-hdpe-aktif',
        name_id: 'Kantong HDPE Aktif',
        name_en: 'Active HDPE Bag',
        meta_title_id: 'Judul Sama Lintas Status',
        meta_title_en: 'Shared Cross Status Title',
        focus_keyphrase_id: 'frasa lintas status',
        focus_keyphrase_en: 'cross status phrase',
        is_active: 1,
        status: 'published'
      },
      {
        id: 102,
        slug: 'kantong-hdpe-nonaktif',
        name_id: 'Kantong HDPE Nonaktif',
        name_en: 'Inactive HDPE Bag',
        meta_title_id: 'Judul Sama Lintas Status',
        meta_title_en: 'Shared Cross Status Title',
        focus_keyphrase_id: 'frasa lintas status',
        focus_keyphrase_en: 'cross status phrase',
        is_active: 0,
        status: 'published'
      },
      {
        id: 103,
        slug: 'kantong-hdpe-draft',
        name_id: 'Kantong HDPE Draft',
        name_en: 'Draft HDPE Bag',
        meta_title_id: 'Judul Sama Lintas Status',
        meta_title_en: 'Shared Cross Status Title',
        focus_keyphrase_id: 'frasa lintas status',
        focus_keyphrase_en: 'cross status phrase',
        is_active: 0,
        status: 'draft'
      },
      {
        id: 104,
        slug: 'kantong-fallback-default',
        name_id: 'Kantong Fallback Default',
        name_en: 'Default Fallback Bag',
        meta_title_id: '',
        meta_title_en: '',
        focus_keyphrase_id: '',
        focus_keyphrase_en: '',
        is_active: 1,
        status: 'published'
      }
    ],
    posts: [
      {
        id: 201,
        slug: 'artikel-terbit',
        title_id: 'Artikel Terbit',
        title_en: 'Published Article',
        meta_title_id: 'Judul Sama Lintas Status',
        meta_title_en: 'Shared Cross Status Title',
        focus_keyphrase_id: 'frasa lintas status',
        focus_keyphrase_en: 'cross status phrase',
        status: 'published'
      },
      {
        id: 202,
        slug: 'artikel-draft',
        title_id: 'Artikel Draft',
        title_en: 'Draft Article',
        meta_title_id: 'Judul Sama Lintas Status',
        meta_title_en: 'Shared Cross Status Title',
        focus_keyphrase_id: 'frasa lintas status',
        focus_keyphrase_en: 'cross status phrase',
        status: 'draft'
      },
      {
        id: 203,
        slug: 'artikel-terjadwal',
        title_id: 'Artikel Terjadwal',
        title_en: 'Scheduled Article',
        meta_title_id: 'Judul Sama Lintas Status',
        meta_title_en: 'Shared Cross Status Title',
        focus_keyphrase_id: 'frasa lintas status',
        focus_keyphrase_en: 'cross status phrase',
        status: 'scheduled'
      },
      {
        id: 204,
        slug: 'artikel-fallback-en',
        title_id: 'Artikel Fallback ID Only',
        title_en: '',
        meta_title_id: null,
        meta_title_en: null,
        focus_keyphrase_id: null,
        focus_keyphrase_en: null,
        status: 'published'
      }
    ]
  };
}

describe('T-646: seoCannibalizationService SQL optimization & FR-48 coverage', () => {
  it('only flags published active products and published posts (ignoring draft, inactive, scheduled)', async () => {
    const deps = createFixtureDeps();

    const resId = await checkSeoCannibalization({
      sourceType: 'post',
      entityId: 999,
      lang: 'id',
      title: '   JUDUL SAMA LINTAS STATUS   ',
      focusKeyphrase: '  FRASA LINTAS STATUS  ',
      userRole: 'superadmin'
    }, deps);

    assert.equal(resId.hasConflict, true);
    assert.equal(resId.conflicts.length, 4);
    assert.ok(resId.conflicts.every((c) => c.entityStatus === 'published'));
    const labelsId = new Set(resId.conflicts.map((c) => c.label));
    assert.deepEqual(labelsId, new Set(['Kantong HDPE Aktif', 'Artikel Terbit']));

    const resEn = await checkSeoCannibalization({
      sourceType: 'product',
      entityId: 999,
      lang: 'en',
      title: '  shared cross status title ',
      focusKeyphrase: '  CROSS STATUS PHRASE ',
      userRole: 'superadmin'
    }, deps);

    assert.equal(resEn.hasConflict, true);
    assert.equal(resEn.conflicts.length, 4);
    assert.ok(resEn.conflicts.every((c) => c.publicPath.startsWith('/en/') && c.entityStatus === 'published'));
    const labelsEn = new Set(resEn.conflicts.map((c) => c.label));
    assert.deepEqual(labelsEn, new Set(['Active HDPE Bag', 'Published Article']));
  });

  it('detects conflicts against default fallback titles (Nama | Company) in ID and EN', async () => {
    const deps = createFixtureDeps();

    const prodFallbackId = await checkSeoCannibalization({
      sourceType: 'post',
      entityId: 999,
      lang: 'id',
      title: '  kantong fallback default | pt euodoo plastic  ',
      userRole: 'superadmin'
    }, deps);

    assert.equal(prodFallbackId.hasConflict, true);
    assert.equal(prodFallbackId.conflicts.length, 1);
    assert.equal(prodFallbackId.conflicts[0].sourceType, 'product');
    assert.equal(prodFallbackId.conflicts[0].label, 'Kantong Fallback Default');
    assert.equal(prodFallbackId.conflicts[0].matchedField, 'title');

    const postFallbackEn = await checkSeoCannibalization({
      sourceType: 'product',
      entityId: 999,
      lang: 'en',
      heading: 'Artikel Fallback ID Only',
      userRole: 'superadmin'
    }, deps);

    assert.equal(postFallbackEn.hasConflict, true);
    assert.equal(postFallbackEn.conflicts.length, 1);
    assert.equal(postFallbackEn.conflicts[0].sourceType, 'post');
    assert.equal(postFallbackEn.conflicts[0].label, 'Artikel Fallback ID Only');
    assert.equal(postFallbackEn.conflicts[0].publicPath, '/en/news/artikel-fallback-en');
  });

  it('excludes self entity and self static page slot, and sets entityStatus published on static pages', async () => {
    const deps = createFixtureDeps();

    const selfPage = await checkSeoCannibalization({
      sourceType: 'page',
      slot: 'home',
      lang: 'id',
      title: 'Beranda Kantong Plastik | PT Euodoo Plastic',
      focusKeyphrase: 'kantong plastik',
      userRole: 'superadmin'
    }, deps);
    assert.equal(selfPage.hasConflict, false);
    assert.equal(selfPage.conflicts.length, 0);

    const otherPage = await checkSeoCannibalization({
      sourceType: 'page',
      slot: 'contact',
      lang: 'id',
      title: 'beranda kantong plastik | pt euodoo plastic',
      focusKeyphrase: 'KANTONG PLASTIK',
      userRole: 'superadmin'
    }, deps);
    assert.equal(otherPage.hasConflict, true);
    assert.equal(otherPage.conflicts.length, 2);
    assert.ok(otherPage.conflicts.every((c) => c.sourceType === 'page' && c.entityStatus === 'published'));

    const selfProduct = await checkSeoCannibalization({
      sourceType: 'product',
      entityId: 101,
      lang: 'id',
      title: 'Judul Sama Lintas Status',
      focusKeyphrase: 'frasa lintas status',
      userRole: 'superadmin'
    }, deps);
    assert.equal(selfProduct.conflicts.some((c) => c.adminEditUrl === '/admin/products/101/edit'), false);
    assert.equal(selfProduct.conflicts.length, 2);

    const selfPost = await checkSeoCannibalization({
      sourceType: 'post',
      entityId: 201,
      lang: 'id',
      title: 'Judul Sama Lintas Status',
      focusKeyphrase: 'frasa lintas status',
      userRole: 'superadmin'
    }, deps);
    assert.equal(selfPost.conflicts.some((c) => c.adminEditUrl === '/admin/posts/201/edit'), false);
    assert.equal(selfPost.conflicts.length, 2);
  });

  it('detects cross-tab unsaved conflicts via draftPages on /admin/seo-settings (ID & EN)', async () => {
    const deps = createFixtureDeps();

    const resDraftId = await checkSeoCannibalization({
      sourceType: 'page',
      slot: 'news',
      lang: 'id',
      title: 'Judul Draft Tab Kontak | PT Euodoo',
      focusKeyphrase: 'kata kunci draft kontak',
      draftPages: {
        contact: {
          title: '  judul draft tab kontak | pt euodoo  ',
          focusKeyphrase: 'KATA KUNCI DRAFT KONTAK'
        }
      },
      userRole: 'superadmin'
    }, deps);

    assert.equal(resDraftId.hasConflict, true);
    assert.equal(resDraftId.conflicts.length, 2);
    assert.ok(resDraftId.conflicts.every((c) => c.sourceType === 'page' && c.publicPath === '/contact' && c.entityStatus === 'published'));

    const resDraftEn = await checkSeoCannibalization({
      sourceType: 'page',
      slot: 'home',
      lang: 'en',
      title: 'Unsaved EN About Title',
      focusKeyphrase: 'unsaved en keyword',
      draftPages: {
        about: {
          title_en: 'Unsaved EN About Title',
          focus_kw_en: 'unsaved en keyword'
        }
      },
      userRole: 'superadmin'
    }, deps);

    assert.equal(resDraftEn.hasConflict, true);
    assert.equal(resDraftEn.conflicts.length, 2);
    assert.ok(resDraftEn.conflicts.every((c) => c.publicPath === '/en/about' && c.entityStatus === 'published'));
  });

  it('enforces strict RBAC adminEditUrl filtering for superadmin, admin, editor, and viewer', async () => {
    const deps = createFixtureDeps();
    const baseInput = {
      sourceType: 'post',
      entityId: 999,
      lang: 'id',
      title: 'Beranda Kantong Plastik | PT Euodoo Plastic',
      focusKeyphrase: 'frasa lintas status'
    };

    const superRes = await checkSeoCannibalization({ ...baseInput, userRole: 'superadmin' }, deps);
    assert.ok(superRes.conflicts.some((c) => c.sourceType === 'page' && c.adminEditUrl === '/admin/seo-settings'));
    assert.ok(superRes.conflicts.some((c) => c.sourceType === 'product' && c.adminEditUrl === '/admin/products/101/edit'));
    assert.ok(superRes.conflicts.some((c) => c.sourceType === 'post' && c.adminEditUrl === '/admin/posts/201/edit'));

    const adminRes = await checkSeoCannibalization({ ...baseInput, userRole: 'admin' }, deps);
    assert.ok(adminRes.conflicts.filter((c) => c.sourceType === 'page').every((c) => c.adminEditUrl === null));
    assert.ok(adminRes.conflicts.filter((c) => c.sourceType === 'product').every((c) => c.adminEditUrl?.startsWith('/admin/products/')));
    assert.ok(adminRes.conflicts.filter((c) => c.sourceType === 'post').every((c) => c.adminEditUrl?.startsWith('/admin/posts/')));

    const editorRes = await checkSeoCannibalization({ ...baseInput, userRole: 'editor' }, deps);
    assert.ok(editorRes.conflicts.filter((c) => c.sourceType === 'page').every((c) => c.adminEditUrl === null));
    assert.ok(editorRes.conflicts.filter((c) => c.sourceType === 'product').every((c) => c.adminEditUrl === null));
    assert.ok(editorRes.conflicts.filter((c) => c.sourceType === 'post').every((c) => c.adminEditUrl?.startsWith('/admin/posts/')));

    const viewerRes = await checkSeoCannibalization({ ...baseInput, userRole: 'viewer' }, deps);
    assert.ok(viewerRes.conflicts.every((c) => c.adminEditUrl === null));
  });

  it('builds parameterized SQL with status filters, self-exclusion, default-title match, whitelisted columns, and LIMIT 50', async () => {
    const executed = [];
    const mockQuery = async (sql, params) => {
      executed.push({ sql, params });
      return [];
    };

    const rawTitle = "Judul Unik ' OR 1=1 -- | PT Euodoo Plastic";
    const rawKw = 'frasa uji';
    const res = await checkSeoCannibalization({
      sourceType: 'product',
      entityId: 42,
      lang: 'id',
      title: rawTitle,
      focusKeyphrase: rawKw,
      userRole: 'superadmin'
    }, {
      settings: { company_name: 'PT Euodoo Plastic' },
      query: mockQuery
    });

    assert.equal(res.hasConflict, false);
    assert.equal(executed.length, 2);

    const prod = executed.find((q) => q.sql.includes('FROM products'));
    const post = executed.find((q) => q.sql.includes('FROM posts'));
    assert.ok(prod && post);

    assert.match(prod.sql, /WHERE status = 'published' AND is_active = 1 AND id != \?/);
    assert.match(prod.sql, /LOWER\(TRIM\(meta_title_id\)\) = \?/);
    assert.match(prod.sql, /\(\(meta_title_id IS NULL OR TRIM\(meta_title_id\) = ''\) AND LOWER\(TRIM\(name_id\)\) = \?\)/);
    assert.match(prod.sql, /LOWER\(TRIM\(focus_keyphrase_id\)\) = \?/);
    assert.match(prod.sql, /LIMIT \?$/);
    assert.equal(prod.sql.includes('OR 1=1'), false);
    assert.deepEqual(prod.params, [
      42,
      rawTitle.toLowerCase(),
      "judul unik ' or 1=1 --",
      rawKw,
      50
    ]);

    assert.match(post.sql, /WHERE status = 'published' AND \(/);
    assert.equal(post.sql.includes('id != ?'), false);
    assert.match(post.sql, /LOWER\(TRIM\(meta_title_id\)\) = \?/);
    assert.match(post.sql, /\(\(meta_title_id IS NULL OR TRIM\(meta_title_id\) = ''\) AND LOWER\(TRIM\(title_id\)\) = \?\)/);
    assert.match(post.sql, /LOWER\(TRIM\(focus_keyphrase_id\)\) = \?/);
    assert.match(post.sql, /LIMIT \?$/);
    assert.equal(post.sql.includes('OR 1=1'), false);
    assert.deepEqual(post.params, [
      rawTitle.toLowerCase(),
      "judul unik ' or 1=1 --",
      rawKw,
      50
    ]);
  });

  it('uses EN whitelisted columns with fallback to ID name/title in SQL for default title matching', async () => {
    const executed = [];
    const mockQuery = async (sql, params) => {
      executed.push({ sql, params });
      return [];
    };

    await checkSeoCannibalization({
      sourceType: 'post',
      entityId: 7,
      lang: 'en',
      heading: 'Industrial Roll',
      userRole: 'superadmin'
    }, {
      settings: { company_name: 'PT Euodoo Plastic' },
      query: mockQuery
    });

    assert.equal(executed.length, 2);
    const prod = executed.find((q) => q.sql.includes('FROM products'));
    const post = executed.find((q) => q.sql.includes('FROM posts'));
    const prodWhere = prod.sql.split('WHERE')[1] || '';
    assert.match(prodWhere, /LOWER\(TRIM\(meta_title_en\)\) = \?/);
    assert.match(prodWhere, /COALESCE\(NULLIF\(TRIM\(name_en\), ''\), name_id\)/);
    assert.equal(prodWhere.includes('focus_keyphrase_en'), false);
    assert.deepEqual(prod.params, ['industrial roll | pt euodoo plastic', 'industrial roll', 50]);

    const postWhere = post.sql.split('WHERE')[1] || '';
    assert.match(post.sql, /WHERE status = 'published' AND id != \?/);
    assert.match(postWhere, /LOWER\(TRIM\(meta_title_en\)\) = \?/);
    assert.match(postWhere, /COALESCE\(NULLIF\(TRIM\(title_en\), ''\), title_id\)/);
    assert.equal(postWhere.includes('focus_keyphrase_en'), false);
    assert.deepEqual(post.params, [7, 'industrial roll | pt euodoo plastic', 'industrial roll', 50]);
  });

  it('returns early with zero SQL queries when both effective title and focus keyphrase are empty', async () => {
    let queryCount = 0;
    const res = await checkSeoCannibalization({
      sourceType: 'product',
      lang: 'id',
      title: '   ',
      heading: '',
      focusKeyphrase: '  ',
      userRole: 'superadmin'
    }, {
      settings: { company_name: 'PT Euodoo Plastic' },
      query: async () => {
        queryCount += 1;
        return [];
      }
    });

    assert.deepEqual(res, { hasConflict: false, conflicts: [] });
    assert.equal(queryCount, 0);
  });
});
