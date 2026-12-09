# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 20 Task Open (`T-527` s/d `T-546`)
- **Total Task Selesai Terarsip:** 526 Task (`T-01` s/d `T-526`)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Proposal Sumber:** [changes/2026-12-09_entity-seo-preview-and-remove-capabilities.md](../changes/2026-12-09_entity-seo-preview-and-remove-capabilities.md) (Keputusan Terkunci: `1a, 2a, 3a, 4a, 5b`).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-547**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

### Fase 1: Entity SEO (Backend, CSS, View, Client JS) & Perbaikan Bug A1

- [x] **T-527** `[Tier: Argon Medium]` Buat Helper Validasi SEO Entitas Bersama & Unit Test `[DONE]`
  - **File Terdampak (2):** `utils/entitySeoHelper.js` (baru), `tests/test-entity-seo-validation.js` (baru).
  - **Langkah Kerja:**
    1. Buat `utils/entitySeoHelper.js` (`<= 90` baris, fungsi `<= 40` baris) mengekspor `validateEntitySeoFields(body)` dan `resolveEntitySeoValues(entity)`.
    2. Gunakan konstanta `SEO_META_TITLE_MAX_LEN` (70), `SEO_META_DESC_MAX_LEN` (160), `SEO_OG_IMAGE_MAX_LEN` (255), `isAllowedSeoOgImageUrl` dari `utils/pageSeoMeta.js` serta `stripHtmlTags` dari `services/settingFooterService.js`.
    3. Terima input kanonik `meta_description_id`/`meta_description_en` dengan fallback backward-compatible `meta_desc_id`/`meta_desc_en`, sanitasi tag HTML & karakter kontrol (`<= 31`/`127`), tolak bila `title > 70`, `desc > 160`, atau `og_image` gagal whitelist.
    4. Buat unit test `tests/test-entity-seo-validation.js` mencakup input valid/kosong, batas 70/160, strip HTML, penolakan `javascript:`/`data:`/`http:`, penerimaan `/uploads/...webp` & `https://...`, dan fallback `meta_desc_*`.
  - **Kontrak Data:** Sukses `{ error: null, seoFields: { meta_title_id, meta_title_en, meta_description_id, meta_description_en, og_image } }` (kosong -> `null`); gagal `{ error: '<pesan ID>' }`.
  - **Referensi Pola:** `services/settingSeoService.js` (`validateSeoTextField`, `validateSeoOgImageField`).
  - **Batasan Negatif:** Dilarang mengubah `utils/pageSeoMeta.js`, `services/settingSeoService.js`, atau controller/view.
  - **Skill:** `test-driven-development`.
  - **Verifikasi:** `npm run lint && node --test tests/test-entity-seo-validation.js`

- [x] **T-528** `[Tier: Argon Medium]` Integrasikan Validasi & Simpan SEO Entitas + Perbaiki Bug A1 di Produk & Artikel `[DONE]`
  - **Dugaan Akar Masalah (Bug A1):** `buildProductSeoFields` (`services/productService.js`) dan `buildPostSeoFields` (`services/postService.js`) hanya membaca `body.meta_desc_*`, belum membaca `body.og_image`, belum memvalidasi panjang/whitelist; `productController.editView` mematok `error: null` bukan `req.query.error || null`.
  - **File Terdampak (3):** `services/productService.js`, `services/postService.js`, `controllers/admin/productController.js`.
  - **Langkah Kerja:**
    1. Pada `services/productService.js`, panggil `validateEntitySeoFields(body)` di `validateProductFields()` dan kembalikan `seoFields`; gunakan `seoFields` di `buildProductCreateData()` dan `buildProductUpdateData()` (simpan ke `meta_title_id`, `meta_title_en`, `meta_description_id`, `meta_description_en`, `og_image`).
    2. Pada `services/postService.js`, panggil `validateEntitySeoFields(body)` di `createAdminPost()` dan `updateAdminPost()`; kembalikan `validationFail(...)` saat error dan teruskan `seoFields` (termasuk `og_image`) ke `buildCreatePostPayload()` & `buildUpdatePostPayload()`.
    3. Pada `controllers/admin/productController.js` (`editView`), ubah `error: null` menjadi `error: req.query.error || null` agar redirect 302 `?error=...` tampil di banner alert.
    4. Jaga setiap fungsi `<= 40` baris dan patuh aturan strict ESLint.
  - **Kontrak Data:** Field `meta_title_id`, `meta_title_en`, `meta_description_id`, `meta_description_en`, `og_image` (fallback legacy `meta_desc_*`); status HTTP 400 (create produk & create/edit artikel) dan 302 `?error=...` (update produk).
  - **Referensi Pola:** `services/productService.js` (`validateProductFields`) & `services/postService.js` (`validationFail`).
  - **Batasan Negatif:** Dilarang mengubah `models/productModel.js`, `models/postModel.js`, migrasi SQL, atau view EJS.
  - **Skill:** `debugging-and-error-recovery`, `security-and-hardening`.
  - **Verifikasi:** `npm run lint && node --test tests/test-entity-seo-validation.js tests/test-admin-batch2-services.js tests/test-t356-t360-admin-services.js`

