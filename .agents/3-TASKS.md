# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 17 Task Open (`T-510` s/d `T-526` — Meta SEO 6 Halaman & OG Image `FR-43`, URL Multi-Bahasa `/en/...` `FR-44`)
- **Total Task Selesai Terarsip:** 509 Task (T-01 s/d T-509)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-527**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

> Proposal referensi: [changes/2026-12-07_seo-page-meta-and-en-url.md](../changes/2026-12-07_seo-page-meta-and-en-url.md) | Keputusan terkunci: `1a, 2a, 3a, 4a, 5b`.

### [DONE] `T-510` `[Tier: Argon Medium]` — Util URL Multi-Bahasa (`utils/localeUrl.js`) & Upgrade `i18nMiddleware.js`
- **File Terdampak (3 file):** `utils/localeUrl.js` *(baru)*, `middleware/i18nMiddleware.js`, `tests/test-t510-locale-url.js` *(baru)*
- **Langkah Kerja:**
  1. Buat modul murni `utils/localeUrl.js` (fungsi `<= 40` baris) dengan ekspor:
     - `isBypassLocalePath(rawPath)`: return `true` untuk `/admin`, `/admin/*`, `/api/*`, `/uploads/*`, `/css/*`, `/js/*`, `/images/*`, `/vendor/*`, `/tinymce/*`, `/robots.txt`, `/sitemap.xml`, `/lang/*`, `/leads`.
     - `detectLangFromPath(rawPath)`: return `'en'` jika path persis `/en` atau diawali `/en/` (case-insensitive pada segmen pertama), selain itu `'id'`.
     - `stripLocalePrefix(rawPath)`: ubah `/en` -> `/`, `/en/` -> `/`, `/en/products` -> `/products`, hapus trailing slash kecuali `/`.
     - `localizePath(rawUrl, lang)`: biarkan utuh URL eksternal (`http(s)://`, `mailto:`, `tel:`), anchor murni (`#...`), path bypass (`isBypassLocalePath`), atau protocol-relative (`//`); untuk path internal publik, kembalikan path bersih tanpa prefix saat `lang === 'id'` dan berprefix `/en` saat `lang === 'en'` (mempertahankan query & hash; `/` + `'en'` -> `'/en'`).
     - `buildLocaleSwitchUrls(originalUrl)`: bangun `{ id, en }` untuk switcher bahasa pada halaman & query aktif (menghapus parameter `lang` bila ada).
     - `buildAlternateUrls(baseUrl, canonicalPath)`: kembalikan `{ id, en, xDefault }` berbasis path bersih (`${baseUrl}${canonicalPath === '/' ? '' : canonicalPath}` untuk `id` & `xDefault`, dan `${baseUrl}/en${canonicalPath === '/' ? '' : canonicalPath}` untuk `en`).
  2. Perbarui `middleware/i18nMiddleware.js`:
     - Untuk path non-bypass (`!isBypassLocalePath(req.path)`), terapkan prioritas bahasa **URL selalu menang atas cookie (`2a`)**: path `/en` atau `/en/*` selalu `'en'`, path publik lain selalu `'id'`; bila terdapat query `?lang=en|id` pada `GET`/`HEAD`, redirect **301** ke URL path bersih target tanpa `?lang=` sambil mempertahankan query lain.
     - Untuk `/admin/*`, pertahankan perilaku bahasa eksisting tanpa redirect `/en`.
     - Suntikkan ke `req` & `res.locals`: `req.lang`, `req.canonicalPath`, `res.locals.currentLang`, `res.locals.otherLang`, `res.locals.canonicalPath`, `res.locals.localePath = (u) => localizePath(u, lang)`, dan `res.locals.langSwitchUrls = buildLocaleSwitchUrls(req.originalUrl)`.
  3. Tulis unit test `tests/test-t510-locale-url.js` (`node:test`) menguji seluruh helper, trailing slash `/en/`, query preservation, proteksi open-redirect/protocol-relative, bypass `/admin` & aset statis, URL menang atas cookie lama, dan redirect 301 `?lang=en|id`.
- **Kontrak Data Eksplisit:** `res.locals.canonicalPath` bebas prefix (`'/'`, `'/products'`, `'/news/slug'`); `localePath('/')` -> `'/en'` (EN) | `'/'` (ID); `GET /products?lang=en&sort=newest` -> `301 /en/products?sort=newest`; `GET /en/products?lang=id` -> `301 /products`.
- **Referensi Pola:** `utils/contactIcons.js` & `middleware/i18nMiddleware.js`.
- **Batasan Negatif:** Dilarang menyentuh `app.js`, `routes/publicRoutes.js`, `seoMiddleware.js`, view EJS, atau CSS.
- **Skill:** `api-and-interface-design`, `test-driven-development`.
- **Verifikasi:** `npm run lint && node --test tests/test-t510-locale-url.js`

---

