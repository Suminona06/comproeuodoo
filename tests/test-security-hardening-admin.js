import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import { DomUtils, parseDocument } from 'htmlparser2';
import ejs from 'ejs';
import sharp from 'sharp';

process.env.NODE_ENV = 'test';

const { default: app } = await import('../app.js');
const { pool, query } = await import('../config/database.js');
const { APP_CONFIG } = await import('../config/constants.js');
const { closeSessionStore } = await import('../config/session.js');
const { default: storage } = await import('../config/storage.js');
const { default: userModel } = await import('../models/userModel.js');
const { default: sessionModel } = await import('../models/sessionModel.js');
const { default: mediaModel } = await import('../models/mediaModel.js');
const { generateFaviconSet } = await import('../middleware/uploadMiddleware.js');
const { default: authController } = await import('../controllers/admin/authController.js');
const { default: postController } = await import('../controllers/admin/postController.js');
const { default: productController } = await import('../controllers/admin/productController.js');
const {
  createAdminPost,
  updateAdminPost,
  deleteAdminPost,
  bulkDeleteAdminPosts
} = await import('../services/postService.js');
const {
  createAdminProduct,
  updateAdminProduct,
  deleteAdminProduct,
  bulkDeleteAdminProducts
} = await import('../services/productCrudService.js');
const { applyLogoUpdates, applyFaviconUpdates } = await import('../services/settingMediaService.js');
const { SettingValidationError } = await import('../services/settingFooterService.js');

const ROOT_DIR = process.cwd();
const INITIAL_PASSWORD = 'SecHardPass!2026';
const UPDATED_PASSWORD = 'SecHardPassNew!2026';

let server;
let baseUrl;
const createdUserIds = [];

function getSetCookies(res) {
  return typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
}

function mergeCookies(res, jar = new Map()) {
  for (const raw of getSetCookies(res)) {
    const [pair] = raw.split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx > 0) {
      jar.set(pair.slice(0, eqIdx).trim(), pair.slice(eqIdx + 1).trim());
    }
  }
  return jar;
}

function cookieHeader(jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

async function createTempUser(role, label) {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const email = `sec-${label}-${suffix}@euodoo.local`;
  const passwordHash = await bcrypt.hash(INITIAL_PASSWORD, 10);
  const id = await userModel.create({
    name: `Security ${label} ${suffix}`,
    email,
    password_hash: passwordHash,
    role
  });
  createdUserIds.push(id);
  return { id, email, password: INITIAL_PASSWORD, role };
}

async function loginViaHttp(email, password) {
  const jar = new Map();
  const loginPageRes = await fetch(`${baseUrl}/admin/login`);
  assert.equal(loginPageRes.status, 200);
  mergeCookies(loginPageRes, jar);

  const csrfToken = jar.get('_csrf_token') || '';
  assert.ok(csrfToken, 'Expected CSRF cookie from /admin/login');

  const body = new URLSearchParams({ email, password, _csrf: csrfToken }).toString();
  const res = await fetch(`${baseUrl}/admin/login`, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: cookieHeader(jar)
    },
    body
  });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/admin/dashboard');
  mergeCookies(res, jar);

  const sessionCookie = jar.get(APP_CONFIG.SESSION_COOKIE_NAME) || '';
  assert.ok(sessionCookie, 'Expected euodoo_session cookie after login');
  return { jar, csrfToken, sessionCookie, cookie: cookieHeader(jar) };
}

async function assertSessionRejected(cookieStr) {
  const htmlRes = await fetch(`${baseUrl}/admin/dashboard`, {
    redirect: 'manual',
    headers: { Cookie: cookieStr }
  });
  assert.equal(htmlRes.status, 302);
  assert.equal(htmlRes.headers.get('location'), '/admin/login');

  const apiRes = await fetch(`${baseUrl}/admin/api/media`, {
    headers: { Cookie: cookieStr, Accept: 'application/json' }
  });
  assert.equal(apiRes.status, 401);
}

async function assertSessionAccepted(cookieStr) {
  const res = await fetch(`${baseUrl}/admin/dashboard`, {
    redirect: 'manual',
    headers: { Cookie: cookieStr }
  });
  assert.equal(res.status, 200);
}