- [x] **T-529** `[Tier: Argon Medium]` Sinkronkan Render SEO Publik (`meta_title_*` & `og_image`) pada Detail Produk & Artikel `[DONE]`
  - **File Terdampak (4):** `services/publicProductService.js`, `services/publicPostService.js`, `controllers/public/postController.js`, `tests/test-public-services.js`.
  - **Langkah Kerja:**
    1. Pada `services/publicProductService.js` (`buildDetailResult`), terapkan Keputusan 1a: jika `meta_title_en` (saat `en`) atau `meta_title_id` (saat `id`) terisi, render persis apa adanya tanpa auto-append; jika kosong, fallback `${prodName} | ${companyName}`. Pastikan `ogImage` memprioritaskan `product.og_image` valid (absolut via `baseUrl`) -> `gallery[0]` -> `main_image`.
    2. Pada `services/publicPostService.js` (`resolveDetailTitle`), terapkan Keputusan 1a: custom `meta_title_en`/`meta_title_id` persis apa adanya tanpa auto-append; fallback `${postTitle} | ${companyName}` saat kosong.
    3. Pada `controllers/public/postController.js` (`resolveArticleOgImage`), pastikan `post.og_image` valid diprioritaskan atas `post.cover_image` dan dikonversi ke URL absolut via `resolveBaseUrl(req)`.
    4. Tambahkan kasus uji unit di `tests/test-public-services.js` untuk custom `meta_title_*`, fallback default, dan prioritas `og_image` produk & artikel.
  - **Kontrak Data:** `res.locals.seo.{title, ogTitle, description, ogDescription, ogImage}`; `og:image` absolut (`https://...` atau `${baseUrl}/uploads/...`).
  - **Referensi Pola:** `utils/pageSeoMeta.js` (`resolvePageSeoMeta`) & `controllers/public/productController.js` (`applyDetailSeo`).
  - **Batasan Negatif:** Dilarang mengubah struktur JSON-LD `Product`/`Article`, canonical/hreflang `/en`, atau tampilan detail publik.
  - **Skill:** `test-driven-development`.
  - **Verifikasi:** `npm run lint && node --test tests/test-public-services.js`

- [x] **T-530** `[Tier: Hydrogen Medium]` Ekstrak CSS Komponen Panel SEO ke `public/css/admin/seo-panel.css` `[DONE]`
  - **File Terdampak (4):** `public/css/admin/seo-panel.css` (baru), `public/css/admin/page-settings.css`, `tests/helpers/readAdminCss.js`, `tests/test-admin-css-modular.js`.
  - **Langkah Kerja:**
    1. Pindahkan `.stg-field-head`, `.stg-char-count*`, `.stg-seo-*`, `@media (max-width: 1024px)`, `@media (max-width: 768px)`, dan `@media (prefers-reduced-motion: reduce)` untuk `.stg-seo-workspace *` dari `public/css/admin/page-settings.css` ke `public/css/admin/seo-panel.css`.
    2. Tambahkan aturan sentuh mobile (`<= 768px`): `min-height: 44px` pada `.stg-seo-lang-btn` & tombol `.media-picker-ctrls .adm-btn`, serta jaga 0 overflow 320px-1440px.
    3. Gunakan 100% token resmi `public/css/admin/tokens.css` (0 raw hex, 0 duplikat selector lintas file CSS admin, `<= 250` baris).
    4. Daftarkan `'seo-panel.css'` pada `ADMIN_CSS_FILES` di `tests/helpers/readAdminCss.js` dan `EXPECTED_CSS_FILES` (21 -> 22 file) di `tests/test-admin-css-modular.js`.
  - **Kontrak Data:** Class `.stg-seo-workspace`, `.stg-seo-form-card`, `.stg-seo-preview-panel`, `.stg-seo-page-head`, `.stg-seo-serp*`, `.stg-seo-og-*`, `.stg-seo-lang-switch`, `.stg-seo-lang-btn.is-active`, `.stg-field-head`, `.stg-char-count`, `.stg-seo-count--warn`, `.stg-seo-count--over`.
  - **Referensi Pola:** `public/css/admin/page-settings.css` (baris 250-279 & 469-554).
  - **Batasan Negatif:** Dilarang menulis hex warna di luar `tokens.css`, dilarang menyisakan duplikat selector di `page-settings.css`, dan dilarang mengedit `views/partials/admin-header.ejs` di task ini.
  - **Skill:** `antislop-ui`, `antislop-layoutmobile`.
  - **Verifikasi:** `npm run lint:views && node --test tests/test-admin-css-modular.js`

