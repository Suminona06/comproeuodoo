Status: ACTIVE | Terakhir diverifikasi: 2026-12-14 | Kode: controllers/public/seoController.js, middleware/seoMiddleware.js, utils/localeUrl.js, utils/pageSeoMeta.js, utils/sitemapGenerator.js, utils/turnstileVerifier.js

# Tech Spec: Modul SEO & Keamanan (SEO & Security)

*Rincian kontrak builder JSON-LD 7 tipe rute publik (`utils/seoSchemaBuilder.js`) berada pada [tech/seo-structured-data.md](seo-structured-data.md).*

## 1. Arsitektur & Komponen
Modul ini mengelola visibilitas mesin pencari dan integritas keamanan platform melalui middleware injeksi metadata otomatis, generator sitemap/robots dinamis, serta lapisan pengaman Helmet, CSRF, dan Turnstile.

---

## 2. Rute & Controller

| Method | Path | Controller / Handler | Middleware | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/robots.txt` | `seoController.robots` | Root saja (`req.baseUrl === ''`) | Generator robots.txt dinamis (`resolveBaseUrl`) |
| `GET` | `/sitemap.xml` | `seoController.sitemap` | Root saja (`req.baseUrl === ''`) | Generator sitemap.xml dwibahasa ID & EN |
| `GET` | `/lang/:code` | `publicRoutes` | - | Set cookie & redirect **302** ke padanan path bahasa target pada halaman sama (anti-open-redirect) |
| `ALL` | `/en` & `/en/*` | `app.use(['/en', '/'], publicRoutes)` | `i18nMiddleware`, `seoMiddleware`, `csrfProtection` | Rute publik Bahasa Inggris (`GET /en/` -> `301 /en`); `/admin/*` tidak ikut `/en` |

---

## 3. Routing Multi-Bahasa (`localeUrl.js`, `i18nMiddleware.js`) & Middleware SEO (`seoMiddleware.js`)
1. **Utilitas Path & Bahasa (`utils/localeUrl.js` & `middleware/i18nMiddleware.js`):**
   - `isBypassLocalePath()` mengecualikan `/admin*`, `/api/*`, `/uploads/*`, `/css/*`, `/js/*`, `/images/*`, `/vendor/*`, `/tinymce/*`, `/robots.txt`, `/sitemap.xml`, `/lang/*`, dan `/leads`.
   - Untuk rute publik, URL selalu menentukan bahasa (`detectLangFromPath()`: `/en` atau `/en/*` -> `'en'`, selain itu `'id'`); permintaan `GET`/`HEAD` berparameter `?lang=en|id` di-redirect **301** ke URL path bersih target sambil mempertahankan query lain.
   - Mengekspor ke `req` & `res.locals`: `req.lang`, `req.canonicalPath`, `res.locals.currentLang`, `res.locals.otherLang`, `res.locals.canonicalPath` (bebas prefix `/en`), `res.locals.localePath(url)` (mempertahankan URL eksternal/`mailto:`/`tel:`/`#`/bypass), dan `res.locals.langSwitchUrls` (`{ id, en }`).
   - Seluruh view publik, AJAX filter (`public/js/products.js` via `data-products-base`, `public/js/news-filter.js` via `data-news-base`), form RFQ (`action="<%= localePath('/contact') %>"`), redirect non-AJAX `contactController.submit`, serta redirect 301 slug lama di `postController.detail` mempertahankan prefix bahasa aktif.
2. **Resolver Meta Halaman & Injeksi `res.locals.seo` (`utils/pageSeoMeta.js`, `middleware/seoMiddleware.js`, `views/partials/head.ejs`):**
   - `seoMiddleware.js` wajib membaca bahasa dari `req.lang || res.locals.currentLang || APP_CONFIG.DEFAULT_LANG` (bukan `req.cookies` langsung).
   - `resolvePageSeoMeta(canonicalPath, lang, settings, baseUrl)` memetakan tepat 5 halaman publik (`home`, `products`, `about`, `news`, `contact`) ke 25 setting key (`seo_meta_<slot>_{title_id,title_en,desc_id,desc_en,og_image}`; detail di [tech/settings-seo.md](settings-seo.md)), dan mengembalikan `null` untuk `/products/:slug`, `/news/:slug`, serta path non-terdaftar termasuk `/capabilities` (HTTP 404).
   - `title` / `ogTitle`: jika Meta Title kustom diisi di CMS halaman maupun entitas Produk/Artikel (`<= 70` char), dirender **persis apa adanya** tanpa auto-append; jika kosong, fallback ke judul controller/view (`nama/judul | PT Euodoo Plastic`) -> `settings.meta_title_*` -> fallback merek `PT Euodoo Plastic`.
   - `description` / `ogDescription`: custom CMS (`<= 160` char) -> `meta_description_*` entitas -> `short_description`/`excerpt` -> `settings.meta_description_*` -> fallback default.
   - `ogImage`: custom `og_image` halaman/entitas (path lokal dikonversi ke URL absolut `${baseUrl}${path}`) -> gambar utama/galeri/cover entitas -> fallback `${baseUrl}/images/hero-factory-precision.webp`.
   - `canonicalUrl` & `alternateUrls`: dibangun berbasis path bersih oleh `buildAlternateUrls(baseUrl, canonicalPath)` (`id` & `xDefault` tanpa prefix, `en` berprefix `/en`, 0 `?lang=`). `publicProductService.js` & `news-detail.ejs` menyertakan prefix `/en` pada `canonicalUrl` saat `currentLang === 'en'`.
   - `robots`: default `'index, follow'`; otomatis `'noindex, nofollow'` pada `/admin` dan `/admin/*` (dan `'noindex, follow'` pada katalog terfilter).
   - `jsonld`: diinjeksi dari `utils/seoSchemaBuilder.js` (seluruh 5 halaman statis + helper untuk detail produk/berita; dilewati pada `/admin*`; detail di [tech/seo-structured-data.md](seo-structured-data.md)).
   - `resolvePublicPageKey()` pada `views/partials/head.ejs` men-strip prefix `/en` sebelum memetakan `PUBLIC_PAGE_STYLES` agar rute EN tidak jatuh ke `'404'`.

---

## 4. Generator Sitemap & Robots
1. **`sitemap.xml` (`utils/sitemapGenerator.js`):**
   - Mengambil 5 rute statis publik (`/`, `/about`, `/products`, `/news`, `/contact`), `products (WHERE status = 'published' AND is_active = 1)`, dan `posts (WHERE status = 'published')` non-`noindex` tanpa URL `/admin` dan tanpa `/capabilities`.
   - Menerbitkan pasangan 2 blok `<url>` per rute (versi ID tanpa prefix & versi EN berprefix `/en/...`), masing-masing dilengkapi 3 `xhtml:link` alternate timbal balik (`hreflang="id"`, `hreflang="en"`, `hreflang="x-default"`) berbasis path bersih tanpa `?lang=`.
   - Normalisasi `<loc>` Beranda ID pada `renderBilingualUrlPair` wajib 100% identik karakter-per-karakter dengan `buildAlternateUrls` dan `<link rel="canonical">` pada HTML publik.
2. **`robots.txt` & `sitemap.xml` (`controllers/public/seoController.js`):**
   - Menggunakan `resolveBaseUrl(req)` (menghormati `APP_BASE_URL` & `ALLOWED_HOSTS`) serta mempertahankan aturan `Disallow: /admin`, `Disallow: /admin/*`, `Disallow: /api/*`, dan `Sitemap: <APP_BASE_URL>/sitemap.xml`.

---

## 5. Parameter Keamanan, Noindex Admin (`FR-35`), & Verifikasi Turnstile
- **HTTP Security Headers (Helmet):** Mengaktifkan `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `Strict-Transport-Security` (HSTS pada produksi).
- **Header & Meta Noindex Rute Admin (`FR-35`):**
  - `app.js` memasang middleware `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` pada mount `/admin` **sebelum** `csrfProtection`, `loginLimiter`, `requireAuth`, `roleMiddleware`, `notFoundHandler`, dan `errorHandler`, sehingga berlaku pada seluruh status kode (`200`, `302`, `400`, `401`, `403`, `429`, `404`, `500`), HTML, JSON API, maupun ekspor CSV di `/admin` dan `/admin/*`.
  - Tag `<meta name="robots" content="noindex, nofollow">` wajib hadir pada `views/admin/login.ejs`, `views/partials/admin-header.ejs`, `views/admin/403.ejs`, serta HTML fallback di `csrfMiddleware.js`, `roleMiddleware.js`, dan `errorHandler.js`.
- **Verifikasi Cloudflare Turnstile (`utils/turnstileVerifier.js`):** Mengirimkan token `cf-turnstile-response` ke `https://challenges.cloudflare.com/turnstile/v0/siteverify` dengan `TURNSTILE_SECRET_KEY`.
- **CSRF Token & Rate Limiting:** CSRF via `crypto.randomBytes(32)` pada seluruh mutasi (`POST`, `PUT`, `DELETE`); `loginLimiter` maks 5/15 mnt (`/admin/login`), `leadLimiter` maks 10/15 mnt (`/contact`, `/leads`).
- **Hardening Sesi Admin, Storage, Favicon, XSS & `.htaccess` `[PENDING T-567..T-573]`:** Rincian sesi stateful MySQL & batas `LocalStorageDriver.delete()` di [tech/admin-auth-security.md](admin-auth-security.md), validasi favicon/logo di [tech/settings-assets.md](settings-assets.md), anti-XSS dialog/toast admin di [tech/admin-ui.md](admin-ui.md), dan proteksi `.htaccess` cPanel (HTTP `404` dotfile/backend + pengecualian AutoSSL) di [tech/ci-cd-seeding.md](ci-cd-seeding.md).
