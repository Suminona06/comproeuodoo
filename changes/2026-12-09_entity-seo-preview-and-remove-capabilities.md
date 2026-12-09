# Proposal Perubahan: Entity SEO Live Preview + OG Image (Produk & Artikel) & Penghapusan Total Modul Capabilities

Tanggal: 2026-12-09 | Status: MERGED KE SPEC (Keputusan Terkunci: 1a, 2a, 3a, 4a, 5b; Siap Tahap 4 IMPLEMENT T-527..T-546) | Scope: Tahap 3 MERGE SELESAI

## 1. Konteks

Menyamakan kualitas panel Pengaturan SEO (Meta Title/Description ID/EN dengan counter 70/160, Gambar OG 1200x630 via Universal Media Picker, Live Preview Google SERP + Social OG Card, validasi klien & server, serta perbaikan bug data-loss `meta_desc_*`) pada form Produk dan Artikel dengan `/admin/seo-settings` lewat komponen bersama.
Menghapus total modul `Capabilities` (`/capabilities`, `/en/capabilities`, `/admin/capabilities*`, slot SEO, sitemap, Global CTA, media usage, i18n, CSS mati, seed/snapshot, dan arsip spek) tanpa menyentuh tampilan visual Homepage maupun file migrasi SQL historis.

---

## 2. Hasil Verifikasi Kode (Bug A1 & Audit Ketergantungan Capabilities)

### A. Verifikasi Bug A1 (`meta_desc_id` / `meta_desc_en` vs `meta_description_id` / `meta_description_en`)
- **Status:** Terkonfirmasi 100% menyebabkan kehilangan data (*silent overwrite to NULL*) saat admin mengedit Produk atau Artikel.
- **Bukti di Kode:**
  1. `models/productModel.js` (`findById`, `_parseJsonFields`) dan `models/postModel.js` (`findById`) mengembalikan nama kolom DB asli (`meta_description_id`, `meta_description_en`), tanpa membuat alias `meta_desc_id`/`meta_desc_en`.
  2. `views/admin/products/partials/seo.ejs` (baris 19 & 23) membaca `<%= p.meta_desc_id || '' %>` / `<%= p.meta_desc_en || '' %>`, dan `views/admin/posts/edit.ejs` (baris 147 & 151) membaca `<%= post.meta_desc_id || '' %>` / `<%= post.meta_desc_en || '' %>`, sehingga textarea selalu kosong saat halaman edit dibuka.
  3. Saat form disimpan tanpa diisi ulang, `services/productService.js` (`buildProductSeoFields`) dan `services/postService.js` (`buildPostSeoFields`) mengirim `meta_desc_id: null` / `meta_desc_en: null`, yang oleh `productModel.update()` & `postModel.update()` dinormalisasi menjadi `meta_description_id = NULL` / `meta_description_en = NULL`.
  4. Tambahan temuan: `productService.js` dan `postService.js` belum meneruskan `og_image` maupun memvalidasi batas 70/160 char dan whitelist URL `og_image`; `controllers/admin/productController.js` (`editView`, baris 208) mematok `error: null` bukannya `req.query.error || null` meski `update()` melakukan redirect 302 membawa `?error=...`.

### B. Hasil Audit Total Jejak `Capabilities`
- **Hapus File (5 file kode/view):** `views/public/capabilities.ejs`, `views/admin/capabilities/index.ejs`, `controllers/admin/capabilityController.js`, `services/capabilityService.js`, `models/capabilityModel.js`.
- **Arsipkan Spek (2 file -> `.agents/archive/`):** `.agents/prd/capabilities.md`, `.agents/tech/capabilities.md` (+ hapus baris `Manufacturing Capabilities` di `.agents/INDEX.md`).
- **Edit File Kode/Config/CSS/i18n/Seed (21 file + 1 migrasi baru):** `routes/publicRoutes.js`, `routes/adminRoutes.js`, `controllers/public/pageController.js`, `services/publicPageService.js`, `views/partials/head.ejs`, `views/partials/admin-header.ejs` (catatan: item sidebar `/admin/capabilities` sudah tidak ada; hanya `PAGE_STYLES.capabilities` tersisa), `public/css/admin/page-org-contact.css` (14 selector `.adm-cap-*` baris 59-138), `utils/pageSeoMeta.js`, `utils/sitemapGenerator.js`, `models/mediaModel.js`, `views/admin/home-content/partials/tab-cta.ejs`, `views/partials/cta-global.ejs`, `models/homeContentModel.js`, `services/homeContentService.js`, `middleware/settingsMiddleware.js`, `locales/id.json`, `locales/en.json`, `eslint.config.js`, `database/seeds/snapshotSchema.js`, `database/seeds/snapshot.json`, `database/seeds/initial_seed.js`, serta migrasi baru `database/migrations/027_remove_capabilities_module.sql`.
- **Audit Tautan & Aset Fisik:**
  - `views/partials/navbar.ejs` dan `views/partials/footer.ejs` **sudah bersih (0 tautan `/capabilities`)**.
  - Seluruh 6 record `capabilities` di `database/seeds/snapshot.json` (id 1..6) memiliki `"image_url": null` (**0 aset gambar fisik yatim di `database/seed-assets/uploads/`**; tidak ada file gambar atau record `media` yang dihapus sesuai Keputusan 5b).
- **File Tes Terdampak (21 file di `tests/`):** 4 suite inti (`test-seed-snapshot.js`, `test-admin-batch3-services.js`, `test-public-services.js`, `test-modul13-seo-audit.js`), 11 suite SEO/CSS/SSR/CTA (`test-t510-locale-url.js`, `test-t511-en-routing.js`, `test-t512-seo-middleware.js`, `test-t513-sitemap-bilingual.js`, `test-t514-head-page-meta.js`, `test-t516-setting-seo-service.js`, `test-seo-meta-en-url-e2e.js`, `test-public-css-modular.js`, `test-public-css-visual-qa.js`, `test-public-ssr.js`, `test-t505-t508-admin-reorder-cta-qa.js`), dan 6 suite regresi lama (`test-t282-capabilities-contact-views-refactor-qa.js`, `test-audit-recommendations.js`, `test-t145-qa-regression.js`, `test-t293-full-regression-qa.js`, `test-rebrand-visual-functional.js`, `test-regression-t157.js`).

---

## 3. Delta Spesifikasi per Modul

### 3.1 `.agents/prd/seo-security.md` (ID `FR` terakhir: `FR-44` -> tambah `FR-45`)
- **FR-20 (Kondisi Lama -> Baru):**
  - *Lama:* Detail produk/berita mempertahankan format `nama/judul | <company_name>` tanpa membaca custom `meta_title_id`/`meta_title_en` per entitas.
  - *Baru (Keputusan 1a):* Jika `meta_title_id`/`meta_title_en` pada Produk atau Artikel diisi (`<= 70` char), render **persis apa adanya** pada `<title>`, `og:title`, dan `twitter:title` tanpa auto-append `| PT Euodoo Plastic` (konsisten dengan `FR-43`); jika kosong, fallback ke `Nama/Judul | PT Euodoo Plastic`.
- **FR-43 (Kondisi Lama -> Baru):**
  - *Lama:* 6 halaman publik (termasuk **Capabilities**).
  - *Baru:* 5 halaman publik (**Homepage**, **Products**, **About Us**, **News**, **Contact**; 25 key pengaturan).