- [x] **T-531** `[Tier: Argon Medium]` Buat Partial EJS Reusable Panel SEO & Pasang di Form Produk `[DONE]`
  - **File Terdampak (4):** `views/partials/admin-seo-panel.ejs` (baru), `views/admin/products/partials/seo.ejs`, `views/admin/products/create.ejs`, `views/admin/products/edit.ejs`.
  - **Langkah Kerja:**
    1. Buat `views/partials/admin-seo-panel.ejs` (`<= 115` baris, 0 inline style/handler/komentar HTML, seluruh output escaped `<%= ... %>`) merender `.stg-seo-workspace` 2 kolom (kiri: Judul SEO ID/EN `<= 70` + counter, Deskripsi SEO ID/EN `<= 160` + counter, Gambar OG 1200x630 via `.media-picker-component`; kanan: Pratinjau Langsung SERP + OG Card + toggle `ID`/`EN`).
    2. Perbarui `views/admin/products/partials/seo.ejs` agar memanggil `views/partials/admin-seo-panel.ejs` dengan `slot: 'product'`, `ogInputId: 'product_og_image'`, nilai baca `p.meta_description_id ?? p.meta_desc_id ?? ''` (perbaikan Bug A1), `p.og_image || ''`, path `/products/<slug>`, serta `data-source-*` (Keputusan 2a: `#name_id`, `#name_en`, `#short_description_id`, `#short_description_en`, `#product_image_url`).
    3. Tambahkan `<script type="module" src="/js/admin-entity-seo.js?v=1.0"></script>` pada `views/admin/products/create.ejs` dan `views/admin/products/edit.ejs`.
  - **Kontrak Data:** Input names `meta_title_id`, `meta_title_en`, `meta_description_id`, `meta_description_en`, `og_image`; ID unik `product_og_image` (`data-target="product_og_image"`); atribut `data-seo-slot`, `data-seo-field`, `data-seo-counter-target`, `data-seo-max`, `data-seo-preview-slot`.
  - **Referensi Pola:** `views/admin/seo-settings/partials/seo-pages-card.ejs` & `views/admin/seo-settings/partials/seo-live-preview.ejs`.
  - **Batasan Negatif:** Dilarang mengubah partial produk lain (`basic-info.ejs`, `gallery.ejs`, `variants.ejs`, `size-table.ejs`) maupun `/admin/seo-settings`.
  - **Skill:** `antislop-ui`, `antislop-human`.
  - **Verifikasi:** `npm run lint:views`

- [x] **T-532** `[Tier: Hydrogen Medium]` Pasang Partial Panel SEO di Form Artikel & Daftarkan `seo-panel.css` di Admin Header `[DONE]`
  - **File Terdampak (3):** `views/admin/posts/create.ejs`, `views/admin/posts/edit.ejs`, `views/partials/admin-header.ejs`.
  - **Langkah Kerja:**
    1. Ganti card statis `3. Pengaturan SEO & Open Graph` di `views/admin/posts/create.ejs` dan `views/admin/posts/edit.ejs` dengan `include('../../partials/admin-seo-panel', ...)` memakai `slot: 'post'`, `ogInputId: 'post_og_image'`, nilai `post.meta_description_id ?? post.meta_desc_id ?? ''` (perbaikan Bug A1), `post.og_image || ''`, path `/news/<slug>`, serta `data-source-*` (`#title_id`, `#title_en`, `#slug`, `#post_image_url`).
    2. Tambahkan `<script type="module" src="/js/admin-entity-seo.js?v=1.0"></script>` di `views/admin/posts/create.ejs` dan `views/admin/posts/edit.ejs`.
    3. Pada `views/partials/admin-header.ejs` (`PAGE_STYLES`), tambahkan `'seo-panel.css'` pada key `products`, `posts`, `settings`, dan `'seo-settings'`.
  - **Kontrak Data:** ID picker unik `post_og_image` (`data-target="post_og_image"`, terpisah dari `post_image_url`); CSS `seo-panel.css` dimuat pada 4 grup menu tersebut.
  - **Referensi Pola:** `views/admin/products/partials/seo.ejs` (hasil T-531).
  - **Batasan Negatif:** Dilarang menghapus key `capabilities` di `admin-header.ejs` pada task ini (dikerjakan di T-536).
  - **Skill:** `antislop-ui`.
  - **Verifikasi:** `npm run lint:views && node --test tests/test-admin-css-modular.js`

