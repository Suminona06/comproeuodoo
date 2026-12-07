import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, it, beforeEach, afterEach } from 'node:test';
import ejs from 'ejs';
import { seoMiddleware } from '../middleware/seoMiddleware.js';
import { homeController } from '../controllers/public/homeController.js';
import { pageController } from '../controllers/public/pageController.js';
import bannerModel from '../models/bannerModel.js';
import brandModel from '../models/brandModel.js';
import postModel from '../models/postModel.js';
import homeContentModel from '../models/homeContentModel.js';
import productCategoryModel from '../models/productCategoryModel.js';
import aboutModel from '../models/aboutModel.js';
import pageHeroBannerModel from '../models/pageHeroBannerModel.js';
import aboutGalleryModel from '../models/aboutGalleryModel.js';
import aboutStatsModel from '../models/aboutStatsModel.js';
import aboutTimelineModel from '../models/aboutTimelineModel.js';
import capabilityModel from '../models/capabilityModel.js';

const HEAD_TEMPLATE_PATH = path.resolve('views/partials/head.ejs');

function loadResolvePublicPageKey() {
  const source = fs.readFileSync(HEAD_TEMPLATE_PATH, 'utf8');
  const scriptBlocks = [...source.matchAll(/<%([\s\S]*?)%>/g)]
    .map((m) => m[1])
    .filter((block) => !block.startsWith('=') && !block.startsWith('-'));
  const helperBlock = scriptBlocks.find((block) => block.includes('function stripEnPrefix'));
  const targetBlock = scriptBlocks.find((block) => block.includes('function resolvePublicPageKey'));
  assert.ok(helperBlock && targetBlock, 'stripEnPrefix and resolvePublicPageKey functions must exist in head.ejs');

  const context = {};
  const wrapped = `${helperBlock}\n${targetBlock}\nthis.__resolvePublicPageKey = resolvePublicPageKey;\nthis.__PUBLIC_PAGE_STYLES = PUBLIC_PAGE_STYLES;`;
  vm.runInNewContext(wrapped, context);
  return {
    resolvePublicPageKey: context.__resolvePublicPageKey,
    PUBLIC_PAGE_STYLES: context.__PUBLIC_PAGE_STYLES
  };
}

function renderHead(locals = {}) {
  return ejs.renderFile(HEAD_TEMPLATE_PATH, locals);
}

function extractTagContent(html, regex) {
  const match = html.match(regex);
  return match ? match[1] : null;
}

function runSeoMiddleware({ originalUrl, lang, canonicalPath, settings = {} }) {
  const req = {
    originalUrl,
    lang,
    canonicalPath,
    cookies: {},
    protocol: 'https',
    headers: {},
    get: () => 'euodoo.co.id'
  };
  const res = {
    locals: {
      settings,
      currentLang: lang,
      canonicalPath,
      t: (key) => key
    }
  };
  seoMiddleware(req, res, () => {});
  return { req, res };
}

