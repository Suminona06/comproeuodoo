import ejs from 'ejs';
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { readAllPublicComponentsCss } from './helpers/readPublicCss.js';

const rootDir = process.cwd();
const cssContent = readAllPublicComponentsCss();

console.log('--- TEST SUITE T-243: Sub-Page Hero Filter & Overlay Calibration ---');

// 1. CSS Rules Verification
assert.ok(cssContent.includes('.page-hero-scrim'), '.page-hero-scrim selector must exist in public/css/components/*.css');
assert.ok(cssContent.includes('var(--hero-overlay-top-scrim)'), '.page-hero-scrim must use var(--hero-overlay-top-scrim)');
assert.ok(cssContent.includes('.page-hero-inner::before'), '.page-hero-inner::before ambient glow selector must exist');
assert.ok(cssContent.includes('var(--hero-ambient-green)'), '.page-hero-inner::before must use var(--hero-ambient-green)');
assert.ok(cssContent.includes('var(--hero-heading-text-shadow)'), '.page-hero-title must use var(--hero-heading-text-shadow)');
assert.ok(cssContent.includes('var(--hero-body-text-shadow)'), '.page-hero-desc and breadcrumbs must use var(--hero-body-text-shadow)');
assert.ok(!cssContent.includes('data-scrim-level'), 'Dead selector data-scrim-level must be removed from public CSS');
assert.ok(!cssContent.includes('--hero-scrim-mid'), 'Deprecated variable --hero-scrim-mid must be removed from public CSS');
assert.ok(!cssContent.includes('--hero-scrim-edge'), 'Deprecated variable --hero-scrim-edge must be removed from public CSS');
console.log('✓ Test 1 Passed: CSS rules adopt localized ambient glow & top scrim without dead scrim selectors.');

// 2. View Template Rendering Verification for all 4 Sub-Pages
const subPages = [
  { name: 'products', file: 'views/public/products.ejs' },
  { name: 'news', file: 'views/public/news.ejs' },
  { name: 'contact', file: 'views/public/contact.ejs' },
  { name: 'about', file: 'views/public/about.ejs' }
];

const mockHeroBanner = {
  is_active: 1,
  image_url: '/images/hero-factory.webp',
  title_id: 'Judul Sub-Page ID',
  title_en: 'Sub-Page Title EN',
  subtitle_id: 'Subjudul ID',
  subtitle_en: 'Subtitle EN'
};

const mockSettings = {
  company_name: 'PT. EUODOO',
  office_name_id: 'Kantor Pusat',
  office_card_visible: '1',
  factory_card_visible: '1'
};

const mockT = (key) => key;

