import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import { DomUtils, ElementType, parseDocument } from 'htmlparser2';
import express from 'express';

process.env.NODE_ENV = 'test';

const { pool } = await import('../config/database.js');
const { BCRYPT_SALT_ROUNDS, ROLES, ALLOWED_ROLES } = await import('../config/constants.js');
const { resolveTrustProxySetting, createGeneralLimiter, generalLimiter } = await import('../middleware/rateLimiter.js');
const {
  loginSchema,
  changePasswordSchema,
  createUserSchema,
  updateUserSchema
} = await import('../validators/authUserSchemas.js');
const { safeOptionalUrlSchema } = await import('../validators/commonSchemas.js');
const { rfqSubmitSchema } = await import('../validators/contactSchemas.js');
const { settingsPayloadSchema, postCreateSchema, postUpdateSchema } = await import('../validators/contentSchemas.js');
const {
  productCreateSchema,
  productUpdateSchema,
  isSafeGalleryUrl
} = await import('../validators/productSchemas.js');
const {
  AppValidationError,
  isSafeClientError,
  resolveAdminErrorMessage,
  resolveAdminErrorStatus
} = await import('../utils/adminError.js');
const { SettingValidationError } = await import('../services/settingFooterService.js');
const {
  DUMMY_PASSWORD_HASH,
  authenticateAdmin,
  needsPasswordRehash
} = await import('../services/authService.js');
const {
  resolveSeedAdminPassword,
  resolveDefaultUsersToSeed,
  seedDefaultUsers
} = await import('../database/seeds/v2_seed.js');

const { default: inquiryController } = await import('../controllers/admin/inquiryController.js');
const { default: mediaController } = await import('../controllers/admin/mediaController.js');
const { default: bannerController } = await import('../controllers/admin/bannerController.js');
const { default: brandController } = await import('../controllers/admin/brandController.js');
const { default: aboutController } = await import('../controllers/admin/aboutController.js');
const { default: homeContentController } = await import('../controllers/admin/homeContentController.js');
const { default: postController } = await import('../controllers/admin/postController.js');
const { default: productController } = await import('../controllers/admin/productController.js');
const { default: postCategoryController } = await import('../controllers/admin/postCategoryController.js');
const { default: productCategoryController } = await import('../controllers/admin/productCategoryController.js');
const { default: settingController } = await import('../controllers/admin/settingController.js');

const { default: inquiryModel } = await import('../models/inquiryModel.js');
const { default: mediaModel } = await import('../models/mediaModel.js');
const { default: bannerModel } = await import('../models/bannerModel.js');
const { default: settingModel } = await import('../models/settingModel.js');
const { default: aboutModel } = await import('../models/aboutModel.js');
const { default: homeContentModel } = await import('../models/homeContentModel.js');
const { default: postModel } = await import('../models/postModel.js');
const { default: productModel } = await import('../models/productModel.js');
const { default: postCategoryModel } = await import('../models/postCategoryModel.js');
const { default: productCategoryModel } = await import('../models/productCategoryModel.js');

const ROOT_DIR = process.cwd();

function collectEjsFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectEjsFiles(fullPath));
    } else if (entry.name.endsWith('.ejs')) {
      files.push(fullPath);
    }
  }
  return files;
}

function createMockRes() {
  const captured = {
    statusCode: 200,
    redirectUrl: null,
    jsonBody: null,
    renderedView: null,
    renderedData: null
  };
  return {
    captured,
    res: {
      locals: { csrfToken: 'test-csrf' },
      status(code) {
        captured.statusCode = code;
        return this;
      },
      redirect(url) {
        captured.redirectUrl = url;
        return this;
      },
      json(body) {
        captured.jsonBody = body;
        return this;
      },
      render(view, data) {
        captured.renderedView = view;
        captured.renderedData = data;
        return this;
      }
    }
  };
}

async function withStubbedMethod(obj, methodName, stubFn, fn) {
  const original = obj[methodName];
  obj[methodName] = stubFn;
  try {
    return await fn();
  } finally {
    obj[methodName] = original;
  }
}