- **FR-44 (Kondisi Lama -> Baru):**
  - *Lama:* Daftar path EN mencantumkan `/en/capabilities`.
  - *Baru:* Hapus `/en/capabilities` dari daftar path EN publik.
- **FR-45 [BARU]: Pengaturan SEO Terpadu (OG Image, Counter 70/160, & Live Preview) pada Form Produk & Artikel:**
  - Form tambah/edit Produk (`/admin/products/create`, `/admin/products/:id/edit`) dan Artikel (`/admin/posts/create`, `/admin/posts/:id/edit`) menyajikan blok Pengaturan SEO 2 kolom (1 kolom di `<= 1024px`): kiri berisi `Judul SEO (ID/EN)` (`<= 70` char + live counter), `Deskripsi SEO (ID/EN)` (`<= 160` char + live counter), dan `Gambar OG (1200x630)` via Universal Media Picker; kanan berisi panel **Pratinjau Langsung** (Google SERP Preview + Social OG Card Preview + toggle bahasa `ID`/`EN`).
  - Memakai kolom DB existing (`meta_title_id`, `meta_title_en`, `meta_description_id`, `meta_description_en`, `og_image`) tanpa migrasi DDL baru, dengan validasi klien + sanitasi & validasi server-side (strip HTML, batas 70/160, whitelist `og_image`).

### 3.2 `.agents/tech/seo-security.md`
- *Lama:* `resolvePageSeoMeta()` memetakan 6 halaman/30 key (termasuk `capabilities`); `sitemapGenerator.js` mengambil 6 rute statis (termasuk `/capabilities`).
- *Baru:* 5 halaman/25 key (`home`, `products`, `about`, `news`, `contact`); `sitemapGenerator.js` mengambil 5 rute statis (`/`, `/about`, `/products`, `/news`, `/contact`); `/capabilities` & `/en/capabilities` dihapus total (HTTP 404 standar, Keputusan 3a); detail Produk (`/products/:slug`) dan Artikel (`/news/:slug`) merender custom `meta_title_*` persis apa adanya (fallback `Nama/Judul | PT Euodoo Plastic`, Keputusan 1a), `meta_description_*`, dan `og_image` (URL absolut, fallback gambar utama/cover -> fallback global).

### 3.3 `.agents/tech/settings-seo.md`
- *Lama:* 6 slot halaman (30 key) pada `utils/pageSeoMeta.js`; CSS `.stg-seo-*` berada di `public/css/admin/page-settings.css`; JS terikat di `public/js/admin-seo-settings.js`.
- *Baru:*
  - 5 slot halaman (25 key) pada `SEO_PAGE_SLOTS` (hapus `capabilities`).
  - Tambah sub-bagian **Komponen SEO Bersama untuk Entitas (`FR-45`):**
    - Validator bersama `utils/entitySeoHelper.js` (memakai konstanta `SEO_META_TITLE_MAX_LEN`, `SEO_META_DESC_MAX_LEN`, `isAllowedSeoOgImageUrl`, `stripHtmlTags`, dan penghapusan karakter kontrol).
    - Partial EJS reusable `views/partials/admin-seo-panel.ejs` dipakai oleh `views/admin/products/partials/seo.ejs` serta `views/admin/posts/{create,edit}.ejs` (nama input kanonik `meta_description_id`/`meta_description_en`, ID picker unik `product_og_image`/`post_og_image`).
    - CSS bersama `public/css/admin/seo-panel.css` hasil ekstraksi `.stg-seo-*`, `.stg-field-head`, dan `.stg-char-count` dari `page-settings.css` (100% token `public/css/admin/tokens.css`, 0 raw hex, target sentuh `>= 44px` di mobile).
    - Modul JS inti `public/js/admin-seo-preview.js` diimpor bersama oleh `public/js/admin-seo-settings.js` dan `public/js/admin-entity-seo.js` (0 `innerHTML`, CSP-safe, fallback dinamis real-time dari field konten form saat field SEO kosong sesuai Keputusan 2a).

### 3.4 `.agents/prd/admin-products-rfq.md` & `.agents/tech/admin-products-rfq.md`
- *PRD (`FR-26` & `FR-27`):* Tambah poin ringkas blok Pengaturan SEO terpadu (rujuk `FR-45` di `prd/seo-security.md`) & validasi server-side `meta_title_*` (`<= 70`), `meta_description_*` (`<= 160`), serta `og_image` whitelist.
- *Tech (§2):* Catat pemakaian partial `views/partials/admin-seo-panel.ejs`, modul `admin-entity-seo.js`, `seo-panel.css`, pemetaan nama kolom `meta_description_*` + `og_image` di `productService.js`, serta `req.query.error || null` di `productController.editView`.

### 3.5 `.agents/prd/news.md` & `.agents/tech/news.md`
- *PRD (`FR-13`):* Tambah 1 poin ringkas dukungan Pengaturan SEO & OG Image dengan Live Preview (rujuk `FR-45` di `prd/seo-security.md`).
- *Tech (§5):* Tambah 1 baris validasi SEO entitas via `utils/entitySeoHelper.js` di `services/postService.js` dan pemakaian `views/partials/admin-seo-panel.ejs` + `public/js/admin-entity-seo.js` pada `views/admin/posts/{create,edit}.ejs`.

### 3.6 Modul Terdampak Penghapusan `Capabilities` & Arsip
- **Dipindah ke `.agents/archive/`:**
  - `.agents/prd/capabilities.md` -> `.agents/archive/prd-capabilities.md`
  - `.agents/tech/capabilities.md` -> `.agents/archive/tech-capabilities.md`
- **`.agents/INDEX.md`:** Hapus baris `Manufacturing Capabilities` (55 -> 54 baris) dan perbarui label `Site Settings SEO (6 Halaman)` -> `Site Settings SEO (5 Halaman & Entitas)`.
- **`.agents/tech/admin-cms.md`:** Hapus `capability` dari daftar modul Batch 1-3 (§1).
- **`.agents/tech/media-library.md`:** Perbarui §5 (`mediaModel.checkUsage`): hapus tabel `capabilities (image_url)` dan tambahkan pengecekan `products (og_image)` & `posts (og_image)` (total 7 tabel database).
- **`.agents/tech/ci-cd-seeding.md`:** Perbarui §1 jumlah tabel `snapshot.json` dari 15 -> 14 tabel (hapus `capabilities`), serta catat migrasi pembersihan `database/migrations/027_remove_capabilities_module.sql` (Keputusan 4a; migrasi lama `001`/`006`/`020` utuh; aset fisik `database/seed-assets/uploads/` & tabel `media` tidak dihapus sesuai Keputusan 5b).
- **`.agents/tech/admin-ui-css.md`:** Tambah berkas #22 `seo-panel.css` (dimuat untuk `products`, `posts`, `settings`, `seo-settings`); hapus `capabilities` dari `PAGE_STYLES` & hapus `.adm-cap-*` dari #18 `page-org-contact.css`.
- **`.agents/tech/public-ui-css.md`:** Hapus `capabilities` dari daftar `PUBLIC_PAGE_STYLES` / `pageStyle` pada §4.

---

## 4. Keputusan Terkunci (Ditetapkan Azis: `1a, 2a, 3a, 4a, 5b`)

