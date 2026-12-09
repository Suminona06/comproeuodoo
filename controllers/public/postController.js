import {
  getNewsListData,
  buildNewsFallbackPayload,
  getPostDetailData,
  buildPostErrorData
} from '../../services/publicPostService.js';
import { resolveBaseUrl } from '../../middleware/seoMiddleware.js';
import { localizePath } from '../../utils/localeUrl.js';
import { isAllowedSeoOgImageUrl } from '../../utils/pageSeoMeta.js';
import logger from '../../utils/logger.js';

const MAX_META_DESC_LENGTH = 160;

function buildContext(res) {
  return {
    currentLang: res.locals?.currentLang,
    settings: res.locals?.settings,
    t: res.locals?.t
  };
}

function isAjaxRequest(req) {
  return Boolean(req.xhr || req.headers?.accept?.includes('application/json') || req.query?.ajax === '1');
}

function stripMetaText(rawValue) {
  return String(rawValue || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_META_DESC_LENGTH);
}

function resolveArticleMetaDesc(post, lang) {
  const raw = lang === 'en'
    ? (post.meta_description_en || post.excerpt_en || post.meta_description_id || post.excerpt_id)
    : (post.meta_description_id || post.excerpt_id);
  return stripMetaText(raw);
}

function pickValidArticleOgImage(rawOg) {
  const trimmed = String(rawOg || '').trim();
  return trimmed && isAllowedSeoOgImageUrl(trimmed) ? trimmed : '';
}

function resolveArticleOgImage(req, post) {
  const rawImg = pickValidArticleOgImage(post.og_image) || String(post.cover_image || '').trim();
  if (!rawImg) return '';
  if (rawImg.startsWith('/') && !rawImg.startsWith('//')) {
    const cleanBase = String(resolveBaseUrl(req) || '').trim().replace(/\/+$/, '');
    return cleanBase ? `${cleanBase}${rawImg}` : rawImg;
  }
  return rawImg;
}

function applySeoTextFields(seo, title, description) {
  if (title) {
    seo.title = title;
    seo.ogTitle = title;
  }
  if (description) {
    seo.description = description;
    seo.ogDescription = description;
  }
}

function applyArticleDetailSeo(req, res, viewData, lang) {
  const seo = res.locals?.seo;
  if (!seo || !viewData) return;
  const post = viewData.post || {};
  applySeoTextFields(seo, viewData.title, resolveArticleMetaDesc(post, lang));
  const ogImage = resolveArticleOgImage(req, post);
  if (ogImage) seo.ogImage = ogImage;
  if (post.canonical_url) seo.canonicalUrl = post.canonical_url;
}

export const postController = {
  async index(req, res) {
    const context = buildContext(res);
    const isAjax = isAjaxRequest(req);
    try {
      const { ajaxPayload, viewData } = await getNewsListData(req.query, context);
      if (isAjax) return res.json(ajaxPayload);
      return res.render('public/news', viewData);
    } catch (err) {
      logger.error('Public postController.index error:', { message: err.message, stack: err.stack });
      if (isAjax) return res.status(500).json({ success: false, message: 'Server error' });
      return res.status(500).render('public/news', buildNewsFallbackPayload(context));
    }
  },

  async detail(req, res) {
    const context = buildContext(res);
    try {
      const result = await getPostDetailData(req.params.slug, context);
      if (result.status === 'redirect') {
        const targetUrl = localizePath(result.redirectUrl, context.currentLang);
        logger.info(`Redirecting 301 from ${localizePath(`/news/${result.slug}`, context.currentLang)} to ${targetUrl}`);
        return res.redirect(301, targetUrl);
      }
      if (result.status === 'not_found') {
        return res.status(404).render('public/404', result.notFoundData);
      }
      applyArticleDetailSeo(req, res, result.viewData, context.currentLang);
      return res.render('public/news-detail', result.viewData);
    } catch (err) {
      logger.error('Public postController.detail error:', { message: err.message, stack: err.stack });
      return res.status(500).render('public/404', buildPostErrorData(context));
    }
  }
};

export default postController;
