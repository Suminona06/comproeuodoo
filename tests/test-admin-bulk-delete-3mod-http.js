import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { APP_CONFIG } from '../config/constants.js';
import { execute, query, pool } from '../config/database.js';
import { getJwtSecret } from '../config/secrets.js';

const ENDPOINTS = [
  '/admin/inquiries/bulk-delete',
  '/admin/leads/bulk-delete',
  '/admin/banners/bulk-delete',
  '/admin/brands/bulk-delete'
];

let server;
let baseUrl;
let csrfToken;
let superadminCookie;
let adminCookie;
let editorCookie;

function signRoleCookie(role, id, email) {
  const token = jwt.sign({ id, email, role, name: `Test ${role}` }, getJwtSecret(), { expiresIn: '1h' });
  return `${APP_CONFIG.SESSION_COOKIE_NAME}=${token}`;
}

async function postBulk(
  endpoint,
  body,
  { cookie = adminCookie, csrf = csrfToken, headerCsrf = csrf, includeCsrfHeader = true } = {}
) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json'
  };
  const cookieParts = [];
  if (csrf) cookieParts.push(`_csrf_token=${csrf}`);
  if (cookie) cookieParts.push(cookie);
  if (cookieParts.length > 0) headers.Cookie = cookieParts.join('; ');
  if (includeCsrfHeader && headerCsrf) headers['X-CSRF-Token'] = headerCsrf;

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    redirect: 'manual'
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, contentType: res.headers.get('content-type') || '' };
}