describe('T-514: head.ejs resolvePublicPageKey() & alternateUrls without ?lang=', () => {
  it('resolves all /en routes to correct PUBLIC_PAGE_STYLES key instead of 404', () => {
    const { resolvePublicPageKey } = loadResolvePublicPageKey();
    const cases = [
      ['', '/en', 'home'],
      ['', '/en/', 'home'],
      ['', '/en/products', 'products'],
      ['', '/en/products/x', 'product-detail'],
      ['', '/en/about', 'about'],
      ['', '/en/capabilities', 'capabilities'],
      ['', '/en/news', 'news'],
      ['', '/en/news/x', 'news-detail'],
      ['', '/en/contact', 'contact'],
      ['', '/', 'home'],
      ['', '', 'home'],
      ['', '/products', 'products'],
      ['', '/products/x', 'product-detail'],
      ['', '/about', 'about'],
      ['', '/capabilities', 'capabilities'],
      ['', '/news', 'news'],
      ['', '/news/x', 'news-detail'],
      ['', '/contact', 'contact'],
      ['', '/en/unknown-page', '404'],
      ['', '/entertainment', '404'],
      ['about', '/en/unknown-page', 'about']
    ];

    for (const [explicitStyle, routePath, expected] of cases) {
      assert.equal(
        resolvePublicPageKey(explicitStyle, routePath),
        expected,
        `resolvePublicPageKey(${JSON.stringify(explicitStyle)}, ${JSON.stringify(routePath)}) should be ${expected}`
      );
    }
  });

  it('renders route-specific CSS stylesheets for /en routes via ejs.renderFile', async () => {
    const routeExpectations = [
      ['/en', 'home-hero.css'],
      ['/en/about', 'about-story.css'],
      ['/en/products', 'products-catalog.css'],
      ['/en/products/hdpe-bag', 'product-detail-core.css'],
      ['/en/news', 'news-listing.css'],
      ['/en/news/oxium-eco', 'news-detail.css'],
      ['/en/contact', 'contact-page.css']
    ];

    for (const [routePath, expectedCss] of routeExpectations) {
      const html = await renderHead({ pageStyle: '', path: routePath, currentLang: 'en' });
      assert.equal(
        html.includes(`/css/components/${expectedCss}`),
        true,
        `Expected ${expectedCss} when rendering head.ejs for path ${routePath}`
      );
    }
  });

  it('removes ?lang=id and ?lang=en fallback from alternate links when seo.alternateUrls is absent', async () => {
    const homeEnHtml = await renderHead({ path: '/en', currentLang: 'en' });
    assert.equal(homeEnHtml.includes('?lang='), false, 'Must not contain ?lang= on /en fallback');
    assert.match(homeEnHtml, /<link rel="alternate" hreflang="id" href="\/">/);
    assert.match(homeEnHtml, /<link rel="alternate" hreflang="en" href="\/en">/);
    assert.match(homeEnHtml, /<link rel="alternate" hreflang="x-default" href="\/">/);

    const aboutHtml = await renderHead({ path: '/en/about', currentLang: 'en' });
    assert.equal(aboutHtml.includes('?lang='), false, 'Must not contain ?lang= on /en/about fallback');
    assert.match(aboutHtml, /<link rel="alternate" hreflang="id" href="\/about">/);
    assert.match(aboutHtml, /<link rel="alternate" hreflang="en" href="\/en\/about">/);
    assert.match(aboutHtml, /<link rel="alternate" hreflang="x-default" href="\/about">/);

    const absHtml = await renderHead({
      seo: { canonicalUrl: 'https://euodoo.co.id/en/products' },
      currentLang: 'en'
    });
    assert.equal(absHtml.includes('?lang='), false, 'Must not contain ?lang= with absolute canonicalUrl');
    assert.match(absHtml, /<link rel="alternate" hreflang="id" href="https:\/\/euodoo\.co\.id\/products">/);
    assert.match(absHtml, /<link rel="alternate" hreflang="en" href="https:\/\/euodoo\.co\.id\/en\/products">/);
  });
});

describe('T-514: head.ejs metadata priority, propagation, and empty fallbacks', () => {
  it('propagates custom CMS seo.title (exact without suffix), seo.description, and absolute seo.ogImage to title, meta, og:*, and twitter:*', async () => {
    const html = await renderHead({
      currentLang: 'en',
      path: '/en/about',
      title: 'About Us | PT Euodoo Plastic',
      metaDescription: 'Controller description',
      ogImage: '/images/fallback-og.webp',
      settings: {
        meta_title_en: 'Settings EN Title',
        meta_description_en: 'Settings EN Description'
      },
      seo: {
        title: 'Custom About Title',
        description: 'Custom About Description',
        ogImage: 'https://euodoo.co.id/uploads/settings/about-og.webp',
        canonicalUrl: 'https://euodoo.co.id/en/about',
        alternateUrls: {
          id: 'https://euodoo.co.id/about',
          en: 'https://euodoo.co.id/en/about',
          xDefault: 'https://euodoo.co.id/about'
        }
      }
    });

    assert.equal(extractTagContent(html, /<title>(.*?)<\/title>/), 'Custom About Title');
    assert.equal(extractTagContent(html, /<meta name="description" content="([^"]*)">/), 'Custom About Description');
    assert.equal(extractTagContent(html, /<meta property="og:title" content="([^"]*)">/), 'Custom About Title');
    assert.equal(extractTagContent(html, /<meta property="og:description" content="([^"]*)">/), 'Custom About Description');
    assert.equal(extractTagContent(html, /<meta property="og:image" content="([^"]*)">/), 'https://euodoo.co.id/uploads/settings/about-og.webp');
    assert.equal(extractTagContent(html, /<meta name="twitter:title" content="([^"]*)">/), 'Custom About Title');
    assert.equal(extractTagContent(html, /<meta name="twitter:description" content="([^"]*)">/), 'Custom About Description');
    assert.equal(extractTagContent(html, /<meta name="twitter:image" content="([^"]*)">/), 'https://euodoo.co.id/uploads/settings/about-og.webp');
    assert.equal(html.includes('?lang='), false);
  });

  it('falls back cleanly from empty seo fields -> controller -> settings -> brand default', async () => {
    const controllerFallbackHtml = await renderHead({
      currentLang: 'id',
      path: '/',
      title: 'PT Euodoo Plastic | Manufaktur Kemasan',
      metaDescription: 'Controller desc',
      ogImage: '/uploads/custom-entity.webp',
      settings: {
        meta_title_id: 'Settings ID Title',
        meta_description_id: 'Settings ID Desc'
      },
      seo: {
        title: '',
        description: '',
        ogTitle: '',
        ogDescription: '',
        ogImage: ''
      }
    });

    assert.equal(extractTagContent(controllerFallbackHtml, /<title>(.*?)<\/title>/), 'PT Euodoo Plastic | Manufaktur Kemasan');
    assert.equal(extractTagContent(controllerFallbackHtml, /<meta property="og:title" content="([^"]*)">/), 'PT Euodoo Plastic | Manufaktur Kemasan');
    assert.equal(extractTagContent(controllerFallbackHtml, /<meta name="description" content="([^"]*)">/), 'Controller desc');
    assert.equal(extractTagContent(controllerFallbackHtml, /<meta property="og:image" content="([^"]*)">/), '/uploads/custom-entity.webp');

    const settingsFallbackHtml = await renderHead({
      currentLang: 'en',
      path: '/en',
      settings: {
        meta_title_en: 'Global EN Settings Title',
        meta_description_en: 'Global EN Settings Desc'
      }
    });
    assert.equal(extractTagContent(settingsFallbackHtml, /<title>(.*?)<\/title>/), 'Global EN Settings Title');
    assert.equal(extractTagContent(settingsFallbackHtml, /<meta name="description" content="([^"]*)">/), 'Global EN Settings Desc');

    const brandFallbackHtml = await renderHead({});
    assert.match(extractTagContent(brandFallbackHtml, /<title>(.*?)<\/title>/), /PT Euodoo Plastic/);
    assert.equal(extractTagContent(brandFallbackHtml, /<meta property="og:image" content="([^"]*)">/), '/images/hero-factory-precision.webp');
  });
});