for (const sp of subPages) {
  const filePath = path.join(rootDir, sp.file);
  const content = fs.readFileSync(filePath, 'utf8');

  const rendered = ejs.render(content, {
    path: `/${sp.name}`,
    title: 'Testing Hero',
    heroBanner: mockHeroBanner,
    settings: mockSettings,
    currentLang: 'id',
    lang: 'id',
    currentLangCode: 'id',
    t: mockT,
    data: {},
    about: {},
    gallerySlides: [],
    stats: [],
    timeline: [],
    galleryHeader: {},
    storyHeader: {},
    visionMissionImages: {},
    products: [],
    selectedProduct: null,
    totalAllProducts: 0,
    totalProducts: 0,
    hasMore: false,
    page: 1,
    csrfToken: 'test',
    turnstileSiteKey: 'test',
    newsList: [],
    posts: [],
    categories: [],
    currentPage: 1,
    totalPages: 1,
    totalCount: 0,
    selectedCategory: null,
    searchQuery: '',
    search: '',
    sort: 'newest',
    activeType: 'all',
    activeCategory: null,
    featuredNews: null
  }, { filename: filePath });

  const heroMatch = rendered.match(/<section class="page-hero[\s\S]*?<\/section>/);
  assert.ok(heroMatch, `${sp.name} must render <section class="page-hero">`);
  const heroHtml = heroMatch[0];

  assert.ok(
    /<img[^>]*src="\/images\/hero-factory\.webp"[^>]*class="page-hero-bg-img"/.test(heroHtml),
    `${sp.name} must render <img class="page-hero-bg-img"> with hero image URL`
  );
  assert.ok(heroHtml.includes('class="page-hero-scrim"'), `${sp.name} must render .page-hero-scrim`);
  assert.ok(heroHtml.includes('class="page-hero-inner"'), `${sp.name} must wrap text content inside .page-hero-inner`);
  assert.ok(!heroHtml.includes('style='), `${sp.name} .page-hero must have 0 inline style attributes (CSP-safe)`);
  assert.ok(!rendered.includes('data-scrim-level'), `${sp.name} must not render data-scrim-level`);
  assert.ok(!rendered.includes('--hero-scrim-mid'), `${sp.name} must not render --hero-scrim-mid`);
  assert.ok(!rendered.includes('--hero-scrim-edge'), `${sp.name} must not render --hero-scrim-edge`);
}
console.log('✓ Test 2 Passed: All 4 sub-pages (Products, News, Contact, About) render localized hero overlay & CSP-safe <img>.');

// 3. WCAG AA Contrast Mathematical Verification
// Calculate relative luminance of sRGB color
function getLuminance(r, g, b) {
  const [rs, gs, bs] = [r, g, b].map(c => {
    c = c / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

const tokensCss = fs.readFileSync(path.join(rootDir, 'public/css/tokens.css'), 'utf8');
assert.ok(tokensCss.includes('--hero-ambient-green: #124536;'), 'tokens.css must define --hero-ambient-green: #124536');
assert.ok(tokensCss.includes('--color-text-inverse: #ffffff;'), 'tokens.css must define --color-text-inverse: #ffffff');
assert.ok(tokensCss.includes('--color-on-primary-container: #e6f7f2;'), 'tokens.css must define --color-on-primary-container: #e6f7f2');

// Ambient glow token --hero-ambient-green (#124536 = rgb(18, 69, 54)) at 0.76 opacity
// Worst-case composited over pure white photo highlight (#ffffff)
const worstCaseBg = [18, 69, 54].map(ch => Math.round(0.76 * ch + 0.24 * 255));
const ambientLuminance = getLuminance(18, 69, 54);
const worstCaseBgLuminance = getLuminance(worstCaseBg[0], worstCaseBg[1], worstCaseBg[2]);
const textInverseLuminance = getLuminance(255, 255, 255); // #ffffff
const breadcrumbLuminance = getLuminance(230, 247, 242); // #e6f7f2

const contrastDirect = (textInverseLuminance + 0.05) / (ambientLuminance + 0.05);
const contrastWorstCaseTitle = (textInverseLuminance + 0.05) / (worstCaseBgLuminance + 0.05);
const contrastWorstCaseBreadcrumb = (breadcrumbLuminance + 0.05) / (worstCaseBgLuminance + 0.05);

console.log(`Computed Hero Contrast — Direct: ${contrastDirect.toFixed(2)}:1 | Worst-case Title: ${contrastWorstCaseTitle.toFixed(2)}:1 | Worst-case Breadcrumb: ${contrastWorstCaseBreadcrumb.toFixed(2)}:1 (WCAG AA >= 4.5:1)`);
assert.ok(contrastDirect >= 4.5, 'Direct contrast ratio on --hero-ambient-green must exceed 4.5:1');
assert.ok(contrastWorstCaseTitle >= 4.5, 'Worst-case title contrast ratio must exceed 4.5:1 for WCAG AA compliance');
assert.ok(contrastWorstCaseBreadcrumb >= 4.5, 'Worst-case breadcrumb contrast ratio must exceed 4.5:1 for WCAG AA compliance');
console.log('✓ Test 3 Passed: Text and breadcrumb contrast on localized ambient glow satisfy WCAG AA (>= 4.5:1).');

// 4. Homepage Code Frozen Verification
const homeIndexEjs = fs.readFileSync(path.join(rootDir, 'views/public/index.ejs'), 'utf8');
const homeHeroSliderEjs = fs.readFileSync(path.join(rootDir, 'views/partials/home/hero-slider.ejs'), 'utf8');
assert.ok(homeIndexEjs.includes("include('../partials/home/hero-slider'"), 'Homepage index.ejs remains wired to hero-slider partial');
assert.ok(homeHeroSliderEjs.includes('class="hero-grad"'), 'Homepage hero-slider partial remains untouched and intact');
console.log('✓ Test 4 Passed: Homepage index.ejs and hero-slider.ejs are verified frozen.');

console.log('ALL T-243 TESTS PASSED SUCCESSFULLY! ✅');
process.exit(0);