- [x] **T-533** `[Tier: Argon Medium]` Refaktor JS Inti Live Preview & Validasi Klien untuk SEO Settings, Produk & Artikel `[DONE]`
  - **File Terdampak (3):** `public/js/admin-seo-preview.js` (baru), `public/js/admin-seo-settings.js`, `public/js/admin-entity-seo.js` (baru).
  - **Langkah Kerja:**
    1. Ekstrak fungsi inti bersama ke `public/js/admin-seo-preview.js` (`<= 160` baris, fungsi `<= 40` baris, 0 `innerHTML`, CSP-safe): `updateSeoFieldCounter`, `syncSlotPreview` (mendukung pembacaan fallback dinamis real-time dari `data-source-*` sesuai Keputusan 2a + slug preview), `bindPreviewSwitches`, `initSeoCounters`, dan `validateSeoFields` (SweetAlert2/inline focus & `is-invalid`).
    2. Perbarui `public/js/admin-seo-settings.js` agar mengimpor core dari `./admin-seo-preview.js` sambil mempertahankan dot tab (`data-seo-dot`) dan auto-aktivasi tab pada `/admin/seo-settings`.
    3. Buat `public/js/admin-entity-seo.js` (`<= 80` baris) untuk mem-boot panel SEO di form Produk & Artikel, memasang listener `input`/`change` pada field konten sumber (Nama/Judul, Deskripsi Singkat, Slug, Thumbnail/Cover), dan memblokir submit saat panjang `> 70` / `> 160`.
  - **Kontrak Data:** Event `input` pada `[data-seo-counter-target]`, event `change` pada `input[data-seo-field="og_image"]` & `#product_image_url`/`#post_image_url`, update DOM murni via `.textContent` dan `.src`.
  - **Referensi Pola:** `public/js/admin-seo-settings.js`.
  - **Batasan Negatif:** Dilarang memodifikasi `public/js/media-picker.js`, `public/js/admin-product-form.js`, atau menggunakan `innerHTML`.
  - **Skill:** `antislop-human`, `code-simplification`.
  - **Verifikasi:** `npm run lint`

### Fase 2: Penghapusan Total Modul `[Capabilities]`

- [x] **T-534** `[Tier: Hydrogen Medium]` Hapus Rute, Controller, Service & View Publik `Capabilities` `[DONE]`
  - **File Terdampak (4):** `routes/publicRoutes.js`, `controllers/public/pageController.js`, `services/publicPageService.js`, hapus `views/public/capabilities.ejs`.
  - **Langkah Kerja:**
    1. Hapus rute `router.get('/capabilities', pageController.capabilities)` di `routes/publicRoutes.js` tanpa redirect (Keputusan 3a).
    2. Hapus import & method `capabilities` di `controllers/public/pageController.js`.
    3. Hapus import `listActiveCapabilities` serta fungsi `getCapabilitiesPageData` dan `buildCapabilitiesFallbackPayload` di `services/publicPageService.js`.
    4. Hapus file `views/public/capabilities.ejs`.
  - **Kontrak Data:** HTTP `404 Not Found` standar pada `GET /capabilities` & `GET /en/capabilities`.
  - **Referensi Pola:** Struktur `pageController.about` di `controllers/public/pageController.js`.
  - **Batasan Negatif:** Dilarang mengubah handler `about` atau rute publik lainnya.
  - **Skill:** `code-simplification`.
  - **Verifikasi:** `npm run lint && npm run lint:views`

- [x] **T-535** `[Tier: Hydrogen Medium]` Hapus Rute CMS, Controller, Service & Model `Capabilities` `[DONE]`
  - **File Terdampak (4):** `routes/adminRoutes.js`, hapus `controllers/admin/capabilityController.js`, hapus `services/capabilityService.js`, hapus `models/capabilityModel.js`.
  - **Langkah Kerja:**
    1. Hapus import `capabilityController` dan 4 definisi rute `/capabilities*` di `routes/adminRoutes.js`.
    2. Hapus `controllers/admin/capabilityController.js`, `services/capabilityService.js`, dan `models/capabilityModel.js`.
  - **Kontrak Data:** `GET/POST /admin/capabilities*` mengembalikan HTTP 404 (tetap terproteksi `X-Robots-Tag: noindex`).
  - **Referensi Pola:** Rute CMS lain di `routes/adminRoutes.js`.
  - **Batasan Negatif:** Dilarang menyentuh rute CMS modul lain maupun middleware auth/RBAC.
  - **Skill:** `code-simplification`.
  - **Verifikasi:** `npm run lint`

