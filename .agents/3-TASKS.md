# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 11 Task Open (`T-547` s/d `T-557`)
- **Total Task Selesai Terarsip:** 546 Task (`T-01` s/d `T-546`)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-558**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

> Referensi Proposal: [changes/2026-12-09_seo-content-analysis-fase-1.md](../changes/2026-12-09_seo-content-analysis-fase-1.md) | Spesifikasi: [prd/seo-analyzer.md](prd/seo-analyzer.md), [tech/seo-analyzer.md](tech/seo-analyzer.md), [tech/settings-seo.md](tech/settings-seo.md).

### [DONE] `T-547` `[Tier: Hydrogen Medium]` Instalasi Dependensi SEO, Verifikasi Kontrak ESM, & Perluasan Key + Resolver Default 5 Halaman
- **File Terdampak (4 file):** `package.json`, `utils/pageSeoMeta.js`, `utils/seoDefaultResolver.js` (baru), `services/settingSeoService.js`.
- **Langkah Implementasi:**
  1. Pasang `@power-seo/content-analysis`, `sastrawijs`, dan `cheerio` ke `dependencies` di `package.json`, lalu jalankan verifikasi `node -e` (ESM Node.js >=20) untuk memastikan nama ekspor, tanda tangan fungsi, dan kompatibilitas CJS/ESM kedua pustaka analisis.
  2. Tambahkan `SEO_FOCUS_KW_MAX_LEN = 100`, `SEO_SECONDARY_KW_MAX_LEN = 255`, `SEO_SECONDARY_KW_MAX_ITEMS = 5`, helper `normalizeFocusKeyphrase()` & `normalizeSecondaryKeywords()`, serta 4 key baru per slot (`focus_kw_id`, `focus_kw_en`, `secondary_kw_id`, `secondary_kw_en`) pada `utils/pageSeoMeta.js` (total 45 key).
  3. Buat `utils/seoDefaultResolver.js` dengan `resolveDefaultPageSeo(slot, lang, settings, locales)` dan `buildAllDefaultPageSeoMap(settings, locales)` yang 100% sinkron dengan `homeService`, `publicProductService`, `publicPageService`, `publicPostService`, `publicContactService`, dan `views/partials/head.ejs`.
  4. Perluas `services/settingSeoService.js` untuk memvalidasi & menyimpan 20 key baru via `SettingValidationError` dengan whitelist ketat 45 key.
- **Kontrak Data Eksplisit:**
  - Key baru `settings`: `seo_meta_<slot>_{focus_kw_id,focus_kw_en,secondary_kw_id,secondary_kw_en}` (`slot` in `home|products|about|news|contact`).
  - `normalizeSecondaryKeywords(raw)` -> `{ error: string|null, value: string, items: string[] }` (maks 5 frasa, maks 255 char, deduplikasi case-insensitive).
  - `resolveDefaultPageSeo()` -> `{ title, description, ogImage, path }`.
- **Referensi Pola:** `utils/pageSeoMeta.js` (`createSeoSlot`, `stripControlChars`) dan `services/settingSeoService.js` (`validateSeoTextField`).
- **Batasan Negatif:** Jangan mengubah `views/public/*` atau `views/partials/head.ejs`; jangan membuat migrasi DDL di task ini.
- **Skill Relevan:** `incremental-implementation`, `source-driven-development`.
- **Verifikasi Deterministik:** `npm run lint && node -e "import('./utils/pageSeoMeta.js').then((m) => console.log(m.SEO_PAGE_SLOTS.length, Object.keys(m.SEO_PAGE_SLOTS[0].keys).length))" && npm run test:seed`.

