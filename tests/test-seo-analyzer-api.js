import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import http from 'node:http';
import 'dotenv/config';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../app.js');
const { default: pool, query } = await import('../config/database.js');
const { closeSessionStore } = await import('../config/session.js');
const { createTempAdminAndLogin } = await import('./helpers/adminSessionHelper.js');
const { seoAnalyzerController } = await import('../controllers/admin/seoAnalyzerController.js');
const { SEO_PAGE_SLOTS } = await import('../utils/pageSeoMeta.js');
const {
  validatePageSeoSettings,
  updatePageSeoSettings
} = await import('../services/settingSeoService.js');
const { SettingValidationError } = await import('../services/settingFooterService.js');
const {
  validateEntitySeoFields,
  resolveEntitySeoValues,
  pickPresentEntitySeoFields
} = await import('../utils/entitySeoHelper.js');
const { checkSeoCannibalization } = await import('../services/seoCannibalizationService.js');
const { default: productModel } = await import('../models/productModel.js');
const { default: postModel } = await import('../models/postModel.js');
const { default: slugRedirectModel } = await import('../models/slugRedirectModel.js');

const EXPECTED_X_ROBOTS = 'noindex, nofollow, noarchive, nosnippet';
const CREATED_PRODUCT_IDS = [];
const CREATED_POST_IDS = [];

async function postAnalyzerJson(baseUrl, endpoint, { roleCookie, csrfCookie, csrfToken, body, accept = 'application/json' }) {
  const headers = { 'Content-Type': 'application/json' };
  if (accept) headers.Accept = accept;
  const cookies = [roleCookie, csrfCookie].filter(Boolean);
  if (cookies.length > 0) headers.Cookie = cookies.join('; ');
  if (csrfToken) headers['X-CSRF-Token'] = csrfToken;

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    headers,
    redirect: 'manual',
    body: JSON.stringify(body)
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, headers: res.headers, json };
}

function buildAll45SeoPayload() {
  const payload = {};
  for (const slot of SEO_PAGE_SLOTS) {
    payload[slot.keys.title_id] = `Judul ${slot.label} ID`;
    payload[slot.keys.title_en] = `Title ${slot.label} EN`;
    payload[slot.keys.desc_id] = `Deskripsi ${slot.label} bahasa Indonesia untuk SEO.`;
    payload[slot.keys.desc_en] = `English SEO description for ${slot.label}.`;
    payload[slot.keys.og_image] = `/images/og-${slot.slot}.webp`;
    payload[slot.keys.focus_kw_id] = `  <b>fokus ${slot.slot} id</b>  `;
    payload[slot.keys.focus_kw_en] = `focus ${slot.slot} en`;
    payload[slot.keys.secondary_kw_id] = `kata satu, Kata Satu, , kata dua ${slot.slot}`;
    payload[slot.keys.secondary_kw_en] = `word one, WORD ONE, word two ${slot.slot}`;
  }
  return payload;
}

