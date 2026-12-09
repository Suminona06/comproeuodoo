import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SEO_PAGE_SLOTS,
  SEO_META_TITLE_MAX_LEN,
  SEO_META_DESC_MAX_LEN,
  SEO_OG_IMAGE_MAX_LEN
} from '../utils/pageSeoMeta.js';
import {
  validatePageSeoSettings,
  updatePageSeoSettings
} from '../services/settingSeoService.js';
import {
  SettingValidationError,
  buildSettingUpdates
} from '../services/settingService.js';
import settingController from '../controllers/admin/settingController.js';
import seoSettingsController from '../controllers/admin/seoSettingsController.js';
import settingModel from '../models/settingModel.js';

function hasAnyControlChar(value) {
  return [...value].some((ch) => ch.charCodeAt(0) <= 31 || ch.charCodeAt(0) === 127);
}

describe('T-516: settingSeoService, settingService & settingController', () => {
  it('validates all 25 whitelisted keys across 5 slots and accepts exact 70/160 boundaries', () => {
    const title70 = 'T'.repeat(SEO_META_TITLE_MAX_LEN);
    const desc160 = 'D'.repeat(SEO_META_DESC_MAX_LEN);
    const body = {};

    for (const slot of SEO_PAGE_SLOTS) {
      body[slot.keys.title_id] = `  ${title70}  `;
      body[slot.keys.title_en] = title70;
      body[slot.keys.desc_id] = `  ${desc160}  `;
      body[slot.keys.desc_en] = desc160;
      body[slot.keys.og_image] = `/uploads/seo/${slot.slot}-og.webp`;
    }

    const validated = validatePageSeoSettings(body);
    assert.equal(Object.keys(validated).length, 25);
    for (const slot of SEO_PAGE_SLOTS) {
      assert.equal(validated[slot.keys.title_id], title70);
      assert.equal(validated[slot.keys.title_en], title70);
      assert.equal(validated[slot.keys.desc_id], desc160);
      assert.equal(validated[slot.keys.desc_en], desc160);
      assert.equal(validated[slot.keys.og_image], `/uploads/seo/${slot.slot}-og.webp`);
    }
  });

  it('rejects titles > 70 chars and descriptions > 160 chars with SettingValidationError', () => {
    assert.throws(
      () => validatePageSeoSettings({ seo_meta_home_title_id: 'A'.repeat(SEO_META_TITLE_MAX_LEN + 1) }),
      (err) => err instanceof SettingValidationError
    );
    assert.throws(
      () => validatePageSeoSettings({ seo_meta_products_title_en: 'A'.repeat(SEO_META_TITLE_MAX_LEN + 1) }),
      (err) => err instanceof SettingValidationError
    );
    assert.throws(
      () => validatePageSeoSettings({ seo_meta_about_desc_id: 'B'.repeat(SEO_META_DESC_MAX_LEN + 1) }),
      (err) => err instanceof SettingValidationError
    );
    assert.throws(
      () => validatePageSeoSettings({ seo_meta_contact_desc_en: 'B'.repeat(SEO_META_DESC_MAX_LEN + 1) }),
      (err) => err instanceof SettingValidationError
    );
  });

  it('strips HTML tags and control characters before length check and accepts empty fallback', () => {
    const htmlWrapped70 = `<b>${'X'.repeat(SEO_META_TITLE_MAX_LEN)}</b>`;
    const htmlWrapped71 = `<b>${'X'.repeat(SEO_META_TITLE_MAX_LEN + 1)}</b>`;

    const clean = validatePageSeoSettings({
      seo_meta_home_title_id: `<strong>Judul</strong>\x00\x07\n\tAman`,
      seo_meta_home_title_en: htmlWrapped70,
      seo_meta_home_desc_id: '  <script>alert(1)</script> Deskripsi\r\nResmi\x7f  ',
      seo_meta_home_desc_en: '',
      seo_meta_home_og_image: '   '
    });

    assert.equal(clean.seo_meta_home_title_id.includes('<'), false);
    assert.equal(clean.seo_meta_home_title_id.includes('>'), false);
    assert.equal(hasAnyControlChar(clean.seo_meta_home_title_id), false);
    assert.equal(clean.seo_meta_home_title_en, 'X'.repeat(SEO_META_TITLE_MAX_LEN));
    assert.equal(hasAnyControlChar(clean.seo_meta_home_desc_id), false);
    assert.equal(clean.seo_meta_home_desc_id.includes('<script>'), false);
    assert.equal(clean.seo_meta_home_desc_en, '');
    assert.equal(clean.seo_meta_home_og_image, '');

    assert.throws(
      () => validatePageSeoSettings({ seo_meta_news_title_id: htmlWrapped71 }),
      (err) => err instanceof SettingValidationError
    );
  });

  it('accepts valid OG image paths/HTTPS URLs and rejects unsafe or non-image OG URLs', () => {
    const validUrls = [
      '',
      '/uploads/og-home.webp',
      '/images/hero-factory-precision.webp',
      '/uploads/banner.jpg',
      '/uploads/banner.jpeg',
      '/uploads/banner.png',
      '/uploads/banner.avif',
      'https://cdn.euodoo.co.id/assets/og-1200x630.webp'
    ];
    for (const url of validUrls) {
      const res = validatePageSeoSettings({ seo_meta_about_og_image: `  ${url}  ` });
      assert.equal(res.seo_meta_about_og_image, url.trim());
    }

    const dangerousUrls = [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:image/png;base64,iVBORw0KGgo=',
      'data:text/html,<script>alert(1)</script>',
      'http://cdn.euodoo.co.id/og.webp',
      '/uploads/../secret.webp',
      '/images/../../etc/passwd.png',
      '//evil.com/og.webp',
      '/uploads/document.pdf',
      '/uploads/script.svg',
      `/uploads/${'a'.repeat(SEO_OG_IMAGE_MAX_LEN)}.webp`,
      'https://cdn.euodoo.co.id/og\n.webp',
      { nested: '/uploads/og.webp' }
    ];
    for (const badUrl of dangerousUrls) {
      assert.throws(
        () => validatePageSeoSettings({ seo_meta_home_og_image: badUrl }),
        (err) => err instanceof SettingValidationError,
        `Expected rejection for OG image: ${String(badUrl)}`
      );
    }
  });

  it('ignores foreign keys outside the 25-key whitelist in validatePageSeoSettings', () => {
    const validated = validatePageSeoSettings({
      seo_meta_home_title_id: 'Euodoo Plastic',
      seo_meta_capabilities_title_id: 'Should be ignored',
      seo_meta_unknown_title_id: 'Should be ignored',
      seo_meta_home_extra: 'Should be ignored',
      admin_password_hash: 'ignored'
    });

    assert.deepEqual(validated, {
      seo_meta_home_title_id: 'Euodoo Plastic'
    });
  });

  it('persists validated SEO keys via updatePageSeoSettings with cache invalidation and isolates settingService', async () => {
    const siteUpdates = await buildSettingUpdates(
      {
        body: {
          company_name: 'PT Euodoo Plastic',
          seo_meta_products_title_id: 'Ignored from /admin/settings'
        }
      },
      ['company_name']
    );
    assert.equal(siteUpdates.company_name, 'PT Euodoo Plastic');
    assert.equal(siteUpdates.seo_meta_products_title_id, undefined);

    let persisted = null;
    let cacheCleared = false;
    await updatePageSeoSettings(
      {
        seo_meta_about_title_en: 'About PT Euodoo Plastic',
        seo_meta_about_desc_en: 'Indonesian biodegradable packaging manufacturer.',
        unknown_seo_key: 'ignored'
      },
      {
        settingModel: {
          updateMany: async (data) => {
            persisted = data;
          }
        },
        clearSettingsCache: () => {
          cacheCleared = true;
        }
      }
    );

    assert.equal(persisted.seo_meta_about_title_en, 'About PT Euodoo Plastic');
    assert.equal(persisted.seo_meta_about_desc_en, 'Indonesian biodegradable packaging manufacturer.');
    assert.equal(persisted.unknown_seo_key, undefined);
    assert.equal(cacheCleared, true);
  });

  it('renders /admin/seo-settings in seoSettingsController, excludes seoPageSlots from settingController, and redirects validation error', async () => {
    const origGetAllAsMap = settingModel.getAllAsMap;
    settingModel.getAllAsMap = async () => ({ company_name: 'PT Euodoo Plastic' });

    let seoView = '';
    let seoLocals = null;
    let settingsLocals = null;
    try {
      await seoSettingsController.index(
        { query: {} },
        {
          locals: { csrfToken: 'test-csrf' },
          render: (view, locals) => {
            seoView = view;
            seoLocals = locals;
          },
          redirect: () => {
            throw new Error('Unexpected redirect in seoSettingsController.index');
          }
        }
      );
      await settingController.index(
        { query: {} },
        {
          locals: { csrfToken: 'test-csrf' },
          render: (_view, locals) => {
            settingsLocals = locals;
          },
          redirect: () => {
            throw new Error('Unexpected redirect in settingController.index');
          }
        }
      );
    } finally {
      settingModel.getAllAsMap = origGetAllAsMap;
    }

    assert.equal(seoView, 'admin/seo-settings/index');
    assert.equal(seoLocals.activeNav, 'seo-settings');
    assert.equal(seoLocals.seoPageSlots, SEO_PAGE_SLOTS);
    assert.equal(seoLocals.SEO_META_TITLE_MAX_LEN, SEO_META_TITLE_MAX_LEN);
    assert.equal(seoLocals.SEO_META_DESC_MAX_LEN, SEO_META_DESC_MAX_LEN);
    assert.equal(settingsLocals.seoPageSlots, undefined);

    let redirectUrl = '';
    await seoSettingsController.update(
      {
        body: { seo_meta_home_title_id: 'Z'.repeat(SEO_META_TITLE_MAX_LEN + 1) },
        user: { email: 'superadmin@euodoo.com' }
      },
      {
        redirect: (url) => {
          redirectUrl = url;
        }
      }
    );
    assert.ok(redirectUrl.startsWith('/admin/seo-settings?error='), `Expected /admin/seo-settings?error= redirect, got: ${redirectUrl}`);
  });
});
