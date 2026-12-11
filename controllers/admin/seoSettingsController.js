import { getSettingsMap, SettingValidationError } from '../../services/settingService.js';
import { updatePageSeoSettings } from '../../services/settingSeoService.js';
import {
  SEO_PAGE_SLOTS,
  SEO_META_TITLE_MAX_LEN,
  SEO_META_DESC_MAX_LEN,
  SEO_FOCUS_KW_MAX_LEN,
  SEO_SECONDARY_KW_MAX_LEN,
  SEO_SECONDARY_KW_MAX_ITEMS
} from '../../utils/pageSeoMeta.js';
import { buildAllDefaultPageSeoMap } from '../../utils/seoDefaultResolver.js';
import logger from '../../utils/logger.js';

function formatSeoErrorMessage(err) {
  if (err instanceof SettingValidationError || err?.isValidationError) {
    return 'Gagal memperbarui SEO Settings: ' + err.message;
  }
  return 'Gagal memperbarui SEO Settings. Silakan coba lagi.';
}

export const seoSettingsController = {
  async index(req, res) {
    try {
      const settings = await getSettingsMap();
      const defaultPageSeoMap = buildAllDefaultPageSeoMap(settings);
      res.render('admin/seo-settings/index', {
        title: 'SEO Settings',
        pageTitle: 'SEO Settings',
        activeNav: 'seo-settings',
        settings,
        defaultPageSeoMap,
        seoPageSlots: SEO_PAGE_SLOTS,
        SEO_META_TITLE_MAX_LEN,
        SEO_META_DESC_MAX_LEN,
        SEO_FOCUS_KW_MAX_LEN,
        SEO_SECONDARY_KW_MAX_LEN,
        SEO_SECONDARY_KW_MAX_ITEMS,
        error: req.query.error || null,
        success: req.query.success || null,
        csrfToken: res.locals.csrfToken || ''
      });
    } catch (err) {
      logger.error('SEO settings index error:', err);
      res.redirect('/admin/dashboard?error=' + encodeURIComponent('Gagal memuat SEO Settings.'));
    }
  },

  async update(req, res) {
    try {
      await updatePageSeoSettings(req.body);
      logger.info('SEO page settings updated by ' + (req.user?.email || 'admin'));
      res.redirect('/admin/seo-settings?success=' + encodeURIComponent('Pengaturan SEO halaman berhasil diperbarui.'));
    } catch (err) {
      logger.error('SEO settings update error:', err);
      res.redirect('/admin/seo-settings?error=' + encodeURIComponent(formatSeoErrorMessage(err)));
    }
  }
};

export default seoSettingsController;