### [TODO] `T-548` `[Tier: Hydrogen Medium]` Migrasi DDL Kolom Keywords (`products` & `posts`) + Validasi & Persistensi Entitas
- **File Terdampak (4 file):** `database/migrations/028_add_seo_keywords_to_products_posts.sql` (baru), `utils/entitySeoHelper.js`, `models/productModel.js`, `models/postModel.js`.
- **Langkah Implementasi:**
  1. Buat migrasi idempoten `database/migrations/028_add_seo_keywords_to_products_posts.sql` untuk menambahkan 4 kolom nullable (`focus_keyphrase_id VARCHAR(100)`, `focus_keyphrase_en VARCHAR(100)`, `secondary_keywords_id VARCHAR(255)`, `secondary_keywords_en VARCHAR(255)`) pada tabel `products` dan `posts` (cek `INFORMATION_SCHEMA.COLUMNS` sebelum `ALTER TABLE`).
  2. Perluas `utils/entitySeoHelper.js` (`validateEntitySeoFields`, `resolveEntitySeoValues`, `pickPresentEntitySeoFields`) memakai `normalizeFocusKeyphrase` & `normalizeSecondaryKeywords` dari `utils/pageSeoMeta.js`.
  3. Perbarui query `INSERT` dan peta kolom `UPDATE` di `models/productModel.js` agar menyimpan `focus_keyphrase_id`, `focus_keyphrase_en`, `secondary_keywords_id`, `secondary_keywords_en`.
  4. Perbarui query `INSERT` dan peta kolom `UPDATE` di `models/postModel.js` agar menyimpan keempat kolom yang sama.
- **Kontrak Data Eksplisit:**
  - Kolom DB pada `products` & `posts`: `focus_keyphrase_id VARCHAR(100) NULL`, `focus_keyphrase_en VARCHAR(100) NULL`, `secondary_keywords_id VARCHAR(255) NULL`, `secondary_keywords_en VARCHAR(255) NULL`.
  - Field form/payload: `focus_keyphrase_id`, `focus_keyphrase_en`, `secondary_keywords_id`, `secondary_keywords_en`.
- **Referensi Pola:** `database/migrations/022_add_show_description_tab_to_products.sql`, `utils/entitySeoHelper.js`, `models/productModel.js`, `models/postModel.js`.
- **Batasan Negatif:** Dilarang mengekspor `users`/`inquiries`, dilarang menghapus kolom SEO eksisting, dan jangan menyentuh view EJS atau controller publik.
- **Skill Relevan:** `deprecation-and-migration`, `incremental-implementation`.
- **Verifikasi Deterministik:** `npm run lint && npm run migrate && npm run test:seed`.

### [TODO] `T-549` `[Tier: Argon Medium]` Layanan Ekstraksi & Parsing HTML Konten (Internal SSR 5 Halaman + Parser Entitas `cheerio`)
- **File Terdampak (2 file):** `services/seoPageContentService.js` (baru), `tests/test-seo-page-content.js` (baru).
- **Langkah Implementasi:**
  1. Buat `services/seoPageContentService.js` dengan fungsi `extractStaticPageContent(slot, lang, deps)` untuk 5 slot whitelist (`home|products|about|news|contact`) menggunakan Internal SSR (`ejs.renderFile` + 5 loader data publik, 0 HTTP loopback/SSRF) + cache memori TTL `60000ms` (maks 10 entri) + `clearSeoPageContentCache()`.
  2. Buat helper bersama `parseHtmlForSeo(rawHtml, options)` memakai `cheerio`: ambil lingkup `<main>` (jika halaman penuh) atau fragmen body (jika entitas), hapus `<header>`, `<nav>`, `<footer>`, `<script>`, `<style>`, `<noscript>`, lalu ekstrak `h1`, `h2h3`, `firstParagraph`, `bodyText`, `wordCount`, `images` (`{ src, alt }`), dan `cleanHtml`.
  3. Tambahkan fungsi `extractEntityFormContent({ heading, shortDescription, rawHtml, coverImage, coverAlt })` (batas `rawHtml <= 200KB`) yang memakai `parseHtmlForSeo` serta menyuntikkan `heading` sebagai `h1` efektif bila body tidak memiliki `<h1>`.
  4. Tulis unit test `tests/test-seo-page-content.js` yang menguji noise stripping, ekstraksi `h1`/`h2`/`h3`/`alt`/paragraf pembuka, penolakan slot ilegal (termasuk `capabilities`), TTL cache, dan ekstraksi konten entitas form/TinyMCE.
- **Kontrak Data Eksplisit:**
  - Output seragam: `{ htmlContent, h1: string[], h2h3: string[], firstParagraph: string, bodyText: string, wordCount: number, images: Array<{ src: string, alt: string }>, cachedAt: number|null, degraded: boolean }`.