| # | Topik Keputusan | Pilihan Terkunci | Dampak Implementasi |
| :-: | :--- | :--- | :--- |
| 1 | Render `Meta Title` kustom Produk & Artikel di publik | **Opsi 1a** | Jika `meta_title_id`/`meta_title_en` diisi, render **persis apa adanya** tanpa auto-append `| PT Euodoo Plastic` (selaras `FR-43`); jika kosong, fallback ke `Nama/Judul | PT Euodoo Plastic` (memperbarui `FR-20`). |
| 2 | Fallback dinamis Live Preview saat field SEO kosong | **Opsi 2a** | Live Preview sinkron real-time dari field konten form (`name_id/en` atau `title_id/en` + ` | PT Euodoo Plastic`, `short_description_id/en`, `slug` pada `/products/<slug>` atau `/news/<slug>`, dan `product_image_url`/`post_image_url` untuk OG Card; fallback ke default situs jika keduanya kosong). |
| 3 | Perilaku HTTP `/capabilities` & `/en/capabilities` | **Opsi 3a** | Kembalikan **404 Not Found** standar (hapus total rute tanpa redirect). |
| 4 | Nasib tabel & data `capabilities` di MySQL | **Opsi 4a** | Hapus permanen lewat migrasi baru `database/migrations/027_remove_capabilities_module.sql` (`DROP TABLE IF EXISTS capabilities`, hapus `seo_meta_capabilities_*`, bersihkan `capabilities` di `global_cta_pages_json`) + bersihkan `snapshotSchema.js`, `snapshot.json`, `initial_seed.js` (migrasi lama `001`/`006`/`020` tetap utuh). |
| 5 | Aset foto fisik di `database/seed-assets/uploads/` & tabel `media` | **Opsi 5b** | Tidak menghapus file gambar fisik maupun record `media` di DB produksi (6/6 record `capabilities` di snapshot juga memiliki `image_url: null`). |

---

## 5. Rencana Task (Medium-Ready, Mulai dari `T-527`)

### Fase 1: Entity SEO (Backend, CSS, View, Client JS) & Perbaikan Bug A1

#### T-527: Buat Helper Validasi SEO Entitas Bersama & Unit Test `[Tier: Argon Medium]`
- **File Terdampak (2):** `utils/entitySeoHelper.js` (baru), `tests/test-entity-seo-validation.js` (baru).
- **Langkah Kerja:**
  1. Buat `utils/entitySeoHelper.js` (`<= 90` baris, fungsi `<= 40` baris) yang mengekspor `validateEntitySeoFields(body)` dan `resolveEntitySeoValues(entity)`.
  2. Gunakan kembali konstanta `SEO_META_TITLE_MAX_LEN` (70), `SEO_META_DESC_MAX_LEN` (160), `SEO_OG_IMAGE_MAX_LEN` (255), `isAllowedSeoOgImageUrl` dari `utils/pageSeoMeta.js` serta `stripHtmlTags` dari `services/settingFooterService.js`.
  3. Terima input kanonik `meta_description_id`/`meta_description_en` dengan fallback backward-compatible `meta_desc_id`/`meta_desc_en`, sanitasi tag HTML & karakter kontrol (`<= 31`/`127`), tolak bila `title > 70`, `desc > 160`, atau `og_image` gagal whitelist.
  4. Buat unit test `tests/test-entity-seo-validation.js` mencakup validasi valid/kosong, batas 70/160, strip HTML, penolakan `javascript:`/`data:`/`http:`, penerimaan `/uploads/...webp` & `https://...`, dan fallback `meta_desc_*`.
- **Kontrak Data Eksplisit:** Return sukses `{ error: null, seoFields: { meta_title_id, meta_title_en, meta_description_id, meta_description_en, og_image } }` (string kosong -> `null`); return gagal `{ error: '<pesan Bahasa Indonesia>' }`.
- **Referensi Pola:** `services/settingSeoService.js` (`validateSeoTextField`, `validateSeoOgImageField`).
- **Batasan Negatif:** Dilarang mengubah `utils/pageSeoMeta.js`, `services/settingSeoService.js`, atau controller/view.
- **Skill:** `test-driven-development`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-entity-seo-validation.js`

#### T-528: Integrasikan Validasi & Simpan SEO Entitas + Perbaiki Bug A1 di Produk & Artikel `[Tier: Argon Medium]`
- **Dugaan Akar Masalah (Bug A1):** `buildProductSeoFields` (`services/productService.js:234-239`) dan `buildPostSeoFields` (`services/postService.js:54-61`) hanya membaca `body.meta_desc_*` (bukan `meta_description_*`), tidak membaca `body.og_image`, dan tidak memvalidasi input; `controllers/admin/productController.js:208` mematok `error: null` di `editView`.
- **File Terdampak (3):** `services/productService.js`, `services/postService.js`, `controllers/admin/productController.js`.
- **Langkah Kerja:**
  1. Pada `services/productService.js`, panggil `validateEntitySeoFields(body)` di `validateProductFields()` dan kembalikan `seoFields`; gunakan `seoFields` di `buildProductCreateData()` dan `buildProductUpdateData()` (simpan ke key `meta_title_id`, `meta_title_en`, `meta_description_id`, `meta_description_en`, `og_image`).
  2. Pada `services/postService.js`, panggil `validateEntitySeoFields(body)` di `createAdminPost()` dan `updateAdminPost()`; kembalikan `validationFail(...)` saat error dan teruskan `seoFields` (termasuk `og_image`) ke `buildCreatePostPayload()` & `buildUpdatePostPayload()`.
  3. Pada `controllers/admin/productController.js` (`editView`), ubah `error: null` menjadi `error: req.query.error || null` agar pesan validasi redirect 302 tampil di banner error.
  4. Jaga setiap fungsi `<= 40` baris dan total file tetap patuh aturan ketat ESLint.
- **Kontrak Data Eksplisit:** Field payload form `meta_title_id`, `meta_title_en`, `meta_description_id`, `meta_description_en`, `og_image` (tetap terima fallback legacy `meta_desc_id`/`meta_desc_en`). HTTP status tetap 400 (create produk & create/edit artikel) dan 302 `?error=...` (update produk).
- **Referensi Pola:** `services/productService.js` (`validateProductFields`) & `services/postService.js` (`validationFail`).
- **Batasan Negatif:** Dilarang mengubah `models/productModel.js`, `models/postModel.js` (sudah mendukung seluruh kolom), migrasi SQL, atau view EJS.
- **Skill:** `debugging-and-error-recovery`, `security-and-hardening`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-entity-seo-validation.js tests/test-admin-batch2-services.js tests/test-t356-t360-admin-services.js`

