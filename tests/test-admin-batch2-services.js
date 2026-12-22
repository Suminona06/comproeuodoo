import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { pool } from '../config/database.js';
import { closeSessionStore } from '../config/session.js';
import {
  getRemainingLockMinutes,
  hasExpiredBruteForceLock,
  buildSessionClearCookieOptions,
  revokeUserSessions,
  validateLoginInput,
  validatePasswordChangeInput,
  authenticateAdmin,
  changeAdminPassword
} from '../services/authService.js';
import {
  parseSortOrder,
  isValidCtaUrl,
  isValidCtaText,
  deleteOrphanUploadFile,
  createBanner,
  updateBanner,
  toggleBannerStatus,
  deleteBanner
} from '../services/bannerService.js';
import {
  sanitizeBrandLogoUrl,
  validateSectionTitleInput,
  updateBrandSectionTitle,
  createBrand,
  updateBrand,
  deleteBrand,
  toggleBrandStatus
} from '../services/brandService.js';
import {
  INQUIRY_STATUSES,
  isValidInquiryStatus,
  normalizeInquiryFilterStatus,
  normalizeExportStatus,
  normalizePerPage,
  clampPageNumber,
  getInquiryListData,
  getInquiryDetailAndMarkRead,
  updateInquiryStatus,
  deleteInquiry,
  prepareInquiryCsvStream
} from '../services/inquiryService.js';
import {
  AppValidationError,
  isSafeClientError,
  resolveAdminErrorMessage,
  resolveAdminErrorStatus
} from '../utils/adminError.js';
import { mediaFilter, processAndSaveImage, saveVideoFile } from '../middleware/uploadMiddleware.js';
import inquiryController from '../controllers/admin/inquiryController.js';
import mediaController from '../controllers/admin/mediaController.js';
import bannerController from '../controllers/admin/bannerController.js';
import brandController from '../controllers/admin/brandController.js';
import aboutController from '../controllers/admin/aboutController.js';
import homeContentController from '../controllers/admin/homeContentController.js';
import inquiryModel from '../models/inquiryModel.js';
import mediaModel from '../models/mediaModel.js';
import bannerModel from '../models/bannerModel.js';
import brandModel from '../models/brandModel.js';
import settingModel from '../models/settingModel.js';
import aboutModel from '../models/aboutModel.js';
import aboutTimelineModel from '../models/aboutTimelineModel.js';
import homeContentModel from '../models/homeContentModel.js';
import storage from '../config/storage.js';