function runAdminJsInVm(isEnglish = false) {
  const adminJs = fs.readFileSync(path.join(ROOT_DIR, 'public/js/admin.js'), 'utf8');
  const swalCalls = [];
  const toastNodes = new Map();

  function createFakeElement(tag) {
    return {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      children: [],
      attributes: {},
      classList: {
        items: new Set(),
        add(...cls) { cls.forEach((c) => this.items.add(c)); },
        remove(...cls) { cls.forEach((c) => this.items.delete(c)); },
        contains(c) { return this.items.has(c); }
      },
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k] ?? null; },
      appendChild(child) { this.children.push(child); return child; },
      replaceChildren(...nodes) { this.children = nodes; }
    };
  }

  const fakeDoc = {
    documentElement: { lang: isEnglish ? 'en' : 'id' },
    readyState: 'complete',
    body: createFakeElement('body'),
    getElementById(id) { return toastNodes.get(id) || null; },
    createElement(tag) {
      const el = createFakeElement(tag);
      Object.defineProperty(el, 'id', {
        get() { return el._id || ''; },
        set(val) { el._id = val; toastNodes.set(val, el); }
      });
      return el;
    },
    createElementNS(_ns, tag) { return createFakeElement(tag); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {}
  };

  const fakeWin = {
    location: { search: '', pathname: '/admin/dashboard', hash: '', origin: 'http://127.0.0.1' },
    history: { replaceState() {} },
    fetch: async () => ({ ok: true })
  };

  const sandbox = {
    window: fakeWin,
    document: fakeDoc,
    Swal: {
      fire(config) {
        swalCalls.push(config);
        return Promise.resolve({ isConfirmed: true });
      }
    },
    URL,
    URLSearchParams,
    Headers,
    setTimeout,
    clearTimeout,
    console
  };
  fakeWin.window = fakeWin;
  vm.runInNewContext(adminJs, sandbox, { filename: 'public/js/admin.js' });
  return { win: fakeWin, doc: fakeDoc, swalCalls };
}

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  for (const uid of createdUserIds) {
    await sessionModel.deleteByUserId(uid).catch(() => {});
    await userModel.delete(uid).catch(() => {});
  }
  if (server) {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
  await closeSessionStore();
  await pool.end();
});

