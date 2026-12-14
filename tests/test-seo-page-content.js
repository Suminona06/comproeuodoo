import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';

import {
  SEO_CONTENT_CACHE_TTL_MS,
  SEO_CONTENT_CACHE_MAX_ENTRIES,
  MAX_RAW_HTML_BYTES,
  ALLOWED_STATIC_SLOTS,
  parseHtmlForSeo,
  extractStaticPageContent,
  extractEntityFormContent,
  clearSeoPageContentCache
} from '../services/seoPageContentService.js';

function createMockDependencies() {
  let loaderCalls = 0;
  const baseDeps = {
    settings: {
      company_name: 'PT Euodoo Plastic',
      company_email: 'sales@euodoo.co.id',
      whatsapp_number: '6281234567890'
    },
    loaders: {
      home: async () => {
        loaderCalls += 1;
        return {
          title: 'PT Euodoo Plastic | Manufaktur Kantong Plastik',
          path: '/',
          homeView: {
            hero: {
              slides: [{
                title: 'Kantong Plastik Ramah Lingkungan',
                caption: 'Solusi kemasan 100% degradable sejak 1990.',
                mediaType: 'image',
                mediaUrl: '/images/hero-factory.jpg',
                posterUrl: '',
                videoPosterUrl: '/images/hero-factory.jpg',
                youtubeId: '',
                isActiveSlide: true,
                slideAria: 'Slide 1',
                primaryCta: { text: 'Hubungi Kami', url: '/contact', isExternal: false },
                secondaryCta: null
              }],
              hasControls: false,
              totalLabel: '01'
            },
            intro: {
              isActive: true,
              eyebrow: 'Profil Perusahaan',
              title: 'Inovasi Kemasan Berkelanjutan',
              paragraph1: 'Kami memproduksi kantong plastik HDPE dan LLDPE berkualitas tinggi.',
              paragraph2: 'Mendukung industri retail dan manufaktur Indonesia.',
              imageUrl: '/images/intro-factory.webp'
            },
            categories: { isVisible: false, title: '', subtitle: '', items: [], colsClass: 'hcat-grid--1' },
            whyChooseUs: { isActive: false },
            certifications: { isActive: false, items: [] },
            brands: { isVisible: false, sectionTitle: '', marqueeBrands: [] },
            news: { items: [] }
          }
        };
      },
      products: async () => {
        loaderCalls += 1;
        return {
          title: 'Katalog Produk | PT Euodoo Plastic',
          path: '/products',
          categories: [],
          selectedCategory: null,
          products: [],
          search: '',
          sort: 'newest',
          page: 1,
          totalPages: 1,
          totalProducts: 0,
          totalAllProducts: 0,
          hasMore: false,
          heroBanner: null
        };
      },
      about: async () => {
        loaderCalls += 1;
        return {
          title: 'Tentang Kami | PT Euodoo Plastic',
          path: '/about',
          about: { values: [], slogan_id: 'Tentang PT Euodoo', slogan_en: 'About PT Euodoo' },
          ticketAcronym: 'T - I - C - K - E - T',
          heroBanner: null,
          gallerySlides: [],
          stats: [],
          timeline: [],
          timelineGroups: [],
          groupTimelineByYear: () => [],
          galleryHeader: { kicker_id: '', kicker_en: '', title_id: '', title_en: '', body_id: '', body_en: '' },
          storyHeader: { kicker_id: '', kicker_en: '' },
          timelineHeader: { tagline_id: '', tagline_en: '', title_id: '', title_en: '', desc_id: '', desc_en: '' },
          visionMissionImages: { vision_image_url: '', mission_image_url: '' }
        };
      },
      news: async () => {
        loaderCalls += 1;
        return {
          title: 'Publikasi & Berita | PT Euodoo Plastic',
          path: '/news',
          posts: [],
          headlinePosts: [],
          headlinePost: null,
          categories: [],
          activeType: 'all',
          activeCategory: null,
          search: null,
          currentPage: 1,
          totalPages: 1,
          totalPosts: 0,
          heroBanner: null
        };
      },
      contact: async () => {
        loaderCalls += 1;
        return {
          title: 'Hubungi Kami | PT Euodoo Plastic',
          path: '/contact',
          products: [],
          selectedProduct: null,
          selectedVariants: [],
          productVariantsMap: {},
          success: false,
          error: false,
          errorMsg: null,
          heroBanner: null,
          locationAppearance: {},
          turnstileSiteKey: ''
        };
      }
    }
  };
  return { baseDeps, getLoaderCalls: () => loaderCalls };
}