#### T-529: Sinkronkan Render SEO Publik (`meta_title_*` & `og_image`) pada Detail Produk & Artikel `[Tier: Argon Medium]`
- **File Terdampak (4):** `services/publicProductService.js`, `services/publicPostService.js`, `controllers/public/postController.js`, `tests/test-public-services.js`.
- **Langkah Kerja:**
  1. Pada `services/publicProductService.js` (`buildDetailResult`), terapkan resolusi judul detail sesuai Keputusan 1a: jika `meta_title_en` (saat `en`) atau `meta_title_id` (saat `id`) terisi, render persis apa adanya tanpa auto-append; jika kosong, fallback `${prodName} | ${companyName}`. Pastikan `ogImage` memprioritaskan `product.og_image` valid (absolut via `baseUrl`) -> `gallery[0]` -> `main_image`.
  2. Pada `services/publicPostService.js` (`resolveDetailTitle`), terapkan resolusi judul detail sesuai Keputusan 1a: custom `meta_title_en`/`meta_title_id` persis apa adanya tanpa auto-append; fallback `${postTitle} | ${companyName}` saat kosong.
  3. Pada `controllers/public/postController.js` (`resolveArticleOgImage`), pastikan `post.og_image` valid diprioritaskan atas `post.cover_image` dan dikonversi ke URL absolut via `resolveBaseUrl(req)`.
  4. Tambahkan kasus uji unit di `tests/test-public-services.js` untuk custom `meta_title_*`, fallback default, dan prioritas `og_image` produk & artikel.
- **Kontrak Data Eksplisit:** `res.locals.seo.{title, ogTitle, description, ogDescription, ogImage}`; URL `og:image` selalu absolut (`https://...` atau `${baseUrl}/uploads/...`).
- **Referensi Pola:** `utils/pageSeoMeta.js` (`resolvePageSeoMeta`) & `controllers/public/productController.js` (`applyDetailSeo`).
- **Batasan Negatif:** Dilarang mengubah struktur JSON-LD `Product`/`Article`, canonical/hreflang `/en`, atau tampilan halaman detail publik.
- **Skill:** `test-driven-development`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-public-services.js`

#### T-530: Ekstrak CSS Komponen Panel SEO ke `public/css/admin/seo-panel.css` `[Tier: Hydrogen Medium]`
- **File Terdampak (4):** `public/css/admin/seo-panel.css` (baru), `public/css/admin/page-settings.css`, `tests/helpers/readAdminCss.js`, `tests/test-admin-css-modular.js`.
- **Langkah Kerja:**
  1. Pindahkan blok `.stg-field-head`, `.stg-char-count*`, `.stg-seo-*`, aturan `@media (max-width: 1024px)`, `@media (max-width: 768px)`, dan `@media (prefers-reduced-motion: reduce)` untuk `.stg-seo-workspace *` dari `public/css/admin/page-settings.css` ke `public/css/admin/seo-panel.css`.
  2. Tambahkan aturan polish mobile/sentuh di `seo-panel.css`: target sentuh `min-height: 44px` pada `.stg-seo-lang-btn` & tombol `.media-picker-ctrls .adm-btn` pada `<= 768px`, serta jaga 0 overflow pada 320px-1440px.
  3. Gunakan 100% token resmi `public/css/admin/tokens.css` (0 raw hex, 0 duplikat selector lintas file CSS admin, `<= 250` baris).
  4. Daftarkan `'seo-panel.css'` pada `ADMIN_CSS_FILES` di `tests/helpers/readAdminCss.js` dan `EXPECTED_CSS_FILES` (21 -> 22 file) di `tests/test-admin-css-modular.js`.
- **Kontrak Data Eksplisit:** Class `.stg-seo-workspace`, `.stg-seo-form-card`, `.stg-seo-preview-panel`, `.stg-seo-page-head`, `.stg-seo-serp*`, `.stg-seo-og-*`, `.stg-seo-lang-switch`, `.stg-seo-lang-btn.is-active`, `.stg-field-head`, `.stg-char-count`, `.stg-seo-count--warn`, `.stg-seo-count--over`.
- **Referensi Pola:** `public/css/admin/page-settings.css` (baris 250-279 & 469-554).
- **Batasan Negatif:** Dilarang menulis hex warna di luar `tokens.css`, dilarang menyisakan selector duplikat di `page-settings.css`, dan dilarang mengedit `views/partials/admin-header.ejs` di task ini.
- **Skill:** `antislop-ui`, `antislop-layoutmobile`.
- **Verifikasi Deterministik:** `npm run lint:views && node --test tests/test-admin-css-modular.js`

#### T-531: Buat Partial EJS Reusable Panel SEO & Pasang di Form Produk `[Tier: Argon Medium]`
- **File Terdampak (4):** `views/partials/admin-seo-panel.ejs` (baru), `views/admin/products/partials/seo.ejs`, `views/admin/products/create.ejs`, `views/admin/products/edit.ejs`.
- **Langkah Kerja:**
  1. Buat `views/partials/admin-seo-panel.ejs` (`<= 115` baris, 0 inline style/handler/komentar HTML, seluruh output escaped `<%= ... %>`) yang merender `.stg-seo-workspace` 2 kolom (kiri: Judul SEO ID/EN `<= 70` + counter, Deskripsi SEO ID/EN `<= 160` + counter, Gambar OG 1200x630 via `.media-picker-component`; kanan: Pratinjau Langsung SERP + OG Card + toggle `ID`/`EN`).
  2. Perbarui `views/admin/products/partials/seo.ejs` agar memanggil `views/partials/admin-seo-panel.ejs` dengan `slot: 'product'`, `ogInputId: 'product_og_image'`, nilai baca `p.meta_description_id ?? p.meta_desc_id ?? ''` (memperbaiki Bug A1), `p.og_image || ''`, path `/products/<slug>`, serta atribut `data-source-*` (Keputusan 2a: `#name_id`, `#name_en`, `#short_description_id`, `#short_description_en`, `#product_image_url`).
  3. Tambahkan `<script type="module" src="/js/admin-entity-seo.js?v=1.0"></script>` pada `views/admin/products/create.ejs` dan `views/admin/products/edit.ejs`.
- **Kontrak Data Eksplisit:** Input names `meta_title_id`, `meta_title_en`, `meta_description_id`, `meta_description_en`, `og_image`; ID unik `product_og_image` (`data-target="product_og_image"` agar tidak bentrok dengan `product_image_url` maupun `#btnOpenGalleryPicker`); atribut `data-seo-slot`, `data-seo-field`, `data-seo-counter-target`, `data-seo-max`, `data-seo-preview-slot`.
- **Referensi Pola:** `views/admin/seo-settings/partials/seo-pages-card.ejs` & `views/admin/seo-settings/partials/seo-live-preview.ejs`.
- **Batasan Negatif:** Dilarang mengubah partial produk lain (`basic-info.ejs`, `gallery.ejs`, `variants.ejs`, `size-table.ejs`) maupun `/admin/seo-settings`.
- **Skill:** `antislop-ui`, `antislop-human`.
- **Verifikasi Deterministik:** `npm run lint:views`

#### T-532: Pasang Partial Panel SEO di Form Artikel & Daftarkan `seo-panel.css` di Admin Header `[Tier: Hydrogen Medium]`
- **File Terdampak (3):** `views/admin/posts/create.ejs`, `views/admin/posts/edit.ejs`, `views/partials/admin-header.ejs`.
- **Langkah Kerja:**
  1. Ganti card statis `3. Pengaturan SEO & Open Graph` di `views/admin/posts/create.ejs` dan `views/admin/posts/edit.ejs` dengan `include('../../partials/admin-seo-panel', ...)` memakai `slot: 'post'`, `ogInputId: 'post_og_image'`, nilai `post.meta_description_id ?? post.meta_desc_id ?? ''` (memperbaiki Bug A1), `post.og_image || ''`, path `/news/<slug>`, serta `data-source-*` (`#title_id`, `#title_en`, `#slug`, `#post_image_url`).
  2. Tambahkan `<script type="module" src="/js/admin-entity-seo.js?v=1.0"></script>` di `views/admin/posts/create.ejs` dan `views/admin/posts/edit.ejs`.
  3. Pada `views/partials/admin-header.ejs` (`PAGE_STYLES`), tambahkan `'seo-panel.css'` pada key `products`, `posts`, `settings`, dan `'seo-settings'`.
