import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import cookieParser from 'cookie-parser';

process.env.NODE_ENV = 'test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const { default: adminRoutes } = await import('../routes/adminRoutes.js');
const { initCsrfToken } = await import('../middleware/csrfMiddleware.js');
const { i18nMiddleware } = await import('../middleware/i18nMiddleware.js');
const { default: userModel } = await import('../models/userModel.js');
const { default: mediaModel } = await import('../models/mediaModel.js');
const { default: storage } = await import('../config/storage.js');

const TEST_CSRF_TOKEN = 'a'.repeat(64);
const MOCK_USERS = new Map([
  [1, { id: 1, email: 'super@euodoo.test', name: 'Super Admin', role: 'superadmin' }],
  [2, { id: 2, email: 'admin@euodoo.test', name: 'Admin', role: 'admin' }],
  [3, { id: 3, email: 'editor@euodoo.test', name: 'Editor', role: 'editor' }]
]);

const DEFAULT_COUNTS = { all: 3, image: 1, video: 1, document: 0, youtube: 1 };

function buildTestApp() {
  const testApp = express();
  testApp.set('view engine', 'ejs');
  testApp.set('views', path.join(rootDir, 'views'));

  testApp.use(express.json());
  testApp.use(express.urlencoded({ extended: true }));
  testApp.use(cookieParser());
  testApp.use('/admin', (req, res, next) => {
    const rawUserId = req.headers['x-test-user-id'];
    req.session = rawUserId ? { userId: Number(rawUserId) } : {};
    next();
  });
  testApp.use(initCsrfToken);
  testApp.use(i18nMiddleware);
  testApp.use('/admin', adminRoutes);
  return testApp;
}

function findRouteIndex(router, method, routePath) {
  return router.stack.findIndex(
    (layer) => layer.route && layer.route.path === routePath && layer.route.methods?.[method]
  );
}

let server;
let baseUrl;

async function sendRequest(routePath, {
  method = 'POST',
  userId = 2,
  csrfCookie = TEST_CSRF_TOKEN,
  csrfHeader = TEST_CSRF_TOKEN,
  includeCsrfHeader = true,
  contentType = 'application/json',
  body = { ids: [] },
  extraHeaders = {}
} = {}) {
  const headers = {
    Accept: 'application/json',
    ...extraHeaders
  };
  if (userId) headers['x-test-user-id'] = String(userId);
  if (csrfCookie) headers.Cookie = `_csrf_token=${csrfCookie}`;
  if (includeCsrfHeader && csrfHeader) headers['X-CSRF-Token'] = csrfHeader;

  const init = { method, headers, redirect: 'manual' };
  if (method !== 'GET' && method !== 'HEAD') {
    if (contentType === 'application/json') {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    } else {
      headers['Content-Type'] = contentType;
      init.body = body;
    }
  }

  const res = await fetch(`${baseUrl}${routePath}`, init);
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, contentType: res.headers.get('content-type') || '' };
}

