import {
  getSettingsMap,
  updateSettings,
  SettingValidationError,
  parseAndValidateGoogleMapsUrl,
  parseAndValidateWhatsAppNumbers
} from '../../services/settingService.js';
import {
  CONTACT_ICONS,
  CONTACT_ICON_KEYS,
  DEFAULT_OFFICE_ICON,
  DEFAULT_FACTORY_ICON,
  CONTACT_BADGE_MAX_LEN,
  getContactIconSvg
} from '../../utils/contactIcons.js';
import {
  SEO_PAGE_SLOTS,
  SEO_META_TITLE_MAX_LEN,
  SEO_META_DESC_MAX_LEN
} from '../../utils/pageSeoMeta.js';
import logger from '../../utils/logger.js';

export { parseAndValidateGoogleMapsUrl, parseAndValidateWhatsAppNumbers };

const TEXT_SETTING_KEYS = [
  'company_name', 'company_tagline_id', 'company_tagline_en',
  'company_phone', 'company_email',
  'office_name_id', 'office_name_en', 'office_address', 'office_city', 'office_phone', 'office_fax', 'office_email',
  'factory_name_id', 'factory_name_en', 'factory_address', 'factory_city', 'factory_phone', 'factory_fax', 'factory_email',
  'factory_working_hours_id', 'factory_working_hours_en',
  'whatsapp_default_message', 'whatsapp_button_theme', 'whatsapp_floating_enabled'
];

function formatSettingErrorMessage(err) {
  if (err instanceof SettingValidationError || err?.isValidationError) {
    return 'Gagal memperbarui pengaturan: ' + err.message;
  }
  return 'Gagal memperbarui pengaturan. Silakan coba lagi.';
}

export const settingController = {
  async index(req, res) {
    try {
      const settings = await getSettingsMap();
      res.render('admin/settings/index', {
        title: 'Pengaturan Situs & Kontak',
        pageTitle: 'Pengaturan Situs & Kontak',
        activeNav: 'settings',
        settings,
        contactIcons: CONTACT_ICONS,
        contactIconKeys: CONTACT_ICON_KEYS,
        DEFAULT_OFFICE_ICON,
        DEFAULT_FACTORY_ICON,
        CONTACT_BADGE_MAX_LEN,
        getContactIconSvg,
        seoPageSlots: SEO_PAGE_SLOTS,
        SEO_META_TITLE_MAX_LEN,
        SEO_META_DESC_MAX_LEN,
        error: req.query.error || null,
        success: req.query.success || null,
        csrfToken: res.locals.csrfToken || ''
      });
    } catch (err) {
      logger.error('Setting index error:', err);
      res.redirect('/admin/dashboard?error=' + encodeURIComponent('Gagal memuat pengaturan.'));
    }
  },

  async update(req, res) {
    try {
      await updateSettings(req, TEXT_SETTING_KEYS);
      logger.info('Settings updated successfully by ' + (req.user?.email || 'admin'));
      res.redirect('/admin/settings?success=' + encodeURIComponent('Pengaturan situs berhasil diperbarui.'));
    } catch (err) {
      logger.error('Setting update error:', err);
      res.redirect('/admin/settings?error=' + encodeURIComponent(formatSettingErrorMessage(err)));
    }
  }
};

export default settingController;