- **Referensi Pola:** `services/homeService.js` (`getHomePageData`) dan `middleware/settingsMiddleware.js` (pola cache TTL).
- **Batasan Negatif:** 0 HTTP request keluar/loopback, 0 eksekusi script HTML, jangan mengubah template/controller publik.
- **Skill Relevan:** `test-driven-development`, `security-and-hardening`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-seo-page-content.js`.

### [TODO] `T-550` `[Tier: Argon Medium]` Mesin Analisis Konten SEO (`@power-seo/content-analysis` + Stemmer `sastrawijs` + Secondary Keywords)
- **File Terdampak (3 file):** `utils/indonesianStemmer.js` (baru), `services/seoContentAnalyzerService.js` (baru), `tests/test-seo-content-analyzer.js` (baru).
- **Langkah Implementasi:**
  1. Buat `utils/indonesianStemmer.js` membungkus `sastrawijs` (kompatibel Node.js >=20 ESM via `createRequire` jika CJS) dengan cache kata in-memory (maks 2000 entri) dan fungsi `stemIndonesianText(text)` serta `stemIndonesianPhrase(phrase)`.
  2. Buat `services/seoContentAnalyzerService.js` yang mengorkestrasi: (a) resolusi metadata efektif (mengisi fallback bawaan sistem saat custom title/desc kosong), (b) pengambilan konten via `seoPageContentService` (`page` vs `product`/`post`), dan (c) eksekusi `@power-seo/content-analysis` sesuai kontrak terverifikasi di `T-547`.
  3. Untuk `lang === 'id'`, terapkan normalisasi stemming `sastrawijs` saat mencocokkan kata kunci pada judul, deskripsi, H1, subjudul H2/H3, paragraf pembuka, kepadatan teks, dan `alt` gambar.
  4. Tambahkan evaluasi terstruktur untuk `Secondary Keywords` (maks 5 frasa), estimasi lebar piksel judul (`maxRecommendedPx: 580`), dan indikator `usingDefaultTitle`/`usingDefaultDescription`.
  5. Tulis unit test `tests/test-seo-content-analyzer.js` (ID berimbuhan, EN, secondary keywords, bawaan sistem kosong, konten entitas, skor `0-100` & grade `poor|ok|good`).
- **Kontrak Data Eksplisit:**
  - Output JSON: `{ score: 0..100, grade: 'poor'|'ok'|'good', lang: 'id'|'en', effectiveMeta: { title, description, usingDefaultTitle, usingDefaultDescription }, titlePixelEstimate: { px: number, maxRecommendedPx: 580, isWarning: boolean }, checks: Array<{ id: string, status: 'good'|'ok'|'poor', labelKey: string, detail: string }>, summary: { good: number, ok: number, poor: number }, degraded: boolean }`.
- **Referensi Pola:** `services/settingSeoService.js` (dependency injection `deps = {}`).
- **Batasan Negatif:** 0 HTML mentah pada string `detail` (teks polos CSP-safe); file `<= 300` baris, fungsi `<= 40` baris.
- **Skill Relevan:** `test-driven-development`, `api-and-interface-design`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-seo-content-analyzer.js`.

### [TODO] `T-551` `[Tier: Hydrogen Medium]` Layanan Cannibalization Guard Lintas Entitas & Endpoint API Admin Terpadu
- **File Terdampak (4 file):** `services/seoCannibalizationService.js` (baru), `controllers/admin/seoAnalyzerController.js` (baru), `controllers/admin/seoSettingsController.js`, `routes/adminRoutes.js`.
- **Langkah Implementasi:**
  1. Buat `services/seoCannibalizationService.js` untuk memeriksa kesamaan persis (*case-insensitive* + `trim()`) pada `title` efektif dan `focusKeyphrase` pada bahasa yang sama lintas: 5 halaman statis (`settings`), `products (WHERE is_active = 1)`, dan `posts (WHERE status = 'published')`, mengecualikan item sendiri (`sourceType` + `slot`/`entityId`) serta memfilter `adminEditUrl` sesuai peran user.
  2. Buat `controllers/admin/seoAnalyzerController.js` dengan handler `analyze` (`POST /admin/seo-analyzer/analyze`) dan `checkDuplicate` (`POST /admin/seo-analyzer/check-duplicate`), lengkap dengan validasi whitelist `sourceType` (`page|product|post`), `lang` (`id|en`), batas `rawHtml <= 200KB`, dan RBAC per `sourceType` (`page`: `superadmin`; `product`: `superadmin|admin`; `post`: `superadmin|admin|editor`).
  3. Perbarui `controllers/admin/seoSettingsController.js` (`index`) agar meneruskan `defaultPageSeoMap`, `SEO_FOCUS_KW_MAX_LEN`, `SEO_SECONDARY_KW_MAX_LEN`, dan `SEO_SECONDARY_KW_MAX_ITEMS` ke view.
  4. Daftarkan `POST /seo-analyzer/analyze` dan `POST /seo-analyzer/check-duplicate` di `routes/adminRoutes.js` dengan `requireAuth`, `roleMiddleware(['superadmin', 'admin', 'editor'])`, dan CSRF global (mewarisi `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`).
