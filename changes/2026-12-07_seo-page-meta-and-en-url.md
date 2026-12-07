# Proposal Perubahan: Pengaturan Meta SEO Dinamis per Halaman & URL Multi-Bahasa (`/en`)

Tanggal: 2026-12-07 | Status: **MERGED KE SPEC (`FR-43`, `FR-44`; `T-510..T-526` terdaftar di `.agents/3-TASKS.md`)**

---

## 1. Konteks

Menambahkan pengelolaan **Meta Title**, **Meta Description** (ID & EN), dan **OG Image** dinamis per halaman publik (6 halaman) di `/admin/settings` tanpa migrasi DDL, sekaligus memigrasikan Bahasa Inggris ke URL prefix `/en/...` lengkap dengan `canonical`, `hreflang`, JSON-LD, dan `sitemap.xml` bersih tanpa `?lang=`. Proposal ini juga menutup 2 celah teknis pada `middleware/seoMiddleware.js` dan `views/partials/head.ejs` tanpa mengubah layout visual Homepage maupun proteksi `noindex` area `/admin/*`.

---

## 2. Delta Spesifikasi per Modul

> Catatan: Penomoran fitur baru melanjutkan ID `FR-42` aktif lintas modul PRD menjadi **`FR-43`** dan **`FR-44`**. Seluruh keputusan terbuka telah dikunci sesuai pilihan Azis (**`1a, 2a, 3a, 4a, 5b`**).

### A. `prd/seo-security.md` & `tech/seo-security.md`

| Aspek | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **PRD — Meta SEO per Halaman (`FR-43`, Baru)** | `FR-20` hanya menyinggung metadata entitas konten dan global fallback; belum ada pengaturan CMS khusus Meta Title, Meta Description, & OG Image untuk halaman utama publik. | Tambah **`FR-43`**: Pengaturan **Meta Title** (ID & EN, maks `70` karakter), **Meta Description** (ID & EN, maks `160` karakter), serta **OG Image** per halaman (via Universal Media Picker, disarankan `1200x630`) di Kartu #7 `/admin/settings` (khusus Superadmin) untuk 6 halaman publik: **Homepage**, **Products**, **About Us**, **Capabilities**, **News**, dan **Contact**. Meta Title kustom dirender **persis apa adanya** (tanpa auto-append `\| PT Euodoo Plastic`); jika field dikosongkan, otomatis fallback ke judul/deskripsi/OG Image default sistem. Nilai dinamis mengisi `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:image`, `twitter:title`, `twitter:description`, dan `twitter:image` tanpa merusak metadata dinamis detail produk (`/products/:slug`) maupun detail berita (`/news/:slug`). |
| **PRD — URL Multi-Bahasa `/en` (`FR-44`, Baru)** | Bahasa Inggris hanya dikendalikan lewat cookie `euodoo_lang` dan query `?lang=en` pada URL yang sama; `hreflang` dan `sitemap.xml` masih menempelkan `?lang=id` dan `?lang=en`. | Tambah **`FR-44`**: Bahasa Indonesia tetap pada URL default tanpa prefix (`/` dan subhalamannya), sedangkan Bahasa Inggris diakses melalui URL berprefix **`/en/...`** (`/en`, `/en/products`, `/en/products/:slug`, `/en/about`, `/en/capabilities`, `/en/news`, `/en/news/:slug`, `/en/contact`). URL selalu menang atas cookie (`/` selalu ID, `/en` selalu EN); akses lama `?lang=en`/`?lang=id` di-redirect **301** ke URL path bersih target; `/lang/:code` mengarahkan (**302**) ke padanan URL bahasa target pada halaman sama. Seluruh `<html lang>`, `<link rel="canonical">`, `hreflang` (`id`, `en`, `x-default`), `og:url`, dan `sitemap.xml` memakai URL path bersih tanpa `?lang=`. Tautan internal publik, switcher bahasa, filter AJAX, form Kontak/RFQ (CSRF + Turnstile utuh), dan redirect 301 slug berita konsisten mempertahankan bahasa aktif. Area `/admin/*` tetap tanpa prefix `/en` dan tetap `noindex` total (`FR-35`). |
| **Tech — `seoMiddleware.js` (Fix A.1 + Resolver)** | Membaca `req.cookies?.[LANG_COOKIE_NAME]` langsung; JSON-LD `Organization` hanya dicek pada `currentPath === '/'`; `alternateUrls` memakai `${canonicalUrl}?lang=id/en`. | Wajib membaca `req.lang` / `res.locals.currentLang` dari `i18nMiddleware`; injeksi JSON-LD `Organization` aktif pada beranda ID (`/`) **dan** beranda EN (`/en`); `canonicalUrl` dan `alternateUrls` (`id`, `en`, `xDefault`) dibangun berbasis path bersih oleh `utils/localeUrl.js`; metadata 6 halaman publik (`customTitle`, `customDescription`, `customOgImage` URL absolut) di-resolve oleh `utils/pageSeoMeta.js` dari tabel `settings` tanpa menimpa detail produk/berita. |
| **Tech — `i18nMiddleware.js`, `app.js`, `routes/publicRoutes.js`** | Bahasa ditentukan oleh `?lang=` > cookie > default `'id'`; `publicRoutes` hanya di-mount di `'/'`; `/lang/:code` hanya set cookie lalu redirect ke path sama tanpa mengubah prefix URL. | `i18nMiddleware` menetapkan bahasa murni dari prefix `/en` (URL selalu menang atas cookie), melakukan redirect **301** untuk `GET`/`HEAD` berparameter `?lang=en\|id` ke path bersih, dan mengekspor helper `res.locals.localePath`, `res.locals.canonicalPath`, dan `res.locals.langSwitchUrls`. `app.js` me-mount `publicRoutes` pada `['/en', '/']` + normalisasi `301` `/en/` -> `/en`, tanpa menyentuh `/admin/*`, `/robots.txt`, `/sitemap.xml`, maupun aset statis. `/lang/:code` redirect **302** ke padanan path bahasa target (validasi anti-open-redirect utuh). |
| **Tech — `utils/sitemapGenerator.js` & `seoController.js`** | `sitemap.xml` hanya menerbitkan 1 `<url>` per rute dengan `xhtml:link` berformat `?lang=id` & `?lang=en`; `seoController.js` merakit `baseUrl` manual dari `req.protocol` + `req.get('host')`. | `sitemap.xml` menerbitkan pasangan `<url>` untuk versi ID **dan** versi EN (6 rute statis termasuk `/capabilities`, produk published non-noindex, post published non-noindex) masing-masing dengan `xhtml:link` timbal balik lengkap (`id`, `en`, `x-default`) berbasis path bersih tanpa `?lang=`. `seoController.js` memakai `resolveBaseUrl(req)` agar konsisten di balik reverse proxy/staging. |

### B. `prd/settings.md` & `tech/settings.md` *(+ Sub-Modul Baru `tech/settings-seo.md`)*

| Aspek | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **PRD (`prd/settings.md`)** | `FR-22` memiliki 4 kelompok pengaturan global; `FR-23` menambah konten footer; `FR-30` menambah ikon/badge dual lokasi. Belum ada pengaturan Meta SEO per halaman. | Menambahkan rujukan ringkas ke **`FR-43`** sebagai Kartu #7 *"Pengaturan SEO Halaman"* pada `/admin/settings` (khusus **Superadmin**) memakai tabel key-value `settings` tanpa migrasi DDL baru: Meta Title (ID/EN, `<= 70` char), Meta Description (ID/EN, `<= 160` char), dan OG Image per halaman via Universal Media Picker untuk 6 halaman publik (`home`, `products`, `about`, `capabilities`, `news`, `contact`). |
| **Tech (`tech/settings.md` -> `tech/settings-seo.md`)** | Bagian E hanya mencatat fallback global `meta_title_{id,en}` dan `meta_description_{id,en}`. `views/admin/settings/index.ejs` memuat 6 partial kartu. | Menambahkan 30 setting key di tabel `settings` tanpa migrasi DDL: `seo_meta_<slot>_title_id`, `seo_meta_<slot>_title_en`, `seo_meta_<slot>_desc_id`, `seo_meta_<slot>_desc_en`, dan `seo_meta_<slot>_og_image` untuk 6 slot (`home`, `products`, `about`, `capabilities`, `news`, `contact`). Detail validasi `services/settingSeoService.js`, partial `views/admin/settings/partials/seo-pages-card.ejs` (termasuk komponen `.media-picker-component` eksisting), class `.stg-seo-*` (100% token `public/css/tokens.css`, 0 hex, 0 inline style/handler), dan live counter di `public/js/admin-settings.js` dipisah ke sub-modul baru `tech/settings-seo.md` agar `tech/settings.md` tetap `< 8KB`. |

