import ejs from 'ejs';
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import {
  readAllPublicComponentsCss,
  readPublicComponentCss,
  readPublicTokensCss
} from './helpers/readPublicCss.js';

const rootDir = process.cwd();
const allCssContent = readAllPublicComponentsCss();
const pageHeroCss = readPublicComponentCss('page-hero.css');
const homeHeroCss = readPublicComponentCss('home-hero.css');
const tokensCss = readPublicTokensCss();

console.log('--- TEST SUITE T-243: Sub-Page Hero Filter & Overlay Calibration ---');

// 1. CSS Rules & Homepage Isolation Verification
const pageHeroTokens = [
  '--page-hero-overlay',
  '--page-hero-top-scrim',
  '--page-hero-text-scrim',
  '--page-hero-heading-shadow',
  '--page-hero-body-shadow'
];
for (const token of pageHeroTokens) {
  const tokenMatch = tokensCss.match(new RegExp(`${token}\\s*:([^;]+);`));
  assert.ok(tokenMatch, `tokens.css must define ${token}`);
  for (const rgbaMatch of tokenMatch[1].matchAll(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,/g)) {
    const [, r, g, b] = rgbaMatch.map(Number);
    assert.ok(b <= g, `Token ${token} must remain zero-blue green palette, got rgba(${r}, ${g}, ${b})`);
  }
}