- **Kontrak Data Eksplisit:** ID picker unik `post_og_image` (`data-target="post_og_image"`, terpisah dari `post_image_url`); CSS `seo-panel.css` aktif di 4 grup menu tersebut.
- **Referensi Pola:** `views/admin/products/partials/seo.ejs` (hasil T-531).
- **Batasan Negatif:** Dilarang menghapus key `capabilities` di `admin-header.ejs` pada task ini (dikerjakan terpisah di T-536 agar diff bersih per domain).
- **Skill:** `antislop-ui`.
- **Verifikasi Deterministik:** `npm run lint:views && node --test tests/test-admin-css-modular.js`

#### T-533: Refaktor JS Inti Live Preview & Validasi Klien untuk SEO Settings, Produk & Artikel `[Tier: Argon Medium]`
- **File Terdampak (3):** `public/js/admin-seo-preview.js` (baru), `public/js/admin-seo-settings.js`, `public/js/admin-entity-seo.js` (baru).
- **Langkah Kerja:**
  1. Ekstrak fungsi inti bersama ke `public/js/admin-seo-preview.js` (`<= 160` baris, fungsi `<= 40` baris, 0 `innerHTML`, CSP-safe): `updateSeoFieldCounter`, `syncSlotPreview` (mendukung pembacaan fallback dinamis real-time dari `data-source-*` sesuai Keputusan 2a + slug preview), `bindPreviewSwitches`, `initSeoCounters`, dan `validateSeoFields` (memakai SweetAlert2/inline focus & `is-invalid` tanpa ketergantungan wajib ke `admin-settings-footer.js`).
  2. Perbarui `public/js/admin-seo-settings.js` agar mengimpor core dari `./admin-seo-preview.js` sambil mempertahankan perilaku tab dot (`data-seo-dot`) dan auto-aktivasi tab pada `/admin/seo-settings`.
  3. Buat `public/js/admin-entity-seo.js` (`<= 80` baris) untuk mem-boot panel SEO pada form Produk & Artikel, memasang listener `input`/`change` pada field konten sumber (Judul/Nama, Deskripsi Singkat, Slug, Thumbnail/Cover) agar Live Preview sinkron real-time, serta memblokir submit form bila panjang `> 70` / `> 160`.
- **Kontrak Data Eksplisit:** Event `input` pada input/textarea `[data-seo-counter-target]`, event `change` (dispatched oleh `public/js/media-picker.js`) pada `input[data-seo-field="og_image"]` & `#product_image_url`/`#post_image_url`, update DOM murni via `.textContent` dan `.src`.
- **Referensi Pola:** `public/js/admin-seo-settings.js`.
- **Batasan Negatif:** Dilarang memodifikasi `public/js/media-picker.js`, `public/js/admin-product-form.js`, atau menggunakan `innerHTML`.
- **Skill:** `antislop-human`, `code-simplification`.
- **Verifikasi Deterministik:** `npm run lint`

---

### Fase 2: Penghapusan Total Modul `[Capabilities]`

#### T-534: Hapus Rute, Controller, Service & View Publik `Capabilities` `[Tier: Hydrogen Medium]`
- **File Terdampak (4):** `routes/publicRoutes.js`, `controllers/public/pageController.js`, `services/publicPageService.js`, hapus `views/public/capabilities.ejs`.
- **Langkah Kerja:**
  1. Hapus rute `router.get('/capabilities', pageController.capabilities)` di `routes/publicRoutes.js` tanpa redirect (Keputusan 3a).
  2. Hapus import & method `capabilities` di `controllers/public/pageController.js`.
  3. Hapus import `listActiveCapabilities` serta fungsi `getCapabilitiesPageData` dan `buildCapabilitiesFallbackPayload` di `services/publicPageService.js`.
  4. Hapus file `views/public/capabilities.ejs`.