### C. `prd/public-header-motion.md` & `tech/public-header-motion.md`

| Aspek | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **PRD (`prd/public-header-motion.md`)** | Kontrak visual/tipografi/motion navbar tidak mendefinisikan perilaku URL switcher bahasa ID/EN dan tautan menu sadar bahasa. | Layout, tipografi, anti-seam, dan motion drawer tetap **identik 100%**. Switcher bahasa `ID / EN` menavigasi langsung ke padanan URL bahasa target pada halaman aktif (`/` <-> `/en`, `/products` <-> `/en/products`, dst.), dan seluruh tautan menu/logo/CTA header otomatis mengikuti bahasa aktif (`localePath`) dengan status `.active` akurat di rute ID maupun EN. |
| **Tech (`tech/public-header-motion.md`)** | `views/partials/navbar.ejs` memakai href statis (`/`, `/products`, `/about`, `/news`, `/contact`, `/lang/id`, `/lang/en`) dan mencocokkan `path === '/...'` secara mentah. | `views/partials/navbar.ejs` memakai `langSwitchUrls.id` & `langSwitchUrls.en` untuk `.lang-sw`, memakai `localePath(...)` untuk brand, item menu, dan tombol CTA, serta mencocokkan status `.active` terhadap `canonicalPath` (path bebas prefix bahasa). Tidak ada perubahan CSS pada `public/css/layout.css` atau `public/js/main.js`. |

### D. Dampak Lintas-Modul Referensi Baca-Saja (Tanpa Ubah Layout/Visual)

- **`tech/public-ui-css.md` (`views/partials/head.ejs` — Fix A.2):** `resolvePublicPageKey()` wajib men-strip prefix `/en` sebelum mencocokkan rute agar seluruh rute EN tidak jatuh ke `'404'` dan tetap memuat bundel CSS halaman yang benar.
- **`tech/footer.md` (`views/partials/footer.ejs` & `views/partials/cta-global.ejs`):** Tautan internal footer (brand, CTA `/contact`, item internal `footerNavLinks` berawalan `/`) dan Global CTA (`pageKey` + `btn1Url`/`btn2Url` internal) memakai `localePath` & `canonicalPath`; tautan eksternal `http(s)://`, `mailto:`, `tel:`, `#anchor`, dan `/sitemap.xml` tidak diprefix `/en`. CSS `.ft-*` & visual Homepage tetap dibekukan.

---

## 3. Keputusan Terkunci (Disetujui Azis: `1a, 2a, 3a, 4a, 5b`)

| # | Topik | Keputusan Terkunci | Dampak Implementasi Utama |
| :-: | :--- | :--- | :--- |
| **1** | Format URL EN subhalaman | **`1a` — Prefix `/en/...`** | Homepage: `/en`; subhalaman: `/en/products`, `/en/products/:slug`, `/en/about`, `/en/capabilities`, `/en/news`, `/en/news/:slug`, `/en/contact`. Mount Express pada `['/en', '/']`. |
| **2** | Prioritas URL vs Cookie & kompatibilitas lama | **`2a` — URL selalu menang + redirect `301` `?lang=`** | `/` selalu ID, `/en` selalu EN (mengabaikan cookie lama); `GET`/`HEAD` dengan `?lang=en\|id` redirect **301** ke URL path bersih target; `/lang/:code` redirect **302** ke padanan path bahasa target pada halaman sama. |
| **3** | Lokasi & hak akses CMS SEO | **`3a` — Kartu #7 di `/admin/settings` (Superadmin)** | Menambahkan partial `seo-pages-card.ejs` pada `/admin/settings` (khusus Superadmin), tersimpan di tabel key-value `settings` tanpa migrasi DDL baru. |
| **4** | Akhiran merek Meta Title & `/capabilities` | **`4a` — Render persis apa adanya + sertakan `/capabilities`** | Meta Title kustom dirender persis apa adanya tanpa auto-append `\| PT Euodoo Plastic` (`<= 70` char); kosong -> fallback default sistem. Total **6 slot halaman**: `home`, `products`, `about`, `capabilities`, `news`, `contact`. |
| **5** | Cakupan field SEO per halaman | **`5b` — Meta Title + Meta Description (ID/EN) + OG Image via Media Picker** | Tiap slot dari 6 halaman memiliki 5 key setting: `title_id`, `title_en`, `desc_id`, `desc_en`, dan `og_image` (pemilih `.media-picker-component`, URL absolut untuk `og:image` & `twitter:image`, kosong -> fallback OG Image default global). |

---

## 4. Rencana Task (Medium-Ready — Mulai `T-510`)

> Seluruh task dirancang maksimal **2–4 file** per sesi, berurutan per layer, dilengkapi kontrak data eksplisit, referensi pola existing, batasan negatif, dan verifikasi deterministik — telah dikunci mengikuti keputusan **`1a, 2a, 3a, 4a, 5b`**.

### Audit Akar Masalah Kelompok A (Bukti Pembacaan Kode)
- **Temuan A.1 (`middleware/seoMiddleware.js`):**
  - Baris `143` membaca `req.cookies?.[APP_CONFIG.LANG_COOKIE_NAME] || APP_CONFIG.DEFAULT_LANG` secara langsung alih-alih `req.lang` / `res.locals.currentLang` dari `i18nMiddleware`. Akibatnya bahasa di `res.locals.seo.currentLang` dan deskripsi JSON-LD `Organization` tidak sinkron dengan bahasa rute `/en` (khususnya bagi crawler tanpa cookie).
  - Baris `149` memeriksa `if (currentPath === '/' || currentPath === '')`, sehingga beranda EN (`/en` dan `/en/`) **tidak** menerima JSON-LD `Organization`.
  - Baris `115–119` meng-hardcode `alternateUrls` dengan `?lang=id` dan `?lang=en`.
  - Temuan terkait: `controllers/public/seoController.js` baris `6–8` & `27–29` belum memakai `resolveBaseUrl(req)`; `services/publicProductService.js` baris `221` belum menyertakan prefix `/en` pada `canonicalUrl` detail produk saat `currentLang === 'en'`.
- **Temuan A.2 (`views/partials/head.ejs` & `views/partials/cta-global.ejs`):**
  - `views/partials/head.ejs` baris `103–117`: `resolvePublicPageKey()` mencocokkan `cleanPath` secara mentah terhadap `'/'`, `'/about'`, `'/products'`, `'/news'`, `'/contact'`. Bila rute diawali `/en` (mis. `/en`, `/en/products`, `/en/news/slug`) tanpa `pageStyle` eksplisit, fungsi jatuh ke `'404'` sehingga seluruh CSS modul halaman gagal dimuat.
  - `views/partials/cta-global.ejs` baris `13–31` memiliki pencocokan mentah serupa yang juga akan jatuh ke `'404'` pada rute `/en*` bila `path` masih mengandung `/en`.

---

#### `T-510` `[Tier: Argon Medium]` — Util URL Multi-Bahasa (`utils/localeUrl.js`) & Upgrade `i18nMiddleware.js`
- **File Terdampak (3 file):**
  1. `utils/localeUrl.js` *(baru)*
  2. `middleware/i18nMiddleware.js`
  3. `tests/test-t510-locale-url.js` *(baru)*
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
- **Kontrak Data Eksplisit:**
  - `res.locals.canonicalPath`: selalu path bebas prefix (`'/'`, `'/products'`, `'/news/slug'`).
  - `res.locals.localePath('/products?category=hdpe')` -> `'/en/products?category=hdpe'` (EN) | `'/products?category=hdpe'` (ID).
  - `res.locals.localePath('/')` -> `'/en'` (EN) | `'/'` (ID).
  - HTTP `301` untuk `GET /products?lang=en&sort=newest` -> `/en/products?sort=newest` dan `GET /en/products?lang=id` -> `/products` (`2a`).
