import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CONTACT_ICONS,
  CONTACT_ICON_KEYS,
  DEFAULT_OFFICE_ICON,
  DEFAULT_FACTORY_ICON,
  CONTACT_BADGE_MAX_LEN,
  isValidContactIconKey,
  resolveContactIconKey,
  getContactIconSvg
} from '../utils/contactIcons.js';
import {
  SettingValidationError,
  buildSettingUpdates
} from '../services/settingService.js';
import {
  buildLocationCardAppearance,
  getContactPageData,
  buildContactFallbackPayload
} from '../services/publicContactService.js';

const EXPECTED_ICON_KEYS = [
  'factory',
  'building',
  'warehouse',
  'briefcase',
  'map-pin',
  'home',
  'truck',
  'store'
];

const ID_DICT = {
  'contact.page_title': 'Hubungi Kami',
  'contact.err_system_load': 'Gagal memuat halaman',
  'contact.badge_head_office': 'Kantor Pusat & Sales',
  'contact.badge_factory': 'Pabrik Manufaktur & Gudang'
};

const EN_DICT = {
  'contact.page_title': 'Contact Us',
  'contact.err_system_load': 'Failed to load page',
  'contact.badge_head_office': 'Corporate Head Office',
  'contact.badge_factory': 'Manufacturing Plant'
};

const makeTranslator = (dict) => (key) => dict[key] || key;