- **Kontrak Data Eksplisit:** HTTP `404 Not Found` standar pada `GET /capabilities` & `GET /en/capabilities`.
- **Referensi Pola:** Struktur `pageController.about` di `controllers/public/pageController.js`.
- **Batasan Negatif:** Dilarang mengubah handler `about` atau rute publik lainnya.
- **Skill:** `code-simplification`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views`

#### T-535: Hapus Rute CMS, Controller, Service & Model `Capabilities` `[Tier: Hydrogen Medium]`
- **File Terdampak (4):** `routes/adminRoutes.js`, hapus `controllers/admin/capabilityController.js`, hapus `services/capabilityService.js`, hapus `models/capabilityModel.js`.
- **Langkah Kerja:**
  1. Hapus import `capabilityController` dan 4 definisi rute `/capabilities*` di `routes/adminRoutes.js`.
  2. Hapus `controllers/admin/capabilityController.js`, `services/capabilityService.js`, dan `models/capabilityModel.js`.
- **Kontrak Data Eksplisit:** `GET/POST /admin/capabilities*` mengembalikan 404 (tetap terproteksi `X-Robots-Tag: noindex`).
- **Referensi Pola:** Rute CMS lain di `routes/adminRoutes.js`.
- **Batasan Negatif:** Dilarang menyentuh rute CMS modul lain maupun middleware auth/RBAC.
- **Skill:** `code-simplification`.
- **Verifikasi Deterministik:** `npm run lint`

#### T-536: Hapus View CMS, CSS Mati `.adm-cap-*`, Mapping Header & Entri ESLint `Capabilities` `[Tier: Hydrogen Medium]`
- **File Terdampak (4):** `views/partials/admin-header.ejs`, `public/css/admin/page-org-contact.css`, `eslint.config.js`, hapus `views/admin/capabilities/index.ejs` (dan folder kosong `views/admin/capabilities/`).
- **Langkah Kerja:**
  1. Hapus `views/admin/capabilities/index.ejs` dan direktori kosongnya.
  2. Hapus key `capabilities: ['page-org-contact.css']` dari `PAGE_STYLES` di `views/partials/admin-header.ejs`.
  3. Hapus seluruh 14 selector `.adm-cap-*` (baris 59-138) dari `public/css/admin/page-org-contact.css` dan perbarui komentar header file menjadi `(.adm-usr-*, .adm-ctc-*)`.
  4. Hapus `'controllers/admin/capabilityController.js'` dan `'services/capabilityService.js'` dari `eslint.config.js`.
- **Kontrak Data Eksplisit:** 0 selector `.adm-cap-*` di `public/css/admin/*.css`; 0 entri `capabilities` di `admin-header.ejs` & `eslint.config.js`.
- **Referensi Pola:** Penghapusan class mati pada `public/css/admin/*.css` (`tech/admin-ui-css.md`).
- **Batasan Negatif:** Dilarang mengubah selector `.adm-usr-*` dan `.adm-ctc-*` di `page-org-contact.css`.
- **Skill:** `code-simplification`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views && node --test tests/test-admin-css-modular.js`

#### T-537: Hapus Slot `Capabilities` dari SEO Settings, Sitemap, Head & Perbarui Media Usage `[Tier: Hydrogen Medium]`
- **File Terdampak (4):** `utils/pageSeoMeta.js`, `utils/sitemapGenerator.js`, `views/partials/head.ejs`, `models/mediaModel.js`.
- **Langkah Kerja:**
  1. Hapus `createSeoSlot('capabilities', '/capabilities', 'Capabilities')` dari `SEO_PAGE_SLOTS` di `utils/pageSeoMeta.js` (6 -> 5 halaman, 30 -> 25 key).
  2. Hapus `{ path: '/capabilities', priority: '0.8', changefreq: 'monthly' }` dari `STATIC_ROUTES` di `utils/sitemapGenerator.js` (6 -> 5 rute statis).
  3. Hapus `capabilities: []` dari `PUBLIC_PAGE_STYLES` dan cabang `if (cleanPath === '/capabilities')` dari `resolvePublicPageKey()` di `views/partials/head.ejs`.
  4. Pada `models/mediaModel.js` (`checkUsage`): hapus blok `UNION ALL SELECT 'Kapabilitas' ... FROM capabilities WHERE image_url = ?`, dan tambahkan pengecekan `OR og_image = ?` pada query `products` serta `OR og_image = ?` pada query `posts` (sesuaikan array `params` tepat jumlah `?`).
- **Kontrak Data Eksplisit:** `SEO_PAGE_SLOTS.length === 5`; `sitemap.xml` bebas `/capabilities` & `/en/capabilities`; `mediaModel.checkUsage` mengaudit 7 tabel termasuk `products.og_image` & `posts.og_image`.
- **Referensi Pola:** `models/mediaModel.js` (`checkUsage` pada `banners WHERE file_url = ? OR poster_url = ?`).
- **Batasan Negatif:** Dilarang mengubah logika `buildAlternateUrls`, `resolvePageSeoMeta`, atau 5 slot halaman SEO lainnya.
- **Skill:** `code-simplification`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views`

#### T-538: Bersihkan Key `capabilities` pada Global CTA (View, Model & Service) `[Tier: Hydrogen Medium]`
- **File Terdampak (4):** `views/admin/home-content/partials/tab-cta.ejs`, `views/partials/cta-global.ejs`, `models/homeContentModel.js`, `services/homeContentService.js`.
- **Langkah Kerja:**
  1. Hapus item `{ key: 'capabilities', ... }` dari `pagesList` dan ubah teks `(9 Halaman)` -> `(8 Halaman)` pada `views/admin/home-content/partials/tab-cta.ejs`.
  2. Hapus `'capabilities'` dari `ALLOWED_PAGE_KEYS`, cabang `else if (currentPath === '/capabilities' ...)`, dan default `pagesConfig` pada `views/partials/cta-global.ejs`.
  3. Hapus `capabilities: 1` dari `defaults.cta.pages` pada `models/homeContentModel.js`.
  4. Hapus `'capabilities'` dari `CTA_PAGE_KEYS` pada `services/homeContentService.js`.
- **Kontrak Data Eksplisit:** `CTA_PAGE_KEYS` berisi tepat 8 key (`home`, `about`, `products`, `product_detail`, `news`, `news_detail`, `contact`, `404`).
- **Referensi Pola:** Struktur `CTA_PAGE_KEYS` di `services/homeContentService.js`.
- **Batasan Negatif:** Dilarang mengubah tampilan visual Homepage, tab konten Homepage selain `tab-cta.ejs`, atau logika CTA di 8 halaman tersisa.
- **Skill:** `code-simplification`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views`

#### T-539: Bersihkan Default CTA Middleware & Kamus i18n `capabilities` `[Tier: Hydrogen Medium]`
- **File Terdampak (3):** `middleware/settingsMiddleware.js`, `locales/id.json`, `locales/en.json`.
- **Langkah Kerja:**
  1. Hapus `capabilities: 1` dari `DEFAULT_CTA_PAGES` di `middleware/settingsMiddleware.js`.
  2. Hapus key `nav.capabilities` dan seluruh blok objek `"capabilities": { ... }` secara simetris di `locales/id.json` dan `locales/en.json`.
  3. Pertahankan teks umum `about.gallery_default_desc` di `locales/en.json` (bukan key modul capabilities).
- **Kontrak Data Eksplisit:** 0 key `capabilities.*` dan `nav.capabilities` di kedua file locale; `npm run lint:i18n` lulus 100% simetris.
- **Referensi Pola:** Simetri struktur `locales/id.json` dan `locales/en.json`.
- **Batasan Negatif:** Dilarang menghapus key i18n modul lain.
- **Skill:** `code-simplification`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:i18n`

#### T-540: Migrasi SQL Pembersihan DB, Seed & Snapshot `Capabilities` `[Tier: Argon Medium]`
- **File Terdampak (4):** `database/migrations/027_remove_capabilities_module.sql` (baru, Keputusan 4a), `database/seeds/snapshotSchema.js`, `database/seeds/snapshot.json`, `database/seeds/initial_seed.js`.
- **Langkah Kerja:**
  1. Buat `database/migrations/027_remove_capabilities_module.sql` idempoten: `DROP TABLE IF EXISTS capabilities;`, `DELETE FROM settings WHERE setting_key LIKE 'seo_meta_capabilities_%';`, dan `UPDATE settings SET setting_value = JSON_REMOVE(setting_value, '$.capabilities') WHERE setting_key = 'global_cta_pages_json' AND JSON_VALID(setting_value);`.
  2. Hapus definisi tabel `capabilities` dari `SNAPSHOT_TABLES` di `database/seeds/snapshotSchema.js` (15 -> 14 tabel).
  3. Hapus key `"capabilities"` dan properti `"capabilities":0` pada `global_cta_pages_json` di `database/seeds/snapshot.json` (pastikan seluruh aset di `database/seed-assets/uploads/` tetap utuh sesuai Keputusan 5b).
  4. Hapus blok `#4 Seed Initial Capabilities` di `database/seeds/initial_seed.js`.
- **Kontrak Data Eksplisit:** `SNAPSHOT_TABLES.length === 14`; migrasi urut valid (`027` setelah `026`); tidak ada tabel `users`/`inquiries` di `snapshot.json`.
- **Referensi Pola:** `database/migrations/012_cleanup_legacy_home_pillars_settings.sql` & `database/seeds/snapshotSchema.js`.
- **Batasan Negatif:** DILARANG mengedit migrasi SQL historis (`001`, `006`, `020`, dsb.) dan dilarang menghapus berkas fisik di `database/seed-assets/uploads/` maupun record `media` (Keputusan 5b).
- **Skill:** `deprecation-and-migration`.
- **Verifikasi Deterministik:** `npm run lint && npm run test:seed`

---

### Fase 3: Penyesuaian Test Suite & QA Regresi Penuh

#### T-541: Sesuaikan 4 Test Suite Inti CI (`npm test` & `test:seed`) `[Tier: Argon Medium]`
- **File Terdampak (4):** `tests/test-seed-snapshot.js`, `tests/test-admin-batch3-services.js`, `tests/test-public-services.js`, `tests/test-modul13-seo-audit.js`.
- **Langkah Kerja:**
  1. Perbarui `tests/test-seed-snapshot.js`: ubah deskripsi 15 -> 14 tabel dan pastikan `snapshot.tables.capabilities === undefined`.
  2. Hapus import & blok describe #4 (`capabilityService & capabilityController`) di `tests/test-admin-batch3-services.js`.
  3. Hapus import & test `2b` (`getCapabilitiesPageData` / `buildCapabilitiesFallbackPayload`) di `tests/test-public-services.js`.
  4. Hapus `/capabilities` & `/en/capabilities` dari `STATIC_ID_ROUTES`/`STATIC_EN_ROUTES` di `tests/test-modul13-seo-audit.js`.
- **Kontrak Data Eksplisit:** Seluruh 4 suite lulus 0 error tanpa import file terhapus.
- **Referensi Pola:** Struktur `node:test` di `tests/test-public-services.js`.
- **Batasan Negatif:** Dilarang menghapus atau melemahkan assertion modul lain (`about`, `products`, `news`, `contact`, security).
- **Skill:** `test-driven-development`.
- **Verifikasi Deterministik:** `npm run test:seed && node --test tests/test-admin-batch3-services.js tests/test-public-services.js`

#### T-542: Sesuaikan Test Suite Routing EN, Middleware SEO & Sitemap (5 Halaman) `[Tier: Argon Medium]`
- **File Terdampak (4):** `tests/test-t510-locale-url.js`, `tests/test-t511-en-routing.js`, `tests/test-t512-seo-middleware.js`, `tests/test-t513-sitemap-bilingual.js`.
- **Langkah Kerja:**
  1. Hapus `/capabilities` dari daftar rute statis di `tests/test-t510-locale-url.js` dan `/en/capabilities` di `tests/test-t511-en-routing.js` (tambahkan assertion HTTP 404 standar sesuai Keputusan 3a).
  2. Perbarui `tests/test-t512-seo-middleware.js` untuk 5 slot halaman (`SEO_PAGE_SLOTS.length === 5`, `resolveSeoPageSlot('/capabilities') === null`).
  3. Perbarui `tests/test-t513-sitemap-bilingual.js` untuk memastikan `/capabilities` & `/en/capabilities` tidak muncul di `sitemap.xml`.
- **Kontrak Data Eksplisit:** 5 rute statis ID & EN; `resolveSeoPageSlot('/capabilities') === null`.
- **Referensi Pola:** `tests/test-t512-seo-middleware.js`.
- **Batasan Negatif:** Dilarang mengurangi cakupan test pada 5 halaman publik aktif.
- **Skill:** `test-driven-development`.
- **Verifikasi Deterministik:** `node --test tests/test-t510-locale-url.js tests/test-t512-seo-middleware.js tests/test-t513-sitemap-bilingual.js`

#### T-543: Sesuaikan Test Suite Head Meta, Setting SEO, Public CSS & CTA `[Tier: Argon Medium]`
- **File Terdampak (4):** `tests/test-t514-head-page-meta.js`, `tests/test-t516-setting-seo-service.js`, `tests/test-public-css-modular.js`, `tests/test-t505-t508-admin-reorder-cta-qa.js`.
- **Langkah Kerja:**
  1. Hapus import `capabilityModel` & sub-kasus `pageController.capabilities` di `tests/test-t514-head-page-meta.js` (pertahankan penuh uji `pageController.about` dan 5 halaman).
  2. Ganti sample key `seo_meta_capabilities_og_image` dengan slot aktif (mis. `seo_meta_about_og_image`) dan perbarui ekspektasi 30 -> 25 key di `tests/test-t516-setting-seo-service.js`.
  3. Hapus kasus `'/en/capabilities' -> 'capabilities'` di `tests/test-public-css-modular.js` (ubah menjadi fallback `'404'`).
  4. Hapus key `capabilities: 0` dari objek `pages` (9 -> 8 halaman) di `tests/test-t505-t508-admin-reorder-cta-qa.js`.
- **Kontrak Data Eksplisit:** 5 slot (25 key), 8 halaman Global CTA, `resolvePublicPageKey('', '/en/capabilities') === '404'`.
- **Referensi Pola:** `tests/test-t516-setting-seo-service.js`.
- **Batasan Negatif:** Dilarang menghapus assertion validasi keamanan OG Image atau CSS modular.
- **Skill:** `test-driven-development`.
- **Verifikasi Deterministik:** `node --test tests/test-t514-head-page-meta.js tests/test-t516-setting-seo-service.js tests/test-public-css-modular.js`

#### T-544: Sesuaikan Test SSR, Visual QA, SEO E2E & Refactor QA Lama `[Tier: Argon Medium]`
- **File Terdampak (4):** `tests/test-public-ssr.js`, `tests/test-public-css-visual-qa.js`, `tests/test-seo-meta-en-url-e2e.js`, `tests/test-t282-capabilities-contact-views-refactor-qa.js`.
- **Langkah Kerja:**
  1. Perbarui `tests/test-public-ssr.js` untuk menghapus ekspektasi `200 OK` pada `/capabilities` (uji `about` saja + cek `/capabilities` mengembalikan 404 sesuai Keputusan 3a).
  2. Hapus rute `/capabilities` & `/en/capabilities` dari daftar rute QA di `tests/test-public-css-visual-qa.js` dan `tests/test-seo-meta-en-url-e2e.js` (5 tab SEO Settings).
  3. Pada `tests/test-t282-capabilities-contact-views-refactor-qa.js`, hapus bagian audit `views/admin/capabilities/index.ejs` & `/admin/capabilities` dan pertahankan bagian uji CMS Contact.
- **Kontrak Data Eksplisit:** 0 referensi rute aktif `/capabilities` atau `/admin/capabilities` pada suite E2E.
- **Referensi Pola:** `tests/test-seo-meta-en-url-e2e.js`.
- **Batasan Negatif:** Dilarang menghapus cakupan test pada `/admin/contact` maupun 5 tab `/admin/seo-settings`.
- **Skill:** `test-driven-development`.
- **Verifikasi Deterministik:** `npm run lint`

#### T-545: Bersihkan Referensi `/capabilities` pada 4 Suite Regresi Historis `[Tier: Hydrogen Medium]`
- **File Terdampak (4):** `tests/test-audit-recommendations.js`, `tests/test-t145-qa-regression.js`, `tests/test-t293-full-regression-qa.js`, `tests/test-rebrand-visual-functional.js`.
- **Langkah Kerja:**
  1. Hapus `'views/public/capabilities.ejs'` dari daftar file audit di `tests/test-audit-recommendations.js`.
  2. Hapus `'/capabilities'` dari array `routes` di `tests/test-t145-qa-regression.js` (digunakan oleh `npm run test:footer`).
  3. Hapus rute `/capabilities` dan `/admin/capabilities` di `tests/test-t293-full-regression-qa.js` dan `tests/test-rebrand-visual-functional.js`.
- **Kontrak Data Eksplisit:** 0 kegagalan `ENOENT` atau status 404 tak terduga saat suite regresi dijalankan.
- **Referensi Pola:** `tests/test-t145-qa-regression.js`.
- **Batasan Negatif:** Dilarang mengubah assertion footer, rebrand, atau audit keamanan.
- **Skill:** `code-simplification`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-audit-recommendations.js`

#### T-546: QA Regresi Penuh & E2E Playwright Entity SEO + Penghapusan Capabilities `[Tier: High]`
- **File Terdampak (2):** `tests/test-entity-seo-e2e.js` (baru), `tests/test-regression-t157.js` (hapus baris `/capabilities`).
- **Langkah Kerja:**
  1. Buat suite Playwright `tests/test-entity-seo-e2e.js` yang memverifikasi:
     - Form Add/Edit Produk & Add/Edit Artikel: 2 kolom desktop (`1440px`) -> 1 kolom (`<= 1024px`, `768px`, `375px`, `320px`), 0 horizontal overflow, counter `70`/`160` + kelas warn/over, blokir submit saat melebihi batas, toggle `ID`/`EN` pada Live Preview SERP & OG Card, sinkronisasi fallback dinamis real-time dari konten form (Keputusan 2a), pilih & hapus `Gambar OG` via Universal Media Picker tanpa bentrok dengan Thumbnail Utama / Galeri / Cover Image, simpan -> buka ulang halaman edit -> nilai `meta_description_*` & `og_image` ter-populate penuh (verifikasi Bug A1 tuntas), lalu cek HTML publik `/products/:slug` & `/news/:slug` (ID & EN) menampilkan custom `<title>` persis apa adanya (fallback `Nama/Judul | PT Euodoo Plastic`, Keputusan 1a), `<meta name="description">`, dan `og:image` absolut yang sesuai.
     - `/admin/seo-settings`: tepat 5 tab (tanpa Capabilities), simpan & preview tetap normal.
     - `/admin/home-content` (tab Global CTA): tepat 8 halaman (tanpa Capabilities).
     - `/sitemap.xml`: 0 entri `/capabilities` maupun `/en/capabilities`.
     - `/capabilities`, `/en/capabilities`, `/admin/capabilities`: semuanya mengembalikan HTTP 404 (Keputusan 3a); sidebar admin bebas menu Capabilities; 0 console error pada seluruh rute.
  2. Jalankan gerbang kualitas penuh (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, `npm test`, dan `node tests/test-entity-seo-e2e.js`).
- **Kontrak Data Eksplisit:** 0 console error, 0 overflow pada `320px/375px/768px/1024px/1440px`, 100% pass pada seluruh quality gates.
- **Referensi Pola:** `tests/test-seo-meta-en-url-e2e.js`.
- **Batasan Negatif:** Dilarang meninggalkan data dummy produk/artikel di DB lokal setelah E2E selesai (wajib cleanup di blok `finally`).
- **Skill:** `browser-testing-with-devtools`, `antislop-human`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views && npm run lint:i18n && npm run test:seed && npm test && node tests/test-entity-seo-e2e.js`

---

## 6. Dampak Ukuran Modul Spesifikasi

| Berkas Modul | Ukuran Saat Ini | Estimasi Pasca Merge | Batas | Status & Rekomendasi |
| :--- | :---: | :---: | :---: | :--- |
| `.agents/INDEX.md` | 55 baris | 54 baris | `<= 60` baris | **AMAN** (turun 1 baris setelah hapus Capabilities). |
| `.agents/prd/seo-security.md` | 7.25 KB (67 baris) | ~7.9 KB | ~8 KB | **AMAN (ketat):** jaga FR-45 ringkas <= 8 baris; jika lewat 8.2 KB, pecah FR-43..45 ke `prd/seo-settings.md`. |
| `.agents/tech/seo-security.md` | 7.18 KB (60 baris) | ~7.1 KB | ~8 KB | **AMAN** (hapus capabilities mengimbangi catatan entity SEO). |
| `.agents/tech/settings-seo.md` | 5.86 KB (45 baris) | ~7.3 KB | ~8 KB | **AMAN** (paling lega untuk menampung detail teknis panel SEO bersama). |
| `.agents/prd/admin-products-rfq.md` | 7.74 KB (61 baris) | ~7.95 KB | ~8 KB | **DEKAT BATAS:** hanya tambah 2 kalimat referensi silang ke `FR-45` (`prd/seo-security.md`). |
| `.agents/tech/admin-products-rfq.md` | 7.08 KB (36 baris) | ~7.3 KB | ~8 KB | **AMAN** (referensi silang ke `tech/settings-seo.md`). |
| `.agents/prd/news.md` | 7.67 KB (57 baris) | ~7.8 KB | ~8 KB | **DEKAT BATAS:** hanya tambah 1 baris referensi silang ke `FR-45`. |
| `.agents/tech/news.md` | 8.00 KB (80 baris) | ~8.05 KB | ~8 KB | **DI BATAS:** hanya tambah 1 kalimat ringkas; jika bertambah lagi di siklus depan, pecah §7-§9 ke `tech/news-listing.md`. |
| `.agents/tech/admin-cms.md` | 8.05 KB (81 baris) | ~8.03 KB | ~8 KB | **DI BATAS (menyusut sedikit):** hanya menghapus `capability`, tidak menambah isi. |
| `.agents/tech/media-library.md` | 7.28 KB (76 baris) | ~7.35 KB | ~8 KB | **AMAN.** |
| `.agents/tech/ci-cd-seeding.md` | 2.71 KB (16 baris) | ~2.85 KB | ~8 KB | **AMAN.** |
| `.agents/tech/admin-ui-css.md` | 7.88 KB (78 baris) | ~7.95 KB | ~8 KB | **DEKAT BATAS:** tambah 1 baris `seo-panel.css` & hapus `.adm-cap-*` secara ringkas. |
| `.agents/tech/public-ui-css.md` | 10.50 KB (68 baris) | ~10.45 KB | ~8 KB | **SUDAH >8 KB (historis):** perubahan ini justru mengecilkan file; usulkan pemecahan §5 (daftar 70 class mati) ke siklus housekeeping terpisah bila disentuh lagi. |

---

## 7. Rencana CLOSE

Setelah seluruh task `T-527` s/d `T-546` berstatus `[DONE]` dan seluruh quality gate hijau:
1. **Hapus penanda `[PENDING T-xxx]`** dan **perbarui tanggal verifikasi (`2026-12-09` atau tanggal aktual close)** pada modul:
   - `.agents/prd/seo-security.md`, `.agents/tech/seo-security.md`, `.agents/tech/settings-seo.md`
   - `.agents/prd/admin-products-rfq.md`, `.agents/tech/admin-products-rfq.md`
   - `.agents/prd/news.md`, `.agents/tech/news.md`
   - `.agents/tech/admin-cms.md`, `.agents/tech/media-library.md`, `.agents/tech/ci-cd-seeding.md`
   - `.agents/tech/admin-ui-css.md`, `.agents/tech/public-ui-css.md`
   - `.agents/INDEX.md` (termasuk penghapusan baris `Manufacturing Capabilities`)
2. **Pindahkan file spek & proposal ke `.agents/archive/`:**
   - `.agents/prd/capabilities.md` -> `.agents/archive/prd-capabilities.md`
   - `.agents/tech/capabilities.md` -> `.agents/archive/tech-capabilities.md`
   - `changes/2026-12-09_entity-seo-preview-and-remove-capabilities.md` -> `.agents/archive/2026-12-09_entity-seo-preview-and-remove-capabilities.md`
3. **Pindahkan task `T-527`..`T-546`** dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md`.
4. **Draf 1 baris `.agents/CHANGELOG.md`:**
   `- 2026-12-09 | Panel SEO terpadu (OG Image, counter 70/160, Live Preview) + fix bug meta_description Produk & Artikel, serta penghapusan total modul Capabilities | T-527..T-546`