- **Referensi Pola:** `utils/contactIcons.js` (util murni ESM terstruktur) & `middleware/i18nMiddleware.js`.
- **Batasan Negatif:** Dilarang menyentuh `app.js`, `routes/publicRoutes.js`, `seoMiddleware.js`, view EJS, atau file CSS.
- **Skill:** `api-and-interface-design`, `test-driven-development`.
- **Verifikasi Deterministik:**
  `npm run lint && node --test tests/test-t510-locale-url.js`

---

#### `T-511` `[Tier: Argon Medium]` — Mounting Rute `/en`, Pembaruan `/lang/:code`, & Guard `app.js`
- **File Terdampak (3 file):**
  1. `app.js`
  2. `routes/publicRoutes.js`
  3. `tests/test-t511-en-routing.js` *(baru)*
- **Langkah Kerja:**
  1. Di `app.js`:
     - Mount `publicRoutes` untuk melayani prefix `/en` dan root `/` (`app.use(['/en', '/'], publicCacheMiddleware, publicRoutes)` — `1a`) sambil memastikan `/admin` tetap ter-mount sebelum rute publik, mempertahankan header `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`, dan **tidak** ter-mount di `/en/admin`.
     - Pastikan `res.locals.path` konsisten berisi `req.canonicalPath || req.path` (atau `stripLocalePrefix(req.path)`) sehingga pengecekan rute di template tetap aman, dan pertahankan `csrfProtection` aktif pada `POST /en/contact` & `POST /en/leads`.
     - Normalisasi trailing slash `GET /en/` -> **301** `/en` agar tidak terjadi duplikasi URL kanonikal beranda EN.
  2. Di `routes/publicRoutes.js`:
     - Perbarui handler `GET /lang/:code` agar `resolveSafeReturnPath()` tetap menolak open redirect, lalu memetakan path pengembali melalui `localizePath(returnPath, targetLang)` dan melakukan `res.redirect(302, localizedTarget)` dengan `Cache-Control: no-store`.
     - Pastikan `/robots.txt` dan `/sitemap.xml` hanya disajikan pada root (`req.baseUrl === ''`), bukan `/en/robots.txt` atau `/en/sitemap.xml` (404 jika diakses lewat `/en/robots.txt` atau redirect/404 konsisten).
  3. Tulis test HTTP/Express `tests/test-t511-en-routing.js` (`node:test`) memverifikasi `/en` (200), `/en/` (301 -> `/en`), `/en/about`, `/en/products`, `/en/news`, `/en/contact`, `/lang/en` dengan Referrer `/products?sort=newest` -> `/en/products?sort=newest`, `/lang/id` dengan Referrer `/en/about` -> `/about`, serta `/admin` & `/en/admin` (404 / noindex).
- **Kontrak Data Eksplisit:**
  - `GET /en/` -> `301 Location: /en`.
  - `GET /lang/en` (`Referrer: https://host/products?page=2`) -> `302 Location: /en/products?page=2`.
  - `GET /lang/id` (`Referrer: https://host/en/products?page=2`) -> `302 Location: /products?page=2`.
  - `GET /lang/en` (`Referrer: https://evil.com/phish`) -> `302 Location: /en` (proteksi open redirect utuh).
  - `POST /en/contact` tanpa CSRF token -> `403`.
- **Referensi Pola:** `routes/publicRoutes.js` (`resolveSafeReturnPath`) & `app.js` (mount `/admin` + `/`).
- **Batasan Negatif:** Dilarang mengubah `middleware/seoMiddleware.js`, `views/`, CSS, atau middleware auth/admin.
- **Skill:** `security-and-hardening`, `test-driven-development`.
- **Verifikasi Deterministik:**
  `npm run lint && node --test tests/test-t511-en-routing.js`

---

#### `T-512` `[Tier: Argon Medium]` — Resolver Meta SEO Halaman (`utils/pageSeoMeta.js`) & Fix A.1 `seoMiddleware.js`
- **File Terdampak (3 file):**
  1. `utils/pageSeoMeta.js` *(baru)*
  2. `middleware/seoMiddleware.js`
  3. `tests/test-t512-seo-middleware.js` *(baru)*
