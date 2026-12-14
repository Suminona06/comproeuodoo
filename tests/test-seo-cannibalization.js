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
      }
    ]
  };
}

describe('T-561: seoCannibalizationService regression & FR-48 coverage', () => {
  it('detects exact case-insensitive & trimmed conflicts across published, draft, and inactive products & posts (ID & EN)', async () => {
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
    assert.equal(resId.conflicts.length, 12);

    const statusByLabel = new Map(
      resId.conflicts
        .filter((c) => c.matchedField === 'title')
        .map((c) => [c.label, c.entityStatus])
    );
    assert.equal(statusByLabel.get('Kantong HDPE Aktif'), 'published');
    assert.equal(statusByLabel.get('Kantong HDPE Nonaktif'), 'inactive');
    assert.equal(statusByLabel.get('Kantong HDPE Draft'), 'draft');
    assert.equal(statusByLabel.get('Artikel Terbit'), 'published');
    assert.equal(statusByLabel.get('Artikel Draft'), 'draft');
    assert.equal(statusByLabel.get('Artikel Terjadwal'), 'inactive');

    const resEn = await checkSeoCannibalization({
      sourceType: 'product',
      entityId: 999,
      lang: 'en',
      title: '  shared cross status title ',
      focusKeyphrase: '  CROSS STATUS PHRASE ',
      userRole: 'superadmin'
    }, deps);

    assert.equal(resEn.hasConflict, true);
    assert.equal(resEn.conflicts.length, 12);
    assert.ok(resEn.conflicts.every((c) => c.publicPath.startsWith('/en/')));
    assert.ok(resEn.conflicts.some((c) => c.label === 'Draft HDPE Bag' && c.entityStatus === 'draft'));
    assert.ok(resEn.conflicts.some((c) => c.label === 'Inactive HDPE Bag' && c.entityStatus === 'inactive'));
    assert.ok(resEn.conflicts.some((c) => c.label === 'Draft Article' && c.entityStatus === 'draft'));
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
      entityId: 103,
      lang: 'id',
      title: 'Judul Sama Lintas Status',
      focusKeyphrase: 'frasa lintas status',
      userRole: 'superadmin'
    }, deps);
    assert.equal(selfProduct.conflicts.some((c) => c.adminEditUrl === '/admin/products/103/edit'), false);
    assert.equal(selfProduct.conflicts.length, 10);

    const selfPost = await checkSeoCannibalization({
      sourceType: 'post',
      entityId: 202,
      lang: 'id',
      title: 'Judul Sama Lintas Status',
      focusKeyphrase: 'frasa lintas status',
      userRole: 'superadmin'
    }, deps);
    assert.equal(selfPost.conflicts.some((c) => c.adminEditUrl === '/admin/posts/202/edit'), false);
    assert.equal(selfPost.conflicts.length, 10);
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

  it('loads all products and posts rows (including draft and inactive) without active/published WHERE filters', async () => {
    const executedSql = [];
    const mockQuery = async (sql) => {
      executedSql.push(sql);
      return [];
    };

    const res = await checkSeoCannibalization({
      sourceType: 'post',
      lang: 'id',
      title: 'Judul Unik Tidak Bentrok',
      userRole: 'superadmin'
    }, {
      settings: { company_name: 'PT Euodoo Plastic' },
      query: mockQuery
    });

    assert.equal(res.hasConflict, false);
    assert.equal(executedSql.length, 2);
    const prodSql = executedSql.find((s) => s.includes('FROM products')) || '';
    const postSql = executedSql.find((s) => s.includes('FROM posts')) || '';
    assert.match(prodSql, /\bis_active\b/);
    assert.match(prodSql, /\bstatus\b/);
    assert.equal(/WHERE\s+is_active\s*=\s*1/i.test(prodSql), false);
    assert.match(postSql, /\bstatus\b/);
    assert.equal(/WHERE\s+status\s*=\s*'published'/i.test(postSql), false);
  });
});