- **Kontrak Data Eksplisit:**
  - `POST /admin/seo-analyzer/analyze` -> Request `{ sourceType: 'page'|'product'|'post', slot?, entityId?, lang: 'id'|'en', title, description, focusKeyphrase, secondaryKeywords, ogImage?, heading?, shortDescription?, rawHtml?, coverImage? }` -> `200` `{ success: true, data: <AnalysisResult> }` | `400/403/500` `{ success: false, error: string }`.
  - `POST /admin/seo-analyzer/check-duplicate` -> Request `{ sourceType, slot?, entityId?, lang, title, focusKeyphrase, draftPages? }` -> `200` `{ success: true, data: { hasConflict: boolean, conflicts: Array<{ sourceType, label, publicPath, adminEditUrl: string|null, matchedField: 'title'|'focusKeyphrase' }> } }`.
- **Referensi Pola:** `controllers/admin/seoSettingsController.js` dan `routes/adminRoutes.js` baris `80-132`.
- **Batasan Negatif:** Jangan melemahkan CSRF/RBAC, jangan mengekspos data `users`/`inquiries`/produk nonaktif/artikel draft sensitif.
- **Skill Relevan:** `security-and-hardening`, `api-and-interface-design`.
- **Verifikasi Deterministik:** `npm run lint && node -e "import('./controllers/admin/seoAnalyzerController.js').then(() => console.log('ok'))"`.

### [TODO] `T-552` `[Tier: Hydrogen Medium]` Template EJS `/admin/seo-settings` (Keywords, Kartu Skor, Default Preview) & Kunci i18n
- **File Terdampak (4 file):** `views/admin/seo-settings/partials/seo-pages-card.ejs`, `views/admin/seo-settings/partials/seo-live-preview.ejs`, `locales/id.json`, `locales/en.json`.
- **Langkah Implementasi:**
  1. Pada `seo-pages-card.ejs`, tambahkan input `Focus Keyphrase (ID/EN)` (`maxlength="100"`) dan `Secondary Keywords (ID/EN)` (`maxlength="255"`, helper maks 5 frasa dipisah koma), hint lebar piksel SERP (`.stg-seo-audit-px`) pada Judul SEO (ID & EN) tanpa mengubah counter `0 / 70` & `0 / 160`, serta kontainer alert duplikasi `.stg-seo-audit-dup-alert` (`aria-live="polite"`).
  2. Pada `seo-live-preview.ejs`, ganti fallback global dengan `defaultPageSeoMap[page.slot]` pada `data-default-title-id/en` dan `data-default-desc-id/en`, serta tambahkan `data-seo-source-type="page"`.
  3. Tambahkan blok **Analisis Konten SEO** (`.stg-seo-audit-card`) di bawah kartu OG dalam `seo-live-preview.ejs`: header skor `0-100` + badge status (ikon + teks), progress meter, state Loading/Empty/Error eksplisit + tombol muat ulang, dan `<ul class="stg-seo-audit-list" aria-live="polite">`.
  4. Tambahkan seluruh teks UI analyzer & checklist secara simetris pada namespace `admin_seo_analyzer` di `locales/id.json` dan `locales/en.json`.
- **Kontrak Data Eksplisit:**
  - Atribut DOM: `data-seo-field="focus_kw_id|focus_kw_en|secondary_kw_id|secondary_kw_en"`, `data-seo-px-target`, `data-seo-audit-root`, `data-seo-audit-score`, `data-seo-audit-grade`, `data-seo-audit-meter`, `data-seo-audit-list`, `data-seo-audit-state`, `data-seo-dup-box`.