- [x] **T-536** `[Tier: Hydrogen Medium]` Hapus View CMS, CSS Mati `.adm-cap-*`, Mapping Header & Entri ESLint `Capabilities` `[DONE]`
  - **File Terdampak (4):** `views/partials/admin-header.ejs`, `public/css/admin/page-org-contact.css`, `eslint.config.js`, hapus `views/admin/capabilities/index.ejs` (dan folder kosong `views/admin/capabilities/`).
  - **Langkah Kerja:**
    1. Hapus `views/admin/capabilities/index.ejs` dan direktori kosongnya.
    2. Hapus key `capabilities: ['page-org-contact.css']` dari `PAGE_STYLES` di `views/partials/admin-header.ejs`.
    3. Hapus seluruh 14 selector `.adm-cap-*` (baris 59-138) dari `public/css/admin/page-org-contact.css` dan perbarui komentar header menjadi `(.adm-usr-*, .adm-ctc-*)`.
    4. Hapus `'controllers/admin/capabilityController.js'` dan `'services/capabilityService.js'` dari `eslint.config.js`.
  - **Kontrak Data:** 0 selector `.adm-cap-*` di `public/css/admin/*.css`; 0 entri `capabilities` di `admin-header.ejs` & `eslint.config.js`.
  - **Referensi Pola:** Penghapusan class mati pada `public/css/admin/*.css` (`tech/admin-ui-css.md`).
  - **Batasan Negatif:** Dilarang mengubah selector `.adm-usr-*` dan `.adm-ctc-*` di `page-org-contact.css`.
  - **Skill:** `code-simplification`.
  - **Verifikasi:** `npm run lint && npm run lint:views && node --test tests/test-admin-css-modular.js`

- [x] **T-537** `[Tier: Hydrogen Medium]` Hapus Slot `Capabilities` dari SEO Settings, Sitemap, Head & Perbarui Media Usage `[DONE]`
  - **File Terdampak (4):** `utils/pageSeoMeta.js`, `utils/sitemapGenerator.js`, `views/partials/head.ejs`, `models/mediaModel.js`.
  - **Langkah Kerja:**
    1. Hapus `createSeoSlot('capabilities', '/capabilities', 'Capabilities')` dari `SEO_PAGE_SLOTS` di `utils/pageSeoMeta.js` (6 -> 5 halaman, 30 -> 25 key).
    2. Hapus `{ path: '/capabilities', priority: '0.8', changefreq: 'monthly' }` dari `STATIC_ROUTES` di `utils/sitemapGenerator.js` (6 -> 5 rute statis).
    3. Hapus `capabilities: []` dari `PUBLIC_PAGE_STYLES` dan cabang `if (cleanPath === '/capabilities')` dari `resolvePublicPageKey()` di `views/partials/head.ejs`.
    4. Pada `models/mediaModel.js` (`checkUsage`): hapus blok `UNION ALL SELECT 'Kapabilitas' ... FROM capabilities WHERE image_url = ?`, dan tambahkan pengecekan `OR og_image = ?` pada query `products` serta `OR og_image = ?` pada query `posts` (sesuaikan array `params` tepat jumlah `?`).
  - **Kontrak Data:** `SEO_PAGE_SLOTS.length === 5`; `sitemap.xml` bebas `/capabilities` & `/en/capabilities`; `mediaModel.checkUsage` mengaudit 7 tabel termasuk `products.og_image` & `posts.og_image`.
  - **Referensi Pola:** `models/mediaModel.js` (`checkUsage` pada `banners WHERE file_url = ? OR poster_url = ?`).
  - **Batasan Negatif:** Dilarang mengubah logika `buildAlternateUrls`, `resolvePageSeoMeta`, atau 5 slot halaman SEO lainnya.
  - **Skill:** `code-simplification`.
  - **Verifikasi:** `npm run lint && npm run lint:views`

- [x] **T-538** `[Tier: Hydrogen Medium]` Bersihkan Key `capabilities` pada Global CTA (View, Model & Service) `[DONE]`
  - **File Terdampak (4):** `views/admin/home-content/partials/tab-cta.ejs`, `views/partials/cta-global.ejs`, `models/homeContentModel.js`, `services/homeContentService.js`.
  - **Langkah Kerja:**
    1. Hapus item `{ key: 'capabilities', ... }` dari `pagesList` dan ubah teks `(9 Halaman)` -> `(8 Halaman)` pada `views/admin/home-content/partials/tab-cta.ejs`.
    2. Hapus `'capabilities'` dari `ALLOWED_PAGE_KEYS`, cabang `else if (currentPath === '/capabilities' ...)`, dan default `pagesConfig` pada `views/partials/cta-global.ejs`.
    3. Hapus `capabilities: 1` dari `defaults.cta.pages` pada `models/homeContentModel.js`.
    4. Hapus `'capabilities'` dari `CTA_PAGE_KEYS` pada `services/homeContentService.js`.
  - **Kontrak Data:** `CTA_PAGE_KEYS` berisi tepat 8 key (`home`, `about`, `products`, `product_detail`, `news`, `news_detail`, `contact`, `404`).
  - **Referensi Pola:** Struktur `CTA_PAGE_KEYS` di `services/homeContentService.js`.
  - **Batasan Negatif:** Dilarang mengubah tampilan visual Homepage, tab konten Homepage selain `tab-cta.ejs`, atau logika CTA di 8 halaman tersisa.
  - **Skill:** `code-simplification`.
  - **Verifikasi:** `npm run lint && npm run lint:views`