describe('Admin Bulk Delete 3-Module HTTP Security & Integration Tests (T-485)', () => {
  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    const loginRes = await fetch(`${baseUrl}/admin/login`);
    assert.equal(loginRes.status, 200);
    const setCookies = loginRes.headers.getSetCookie();
    const csrfPair = setCookies.find((c) => c.startsWith('_csrf_token='));
    assert.ok(csrfPair, 'Expected _csrf_token cookie from /admin/login');
    csrfToken = csrfPair.split(';')[0].replace('_csrf_token=', '');

    superadminCookie = signRoleCookie('superadmin', 9100, 'test-superadmin@euodoo.local');
    adminCookie = signRoleCookie('admin', 9101, 'test-admin@euodoo.local');
    editorCookie = signRoleCookie('editor', 9102, 'test-editor@euodoo.local');
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  });

  it('rejects requests without valid CSRF token with 403', async () => {
    for (const endpoint of ENDPOINTS) {
      const noHeader = await postBulk(endpoint, { ids: [1] }, { includeCsrfHeader: false });
      assert.equal(noHeader.status, 403, `Expected 403 without CSRF header on ${endpoint}`);

      const badHeader = await postBulk(endpoint, { ids: [1] }, { headerCsrf: 'invalid-csrf-token' });
      assert.equal(badHeader.status, 403, `Expected 403 with mismatched CSRF token on ${endpoint}`);
    }
  });

  it('rejects unauthenticated requests with 401 JSON', async () => {
    for (const endpoint of ENDPOINTS) {
      const res = await postBulk(endpoint, { ids: [1] }, { cookie: '' });
      assert.equal(res.status, 401, `Expected 401 without session on ${endpoint}`);
      assert.equal(res.json.success, false);
    }
  });

  it('enforces RBAC: editor gets 403, while admin and superadmin reach bulkDestroy before /:id', async () => {
    for (const endpoint of ENDPOINTS) {
      const editorRes = await postBulk(endpoint, { ids: [1] }, { cookie: editorCookie });
      assert.equal(editorRes.status, 403, `Expected 403 for editor on ${endpoint}`);
      assert.equal(editorRes.json.success, false);

      const adminRes = await postBulk(endpoint, { ids: [] }, { cookie: adminCookie });
      assert.equal(adminRes.status, 400, `Expected 400 (not 302/:id) for admin on ${endpoint}`);
      assert.match(adminRes.contentType, /application\/json/);
      assert.equal(adminRes.json.success, false);

      const superRes = await postBulk(endpoint, { ids: [] }, { cookie: superadminCookie });
      assert.equal(superRes.status, 400, `Expected 400 (not 302/:id) for superadmin on ${endpoint}`);
      assert.match(superRes.contentType, /application\/json/);
      assert.equal(superRes.json.success, false);
    }
  });

  it('returns 400 for invalid payloads and 404 for nonexistent IDs across all endpoints', async () => {
    const overLimit = Array.from({ length: 101 }, (_, i) => i + 1);
    const badPayloads = [{ ids: [] }, { ids: ['abc'] }, { ids: [0, -5] }, { ids: overLimit }];

    for (const endpoint of ENDPOINTS) {
      for (const payload of badPayloads) {
        const res = await postBulk(endpoint, payload);
        assert.equal(res.status, 400, `Expected 400 on ${endpoint}`);
        assert.equal(res.json.success, false);
        assert.equal(typeof res.json.message, 'string');
      }

      const res404 = await postBulk(endpoint, { ids: [999999991] });
      assert.equal(res404.status, 404, `Expected 404 on ${endpoint}`);
      assert.equal(res404.json.success, false);
    }
  });

  it('rejects /admin/banners/bulk-delete with 409 when all active banners are selected', async () => {
    const activeRows = await query('SELECT id FROM banners WHERE is_active = 1');
    assert.ok(activeRows.length >= 1, 'Expected at least 1 active banner in database');

    const allActiveIds = activeRows.map((row) => row.id);
    const res = await postBulk('/admin/banners/bulk-delete', { ids: allActiveIds });
    assert.equal(res.status, 409);
    assert.equal(res.json.success, false);
    assert.match(res.json.message, /1 banner aktif/i);

    const stillActive = await query('SELECT id FROM banners WHERE is_active = 1');
    assert.equal(stillActive.length, activeRows.length, 'No active banners should be deleted on 409');
  });

  it('deletes dummy records cleanly across inquiries, leads alias, banners, and brands', async () => {
    const stamp = Date.now();
    let inqId1 = null;
    let inqId2 = null;
    let bannerId = null;
    let brandId = null;

    try {
      const inq1 = await execute(
        'INSERT INTO inquiries (type, name, company, email, phone, message, source, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ['inquiry', `TEST-INQ-1-${stamp}`, 'PT Test', `test1-${stamp}@euodoo.local`, '0812000001', 'Test msg', 'contact_form', 'baru']
      );
      inqId1 = inq1.insertId;

      const inq2 = await execute(
        'INSERT INTO inquiries (type, name, company, email, phone, message, source, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ['inquiry', `TEST-INQ-2-${stamp}`, 'PT Test', `test2-${stamp}@euodoo.local`, '0812000002', 'Test msg', 'contact_form', 'dibaca']
      );
      inqId2 = inq2.insertId;

      const bannerRes = await execute(
        'INSERT INTO banners (title_id, title_en, file_url, media_type, sort_order, is_active) VALUES (?, ?, ?, ?, 999, 0)',
        [`TEST-BANNER-${stamp}`, `TEST-BANNER-${stamp}`, '/images/hero-factory-precision.webp', 'image']
      );
      bannerId = bannerRes.insertId;

      const brandRes = await execute(
        'INSERT INTO brands (name, logo_url, description_id, description_en, sort_order, is_active) VALUES (?, ?, ?, ?, 999, 0)',
        [`TEST-BRAND-${stamp}`, '/images/hero-factory-precision.webp', 'Test desc', 'Test desc']
      );
      brandId = brandRes.insertId;

      const delInq = await postBulk('/admin/inquiries/bulk-delete', { ids: [inqId1, 999999992] });
      assert.equal(delInq.status, 200);
      assert.equal(delInq.json.success, true);
      assert.equal(delInq.json.deletedCount, 1);
      assert.equal(delInq.json.requestedCount, 2);
      assert.deepEqual(delInq.json.skippedIds, [999999992]);
      assert.equal(typeof delInq.json.stats?.total, 'number');
      inqId1 = null;

      const delLead = await postBulk('/admin/leads/bulk-delete', { ids: [inqId2] }, { cookie: superadminCookie });
      assert.equal(delLead.status, 200);
      assert.equal(delLead.json.success, true);
      assert.equal(delLead.json.deletedCount, 1);
      inqId2 = null;

      const delBanner = await postBulk('/admin/banners/bulk-delete', { ids: [bannerId] });
      assert.equal(delBanner.status, 200);
      assert.equal(delBanner.json.success, true);
      assert.equal(delBanner.json.deletedCount, 1);
      assert.deepEqual(delBanner.json.skippedIds, []);
      bannerId = null;

      const delBrand = await postBulk('/admin/brands/bulk-delete', { ids: [brandId] });
      assert.equal(delBrand.status, 200);
      assert.equal(delBrand.json.success, true);
      assert.equal(delBrand.json.deletedCount, 1);
      assert.deepEqual(delBrand.json.skippedIds, []);
      brandId = null;
    } finally {
      if (inqId1) await execute('DELETE FROM inquiries WHERE id = ?', [inqId1]);
      if (inqId2) await execute('DELETE FROM inquiries WHERE id = ?', [inqId2]);
      if (bannerId) await execute('DELETE FROM banners WHERE id = ?', [bannerId]);
      if (brandId) await execute('DELETE FROM brands WHERE id = ?', [brandId]);
    }
  });
});