- **Referensi Pola:** `views/admin/seo-settings/partials/seo-pages-card.ejs` dan `views/admin/seo-settings/partials/seo-live-preview.ejs`.
- **Batasan Negatif:** 0 inline style, 0 inline event handler, 0 komentar HTML, seluruh output di-escape `<%= ... %>`.
- **Skill Relevan:** `frontend-ui-engineering`, `antislop-human`.
- **Verifikasi Deterministik:** `npm run lint:views && npm run lint:i18n`.

### [TODO] `T-553` `[Tier: Hydrogen Medium]` Template EJS Panel SEO Produk & Artikel (Keywords, Kartu Skor, Sumber Konten Form/TinyMCE)
- **File Terdampak (4 file):** `views/partials/admin-seo-panel.ejs`, `views/admin/products/partials/seo.ejs`, `views/admin/posts/create.ejs`, `views/admin/posts/edit.ejs`.
- **Langkah Implementasi:**
  1. Perluas `views/partials/admin-seo-panel.ejs` agar memiliki input `focus_keyphrase_id`, `focus_keyphrase_en` (`maxlength="100"`), `secondary_keywords_id`, `secondary_keywords_en` (`maxlength="255"`), hint lebar piksel SERP pada `meta_title_id/en`, slot alert duplikasi `.stg-seo-audit-dup-alert`, serta kartu **Analisis Konten SEO** (`.stg-seo-audit-card`) tepat di bawah kartu OG pada kolom kanan.
  2. Tambahkan atribut konfigurasi analyzer pada `aside.stg-seo-preview-panel`: `data-seo-source-type`, `data-seo-entity-id`, `data-source-content-id`, `data-source-content-en`.
  3. Perbarui `views/admin/products/partials/seo.ejs` untuk meneruskan `sourceType: 'product'`, `entityId: p.id || ''`, dan `sources.contentId: '#description_id'`, `sources.contentEn: '#description_en'`.
  4. Perbarui `views/admin/posts/create.ejs` dan `views/admin/posts/edit.ejs` untuk meneruskan `sourceType: 'post'`, `entityId: post.id || ''`, dan `sources.contentId: '#content_id'`, `sources.contentEn: '#content_en'`.
- **Kontrak Data Eksplisit:**
  - Input name entitas: `focus_keyphrase_id`, `focus_keyphrase_en`, `secondary_keywords_id`, `secondary_keywords_en`.
  - Atribut DOM sumber konten: `data-source-content-id`, `data-source-content-en`, `data-seo-source-type="product|post"`, `data-seo-entity-id`.
- **Referensi Pola:** `views/partials/admin-seo-panel.ejs` dan `views/admin/products/partials/seo.ejs`.
- **Batasan Negatif:** 0 inline style/handler, 0 komentar HTML, jangan mengubah field non-SEO pada form Produk/Artikel, pertahankan `ogInputId` dan Media Picker tetap terisolasi.
- **Skill Relevan:** `frontend-ui-engineering`, `antislop-human`.
- **Verifikasi Deterministik:** `npm run lint:views && npm run lint:i18n`.

### [TODO] `T-554` `[Tier: Argon Medium]` JS Klien Inti: Lebar Piksel SERP (`~580px`), Engine Live Analysis, Toggle ID/EN, & Cannibalization Guard
- **File Terdampak (2 file):** `public/js/admin-seo-preview.js`, `public/js/admin-seo-analyzer.js` (baru).
- **Langkah Implementasi:**
  1. Perluas `public/js/admin-seo-preview.js` dengan `estimateSerpTitlePixels(text)` (Canvas `20px Arial, sans-serif` + fallback deterministik), `updateTitlePixelWarning(field, effectiveTitle)` (status kuning `.stg-seo-audit-px--warn` saat `> 580px`, counter `0 / 70` tetap utuh), `resolveEffectivePreviewMeta(panel, inputs, lang)`, serta `CustomEvent('seo-preview:lang-change')` saat toggle `ID`/`EN` diklik.
  2. Tambahkan validasi klien untuk `focus_kw` (`<= 100` char) dan `secondary_kw` (maks 5 frasa & `<= 255` char) di `validateSeoFields()`.
  3. Buat `public/js/admin-seo-analyzer.js` (0 `innerHTML`, 100% `document.createElement` + `textContent`):
     - Debounced `450ms` + `AbortController` memanggil `POST /admin/seo-analyzer/analyze` (header `X-CSRF-Token`) untuk mode `page`, `product`, maupun `post`.
     - Merender skor `0-100`, badge grade, progress bar, checklist lampu hijau/kuning/merah dengan ikon SVG semantik + label teks, serta 3 state UI (Empty/Idle, Loading, Error + tombol coba lagi).
     - Debounced `500ms` memanggil `POST /admin/seo-analyzer/check-duplicate` dan merender banner konflik inline + helper `confirmSaveWithDuplicates(form, checkFn)` memakai SweetAlert2 ("Tetap Simpan / Perbaiki").