describe('Contact Card CMS Unit Tests (T-504)', () => {
  describe('1. utils/contactIcons.js', () => {
    it('exports 8 curated icon keys and default constants', () => {
      assert.equal(DEFAULT_OFFICE_ICON, 'building');
      assert.equal(DEFAULT_FACTORY_ICON, 'factory');
      assert.equal(CONTACT_BADGE_MAX_LEN, 60);
      assert.deepEqual(CONTACT_ICON_KEYS, EXPECTED_ICON_KEYS);
      assert.equal(Object.keys(CONTACT_ICONS).length, 8);
    });

    it('accepts all 8 curated keys and rejects foreign keys or raw SVG', () => {
      for (const key of EXPECTED_ICON_KEYS) {
        assert.equal(isValidContactIconKey(key), true);
        const entry = CONTACT_ICONS[key];
        assert.ok(entry.label_id && entry.label_en);
        assert.ok(entry.svg.startsWith('<svg ') && entry.svg.includes('aria-hidden="true"'));
      }
      assert.equal(isValidContactIconKey('alien'), false);
      assert.equal(isValidContactIconKey('<svg><path d="M0 0"/></svg>'), false);
      assert.equal(isValidContactIconKey(''), false);
      assert.equal(isValidContactIconKey(null), false);
      assert.equal(isValidContactIconKey('__proto__'), false);
    });

    it('resolves fallback defaults and injects sanitized class names into SVG', () => {
      assert.equal(resolveContactIconKey('invalid', DEFAULT_OFFICE_ICON), 'building');
      assert.equal(resolveContactIconKey(undefined, DEFAULT_FACTORY_ICON), 'factory');
      assert.equal(resolveContactIconKey('truck', DEFAULT_OFFICE_ICON), 'truck');

      const svg = getContactIconSvg('invalid', 'cf-office-icon-svg', DEFAULT_FACTORY_ICON);
      assert.ok(svg.includes('class="cf-office-icon-svg"'));
      assert.ok(svg.includes('M2 20a2 2 0 0 0 2 2h16'));

      const cleanQuoteSvg = getContactIconSvg('home', 'my-icon" onclick="alert(1)', DEFAULT_OFFICE_ICON);
      assert.ok(!cleanQuoteSvg.includes('onclick="alert(1)"'));
    });
  });

  describe('2. services/settingService.js', () => {
    it('saves valid icon keys, defaults empty icons, and strips HTML from badges <= 60 chars', async () => {
      const updates = await buildSettingUpdates(
        {
          body: {
            office_card_icon: 'truck',
            factory_card_icon: '  ',
            office_badge_id: '  <b>Kantor</b> Pusat  ',
            office_badge_en: 'Regional <i>Sales</i> Hub',
            factory_badge_id: 'Gudang Utama',
            factory_badge_en: '   '
          },
          files: {}
        },
        []
      );

      assert.equal(updates.office_card_icon, 'truck');
      assert.equal(updates.factory_card_icon, 'factory');
      assert.equal(updates.office_badge_id, 'Kantor Pusat');
      assert.equal(updates.office_badge_en, 'Regional Sales Hub');
      assert.equal(updates.factory_badge_id, 'Gudang Utama');
      assert.equal(updates.factory_badge_en, '');
    });

    it('throws SettingValidationError for foreign icon keys, raw SVG, or badges > 60 chars', async () => {
      await assert.rejects(
        () => buildSettingUpdates({ body: { office_card_icon: 'rocket' }, files: {} }, []),
        SettingValidationError
      );
      await assert.rejects(
        () => buildSettingUpdates({ body: { factory_card_icon: '<svg></svg>' }, files: {} }, []),
        SettingValidationError
      );
      await assert.rejects(
        () => buildSettingUpdates({ body: { office_badge_id: 'A'.repeat(61) }, files: {} }, []),
        SettingValidationError
      );
      await assert.rejects(
        () => buildSettingUpdates({ body: { factory_badge_en: 'B'.repeat(61) }, files: {} }, []),
        SettingValidationError
      );
    });
  });

  describe('3. services/publicContactService.js', () => {
    it('falls back to default building/factory icons and i18n badges when settings are empty', () => {
      const idAppearance = buildLocationCardAppearance({}, 'id', makeTranslator(ID_DICT));
      assert.ok(idAppearance.officeIconSvg.includes('class="cf-office-icon-svg"'));
      assert.ok(idAppearance.officeIconSvg.includes('M6 22V4'));
      assert.ok(idAppearance.factoryIconSvg.includes('M2 20a2 2 0 0 0 2 2h16'));
      assert.equal(idAppearance.officeBadge, 'Kantor Pusat & Sales');
      assert.equal(idAppearance.factoryBadge, 'Pabrik Manufaktur & Gudang');

      const enAppearance = buildLocationCardAppearance(null, 'en', makeTranslator(EN_DICT));
      assert.equal(enAppearance.officeBadge, 'Corporate Head Office');
      assert.equal(enAppearance.factoryBadge, 'Manufacturing Plant');
    });

    it('renders custom icons and localized ID/EN badges with per-language fallback', () => {
      const settings = {
        office_card_icon: 'briefcase',
        factory_card_icon: 'warehouse',
        office_badge_id: '  Kantor Pemasaran  ',
        office_badge_en: 'Marketing Office',
        factory_badge_id: '',
        factory_badge_en: '  Bandung Plant  '
      };

      const idRes = buildLocationCardAppearance(settings, 'id', makeTranslator(ID_DICT));
      assert.ok(idRes.officeIconSvg.includes('M16 21V5'));
      assert.ok(idRes.factoryIconSvg.includes('M22 8.35V20'));
      assert.equal(idRes.officeBadge, 'Kantor Pemasaran');
      assert.equal(idRes.factoryBadge, 'Pabrik Manufaktur & Gudang');

      const enRes = buildLocationCardAppearance(settings, 'en', makeTranslator(EN_DICT));
      assert.equal(enRes.officeBadge, 'Marketing Office');
      assert.equal(enRes.factoryBadge, 'Bandung Plant');
    });

    it('includes locationAppearance in getContactPageData and buildContactFallbackPayload', async () => {
      const deps = {
        productModel: { async findAll() { return []; } },
        pageHeroBannerModel: { async getByPageKey() { return null; } }
      };
      const context = {
        currentLang: 'en',
        settings: { office_card_icon: 'store', factory_badge_en: 'Main Plant' },
        t: makeTranslator(EN_DICT)
      };

      const pageData = await getContactPageData({}, context, deps);
      assert.ok(pageData.locationAppearance.officeIconSvg.includes('M4 12v8'));
      assert.equal(pageData.locationAppearance.officeBadge, 'Corporate Head Office');
      assert.equal(pageData.locationAppearance.factoryBadge, 'Main Plant');

      const fallback = buildContactFallbackPayload(context);
      assert.ok(fallback.locationAppearance.officeIconSvg.includes('M4 12v8'));
      assert.equal(fallback.locationAppearance.factoryBadge, 'Main Plant');
    });
  });
});
