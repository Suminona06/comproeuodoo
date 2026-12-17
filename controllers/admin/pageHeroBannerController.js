import {
  ALLOWED_PAGE_KEYS,
  listPageHeroBanners,
  updatePageHeroBanner
} from '../../services/pageHeroBannerService.js';
import logger from '../../utils/logger.js';

const DEFAULT_TAB = 'hbn-tab-about';
const ALLOWED_TABS = new Set(['hbn-tab-about', 'hbn-tab-products', 'hbn-tab-news', 'hbn-tab-contact']);
const ALLOWED_PAGE_KEY_SET = new Set(ALLOWED_PAGE_KEYS);

const resolveActiveTab = (rawTab) =>
  (typeof rawTab === 'string' && ALLOWED_TABS.has(rawTab) ? rawTab : DEFAULT_TAB);

function heroRedirect(res, type, message, pageKey) {
  const tabParam = ALLOWED_PAGE_KEY_SET.has(pageKey) ? `&tab=hbn-tab-${pageKey}` : '';
  return res.redirect(`/admin/hero-banners?${type}=${encodeURIComponent(message)}${tabParam}`);
}

export const pageHeroBannerController = {
  async index(req, res) {
    try {
      const banners = await listPageHeroBanners();
      res.render('admin/hero-banners/index', {
        title: 'Hero Banner Per Halaman - PT Euodoo CMS',
        pageTitle: 'Hero Banner Per Halaman Publik',
        activeNav: 'hero-banners',
        activeTab: resolveActiveTab(req.query?.tab),
        banners,
        csrfToken: res.locals.csrfToken || '',
        error: req.query?.error || null,
        success: req.query?.success || null
      });
    } catch (err) {
      logger.error('pageHeroBannerController.index error:', err);
      res.redirect('/admin/dashboard?error=' + encodeURIComponent('Gagal memuat hero banner per halaman.'));
    }
  },

  async update(req, res) {
    const pageKey = req.params?.pageKey;
    try {
      const result = await updatePageHeroBanner(pageKey, req.body, req.file);
      if (result.status === 'validation_error') {
        return heroRedirect(res, 'error', result.error, pageKey);
      }

      logger.info(`Hero banner for page '${pageKey}' updated successfully by ${req.user?.email || 'admin'}`);
      return heroRedirect(res, 'success', result.message, pageKey);
    } catch (err) {
      logger.error('pageHeroBannerController.update error:', err);
      return heroRedirect(res, 'error', 'Gagal memperbarui hero banner.', pageKey);
    }
  }
};

export default pageHeroBannerController;