- **Kontrak Data Eksplisit:**
  - Ambang piksel SERP: `SERP_TITLE_WARN_PX = 580`.
  - CSRF header: `X-CSRF-Token` (dibaca dari `<input name="_csrf">` atau `<meta name="csrf-token">`).
  - Export modul `admin-seo-analyzer.js`: `initSeoAnalyzer(options)`, `triggerSlotAnalysis(panel)`, `checkFormDuplicatesBeforeSubmit(panels)`.
- **Referensi Pola:** `public/js/admin-seo-preview.js` dan `public/js/admin.js` (`X-CSRF-Token`, `window.showAdminAlert`).
- **Batasan Negatif:** 0 `innerHTML`/`outerHTML`/`insertAdjacentHTML`, 0 `eval`, kompatibel penuh CSP dan modul ESM browser.
- **Skill Relevan:** `frontend-ui-engineering`, `security-and-hardening`.
- **Verifikasi Deterministik:** `npm run lint`.

### [TODO] `T-555` `[Tier: Hydrogen Medium]` Integrasi JS Klien pada `/admin/seo-settings` & Form Produk/Artikel (TinyMCE + Konfirmasi Simpan)
- **File Terdampak (2 file):** `public/js/admin-seo-settings.js`, `public/js/admin-entity-seo.js`.
- **Langkah Implementasi:**
  1. Perbarui `public/js/admin-seo-settings.js` untuk menginisialisasi `initSeoAnalyzer()` pada 5 tab halaman statis, memicu analisis otomatis saat tab berganti atau toggle `ID`/`EN` berubah, memperbarui dot `.stg-seo-tab-dot.is-set` termasuk field keywords baru, serta menjalankan konfirmasi SweetAlert2 non-blocking saat submit bila terdeteksi konflik duplikasi.
  2. Perbarui `public/js/admin-entity-seo.js` untuk menginisialisasi `initSeoAnalyzer()` pada panel Produk & Artikel, membaca konten live dari textarea dan instance `window.tinymce?.get(id)?.getContent()` (mendengarkan event TinyMCE `input`/`change`/`keyup` secara debounced tanpa memblokir ketikan), serta menjalankan konfirmasi SweetAlert2 non-blocking saat submit bila ada konflik duplikasi.
  3. Pastikan ketika user memilih "Tetap Simpan" pada dialog konfirmasi, form dikirim satu kali tanpa loop konfirmasi berulang.
- **Kontrak Data Eksplisit:**
  - Flag bypass sekali pakai di submit handler: `form.dataset.seoDupConfirmed = '1'`.
  - Reader konten entitas: `window.tinymce?.get(editorId)?.getContent() ?? textareaEl.value`.
- **Referensi Pola:** `public/js/admin-seo-settings.js` dan `public/js/admin-entity-seo.js`.
- **Batasan Negatif:** Jangan merusak Media Picker OG atau validasi form existing di `admin-form-validation.js`; 0 `innerHTML`.
- **Skill Relevan:** `frontend-ui-engineering`, `incremental-implementation`.
- **Verifikasi Deterministik:** `npm run lint`.

### [TODO] `T-556` `[Tier: Hydrogen Medium]` Styling CSS Terisolasi `.stg-seo-audit-*` Berbasis Token, WCAG AA, & Responsif Mobile
- **File Terdampak (1 file):** `public/css/admin/seo-panel.css`.
- **Langkah Implementasi:**
  1. Tambahkan blok terisolasi `.stg-seo-audit-*` pada `public/css/admin/seo-panel.css` untuk kartu skor SEO, badge `0-100`, progress meter, daftar checklist lampu merah/kuning/hijau, hint lebar piksel SERP (`.stg-seo-audit-px*`), state loading/empty/error, dan banner konflik duplikasi.
  2. Gunakan 100% token dari `public/css/admin/tokens.css` (0 kode hex): merah (`--st-ditolak-*`, `--danger-solid`), kuning (`--st-baru-*`, `--warning-text-strong`), hijau (`--st-selesai-*`, `--emerald-*`, `--primary`), netral (`--bg-surface`, `--bg-subtle`, `--border-main`, `--text-*`).
  3. Pastikan kontras teks WCAG AA (>= 4.5:1), setiap lampu status disertai ikon + teks label, tombol interaktif memiliki `cursor: pointer` + `:focus-visible` (`--border-focus`/`--focus-ring`), target sentuh `>= 44px` di `<= 768px`, 0 overflow pada `320px-1440px`, dan nonaktifkan animasi di `@media (prefers-reduced-motion: reduce)`.