- [x] **T-539** `[Tier: Hydrogen Medium]` Bersihkan Default CTA Middleware & Kamus i18n `capabilities` `[DONE]`
  - **File Terdampak (3):** `middleware/settingsMiddleware.js`, `locales/id.json`, `locales/en.json`.
  - **Langkah Kerja:**
    1. Hapus `capabilities: 1` dari `DEFAULT_CTA_PAGES` di `middleware/settingsMiddleware.js`.
    2. Hapus key `nav.capabilities` dan seluruh blok objek `"capabilities": { ... }` secara simetris di `locales/id.json` dan `locales/en.json`.
    3. Pertahankan teks umum `about.gallery_default_desc` di `locales/en.json` (bukan key modul capabilities).
  - **Kontrak Data:** 0 key `capabilities.*` dan `nav.capabilities` di kedua file locale; `npm run lint:i18n` lulus 100% simetris.
  - **Referensi Pola:** Simetri struktur `locales/id.json` dan `locales/en.json`.
  - **Batasan Negatif:** Dilarang menghapus key i18n modul lain.
  - **Skill:** `code-simplification`.
  - **Verifikasi:** `npm run lint && npm run lint:i18n`

- [x] **T-540** `[Tier: Argon Medium]` Migrasi SQL Pembersihan DB, Seed & Snapshot `Capabilities` `[DONE]`
  - **File Terdampak (4):** `database/migrations/027_remove_capabilities_module.sql` (baru, Keputusan 4a), `database/seeds/snapshotSchema.js`, `database/seeds/snapshot.json`, `database/seeds/initial_seed.js`.
  - **Langkah Kerja:**
    1. Buat `database/migrations/027_remove_capabilities_module.sql` idempoten: `DROP TABLE IF EXISTS capabilities;`, `DELETE FROM settings WHERE setting_key LIKE 'seo_meta_capabilities_%';`, dan `UPDATE settings SET setting_value = JSON_REMOVE(setting_value, '$.capabilities') WHERE setting_key = 'global_cta_pages_json' AND JSON_VALID(setting_value);`.
    2. Hapus definisi tabel `capabilities` dari `SNAPSHOT_TABLES` di `database/seeds/snapshotSchema.js` (15 -> 14 tabel).
    3. Hapus key `"capabilities"` dan properti `"capabilities":0` pada `global_cta_pages_json` di `database/seeds/snapshot.json` (seluruh aset di `database/seed-assets/uploads/` tetap utuh sesuai Keputusan 5b).
    4. Hapus blok `#4 Seed Initial Capabilities` di `database/seeds/initial_seed.js`.
  - **Kontrak Data:** `SNAPSHOT_TABLES.length === 14`; migrasi urut valid (`027` setelah `026`); tidak ada tabel `users`/`inquiries` di `snapshot.json`.
  - **Referensi Pola:** `database/migrations/012_cleanup_legacy_home_pillars_settings.sql` & `database/seeds/snapshotSchema.js`.
  - **Batasan Negatif:** DILARANG mengedit migrasi SQL historis (`001`, `006`, `020`, dsb.) dan dilarang menghapus berkas fisik di `database/seed-assets/uploads/` maupun record `media` (Keputusan 5b).
  - **Skill:** `deprecation-and-migration`.
  - **Verifikasi:** `npm run lint && npm run test:seed`

### Fase 3: Penyesuaian Test Suite & QA Regresi Penuh

- [x] **T-541** `[Tier: Argon Medium]` Sesuaikan 4 Test Suite Inti CI (`npm test` & `test:seed`) `[DONE]`
  - **File Terdampak (4):** `tests/test-seed-snapshot.js`, `tests/test-admin-batch3-services.js`, `tests/test-public-services.js`, `tests/test-modul13-seo-audit.js`.
  - **Langkah Kerja:**
    1. Perbarui `tests/test-seed-snapshot.js`: ubah deskripsi 15 -> 14 tabel dan pastikan `snapshot.tables.capabilities === undefined`.
    2. Hapus import & blok describe #4 (`capabilityService & capabilityController`) di `tests/test-admin-batch3-services.js`.
    3. Hapus import & test `2b` (`getCapabilitiesPageData` / `buildCapabilitiesFallbackPayload`) di `tests/test-public-services.js`.
    4. Hapus `/capabilities` & `/en/capabilities` dari `STATIC_ID_ROUTES`/`STATIC_EN_ROUTES` di `tests/test-modul13-seo-audit.js`.
  - **Kontrak Data:** Seluruh 4 suite lulus 0 error tanpa import file terhapus.
  - **Referensi Pola:** Struktur `node:test` di `tests/test-public-services.js`.
  - **Batasan Negatif:** Dilarang menghapus atau melemahkan assertion modul lain (`about`, `products`, `news`, `contact`, security).
  - **Skill:** `test-driven-development`.
  - **Verifikasi:** `npm run test:seed && node --test tests/test-admin-batch3-services.js tests/test-public-services.js`