- **Langkah Kerja:**
  1. Buat `utils/pageSeoMeta.js` berisi:
     - Konstanta batas panjang: `SEO_META_TITLE_MAX_LEN = 70`, `SEO_META_DESC_MAX_LEN = 160`, `SEO_OG_IMAGE_MAX_LEN = 255`.
     - Daftar **6 slot halaman** `SEO_PAGE_SLOTS` (`4a` & `5b`): `home` (`/`), `products` (`/products`), `about` (`/about`), `capabilities` (`/capabilities`), `news` (`/news`), dan `contact` (`/contact`), lengkap dengan definisi 5 setting keys per slot (`seo_meta_<slot>_title_id`, `seo_meta_<slot>_title_en`, `seo_meta_<slot>_desc_id`, `seo_meta_<slot>_desc_en`, `seo_meta_<slot>_og_image`) dan label CMS.
     - Fungsi `isAllowedSeoOgImageUrl(rawUrl)`: izinkan kosong `''`, path internal Media Library aman (`/uploads/...` atau `/images/...` dengan ekstensi `.webp|.jpg|.jpeg|.png|.avif`, bebas `..`/`\`/`//`/control chars), atau URL `https://` valid (bebas `javascript:`/`data:`).
     - Fungsi `resolveSeoPageSlot(canonicalPath)` (cocok persis hanya 6 halaman daftar/statis — return `null` untuk `/products/:slug` dan `/news/:slug` agar metadata & OG Image detail entitas tidak tertimpa).
     - Fungsi `resolvePageSeoMeta(canonicalPath, lang, settings, baseUrl)` yang men-strip HTML & trim nilai kustom, mengubah path lokal `og_image` menjadi URL absolut `${baseUrl}${ogPath}`, serta mengembalikan `{ slot, customTitle, customDescription, customOgImage }` (kosong -> `''` agar jatuh ke fallback default sistem).
  2. Perbaiki `middleware/seoMiddleware.js` (Fix A.1 + upgrade):
     - Ganti pembacaan bahasa di baris `143` dari `req.cookies?.[...]` menjadi `req.lang || res.locals?.currentLang || APP_CONFIG.DEFAULT_LANG`.
     - Gunakan `canonicalPath = req.canonicalPath || stripLocalePrefix(currentPath)` dan `buildAlternateUrls(baseUrl, canonicalPath)` untuk mengisi `canonicalUrl` (tanpa trailing slash, kecuali root ID `baseUrl`), `alternateUrls` (`id`, `en`, `xDefault` path bersih tanpa `?lang=`), serta `ogUrl`.
     - Perbaiki kondisi JSON-LD `Organization` agar aktif saat `canonicalPath === '/'` (mencakup `/` **dan** `/en`) serta `Organization.url` & `Organization.description` mengikuti `currentLang`.
     - Panggil `resolvePageSeoMeta(canonicalPath, currentLang, res.locals?.settings || {}, baseUrl)`: bila `customTitle` ada, set `res.locals.seo.title` & `res.locals.seo.ogTitle` **persis apa adanya** tanpa auto-append nama perusahaan (`4a`); bila `customDescription` ada, set `res.locals.seo.description` & `res.locals.seo.ogDescription`; bila `customOgImage` ada (`5b`), set `res.locals.seo.ogImage` ke URL absolut tersebut.
     - Pertahankan `res.locals.seo.robots = 'noindex, nofollow'` dan 0 JSON-LD untuk `/admin` & `/admin/*`.
  3. Tulis unit test `tests/test-t512-seo-middleware.js` (`node:test`) memverifikasi Bug A.1 (`req.lang` menang atas cookie), JSON-LD `Organization` pada `/` & `/en` (dan absen di `/about` & `/admin`), path-based `canonicalUrl` & `alternateUrls`, custom Title (persis tanpa suffix)/Description/OG Image (URL absolut) pada 6 halaman vs fallback kosong, serta isolasi `/products/:slug` & `/news/:slug`.
- **Kontrak Data Eksplisit:**
  - Setting keys (30 keys, tanpa DDL baru): `seo_meta_{home|products|about|capabilities|news|contact}_{title_id|title_en|desc_id|desc_en|og_image}`.
  - `res.locals.seo.alternateUrls`: `{ id: '<baseUrl><path>', en: '<baseUrl>/en<path>', xDefault: '<baseUrl><path>' }` (untuk home: `id: '<baseUrl>'`, `en: '<baseUrl>/en'`, `xDefault: '<baseUrl>'`).
  - `res.locals.seo.canonicalUrl`: `id` -> `<baseUrl><path>`; `en` -> `<baseUrl>/en<path>`.
  - `res.locals.seo.ogImage`: `${baseUrl}${customOgPath}` saat diisi (`5b`), fallback `${baseUrl}/images/hero-factory-precision.webp` saat kosong.
- **Referensi Pola:** `middleware/seoMiddleware.js` & `utils/contactIcons.js`.
- **Batasan Negatif:** Dilarang menyentuh `views/`, `sitemapGenerator.js`, `settingService.js`, atau CSS.
- **Skill:** `api-and-interface-design`, `test-driven-development`.
- **Verifikasi Deterministik:**
  `npm run lint && node --test tests/test-t512-seo-middleware.js`

---

#### `T-513` `[Tier: Hydrogen Medium]` — Sitemap Dwibahasa (`/en`) & `resolveBaseUrl` pada `seoController.js`
- **File Terdampak (3 file):**
  1. `utils/sitemapGenerator.js`
  2. `controllers/public/seoController.js`
  3. `tests/test-t513-sitemap-bilingual.js` *(baru)*
- **Langkah Kerja:**
  1. Perbarui `utils/sitemapGenerator.js`:
     - Gunakan helper `buildAlternateUrls(cleanBaseUrl, routePath)` dari `utils/localeUrl.js` dan buat fungsi pembantu `renderBilingualUrlPair(cleanBaseUrl, routePath, lastmod, changefreq, priority)` (`<= 40` baris).
     - Untuk setiap rute statis (`/`, `/about`, `/products`, `/capabilities`, `/news`, `/contact`), produk published non-noindex (`/products/:slug`), dan post published non-noindex (`/news/:slug`), terbitkan **2 blok `<url>`**: satu untuk `<loc>` versi ID dan satu untuk `<loc>` versi EN (`/en...`), masing-masing menyertakan 3 tag `xhtml:link` timbal balik yang valid: `hreflang="id"`, `hreflang="en"`, dan `hreflang="x-default"` (0 `?lang=`).
     - Pastikan XML tetap escape aman dan bebas rute `/admin`.
  2. Perbarui `controllers/public/seoController.js`:
     - Ganti perakitan manual `req.protocol + req.get('host')` dengan `resolveBaseUrl(req)` dari `middleware/seoMiddleware.js` pada `robots()` dan `sitemap()`.
     - Pertahankan seluruh direktif `Disallow: /admin`, `Disallow: /admin/*`, `Disallow: /api/*` pada `/robots.txt`.
  3. Tulis unit test `tests/test-t513-sitemap-bilingual.js` (`node:test`, mock model) memverifikasi pasangan `<loc>` ID & EN, kesimetrisan `xhtml:link` (`id`, `en`, `x-default`), 0 kemunculan `?lang=`, filter `noindex`, 0 `/admin`, serta `robots.txt` memakai `APP_BASE_URL`.
- **Kontrak Data Eksplisit:**
  - Contoh entri XML beranda ID & EN:
    - `<loc>https://staging.euodoo.co.id/</loc>` + `<loc>https://staging.euodoo.co.id/en</loc>` (keduanya membawa `hreflang="id"`, `hreflang="en"`, `hreflang="x-default"` yang identik & timbal balik).
  - Contoh subhalaman: `/products` <-> `/en/products`, `/products/<slug>` <-> `/en/products/<slug>`, `/news/<slug>` <-> `/en/news/<slug>`.
- **Referensi Pola:** `utils/sitemapGenerator.js` & `middleware/seoMiddleware.js` (`resolveBaseUrl`).
- **Batasan Negatif:** Dilarang menyentuh model DB, migration, view EJS, atau middleware lain.
- **Skill:** `test-driven-development`.
- **Verifikasi Deterministik:**
  `npm run lint && node --test tests/test-t513-sitemap-bilingual.js`

---

#### `T-514` `[Tier: Hydrogen Medium]` — Fix A.2 `resolvePublicPageKey()` di `head.ejs` & Integrasi Meta `homeController` + `pageController`
- **File Terdampak (4 file):**
  1. `views/partials/head.ejs`
  2. `controllers/public/homeController.js`
  3. `controllers/public/pageController.js`
  4. `tests/test-t514-head-page-meta.js` *(baru)*
- **Langkah Kerja:**
  1. Perbaiki `views/partials/head.ejs` (Fix A.2 + metadata `<head>`):
     - Di `resolvePublicPageKey(explicitStyle, routePath)`, strip prefix `/en` (`/en` -> `/`, `/en/...` -> `/...`) sebelum mencocokkan path ke kunci `PUBLIC_PAGE_STYLES` agar rute EN tidak jatuh ke `'404'`.
     - Hapus fallback `${canonicalUrl}?lang=id` dan `${canonicalUrl}?lang=en` pada baris `18–20`; gunakan `seoObj.alternateUrls` atau fallback path bersih berbasis `canonicalUrl`.
     - Pastikan prioritas metadata: `seoObj.title` (custom CMS halaman dirender persis tanpa auto-append `4a` / override entitas) -> `title` lokal view -> `settings.meta_title_*` -> default sistem; `seoObj.description` -> `metaDescription` -> `settings.meta_description_*` -> default sistem; dan `seoObj.ogImage` (custom OG Image halaman URL absolut `5b` / gambar entitas) -> `ogImage` lokal -> default global; lalu propagasi otomatis ke `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:image`, `twitter:title`, `twitter:description`, dan `twitter:image`.
  2. Pastikan `controllers/public/homeController.js` dan `controllers/public/pageController.js` (`about`, `capabilities`) meneruskan `title` fallback sistem tanpa menimpa `res.locals.seo.title` / `ogImage` jika admin sudah mengisi custom Meta di CMS (dan tanpa menyentuh layout `views/public/index.ejs`).
  3. Tulis unit test `tests/test-t514-head-page-meta.js` (`node:test`, render `views/partials/head.ejs` via `ejs.renderFile`) memverifikasi:
     - `resolvePublicPageKey('', '/en') === 'home'`, `'/en/products' -> 'products'`, `'/en/products/bag' -> 'product-detail'`, `'/en/about' -> 'about'`, `'/en/news' -> 'news'`, `'/en/news/post' -> 'news-detail'`, `'/en/contact' -> 'contact'`, `'/en/capabilities' -> 'capabilities'`.
     - `<title>`, `meta[name="description"]`, `og:title`, `og:description`, `og:image`, `twitter:title`, `twitter:description`, `twitter:image`, `link[rel="canonical"]`, dan `link[rel="alternate"][hreflang]` merender nilai kustom CMS persis apa adanya saat diisi dan fallback bersih saat kosong, tanpa `?lang=`.
- **Kontrak Data Eksplisit:**
  - Prioritas title: `seo.title` (custom halaman) > `title` (default controller/entity) > `settings.meta_title_<lang>` > fallback merek `PT Euodoo Plastic`.
  - Prioritas description: `seo.description` (custom halaman/entity) > `metaDescription` > `settings.meta_description_<lang>` > fallback sistem.
- **Referensi Pola:** `views/partials/head.ejs` & `tests/test-public-css-modular.js`.
- **Batasan Negatif:** Dilarang mengubah struktur visual Homepage (`views/public/index.ejs`), daftar 25 berkas CSS `PUBLIC_PAGE_STYLES`, atau menambah inline style/script baru.
- **Skill:** `test-driven-development`, `code-simplification`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views && node --test tests/test-t514-head-page-meta.js`

---

#### `T-515` `[Tier: Argon Medium]` — Integrasi Meta Dinamis & Redirect Sadar Bahasa pada Controller/Service Produk, Berita, & Kontak
- **File Terdampak (4 file):**
  1. `controllers/public/productController.js`
  2. `services/publicProductService.js`
  3. `controllers/public/postController.js`
  4. `controllers/public/contactController.js`
- **Langkah Kerja:**
  1. `controllers/public/productController.js` & `services/publicProductService.js`:
     - Pada `detail()`: pastikan metadata dinamis produk (`title`, `cleanMetaDesc`, `ogImage`) tetap terjaga dan tidak tertimpa slot halaman `products`; perbaiki `canonicalUrl` detail produk pada `publicProductService.js` agar menyertakan prefix `/en` saat `currentLang === 'en'` (jika `product.canonical_url` kosong) dan mengupdate `res.locals.seo.title` / `canonicalUrl` sesuai detail produk.
     - Pada `index()`: pertahankan `applyCatalogNoIndex` saat filter/pencarian aktif serta izinkan `res.locals.seo` slot `products` mengisi `<title>` & `<meta name="description">`.
  2. `controllers/public/postController.js`:
     - Pada `detail()`: saat terjadi redirect 301 slug lama (`result.status === 'redirect'`), bungkus `result.redirectUrl` dengan `localizePath(result.redirectUrl, context.currentLang)` agar akses `/en/news/:oldSlug` di-redirect 301 ke `/en/news/:newSlug` (bukan jatuh ke `/news/:newSlug`). Pastikan metadata dinamis detail artikel tetap utuh.
  3. `controllers/public/contactController.js`:
     - Pada `sendSubmissionError()` dan `sendSubmissionSuccess()`: gunakan `localizePath('/contact?...', req.lang)` untuk redirect non-AJAX (`/en/contact?success=1#form-status` atau `/en/contact?error=...#form-status`), tanpa mengubah alur validasi CSRF, honeypot, maupun Cloudflare Turnstile.
- **Kontrak Data Eksplisit:**
  - `GET /en/news/<old-slug>` -> `301 Location: /en/news/<new-slug>`.
  - `POST /en/contact` (non-AJAX valid) -> `302 Location: /en/contact?success=1#form-status`.
  - `POST /en/contact` (AJAX valid) -> `200 JSON { success: true, message }`.
  - `GET /en/products/<slug>` -> `canonicalUrl = <baseUrl>/en/products/<slug>` (bila `product.canonical_url` kosong).
- **Referensi Pola:** `controllers/public/productController.js` (`applyDetailSeo`) & `controllers/public/contactController.js`.
- **Batasan Negatif:** Dilarang mengubah logika verifikasi Turnstile, `rateLimiter`, query SQL produk/post, atau layout view.
- **Skill:** `api-and-interface-design`, `security-and-hardening`.
- **Verifikasi Deterministik:**
  `npm run lint && node --test tests/test-public-services.js`

---

#### `T-516` `[Tier: Argon Medium]` — Backend & Validasi Pengaturan SEO Halaman CMS (`settingSeoService.js`)
- **File Terdampak (4 file):**
  1. `services/settingSeoService.js` *(baru)*
  2. `services/settingService.js`
  3. `controllers/admin/settingController.js` *(Superadmin `/admin/settings` — `3a`)*
  4. `tests/test-t516-setting-seo-service.js` *(baru)*
- **Langkah Kerja:**
  1. Buat `services/settingSeoService.js` (mirror pola `services/settingFooterService.js`, fungsi `<= 40` baris):
     - Ekspor `validatePageSeoSettings(body)` & `applyPageSeoUpdates(updates, body)` menggunakan `SEO_PAGE_SLOTS` (6 slot — `4a`), `SEO_META_TITLE_MAX_LEN` (`70`), `SEO_META_DESC_MAX_LEN` (`160`), `SEO_OG_IMAGE_MAX_LEN` (`255`), dan `isAllowedSeoOgImageUrl` dari `utils/pageSeoMeta.js`, serta `stripHtmlTags` & `SettingValidationError` dari `services/settingFooterService.js`.
     - Validasi whitelist key: hanya terima 30 key yang terdaftar di `SEO_PAGE_SLOTS` (`title_id`, `title_en`, `desc_id`, `desc_en`, `og_image`); strip tag HTML (`<script>`, `<b>`, dll.) & karakter kontrol; tolak dengan `SettingValidationError` (pesan Bahasa Indonesia yang jelas) jika Title `> 70` char, Description `> 160` char, atau `og_image` tidak lolos `isAllowedSeoOgImageUrl()` (menolak `javascript:`, `data:`, traversal `..`, atau ekstensi non-gambar); nilai kosong `''` diterima (mengaktifkan fallback otomatis).
  2. Integrasikan `applyPageSeoUpdates(updates, body)` ke `buildSettingUpdates()` di `services/settingService.js` (otomatis tersimpan ke tabel `settings` via `settingModel.updateMany` + `clearSettingsCache()` tanpa migrasi DDL baru).
  3. Di `controllers/admin/settingController.js`, teruskan `seoPageSlots: SEO_PAGE_SLOTS`, `SEO_META_TITLE_MAX_LEN`, dan `SEO_META_DESC_MAX_LEN` ke `views/admin/settings/index`.
  4. Tulis unit test `tests/test-t516-setting-seo-service.js` (`node:test`) menguji: simpan valid ID/EN + OG Image `/uploads/...` untuk 6 slot, strip tag HTML berbahaya, batas tepat `70`/`160` lolos, batas `71`/`161` melempar `SettingValidationError`, tolak OG Image berbahaya (`javascript:alert(1)`, `/uploads/../.env`, `data:image/svg+xml`), nilai kosong valid, dan key asing diabaikan.
- **Kontrak Data Eksplisit:**
  - Payload POST field names (30 fields): `seo_meta_<slot>_title_id`, `seo_meta_<slot>_title_en`, `seo_meta_<slot>_desc_id`, `seo_meta_<slot>_desc_en`, `seo_meta_<slot>_og_image` untuk `slot ∈ {home, products, about, capabilities, news, contact}`.
  - Batas server-side: Title `<= 70` char, Description `<= 160` char, OG Image `<= 255` char & whitelist path/URL gambar; kosong `''` = fallback sistem.
  - Error response: redirect `/admin/settings?error=<encoded SettingValidationError.message>` (HTTP 302).
- **Referensi Pola:** `services/settingFooterService.js` (`validateFooterDescriptions` & `applyFooterUpdates`).
- **Batasan Negatif:** Dilarang membuat file migrasi DDL baru; dilarang mengubah logika WhatsApp, Favicon, Footer, atau Dual Location di `settingService.js`.
- **Skill:** `security-and-hardening`, `test-driven-development`.
- **Verifikasi Deterministik:**
  `npm run lint && node --test tests/test-t516-setting-seo-service.js && node tests/test-t323-setting-footer-service.js`

---

#### `T-517` `[Tier: Hydrogen Medium]` — View Partial, Media Picker OG Image, CSS `.stg-seo-*` (Token Only), & Live Counter JS Pengaturan SEO CMS
- **File Terdampak (4 file):**
  1. `views/admin/settings/partials/seo-pages-card.ejs` *(baru, `<= 100` baris)*
  2. `views/admin/settings/index.ejs`
  3. `public/css/admin/page-settings.css`
  4. `public/js/admin-settings.js`
- **Langkah Kerja:**
  1. Buat partial `views/admin/settings/partials/seo-pages-card.ejs` mengikuti pola kartu #1 (`visual-identity-card.ejs`) & kartu #6 (`footer-content-card.ejs`):
     - Render kartu `.form-card` berjudul *"7. Pengaturan SEO Halaman (Meta Title, Description & OG Image)"* berisi loop `seoPageSlots` untuk 6 halaman (**Homepage**, **Products**, **About Us**, **Capabilities**, **News**, **Contact** — `4a`).
     - Setiap blok halaman (`.stg-seo-page-block`) memuat:
       - Grid 2 kolom (`form-row-2`) Bahasa Indonesia & Bahasa Inggris: masing-masing `<input type="text" maxlength="70">` (Meta Title, keterangan bahwa nilai kustom ditampilkan persis apa adanya tanpa auto-append) dan `<textarea rows="2" maxlength="160">` (Meta Description), lengkap dengan `<label for>`, `aria-describedby`, dan penghitung karakter langsung `.stg-char-count` (`aria-live="polite"`, `data-seo-counter-target`, `data-seo-max="70|160"`).
       - Blok **OG Image (Opsional, 1200x630)** memakai komponen Universal Media Picker eksisting (`.media-picker-component`, hidden input `id="seo_meta_<slot>_og_image"`, preview `.stg-seo-og-preview`, tombol `.btn-open-media-picker[data-target][data-picker-type="image"]`, dan tombol `.btn-clear-media` untuk reset ke fallback default — `5b`).
     - Tanpa `style="..."` inline, tanpa handler inline `on*`, tanpa komentar HTML, dan seluruh nilai di-escape dengan `<%= ... %>`.
  2. Include partial di `views/admin/settings/index.ejs` sebelum `sticky-actions`.
  3. Tambah aturan CSS ter-scope berprefix unik `.stg-seo-*` di `public/css/admin/page-settings.css` memakai 100% token `public/css/tokens.css` (0 hex; gunakan `--bg-subtle`, `--bg-base`, `--color-border`, `--color-text-muted`, `--color-warning-text`, `--color-error-text-deep`, `--color-primary`), termasuk `.stg-seo-og-preview` & `.stg-seo-og-img` (aspect ratio `1200 / 630`, `object-fit: cover`), responsif 1 kolom pada mobile, fokus keyboard jelas (`:focus-visible`).
  4. Di `public/js/admin-settings.js`, tambah `initSeoPageCounters()` & `validateSeoPageFields()` (CSP-safe, tanpa `innerHTML`): memperbarui teks `N / 70` atau `N / 160` secara real-time saat mengetik/paste, memberi class state mendekati/melebihi batas (`.stg-seo-count--warn` / `.stg-seo-count--over`), dan mencegah submit jika ada field melebihi batas. *(Pemilihan & reset OG Image otomatis ditangani `public/js/media-picker.js` eksisting.)*
- **Kontrak Data Eksplisit:**
  - Prefix CSS baru (terverifikasi unik): `.stg-seo-grid`, `.stg-seo-page-block`, `.stg-seo-page-head`, `.stg-seo-page-path`, `.stg-seo-textarea`, `.stg-seo-og-wrap`, `.stg-seo-og-preview`, `.stg-seo-og-img`, `.stg-seo-count--warn`, `.stg-seo-count--over`.
  - Atribut data JS: `data-seo-counter-target="<spanId>"`, `data-seo-max="70"` / `"160"`; Media Picker: `data-target="seo_meta_<slot>_og_image"`, `data-picker-type="image"`.
- **Referensi Pola:** `views/admin/settings/partials/visual-identity-card.ejs` (Media Picker) & `views/admin/settings/partials/footer-content-card.ejs` (live counter).
- **Batasan Negatif:** Dilarang mengubah class bersama `.form-card`, `.form-group`, `.form-row-2`, `public/js/media-picker.js`, atau kartu #1–#6; dilarang menulis kode warna hex, inline style, atau `innerHTML`.
- **Skill:** `antislop`, `frontend-ui-engineering`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views`

---

#### `T-518` `[Tier: Hydrogen Medium]` — Link & Switcher Sadar Bahasa pada Chrome Publik Global (`navbar`, `footer`, `cta-global`, `404`)
- **File Terdampak (4 file):**
  1. `views/partials/navbar.ejs`
  2. `views/partials/footer.ejs`
  3. `views/partials/cta-global.ejs`
  4. `views/public/404.ejs`
- **Langkah Kerja:**
  1. `views/partials/navbar.ejs`:
     - Ubah `.lang-sw` agar link `ID` memakai `<%= (typeof langSwitchUrls !== 'undefined' && langSwitchUrls.id) ? langSwitchUrls.id : '/' %>` dan link `EN` memakai `<%= (typeof langSwitchUrls !== 'undefined' && langSwitchUrls.en) ? langSwitchUrls.en : '/en' %>` (dengan `hreflang="id"` / `hreflang="en"`).
     - Bungkus seluruh `href` internal (`/`, `/products`, `/about`, `/news`, `/contact`) dengan helper `localePath(...)`.
     - Hitung class `.active` berdasarkan `canonicalPath` (fallback `path`) agar menu tetap `.active` pada `/en`, `/en/products`, `/en/about`, `/en/news`, `/en/contact`.
  2. `views/partials/footer.ejs`:
     - Bungkus link brand `/` dan CTA `/contact` dengan `localePath(...)`; untuk `activeFooterLinks`, gunakan `item.isExternal ? item.url : localePath(item.url)`; biarkan `/sitemap.xml`, `tel:`, `mailto:`, dan link sosmed eksternal tetap tanpa prefix `/en`.
  3. `views/partials/cta-global.ejs`:
     - Gunakan `canonicalPath` (atau strip `/en` dari `path`) saat menentukan `pageKey` agar aturan tampil/sembunyi CTA per halaman tetap konsisten pada rute EN.
     - Bungkus `btn1Url` & `btn2Url` internal (berawalan `/` bukan `//`) dengan `localePath(...)`.
  4. `views/public/404.ejs`:
     - Bungkus tautan kembali ke Beranda (`/`) dan Kontak (`/contact`) dengan `localePath(...)`.
- **Kontrak Data Eksplisit:**
  - Switcher di `/products?category=hdpe`: link ID -> `/products?category=hdpe`, link EN -> `/en/products?category=hdpe`.
  - Switcher di `/en/about`: link ID -> `/about`, link EN -> `/en/about`.
- **Referensi Pola:** `views/partials/navbar.ejs` & `views/partials/footer.ejs`.
- **Batasan Negatif:** Dilarang mengubah struktur DOM, class CSS, `public/css/layout.css`, `public/js/main.js`, atau visual header/footer.
- **Skill:** `frontend-ui-engineering`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views && node tests/test-t140-t141-footer-bugs.js`

---

#### `T-519` `[Tier: Hydrogen Medium]` — Link Internal Sadar Bahasa pada Homepage (Layout Dibekukan)
- **File Terdampak (3 file):**
  1. `services/homeService.js`
  2. `views/partials/home/categories.ejs`
  3. `views/partials/home/news.ejs`
- **Langkah Kerja:**
  1. Di `services/homeService.js`, bungkus URL internal hasil `resolveSafeHref()` (`banner.cta_url`, `banner.cta_secondary_url`, `certifications.btnUrl`) dan `href: /news/${slugOrId}` pada `buildNewsViewModel` menggunakan `localizePath(url, lang)` dari `utils/localeUrl.js` (tautan eksternal `https://...` & anchor `#...` tetap utuh).
  2. Di `views/partials/home/categories.ejs`, ubah `href="/products?category=..."` dan `href="/products"` memakai `localePath(...)`.
  3. Di `views/partials/home/news.ejs`, ubah `href="/news"` memakai `localePath('/news')`.
- **Kontrak Data Eksplisit:**
  - Di `/en`: kartu kategori mengarah ke `/en/products?category=<slug>`, tombol berita ke `/en/news` & `/en/news/<slug>`, CTA hero/sertifikasi internal ke `/en/contact` & `/en/about#sertifikasi`.
  - Di `/`: seluruh URL tetap tanpa prefix (`/products?...`, `/news`, dst.).
- **Referensi Pola:** `services/homeService.js` (`resolveSafeHref`).
- **Batasan Negatif:** **Homepage dibekukan secara visual dan struktur section** — dilarang menyentuh markup/layout/CSS `views/public/index.ejs`, `public/css/components/home-*.css`, maupun `public/js/home*.js`.
- **Skill:** `code-simplification`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views && node --test tests/test-public-services.js`

---

#### `T-520` `[Tier: Hydrogen Medium]` — Link & AJAX Filter Sadar Bahasa pada Katalog Produk (`products.ejs` & `products.js`)
- **File Terdampak (4 file):**
  1. `views/public/products.ejs`
  2. `views/public/partials/product-card-fragment.ejs`
  3. `views/partials/products/sidebar.ejs`
  4. `public/js/products.js`
- **Langkah Kerja:**
  1. `views/public/products.ejs`: tambahkan atribut `data-products-base="<%= localePath('/products') %>"` pada kontainer katalog dan bungkus seluruh link paginasi (`/products?page=...`) dengan `localePath(...)`.
  2. `views/public/partials/product-card-fragment.ejs`: ganti `detailUrl = '/products/' + ...` menjadi `localePath('/products/' + encodeURIComponent(prodSlug))`.
  3. `views/partials/products/sidebar.ejs`: bungkus link kategori & reset filter (`/products...`) dengan `localePath(...)`.
  4. `public/js/products.js`: baca base path sadar bahasa dari `[data-products-base]` (fallback deteksi `window.location.pathname.startsWith('/en/') || window.location.pathname === '/en' ? '/en/products' : '/products'`) dan gunakan untuk `nextUrl`, `fetchUrl` (fragment AJAX), dan `history.pushState`.
- **Kontrak Data Eksplisit:**
  - Filter/paginasi di `/en/products`: AJAX memanggil `/en/products?format=fragment&...`, URL browser tetap `/en/products?...`, dan kartu produk hasil AJAX mengarah ke `/en/products/<slug>`.
- **Referensi Pola:** `public/js/products.js` (`fetchUrl` / `nextUrl`) & `views/public/partials/product-card-fragment.ejs`.
- **Batasan Negatif:** Dilarang mengubah CSS katalog, logika sort/filter backend, atau layout kartu produk.
- **Skill:** `frontend-ui-engineering`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views`

---

#### `T-521` `[Tier: Hydrogen Medium]` — Link Sadar Bahasa Partial Katalog & Halaman Detail Produk
- **File Terdampak (4 file):**
  1. `views/partials/products/toolbar.ejs`
  2. `views/partials/products/empty-state.ejs`
  3. `views/public/product-detail.ejs`
  4. `views/partials/products/info-cta.ejs`
- **Langkah Kerja:**
  1. `views/partials/products/toolbar.ejs` & `views/partials/products/empty-state.ejs`: bungkus link reset `/products` dengan `localePath('/products')`.
  2. `views/public/product-detail.ejs`: bungkus breadcrumb `/`, `/products`, dan `/products?category=...` dengan `localePath(...)`, serta pastikan JSON-LD `Product` memakai `seo.canonicalUrl` sadar bahasa.
  3. `views/partials/products/info-cta.ejs`: bungkus `href` tombol RFQ (`/contact?product=...`) dan atribut `data-rfq-base-href` dengan `localePath(...)` sehingga `public/js/product-variants.js` otomatis membawa prefix `/en` saat mengganti varian produk.
- **Kontrak Data Eksplisit:**
  - Di `/en/products/<slug>`: breadcrumb -> `/en`, `/en/products`; tombol RFQ -> `/en/contact?product=<id>[&variant=...]`.
- **Referensi Pola:** `views/partials/products/info-cta.ejs` (`data-rfq-base-href`).
- **Batasan Negatif:** Dilarang mengubah `public/js/product-variants.js`, galeri lightbox, atau CSS PDP.
- **Skill:** `frontend-ui-engineering`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views`

---

#### `T-522` `[Tier: Hydrogen Medium]` — Link Sadar Bahasa Halaman Listing & Kartu Berita
- **File Terdampak (4 file):**
  1. `views/public/news.ejs`
  2. `views/partials/news/filter-bar.ejs`
  3. `views/partials/news/headline-section.ejs`
  4. `views/partials/news-card.ejs`
- **Langkah Kerja:**
  1. `views/public/news.ejs`: tambahkan `data-news-base="<%= localePath('/news') %>"` pada kontainer berita dan bungkus breadcrumb `/` & `/news` dengan `localePath(...)`.
  2. `views/partials/news/filter-bar.ejs`: bungkus `action` form & link reset `/news` dengan `localePath('/news')`.
  3. `views/partials/news/headline-section.ejs` & `views/partials/news-card.ejs`: bungkus link artikel `/news/<%= slug %>` dengan `localePath('/news/' + encodeURIComponent(...))`.
- **Kontrak Data Eksplisit:**
  - Di `/en/news`: semua tautan headline, kartu artikel, filter form, dan reset mengarah ke `/en/news` atau `/en/news/<slug>`.
- **Referensi Pola:** `views/partials/news-card.ejs`.
- **Batasan Negatif:** Dilarang mengubah CSS news cards/arrows, layout headline slider, atau `public/js/news-filter.js` (dikerjakan pada `T-523`).
- **Skill:** `frontend-ui-engineering`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views`

---

#### `T-523` `[Tier: Hydrogen Medium]` — AJAX Filter Berita (`news-filter.js`), Detail Berita (`news-detail.ejs`), & Related Products
- **File Terdampak (3 file):**
  1. `public/js/news-filter.js`
  2. `views/public/news-detail.ejs`
  3. `views/partials/products/related-section.ejs`
- **Langkah Kerja:**
  1. `public/js/news-filter.js`: baca base path berita dari `[data-news-base]` (fallback deteksi prefix `/en` dari `window.location.pathname`) lalu gunakan pada `buildUrl()`, `fetchNews()` (termasuk reset filter), `history.pushState`, dan pembuatan link kartu hasil AJAX (`<a href="${newsBase}/${encodeURIComponent(post.slug)}">`).
  2. `views/public/news-detail.ejs`: bungkus breadcrumb `/` & `/news` dengan `localePath(...)`; perbarui konstruksi `canonicalUrl` dan `Article` JSON-LD (baris `9–25`) agar menggunakan `seo.canonicalUrl` (sadar bahasa `/en/news/<slug>` dan domain dinamis dari `resolveBaseUrl`, tidak hardcode `https://euodoo.co.id/news/...`) serta `author.name = 'PT Euodoo Plastic'`.
  3. `views/partials/products/related-section.ejs`: bungkus link `/products?category=...` dengan `localePath(...)`.
- **Kontrak Data Eksplisit:**
  - Filter/paginasi AJAX di `/en/news` menembak `/en/news?...&ajax=1`, memperbarui URL ke `/en/news?...`, dan merender tautan artikel `/en/news/<slug>`.
- **Referensi Pola:** `public/js/news-filter.js` (`fetchNews`) & `views/public/news-detail.ejs`.
- **Batasan Negatif:** Dilarang mengubah logika share modal SweetAlert2, CSS `news-detail.css`, atau struktur artikel.
- **Skill:** `frontend-ui-engineering`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views`

---

#### `T-524` `[Tier: Hydrogen Medium]` — Link & Form Action Sadar Bahasa pada Kontak/RFQ, About, & Capabilities
- **File Terdampak (4 file):**
  1. `views/public/contact.ejs`
  2. `views/partials/contact/rfq-form.ejs`
  3. `views/public/about.ejs`
  4. `views/public/capabilities.ejs`
- **Langkah Kerja:**
  1. `views/public/contact.ejs`: bungkus breadcrumb `/` dengan `localePath('/')`.
  2. `views/partials/contact/rfq-form.ejs`: ubah `action="/contact"` menjadi `action="<%= localePath('/contact') %>"` (pertahankan input `_csrf` dan widget Cloudflare Turnstile 100% utuh).
  3. `views/public/about.ejs`: bungkus breadcrumb `/` dengan `localePath('/')`.
  4. `views/public/capabilities.ejs`: bungkus link CTA `/contact` dengan `localePath('/contact')`.
- **Kontrak Data Eksplisit:**
  - Form RFQ di `/en/contact` mengirim `POST /en/contact` dengan `_csrf` dan `cf-turnstile-response` utuh.
- **Referensi Pola:** `views/partials/contact/rfq-form.ejs`.
- **Batasan Negatif:** Dilarang mengubah `public/js/contact.js`, field form RFQ, Cloudflare Turnstile widget, atau CSS halaman About/Contact/Capabilities.
- **Skill:** `frontend-ui-engineering`, `security-and-hardening`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views`

---

#### `T-525` `[Tier: Hydrogen Medium]` — Simetri i18n (`locales/id.json`, `en.json`) & Pembaruan Suite Audit Eksisting
- **File Terdampak (4 file):**
  1. `locales/id.json`
  2. `locales/en.json`
  3. `tests/test-modul13-seo-audit.js`
  4. `tests/test-public-css-modular.js`
- **Langkah Kerja:**
  1. Tambahkan secara simetris 100% pada `locales/id.json` & `locales/en.json` key fallback deskripsi SEO / aria-label switcher bahasa (jika ada teks UI baru yang dibutuhkan pada `T-514`–`T-518`, mis. `nav.switch_to_id`, `nav.switch_to_en`), dan pastikan `npm run lint:i18n` lolos 0 error.
  2. Perbarui `tests/test-modul13-seo-audit.js`: tambahkan verifikasi `<loc>` versi EN (`/en`, `/en/about`, `/en/products`, `/en/news`, `/en/contact`), pastikan 0 `?lang=` pada `/sitemap.xml`, serta pastikan seluruh tes keamanan (Helmet, CSRF pada `/contact` & `/en/contact`, `/admin` noindex) lulus.
  3. Perbarui `tests/test-public-css-modular.js`: tambahkan assertion unit untuk `resolvePublicPageKey()` pada rute EN (`/en`, `/en/about`, `/en/products`, `/en/products/slug`, `/en/news`, `/en/news/slug`, `/en/contact`).
- **Kontrak Data Eksplisit:**
  - `npm run lint:i18n`: 100% simetri key `locales/id.json` === `locales/en.json`.
  - `tests/test-modul13-seo-audit.js`: memverifikasi `/sitemap.xml` bebas `?lang=` dan memiliki entri ID + EN.
- **Referensi Pola:** `tests/test-modul13-seo-audit.js` & `tests/test-public-css-modular.js`.
- **Batasan Negatif:** Dilarang menghapus atau melemahkan assertion tes keamanan/CSS yang sudah ada.
- **Skill:** `test-driven-development`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views && npm run lint:i18n && node tests/test-public-css-modular.js`

---

#### `T-526` `[Tier: Argon Medium]` — E2E Regression & QA Playwright Multi-Viewport (ID & EN, SEO Meta, `/en`, CMS, RFQ, Admin Noindex)
- **File Terdampak (2 file):**
  1. `tests/test-seo-meta-en-url-e2e.js` *(baru)*
  2. `tests/test-seo-meta-en-url-smoke.js` *(baru — agregator verifikasi HTTP/SSR non-browser bila dibutuhkan, atau cukup 1 file E2E + 1 helper)*
- **Langkah Kerja:**
  1. Bangun suite Playwright `tests/test-seo-meta-en-url-e2e.js` yang menguji secara deterministik pada viewport `320px`, `768px`, `1024px`, dan `1440px` untuk bahasa **ID** dan **EN**:
     - Navigasi seluruh menu header & footer, serta klik switcher `ID / EN` di setiap halaman (`/`, `/products`, `/products/:slug`, `/about`, `/news`, `/news/:slug`, `/contact`, `/capabilities`).
     - Verifikasi `<html lang>`, `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:image`, `og:url`, `twitter:title`, `twitter:description`, `twitter:image`, `<link rel="canonical">`, `hreflang` (`id`, `en`, `x-default`, 0 `?lang=`), serta JSON-LD (`Organization` di `/` & `/en`, `Product` di detail produk, `Article` di detail berita).
     - Verifikasi CMS Settings (`/admin/settings` Kartu #7): simpan custom Meta Title (persis tanpa auto-append `4a`), Description (ID & EN), dan OG Image via Media Picker (`5b`), verifikasi live char counter + penolakan `>70`/`>160`, cek hasil refleksi di 6 halaman publik termasuk `/capabilities` & `/en/capabilities`, lalu kosongkan/reset kembali untuk verifikasi fallback default (bersihkan data uji di `finally`).
     - Verifikasi fungsional: filter produk AJAX di `/en/products`, filter berita AJAX di `/en/news`, validasi form RFQ + CSRF/Turnstile di `/en/contact`, `/sitemap.xml`, `/robots.txt`, serta area `/admin/*` tetap `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` & tidak terpengaruh `/en`.
     - Verifikasi `0` console error, `0` page error, `0` 404 CSS/JS, dan `0` overflow horizontal pada `320px`–`1440px`.
  2. Jalankan seluruh gerbang kualitas sebelum menandai `[DONE]`.
- **Kontrak Data Eksplisit:**
  - Viewport uji: `[320, 768, 1024, 1440]`; Bahasa: `['id', 'en']`; Console/Page error: `0`.
- **Referensi Pola:** `tests/test-public-css-visual-qa.js` & `tests/test-t145-qa-regression.js`.
- **Batasan Negatif:** Dilarang memodifikasi kode produksi di task QA ini; data uji CMS wajib dipulihkan ke kondisi semula setelah tes selesai.
- **Skill:** `browser-testing-with-devtools`, `test-driven-development`.
- **Verifikasi Deterministik:**
  `npm run lint && npm run lint:views && npm run lint:i18n && npm run test:seed && node tests/test-seo-meta-en-url-e2e.js`

---

## 5. Dampak Ukuran Modul (Audit Batas ~8KB & 60 Baris `INDEX.md`)

Hasil audit ukuran berkas aktual di repositori saat ini:

| Berkas Spek | Ukuran Aktual | Baris Aktual | Estimasi Pasca-Merge | Status vs Batas (`~8KB` / `60 baris`) | Rekomendasi Penanganan |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `.agents/INDEX.md` | 9.97 KB | **55 baris** *(54 isi)* | 56 baris | Mendekati batas `60` baris | Tambah maksimal **1 baris** sub-modul baru (`tech/settings-seo.md`) -> menjadi **55–56 baris** (aman `<= 60`). |
| `.agents/prd/seo-security.md` | 4.95 KB | 56 baris | ~6.4 KB | **Aman** (`< 8 KB`) | Tambah `FR-43` & `FR-44` langsung di tempat. |
| `.agents/tech/seo-security.md` | 4.23 KB | 61 baris | ~6.9 KB | **Aman** (`< 8 KB`) | Perbarui di tempat secara padat; bila saat Merge menembus `7.8 KB`, pecah bagian routing `/en` ke `tech/seo-bilingual-url.md` (+1 baris di `INDEX.md`, total `<= 57` baris). |
| `.agents/prd/settings.md` | **6.94 KB** | 58 baris | ~7.4 KB | **Rawan lewat `8 KB`** bila ditulis panjang | Letakkan definisi lengkap `FR-43` di `prd/seo-security.md` dan hanya cantumkan 1 butir rujukan ringkas (~400 byte) di `prd/settings.md` agar tetap `< 7.5 KB`. |
| `.agents/tech/settings.md` | **7.43 KB** | 91 baris | **> 9.0 KB** *(melewati batas)* | **WAJIB DIPECAH** | Pecah spesifikasi teknis kartu SEO halaman ke sub-modul baru **`.agents/tech/settings-seo.md`** (mengikuti pola persis `tech/settings-footer.md` & `tech/settings-assets.md`), lalu tambahkan hanya 1 baris tautan di `tech/settings.md` & `INDEX.md`. |
| `.agents/prd/public-header-motion.md` | 3.90 KB | 29 baris | ~4.4 KB | **Aman** (`< 8 KB`) | Tambah 1 butir ringkas perilaku switcher/link `/en` di tempat. |
| `.agents/tech/public-header-motion.md` | **7.13 KB** | 57 baris | ~7.5 KB | Mendekati `8 KB` | Batasi delta hanya 1–2 baris kontrak `localePath`/`langSwitchUrls`/`canonicalPath` (~350 byte) agar tetap `< 7.6 KB`. |

---

## 6. Rencana CLOSE (Setelah Seluruh Task `T-510..T-526` Berstatus `[DONE]`)

1. Jalankan gerbang kualitas penuh: `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, `npm test`, serta suite Playwright `tests/test-seo-meta-en-url-e2e.js`.
2. Hapus seluruh penanda `[PENDING T-510..T-526]` pada modul spesifikasi terkait.
3. Pindahkan `changes/2026-12-07_seo-page-meta-and-en-url.md` ke `.agents/archive/` dan pindahkan `T-510..T-526` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md`.
4. **Daftar modul yang tanggal verifikasinya diperbarui ke tanggal CLOSE (juga di `.agents/INDEX.md`):**
   - `.agents/prd/seo-security.md` & `.agents/tech/seo-security.md`
   - `.agents/prd/settings.md`, `.agents/tech/settings.md`, & `.agents/tech/settings-seo.md` *(sub-modul baru)*
   - `.agents/prd/public-header-motion.md` & `.agents/tech/public-header-motion.md`
   - `.agents/tech/public-ui-css.md` & `.agents/tech/footer.md` *(catatan kompatibilitas `resolvePublicPageKey` & `localePath`)*
5. **Draf 1 baris `.agents/CHANGELOG.md`:**
   - `2026-12-07 | Pengaturan Meta SEO dinamis (Title, Description ID/EN & OG Image) untuk 6 halaman di CMS Settings, migrasi URL EN /en/..., sitemap & hreflang path bersih, serta fix seoMiddleware & head.ejs | T-510..T-526`