describe('Security Hardening Unit & Integration Suite (T-574)', () => {
  describe('1. MySQL Session Lifecycle & Revocation (1b & 2a)', () => {
    it('1a. login rotates sessionID (regenerate), binds user_id in sessions, and public / does not touch sessions', async () => {
      const beforeRows = await query('SELECT COUNT(*) AS total FROM sessions');
      const publicRes = await fetch(`${baseUrl}/`);
      assert.equal(publicRes.status, 200);
      const pubCookies = getSetCookies(publicRes);
      assert.equal(
        pubCookies.some((c) => c.startsWith(`${APP_CONFIG.SESSION_COOKIE_NAME}=`)),
        false,
        'Public homepage must not emit euodoo_session cookie'
      );
      const afterPublicRows = await query('SELECT COUNT(*) AS total FROM sessions');
      assert.equal(afterPublicRows[0].total, beforeRows[0].total);

      const user = await createTempUser('admin', 'login');
      await loginViaHttp(user.email, user.password);
      const sessionCount = await sessionModel.countByUserId(user.id);
      assert.equal(sessionCount, 1);

      let regenerated = false;
      let boundSessionId = null;
      const origBind = sessionModel.bindSessionUser;
      sessionModel.bindSessionUser = async (sid, uid) => {
        boundSessionId = { sid, uid };
        return true;
      };
      try {
        const mockReq = {
          body: { email: user.email, password: user.password },
          sessionID: 'old-unauth-sid',
          session: {
            regenerate(cb) {
              regenerated = true;
              mockReq.sessionID = 'fresh-auth-sid';
              cb(null);
            },
            save(cb) { cb(null); }
          }
        };
        let redirected = null;
        await authController.login(mockReq, { redirect(url) { redirected = url; } });
        assert.equal(regenerated, true);
        assert.equal(redirected, '/admin/dashboard');
        assert.deepEqual(boundSessionId, { sid: 'fresh-auth-sid', uid: user.id });
      } finally {
        sessionModel.bindSessionUser = origBind;
      }
    });

    it('1b. logout destroys MySQL session, sends compliant clearCookie attributes, and rejects copied cookie', async () => {
      const user = await createTempUser('admin', 'logout');
      const auth = await loginViaHttp(user.email, user.password);
      const copiedCookie = auth.cookie;

      await assertSessionAccepted(copiedCookie);

      const logoutRes = await fetch(`${baseUrl}/admin/logout`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: copiedCookie
        },
        body: new URLSearchParams({ _csrf: auth.csrfToken }).toString()
      });
      assert.equal(logoutRes.status, 302);
      assert.equal(logoutRes.headers.get('location'), '/admin/login');

      const clearHeader = getSetCookies(logoutRes).find((c) => c.startsWith(`${APP_CONFIG.SESSION_COOKIE_NAME}=`));
      assert.ok(clearHeader, 'Expected Set-Cookie clearing euodoo_session on logout');
      assert.match(clearHeader, /Path=\//i);
      assert.match(clearHeader, /HttpOnly/i);
      assert.match(clearHeader, /SameSite=Lax/i);

      assert.equal(await sessionModel.countByUserId(user.id), 0);
      await assertSessionRejected(copiedCookie);
    });

    it('1c. change-password keeps active browser with rotated sessionID while revoking old & second-device cookies', async () => {
      const user = await createTempUser('admin', 'chpwd');
      const browserA = await loginViaHttp(user.email, user.password);
      const browserB = await loginViaHttp(user.email, user.password);
      assert.equal(await sessionModel.countByUserId(user.id), 2);

      const oldCookieA = browserA.cookie;
      const body = new URLSearchParams({
        current_password: INITIAL_PASSWORD,
        new_password: UPDATED_PASSWORD,
        confirm_password: UPDATED_PASSWORD,
        _csrf: browserA.csrfToken
      }).toString();

      const chpwdRes = await fetch(`${baseUrl}/admin/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: browserA.cookie
        },
        body
      });
      assert.equal(chpwdRes.status, 200);
      const chpwdHtml = await chpwdRes.text();
      assert.ok(chpwdHtml.includes('Kata sandi berhasil diperbarui dengan aman.'));

      const rotatedJar = new Map(browserA.jar);
      mergeCookies(chpwdRes, rotatedJar);
      const newSessionCookie = rotatedJar.get(APP_CONFIG.SESSION_COOKIE_NAME);
      assert.ok(newSessionCookie, 'Expected rotated euodoo_session cookie on change-password');
      assert.notEqual(newSessionCookie, browserA.sessionCookie, 'Session ID must rotate after change-password');

      await assertSessionAccepted(cookieHeader(rotatedJar));
      await assertSessionRejected(oldCookieA);
      await assertSessionRejected(browserB.cookie);
      assert.equal(await sessionModel.countByUserId(user.id), 1);
    });

    it('1d. superadmin role/password update and user deletion immediately revoke target user MySQL sessions', async () => {
      const superUser = await createTempUser('superadmin', 'supermgr');
      const targetUser = await createTempUser('admin', 'target');

      const superAuth = await loginViaHttp(superUser.email, superUser.password);
      const targetAuth = await loginViaHttp(targetUser.email, targetUser.password);
      assert.equal(await sessionModel.countByUserId(targetUser.id), 1);

      const updateRes = await fetch(`${baseUrl}/admin/users/${targetUser.id}`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: superAuth.cookie
        },
        body: new URLSearchParams({
          name: 'Target Demoted',
          email: targetUser.email,
          role: 'editor',
          new_password: '',
          _csrf: superAuth.csrfToken
        }).toString()
      });
      assert.equal(updateRes.status, 302);
      assert.equal(await sessionModel.countByUserId(targetUser.id), 0);
      await assertSessionRejected(targetAuth.cookie);

      const targetAuth2 = await loginViaHttp(targetUser.email, targetUser.password);
      assert.equal(await sessionModel.countByUserId(targetUser.id), 1);

      const deleteRes = await fetch(`${baseUrl}/admin/users/${targetUser.id}/delete`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: superAuth.cookie
        },
        body: new URLSearchParams({ _csrf: superAuth.csrfToken }).toString()
      });
      assert.equal(deleteRes.status, 302);
      assert.equal(await sessionModel.countByUserId(targetUser.id), 0);
      await assertSessionRejected(targetAuth2.cookie);
    });

    it('1e. GET /admin/logout returns 404 without terminating active session', async () => {
      const guestLogoutRes = await fetch(`${baseUrl}/admin/logout`, { redirect: 'manual' });
      assert.equal(guestLogoutRes.status, 404);

      const user = await createTempUser('admin', 'getlogout');
      const auth = await loginViaHttp(user.email, user.password);

      const authGetLogoutRes = await fetch(`${baseUrl}/admin/logout`, {
        redirect: 'manual',
        headers: { Cookie: auth.cookie }
      });
      assert.equal(authGetLogoutRes.status, 404);
      await assertSessionAccepted(auth.cookie);
      assert.equal(await sessionModel.countByUserId(user.id), 1);
    });

    it('1f. userModel.recordFailedAttempt increments atomically under 5 concurrent attempts', async () => {
      const user = await createTempUser('admin', 'atomiclock');
      const results = await Promise.all(
        Array.from({ length: 5 }, () => userModel.recordFailedAttempt(user.id))
      );
      const fresh = await userModel.findById(user.id);
      assert.equal(fresh.failed_attempts, 5);
      assert.ok(fresh.locked_until, 'Expected locked_until to be populated on 5th failed attempt');
      assert.equal(userModel.isAccountLocked(fresh), true);
      assert.equal(results.some((r) => r.isLocked && r.attemptsLeft === 0), true);
    });

    it('1g. /admin/* avoids duplicate userModel.findById queries while preserving login redirect and 404 security headers', async () => {
      const user = await createTempUser('admin', 'singlequery');
      const auth = await loginViaHttp(user.email, user.password);

      const origFindById = userModel.findById;
      let findByIdCalls = 0;
      userModel.findById = async (...args) => {
        findByIdCalls += 1;
        return origFindById.apply(userModel, args);
      };

      try {
        findByIdCalls = 0;
        const dashRes = await fetch(`${baseUrl}/admin/dashboard`, {
          redirect: 'manual',
          headers: { Cookie: auth.cookie }
        });
        assert.equal(dashRes.status, 200);
        assert.equal(findByIdCalls, 1, 'GET /admin/dashboard must query userModel.findById once');

        findByIdCalls = 0;
        const loginGetRes = await fetch(`${baseUrl}/admin/login`, {
          redirect: 'manual',
          headers: { Cookie: auth.cookie }
        });
        assert.equal(loginGetRes.status, 302);
        assert.equal(loginGetRes.headers.get('location'), '/admin/dashboard');
        assert.equal(findByIdCalls, 1, 'GET /admin/login with valid session must query userModel.findById once');

        findByIdCalls = 0;
        const loginPostRes = await fetch(`${baseUrl}/admin/login`, {
          method: 'POST',
          redirect: 'manual',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Cookie: auth.cookie
          },
          body: new URLSearchParams({
            email: user.email,
            password: user.password,
            _csrf: auth.csrfToken
          }).toString()
        });
        assert.equal(loginPostRes.status, 302);
        assert.equal(loginPostRes.headers.get('location'), '/admin/dashboard');
        assert.equal(findByIdCalls, 0, 'POST /admin/login must not trigger auth userModel.findById');

        findByIdCalls = 0;
        const notFoundRes = await fetch(`${baseUrl}/admin/halaman-tidak-ada`, {
          redirect: 'manual',
          headers: { Cookie: auth.cookie }
        });
        assert.equal(notFoundRes.status, 404);
        assert.equal(findByIdCalls, 0, 'GET /admin/halaman-tidak-ada must not trigger auth userModel.findById');
        assert.equal(notFoundRes.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive, nosnippet');
        assert.equal(notFoundRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate, private');
      } finally {
        userModel.findById = origFindById;
      }
    });
  });

  describe('2. Path Traversal Delete & Orphan Media Library Protection (3a)', () => {
    it('2a. LocalStorageDriver.delete blocks traversal paths without deleting project files', async () => {
      assert.equal(await storage.delete('../../.env'), false);
      assert.equal(await storage.delete('/uploads/../../package.json'), false);
      assert.equal(await storage.delete('/uploads/media/test\0.webp'), false);
      assert.equal(fs.existsSync(path.join(ROOT_DIR, 'package.json')), true);
    });

    it('2b. postService & postController reject invalid image_url (400) and protect Media Library assets', async () => {
      const mockCats = { async findAll() { return []; } };
      const invalidCreate = await createAdminPost(
        { title_id: 'Artikel Traversal', image_url: '../../.env' },
        null,
        {
          postModel: { async isSlugTaken() { return false; } },
          postCategoryModel: mockCats
        }
      );
      assert.equal(invalidCreate.status, 'validation_error');

      const invalidUpdate = await updateAdminPost(
        1,
        { title_id: 'Artikel Update', image_url: 'javascript:alert(1)' },
        null,
        {
          postModel: { async findById() { return { id: 1, title_id: 'Old', slug: 'old', status: 'draft' }; }, async isSlugTaken() { return false; } },
          postCategoryModel: mockCats
        }
      );
      assert.equal(invalidUpdate.status, 'validation_error');

      let renderedStatus = null;
      await postController.store(
        { body: { title_id: 'Artikel HTTP 400', image_url: '../../.env' }, file: null },
        {
          locals: { csrfToken: 't' },
          status(code) { renderedStatus = code; return this; },
          render() { return this; },
          redirect() { return this; }
        }
      );
      assert.equal(renderedStatus, 400);

      const deletedUrls = [];
      const mockStorage = { async delete(u) { deletedUrls.push(u); return true; } };
      const sharedUrl = '/uploads/media/shared-post.webp';
      const orphanUrl = '/uploads/posts/orphan-post.webp';

      await updateAdminPost(
        2,
        { title_id: 'Ganti Cover', image_url: '/uploads/posts/new.webp' },
        null,
        {
          postModel: {
            async findById() { return { id: 2, title_id: 'Old', slug: 'old-2', status: 'draft', image_url: sharedUrl }; },
            async isSlugTaken() { return false; },
            async update() { return true; }
          },
          postCategoryModel: mockCats,
          slugRedirectModel: { async createRedirect() {} },
          mediaModel: { async isRegisteredByUrl(u) { return u === sharedUrl; }, async checkUsage() { return []; } },
          storage: mockStorage,
          invalidateSitemapCache() {}
        }
      );
      assert.deepEqual(deletedUrls, []);

      await deleteAdminPost(3, {
        postModel: {
          async findById() { return { id: 3, image_url: sharedUrl }; },
          async delete() { return true; }
        },
        slugRedirectModel: { async deleteByEntity() {} },
        mediaModel: { async isRegisteredByUrl() { return true; }, async checkUsage() { return [{ source: 'Banner' }]; } },
        storage: mockStorage,
        invalidateSitemapCache() {}
      });
      assert.deepEqual(deletedUrls, []);

      await bulkDeleteAdminPosts(
        { ids: [4, 5] },
        {
          postModel: {
            async findByIds() { return [{ id: 4, image_url: sharedUrl }, { id: 5, image_url: orphanUrl }]; },
            async deleteMany() { return 2; }
          },
          slugRedirectModel: { async deleteByEntityIds() {} },
          mediaModel: { async isRegisteredByUrl(u) { return u === sharedUrl; }, async checkUsage() { return []; } },
          storage: mockStorage,
          invalidateSitemapCache() {}
        }
      );
      assert.deepEqual(deletedUrls, [orphanUrl]);
    });

    it('2c. productCrudService & productController reject invalid image_url (400) and protect Media Library assets', async () => {
      const invalidCreate = await createAdminProduct(
        { name_id: 'Produk Traversal', image_url: '../../.env' },
        null,
        { productModel: { async create() { throw new Error('Should not reach create'); } } }
      );
      assert.equal(invalidCreate.status, 'validation_error');

      const invalidUpdate = await updateAdminProduct(
        10,
        { name_id: 'Produk Update', image_url: '/etc/passwd' },
        null,
        { productModel: { async findById() { return { id: 10, name_id: 'Old', image_url: '/uploads/products/a.webp' }; } } }
      );
      assert.equal(invalidUpdate.status, 'validation_error');

      let renderedStatus = null;
      await productController.store(
        { body: { name_id: 'Produk HTTP 400', image_url: '../../.env' }, file: null },
        {
          locals: { csrfToken: 't' },
          status(code) { renderedStatus = code; return this; },
          render() { return this; },
          redirect() { return this; }
        }
      );
      assert.equal(renderedStatus, 400);

      const deletedUrls = [];
      const mockStorage = { async delete(u) { deletedUrls.push(u); return true; } };
      const sharedUrl = '/uploads/media/shared-prod.webp';
      const orphanUrl = '/uploads/products/orphan-prod.webp';

      await updateAdminProduct(
        11,
        { name_id: 'Produk Aman', image_url: '/uploads/products/next.webp' },
        null,
        {
          productModel: {
            async findById() { return { id: 11, name_id: 'Produk Aman', image_url: sharedUrl }; },
            async isSlugTaken() { return false; },
            async update() { return true; }
          },
          mediaModel: { async isRegisteredByUrl(u) { return u === sharedUrl; }, async checkUsage() { return []; } },
          storage: mockStorage,
          invalidateSitemapCache() {}
        }
      );
      assert.deepEqual(deletedUrls, []);

      await deleteAdminProduct(12, {
        productModel: {
          async findById() { return { id: 12, image_url: sharedUrl }; },
          async delete() { return true; }
        },
        mediaModel: { async isRegisteredByUrl() { return true; }, async checkUsage() { return []; } },
        storage: mockStorage,
        invalidateSitemapCache() {}
      });
      assert.deepEqual(deletedUrls, []);

      await bulkDeleteAdminProducts(
        { ids: [13, 14] },
        {
          productModel: {
            async findByIds() { return [{ id: 13, image_url: sharedUrl }, { id: 14, image_url: orphanUrl }]; },
            async deleteMany() { return 2; }
          },
          mediaModel: { async isRegisteredByUrl(u) { return u === sharedUrl; }, async checkUsage() { return []; } },
          storage: mockStorage,
          invalidateSitemapCache() {}
        }
      );
      assert.deepEqual(deletedUrls, [orphanUrl]);
    });
  });

  describe('3. Path Traversal Read Favicon & Settings Validation (3a)', () => {
    it('3a. generateFaviconSet fails closed on traversal/system paths without reading disk', async () => {
      await assert.rejects(() => generateFaviconSet('../../.env'), /tidak valid/i);
      await assert.rejects(() => generateFaviconSet('/etc/passwd'), /tidak valid/i);
    });

    it('3b. settingMediaService rejects invalid logo/favicon paths and avoids persisting raw path on Sharp failure', async () => {
      await assert.rejects(
        () => applyLogoUpdates({}, { site_logo_header: '../../.env' }, {}),
        SettingValidationError
      );
      await assert.rejects(
        () => applyLogoUpdates({}, { site_logo_footer: 'javascript:alert(1)' }, {}),
        SettingValidationError
      );
      await assert.rejects(
        () => applyFaviconUpdates({}, { site_favicon: '/etc/passwd' }, {}, { settingModel: { async getAll() { return {}; } } }),
        SettingValidationError
      );

      const updates = {};
      await assert.rejects(
        () => applyFaviconUpdates(
          updates,
          { site_favicon: '/uploads/settings/source.png' },
          {},
          {
            settingModel: { async getAll() { return {}; } },
            generateFaviconSet: async () => { throw new Error('Sharp failed'); }
          }
        ),
        SettingValidationError
      );
      assert.equal(Object.hasOwn(updates, 'site_favicon'), false);
      assert.equal(Object.hasOwn(updates, 'site_favicon_source'), false);
    });
  });

  describe('4. .htaccess & CloudLinux Passenger Preservation (4a)', () => {
    it('4a. .htaccess enforces Options -Indexes, AutoSSL exemption, and 404 blocking before -f/-d', () => {
      const htaccess = fs.readFileSync(path.join(ROOT_DIR, '.htaccess'), 'utf8');
      assert.ok(htaccess.includes('Options -Indexes'));
      assert.match(htaccess, /RewriteRule \^\\\.well-known\/acme-challenge\/ - \[L\]/);
      assert.match(htaccess, /RewriteCond %\{REQUEST_URI\} !\^\/\\\.well-known\/acme-challenge\//);
      assert.match(htaccess, /RewriteRule \(\^\|\/\)\\\. - \[R=404,L\]/);

      const blockDirsMatch = htaccess.match(/RewriteRule \^(\([^)]+\))\(\/\|\$\) - \[R=404,L,NC\]/);
      const blockFilesMatch = htaccess.match(/RewriteRule \^(\(.+\)\$) - \[R=404,L,NC\]/);
      assert.ok(blockDirsMatch, 'Missing backend directory block RewriteRule');
      assert.ok(blockFilesMatch, 'Missing sensitive file block RewriteRule');

      const dotRuleIdx = htaccess.indexOf('RewriteRule (^|/)\\. - [R=404,L]');
      const staticServeIdx = htaccess.indexOf('RewriteCond %{REQUEST_FILENAME} -f [OR]');
      assert.ok(dotRuleIdx > -1 && staticServeIdx > dotRuleIdx, 'Blocking rules must precede -f/-d static rule');

      const dirRegex = new RegExp(`^${blockDirsMatch[1]}(/|$)`, 'i');
      const fileRegex = new RegExp(`^${blockFilesMatch[1]}`, 'i');
      const dotRegex = /(^|\/)\./;
      const autoSslRegex = /^\.well-known\/acme-challenge\//;

      const blockedPaths = ['.env', '.git/config', 'package.json', 'config/database.js', 'database/seeds/snapshot.json', 'server.js', 'validators/authUserSchemas.js'];
      for (const rel of blockedPaths) {
        const isBlocked = (!autoSslRegex.test(rel) && dotRegex.test(rel)) || dirRegex.test(rel) || fileRegex.test(rel);
        assert.equal(isBlocked, true, `Expected .htaccess rules to block /${rel} with 404`);
      }

      const acmePath = '.well-known/acme-challenge/token-123';
      assert.equal(autoSslRegex.test(acmePath), true);

      const deployYml = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/deploy.yml'), 'utf8');
      assert.ok(deployYml.includes('CLOUDLINUX PASSENGER CONFIGURATION BEGIN'));
      assert.ok(deployYml.includes('CLOUDLINUX PASSENGER CONFIGURATION END'));
    });
  });

  describe('5. Anti-XSS Admin Dialogs, Toast, & size-table.ejs (5a)', () => {
    it('5a. size-table.ejs escapes single quotes and HTML payloads without attribute breakout', () => {
      const tpl = fs.readFileSync(path.join(ROOT_DIR, 'views/admin/products/partials/size-table.ejs'), 'utf8');
      const payloadTable = {
        columns: [{ id: 'col_1', label: "Ukuran 'XL'\"><img src=x onerror=alert(1)>" }],
        rows: [{ col_1: "30' x 40\"><img src=x onerror=alert(1)>" }]
      };
      const html = ejs.render(tpl, {
        product: { id: 99, size_table: payloadTable },
        productsList: [],
        t: (key) => key
      });

      assert.equal(html.includes('<img src=x'), false, 'Rendered HTML must not contain unescaped <img>');
      const doc = parseDocument(html);
      const editorEl = DomUtils.getElementById('dynamicSizeEditor', doc.children, true);
      const rawAttr = editorEl?.attribs?.['data-initial'];
      assert.ok(rawAttr, 'Missing data-initial attribute on #dynamicSizeEditor');
      assert.deepEqual(JSON.parse(rawAttr), payloadTable);
    });

    it('5b. showAdminAlert/showAdminConfirm use text: by default, media-picker opts in safely, and toast avoids innerHTML/hex', async () => {
      const { win, doc, swalCalls } = runAdminJsInVm(false);
      await win.showAdminAlert('Peringatan', '<img src=x onerror=alert(1)>', 'warning');
      assert.equal(swalCalls[0].text, '<img src=x onerror=alert(1)>');
      assert.equal(swalCalls[0].html, undefined);
      assert.match(swalCalls[0].customClass.htmlContainer, /\badm-swal-preline\b/);

      await win.showAdminConfirm({ title: 'Hapus', text: "Baris 1\nBaris 2 <script>alert(1)</script>" });
      assert.equal(swalCalls[1].text, "Baris 1\nBaris 2 <script>alert(1)</script>");
      assert.equal(swalCalls[1].html, undefined);
      assert.match(swalCalls[1].customClass.htmlContainer, /\badm-swal-preline\b/);

      await win.showAdminConfirm({ title: 'Trusted', text: '<ul><li>OK</li></ul>', isTrustedHtml: true });
      assert.equal(swalCalls[2].html, '<ul><li>OK</li></ul>');
      assert.equal(swalCalls[2].text, undefined);
      assert.equal(swalCalls[2].customClass.htmlContainer.includes('adm-swal-preline'), false);

      win.showToast('Disimpan <script>alert(1)</script>');
      const toastEl = doc.getElementById('adminToast');
      assert.ok(toastEl);
      assert.equal(toastEl.children.length, 2);
      assert.equal(toastEl.children[0].tagName, 'SVG');
      assert.equal(toastEl.children[0].getAttribute('class'), 'adm-toast-icon');
      assert.equal(toastEl.children[0].getAttribute('stroke'), 'currentColor');
      assert.equal(toastEl.children[1].tagName, 'SPAN');
      assert.equal(toastEl.children[1].textContent, 'Disimpan <script>alert(1)</script>');

      const adminJsSrc = fs.readFileSync(path.join(ROOT_DIR, 'public/js/admin.js'), 'utf8');
      assert.equal(adminJsSrc.includes('toast.innerHTML'), false);
      assert.equal(/showAdminToast[\s\S]{0,600}#[0-9a-fA-F]{3,6}/.test(adminJsSrc), false);

      const mediaPickerSrc = fs.readFileSync(path.join(ROOT_DIR, 'public/js/media-picker.js'), 'utf8');
      assert.match(mediaPickerSrc, /isTrustedHtml:\s*true/);
      assert.match(mediaPickerSrc, /escapeHtml\(u\.source\)/);
      assert.match(mediaPickerSrc, /escapeHtml\(u\.label\)/);
    });
  });

  describe('6. CSRF Hardening & Multipart Upload Verification (T-588 / T-589)', () => {
    const listEuodooTempFiles = () => new Set(
      fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('euodoo-tmp-'))
    );

    async function buildTinyPngBuffer() {
      return await sharp({
        create: { width: 4, height: 4, channels: 4, background: { r: 0, g: 117, b: 90, alpha: 1 } }
      }).png().toBuffer();
    }

    it('6a. rejects ?_csrf= query parameter on login, logout, multipart upload (with temp cleanup), and fake multipart routes', async () => {
      const user = await createTempUser('superadmin', 'csrfquery');
      const auth = await loginViaHttp(user.email, user.password);

      const loginQueryRes = await fetch(`${baseUrl}/admin/login?_csrf=${encodeURIComponent(auth.csrfToken)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: auth.cookie
        },
        body: new URLSearchParams({ email: user.email, password: user.password }).toString()
      });
      assert.equal(loginQueryRes.status, 403);

      const logoutQueryRes = await fetch(`${baseUrl}/admin/logout?_csrf=${encodeURIComponent(auth.csrfToken)}`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: auth.cookie
        },
        body: ''
      });
      assert.equal(logoutQueryRes.status, 403);
      await assertSessionAccepted(auth.cookie);

      const pngBuffer = await buildTinyPngBuffer();
      const beforeTmp = listEuodooTempFiles();
      const form = new FormData();
      form.append('file', new Blob([pngBuffer], { type: 'image/png' }), 'csrf-query-reject.png');

      const uploadQueryRes = await fetch(`${baseUrl}/admin/api/media/upload?_csrf=${encodeURIComponent(auth.csrfToken)}`, {
        method: 'POST',
        headers: {
          Cookie: auth.cookie,
          Accept: 'application/json'
        },
        body: form
      });
      assert.equal(uploadQueryRes.status, 403);
      const uploadQueryJson = await uploadQueryRes.json();
      assert.equal(uploadQueryJson.success, false);

      const afterTmp = listEuodooTempFiles();
      const leakedFiles = [...afterTmp].filter((name) => !beforeTmp.has(name));
      assert.deepEqual(leakedFiles, [], 'Rejected multipart upload must clean up euodoo-tmp-* files');

      const fakeMultipartRes = await fetch(`${baseUrl}/admin/users`, {
        method: 'POST',
        headers: {
          Cookie: auth.cookie,
          Accept: 'application/json',
          'Content-Type': 'multipart/form-data; boundary=----FakeMultipartBoundary'
        },
        body: '------FakeMultipartBoundary--\r\n'
      });
      assert.equal(fakeMultipartRes.status, 403);
    });

    it('6b. accepts multipart upload when CSRF token is sent in body _csrf or X-CSRF-Token header', async () => {
      const user = await createTempUser('admin', 'csrfmulti');
      const auth = await loginViaHttp(user.email, user.password);
      const pngBuffer = await buildTinyPngBuffer();
      const createdMedia = [];

      try {
        const bodyForm = new FormData();
        bodyForm.append('file', new Blob([pngBuffer], { type: 'image/png' }), 'csrf-body-ok.png');
        bodyForm.append('_csrf', auth.csrfToken);

        const bodyRes = await fetch(`${baseUrl}/admin/api/media/upload`, {
          method: 'POST',
          headers: {
            Cookie: auth.cookie,
            Accept: 'application/json'
          },
          body: bodyForm
        });
        assert.equal(bodyRes.status, 200);
        const bodyJson = await bodyRes.json();
        assert.equal(bodyJson.success, true);
        assert.ok(bodyJson.data?.id);
        createdMedia.push(bodyJson.data);

        const headerForm = new FormData();
        headerForm.append('file', new Blob([pngBuffer], { type: 'image/png' }), 'csrf-header-ok.png');

        const headerRes = await fetch(`${baseUrl}/admin/api/media/upload`, {
          method: 'POST',
          headers: {
            Cookie: auth.cookie,
            Accept: 'application/json',
            'X-CSRF-Token': auth.csrfToken
          },
          body: headerForm
        });
        assert.equal(headerRes.status, 200);
        const headerJson = await headerRes.json();
        assert.equal(headerJson.success, true);
        assert.ok(headerJson.data?.id);
        createdMedia.push(headerJson.data);
      } finally {
        for (const item of createdMedia) {
          if (item?.file_url) await storage.delete(item.file_url).catch(() => {});
          if (item?.id) await mediaModel.delete(item.id).catch(() => {});
        }
      }
    });
  });
});