describe('Admin Media Library HTTP Router, RBAC, CSRF & Async JSON Tests (T-669)', () => {
  before(async () => {
    const testApp = buildTestApp();
    await new Promise((resolve) => {
      server = testApp.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('registers POST /media/bulk-delete before POST /media/:id/delete and enforces global CSRF for multipart', async (t) => {
    const bulkIdx = findRouteIndex(adminRoutes, 'post', '/media/bulk-delete');
    const singleDeleteIdx = findRouteIndex(adminRoutes, 'post', '/media/:id/delete');

    assert.ok(bulkIdx >= 0, 'POST /media/bulk-delete should exist in adminRoutes');
    assert.ok(singleDeleteIdx >= 0, 'POST /media/:id/delete should exist in adminRoutes');
    assert.ok(bulkIdx < singleDeleteIdx, 'POST /media/bulk-delete must be mounted before /media/:id/delete');

    t.mock.method(userModel, 'findById', async (id) => MOCK_USERS.get(id) || null);

    const multipartNoCsrf = await sendRequest('/admin/media/bulk-delete', {
      userId: 2,
      includeCsrfHeader: false,
      contentType: 'multipart/form-data; boundary=----euodoo-test',
      body: '------euodoo-test--\r\n'
    });
    assert.equal(multipartNoCsrf.status, 403, 'multipart POST /admin/media/bulk-delete must not bypass global CSRF');

    const jsonEmpty = await sendRequest('/admin/media/bulk-delete', {
      userId: 2,
      body: { ids: [] }
    });
    assert.equal(jsonEmpty.status, 400, 'Expected bulkDestroy 400 validation JSON, not /media/:id/delete redirect');
    assert.match(jsonEmpty.contentType, /application\/json/);
    assert.equal(jsonEmpty.json.success, false);
  });

  it('rejects unauthenticated requests (401) and invalid CSRF tokens (403) on bulk endpoints', async (t) => {
    t.mock.method(userModel, 'findById', async (id) => MOCK_USERS.get(id) || null);

    for (const endpoint of ['/admin/media/bulk-delete', '/admin/api/media/check-usage-batch']) {
      const noHeader = await sendRequest(endpoint, { includeCsrfHeader: false, body: { ids: [1] } });
      assert.equal(noHeader.status, 403, `Expected 403 without CSRF header on ${endpoint}`);

      const badHeader = await sendRequest(endpoint, { csrfHeader: 'invalid-csrf-token', body: { ids: [1] } });
      assert.equal(badHeader.status, 403, `Expected 403 with mismatched CSRF token on ${endpoint}`);

      const unauth = await sendRequest(endpoint, { userId: null, body: { ids: [1] } });
      assert.equal(unauth.status, 401, `Expected 401 without session on ${endpoint}`);
      assert.equal(unauth.json.success, false);
    }
  });

  it('enforces RBAC: editor gets 403 on bulk-delete while admin and superadmin are allowed', async (t) => {
    t.mock.method(userModel, 'findById', async (id) => MOCK_USERS.get(id) || null);
    t.mock.method(mediaModel, 'findByIds', async () => [
      { id: 10, filename: 'demo.webp', file_url: '/uploads/media/demo.webp', media_type: 'image' }
    ]);
    t.mock.method(mediaModel, 'checkUsageBatch', async () => new Map([[10, []]]));
    t.mock.method(mediaModel, 'deleteMany', async () => 1);
    t.mock.method(mediaModel, 'countByType', async () => ({ ...DEFAULT_COUNTS, all: 2, image: 0 }));
    const storageSpy = t.mock.method(storage, 'delete', async () => true);

    const editorRes = await sendRequest('/admin/media/bulk-delete', { userId: 3, body: { ids: [10] } });
    assert.equal(editorRes.status, 403);
    assert.equal(editorRes.json.success, false);
    assert.equal(storageSpy.mock.callCount(), 0);

    const adminRes = await sendRequest('/admin/media/bulk-delete', { userId: 2, body: { ids: [10] } });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.json.success, true);
    assert.equal(adminRes.json.deletedCount, 1);
    assert.deepEqual(adminRes.json.countsByType, { ...DEFAULT_COUNTS, all: 2, image: 0 });

    const superRes = await sendRequest('/admin/media/bulk-delete', { userId: 1, body: { ids: [10] } });
    assert.equal(superRes.status, 200);
    assert.equal(superRes.json.success, true);
    assert.equal(superRes.json.deletedCount, 1);
    assert.equal(storageSpy.mock.callCount(), 2);
  });

  it('allows editor, admin, and superadmin on POST /admin/api/media/check-usage-batch', async (t) => {
    t.mock.method(userModel, 'findById', async (id) => MOCK_USERS.get(id) || null);
    t.mock.method(mediaModel, 'findByIds', async () => [
      { id: 7, filename: 'used.webp', file_url: '/uploads/media/used.webp', media_type: 'image' },
      { id: 8, filename: 'safe.pdf', file_url: '/uploads/media/safe.pdf', media_type: 'document' }
    ]);
    t.mock.method(mediaModel, 'checkUsageBatch', async () => new Map([
      [7, [{ source: 'Banner', label: 'Hero' }]],
      [8, []]
    ]));

    for (const userId of [1, 2, 3]) {
      const res = await sendRequest('/admin/api/media/check-usage-batch', { userId, body: { ids: [7, 8] } });
      assert.equal(res.status, 200);
      assert.equal(res.json.success, true);
      assert.equal(res.json.inUseCount, 1);
      assert.equal(res.json.safeCount, 1);
      assert.deepEqual(res.json.safeIds, [8]);
    }
  });

  it('GET /admin/media returns async JSON with gridHtml, paginationHtml, perPage=25, and countsByType', async (t) => {
    const sampleMedia = [
      {
        id: 1,
        filename: 'produk-utama.webp',
        file_url: '/uploads/media/produk-utama.webp',
        media_type: 'image',
        file_size: 20480
      },
      {
        id: 2,
        filename: 'profil-perusahaan-yt',
        file_url: 'https://www.youtube.com/embed/abc123',
        media_type: 'youtube',
        file_size: 0
      }
    ];

    t.mock.method(userModel, 'findById', async (id) => MOCK_USERS.get(id) || null);
    t.mock.method(mediaModel, 'findAll', async () => sampleMedia);
    t.mock.method(mediaModel, 'count', async () => 30);
    t.mock.method(mediaModel, 'countByType', async () => DEFAULT_COUNTS);

    const adminRes = await sendRequest('/admin/media?type=all&page=1', {
      method: 'GET',
      userId: 2,
      includeCsrfHeader: false,
      extraHeaders: { 'X-Requested-With': 'fetch' }
    });

    assert.equal(adminRes.status, 200);
    assert.match(adminRes.contentType, /application\/json/);
    assert.equal(adminRes.json.success, true);
    assert.equal(adminRes.json.perPage, 25);
    assert.equal(adminRes.json.totalCount, 30);
    assert.equal(adminRes.json.totalPages, 2);
    assert.deepEqual(adminRes.json.countsByType, DEFAULT_COUNTS);
    assert.equal(typeof adminRes.json.gridHtml, 'string');
    assert.match(adminRes.json.gridHtml, /produk-utama\.webp/);
    assert.match(adminRes.json.gridHtml, /data-bulk-check|data-bulk-id="1"/);
    assert.equal(typeof adminRes.json.paginationHtml, 'string');
    assert.match(adminRes.json.paginationHtml, /id="mediaPaginationBar"/);
    assert.match(adminRes.json.paginationHtml, /data-per-page="25"/);

    const editorRes = await sendRequest('/admin/media', {
      method: 'GET',
      userId: 3,
      includeCsrfHeader: false,
      extraHeaders: { 'X-Requested-With': 'fetch' }
    });
    assert.equal(editorRes.status, 200);
    assert.equal(editorRes.json.gridHtml.includes('data-bulk-id='), false);
  });
});