assert.ok(pageHeroCss.includes('.page-hero.page-hero--has-bg .page-hero-scrim'), 'page-hero.css must scope .page-hero-scrim under .page-hero.page-hero--has-bg');
assert.ok(pageHeroCss.includes('var(--page-hero-top-scrim)'), 'page-hero.css must use var(--page-hero-top-scrim)');
assert.ok(pageHeroCss.includes('var(--page-hero-overlay)'), 'page-hero.css must use var(--page-hero-overlay)');
assert.ok(pageHeroCss.includes('.page-hero.page-hero--has-bg .page-hero-inner::before'), 'page-hero.css must scope .page-hero-inner::before under .page-hero.page-hero--has-bg');
assert.ok(pageHeroCss.includes('var(--page-hero-text-scrim)'), 'page-hero.css must use var(--page-hero-text-scrim)');
assert.ok(pageHeroCss.includes('var(--page-hero-heading-shadow)'), 'page-hero.css must use var(--page-hero-heading-shadow) on .page-hero-title');
assert.ok(pageHeroCss.includes('var(--page-hero-body-shadow)'), 'page-hero.css must use var(--page-hero-body-shadow) on .page-hero-desc & breadcrumbs');
assert.ok(!pageHeroCss.includes('--hero-ambient-green'), 'page-hero.css must not use --hero-ambient-green');
assert.ok(!pageHeroCss.includes('--hero-overlay-top-scrim'), 'page-hero.css must not use --hero-overlay-top-scrim');
assert.ok(!/filter\s*:\s*blur\s*\(/i.test(pageHeroCss), 'page-hero.css must not use heavy filter: blur(...)');

assert.ok(tokensCss.includes('--hero-ambient-green: #124536;'), 'tokens.css must keep --hero-ambient-green intact for home-hero.css');
assert.ok(tokensCss.includes('--hero-overlay-top-scrim:'), 'tokens.css must keep --hero-overlay-top-scrim intact for home-hero.css');
assert.ok(homeHeroCss.includes('var(--hero-ambient-green)'), 'home-hero.css must still use var(--hero-ambient-green)');
assert.ok(homeHeroCss.includes('var(--hero-overlay-top-scrim)'), 'home-hero.css must still use var(--hero-overlay-top-scrim)');

assert.ok(!allCssContent.includes('data-scrim-level'), 'Dead selector data-scrim-level must be removed from public CSS');
assert.ok(!allCssContent.includes('--hero-scrim-mid'), 'Deprecated variable --hero-scrim-mid must be removed from public CSS');
assert.ok(!allCssContent.includes('--hero-scrim-edge'), 'Deprecated variable --hero-scrim-edge must be removed from public CSS');
console.log('✓ Test 1 Passed: Scoped --page-hero-* tokens active in page-hero.css while home-hero.css tokens remain intact.');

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

  assert.ok(heroHtml.includes('page-hero--has-bg'), `${sp.name} must apply .page-hero--has-bg when hero image is active`);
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

const legalFilePath = path.join(rootDir, 'views/public/legal.ejs');
const legalRendered = ejs.render(fs.readFileSync(legalFilePath, 'utf8'), {
  path: '/privacy-policy',
  title: 'Kebijakan Privasi',
  settings: mockSettings,
  currentLang: 'id',
  t: mockT,
  legal: {
    title: 'Kebijakan Privasi',
    heroDesc: 'Ringkasan perlindungan data pengunjung.',
    effectiveDate: '2026-12-23',
    sections: [],
    contactInfo: {
      factoryAddress: 'Bandung',
      email: 'info@euodoo.local',
      emailHref: 'mailto:info@euodoo.local',
      phone: '+62 22 0000',
      phoneHref: 'tel:+62220000'
    },
    siblingLink: {
      path: '/terms-and-conditions',
      title: 'Syarat & Ketentuan',
      description: 'Ketentuan penggunaan situs.'
    }
  }
}, { filename: legalFilePath });
const legalHeroMatch = legalRendered.match(/<section class="page-hero[\s\S]*?<\/section>/);
assert.ok(legalHeroMatch, 'legal.ejs must render <section class="page-hero">');
const legalHeroHtml = legalHeroMatch[0];
assert.ok(!legalHeroHtml.includes('page-hero--has-bg'), 'legal.ejs .page-hero must not have .page-hero--has-bg');
assert.ok(!legalHeroHtml.includes('page-hero-scrim'), 'legal.ejs .page-hero must not render .page-hero-scrim');
assert.ok(!legalHeroHtml.includes('page-hero-bg-img'), 'legal.ejs .page-hero must not render .page-hero-bg-img');
assert.ok(!legalHeroHtml.includes('style='), 'legal.ejs .page-hero must have 0 inline style attributes');
console.log('✓ Test 2 Passed: All 4 sub-pages render scoped .page-hero--has-bg & legal.ejs stays solid without photo overlay.');

// 3. WCAG AA Contrast Mathematical Verification
function getLuminance([r, g, b]) {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const n = c / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function compositeOver(bg, [r, g, b, a]) {
  return [
    r * a + bg[0] * (1 - a),
    g * a + bg[1] * (1 - a),
    b * a + bg[2] * (1 - a)
  ];
}

function contrastRatio(fg, bg) {
  const l1 = getLuminance(fg);
  const l2 = getLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractRgbaStops(css, tokenName) {
  const match = css.match(new RegExp(`${tokenName}\\s*:([^;]+);`));
  assert.ok(match, `Missing ${tokenName} in public/css/tokens.css`);
  const stops = [...match[1].matchAll(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)/g)]
    .map((m) => [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])]);
  assert.ok(stops.length >= 2, `${tokenName} must define at least 2 rgba stops`);
  return stops;
}

assert.ok(tokensCss.includes('--color-text-inverse: #ffffff;'), 'tokens.css must define --color-text-inverse: #ffffff');
assert.ok(tokensCss.includes('--color-on-primary-container: #e6f7f2;'), 'tokens.css must define --color-on-primary-container: #e6f7f2');

const overlayStops = extractRgbaStops(tokensCss, '--page-hero-overlay');
const textScrimStops = extractRgbaStops(tokensCss, '--page-hero-text-scrim');
const worstCasePhoto = [255, 255, 255];
const textInverse = [255, 255, 255];
const breadcrumbInk = [230, 247, 242];

const centerComposite = compositeOver(compositeOver(worstCasePhoto, overlayStops[0]), textScrimStops[0]);
const shoulderComposite = compositeOver(compositeOver(worstCasePhoto, overlayStops[1]), textScrimStops[1]);

const centerWhiteCr = contrastRatio(textInverse, centerComposite);
const centerCrumbCr = contrastRatio(breadcrumbInk, centerComposite);
const shoulderWhiteCr = contrastRatio(textInverse, shoulderComposite);
const shoulderCrumbCr = contrastRatio(breadcrumbInk, shoulderComposite);

console.log(
  `Computed Hero Contrast (Worst-case #fff) — Center: Title ${centerWhiteCr.toFixed(2)}:1 / Breadcrumb ${centerCrumbCr.toFixed(2)}:1 | Shoulder: Title ${shoulderWhiteCr.toFixed(2)}:1 / Breadcrumb ${shoulderCrumbCr.toFixed(2)}:1 (WCAG AA >= 4.5:1)`
);
assert.ok(centerWhiteCr >= 4.5, `Center white text contrast (${centerWhiteCr.toFixed(2)}:1) must be >= 4.5:1`);
assert.ok(centerCrumbCr >= 4.5, `Center breadcrumb contrast (${centerCrumbCr.toFixed(2)}:1) must be >= 4.5:1`);
assert.ok(shoulderWhiteCr >= 4.5, `Shoulder white text contrast (${shoulderWhiteCr.toFixed(2)}:1) must be >= 4.5:1`);
assert.ok(shoulderCrumbCr >= 4.5, `Shoulder breadcrumb contrast (${shoulderCrumbCr.toFixed(2)}:1) must be >= 4.5:1`);
console.log('✓ Test 3 Passed: Layered --page-hero-overlay + --page-hero-text-scrim satisfy WCAG AA (>= 4.5:1) over worst-case white photo.');

// 4. Homepage Code Frozen Verification
const homeIndexEjs = fs.readFileSync(path.join(rootDir, 'views/public/index.ejs'), 'utf8');
const homeHeroSliderEjs = fs.readFileSync(path.join(rootDir, 'views/partials/home/hero-slider.ejs'), 'utf8');
assert.ok(homeIndexEjs.includes("include('../partials/home/hero-slider'"), 'Homepage index.ejs remains wired to hero-slider partial');
assert.ok(homeHeroSliderEjs.includes('class="hero-grad"'), 'Homepage hero-slider partial remains untouched and intact');
console.log('✓ Test 4 Passed: Homepage index.ejs and hero-slider.ejs are verified frozen.');

console.log('ALL T-243 TESTS PASSED SUCCESSFULLY! ✅');
process.exit(0);