### [DONE] `T-511` `[Tier: Argon Medium]` — Mounting Rute `/en`, Pembaruan `/lang/:code`, & Guard `app.js`
- **File Terdampak (3 file):** `app.js`, `routes/publicRoutes.js`, `tests/test-t511-en-routing.js` *(baru)*
- **Langkah Kerja:**
  1. Di `app.js`:
     - Mount `publicRoutes` untuk prefix `/en` dan root `/` (`app.use(['/en', '/'], publicCacheMiddleware, publicRoutes)` — `1a`) sementara `/admin` tetap ter-mount sebelum rute publik dengan `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` dan **tidak** ter-mount di `/en/admin`.
     - Pastikan `res.locals.path` berisi `req.canonicalPath || stripLocalePrefix(req.path)` dan `csrfProtection` tetap aktif pada `POST /en/contact` & `POST /en/leads`.
     - Normalisasi `GET /en/` -> **301** `/en`.
  2. Di `routes/publicRoutes.js`:
     - Perbarui `GET /lang/:code` agar `resolveSafeReturnPath()` tetap menolak open redirect, lalu bungkus hasilnya dengan `localizePath(returnPath, targetLang)` dan redirect **302** dengan `Cache-Control: no-store`.
     - Pastikan `/robots.txt` dan `/sitemap.xml` hanya disajikan pada root (`req.baseUrl === ''`), bukan `/en/robots.txt` atau `/en/sitemap.xml`.
  3. Tulis test HTTP/Express `tests/test-t511-en-routing.js` (`node:test`) menguji `/en` (200), `/en/` (301 -> `/en`), `/en/about`, `/en/products`, `/en/capabilities`, `/en/news`, `/en/contact`, `/lang/en` & `/lang/id` (termasuk proteksi open redirect), CSRF 403 di `POST /en/contact`, serta `/admin` & `/en/admin`.
- **Kontrak Data Eksplisit:** `GET /en/` -> `301 /en`; `GET /lang/en` (`Referrer: /products?page=2`) -> `302 /en/products?page=2`; `GET /lang/id` (`Referrer: /en/about`) -> `302 /about`; `GET /lang/en` (`Referrer: https://evil.com`) -> `302 /en`; `POST /en/contact` tanpa CSRF -> `403`.
- **Referensi Pola:** `routes/publicRoutes.js` (`resolveSafeReturnPath`) & `app.js`.
- **Batasan Negatif:** Dilarang menyentuh `middleware/seoMiddleware.js`, `views/`, CSS, atau middleware auth/admin.
- **Skill:** `security-and-hardening`, `test-driven-development`.
- **Verifikasi:** `npm run lint && node --test tests/test-t511-en-routing.js`

---