describe('T-557: SEO Analyzer API, 45 Keys, Entity Persistence & Cannibalization', () => {
  let server;
  let baseUrl;
  let superSession;
  let adminSession;
  let editorSession;
  let csrfCtx;

  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    superSession = await createTempAdminAndLogin(baseUrl, { role: 'superadmin', emailPrefix: 'seo-super' });
    adminSession = await createTempAdminAndLogin(baseUrl, { role: 'admin', emailPrefix: 'seo-admin' });
    editorSession = await createTempAdminAndLogin(baseUrl, { role: 'editor', emailPrefix: 'seo-editor' });
    csrfCtx = { csrfCookie: superSession.csrfCookie, csrfToken: superSession.csrfToken };
  });

  after(async () => {
    for (const id of CREATED_PRODUCT_IDS) {
      await slugRedirectModel.deleteByEntity('product', id).catch(() => {});
      await productModel.delete(id).catch(() => {});
    }
    for (const id of CREATED_POST_IDS) {
      await slugRedirectModel.deleteByEntity('post', id).catch(() => {});
      await postModel.delete(id).catch(() => {});
    }
    for (const session of [superSession, adminSession, editorSession]) {
      if (session) await session.cleanup().catch(() => {});
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closeSessionStore();
    await pool.end();
  });

  it('validates all 45 settingSeoService keys, normalizes keywords, and ignores legacy capabilities', async () => {
    assert.equal(SEO_PAGE_SLOTS.length, 5);
    assert.equal(SEO_PAGE_SLOTS.some((s) => s.slot === 'capabilities'), false);

    const input = {
      ...buildAll45SeoPayload(),
      seo_meta_capabilities_title_id: 'Should Be Ignored',
      seo_meta_capabilities_focus_kw_id: 'ignored',
      unrelated_key: 'ignored'
    };

    const validated = validatePageSeoSettings(input);
    assert.equal(Object.keys(validated).length, 45);
    assert.equal(validated.seo_meta_capabilities_title_id, undefined);
    assert.equal(validated.seo_meta_capabilities_focus_kw_id, undefined);
    assert.equal(validated.seo_meta_home_focus_kw_id, 'fokus home id');
    assert.equal(validated.seo_meta_home_secondary_kw_id, 'kata satu, kata dua home');
    assert.equal(validated.seo_meta_news_secondary_kw_en, 'word one, word two news');

    assert.throws(
      () => validatePageSeoSettings({ seo_meta_home_focus_kw_id: 'a'.repeat(101) }),
      SettingValidationError
    );
    assert.throws(
      () => validatePageSeoSettings({ seo_meta_home_secondary_kw_en: 'a, b, c, d, e, f' }),
      SettingValidationError
    );
    assert.throws(
      () => validatePageSeoSettings({ seo_meta_about_secondary_kw_id: 'x'.repeat(256) }),
      SettingValidationError
    );
    assert.throws(
      () => validatePageSeoSettings({ seo_meta_contact_focus_kw_en: { invalid: true } }),
      SettingValidationError
    );

    let savedMap = null;
    let cacheCleared = false;
    await updatePageSeoSettings(input, {
      settingModel: {
        updateMany: async (updates) => {
          savedMap = updates;
        }
      },
      clearSettingsCache: () => {
        cacheCleared = true;
      }
    });
    assert.equal(Object.keys(savedMap).length, 45);
    assert.equal(cacheCleared, true);
  });

  it('validates and resolves 4 entity keyword columns via entitySeoHelper', () => {
    const valid = validateEntitySeoFields({
      meta_title_id: 'Kantong Ramah Lingkungan',
      focus_keyphrase_id: '  <em>plastik\x00 degradable</em>  ',
      focus_keyphrase_en: 'degradable   plastic',
      secondary_keywords_id: 'kantong hdpe, Kantong HDPE, , kemasan retail',
      secondary_keywords_en: 'hdpe bag, retail packaging, HDPE Bag'
    });
    assert.equal(valid.error, null);
    assert.equal(valid.seoFields.focus_keyphrase_id, 'plastik degradable');
    assert.equal(valid.seoFields.focus_keyphrase_en, 'degradable plastic');
    assert.equal(valid.seoFields.secondary_keywords_id, 'kantong hdpe, kemasan retail');
    assert.equal(valid.seoFields.secondary_keywords_en, 'hdpe bag, retail packaging');

    const empty = validateEntitySeoFields({
      focus_keyphrase_id: '   ',
      secondary_keywords_en: ' , , '
    });
    assert.equal(empty.error, null);
    assert.equal(empty.seoFields.focus_keyphrase_id, null);
    assert.equal(empty.seoFields.secondary_keywords_en, null);

    assert.ok(validateEntitySeoFields({ focus_keyphrase_id: 'k'.repeat(101) }).error);
    assert.ok(validateEntitySeoFields({ secondary_keywords_id: '1,2,3,4,5,6' }).error);
    assert.ok(validateEntitySeoFields({ secondary_keywords_en: 'k'.repeat(256) }).error);
    assert.ok(validateEntitySeoFields({ focus_keyphrase_en: ['bad'] }).error);

    const partial = pickPresentEntitySeoFields({ focus_keyphrase_id: 'kantong uji' });
    assert.deepEqual(partial, { focus_keyphrase_id: 'kantong uji' });

    const resolved = resolveEntitySeoValues({
      focus_keyphrase_id: 'kw id',
      secondary_keywords_en: 'a, b'
    });
    assert.equal(resolved.focus_keyphrase_id, 'kw id');
    assert.equal(resolved.focus_keyphrase_en, '');
    assert.equal(resolved.secondary_keywords_id, '');
    assert.equal(resolved.secondary_keywords_en, 'a, b');
  });

  it('persists and updates 4 SEO keyword columns on productModel and postModel', async () => {
    const runId = Date.now();
    const cats = await query('SELECT id FROM product_categories ORDER BY id ASC LIMIT 1');
    const categoryId = cats[0]?.id || 1;

    const productId = await productModel.create({
      category_id: categoryId,
      name_id: `Produk Keyword Test ${runId}`,
      name_en: `Keyword Test Product ${runId}`,
      slug: `produk-keyword-test-${runId}`,
      status: 'published',
      is_active: 1,
      focus_keyphrase_id: 'kantong plastik bio',
      focus_keyphrase_en: 'bio plastic bag',
      secondary_keywords_id: 'kemasan ramah lingkungan, pabrik plastik',
      secondary_keywords_en: 'eco packaging, plastic factory'
    });
    CREATED_PRODUCT_IDS.push(productId);

    const createdProduct = await productModel.findById(productId);
    assert.equal(createdProduct.focus_keyphrase_id, 'kantong plastik bio');
    assert.equal(createdProduct.focus_keyphrase_en, 'bio plastic bag');
    assert.equal(createdProduct.secondary_keywords_id, 'kemasan ramah lingkungan, pabrik plastik');
    assert.equal(createdProduct.secondary_keywords_en, 'eco packaging, plastic factory');

    await productModel.update(productId, {
      focus_keyphrase_id: 'kantong hdpe baru',
      secondary_keywords_en: null
    });
    const updatedProduct = await productModel.findById(productId);
    assert.equal(updatedProduct.focus_keyphrase_id, 'kantong hdpe baru');
    assert.equal(updatedProduct.secondary_keywords_en, null);

    const postId = await postModel.create({
      type: 'berita',
      title_id: `Artikel Keyword Test ${runId}`,
      title_en: `Keyword Test Article ${runId}`,
      slug: `artikel-keyword-test-${runId}`,
      content_id: '<p>Artikel uji persistensi SEO keyword.</p>',
      status: 'published',
      focus_keyphrase_id: 'teknologi oxium',
      focus_keyphrase_en: 'oxium technology',
      secondary_keywords_id: 'plastik cepat terurai, inovasi kemasan',
      secondary_keywords_en: 'degradable plastic, packaging innovation'
    });
    CREATED_POST_IDS.push(postId);

    const createdPost = await postModel.findById(postId);
    assert.equal(createdPost.focus_keyphrase_id, 'teknologi oxium');
    assert.equal(createdPost.focus_keyphrase_en, 'oxium technology');
    assert.equal(createdPost.secondary_keywords_id, 'plastik cepat terurai, inovasi kemasan');
    assert.equal(createdPost.secondary_keywords_en, 'degradable plastic, packaging innovation');

    await postModel.update(postId, {
      focus_keyphrase_en: 'biodegradable technology',
      secondary_keywords_id: null
    });
    const updatedPost = await postModel.findById(postId);
    assert.equal(updatedPost.focus_keyphrase_en, 'biodegradable technology');
    assert.equal(updatedPost.secondary_keywords_id, null);
  });

  it('enforces auth, CSRF, RBAC per sourceType, validation, and X-Robots-Tag on analyzer HTTP API', async () => {
    const validBody = { sourceType: 'post', lang: 'id', heading: 'Uji API', rawHtml: '<p>Konten uji.</p>' };

    const noAuthJson = await postAnalyzerJson(baseUrl, '/admin/seo-analyzer/analyze', {
      csrfCookie: csrfCtx.csrfCookie,
      csrfToken: csrfCtx.csrfToken,
      body: validBody
    });
    assert.equal(noAuthJson.status, 401);
    assert.equal(noAuthJson.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS);

    const noAuthHtml = await postAnalyzerJson(baseUrl, '/admin/seo-analyzer/check-duplicate', {
      csrfCookie: csrfCtx.csrfCookie,
      csrfToken: csrfCtx.csrfToken,
      accept: 'text/html',
      body: { sourceType: 'post', lang: 'id', title: 'X' }
    });
    assert.equal(noAuthHtml.status, 302);
    assert.equal(noAuthHtml.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS);

    const superCookie = superSession.sessionCookie;
    const adminCookie = adminSession.sessionCookie;
    const editorCookie = editorSession.sessionCookie;

    const missingCsrf = await postAnalyzerJson(baseUrl, '/admin/seo-analyzer/analyze', {
      roleCookie: superCookie,
      csrfCookie: csrfCtx.csrfCookie,
      body: validBody
    });
    assert.equal(missingCsrf.status, 403);
    assert.equal(missingCsrf.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS);

    const forgedCsrf = await postAnalyzerJson(baseUrl, '/admin/seo-analyzer/check-duplicate', {
      roleCookie: superCookie,
      csrfCookie: csrfCtx.csrfCookie,
      csrfToken: 'forged-csrf-token',
      body: validBody
    });
    assert.equal(forgedCsrf.status, 403);
    assert.equal(forgedCsrf.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS);

    const rbacMatrix = [
      [superCookie, 'page', 'home', 200],
      [superCookie, 'product', '', 200],
      [superCookie, 'post', '', 200],
      [adminCookie, 'page', 'home', 403],
      [adminCookie, 'product', '', 200],
      [adminCookie, 'post', '', 200],
      [editorCookie, 'page', 'home', 403],
      [editorCookie, 'product', '', 403],
      [editorCookie, 'post', '', 200]
    ];

    // users.role is ENUM('superadmin','admin','editor'); verify unsupported role rejection directly
    const viewerRes = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    await seoAnalyzerController.analyze({ user: { role: 'viewer' }, body: { sourceType: 'post', lang: 'id' } }, viewerRes);
    assert.equal(viewerRes.statusCode, 403);
    assert.equal(viewerRes.body?.success, false);

    for (const [roleCookie, sourceType, slot, expectedStatus] of rbacMatrix) {
      for (const endpoint of ['/admin/seo-analyzer/analyze', '/admin/seo-analyzer/check-duplicate']) {
        const res = await postAnalyzerJson(baseUrl, endpoint, {
          roleCookie,
          csrfCookie: csrfCtx.csrfCookie,
          csrfToken: csrfCtx.csrfToken,
          body: { sourceType, slot, lang: 'id', title: 'RBAC Check', heading: 'RBAC Heading' }
        });
        assert.equal(res.status, expectedStatus, `${endpoint} for ${sourceType} expected ${expectedStatus}, got ${res.status}`);
        assert.equal(res.headers.get('x-robots-tag'), EXPECTED_X_ROBOTS);
        assert.equal(Boolean(res.json?.success), expectedStatus === 200);
      }
    }

    const analyzeOk = await postAnalyzerJson(baseUrl, '/admin/seo-analyzer/analyze', {
      roleCookie: editorCookie,
      csrfCookie: csrfCtx.csrfCookie,
      csrfToken: csrfCtx.csrfToken,
      body: {
        sourceType: 'post',
        lang: 'id',
        title: 'Memproduksi Kantong Plastik Terbaik | PT Euodoo Plastic',
        description: 'Kami memproduksi kantong plastik berkualitas tinggi untuk industri dan retail modern.',
        focusKeyphrase: 'produksi kantong',
        secondaryKeywords: 'kualitas tinggi, retail modern',
        heading: 'Memproduksi Kantong Plastik',
        rawHtml: '<p>Kami memproduksi kantong plastik dengan kualitas tinggi untuk retail modern.</p>'
      }
    });
    assert.equal(analyzeOk.status, 200);
    assert.equal(typeof analyzeOk.json.data.score, 'number');
    assert.ok(['poor', 'ok', 'good'].includes(analyzeOk.json.data.grade));
    assert.equal(analyzeOk.json.data.titlePixelEstimate.maxRecommendedPx, 580);
    assert.ok(Array.isArray(analyzeOk.json.data.checks) && analyzeOk.json.data.checks.length > 0);
    const analyzeCheckIds = new Set(analyzeOk.json.data.checks.map((c) => c.id));
    assert.equal(analyzeCheckIds.has('keyphrase-distribution'), true);
    assert.equal(analyzeCheckIds.has('internal-links'), true);
    assert.equal(analyzeCheckIds.has('external-links'), true);
    assert.equal(analyzeOk.json.data.checks.find((c) => c.id === 'external-links')?.status, 'poor');
    assert.equal(typeof analyzeOk.json.data.readability?.score, 'number');
    assert.ok(['poor', 'ok', 'good'].includes(analyzeOk.json.data.readability?.grade));
    assert.equal(analyzeOk.json.data.readability?.checks?.length, 5);
    assert.equal(typeof analyzeOk.json.data.readability?.isShortContent, 'boolean');
    assert.equal(typeof analyzeOk.json.data.readability?.metrics?.sentenceCount, 'number');
    for (const check of [...analyzeOk.json.data.checks, ...analyzeOk.json.data.readability.checks]) {
      assert.equal(/<\/?[a-z][^>]*>/i.test(check.detail), false);
    }

    const pageEnRes = await postAnalyzerJson(baseUrl, '/admin/seo-analyzer/analyze', {
      roleCookie: superCookie,
      csrfCookie: csrfCtx.csrfCookie,
      csrfToken: csrfCtx.csrfToken,
      body: {
        sourceType: 'page',
        slot: 'home',
        lang: 'en',
        title: 'Eco Friendly Plastic Bags Manufacturer | PT Euodoo Plastic',
        description: 'PT Euodoo Plastic manufactures 100% degradable eco friendly plastic bags for supermarkets and industrial partners.',
        focusKeyphrase: 'plastic bags'
      }
    });
    assert.equal(pageEnRes.status, 200);
    assert.equal(pageEnRes.json.data.lang, 'en');
    assert.ok(pageEnRes.json.data.checks.some((c) => c.id === 'keyphrase-distribution'));
    assert.ok(pageEnRes.json.data.checks.some((c) => c.id === 'internal-links'));
    assert.ok(pageEnRes.json.data.checks.some((c) => c.id === 'external-links'));
    assert.equal(pageEnRes.json.data.readability.checks.length, 5);

    const productEnRes = await postAnalyzerJson(baseUrl, '/admin/seo-analyzer/analyze', {
      roleCookie: adminCookie,
      csrfCookie: csrfCtx.csrfCookie,
      csrfToken: csrfCtx.csrfToken,
      body: {
        sourceType: 'product',
        lang: 'en',
        title: 'Degradable HDPE Carrier Bag | PT Euodoo Plastic',
        description: 'Strong degradable HDPE carrier bags built for retail supermarkets and industrial distribution.',
        focusKeyphrase: 'carrier bag',
        heading: 'Degradable HDPE Carrier Bag',
        rawHtml: '<p>Our carrier bag is durable for supermarkets. Moreover, it degrades cleanly. <a href="/contact">Request quote</a></p><p>Therefore, retail chains rely on this carrier bag every day.</p><p>Finally, every carrier bag passes strict quality checks.</p>'
      }
    });
    assert.equal(productEnRes.status, 200);
    assert.equal(productEnRes.json.data.checks.find((c) => c.id === 'internal-links')?.status, 'good');
    assert.equal(productEnRes.json.data.checks.find((c) => c.id === 'external-links')?.status, 'ok');
    assert.equal(productEnRes.json.data.readability.isShortContent, false);
    assert.equal(productEnRes.json.data.readability.checks.length, 5);

    const badPayloads = [
      { sourceType: 'unknown', lang: 'id' },
      { sourceType: 'page', slot: 'capabilities', lang: 'id' },
      { sourceType: 'post', lang: 'fr' },
      { sourceType: 'post', lang: 'id', rawHtml: 12345 },
      { sourceType: 'post', lang: 'id', rawHtml: 'x'.repeat(201 * 1024) }
    ];
    for (const badBody of badPayloads) {
      const badRes = await postAnalyzerJson(baseUrl, '/admin/seo-analyzer/analyze', {
        roleCookie: superCookie,
        csrfCookie: csrfCtx.csrfCookie,
        csrfToken: csrfCtx.csrfToken,
        body: badBody
      });
      assert.equal(badRes.status, 400);
      assert.equal(badRes.json.success, false);
    }
  });

  it('detects cannibalization across 5 static pages, active products, and published posts with RBAC edit links', async () => {
    const sharedTitle = 'Judul Duplikat Lintas Entitas';
    const sharedKw = 'kantong plastik duplikat';

    const mockDeps = {
      settings: {
        company_name: 'PT Euodoo Plastic',
        seo_meta_home_title_id: sharedTitle,
        seo_meta_home_focus_kw_id: sharedKw,
        seo_meta_products_title_en: 'Shared English Title'
      },
      products: [
        {
          id: 10,
          slug: 'produk-aktif-dup',
          status: 'published',
          is_active: 1,
          name_id: 'Produk Aktif Dup',
          name_en: 'Active Dup Product',
          meta_title_id: sharedTitle,
          meta_title_en: 'Unique EN Product Title',
          focus_keyphrase_id: 'unik produk',
          focus_keyphrase_en: 'shared en kw'
        }
      ],
      posts: [
        {
          id: 20,
          slug: 'artikel-tayang-dup',
          status: 'published',
          title_id: 'Artikel Tayang Dup',
          title_en: 'Published Dup Post',
          meta_title_id: 'Judul Artikel Unik',
          meta_title_en: 'Shared English Title',
          focus_keyphrase_id: sharedKw,
          focus_keyphrase_en: 'shared en kw'
        }
      ]
    };

    const superDup = await checkSeoCannibalization({
      sourceType: 'product',
      entityId: 99,
      lang: 'id',
      title: `  ${sharedTitle.toLowerCase()}  `,
      focusKeyphrase: `  ${sharedKw.toUpperCase()}  `,
      userRole: 'superadmin'
    }, mockDeps);

    assert.equal(superDup.hasConflict, true);
    assert.equal(superDup.conflicts.length, 4);
    assert.ok(superDup.conflicts.some((c) => c.sourceType === 'page' && c.matchedField === 'title' && c.adminEditUrl === '/admin/seo-settings'));
    assert.ok(superDup.conflicts.some((c) => c.sourceType === 'page' && c.matchedField === 'focusKeyphrase' && c.adminEditUrl === '/admin/seo-settings'));
    assert.ok(superDup.conflicts.some((c) => c.sourceType === 'product' && c.matchedField === 'title' && c.adminEditUrl === '/admin/products/10/edit'));
    assert.ok(superDup.conflicts.some((c) => c.sourceType === 'post' && c.matchedField === 'focusKeyphrase' && c.adminEditUrl === '/admin/posts/20/edit'));

    const editorDup = await checkSeoCannibalization({
      sourceType: 'post',
      entityId: 20,
      lang: 'id',
      title: sharedTitle,
      focusKeyphrase: sharedKw,
      userRole: 'editor'
    }, mockDeps);
    assert.equal(editorDup.hasConflict, true);
    assert.equal(editorDup.conflicts.some((c) => c.sourceType === 'post'), false, 'Must exclude self post');
    for (const c of editorDup.conflicts) {
      assert.equal(c.adminEditUrl, null, 'Editor must not receive edit URLs for page/product');
    }

    const adminEnDup = await checkSeoCannibalization({
      sourceType: 'page',
      slot: 'products',
      lang: 'en',
      title: 'Shared English Title',
      focusKeyphrase: 'shared en kw',
      userRole: 'admin'
    }, mockDeps);
    assert.equal(adminEnDup.hasConflict, true);
    assert.equal(adminEnDup.conflicts.some((c) => c.sourceType === 'page'), false, 'Must exclude self page slot');
    assert.ok(adminEnDup.conflicts.some((c) => c.sourceType === 'product' && c.adminEditUrl === '/admin/products/10/edit'));
    assert.ok(adminEnDup.conflicts.some((c) => c.sourceType === 'post' && c.adminEditUrl === '/admin/posts/20/edit'));

    const runId = Date.now();
    const cats = await query('SELECT id FROM product_categories ORDER BY id ASC LIMIT 1');
    const dupProdId = await productModel.create({
      category_id: cats[0]?.id || 1,
      name_id: `Produk Cannibal ${runId}`,
      name_en: `Cannibal Product ${runId}`,
      slug: `produk-cannibal-${runId}`,
      status: 'published',
      is_active: 1,
      meta_title_id: `Meta Unik Cannibal ${runId}`,
      focus_keyphrase_id: `frasa cannibal ${runId}`
    });
    CREATED_PRODUCT_IDS.push(dupProdId);

    const draftPostId = await postModel.create({
      type: 'berita',
      title_id: `Draft Conflict ${runId}`,
      title_en: `Draft Conflict ${runId}`,
      slug: `draft-conflict-${runId}`,
      status: 'draft',
      meta_title_id: `Draft Meta ${runId}`,
      focus_keyphrase_id: `frasa draft ${runId}`
    });
    CREATED_POST_IDS.push(draftPostId);

    const httpDup = await postAnalyzerJson(baseUrl, '/admin/seo-analyzer/check-duplicate', {
      roleCookie: adminSession.sessionCookie,
      csrfCookie: csrfCtx.csrfCookie,
      csrfToken: csrfCtx.csrfToken,
      body: {
        sourceType: 'post',
        lang: 'id',
        title: `meta unik cannibal ${runId}`,
        focusKeyphrase: `frasa draft ${runId}`
      }
    });
    assert.equal(httpDup.status, 200);
    assert.equal(httpDup.json.data.hasConflict, true);
    assert.equal(httpDup.json.data.conflicts.length, 1);
    const prodConflict = httpDup.json.data.conflicts.find((c) => c.sourceType === 'product');
    const postConflict = httpDup.json.data.conflicts.find((c) => c.sourceType === 'post');
    assert.equal(prodConflict?.adminEditUrl, `/admin/products/${dupProdId}/edit`);
    assert.equal(prodConflict?.entityStatus, 'published');
    assert.equal(postConflict, undefined, 'Draft posts must be excluded from cannibalization check (FR-48)');
  });
});