describe('Batch 2 Admin Services Unit Tests (T-351..T-355)', () => {
  describe('1. authService (A1 & Keputusan 3 Opsi a)', () => {
    it('1a. validateLoginInput trims/lowercases email and rejects empty credentials', () => {
      assert.deepEqual(validateLoginInput({}), { error: 'Email dan kata sandi wajib diisi.' });
      assert.deepEqual(validateLoginInput({ email: '  ADMIN@Euodoo.com ', password: 'secret' }), {
        email: 'admin@euodoo.com',
        password: 'secret'
      });
    });

    it('1b. authenticateAdmin resets expired brute-force lock before recording a new failure (Bug A1)', async () => {
      const expiredLockDate = new Date(Date.now() - 60 * 1000).toISOString();
      const calls = [];
      const mockUserModel = {
        async findByEmail() {
          return {
            id: 7,
            email: 'admin@euodoo.com',
            password_hash: 'hashed',
            failed_attempts: 5,
            locked_until: expiredLockDate
          };
        },
        isAccountLocked(user) {
          return new Date(user.locked_until) > new Date();
        },
        async resetFailedAttempts(userId) {
          calls.push(['reset', userId]);
        },
        async recordFailedAttempt(...args) {
          assert.equal(args.length, 1);
          calls.push(['record', args[0]]);
          return { isLocked: false, lockedUntil: null, attemptsLeft: 4 };
        }
      };
      const mockBcrypt = {
        async compare() {
          return false;
        }
      };

      const res = await authenticateAdmin(
        { email: 'admin@euodoo.com', password: 'wrong' },
        { userModel: mockUserModel, bcrypt: mockBcrypt }
      );

      assert.equal(res.status, 'unauthorized');
      assert.equal(res.statusCode, 401);
      assert.equal(res.error, 'Kombinasi email atau kata sandi tidak valid.');
      assert.equal(res.error.includes('Sisa kesempatan'), false);
      assert.equal(res.attemptsLeft, 4);
      assert.deepEqual(calls, [
        ['reset', 7],
        ['record', 7]
      ]);
    });

    it('1c. authenticateAdmin blocks active lock and computes remaining minutes', async () => {
      const nowMs = Date.now();
      const lockedUntil = new Date(nowMs + 8 * 60 * 1000).toISOString();
      const mockUserModel = {
        async findByEmail() {
          return { id: 1, email: 'admin@euodoo.com', locked_until: lockedUntil, failed_attempts: 5 };
        },
        isAccountLocked() {
          return true;
        }
      };

      const res = await authenticateAdmin(
        { email: 'admin@euodoo.com', password: 'any' },
        { userModel: mockUserModel, nowMs }
      );
      assert.equal(res.status, 'locked');
      assert.equal(res.statusCode, 401);
      assert.equal(res.error, 'Kombinasi email atau kata sandi tidak valid.');
      assert.equal(res.error.includes('Sisa kesempatan'), false);
      assert.equal(res.remainingMinutes, 8);
      assert.equal(getRemainingLockMinutes(lockedUntil, nowMs), 8);
      assert.equal(hasExpiredBruteForceLock({ locked_until: lockedUntil }, mockUserModel), false);
    });

    it('1c-2. authenticateAdmin runs dummy bcrypt.compare when user is missing and returns 401 generic error on 5th-attempt lock', async () => {
      const dummyCompareArgs = [];
      const missingRes = await authenticateAdmin(
        { email: 'missing@euodoo.com', password: 'WrongPassword123!' },
        {
          userModel: {
            async findByEmail() {
              return null;
            }
          },
          bcrypt: {
            async compare(plain, hash) {
              dummyCompareArgs.push([plain, hash]);
              return false;
            }
          }
        }
      );

      assert.equal(dummyCompareArgs.length, 1);
      assert.equal(dummyCompareArgs[0][0], 'WrongPassword123!');
      assert.match(dummyCompareArgs[0][1], /^\$2[aby]\$/);
      assert.equal(missingRes.status, 'unauthorized');
      assert.equal(missingRes.statusCode, 401);
      assert.equal(missingRes.error, 'Kombinasi email atau kata sandi tidak valid.');
      assert.equal(missingRes.error.includes('Sisa kesempatan'), false);

      const nowMs = Date.now();
      const lockedUntil = new Date(nowMs + 15 * 60 * 1000).toISOString();
      const fifthFailRes = await authenticateAdmin(
        { email: 'admin@euodoo.com', password: 'WrongPassword123!' },
        {
          nowMs,
          userModel: {
            async findByEmail() {
              return { id: 9, email: 'admin@euodoo.com', password_hash: 'real_hash', failed_attempts: 4, locked_until: null };
            },
            isAccountLocked() {
              return false;
            },
            async recordFailedAttempt(userId) {
              assert.equal(userId, 9);
              return { isLocked: true, lockedUntil, attemptsLeft: 0 };
            }
          },
          bcrypt: {
            async compare() {
              return false;
            }
          }
        }
      );

      assert.equal(fifthFailRes.status, 'locked');
      assert.equal(fifthFailRes.statusCode, 401);
      assert.equal(fifthFailRes.justLocked, true);
      assert.equal(fifthFailRes.error, 'Kombinasi email atau kata sandi tidak valid.');
      assert.equal(fifthFailRes.error.includes('Sisa kesempatan'), false);
    });

    it('1d. validatePasswordChangeInput & changeAdminPassword enforce Keputusan 3 (Opsi a)', async () => {
      assert.equal(
        validatePasswordChangeInput({ current_password: 'old', new_password: '        ', confirm_password: '        ' }).error,
        'Semua kolom kata sandi wajib diisi.'
      );
      assert.equal(
        validatePasswordChangeInput({ current_password: 'old', new_password: '  short ', confirm_password: '  short ' }).error,
        'Kata sandi baru minimal harus 8 karakter.'
      );
      assert.equal(
        validatePasswordChangeInput({ current_password: 'SamePassword123', new_password: 'SamePassword123', confirm_password: 'SamePassword123' }).error,
        'Kata sandi baru tidak boleh sama dengan kata sandi lama.'
      );

      const spacedValid = '  ValidPass123!  ';
      const validCheck = validatePasswordChangeInput({
        current_password: 'OldPassword123!',
        new_password: spacedValid,
        confirm_password: spacedValid
      });
      assert.equal(validCheck.newPassword, spacedValid);

      let hashedInput = null;
      const mockUserModel = {
        async findByEmail() {
          return { id: 3, email: 'admin@euodoo.com', password_hash: 'old_hash' };
        },
        async updatePassword(_id, newHash) {
          hashedInput = newHash;
        }
      };
      const mockBcrypt = {
        async compare(plain) {
          return plain === 'OldPassword123!';
        },
        async hash(plain) {
          return `HASHED:${plain}`;
        }
      };

      const res = await changeAdminPassword(
        'admin@euodoo.com',
        { current_password: 'OldPassword123!', new_password: spacedValid, confirm_password: spacedValid },
        { userModel: mockUserModel, bcrypt: mockBcrypt }
      );
      assert.equal(res.status, 'ok');
      assert.equal(res.userId, 3);
      assert.equal(res.email, 'admin@euodoo.com');
      assert.equal(res.token, undefined);
      assert.equal(res.cookieOptions, undefined);
      assert.equal(hashedInput, `HASHED:${spacedValid}`);
      assert.deepEqual(buildSessionClearCookieOptions({ NODE_ENV: 'production' }), {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: true
      });
    });

    it('1e. authenticateAdmin success & revokeUserSessions follow express-session contract', async () => {
      const resetCalls = [];
      const mockUser = {
        id: 11,
        email: 'admin@euodoo.com',
        full_name: 'Admin Uji',
        role: 'superadmin',
        password_hash: 'hash_ok',
        failed_attempts: 2,
        locked_until: null
      };
      const authRes = await authenticateAdmin(
        { email: 'ADMIN@euodoo.com', password: 'CorrectPassword123!' },
        {
          userModel: {
            async findByEmail() { return mockUser; },
            isAccountLocked() { return false; },
            async resetFailedAttempts(id) { resetCalls.push(id); }
          },
          bcrypt: { async compare() { return true; } }
        }
      );

      assert.equal(authRes.status, 'ok');
      assert.deepEqual(authRes.user, mockUser);
      assert.equal(authRes.token, undefined);
      assert.equal(authRes.cookieOptions, undefined);
      assert.deepEqual(resetCalls, [11]);

      let revokeArgs = null;
      const deletedCount = await revokeUserSessions(11, 'sid-keep', {
        sessionModel: {
          async deleteByUserId(uid, excludeId) {
            revokeArgs = { uid, excludeId };
            return 2;
          }
        }
      });
      assert.equal(deletedCount, 2);
      assert.deepEqual(revokeArgs, { uid: 11, excludeId: 'sid-keep' });
    });
  });

  after(async () => {
    await closeSessionStore();
    await pool.end();
  });

  describe('2. bannerService (A2, Keputusan 1 Opsi a, & Keputusan 2 Opsi a)', () => {
    it('2a. isValidCtaUrl allows /, #, http, https, mailto, tel and blocks dangerous protocols (Keputusan 2 Opsi a)', () => {
      assert.equal(isValidCtaUrl(''), true);
      assert.equal(isValidCtaUrl('/products'), true);
      assert.equal(isValidCtaUrl('#merek'), true);
      assert.equal(isValidCtaUrl('https://wa.me/628123456789'), true);
      assert.equal(isValidCtaUrl('http://euodoo.co.id/catalog'), true);
      assert.equal(isValidCtaUrl('mailto:sales@euodoo.co.id'), true);
      assert.equal(isValidCtaUrl('tel:+622187654321'), true);

      assert.equal(isValidCtaUrl('javascript:alert(1)'), false);
      assert.equal(isValidCtaUrl('data:text/html,<script>alert(1)</script>'), false);
      assert.equal(isValidCtaUrl('vbscript:msgbox(1)'), false);
      assert.equal(isValidCtaUrl('//evil.example.com'), false);
      assert.equal(isValidCtaText('a'.repeat(100)), true);
      assert.equal(isValidCtaText('a'.repeat(101)), false);
    });

    it('2b. toggleBannerStatus returns not_found instead of crashing when model returns null (Bug A2a)', async () => {
      const mockBannerModel = {
        async toggleActive() {
          return null;
        }
      };
      const res = await toggleBannerStatus(999, { bannerModel: mockBannerModel });
      assert.deepEqual(res, { status: 'not_found', error: 'Banner tidak ditemukan.' });
    });

    it('2c. updateBanner validates YouTube URL strictly and rejects invalid links (Bug A2b)', async () => {
      const mockBannerModel = {
        async findById() {
          return { id: 5, title_id: 'Hero', media_type: 'image', file_url: '/uploads/banners/old.webp', sort_order: 2 };
        },
        async update() {
          return true;
        }
      };

      const badRes = await updateBanner(
        5,
        { media_type: 'youtube', youtube_url: 'https://not-youtube.example.com/watch' },
        null,
        { bannerModel: mockBannerModel }
      );
      assert.equal(badRes.status, 'validation_error');

      const createBadRes = await createBanner(
        { title_id: 'Banner Baru', media_type: 'youtube', youtube_url: 'bukan-url-youtube' },
        null,
        { bannerModel: mockBannerModel }
      );
      assert.equal(createBadRes.status, 'validation_error');
    });

    it('2d. deleteOrphanUploadFile & deleteBanner obey Keputusan 1 (Opsi a)', async () => {
      const deletedFiles = [];
      const mockStorage = {
        async delete(url) {
          deletedFiles.push(url);
        }
      };

      // 1) Never delete YouTube ID
      const ytDeleted = await deleteOrphanUploadFile('dQw4w9WgXcQ', { storage: mockStorage });
      assert.equal(ytDeleted, false);

      // 2) Never delete file registered in Media Library
      const registeredMediaModel = {
        async isRegisteredByUrl() {
          return true;
        },
        async checkUsage() {
          return [];
        }
      };
      const mediaDeleted = await deleteOrphanUploadFile('/uploads/media/shared.webp', {
        mediaModel: registeredMediaModel,
        storage: mockStorage
      });
      assert.equal(mediaDeleted, false);

      // 3) Delete local orphan upload not in media and with 0 usages
      const orphanMediaModel = {
        async isRegisteredByUrl() {
          return false;
        },
        async checkUsage() {
          return [];
        }
      };
      const mockBannerModel = {
        async findById() {
          return { id: 10, is_active: 0, file_url: '/uploads/banners/orphan.webp' };
        },
        async delete() {
          return true;
        }
      };

      const delRes = await deleteBanner(10, {
        bannerModel: mockBannerModel,
        mediaModel: orphanMediaModel,
        storage: mockStorage
      });
      assert.equal(delRes.status, 'ok');
      assert.deepEqual(deletedFiles, ['/uploads/banners/orphan.webp']);
    });
  });

  describe('3. brandService (A3 & Keputusan 1 Opsi a)', () => {
    it('3a. validateSectionTitleInput & updateBrandSectionTitle enforce <= 150 chars and clear cache', async () => {
      assert.ok(validateSectionTitleInput({ home_brand_title_id: 'x'.repeat(151) }).error);

      let savedSettings = null;
      let cacheCleared = false;
      const res = await updateBrandSectionTitle(
        { home_brand_title_id: ' Merek Kami ', home_brand_title_en: ' Our Brands ' },
        {
          settingModel: {
            async updateMany(data) {
              savedSettings = data;
            }
          },
          clearSettingsCache() {
            cacheCleared = true;
          }
        }
      );
      assert.equal(res.status, 'ok');
      assert.deepEqual(savedSettings, { home_brand_title_id: 'Merek Kami', home_brand_title_en: 'Our Brands' });
      assert.equal(cacheCleared, true);
    });

    it('3b. sanitizeBrandLogoUrl & parseSortOrder prevent path traversal and NaN sort_order (Bug A3b & A3c)', async () => {
      assert.deepEqual(sanitizeBrandLogoUrl('/uploads/brands/euodoo.webp'), { value: '/uploads/brands/euodoo.webp' });
      assert.ok(sanitizeBrandLogoUrl('../../etc/passwd').error);
      assert.ok(sanitizeBrandLogoUrl('javascript:alert(1)').error);
      assert.equal(parseSortOrder('not-a-number', 0), 0);
      assert.equal(parseSortOrder('', 7), 7);

      let createdPayload = null;
      const createRes = await createBrand(
        { name: 'Euodoo Brand', logo_url: '/uploads/brands/logo.webp', sort_order: 'abc', is_active: 'on' },
        null,
        {
          brandModel: {
            async create(data) {
              createdPayload = data;
              return 42;
            }
          }
        }
      );
      assert.equal(createRes.status, 'ok');
      assert.equal(createdPayload.sort_order, 0);
      assert.equal(Number.isNaN(createdPayload.sort_order), false);
    });

    it('3c. toggleBrandStatus, updateBrand & deleteBrand handle not_found and protect Media Library assets (Bug A3a & A3d)', async () => {
      const notFoundToggle = await toggleBrandStatus(404, {
        brandModel: {
          async toggleActive() {
            return null;
          }
        }
      });
      assert.deepEqual(notFoundToggle, { status: 'not_found', error: 'Merek tidak ditemukan.' });

      const deletedFiles = [];
      const updRes = await updateBrand(
        1,
        { name: 'Updated Brand', logo_url: '/uploads/media/new-logo.webp', sort_order: '' },
        null,
        {
          brandModel: {
            async findById() {
              return { id: 1, name: 'Old', logo_url: '/uploads/media/registered.webp', sort_order: 4 };
            },
            async update() {
              return true;
            }
          },
          mediaModel: {
            async isRegisteredByUrl() {
              return true;
            },
            async checkUsage() {
              return [];
            }
          },
          storage: {
            async delete(url) {
              deletedFiles.push(url);
            }
          }
        }
      );
      assert.equal(updRes.status, 'ok');
      assert.equal(deletedFiles.length, 0);

      const delNotFound = await deleteBrand(999, {
        brandModel: {
          async findById() {
            return null;
          }
        }
      });
      assert.equal(delNotFound.status, 'not_found');
    });
  });

  describe('4. inquiryService (A4 & Keputusan 4 Opsi a)', () => {
    it('4a. enforces INQUIRY_STATUSES whitelist across filter, export, and updateInquiryStatus (Bug A4 & Keputusan 4 Opsi a)', async () => {
      assert.deepEqual(INQUIRY_STATUSES, ['baru', 'dibaca', 'ditindaklanjuti', 'ditolak']);
      for (const st of INQUIRY_STATUSES) {
        assert.equal(isValidInquiryStatus(st), true);
        assert.equal(normalizeInquiryFilterStatus(st), st);
        assert.equal(normalizeExportStatus(st), st);
      }
      assert.equal(isValidInquiryStatus('diproses'), false);
      assert.equal(normalizeInquiryFilterStatus('hacked_status'), 'all');
      assert.equal(normalizeExportStatus('all'), null);
      assert.equal(normalizeExportStatus('illegal'), null);

      const mockInquiryModel = {
        async findById() {
          return { id: 12, status: 'baru' };
        },
        async updateStatus() {
          return true;
        }
      };

      const invalidUpdate = await updateInquiryStatus(
        12,
        { status: 'status_ilegal' },
        { inquiryModel: mockInquiryModel }
      );
      assert.deepEqual(invalidUpdate, {
        status: 'validation_error',
        error: 'Status inquiry tidak valid.'
      });

      const validUpdate = await updateInquiryStatus(
        12,
        { status: 'ditolak', admin_notes: 'Spam' },
        { inquiryModel: mockInquiryModel }
      );
      assert.equal(validUpdate.status, 'ok');
      assert.equal(validUpdate.newStatus, 'ditolak');
    });

    it('4b. normalizes pagination, auto-marks baru -> dibaca on detail, and handles not_found on deleteInquiry', async () => {
      assert.equal(normalizePerPage('25'), 25);
      assert.equal(normalizePerPage('999'), 10);
      assert.equal(clampPageNumber('-3', 5), 1);
      assert.equal(clampPageNumber('99', 5), 5);

      const listData = await getInquiryListData(
        { status: 'unknown', per_page: '500', page: '9' },
        {
          inquiryModel: {
            async countAll({ status }) {
              assert.equal(status, 'all');
              return 15;
            },
            async getStats() {
              return { total: 15, baru: 5, dibaca: 5, ditindaklanjuti: 3, ditolak: 2 };
            },
            async findAll({ limit, offset }) {
              assert.equal(limit, 10);
              assert.equal(offset, 10);
              return [{ id: 1 }];
            }
          }
        }
      );
      assert.equal(listData.currentPage, 2);
      assert.equal(listData.totalPages, 2);

      let markedReadId = null;
      const detailRes = await getInquiryDetailAndMarkRead(8, {
        inquiryModel: {
          async findById() {
            return { id: 8, name: 'PT Mitra', status: 'baru' };
          },
          async updateStatus(id, st) {
            if (st === 'dibaca') markedReadId = id;
          }
        }
      });
      assert.equal(detailRes.status, 'ok');
      assert.equal(detailRes.inquiry.status, 'dibaca');
      assert.equal(markedReadId, 8);

      const delMissing = await deleteInquiry(404, {
        inquiryModel: {
          async findById() {
            return null;
          }
        }
      });
      assert.equal(delMissing.status, 'not_found');

      const csvPayload = prepareInquiryCsvStream(
        { status: 'ditolak' },
        {
          date: new Date('2026-11-19T00:00:00Z'),
          inquiryModel: {
            async findExportBatch({ status }) {
              assert.equal(status, 'ditolak');
              return [];
            }
          }
        }
      );
      const streamedRows = [];
      for await (const row of csvPayload.rowStream) streamedRows.push(row);
      assert.equal(csvPayload.filename, 'inquiries-rfq-euodoo-2026-11-19.csv');
      assert.equal(csvPayload.columns.length, 12);
      assert.equal(streamedRows.length, 0);
    });
  });

  describe('5. adminError, uploadMiddleware, inquiryController & mediaController error masking (T-599)', () => {
    it('5a. utils/adminError.js distinguishes safe client errors (400) from system errors (500)', () => {
      const valErr = new AppValidationError('Format berkas tidak valid.');
      assert.equal(valErr.isValidationError, true);
      assert.equal(valErr.statusCode, 400);
      assert.equal(isSafeClientError(valErr), true);
      assert.equal(resolveAdminErrorStatus(valErr), 400);
      assert.equal(resolveAdminErrorMessage(valErr, 'Fallback.'), 'Format berkas tidak valid.');
      assert.equal(resolveAdminErrorMessage(valErr, 'Fallback.', 'Gagal: '), 'Gagal: Format berkas tidak valid.');

      const settingErr = new Error('Bobot harus 100%');
      settingErr.name = 'SettingValidationError';
      assert.equal(isSafeClientError(settingErr), true);
      assert.equal(resolveAdminErrorStatus(settingErr), 400);

      const multerErr = new Error('File too large');
      multerErr.name = 'MulterError';
      multerErr.code = 'LIMIT_FILE_SIZE';
      assert.equal(isSafeClientError(multerErr), true);
      assert.equal(resolveAdminErrorStatus(multerErr), 400);
      assert.equal(resolveAdminErrorMessage(multerErr, 'Fallback.').includes('Ukuran berkas'), true);

      const dbErr = new Error('ER_ACCESS_DENIED_ERROR: secret_table');
      assert.equal(isSafeClientError(dbErr), false);
      assert.equal(resolveAdminErrorStatus(dbErr), 500);
      assert.equal(resolveAdminErrorMessage(dbErr, 'Gagal memproses data.'), 'Gagal memproses data.');
    });

    it('5b. uploadMiddleware marks controlled upload validation errors with AppValidationError', async () => {
      await new Promise((resolve) => {
        mediaFilter({}, { originalname: 'evil.svg', mimetype: 'image/svg+xml' }, (err) => {
          assert.equal(err instanceof AppValidationError, true);
          assert.equal(err.isValidationError, true);
          assert.equal(err.statusCode, 400);
          resolve();
        });
      });

      await assert.rejects(
        () => processAndSaveImage(Buffer.from('<svg/>'), 'media', 'bad.svg', 'image/svg+xml'),
        (err) => err instanceof AppValidationError && err.isValidationError === true
      );
      await assert.rejects(
        () => saveVideoFile(Buffer.from('not-mp4'), 'bad.mp4', 'banners', 'video/mp4'),
        (err) => err instanceof AppValidationError && err.isValidationError === true
      );
    });

    it('5c. inquiryController masks DB err.message on updateStatus and destroy', async () => {
      const origUpdate = inquiryModel.updateStatus;
      const origFind = inquiryModel.findById;
      inquiryModel.updateStatus = async () => { throw new Error('SQLSTATE[42S22] secret column'); };
      inquiryModel.findById = async () => { throw new Error('ECONNREFUSED 127.0.0.1:3306'); };

      const makeRes = () => ({
        statusCode: 200,
        jsonPayload: null,
        redirectedTo: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.jsonPayload = body; return this; },
        redirect(url) { this.redirectedTo = url; return this; }
      });

      try {
        const resUpd = makeRes();
        await inquiryController.updateStatus(
          { params: { id: '1' }, body: { status: 'dibaca' }, headers: { accept: 'application/json' } },
          resUpd
        );
        assert.equal(resUpd.statusCode, 500);
        assert.equal(resUpd.jsonPayload.success, false);
        assert.equal(resUpd.jsonPayload.message, 'Gagal memperbarui status inquiry.');

        const resDel = makeRes();
        await inquiryController.destroy(
          { params: { id: '1' }, headers: { accept: 'application/json' } },
          resDel
        );
        assert.equal(resDel.statusCode, 500);
        assert.equal(resDel.jsonPayload.success, false);
        assert.equal(resDel.jsonPayload.message, 'Gagal menghapus inquiry.');
      } finally {
        inquiryModel.updateStatus = origUpdate;
        inquiryModel.findById = origFind;
      }
    });

    it('5d. mediaController masks system errors (500) and maps AppValidationError (400)', async () => {
      const origFindAll = mediaModel.findAll;
      const origFindById = mediaModel.findById;
      const origCheckUsage = mediaModel.checkUsage;
      const origSave = storage.save;

      const makeRes = () => ({
        statusCode: 200,
        jsonPayload: null,
        redirectedTo: null,
        status(code) { this.statusCode = code; return this; },
        json(body) { this.jsonPayload = body; return this; },
        redirect(url) { this.redirectedTo = url; return this; }
      });

      try {
        mediaModel.findAll = async () => { throw new Error('SELECT * FROM media failed'); };
        const resList = makeRes();
        await mediaController.apiList({ query: {} }, resList);
        assert.equal(resList.statusCode, 500);
        assert.equal(resList.jsonPayload.success, false);
        assert.equal(resList.jsonPayload.message.includes('SELECT'), false);

        mediaModel.findById = async () => { throw new Error('ENOENT /var/www/secret'); };
        const resDestroy = makeRes();
        await mediaController.destroy(
          { params: { id: '1' }, query: {}, headers: { accept: 'application/json' } },
          resDestroy
        );
        assert.equal(resDestroy.statusCode, 500);
        assert.equal(resDestroy.jsonPayload.message, 'Gagal menghapus media.');

        mediaModel.checkUsage = async () => { throw new Error('ER_BAD_FIELD_ERROR internal'); };
        const resUsage = makeRes();
        await mediaController.apiCheckUsage({ body: { file_url: '/uploads/a.webp' }, query: {} }, resUsage);
        assert.equal(resUsage.statusCode, 500);
        assert.equal(resUsage.jsonPayload.success, false);
        assert.equal(resUsage.jsonPayload.message.includes('ER_BAD_FIELD_ERROR'), false);

        const resApiUploadVal = makeRes();
        await mediaController.apiUpload(
          { file: { mimetype: 'video/mp4', originalname: 'bad.mp4', buffer: Buffer.from('not-mp4') }, user: { id: 1 } },
          resApiUploadVal
        );
        assert.equal(resApiUploadVal.statusCode, 400);
        assert.equal(resApiUploadVal.jsonPayload.success, false);
        assert.equal(resApiUploadVal.jsonPayload.message.includes('Gagal mengunggah media: '), true);

        storage.save = async () => { throw new Error('EACCES /root/uploads/fail'); };
        const resUploadSys = makeRes();
        await mediaController.upload(
          { file: { mimetype: 'image/png', originalname: 'a.png', buffer: Buffer.from('x') }, user: { id: 1 } },
          resUploadSys
        );
        assert.equal(resUploadSys.redirectedTo.includes('EACCES'), false);
        assert.equal(decodeURIComponent(resUploadSys.redirectedTo).includes('Gagal mengunggah media.'), true);
      } finally {
        mediaModel.findAll = origFindAll;
        mediaModel.findById = origFindById;
        mediaModel.checkUsage = origCheckUsage;
        storage.save = origSave;
      }
    });
  });

  describe('6. banner, brand, about & homeContent controller error masking (T-600)', () => {
    const makeMockRes = () => ({
      locals: {},
      statusCode: 200,
      jsonPayload: null,
      redirectedTo: null,
      rendered: null,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.jsonPayload = body; return this; },
      redirect(url) { this.redirectedTo = url; return this; },
      render(view, data) { this.rendered = { view, data }; return this; }
    });

    it('6a. bannerController masks system errors and preserves AppValidationError on store & update', async () => {
      const origCreate = bannerModel.create;
      const origFindById = bannerModel.findById;

      try {
        bannerModel.create = async () => { throw new Error('ER_DUP_ENTRY secret_banners'); };
        const resStoreDb = makeMockRes();
        await bannerController.store(
          { body: { title_id: 'Hero', media_type: 'image', file_url: '/uploads/hero.webp' } },
          resStoreDb
        );
        assert.equal(resStoreDb.redirectedTo.includes('ER_DUP_ENTRY'), false);
        assert.equal(decodeURIComponent(resStoreDb.redirectedTo), '/admin/banners?error=Gagal menyimpan banner.');

        bannerModel.create = async () => { throw new AppValidationError('Format media tidak valid.'); };
        const resStoreVal = makeMockRes();
        await bannerController.store(
          { body: { title_id: 'Hero', media_type: 'image', file_url: '/uploads/hero.webp' } },
          resStoreVal
        );
        assert.equal(
          decodeURIComponent(resStoreVal.redirectedTo),
          '/admin/banners?error=Gagal menyimpan banner: Format media tidak valid.'
        );

        bannerModel.findById = async () => { throw new Error('SQLSTATE[42S22] secret'); };
        const resUpdateDb = makeMockRes();
        await bannerController.update({ params: { id: '1' }, body: {} }, resUpdateDb);
        assert.equal(resUpdateDb.redirectedTo.includes('SQLSTATE'), false);
        assert.equal(decodeURIComponent(resUpdateDb.redirectedTo), '/admin/banners?error=Gagal memperbarui banner.');
      } finally {
        bannerModel.create = origCreate;
        bannerModel.findById = origFindById;
      }
    });

    it('6b. brandController masks DB errors and resolves status/message on updateSectionTitle, store & toggleStatus', async () => {
      const origUpdateMany = settingModel.updateMany;
      const origCreate = brandModel.create;
      const origFindById = brandModel.findById;

      try {
        settingModel.updateMany = async () => { throw new Error('ECONNREFUSED 127.0.0.1:3306'); };
        const resTitle = makeMockRes();
        await brandController.updateSectionTitle({ body: { home_brand_title_id: 'Merek' } }, resTitle);
        assert.equal(resTitle.redirectedTo.includes('ECONNREFUSED'), false);
        assert.equal(
          decodeURIComponent(resTitle.redirectedTo),
          '/admin/brands?error=Gagal memperbarui judul section merek.'
        );

        brandModel.create = async () => { throw new Error('ER_ACCESS_DENIED_ERROR'); };
        const resStoreDb = makeMockRes();
        await brandController.store({ body: { name: 'Brand A' } }, resStoreDb);
        assert.equal(resStoreDb.statusCode, 500);
        assert.equal(resStoreDb.rendered.view, 'admin/brands/create');
        assert.equal(resStoreDb.rendered.data.error, 'Gagal menyimpan merek.');

        brandModel.create = async () => { throw new AppValidationError('Logo wajib WebP.'); };
        const resStoreVal = makeMockRes();
        await brandController.store({ body: { name: 'Brand A' } }, resStoreVal);
        assert.equal(resStoreVal.statusCode, 400);
        assert.equal(resStoreVal.rendered.data.error, 'Gagal menyimpan merek: Logo wajib WebP.');

        brandModel.findById = async () => { throw new Error('SELECT * FROM brands'); };
        const resToggleJson = makeMockRes();
        await brandController.toggleStatus(
          { params: { id: '1' }, headers: { accept: 'application/json' } },
          resToggleJson
        );
        assert.equal(resToggleJson.statusCode, 500);
        assert.deepEqual(resToggleJson.jsonPayload, {
          success: false,
          message: 'Gagal mengubah status merek.'
        });
      } finally {
        settingModel.updateMany = origUpdateMany;
        brandModel.create = origCreate;
        brandModel.findById = origFindById;
      }
    });

    it('6c. aboutController and homeContentController mask DB errors and preserve controlled validation messages', async () => {
      const origTimelineFind = aboutTimelineModel.findById;
      const origAboutUpdate = aboutModel.updateAboutData;
      const origHomeUpdate = homeContentModel.updateHomeContent;

      try {
        aboutTimelineModel.findById = async () => { throw new Error('DB timeline fail'); };
        const resTabJson = makeMockRes();
        await aboutController.deleteTimeline(
          { params: { id: '1' }, xhr: true, headers: { accept: 'application/json' } },
          resTabJson
        );
        assert.equal(resTabJson.statusCode, 500);
        assert.deepEqual(resTabJson.jsonPayload, {
          success: false,
          message: 'Gagal memproses perubahan data.'
        });

        aboutTimelineModel.findById = async () => { throw new AppValidationError('Timeline terkunci.'); };
        const resTabVal = makeMockRes();
        await aboutController.deleteTimeline(
          { params: { id: '1' }, xhr: true, headers: { accept: 'application/json' } },
          resTabVal
        );
        assert.equal(resTabVal.statusCode, 400);
        assert.deepEqual(resTabVal.jsonPayload, { success: false, message: 'Timeline terkunci.' });

        aboutModel.updateAboutData = async () => { throw new Error('SQL leak about'); };
        const resAboutDb = makeMockRes();
        await aboutController.update({ body: {} }, resAboutDb);
        assert.equal(resAboutDb.redirectedTo.includes('SQL'), false);
        assert.equal(decodeURIComponent(resAboutDb.redirectedTo), '/admin/about?error=Gagal memperbarui konten.');

        const settingErr = new Error('Nilai wajib tepat 100%');
        settingErr.name = 'SettingValidationError';
        aboutModel.updateAboutData = async () => { throw settingErr; };
        const resAboutVal = makeMockRes();
        await aboutController.update({ body: {} }, resAboutVal);
        assert.equal(
          decodeURIComponent(resAboutVal.redirectedTo),
          '/admin/about?error=Gagal memperbarui konten: Nilai wajib tepat 100%'
        );

        homeContentModel.updateHomeContent = async () => { throw new Error('ER_NO_SUCH_TABLE'); };
        const resHomeDb = makeMockRes();
        await homeContentController.update({ body: {} }, resHomeDb);
        assert.equal(resHomeDb.redirectedTo.includes('ER_NO_SUCH_TABLE'), false);
        assert.equal(
          decodeURIComponent(resHomeDb.redirectedTo),
          '/admin/home-content?error=Gagal memperbarui konten.'
        );
      } finally {
        aboutTimelineModel.findById = origTimelineFind;
        aboutModel.updateAboutData = origAboutUpdate;
        homeContentModel.updateHomeContent = origHomeUpdate;
      }
    });
  });
});