### [DONE] `T-512` `[Tier: Argon Medium]` — Resolver Meta SEO 6 Halaman (`utils/pageSeoMeta.js`) & Fix A.1 `seoMiddleware.js`
- **File Terdampak (3 file):** `utils/pageSeoMeta.js` *(baru)*, `middleware/seoMiddleware.js`, `tests/test-t512-seo-middleware.js` *(baru)*
- **Dugaan Akar Masalah (A.1):** `middleware/seoMiddleware.js` baris 143 membaca `req.cookies` langsung (bukan `req.lang`), baris 149 memeriksa `currentPath === '/'` sehingga `/en` kehilangan JSON-LD `Organization`, dan baris 115–119 meng-hardcode `?lang=id|en`.
- **Langkah Kerja:**
  1. Buat `utils/pageSeoMeta.js` berisi:
     - Konstanta `SEO_META_TITLE_MAX_LEN = 70`, `SEO_META_DESC_MAX_LEN = 160`, `SEO_OG_IMAGE_MAX_LEN = 255`.
     - Daftar **6 slot** `SEO_PAGE_SLOTS` (`4a` & `5b`): `home` (`/`), `products` (`/products`), `about` (`/about`), `capabilities` (`/capabilities`), `news` (`/news`), `contact` (`/contact`), masing-masing 5 key (`seo_meta_<slot>_{title_id,title_en,desc_id,desc_en,og_image}`).
     - `isAllowedSeoOgImageUrl(rawUrl)`: izinkan kosong `''`, path `/uploads/...` atau `/images/...` berekstensi `.webp|.jpg|.jpeg|.png|.avif` (bebas `..`/`\`/`//`/control chars), atau URL `https://` valid (tolak `javascript:`/`data:`).
     - `resolveSeoPageSlot(canonicalPath)`: cocok persis hanya 6 path (return `null` untuk `/products/:slug` & `/news/:slug`).
     - `resolvePageSeoMeta(canonicalPath, lang, settings, baseUrl)`: strip HTML, trim, konversi path lokal `og_image` ke URL absolut `${baseUrl}${ogPath}`, kembalikan `{ slot, customTitle, customDescription, customOgImage }`.
  2. Perbarui `middleware/seoMiddleware.js`:
     - Baca bahasa dari `req.lang || res.locals?.currentLang || APP_CONFIG.DEFAULT_LANG`.
     - Bangun `canonicalUrl` dan `alternateUrls` (`id`, `en`, `xDefault`, 0 `?lang=`) menggunakan `canonicalPath` + `buildAlternateUrls(baseUrl, canonicalPath)`.
     - Aktifkan JSON-LD `Organization` pada `canonicalPath === '/'` (`/` **dan** `/en`) dengan `url` & `description` sadar bahasa.
     - Terapkan hasil `resolvePageSeoMeta()`: `customTitle` diset **persis apa adanya** tanpa auto-append (`4a`), `customDescription` mengisi `description`/`ogDescription`, `customOgImage` URL absolut mengisi `ogImage` (`5b`). Pertahankan `/admin*` `noindex, nofollow` & 0 JSON-LD.
  3. Tulis `tests/test-t512-seo-middleware.js` (`node:test`) memverifikasi Fix A.1, `Organization` di `/` & `/en`, `canonicalUrl` & `alternateUrls` bersih, custom Title/Desc/OG Image 6 halaman vs fallback, serta isolasi `/products/:slug` & `/news/:slug`.
- **Kontrak Data Eksplisit:** 30 setting key `seo_meta_{home|products|about|capabilities|news|contact}_{title_id|title_en|desc_id|desc_en|og_image}`; `alternateUrls = { id, en, xDefault }` path bersih; `ogImage` selalu URL absolut.
- **Referensi Pola:** `middleware/seoMiddleware.js` & `utils/contactIcons.js`.
- **Batasan Negatif:** Dilarang menyentuh `views/`, `sitemapGenerator.js`, `settingService.js`, atau CSS.
- **Skill:** `api-and-interface-design`, `test-driven-development`.
- **Verifikasi:** `npm run lint && node --test tests/test-t512-seo-middleware.js`

---

### [DONE] `T-513` `[Tier: Hydrogen Medium]` — Sitemap Dwibahasa (`/en`) & `resolveBaseUrl` pada `seoController.js`
- **File Terdampak (3 file):** `utils/sitemapGenerator.js`, `controllers/public/seoController.js`, `tests/test-t513-sitemap-bilingual.js` *(baru)*
- **Langkah Kerja:**
  1. Perbarui `utils/sitemapGenerator.js` memakai `buildAlternateUrls(cleanBaseUrl, routePath)` dan helper `renderBilingualUrlPair()` (`<= 40` baris) untuk menerbitkan **2 blok `<url>`** (versi ID & EN `/en/...`) bagi 6 rute statis, produk published non-noindex, dan post published non-noindex — masing-masing dengan 3 `xhtml:link` timbal balik (`hreflang="id"`, `hreflang="en"`, `hreflang="x-default"`, 0 `?lang=`, 0 `/admin`).
  2. Perbarui `controllers/public/seoController.js` agar `robots()` dan `sitemap()` menggunakan `resolveBaseUrl(req)` dari `middleware/seoMiddleware.js`, tetap mempertahankan `Disallow: /admin`, `Disallow: /admin/*`, `Disallow: /api/*`.
  3. Tulis unit test `tests/test-t513-sitemap-bilingual.js` (`node:test`, mock model) memverifikasi pasangan `<loc>` ID & EN, `xhtml:link` timbal balik, 0 `?lang=`, filter `noindex`, 0 `/admin`, dan `APP_BASE_URL` pada `robots.txt`.
- **Kontrak Data Eksplisit:** Pasangan `<loc><baseUrl>/</loc>` & `<loc><baseUrl>/en</loc>`, `<loc><baseUrl>/products/<slug></loc>` & `<loc><baseUrl>/en/products/<slug></loc>`, masing-masing dengan 3 `xhtml:link` identik.
- **Referensi Pola:** `utils/sitemapGenerator.js` & `middleware/seoMiddleware.js` (`resolveBaseUrl`).
- **Batasan Negatif:** Dilarang menyentuh model DB, migration, view EJS, atau middleware lain.
- **Skill:** `test-driven-development`.
- **Verifikasi:** `npm run lint && node --test tests/test-t513-sitemap-bilingual.js`

---

### [DONE] `T-514` `[Tier: Hydrogen Medium]` — Fix A.2 `resolvePublicPageKey()` di `head.ejs` & Integrasi Meta `homeController` + `pageController`
- **File Terdampak (4 file):** `views/partials/head.ejs`, `controllers/public/homeController.js`, `controllers/public/pageController.js`, `tests/test-t514-head-page-meta.js` *(baru)*
- **Dugaan Akar Masalah (A.2):** `views/partials/head.ejs` baris 103–117 mencocokkan `routePath` mentah sehingga rute berprefix `/en` tanpa `pageStyle` eksplisit jatuh ke `'404'`; baris 18–20 juga masih fallback ke `?lang=id|en`.
- **Langkah Kerja:**
  1. Perbarui `views/partials/head.ejs`:
     - Di `resolvePublicPageKey()`, strip prefix `/en` (`/en` -> `/`, `/en/...` -> `/...`) sebelum pencocokan `PUBLIC_PAGE_STYLES`.
     - Hapus fallback `?lang=id` & `?lang=en` pada baris 18–20.
     - Pastikan prioritas metadata: `seoObj.title` (custom CMS persis apa adanya `4a` / entitas) -> `title` -> `settings.meta_title_*` -> fallback merek; `seoObj.description` -> `metaDescription` -> `settings.meta_description_*` -> fallback; `seoObj.ogImage` (`5b` URL absolut) -> `ogImage` -> default; propagasi ke `<title>`, `meta[name="description"]`, `og:*`, dan `twitter:*`.
  2. Pastikan `controllers/public/homeController.js` & `controllers/public/pageController.js` (`about`, `capabilities`) meneruskan fallback title sistem tanpa menimpa `res.locals.seo.title` / `ogImage` kustom CMS (tanpa menyentuh layout Homepage).
  3. Tulis `tests/test-t514-head-page-meta.js` (`node:test`, `ejs.renderFile`) menguji `resolvePublicPageKey` seluruh rute EN, custom title tanpa suffix, custom description, custom OG Image URL absolut, fallback kosong, dan 0 `?lang=`.
- **Kontrak Data Eksplisit:** `resolvePublicPageKey('', '/en') === 'home'`, `'/en/products' -> 'products'`, `'/en/products/x' -> 'product-detail'`, `'/en/about' -> 'about'`, `'/en/capabilities' -> 'capabilities'`, `'/en/news' -> 'news'`, `'/en/news/x' -> 'news-detail'`, `'/en/contact' -> 'contact'`.
- **Referensi Pola:** `views/partials/head.ejs` & `tests/test-public-css-modular.js`.
- **Batasan Negatif:** Dilarang mengubah `views/public/index.ejs`, daftar 25 berkas `PUBLIC_PAGE_STYLES`, atau menambah inline style/script.
- **Skill:** `test-driven-development`, `code-simplification`.
- **Verifikasi:** `npm run lint && npm run lint:views && node --test tests/test-t514-head-page-meta.js`

---

### [DONE] `T-515` `[Tier: Argon Medium]` — Integrasi Meta Dinamis & Redirect Sadar Bahasa pada Controller/Service Produk, Berita, & Kontak
- **File Terdampak (4 file):** `controllers/public/productController.js`, `services/publicProductService.js`, `controllers/public/postController.js`, `controllers/public/contactController.js`
- **Langkah Kerja:**
  1. `controllers/public/productController.js` & `services/publicProductService.js`: jaga metadata & `ogImage` dinamis `/products/:slug` tidak tertimpa slot `products`; perbaiki `canonicalUrl` detail produk menyertakan prefix `/en` saat `currentLang === 'en'` (jika `product.canonical_url` kosong); pertahankan `applyCatalogNoIndex` pada filter katalog.
  2. `controllers/public/postController.js`: pada `detail()` saat `result.status === 'redirect'`, bungkus `result.redirectUrl` dengan `localizePath(result.redirectUrl, context.currentLang)` agar `/en/news/:oldSlug` redirect 301 ke `/en/news/:newSlug`; pertahankan metadata detail artikel.
  3. `controllers/public/contactController.js`: pada `sendSubmissionError()` & `sendSubmissionSuccess()`, gunakan `localizePath('/contact?...', req.lang)` untuk redirect non-AJAX (`/en/contact?success=1#form-status` / `?error=...#form-status`), jaga CSRF, honeypot, dan Cloudflare Turnstile 100% utuh.
- **Kontrak Data Eksplisit:** `GET /en/news/<old>` -> `301 /en/news/<new>`; `POST /en/contact` non-AJAX -> `302 /en/contact?success=1#form-status`; `GET /en/products/<slug>` -> `canonicalUrl = <baseUrl>/en/products/<slug>`.
- **Referensi Pola:** `controllers/public/productController.js` (`applyDetailSeo`) & `controllers/public/contactController.js`.
- **Batasan Negatif:** Dilarang mengubah verifikasi Turnstile, `rateLimiter`, query SQL, atau layout view.
- **Skill:** `api-and-interface-design`, `security-and-hardening`.
- **Verifikasi:** `npm run lint && node --test tests/test-public-services.js`

---

### [DONE] `T-516` `[Tier: Argon Medium]` — Backend & Validasi Pengaturan SEO 6 Halaman + OG Image (`settingSeoService.js`)
- **File Terdampak (4 file):** `services/settingSeoService.js` *(baru)*, `services/settingService.js`, `controllers/admin/settingController.js`, `tests/test-t516-setting-seo-service.js` *(baru)*
- **Langkah Kerja:**
  1. Buat `services/settingSeoService.js` (mirror `services/settingFooterService.js`, fungsi `<= 40` baris) mengekspor `validatePageSeoSettings(body)` & `applyPageSeoUpdates(updates, body)` menggunakan `SEO_PAGE_SLOTS` (6 slot), `SEO_META_TITLE_MAX_LEN` (`70`), `SEO_META_DESC_MAX_LEN` (`160`), `SEO_OG_IMAGE_MAX_LEN` (`255`), `isAllowedSeoOgImageUrl` dari `utils/pageSeoMeta.js`, serta `stripHtmlTags` & `SettingValidationError`.
  2. Validasi ketat 30 key whitelist: strip HTML & control chars; tolak Title `> 70`, Desc `> 160`, atau `og_image` tidak lolos whitelist (`javascript:`, `data:`, `..`, non-gambar) dengan `SettingValidationError`; terima `''` untuk fallback; abaikan key asing.
  3. Integrasikan `applyPageSeoUpdates(updates, body)` di `services/settingService.js` (tabel `settings` tanpa migrasi DDL + `clearSettingsCache()`), dan suplai `seoPageSlots`, `SEO_META_TITLE_MAX_LEN`, `SEO_META_DESC_MAX_LEN` pada `controllers/admin/settingController.js`.
  4. Tulis unit test `tests/test-t516-setting-seo-service.js` (`node:test`) menguji seluruh kasus valid, batas tepat `70`/`160`, batas `71`/`161`, sanitasi HTML, OG Image valid & berbahaya, kosong, dan key asing.
- **Kontrak Data Eksplisit:** 30 field POST `seo_meta_{home|products|about|capabilities|news|contact}_{title_id|title_en|desc_id|desc_en|og_image}`; error -> redirect 302 `/admin/settings?error=...`.
- **Referensi Pola:** `services/settingFooterService.js` (`validateFooterDescriptions`, `applyFooterUpdates`).
- **Batasan Negatif:** Dilarang membuat migrasi DDL baru atau mengubah logika WA, Favicon, Footer, atau Dual Location di `settingService.js`.
- **Skill:** `security-and-hardening`, `test-driven-development`.
- **Verifikasi:** `npm run lint && node --test tests/test-t516-setting-seo-service.js && node tests/test-t323-setting-footer-service.js`

---

### [DONE] `T-517` `[Tier: Hydrogen Medium]` — View Partial, Media Picker OG Image, CSS `.stg-seo-*` (Token Only), & Live Counter JS CMS
- **File Terdampak (4 file):** `views/admin/settings/partials/seo-pages-card.ejs` *(baru, `<= 100` baris)*, `views/admin/settings/index.ejs`, `public/css/admin/page-settings.css`, `public/js/admin-settings.js`
- **Langkah Kerja:**
  1. Buat `views/admin/settings/partials/seo-pages-card.ejs`: kartu `.form-card` *"7. Pengaturan SEO Halaman (Meta Title, Description & OG Image)"* dengan loop `seoPageSlots` (6 halaman). Tiap blok (`.stg-seo-page-block`) berisi:
     - Grid `form-row-2` ID & EN: `<input type="text" maxlength="70">` + `<textarea rows="2" maxlength="160">`, `<label for>`, `aria-describedby`, dan `.stg-char-count` (`aria-live="polite"`, `data-seo-counter-target`, `data-seo-max="70|160"`).
     - Pemilih OG Image memakai `.media-picker-component` eksisting (`id="seo_meta_<slot>_og_image"`, `.stg-seo-og-preview`, `.btn-open-media-picker[data-target][data-picker-type="image"]`, `.btn-clear-media`).
     - Escape `<%= ... %>`, 0 inline style, 0 inline handler, 0 komentar HTML.
  2. Include partial di `views/admin/settings/index.ejs` sebelum `sticky-actions`.
  3. Tambah CSS ter-scope `.stg-seo-*` di `public/css/admin/page-settings.css` memakai 100% token `public/css/tokens.css` (0 hex; `--bg-subtle`, `--bg-base`, `--color-border`, `--color-text-muted`, `--color-warning-text`, `--color-error-text-deep`, `--color-primary`), responsif 1 kolom mobile, focus ring keyboard jelas.
  4. Tambah `initSeoPageCounters()` & `validateSeoPageFields()` di `public/js/admin-settings.js` (0 `innerHTML`, CSP-safe): update live `N / 70` & `N / 160`, state `.stg-seo-count--warn`/`.stg-seo-count--over`, blokir submit jika over limit.
- **Kontrak Data Eksplisit:** Class unik `.stg-seo-grid`, `.stg-seo-page-block`, `.stg-seo-page-head`, `.stg-seo-page-path`, `.stg-seo-textarea`, `.stg-seo-og-wrap`, `.stg-seo-og-preview`, `.stg-seo-og-img`, `.stg-seo-count--warn`, `.stg-seo-count--over`.
- **Referensi Pola:** `views/admin/settings/partials/visual-identity-card.ejs` & `views/admin/settings/partials/footer-content-card.ejs`.
- **Batasan Negatif:** Dilarang mengubah `.form-card`, `.form-group`, `.form-row-2`, `public/js/media-picker.js`, kartu #1–#6, atau menulis kode warna hex/inline style.
- **Skill:** `antislop`, `frontend-ui-engineering`.
- **Verifikasi:** `npm run lint && npm run lint:views`

---

### [DONE] `T-518` `[Tier: Hydrogen Medium]` — Link & Switcher Sadar Bahasa pada Chrome Publik Global (`navbar`, `footer`, `cta-global`, `404`)
- **File Terdampak (4 file):** `views/partials/navbar.ejs`, `views/partials/footer.ejs`, `views/partials/cta-global.ejs`, `views/public/404.ejs`
- **Langkah Kerja:**
  1. `views/partials/navbar.ejs`: arahkan `.lang-sw` ke `langSwitchUrls.id` & `langSwitchUrls.en` (`hreflang="id"`/`"en"`), bungkus brand/menu/CTA internal dengan `localePath(...)`, dan hitung `.active` berdasarkan `canonicalPath`.
  2. `views/partials/footer.ejs`: bungkus brand `/`, CTA `/contact`, dan item internal `activeFooterLinks` dengan `localePath(...)`; biarkan URL eksternal, `tel:`, `mailto:`, dan `/sitemap.xml` utuh.
  3. `views/partials/cta-global.ejs`: tentukan `pageKey` dari `canonicalPath` (strip `/en`) dan bungkus `btn1Url`/`btn2Url` internal dengan `localePath(...)`.
  4. `views/public/404.ejs`: bungkus tautan `/` dan `/contact` dengan `localePath(...)`.
- **Kontrak Data Eksplisit:** Di `/products?category=hdpe`, switcher ID -> `/products?category=hdpe`, EN -> `/en/products?category=hdpe`.
- **Referensi Pola:** `views/partials/navbar.ejs` & `views/partials/footer.ejs`.
- **Batasan Negatif:** Dilarang mengubah DOM visual, `public/css/layout.css`, atau `public/js/main.js`.
- **Skill:** `frontend-ui-engineering`.
- **Verifikasi:** `npm run lint && npm run lint:views && node tests/test-t140-t141-footer-bugs.js`

---

### [DONE] `T-519` `[Tier: Hydrogen Medium]` — Link Internal Sadar Bahasa pada Homepage (Layout Dibekukan)
- **File Terdampak (3 file):** `services/homeService.js`, `views/partials/home/categories.ejs`, `views/partials/home/news.ejs`
- **Langkah Kerja:**
  1. Di `services/homeService.js`, bungkus URL internal hasil `resolveSafeHref()` (`banner.cta_url`, `banner.cta_secondary_url`, `certifications.btnUrl`) dan `href: /news/${slugOrId}` dengan `localizePath(url, lang)`.
  2. Di `views/partials/home/categories.ejs`, bungkus `/products?category=...` dan `/products` dengan `localePath(...)`.
  3. Di `views/partials/home/news.ejs`, bungkus `/news` dengan `localePath('/news')`.
- **Kontrak Data Eksplisit:** Di `/en`, seluruh link internal homepage berprefix `/en/...`; tautan eksternal `https://...` & anchor `#...` tetap utuh.
- **Referensi Pola:** `services/homeService.js` (`resolveSafeHref`).
- **Batasan Negatif:** Homepage dibekukan secara visual dan struktur section — dilarang mengubah `views/public/index.ejs`, `public/css/components/home-*.css`, atau `public/js/home*.js`.
- **Skill:** `code-simplification`.
- **Verifikasi:** `npm run lint && npm run lint:views && node --test tests/test-public-services.js`

---

### [DONE] `T-520` `[Tier: Hydrogen Medium]` — Link & AJAX Filter Sadar Bahasa pada Katalog Produk (`products.ejs` & `products.js`)
- **File Terdampak (4 file):** `views/public/products.ejs`, `views/public/partials/product-card-fragment.ejs`, `views/partials/products/sidebar.ejs`, `public/js/products.js`
- **Langkah Kerja:**
  1. `views/public/products.ejs`: tambahkan `data-products-base="<%= localePath('/products') %>"` dan bungkus tautan paginasi dengan `localePath(...)`.
  2. `views/public/partials/product-card-fragment.ejs`: bungkus `detailUrl` dengan `localePath('/products/' + encodeURIComponent(prodSlug))`.
  3. `views/partials/products/sidebar.ejs`: bungkus tautan kategori/reset dengan `localePath(...)`.
  4. `public/js/products.js`: baca base path dari `[data-products-base]` (fallback deteksi prefix `/en`) untuk `nextUrl`, `fetchUrl`, dan `history.pushState`.
- **Kontrak Data Eksplisit:** Filter AJAX di `/en/products` memanggil `/en/products?format=fragment&...`, memperbarui URL ke `/en/products?...`, dan kartu hasil menuju `/en/products/<slug>`.
- **Referensi Pola:** `public/js/products.js` (`fetchUrl` / `nextUrl`).
- **Batasan Negatif:** Dilarang mengubah CSS katalog, logika filter backend, atau layout kartu produk.
- **Skill:** `frontend-ui-engineering`.
- **Verifikasi:** `npm run lint && npm run lint:views`

---

### [DONE] `T-521` `[Tier: Hydrogen Medium]` — Link Sadar Bahasa Partial Katalog & Halaman Detail Produk
- **File Terdampak (4 file):** `views/partials/products/toolbar.ejs`, `views/partials/products/empty-state.ejs`, `views/public/product-detail.ejs`, `views/partials/products/info-cta.ejs`
- **Langkah Kerja:**
  1. `views/partials/products/toolbar.ejs` & `empty-state.ejs`: bungkus link reset `/products` dengan `localePath('/products')`.
  2. `views/public/product-detail.ejs`: bungkus breadcrumb `/`, `/products`, `/products?category=...` dengan `localePath(...)` dan pastikan JSON-LD `Product` memakai `seo.canonicalUrl`.
  3. `views/partials/products/info-cta.ejs`: bungkus `href` tombol RFQ & `data-rfq-base-href` dengan `localePath(...)` agar `product-variants.js` otomatis mewarisi prefix `/en`.
- **Kontrak Data Eksplisit:** Di `/en/products/<slug>`: breadcrumb -> `/en`, `/en/products`; RFQ -> `/en/contact?product=<id>[&variant=...]`.
- **Referensi Pola:** `views/partials/products/info-cta.ejs`.
- **Batasan Negatif:** Dilarang mengubah `public/js/product-variants.js`, lightbox, atau CSS PDP.
- **Skill:** `frontend-ui-engineering`.
- **Verifikasi:** `npm run lint && npm run lint:views`

---

### [DONE] `T-522` `[Tier: Hydrogen Medium]` — Link Sadar Bahasa Halaman Listing & Kartu Berita
- **File Terdampak (4 file):** `views/public/news.ejs`, `views/partials/news/filter-bar.ejs`, `views/partials/news/headline-section.ejs`, `views/partials/news-card.ejs`
- **Langkah Kerja:**
  1. `views/public/news.ejs`: tambah `data-news-base="<%= localePath('/news') %>"` dan bungkus breadcrumb `/` & `/news` dengan `localePath(...)`.
  2. `views/partials/news/filter-bar.ejs`: bungkus `action` form & link reset dengan `localePath('/news')`.
  3. `views/partials/news/headline-section.ejs` & `views/partials/news-card.ejs`: bungkus link artikel `/news/<slug>` dengan `localePath(...)`.
- **Kontrak Data Eksplisit:** Di `/en/news`, seluruh tautan headline, kartu artikel, filter form, dan reset menuju `/en/news` atau `/en/news/<slug>`.
- **Referensi Pola:** `views/partials/news-card.ejs`.
- **Batasan Negatif:** Dilarang mengubah CSS news cards/arrows, layout headline slider, atau `public/js/news-filter.js`.
- **Skill:** `frontend-ui-engineering`.
- **Verifikasi:** `npm run lint && npm run lint:views`

---

### [DONE] `T-523` `[Tier: Hydrogen Medium]` — AJAX Filter Berita (`news-filter.js`), Detail Berita (`news-detail.ejs`), & Related Products
- **File Terdampak (3 file):** `public/js/news-filter.js`, `views/public/news-detail.ejs`, `views/partials/products/related-section.ejs`
- **Langkah Kerja:**
  1. `public/js/news-filter.js`: baca base path dari `[data-news-base]` (fallback deteksi prefix `/en`) lalu pakai di `buildUrl()`, `fetchNews()` (termasuk reset), `history.pushState`, dan pembuatan tautan kartu hasil AJAX.
  2. `views/public/news-detail.ejs`: bungkus breadcrumb `/` & `/news` dengan `localePath(...)`; ganti hardcode `https://euodoo.co.id/news/...` pada `canonicalUrl` & JSON-LD `Article` memakai `seo.canonicalUrl` sadar bahasa & `author.name = 'PT Euodoo Plastic'`.
  3. `views/partials/products/related-section.ejs`: bungkus link `/products?category=...` dengan `localePath(...)`.
- **Kontrak Data Eksplisit:** AJAX filter di `/en/news` memanggil `/en/news?...&ajax=1`, memperbarui URL `/en/news?...`, dan merender kartu `/en/news/<slug>`.
- **Referensi Pola:** `public/js/news-filter.js` (`fetchNews`) & `views/public/news-detail.ejs`.
- **Batasan Negatif:** Dilarang mengubah share modal SweetAlert2, CSS `news-detail.css`, atau struktur artikel.
- **Skill:** `frontend-ui-engineering`.
- **Verifikasi:** `npm run lint && npm run lint:views`

---

### [DONE] `T-524` `[Tier: Hydrogen Medium]` — Link & Form Action Sadar Bahasa pada Kontak/RFQ, About, & Capabilities
- **File Terdampak (4 file):** `views/public/contact.ejs`, `views/partials/contact/rfq-form.ejs`, `views/public/about.ejs`, `views/public/capabilities.ejs`
- **Langkah Kerja:**
  1. `views/public/contact.ejs` & `views/public/about.ejs`: bungkus breadcrumb `/` dengan `localePath('/')`.
  2. `views/partials/contact/rfq-form.ejs`: ubah `action="/contact"` menjadi `action="<%= localePath('/contact') %>"` (jaga `_csrf` & widget Cloudflare Turnstile 100% utuh).
  3. `views/public/capabilities.ejs`: bungkus CTA `/contact` dengan `localePath('/contact')`.
- **Kontrak Data Eksplisit:** Form RFQ di `/en/contact` mengirim `POST /en/contact` dengan `_csrf` dan `cf-turnstile-response` utuh.
- **Referensi Pola:** `views/partials/contact/rfq-form.ejs`.
- **Batasan Negatif:** Dilarang mengubah `public/js/contact.js`, field form RFQ, widget Turnstile, atau CSS halaman.
- **Skill:** `frontend-ui-engineering`, `security-and-hardening`.
- **Verifikasi:** `npm run lint && npm run lint:views`

---

### [DONE] `T-525` `[Tier: Hydrogen Medium]` — Simetri i18n (`locales/id.json`, `en.json`) & Pembaruan Suite Audit Eksisting
- **File Terdampak (4 file):** `locales/id.json`, `locales/en.json`, `tests/test-modul13-seo-audit.js`, `tests/test-public-css-modular.js`
- **Langkah Kerja:**
  1. Tambahkan secara simetris 100% pada `locales/id.json` & `locales/en.json` key label/fallback SEO atau switcher bahasa baru (bila dibutuhkan `T-514..T-518`) sehingga `npm run lint:i18n` lolos 0 error.
  2. Perbarui `tests/test-modul13-seo-audit.js`: verifikasi `<loc>` versi ID & EN (`/en`, `/en/about`, `/en/products`, `/en/capabilities`, `/en/news`, `/en/contact`), 0 `?lang=` di `/sitemap.xml`, dan proteksi CSRF di `/contact` & `/en/contact`.
  3. Perbarui `tests/test-public-css-modular.js`: tambah assertion `resolvePublicPageKey()` untuk seluruh rute `/en*`.
- **Kontrak Data Eksplisit:** 100% simetri `locales/id.json` === `locales/en.json`; 0 `?lang=` pada `/sitemap.xml`.
- **Referensi Pola:** `tests/test-modul13-seo-audit.js` & `tests/test-public-css-modular.js`.
- **Batasan Negatif:** Dilarang menghapus atau melemahkan assertion keamanan/CSS eksisting.
- **Skill:** `test-driven-development`.
- **Verifikasi:** `npm run lint && npm run lint:views && npm run lint:i18n && node tests/test-public-css-modular.js`

---

### [OPEN] `T-526` `[Tier: Argon Medium]` — E2E Regression & QA Playwright Multi-Viewport (ID & EN, SEO Meta, OG Image, `/en`, RFQ, Admin Noindex)
- **File Terdampak (2 file):** `tests/test-seo-meta-en-url-e2e.js` *(baru)*, `tests/test-seo-meta-en-url-smoke.js` *(baru)*
- **Langkah Kerja:**
  1. Bangun suite Playwright `tests/test-seo-meta-en-url-e2e.js` pada viewport `320px`, `768px`, `1024px`, `1440px` untuk bahasa **ID** & **EN**:
     - Navigasi seluruh menu header/footer dan klik switcher `ID / EN` di setiap halaman (`/`, `/products`, `/products/:slug`, `/about`, `/capabilities`, `/news`, `/news/:slug`, `/contact`).
     - Verifikasi `<html lang>`, `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:image`, `og:url`, `twitter:title`, `twitter:description`, `twitter:image`, `<link rel="canonical">`, `hreflang` (`id`, `en`, `x-default`, 0 `?lang=`), serta JSON-LD (`Organization` di `/` & `/en`, `Product`, `Article`).
     - Verifikasi `/admin/settings` Kartu #7: simpan custom Meta Title (persis tanpa auto-append), Description (ID/EN), dan OG Image via Media Picker, uji live counter & penolakan `>70`/`>160`, cek refleksi di 6 halaman publik, lalu reset/pulihkan data uji di `finally`.
     - Verifikasi AJAX filter produk `/en/products`, AJAX filter berita `/en/news`, validasi RFQ + CSRF/Turnstile `/en/contact`, `/sitemap.xml`, `/robots.txt`, `/admin/*` tetap `noindex`, `0` console/page error, `0` 404 CSS/JS, `0` horizontal overflow.
  2. Buat `tests/test-seo-meta-en-url-smoke.js` sebagai verifikasi HTTP/redirect cepat (`301` `/en/`, `301` `?lang=en|id`, `302` `/lang/:code`, `/admin` noindex).
- **Kontrak Data Eksplisit:** Viewport `[320, 768, 1024, 1440]`, Bahasa `['id', 'en']`, `0` console error, `0` horizontal overflow.
- **Referensi Pola:** `tests/test-public-css-visual-qa.js` & `tests/test-t145-qa-regression.js`.
- **Batasan Negatif:** Dilarang memodifikasi kode produksi di task QA ini; data uji CMS wajib dipulihkan setelah tes selesai.
- **Skill:** `browser-testing-with-devtools`, `test-driven-development`.
- **Verifikasi:** `npm run lint && npm run lint:views && npm run lint:i18n && npm run test:seed && node tests/test-seo-meta-en-url-smoke.js && node tests/test-seo-meta-en-url-e2e.js`