describe('T-549: seoPageContentService', () => {
  beforeEach(() => {
    clearSeoPageContentCache();
  });

  it('exposes expected constants and 5-slot whitelist without capabilities', () => {
    assert.equal(SEO_CONTENT_CACHE_TTL_MS, 60000);
    assert.equal(SEO_CONTENT_CACHE_MAX_ENTRIES, 10);
    assert.equal(MAX_RAW_HTML_BYTES, 200 * 1024);
    assert.deepEqual([...ALLOWED_STATIC_SLOTS], ['home', 'products', 'about', 'news', 'contact']);
    assert.equal(ALLOWED_STATIC_SLOTS.has('capabilities'), false);
  });

  it('strips header/nav/footer/script/style/noscript noise and extracts structured SEO fields', () => {
    const rawHtml = `
      <!DOCTYPE html>
      <html>
        <head><style>.x{color:red}</style></head>
        <body>
          <header><nav><a href="/">Menu Beranda</a></nav></header>
          <main id="main-content">
            <nav class="breadcrumbs"><a href="/">Home</a> &rsaquo; Produk</nav>
            <h1>Kantong Plastik Oxium</h1>
            <p>&nbsp;</p>
            <p>Solusi kemasan <strong>ramah lingkungan</strong> untuk retail.</p>
            <h2>Keunggulan Produk</h2>
            <p>Cepat terurai secara alami.</p>
            <h3>Spesifikasi Teknis</h3>
            <img src="/uploads/oxium.webp" alt="Kantong Plastik Oxium">
            <img src="/uploads/no-alt.webp">
            <script>window.evil = true;</script>
            <style>.hidden { display: none; }</style>
            <noscript>Enable JS</noscript>
          </main>
          <footer><p>Footer Noise Text</p></footer>
        </body>
      </html>
    `;

    const parsed = parseHtmlForSeo(rawHtml, { scope: 'main' });

    assert.deepEqual(parsed.h1, ['Kantong Plastik Oxium']);
    assert.deepEqual(parsed.h2h3, ['Keunggulan Produk', 'Spesifikasi Teknis']);
    assert.equal(parsed.firstParagraph, 'Solusi kemasan ramah lingkungan untuk retail.');
    assert.equal(parsed.bodyText.includes('Menu Beranda'), false);
    assert.equal(parsed.bodyText.includes('Footer Noise Text'), false);
    assert.equal(parsed.bodyText.includes('window.evil'), false);
    assert.equal(parsed.bodyText.includes('Enable JS'), false);
    assert.equal(parsed.bodyText.includes('display: none'), false);
    assert.equal(parsed.bodyText.includes('breadcrumbs'), false);
    assert.equal(parsed.htmlContent.includes('<script'), false);
    assert.equal(parsed.htmlContent.includes('<nav'), false);
    assert.ok(parsed.wordCount >= 12);
    assert.deepEqual(parsed.images, [
      { src: '/uploads/oxium.webp', alt: 'Kantong Plastik Oxium' },
      { src: '/uploads/no-alt.webp', alt: '' }
    ]);
  });

  it('rejects illegal static page slots including capabilities', async () => {
    for (const invalidSlot of ['capabilities', 'admin', '', null, undefined, '../home']) {
      await assert.rejects(
        () => extractStaticPageContent(invalidSlot, 'id'),
        (err) => err instanceof Error && err.code === 'INVALID_SEO_SLOT'
      );
    }
  });

  it('renders all 5 static EJS pages internally in ID and EN without network requests', async () => {
    const { baseDeps } = createMockDependencies();

    for (const slot of ['home', 'products', 'about', 'news', 'contact']) {
      for (const lang of ['id', 'en']) {
        const result = await extractStaticPageContent(slot, lang, baseDeps);
        assert.equal(result.degraded, false);
        assert.equal(typeof result.cachedAt, 'number');
        assert.ok(Array.isArray(result.h1));
        assert.ok(result.h1.length >= 1, `Expected H1 on ${slot} (${lang})`);
        assert.ok(Array.isArray(result.h2h3));
        assert.equal(typeof result.firstParagraph, 'string');
        assert.ok(result.bodyText.length > 0, `Expected bodyText on ${slot} (${lang})`);
        assert.ok(result.wordCount > 0, `Expected wordCount > 0 on ${slot} (${lang})`);
        assert.ok(Array.isArray(result.images));
        assert.ok(Array.isArray(result.paragraphs));
        assert.ok(result.links && Array.isArray(result.links.internal) && Array.isArray(result.links.external));
        assert.equal(result.links.internalCount, result.links.internal.length);
        assert.equal(result.links.externalCount, result.links.external.length);
        assert.equal(result.htmlContent.includes('<script'), false);
        assert.equal(result.htmlContent.includes('<footer'), false);
      }
    }
  });

  it('caches static page extractions for 60000ms (max 10 entries) and respects clearSeoPageContentCache()', async () => {
    let nowMs = 1000000;
    const { baseDeps, getLoaderCalls } = createMockDependencies();
    const deps = { ...baseDeps, now: () => nowMs };

    const first = await extractStaticPageContent('home', 'id', deps);
    assert.equal(getLoaderCalls(), 1);
    assert.equal(first.cachedAt, 1000000);

    nowMs += 30000;
    const second = await extractStaticPageContent('home', 'id', deps);
    assert.equal(getLoaderCalls(), 1);
    assert.equal(second.cachedAt, 1000000);

    nowMs += 30001;
    const third = await extractStaticPageContent('home', 'id', deps);
    assert.equal(getLoaderCalls(), 2);
    assert.equal(third.cachedAt, 1060001);

    clearSeoPageContentCache();
    await extractStaticPageContent('home', 'id', deps);
    assert.equal(getLoaderCalls(), 3);
  });

  it('falls back gracefully with degraded=true and skips caching when loader fails', async () => {
    let calls = 0;
    const failingDeps = {
      settings: { company_name: 'PT Euodoo Plastic' },
      loaders: {
        about: async () => {
          calls += 1;
          throw new Error('DB connection lost');
        }
      }
    };

    const res1 = await extractStaticPageContent('about', 'id', failingDeps);
    const res2 = await extractStaticPageContent('about', 'id', failingDeps);

    assert.equal(res1.degraded, true);
    assert.equal(res1.cachedAt, null);
    assert.ok(res1.h1.length >= 1);
    assert.equal(calls, 2);
    assert.equal(res2.degraded, true);
  });

  it('extracts entity form/TinyMCE content, injects heading as H1 when missing, and enforces 200KB cap', () => {
    const entity = extractEntityFormContent({
      heading: 'Kantong Belanja HDPE',
      shortDescription: 'Kantong plastik kuat untuk supermarket.',
      rawHtml: '<h2>Fitur Utama</h2><p>Ramah lingkungan dan higienis.</p><img src="/uploads/hdpe.webp" alt="HDPE Bag"><script>alert(1)</script>',
      coverImage: '/uploads/cover.webp',
      coverAlt: 'Cover HDPE'
    });

    assert.deepEqual(entity.h1, ['Kantong Belanja HDPE']);
    assert.deepEqual(entity.h2h3, ['Fitur Utama']);
    assert.equal(entity.firstParagraph, 'Ramah lingkungan dan higienis.');
    assert.ok(entity.bodyText.includes('Kantong Belanja HDPE'));
    assert.ok(entity.bodyText.includes('Kantong plastik kuat untuk supermarket.'));
    assert.ok(entity.bodyText.includes('Ramah lingkungan dan higienis.'));
    assert.equal(entity.htmlContent.includes('<script'), false);
    assert.deepEqual(entity.images, [
      { src: '/uploads/cover.webp', alt: 'Cover HDPE' },
      { src: '/uploads/hdpe.webp', alt: 'HDPE Bag' }
    ]);
    assert.equal(entity.cachedAt, null);
    assert.equal(entity.degraded, false);

    const withExistingH1 = extractEntityFormContent({
      heading: 'Judul Form',
      shortDescription: 'Ringkasan singkat.',
      rawHtml: '<h1>Heading Dari TinyMCE</h1>'
    });
    assert.deepEqual(withExistingH1.h1, ['Heading Dari TinyMCE']);
    assert.equal(withExistingH1.firstParagraph, 'Ringkasan singkat.');

    const oversized = 'a'.repeat(MAX_RAW_HTML_BYTES + 1);
    assert.throws(
      () => extractEntityFormContent({ heading: 'Test', rawHtml: oversized }),
      (err) => err instanceof Error && err.statusCode === 400
    );

    const dedupCover = extractEntityFormContent({
      heading: 'Produk',
      rawHtml: '<p>Paragraf</p><img src="/uploads/cover.webp" alt="Existing Alt">',
      coverImage: '/uploads/cover.webp',
      coverAlt: 'Other Alt'
    });
    assert.deepEqual(dedupCover.images, [{ src: '/uploads/cover.webp', alt: 'Existing Alt' }]);
  });

  it('supports fragment scope in parseHtmlForSeo and returns empty degraded payload if SSR render throws', async () => {
    const fragment = parseHtmlForSeo('<nav>Skip</nav><h2>Subjudul</h2><p>Isi fragmen.</p>', { scope: 'fragment' });
    assert.deepEqual(fragment.h2h3, ['Subjudul']);
    assert.equal(fragment.firstParagraph, 'Isi fragmen.');
    assert.equal(fragment.bodyText.includes('Skip'), false);

    const { baseDeps } = createMockDependencies();
    const brokenRender = await extractStaticPageContent('home', 'id', {
      ...baseDeps,
      renderFile: async () => {
        throw new Error('EJS syntax error');
      }
    });
    assert.equal(brokenRender.degraded, true);
    assert.equal(brokenRender.cachedAt, null);
    assert.deepEqual(brokenRender.h1, []);
    assert.deepEqual(brokenRender.paragraphs, []);
    assert.deepEqual(brokenRender.links, { internal: [], external: [], internalCount: 0, externalCount: 0 });
    assert.equal(brokenRender.wordCount, 0);
  });
});

