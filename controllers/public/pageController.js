import {
  getAboutPageData,
  buildAboutFallbackPayload
} from '../../services/publicPageService.js';
import { buildLegalPagePayload } from '../../services/publicLegalService.js';
import logger from '../../utils/logger.js';

function buildContext(res) {
  return {
    currentLang: res.locals?.currentLang,
    settings: res.locals?.settings,
    t: res.locals?.t
  };
}

function resolveHomeUrl(seo) {
  try {
    const origin = new URL(seo.canonicalUrl).origin;
    return seo.currentLang === 'en' ? `${origin}/en` : origin;
  } catch {
    return seo.currentLang === 'en' ? '/en' : '/';
  }
}

function applyLegalSeo(res, payload) {
  const seo = res.locals?.seo;
  if (!seo) return;
  seo.title = payload.metaTitle;
  seo.description = payload.metaDescription;
  seo.ogTitle = payload.metaTitle;
  seo.ogDescription = payload.metaDescription;
  if (typeof seo.buildBreadcrumbSchema !== 'function' || typeof seo.addSchema !== 'function') return;
  const homeLabel = typeof res.locals?.t === 'function' ? res.locals.t('legal.breadcrumb_home') : 'Beranda';
  seo.addSchema(seo.buildBreadcrumbSchema([
    { name: homeLabel, url: resolveHomeUrl(seo) },
    { name: payload.title, url: seo.canonicalUrl }
  ]));
}

function renderLegalPage(docType, req, res) {
  const legal = buildLegalPagePayload(docType, buildContext(res));
  applyLegalSeo(res, legal);
  return res.render('public/legal', {
    title: legal.metaTitle,
    path: legal.path,
    legal
  });
}

export const pageController = {
  async about(req, res) {
    const context = buildContext(res);
    try {
      const viewData = await getAboutPageData(context);
      return res.render('public/about', viewData);
    } catch (err) {
      logger.error('Public pageController.about error:', { message: err.message, stack: err.stack });
      return res.status(500).render('public/about', buildAboutFallbackPayload(context));
    }
  },
  terms(req, res) {
    return renderLegalPage('terms', req, res);
  },
  privacy(req, res) {
    return renderLegalPage('privacy', req, res);
  }
};

export default pageController;