async function startTempExpressServer(middleware) {
  const miniApp = express();
  miniApp.use(middleware);
  miniApp.get('/ping', (_req, res) => res.json({ ok: true }));
  const server = http.createServer(miniApp);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    async close() {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
  };
}

after(async () => {
  await pool.end();
});

describe('Security Hardening Batch 2 Integrated Suite (T-607)', () => {
  describe('1. Trust Proxy & General Rate Limiter (T-594)', () => {
    it('1a. resolveTrustProxySetting handles valid hops, false/0, non-prod false fallback, and prod fail-fast', () => {
      const devEnv = { NODE_ENV: 'development' };
      const prodEnv = { NODE_ENV: 'production' };

      assert.equal(resolveTrustProxySetting('0', devEnv), false);
      assert.equal(resolveTrustProxySetting('false', devEnv), false);
      assert.equal(resolveTrustProxySetting('1', devEnv), 1);
      assert.equal(resolveTrustProxySetting('2', devEnv), 2);
      assert.equal(resolveTrustProxySetting('5', devEnv), 5);
      assert.equal(resolveTrustProxySetting('', devEnv), false);
      assert.equal(resolveTrustProxySetting(undefined, devEnv), false);
      assert.equal(resolveTrustProxySetting('invalid', devEnv), false);
      assert.equal(resolveTrustProxySetting('6', devEnv), false);
      assert.equal(resolveTrustProxySetting('-1', devEnv), false);

      assert.equal(resolveTrustProxySetting('0', prodEnv), false);
      assert.equal(resolveTrustProxySetting('false', prodEnv), false);
      assert.equal(resolveTrustProxySetting('2', prodEnv), 2);
      assert.throws(() => resolveTrustProxySetting('', prodEnv), /TRUST_PROXY/);
      assert.throws(() => resolveTrustProxySetting(undefined, prodEnv), /TRUST_PROXY/);
      assert.throws(() => resolveTrustProxySetting('invalid', prodEnv), /TRUST_PROXY/);
      assert.throws(() => resolveTrustProxySetting('6', prodEnv), /TRUST_PROXY/);
      assert.throws(() => resolveTrustProxySetting('-1', prodEnv), /TRUST_PROXY/);
    });

    it('1c. leadLimiter returns bilingual redirect 302 and JSON 429 based on /en prefix', () => {
      const probeScript = `
        import http from 'node:http';
        import express from 'express';
        import { leadLimiter } from './middleware/rateLimiter.js';
        const mini = express();
        const router = express.Router();
        router.post('/contact', leadLimiter, (_req, res) => res.status(200).json({ ok: true }));
        mini.use(['/en', '/'], router);
        const srv = http.createServer(mini);
        srv.listen(0, '127.0.0.1', async () => {
          const base = 'http://127.0.0.1:' + srv.address().port;
          const warm = [];
          for (let i = 0; i < 3; i += 1) {
            const r = await fetch(base + '/contact', { method: 'POST' });
            warm.push(r.status);
          }
          const enRedirect = await fetch(base + '/en/contact', { method: 'POST', redirect: 'manual' });
          const enJson = await fetch(base + '/en/contact', { method: 'POST', headers: { Accept: 'application/json' } });
          const idRedirect = await fetch(base + '/contact', { method: 'POST', redirect: 'manual' });
          const idJson = await fetch(base + '/contact', { method: 'POST', headers: { Accept: 'application/json' } });
          const out = {
            warm,
            enRedirect: { status: enRedirect.status, location: enRedirect.headers.get('location') },
            enJson: { status: enJson.status, body: await enJson.json() },
            idRedirect: { status: idRedirect.status, location: idRedirect.headers.get('location') },
            idJson: { status: idJson.status, body: await idJson.json() }
          };
          srv.closeAllConnections?.();
          srv.close();
          console.log(JSON.stringify(out));
          process.exit(0);
        });
      `;

      const run = spawnSync(process.execPath, ['--input-type=module', '-e', probeScript], {
        cwd: ROOT_DIR,
        env: { ...process.env, NODE_ENV: 'development' },
        encoding: 'utf8',
        timeout: 25000
      });
      assert.equal(run.status, 0, run.stderr);
      const res = JSON.parse(run.stdout.trim());

      assert.deepEqual(res.warm, [200, 200, 200]);
      assert.deepEqual(res.enRedirect, { status: 302, location: '/en/contact?error=rate_limited' });
      assert.equal(res.enJson.status, 429);
      assert.equal(res.enJson.body.success, false);
      assert.equal(res.enJson.body.error, 'Too many requests. Please wait 10 minutes before trying again.');

      assert.deepEqual(res.idRedirect, { status: 302, location: '/contact?error=rate_limited' });
      assert.equal(res.idJson.status, 429);
      assert.equal(res.idJson.body.success, false);
      assert.equal(res.idJson.body.error, 'Terlalu banyak permintaan terkirim. Mohon tunggu 10 menit sebelum mengirim kembali.');
    });

    it('1b. createGeneralLimiter returns HTTP 429 when limit exceeded and generalLimiter skips in test env', async () => {
      const limiter = createGeneralLimiter({ max: 2, windowMs: 60_000, skip: () => false });
      const limitedSrv = await startTempExpressServer(limiter);
      try {
        const res1 = await fetch(`${limitedSrv.url}/ping`, { headers: { Accept: 'application/json' } });
        const res2 = await fetch(`${limitedSrv.url}/ping`, { headers: { Accept: 'application/json' } });
        const res3 = await fetch(`${limitedSrv.url}/ping`, { headers: { Accept: 'application/json' } });

        assert.equal(res1.status, 200);
        assert.equal(res2.status, 200);
        assert.equal(res3.status, 429);
        const body3 = await res3.json();
        assert.equal(body3.success, false);
        assert.match(body3.error, /Terlalu banyak permintaan/);
      } finally {
        await limitedSrv.close();
      }

      const prevEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'test';
      const skipSrv = await startTempExpressServer(generalLimiter);
      try {
        for (let i = 0; i < 5; i += 1) {
          const res = await fetch(`${skipSrv.url}/ping`);
          assert.equal(res.status, 200);
        }
      } finally {
        await skipSrv.close();
        process.env.NODE_ENV = prevEnv;
      }
    });
  });

  describe('2. Zod Input & URL Validation Schemas (T-595..T-598)', () => {
    it('2a. authUserSchemas reject passwords > 72 UTF-8 bytes including multi-byte chars', () => {
      const ascii73 = 'a'.repeat(73);
      const multiByte76 = '🔥'.repeat(19);
      const multiByte72 = '🔥'.repeat(18);
      const twoByte74 = 'é'.repeat(37);

      assert.equal(loginSchema.safeParse({ email: 'a@b.com', password: ascii73 }).success, false);
      assert.equal(loginSchema.safeParse({ email: 'a@b.com', password: multiByte76 }).success, false);
      assert.equal(loginSchema.safeParse({ email: 'a@b.com', password: twoByte74 }).success, false);
      assert.equal(loginSchema.safeParse({ email: 'a@b.com', password: multiByte72 }).success, true);

      assert.equal(
        changePasswordSchema.safeParse({
          current_password: 'OldPassword1!',
          new_password: multiByte76,
          confirm_password: multiByte76
        }).success,
        false
      );

      assert.equal(
        createUserSchema.safeParse({
          name: 'Admin Test',
          email: 'admin@euodoo.local',
          role: 'admin',
          password: multiByte76
        }).success,
        false
      );

      assert.equal(
        updateUserSchema.safeParse({
          name: 'Admin Test',
          email: 'admin@euodoo.local',
          role: 'editor',
          new_password: twoByte74
        }).success,
        false
      );
    });

    it('2b. contactSchemas validate RFQ fields and reject malformed email, phone, or short message', () => {
      const validRfq = rfqSubmitSchema.safeParse({
        name: 'Budi Santoso',
        company: 'PT Maju Jaya',
        email: 'budi@example.com',
        phone: '+62 812-3456-7890',
        message: 'Mohon penawaran harga kantong HDPE 1000 kg.',
        type: 'inquiry'
      });
      assert.equal(validRfq.success, true);

      assert.equal(
        rfqSubmitSchema.safeParse({
          name: 'Budi',
          email: 'invalid-email',
          phone: '0812345678',
          message: 'Pesan valid minimal sepuluh karakter.'
        }).success,
        false
      );
      assert.equal(
        rfqSubmitSchema.safeParse({
          name: 'Budi',
          email: 'budi@example.com',
          phone: '0812345678',
          message: 'pendek'
        }).success,
        false
      );
    });

    it('2c. contentSchemas & productSchemas reject dangerous URLs and accept https://, /, and #', () => {
      const unsafeUrls = ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', '//evil.com/phish'];
      for (const badUrl of unsafeUrls) {
        assert.equal(
          settingsPayloadSchema.safeParse({ social_linkedin_url: badUrl }).success,
          false,
          `Expected settingsPayloadSchema to reject ${badUrl}`
        );
        assert.equal(isSafeGalleryUrl(badUrl), false, `Expected isSafeGalleryUrl to reject ${badUrl}`);
        assert.equal(
          productCreateSchema.safeParse({ name_id: 'Produk X', gallery_images: [badUrl] }).success,
          false
        );
      }

      const safeUrls = ['https://euodoo.co.id/promo', '/products', '#section'];
      for (const okUrl of safeUrls) {
        assert.equal(
          safeOptionalUrlSchema.safeParse(okUrl).success,
          true,
          `Expected safeOptionalUrlSchema to accept ${okUrl}`
        );
      }
      assert.equal(settingsPayloadSchema.safeParse({ social_linkedin_url: 'https://euodoo.co.id/promo' }).success, true);
      assert.equal(settingsPayloadSchema.safeParse({ social_linkedin_url: 'http://linkedin.com/insecure' }).success, false);
      assert.equal(settingsPayloadSchema.safeParse({ social_linkedin_url: '/products' }).success, false);
      assert.equal(isSafeGalleryUrl('https://euodoo.co.id/img.webp'), true);
      assert.equal(isSafeGalleryUrl('/products/img.webp'), true);
      assert.equal(isSafeGalleryUrl('#section'), false);

      assert.equal(postCreateSchema.safeParse({ title_id: 'Judul', image_url: '../../.env' }).success, false);
      assert.equal(postUpdateSchema.safeParse({ image_url: '/uploads/posts/ok.webp' }).success, true);
      assert.equal(productUpdateSchema.safeParse({ image_url: '/uploads/products/ok.webp' }).success, true);
    });
  });

  describe('3. Admin Error Masking & 10-Controller Catch Simulation (T-599..T-601)', () => {
    it('3a. utils/adminError masks raw errors while forwarding AppValidationError & SettingValidationError', () => {
      const dbErr = new Error('ER_ACCESS_DENIED_ERROR: SELECT password_hash FROM users');
      const appErr = new AppValidationError('Format SVG tidak diizinkan.');
      const pctErr = new SettingValidationError('Total alokasi persentase wajib tepat 100% (saat ini: 80%).');

      assert.equal(isSafeClientError(dbErr), false);
      assert.equal(isSafeClientError(appErr), true);
      assert.equal(isSafeClientError(pctErr), true);

      assert.equal(resolveAdminErrorMessage(dbErr, 'Gagal memproses data.'), 'Gagal memproses data.');
      assert.equal(resolveAdminErrorMessage(appErr, 'Fallback.', 'Gagal: '), 'Gagal: Format SVG tidak diizinkan.');
      assert.match(resolveAdminErrorMessage(pctErr, 'Fallback.'), /wajib tepat 100%/);

      assert.equal(resolveAdminErrorStatus(dbErr), 500);
      assert.equal(resolveAdminErrorStatus(appErr), 400);
      assert.equal(resolveAdminErrorStatus(pctErr), 400);
    });

    it('3b. catch blocks in all 10 admin controllers mask raw DB errors and preserve controlled errors', async () => {
      const rawDbErr = new Error('ER_DUP_ENTRY: Duplicate key on secret_column SELECT * FROM users');
      const safeAppErr = new AppValidationError('Berkas tidak valid.');

      const assertMaskedRedirect = (captured, expectedFallback) => {
        assert.ok(captured.redirectUrl, 'Expected redirect response');
        const decoded = decodeURIComponent(captured.redirectUrl);
        assert.equal(decoded.includes('ER_DUP_ENTRY'), false);
        assert.equal(decoded.includes('secret_column'), false);
        assert.ok(decoded.includes(expectedFallback), `Expected "${decoded}" to include "${expectedFallback}"`);
      };

      await withStubbedMethod(inquiryModel, 'findById', async () => { throw rawDbErr; }, async () => {
        const { res, captured } = createMockRes();
        await inquiryController.updateStatus({ params: { id: 1 }, body: { status: 'contacted' }, headers: {} }, res);
        assertMaskedRedirect(captured, 'Gagal memperbarui status inquiry.');
      });

      await withStubbedMethod(mediaModel, 'findAll', async () => { throw rawDbErr; }, async () => {
        const { res, captured } = createMockRes();
        await mediaController.apiList({ query: {} }, res);
        assert.equal(captured.statusCode, 500);
        assert.equal(captured.jsonBody.message, 'Gagal memuat daftar media.');
      });

      await withStubbedMethod(mediaModel, 'checkUsage', async () => { throw safeAppErr; }, async () => {
        const { res, captured } = createMockRes();
        await mediaController.apiCheckUsage({ query: { file_url: '/uploads/a.webp' } }, res);
        assert.equal(captured.statusCode, 400);
        assert.equal(captured.jsonBody.message, 'Berkas tidak valid.');
      });

      await withStubbedMethod(bannerModel, 'create', async () => { throw rawDbErr; }, async () => {
        const { res, captured } = createMockRes();
        await bannerController.store({ body: { title_id: 'Banner', file_url: '/uploads/banners/a.webp' }, file: null }, res);
        assertMaskedRedirect(captured, 'Gagal menyimpan banner.');
      });

      await withStubbedMethod(settingModel, 'updateMany', async () => { throw rawDbErr; }, async () => {
        const { res, captured } = createMockRes();
        await brandController.updateSectionTitle({ body: { home_brand_title_id: 'Merek Kami' } }, res);
        assertMaskedRedirect(captured, 'Gagal memperbarui judul section merek.');
      });

      await withStubbedMethod(aboutModel, 'getAboutData', async () => { throw rawDbErr; }, async () => {
        const { res, captured } = createMockRes();
        await aboutController.update({ body: {}, file: null, headers: {} }, res);
        assertMaskedRedirect(captured, 'Gagal memperbarui konten.');
      });

      await withStubbedMethod(homeContentModel, 'updateHomeContent', async () => { throw rawDbErr; }, async () => {
        const { res, captured } = createMockRes();
        await homeContentController.update({ body: {} }, res);
        assertMaskedRedirect(captured, 'Gagal memperbarui konten.');
      });

      await withStubbedMethod(postModel, 'isSlugTaken', async () => { throw rawDbErr; }, async () => {
        const { res, captured } = createMockRes();
        await postController.store({ body: { title_id: 'Artikel Aman' }, file: null }, res);
        assertMaskedRedirect(captured, 'Gagal menyimpan artikel.');
      });

      await withStubbedMethod(productModel, 'isSlugTaken', async () => false, async () => {
        await withStubbedMethod(productModel, 'create', async () => { throw rawDbErr; }, async () => {
          const { res, captured } = createMockRes();
          await productController.store({ body: { name_id: 'Produk Aman' }, file: null }, res);
          assertMaskedRedirect(captured, 'Gagal menyimpan produk.');
        });
      });

      await withStubbedMethod(postCategoryModel, 'isSlugTaken', async () => false, async () => {
        await withStubbedMethod(postCategoryModel, 'create', async () => { throw rawDbErr; }, async () => {
          const { res, captured } = createMockRes();
          await postCategoryController.store({ body: { name_id: 'Berita', type: 'berita' } }, res);
          assert.equal(captured.statusCode, 500);
          assert.equal(captured.renderedData.error, 'Gagal menyimpan kategori.');
        });
      });

      await withStubbedMethod(productCategoryModel, 'isSlugTaken', async () => false, async () => {
        await withStubbedMethod(productCategoryModel, 'create', async () => { throw rawDbErr; }, async () => {
          const { res, captured } = createMockRes();
          await productCategoryController.store({ body: { name_id: 'Kemasan' } }, res);
          assert.equal(captured.statusCode, 500);
          assert.equal(captured.renderedData.error, 'Gagal menyimpan kategori.');
        });
      });

      const { res: settingRes, captured: settingCap } = createMockRes();
      await settingController.update({
        body: { whatsapp_numbers_json: JSON.stringify([{ number: '08123456789', label: 'CS', percentage: 80 }]) },
        files: {},
        user: { email: 'admin@euodoo.local' }
      }, settingRes);
      const settingErrUrl = decodeURIComponent(settingCap.redirectUrl || '');
      assert.match(settingErrUrl, /wajib tepat 100%/);
    });
  });

  describe('4. Bcrypt Cost 12, Roles, & Transparent Rehash (T-604)', () => {
    it('4a. enforces BCRYPT_SALT_ROUNDS === 12, unified ROLES, and cost 12 DUMMY_PASSWORD_HASH', () => {
      assert.equal(BCRYPT_SALT_ROUNDS, 12);
      assert.deepEqual(ROLES, { SUPERADMIN: 'superadmin', ADMIN: 'admin', EDITOR: 'editor' });
      assert.deepEqual(ALLOWED_ROLES, ['superadmin', 'admin', 'editor']);
      assert.equal(bcrypt.getRounds(DUMMY_PASSWORD_HASH), 12);
    });

    it('4b. authenticateAdmin transparently rehashes cost 10 -> 12 on login and skips cost 12 hashes', async () => {
      const plain = 'StrongPassword123!';
      const hashCost10 = await bcrypt.hash(plain, 10);
      const hashCost12 = await bcrypt.hash(plain, 12);

      assert.equal(needsPasswordRehash(hashCost10), true);
      assert.equal(needsPasswordRehash(hashCost12), false);

      let upgradedCalls = [];
      const mockModelCost10 = {
        async findByEmail() { return { id: 7, email: 'u@euodoo.local', password_hash: hashCost10, failed_attempts: 0 }; },
        isAccountLocked: () => false,
        async resetFailedAttempts() {},
        async updatePassword(id, nextHash) { upgradedCalls.push({ id, nextHash }); }
      };

      const res10 = await authenticateAdmin({ email: 'u@euodoo.local', password: plain }, { userModel: mockModelCost10 });
      assert.equal(res10.status, 'ok');
      assert.equal(upgradedCalls.length, 1);
      assert.equal(upgradedCalls[0].id, 7);
      assert.equal(bcrypt.getRounds(upgradedCalls[0].nextHash), 12);
      assert.equal(await bcrypt.compare(plain, upgradedCalls[0].nextHash), true);

      upgradedCalls = [];
      const mockModelCost12 = {
        ...mockModelCost10,
        async findByEmail() { return { id: 8, email: 'u2@euodoo.local', password_hash: hashCost12, failed_attempts: 0 }; }
      };
      const res12 = await authenticateAdmin({ email: 'u2@euodoo.local', password: plain }, { userModel: mockModelCost12 });
      assert.equal(res12.status, 'ok');
      assert.equal(upgradedCalls.length, 0);
    });
  });

  describe('5. v2_seed.js Production Guards (T-604)', () => {
    it('5a. rejects missing ADMIN_DEFAULT_PASSWORD in production and skips/scopes users safely', async () => {
      assert.throws(() => resolveSeedAdminPassword({ NODE_ENV: 'production' }), /ADMIN_DEFAULT_PASSWORD/);
      assert.throws(() => resolveSeedAdminPassword({ NODE_ENV: 'production', ADMIN_DEFAULT_PASSWORD: '   ' }), /ADMIN_DEFAULT_PASSWORD/);
      assert.equal(
        resolveSeedAdminPassword({ NODE_ENV: 'production', ADMIN_DEFAULT_PASSWORD: 'ProdSecretPassword123!' }),
        'ProdSecretPassword123!'
      );
      assert.ok(resolveSeedAdminPassword({ NODE_ENV: 'development' }).length >= 8);

      assert.deepEqual(resolveDefaultUsersToSeed(2, { NODE_ENV: 'production' }), []);
      const prodZero = resolveDefaultUsersToSeed(0, { NODE_ENV: 'production' });
      assert.equal(prodZero.length, 1);
      assert.equal(prodZero[0].role, ROLES.SUPERADMIN);

      const devUsers = resolveDefaultUsersToSeed(0, { NODE_ENV: 'development' });
      assert.equal(devUsers.length, 3);
      assert.deepEqual(devUsers.map((u) => u.role), [ROLES.SUPERADMIN, ROLES.ADMIN, ROLES.EDITOR]);

      const executedQueries = [];
      const fakeConn = {
        async query(sql) {
          executedQueries.push(sql);
          return [[{ total: 3 }]];
        }
      };
      const seededWhenPopulated = await seedDefaultUsers(fakeConn, {
        env: { NODE_ENV: 'production', ADMIN_DEFAULT_PASSWORD: 'ProdSecretPassword123!' }
      });
      assert.equal(seededWhenPopulated, 0);
      assert.equal(executedQueries.length, 1);
    });
  });

  describe('6. Legacy Cleanup & Admin target="_blank" Hardening (T-602..T-606)', () => {
    it('6a. confirms 030_drop_legacy_leads_table.sql exists and legacy lead*/initial_seed files are removed', () => {
      const migration030 = path.join(ROOT_DIR, 'database/migrations/030_drop_legacy_leads_table.sql');
      assert.equal(fs.existsSync(migration030), true);
      assert.match(fs.readFileSync(migration030, 'utf8'), /DROP TABLE IF EXISTS leads;/i);

      const removedPaths = [
        'controllers/admin/leadController.js',
        'services/leadService.js',
        'models/leadModel.js',
        'views/admin/leads/index.ejs',
        'database/seeds/initial_seed.js'
      ];
      for (const rel of removedPaths) {
        assert.equal(fs.existsSync(path.join(ROOT_DIR, rel)), false, `Legacy file must not exist: ${rel}`);
      }

      const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
      assert.equal(pkg.scripts['seed:v1'], undefined);

      const eslintSrc = fs.readFileSync(path.join(ROOT_DIR, 'eslint.config.js'), 'utf8');
      assert.equal(eslintSrc.includes('leadController.js'), false);
      assert.equal(eslintSrc.includes('leadService.js'), false);
    });

    it('6b. verifies 0 <a target="_blank"> without rel="noopener noreferrer" across views/**/*.ejs', () => {
      const viewFiles = collectEjsFiles(path.join(ROOT_DIR, 'views'));
      assert.ok(viewFiles.length > 0, 'Expected EJS view files');

      const offenders = [];
      for (const filePath of viewFiles) {
        const html = fs.readFileSync(filePath, 'utf8');
        const doc = parseDocument(html);
        const anchors = DomUtils.findAll(
          (el) => el.type === ElementType.Tag && String(el.name || '').toLowerCase() === 'a' && el.attribs?.target === '_blank',
          doc.children
        );
        for (const el of anchors) {
          const relTokens = String(el.attribs?.rel || '').toLowerCase().split(/\s+/).filter(Boolean);
          if (!relTokens.includes('noopener') || !relTokens.includes('noreferrer')) {
            offenders.push(`${path.relative(ROOT_DIR, filePath)}: ${DomUtils.getOuterHTML(el)}`);
          }
        }
      }
      assert.deepEqual(offenders, [], `Found <a target="_blank"> without rel="noopener noreferrer": ${offenders.join('; ')}`);
    });
  });
});