describe('T-558: seoPageContentService paragraphs & links extraction', () => {
  it('extracts non-empty paragraphs from main scope and falls back when <p> is absent', () => {
    const htmlWithParagraphs = `
      <html>
        <body>
          <header><p>Header Noise</p></header>
          <main>
            <nav><p>Nav Noise</p></nav>
            <p>&nbsp;</p>
            <p>Paragraf pertama tentang <strong>kantong oxium</strong>.</p>
            <p>Paragraf kedua untuk retail modern.</p>
          </main>
          <footer><p>Footer Noise</p></footer>
        </body>
      </html>
    `;
    const parsed = parseHtmlForSeo(htmlWithParagraphs, { scope: 'main' });
    assert.deepEqual(parsed.paragraphs, [
      'Paragraf pertama tentang kantong oxium.',
      'Paragraf kedua untuk retail modern.'
    ]);

    const fallbackHtml = '<section><div>Blok satu tanpa tag p.</div><div>Blok dua fallback.</div></section>';
    const parsedFallback = parseHtmlForSeo(fallbackHtml, { scope: 'fragment' });
    assert.deepEqual(parsedFallback.paragraphs, [
      'Blok satu tanpa tag p.',
      'Blok dua fallback.'
    ]);

    const emptyParsed = parseHtmlForSeo('   ');
    assert.deepEqual(emptyParsed.paragraphs, []);
    assert.deepEqual(emptyParsed.links, { internal: [], external: [], internalCount: 0, externalCount: 0 });
  });

  it('classifies internal vs external links, respects APP_BASE_URL, and excludes non-navigational schemes', () => {
    const prevBaseUrl = process.env.APP_BASE_URL;
    process.env.APP_BASE_URL = 'https://staging.euodoo.test';
    try {
      const html = `
        <html>
          <body>
            <header><a href="/header-ignored">Header Link</a></header>
            <main>
              <nav><a href="/nav-ignored">Nav Link</a></nav>
              <p>
                <a href="/products">Katalog Produk</a>
                <a href="https://euodoo.co.id/about">Tentang Euodoo</a>
                <a href="http://www.euodoo.co.id/news">Berita</a>
                <a href="https://staging.euodoo.test/contact">Staging Contact</a>
                <a href="//euodoo.co.id/en/products">Protocol Relative Internal</a>
                <a href="https://iso.org/standard">Standar ISO</a>
                <a href="http://partner.example.com/guide">Panduan Partner</a>
                <a href="//cdn.external.example/spec.pdf">Spec PDF</a>
                <a href="">Kosong</a>
                <a href="   ">Spasi</a>
                <a href="#spesifikasi">Anchor</a>
                <a href="mailto:sales@euodoo.co.id">Email</a>
                <a href="tel:+6281234567890">Telepon</a>
                <a href="javascript:void(0)">JS</a>
                <a href="data:text/plain;base64,SGk=">Data</a>
              </p>
            </main>
            <footer><a href="https://footer-external.example.com">Footer Link</a></footer>
          </body>
        </html>
      `;

      const parsed = parseHtmlForSeo(html, { scope: 'main' });
      assert.equal(parsed.links.internalCount, 5);
      assert.equal(parsed.links.externalCount, 3);
      assert.deepEqual(parsed.links.internal, [
        { href: '/products', text: 'Katalog Produk' },
        { href: 'https://euodoo.co.id/about', text: 'Tentang Euodoo' },
        { href: 'http://www.euodoo.co.id/news', text: 'Berita' },
        { href: 'https://staging.euodoo.test/contact', text: 'Staging Contact' },
        { href: '//euodoo.co.id/en/products', text: 'Protocol Relative Internal' }
      ]);
      assert.deepEqual(parsed.links.external, [
        { href: 'https://iso.org/standard', text: 'Standar ISO' },
        { href: 'http://partner.example.com/guide', text: 'Panduan Partner' },
        { href: '//cdn.external.example/spec.pdf', text: 'Spec PDF' }
      ]);
    } finally {
      if (prevBaseUrl === undefined) delete process.env.APP_BASE_URL;
      else process.env.APP_BASE_URL = prevBaseUrl;
    }
  });

  it('merges shortDescription into entity paragraphs without duplicating existing text and exposes entity links', () => {
    const entity = extractEntityFormContent({
      heading: 'Kantong Belanja Oxium',
      shortDescription: 'Ringkasan produk ramah lingkungan.',
      rawHtml: '<p>Detail utama <a href="/products">lihat katalog</a> dan <a href="https://example.org">referensi</a>.</p>'
    });
    assert.deepEqual(entity.paragraphs, [
      'Ringkasan produk ramah lingkungan.',
      'Detail utama lihat katalog dan referensi.'
    ]);
    assert.equal(entity.links.internalCount, 1);
    assert.equal(entity.links.externalCount, 1);

    const dedupEntity = extractEntityFormContent({
      heading: 'Produk',
      shortDescription: 'Ringkasan produk ramah lingkungan.',
      rawHtml: '<p>ringkasan produk ramah lingkungan.</p><p>Paragraf lanjutan.</p>'
    });
    assert.deepEqual(dedupEntity.paragraphs, [
      'ringkasan produk ramah lingkungan.',
      'Paragraf lanjutan.'
    ]);
  });
});