- [x] **T-542** `[Tier: Argon Medium]` Sesuaikan Test Suite Routing EN, Middleware SEO & Sitemap (5 Halaman) `[DONE]`
  - **File Terdampak (4):** `tests/test-t510-locale-url.js`, `tests/test-t511-en-routing.js`, `tests/test-t512-seo-middleware.js`, `tests/test-t513-sitemap-bilingual.js`.
  - **Langkah Kerja:**
    1. Hapus `/capabilities` dari daftar rute statis di `tests/test-t510-locale-url.js` dan `/en/capabilities` di `tests/test-t511-en-routing.js` (tambahkan assertion HTTP 404 standar sesuai Keputusan 3a).
    2. Perbarui `tests/test-t512-seo-middleware.js` untuk 5 slot halaman (`SEO_PAGE_SLOTS.length === 5`, `resolveSeoPageSlot('/capabilities') === null`).
    3. Perbarui `tests/test-t513-sitemap-bilingual.js` untuk memastikan `/capabilities` & `/en/capabilities` tidak muncul di `sitemap.xml`.
  - **Kontrak Data:** 5 rute statis ID & EN; `resolveSeoPageSlot('/capabilities') === null`.
  - **Referensi Pola:** `tests/test-t512-seo-middleware.js`.
  - **Batasan Negatif:** Dilarang mengurangi cakupan test pada 5 halaman publik aktif.
  - **Skill:** `test-driven-development`.
  - **Verifikasi:** `node --test tests/test-t510-locale-url.js tests/test-t512-seo-middleware.js tests/test-t513-sitemap-bilingual.js`

- [x] **T-543** `[Tier: Argon Medium]` Sesuaikan Test Suite Head Meta, Setting SEO, Public CSS & CTA `[DONE]`
  - **File Terdampak (4):** `tests/test-t514-head-page-meta.js`, `tests/test-t516-setting-seo-service.js`, `tests/test-public-css-modular.js`, `tests/test-t505-t508-admin-reorder-cta-qa.js`.
  - **Langkah Kerja:**
    1. Hapus import `capabilityModel` & sub-kasus `pageController.capabilities` di `tests/test-t514-head-page-meta.js` (pertahankan penuh uji `pageController.about` dan 5 halaman).
    2. Ganti sample key `seo_meta_capabilities_og_image` dengan slot aktif (mis. `seo_meta_about_og_image`) dan perbarui ekspektasi 30 -> 25 key di `tests/test-t516-setting-seo-service.js`.
    3. Hapus kasus `'/en/capabilities' -> 'capabilities'` di `tests/test-public-css-modular.js` (ubah menjadi fallback `'404'`).
    4. Hapus key `capabilities: 0` dari objek `pages` (9 -> 8 halaman) di `tests/test-t505-t508-admin-reorder-cta-qa.js`.
  - **Kontrak Data:** 5 slot (25 key), 8 halaman Global CTA, `resolvePublicPageKey('', '/en/capabilities') === '404'`.
  - **Referensi Pola:** `tests/test-t516-setting-seo-service.js`.
  - **Batasan Negatif:** Dilarang menghapus assertion validasi keamanan OG Image atau CSS modular.
  - **Skill:** `test-driven-development`.
  - **Verifikasi:** `node --test tests/test-t514-head-page-meta.js tests/test-t516-setting-seo-service.js tests/test-public-css-modular.js`

- [x] **T-544** `[Tier: Argon Medium]` Sesuaikan Test SSR, Visual QA, SEO E2E & Refactor QA Lama `[DONE]`
  - **File Terdampak (4):** `tests/test-public-ssr.js`, `tests/test-public-css-visual-qa.js`, `tests/test-seo-meta-en-url-e2e.js`, `tests/test-t282-capabilities-contact-views-refactor-qa.js`.
  - **Langkah Kerja:**
    1. Perbarui `tests/test-public-ssr.js` untuk menghapus ekspektasi `200 OK` pada `/capabilities` (uji `about` saja + cek `/capabilities` mengembalikan HTTP 404 sesuai Keputusan 3a).
    2. Hapus rute `/capabilities` & `/en/capabilities` dari daftar rute QA di `tests/test-public-css-visual-qa.js` dan `tests/test-seo-meta-en-url-e2e.js` (5 tab SEO Settings).
    3. Pada `tests/test-t282-capabilities-contact-views-refactor-qa.js`, hapus bagian audit `views/admin/capabilities/index.ejs` & `/admin/capabilities` dan pertahankan bagian uji CMS Contact.
  - **Kontrak Data:** 0 referensi rute aktif `/capabilities` atau `/admin/capabilities` pada suite E2E.
  - **Referensi Pola:** `tests/test-seo-meta-en-url-e2e.js`.
  - **Batasan Negatif:** Dilarang menghapus cakupan test pada `/admin/contact` maupun 5 tab `/admin/seo-settings`.
  - **Skill:** `test-driven-development`.
  - **Verifikasi:** `npm run lint`