describe('T-514: homeController & pageController integration with seoMiddleware', () => {
  let prevBaseUrl;
  const originals = {};

  beforeEach(() => {
    prevBaseUrl = process.env.APP_BASE_URL;
    process.env.APP_BASE_URL = 'https://euodoo.co.id';

    originals.bannerFindAll = bannerModel.findAll;
    originals.brandFindAll = brandModel.findAll;
    originals.postFindAll = postModel.findAll;
    originals.getHomeContentData = homeContentModel.getHomeContentData;
    originals.getHomepageCategories = productCategoryModel.getHomepageCategories;
    originals.getAboutData = aboutModel.getAboutData;
    originals.getHeroBanner = pageHeroBannerModel.getByPageKey;
    originals.galleryFindAll = aboutGalleryModel.findAll;
    originals.statsFindAll = aboutStatsModel.findAll;
    originals.timelineFindAll = aboutTimelineModel.findAll;
    originals.getGalleryHeader = aboutModel.getGalleryHeader;
    originals.getStoryHeader = aboutModel.getStoryHeader;
    originals.getTimelineHeader = aboutModel.getTimelineHeader;
    originals.getVisionMissionImages = aboutModel.getVisionMissionImages;
    originals.capabilityFindAll = capabilityModel.findAll;

    bannerModel.findAll = async () => [];
    brandModel.findAll = async () => [];
    postModel.findAll = async () => [];
    homeContentModel.getHomeContentData = async () => homeContentModel.getDefaults();
    productCategoryModel.getHomepageCategories = async () => [];
    aboutModel.getAboutData = async () => aboutModel.getDefaults();
    pageHeroBannerModel.getByPageKey = async () => null;
    aboutGalleryModel.findAll = async () => [];
    aboutStatsModel.findAll = async () => [];
    aboutTimelineModel.findAll = async () => [];
    aboutModel.getGalleryHeader = async () => ({});
    aboutModel.getStoryHeader = async () => ({});
    aboutModel.getTimelineHeader = async () => ({});
    aboutModel.getVisionMissionImages = async () => ({});
    capabilityModel.findAll = async () => [];
  });

  afterEach(() => {
    if (prevBaseUrl === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prevBaseUrl;

    bannerModel.findAll = originals.bannerFindAll;
    brandModel.findAll = originals.brandFindAll;
    postModel.findAll = originals.postFindAll;
    homeContentModel.getHomeContentData = originals.getHomeContentData;
    productCategoryModel.getHomepageCategories = originals.getHomepageCategories;
    aboutModel.getAboutData = originals.getAboutData;
    pageHeroBannerModel.getByPageKey = originals.getHeroBanner;
    aboutGalleryModel.findAll = originals.galleryFindAll;
    aboutStatsModel.findAll = originals.statsFindAll;
    aboutTimelineModel.findAll = originals.timelineFindAll;
    aboutModel.getGalleryHeader = originals.getGalleryHeader;
    aboutModel.getStoryHeader = originals.getStoryHeader;
    aboutModel.getTimelineHeader = originals.getTimelineHeader;
    aboutModel.getVisionMissionImages = originals.getVisionMissionImages;
    capabilityModel.findAll = originals.capabilityFindAll;
  });

  it('homeController.index preserves custom CMS seo.title & seo.ogImage while supplying system fallback title when CMS is empty', async () => {
    const customSettings = {
      company_name: 'PT Euodoo Plastic',
      seo_meta_home_title_en: 'Euodoo Eco Packaging Indonesia',
      seo_meta_home_desc_en: 'Custom EN home description',
      seo_meta_home_og_image: '/uploads/settings/og-home.webp'
    };
    const { req, res } = runSeoMiddleware({
      originalUrl: '/en',
      lang: 'en',
      canonicalPath: '/',
      settings: customSettings
    });

    let rendered = null;
    res.render = (view, locals) => {
      rendered = { view, locals };
    };
    await homeController.index(req, res);

    assert.equal(rendered.view, 'public/index');
    assert.equal(res.locals.seo.title, 'Euodoo Eco Packaging Indonesia');
    assert.equal(res.locals.seo.ogImage, 'https://euodoo.co.id/uploads/settings/og-home.webp');
    assert.equal(rendered.locals.title, 'PT Euodoo Plastic | home.meta_title_suffix');

    const customHeadHtml = await renderHead({ ...res.locals, ...rendered.locals, pageStyle: 'home' });
    assert.equal(extractTagContent(customHeadHtml, /<title>(.*?)<\/title>/), 'Euodoo Eco Packaging Indonesia');
    assert.equal(extractTagContent(customHeadHtml, /<meta property="og:image" content="([^"]*)">/), 'https://euodoo.co.id/uploads/settings/og-home.webp');

    const emptyCtx = runSeoMiddleware({
      originalUrl: '/en',
      lang: 'en',
      canonicalPath: '/',
      settings: { company_name: 'PT Euodoo Plastic' }
    });
    let emptyRendered = null;
    emptyCtx.res.render = (view, locals) => {
      emptyRendered = { view, locals };
    };
    await homeController.index(emptyCtx.req, emptyCtx.res);

    const fallbackHeadHtml = await renderHead({ ...emptyCtx.res.locals, ...emptyRendered.locals, pageStyle: 'home' });
    assert.equal(extractTagContent(fallbackHeadHtml, /<title>(.*?)<\/title>/), 'PT Euodoo Plastic | home.meta_title_suffix');
  });

  it('pageController.about and pageController.capabilities preserve custom CMS seo.title & seo.ogImage and fallback cleanly', async () => {
    const settings = {
      company_name: 'PT Euodoo Plastic',
      seo_meta_about_title_en: 'Custom About EN',
      seo_meta_about_desc_en: 'Custom About Desc EN',
      seo_meta_about_og_image: '/uploads/settings/og-about.webp',
      seo_meta_capabilities_title_id: 'Custom Kapabilitas ID',
      seo_meta_capabilities_og_image: 'https://cdn.euodoo.co.id/og-cap.png'
    };

    const aboutCtx = runSeoMiddleware({
      originalUrl: '/en/about',
      lang: 'en',
      canonicalPath: '/about',
      settings
    });
    let aboutRendered = null;
    aboutCtx.res.render = (view, locals) => {
      aboutRendered = { view, locals };
    };
    await pageController.about(aboutCtx.req, aboutCtx.res);

    assert.equal(aboutRendered.view, 'public/about');
    assert.equal(aboutCtx.res.locals.seo.title, 'Custom About EN');
    assert.equal(aboutCtx.res.locals.seo.ogImage, 'https://euodoo.co.id/uploads/settings/og-about.webp');

    const aboutHeadHtml = await renderHead({ ...aboutCtx.res.locals, ...aboutRendered.locals, pageStyle: 'about' });
    assert.equal(extractTagContent(aboutHeadHtml, /<title>(.*?)<\/title>/), 'Custom About EN');
    assert.equal(extractTagContent(aboutHeadHtml, /<meta name="description" content="([^"]*)">/), 'Custom About Desc EN');
    assert.equal(extractTagContent(aboutHeadHtml, /<meta property="og:image" content="([^"]*)">/), 'https://euodoo.co.id/uploads/settings/og-about.webp');

    const capCtx = runSeoMiddleware({
      originalUrl: '/capabilities',
      lang: 'id',
      canonicalPath: '/capabilities',
      settings: { company_name: 'PT Euodoo Plastic' }
    });
    let capRendered = null;
    capCtx.res.render = (view, locals) => {
      capRendered = { view, locals };
    };
    await pageController.capabilities(capCtx.req, capCtx.res);

    assert.equal(capRendered.view, 'public/capabilities');
    const capHeadHtml = await renderHead({ ...capCtx.res.locals, ...capRendered.locals, pageStyle: 'capabilities' });
    assert.equal(extractTagContent(capHeadHtml, /<title>(.*?)<\/title>/), 'capabilities.page_title | PT Euodoo Plastic');
  });
});