- **Kontrak Data Eksplisit:**
  - Prefix class baru: `.stg-seo-audit-card`, `.stg-seo-audit-head`, `.stg-seo-audit-score`, `.stg-seo-audit-meter`, `.stg-seo-audit-list`, `.stg-seo-audit-item`, `.stg-seo-audit-item--good|--ok|--poor`, `.stg-seo-audit-px`, `.stg-seo-audit-px--warn`, `.stg-seo-audit-dup-alert`, `.stg-seo-audit-state`.
- **Referensi Pola:** `public/css/admin/seo-panel.css` dan `public/css/admin/tokens.css`.
- **Batasan Negatif:** 0 kode hex, jangan ubah aturan selector `.stg-seo-*` eksisting yang dapat memicu regresi layout, jangan sentuh CSS publik.
- **Skill Relevan:** `antislop-ui`, `antislop-layoutmobile`.
- **Verifikasi Deterministik:** `npm run lint && node -e "const fs=require('fs');const c=fs.readFileSync('public/css/admin/seo-panel.css','utf8');if(/#[0-9a-f]{3,8}/i.test(c))process.exit(1);console.log('0 hex ok')"`.

### [TODO] `T-557` `[Tier: Argon Medium]` Pengujian Integrasi API, Persistensi Entitas, & E2E Playwright Multi-Viewport (`320px-1440px`)
- **File Terdampak (2 file):** `tests/test-seo-analyzer-api.js` (baru), `tests/e2e/seo-content-analysis.spec.js` (baru).
- **Langkah Implementasi:**
  1. Tulis `tests/test-seo-analyzer-api.js`: uji validasi 45 key di `settingSeoService`, validasi/persistensi 4 kolom baru `entitySeoHelper` + `productModel`/`postModel`, proteksi RBAC per `sourceType` (`superadmin`/`admin`/`editor`), CSRF, `X-Robots-Tag`, serta deteksi cannibalization lintas 5 halaman + produk + artikel.
  2. Tulis `tests/e2e/seo-content-analysis.spec.js` pada viewport `320px`, `768px`, `1024px`, dan `1440px` mencakup `/admin/seo-settings` (5 tab, tanpa `Capabilities`), form Produk (`/admin/products/create` & edit), serta form Artikel (`/admin/posts/create` & edit):
     - Input & simpan Focus Keyphrase + Secondary Keywords (ID & EN).
     - Preview & skor otomatis "Bawaan sistem" saat field dikosongkan.
     - Peringatan kuning lebar piksel SERP (`> 580px`) & counter `0 / 70` tetap utuh.
     - Toggle `ID`/`EN` menyinkronkan pratinjau sekaligus skor & checklist analisis.
     - Peringatan duplikasi inline + modal SweetAlert2 ("Perbaiki" / "Tetap Simpan").
     - Media Picker OG tetap berfungsi, 0 horizontal overflow, target sentuh `>= 44px` di mobile, dan 0 console/page error.
  3. Jalankan seluruh gerbang kualitas (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, seluruh `node --test` baru, dan Playwright).
- **Kontrak Data Eksplisit:**
  - Data uji sementara wajib dibersihkan ulang (cleanup/mock) agar database lokal tetap bersih.
- **Referensi Pola:** `tests/test-modul13-seo-audit.js` dan `tests/test-admin-http.js`.
- **Batasan Negatif:** Dilarang men-skip/melemahkan test eksisting, dilarang meninggalkan record dummy di DB.
- **Skill Relevan:** `test-driven-development`, `browser-testing-with-devtools`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views && npm run lint:i18n && node --test tests/test-seo-page-content.js tests/test-seo-content-analyzer.js tests/test-seo-analyzer-api.js && npx playwright test tests/e2e/seo-content-analysis.spec.js`.