- [x] **T-545** `[Tier: Hydrogen Medium]` Bersihkan Referensi `/capabilities` pada 4 Suite Regresi Historis `[DONE]`
  - **File Terdampak (4):** `tests/test-audit-recommendations.js`, `tests/test-t145-qa-regression.js`, `tests/test-t293-full-regression-qa.js`, `tests/test-rebrand-visual-functional.js`.
  - **Langkah Kerja:**
    1. Hapus `'views/public/capabilities.ejs'` dari daftar file audit di `tests/test-audit-recommendations.js`.
    2. Hapus `'/capabilities'` dari array `routes` di `tests/test-t145-qa-regression.js` (digunakan oleh `npm run test:footer`).
    3. Hapus rute `/capabilities` dan `/admin/capabilities` di `tests/test-t293-full-regression-qa.js` dan `tests/test-rebrand-visual-functional.js`.
  - **Kontrak Data:** 0 kegagalan `ENOENT` atau status 404 tak terduga saat suite regresi dijalankan.
  - **Referensi Pola:** `tests/test-t145-qa-regression.js`.
  - **Batasan Negatif:** Dilarang mengubah assertion footer, rebrand, atau audit keamanan.
  - **Skill:** `code-simplification`.
  - **Verifikasi:** `npm run lint && node --test tests/test-audit-recommendations.js`

- [x] **T-546** `[Tier: High]` QA Regresi Penuh & E2E Playwright Entity SEO + Penghapusan Capabilities `[DONE]`
  - **File Terdampak (2):** `tests/test-entity-seo-e2e.js` (baru), `tests/test-regression-t157.js` (hapus baris `/capabilities`).
  - **Langkah Kerja:**
    1. Buat suite Playwright `tests/test-entity-seo-e2e.js` yang memverifikasi:
       - Form Add/Edit Produk & Add/Edit Artikel: 2 kolom desktop (`1440px`) -> 1 kolom (`<= 1024px`, `768px`, `375px`, `320px`), 0 horizontal overflow, counter `70`/`160` + warn/over, blokir submit bila melebihi batas, toggle `ID`/`EN` pada Live Preview SERP & OG Card, fallback dinamis real-time dari konten form (Keputusan 2a), pilih & hapus `Gambar OG` via Universal Media Picker tanpa bentrok dengan Thumbnail Utama/Galeri/Cover, simpan -> buka ulang edit -> `meta_description_*` & `og_image` ter-populate (verifikasi Bug A1 tuntas), lalu cek HTML publik `/products/:slug` & `/news/:slug` (ID & EN) menampilkan custom `<title>` persis apa adanya (fallback `Nama/Judul | PT Euodoo Plastic`, Keputusan 1a), `<meta name="description">`, dan `og:image` absolut.
       - `/admin/seo-settings`: tepat 5 tab (tanpa Capabilities), simpan & preview tetap normal.
       - `/admin/home-content` (tab Global CTA): tepat 8 halaman (tanpa Capabilities).
       - `/sitemap.xml`: 0 entri `/capabilities` maupun `/en/capabilities`.
       - `/capabilities`, `/en/capabilities`, `/admin/capabilities`: semuanya mengembalikan HTTP 404 (Keputusan 3a); sidebar admin bebas menu Capabilities; 0 console error pada seluruh rute.
    2. Hapus rute `/capabilities` di `tests/test-regression-t157.js`.
    3. Jalankan seluruh gerbang kualitas penuh (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, `npm test`, `node tests/test-entity-seo-e2e.js`).
  - **Kontrak Data:** 0 console error, 0 overflow pada `320px/375px/768px/1024px/1440px`, 100% pass seluruh quality gates.
  - **Referensi Pola:** `tests/test-seo-meta-en-url-e2e.js`.
  - **Batasan Negatif:** Dilarang meninggalkan data dummy produk/artikel di DB lokal pasca E2E (wajib cleanup di blok `finally`).
  - **Skill:** `browser-testing-with-devtools`, `antislop-human`.
  - **Verifikasi:** `npm run lint && npm run lint:views && npm run lint:i18n && npm run test:seed && npm test && node tests/test-entity-seo-e2e.js`
