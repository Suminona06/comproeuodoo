# Proposal Perubahan: SEO Content Analysis Engine Fase 1

Status: READY FOR FINAL APPROVAL (TAHAP 2: APPROVE) | Tanggal: 2026-12-09 | Penulis: Planner / Architect

---

## 1. Konteks

Panel `/admin/seo-settings` dan komponen SEO Produk/Artikel (`views/partials/admin-seo-panel.ejs`) saat ini baru menyediakan input Meta Title (`<= 70`), Meta Description (`<= 160`), OG Image, dan pratinjau SERP/OG tanpa evaluasi kualitas konten.
Fase 1 menambahkan mesin analisis SEO berbasis `@power-seo/content-analysis` dan stemmer Bahasa Indonesia `sastrawijs` pada 5 halaman statis sekaligus form Produk & Artikel, pembaca HTML halaman asli (Internal SSR + `cheerio`), peringatan lebar piksel SERP (`~580px`), deteksi duplikasi metadata lintas seluruh halaman publik, serta pratinjau/skor otomatis untuk nilai bawaan sistem.
Seluruh tampilan dan layout halaman publik dibekukan; backend hanya membaca/merender konten halaman secara internal untuk kebutuhan audit SEO di area admin.

---

## 2. Keputusan Terkunci (Dikonfirmasi Azis: `1b, 2a, 3a, 4a, 5a, 6a, 7a`)

| # | Topik Keputusan | Pilihan Final | Dampak Implementasi |
| :--- | :--- | :--- | :--- |
| 1 | **Cakupan Entitas Fase 1** | **1b: 5 Halaman Statis + Produk & Artikel sekaligus** | 20 key baru pada tabel `settings` (total 45 key) + migrasi DDL `028_add_seo_keywords_to_products_posts.sql` untuk 4 kolom baru di `products` & `posts`; konten Produk/Artikel dibaca live dari form/TinyMCE. |
| 2 | **Pengambilan HTML 5 Halaman Statis** | **2a: Internal SSR Render + `cheerio` + Cache 60 dtk** | Memanggil service data publik + `ejs.renderFile` di dalam proses Node (0 HTTP loopback, 0 SSRF), strip navbar/footer, cache memori TTL 60 dtk (maks 10 entri). |
| 3 | **Perilaku Cannibalization saat Simpan** | **3a: Peringatan Non-Blocking + Konfirmasi** | Peringatan inline + dialog konfirmasi SweetAlert2 ("Tetap Simpan / Perbaiki") saat tombol Simpan diklik bila terdeteksi konflik. |
| 4 | **Cakupan Perbandingan Cannibalization** | **4a: Lintas semua halaman publik** | Membandingkan Meta Title & Focus Keyphrase (case-insensitive & trimmed, bahasa sama) terhadap 5 halaman statis + semua `products` aktif (`is_active = 1`) + semua `posts` published (`status = 'published'`). |
| 5 | **Format Default "Bawaan Sistem"** | **5a: Pola eksisting (`\| PT Euodoo Plastic`)** | Sinkron 100% dengan output `seoMiddleware` + `head.ejs` + 5 controller publik tanpa mengubah tampilan publik. |
| 6 | **Batasan Secondary & Focus Keywords** | **6a: Secondary maks 5 frasa (`<= 255` char), Focus `<= 100` char** | Sanitasi HTML/kontrol, split koma, trim, deduplikasi case-insensitive, validasi klien & server. |
| 7 | **Status `Capabilities`** | **7a: Tepat 5 halaman statis aktif** | `Homepage`, `Products`, `About Us`, `News`, `Contact` (`Capabilities` tetap dihapus permanen sesuai `FR-43`). |

---

## 3. Delta Spesifikasi per Modul

### 3.1 PRD: Sub-Modul Baru `prd/seo-analyzer.md` (Tautan dari `prd/seo-security.md`)

- **Kondisi Lama (`prd/seo-security.md` FR-43 & FR-45):**
  - `/admin/seo-settings` mengelola 25 key (5 slot x 5 key) dan form Produk/Artikel (`views/partials/admin-seo-panel.ejs`) mengelola 5 kolom (`meta_title_id/en`, `meta_description_id/en`, `og_image`) tanpa target kata kunci, skor konten, peringatan lebar piksel SERP, maupun pengecekan duplikasi.
  - Pratinjau Langsung pada `/admin/seo-settings` saat field kosong memakai teks fallback global yang sama untuk semua 5 tab, belum menyuntikkan pola judul bawaan aktual per halaman.
- **Kondisi Baru (`prd/seo-analyzer.md`, melanjutkan `FR-45` -> `FR-46` s/d `FR-48`):**
  - **`FR-46`: Focus Keyphrase, Secondary Keywords, Live SEO Score (0-100), & Pembaca Konten Halaman/Entitas:**
    - Menambahkan input `Focus Keyphrase (ID)` (`<= 100` char), `Focus Keyphrase (EN)` (`<= 100` char), `Secondary Keywords (ID)` (dipisah koma, maks 5 frasa / `<= 255` char), dan `Secondary Keywords (EN)` pada **5 halaman statis (`/admin/seo-settings`)** serta **form Produk & Artikel (`views/partials/admin-seo-panel.ejs`)**.
    - Menampilkan kartu **Skor SEO (0-100)** dan checklist indikator berkode lampu (**Merah / Perlu Perbaikan**, **Kuning / Cukup**, **Hijau / Baik**) tepat di bawah kartu **Pratinjau Langsung** di kolom kanan panel SEO.
    - Analisis dijalankan di backend dengan `@power-seo/content-analysis` + stemming Bahasa Indonesia (`sastrawijs`) untuk bahasa `ID`, aturan Bahasa Inggris standar untuk `EN`, serta evaluasi keberadaan `Secondary Keywords`.
    - Untuk 5 halaman statis, backend mengekstrak HTML aktual via Internal SSR Render + `cheerio` (`<h1>`, `<h2>`/`<h3>`, paragraf pembuka, body konten bebas navbar/footer, atribut `alt` gambar). Untuk Produk & Artikel, backend mem-parse HTML/konten yang dikirim langsung dari field form (Nama/Judul sebagai H1 efektif, Deskripsi Singkat, Deskripsi Lengkap / isi TinyMCE, serta gambar utama/cover).
    - Pergantian toggle bahasa `ID`/`EN` pada Pratinjau Langsung otomatis menyinkronkan pratinjau sekaligus skor & checklist bahasa aktif.
  - **`FR-47`: Peringatan Lebar Piksel SERP (`~580px`) & Preview/Skor Otomatis "Bawaan Sistem":**
    - Mempertahankan batas karakter existing (`0 / 70` Judul SEO, `0 / 160` Deskripsi SEO) dan validasi maksimalnya.
    - Mengestimasi lebar piksel Judul SEO secara live; bila melewati `~580px`, indikator berubah kuning peringatan (token CSS) lengkap dengan hint lebar piksel agar admin mengetahui risiko pemotongan `...` di SERP Google (non-blocking selama `<= 70` char).
    - Jika kolom Judul SEO atau Deskripsi SEO kosong (*Bawaan sistem*), sistem menyuntikkan metadata default aktual per halaman/entitas (`[Nama Halaman] | PT Euodoo Plastic`, Homepage `PT Euodoo Plastic | [Suffix]`, Produk/Artikel `[Nama/Judul] | PT Euodoo Plastic`) ke Pratinjau Langsung dan ke mesin analisis SEO.
  - **`FR-48`: Deteksi Duplikasi Metadata (*Cannibalization Guard* Lintas Semua Halaman Publik):**
    - Menjalankan pengecekan ringan ke DB (debounced saat mengetik dan diverifikasi ulang saat klik Simpan) untuk mendeteksi kesamaan persis (*case-insensitive* & *trimmed*) pada **Judul SEO** atau **Focus Keyphrase** pada bahasa yang sama lintas 5 halaman statis, seluruh `products` aktif, dan seluruh `posts` published.
    - Menampilkan nama halaman & tautan edit admin yang bentrok (tautan edit hanya ditampilkan bila peran user berhak mengakses modul terkait; tidak membocorkan data sensitif).
    - Saat klik Simpan dan masih terdapat konflik, menampilkan dialog konfirmasi SweetAlert2 non-blocking ("Tetap Simpan / Perbaiki").

### 3.2 Tech Spec: Sub-Modul Baru `tech/seo-analyzer.md` & Pembaruan `tech/settings-seo.md`

- **Kondisi Lama (`tech/settings-seo.md`, `utils/pageSeoMeta.js`, `utils/entitySeoHelper.js`):**
  - `SEO_PAGE_SLOTS` mendaftarkan 25 key; `entitySeoHelper.js` memvalidasi 5 kolom entitas.
  - Belum ada migrasi kolom kata kunci SEO pada `products`/`posts`, belum ada endpoint analisis konten/duplikasi, dan `seo-live-preview.ejs` memakai fallback judul global tunggal.
- **Kondisi Baru:**
  1. **Dependensi NPM Baru & Kompatibilitas ESM Node.js >=20 / cPanel Passenger:**
     - `@power-seo/content-analysis` (mesin scoring & checklist), `sastrawijs` (stemmer Bahasa Indonesia Nazief-Adriani), dan `cheerio` (HTML parser ringan). Ketiganya pure JS tanpa kompilasi native `node-gyp`.
     - **Verifikasi Kontrak ESM (`T-547`):** Karena ketiga paket belum terpasang saat Propose, `T-547` wajib menguji ekspor ESM/CJS dan skema argumen/return `@power-seo/content-analysis` serta `sastrawijs` (pakai adapter `createRequire(import.meta.url)` di `utils/indonesianStemmer.js` bila `sastrawijs` masih CJS) sebelum menulis service produksi.
  2. **Skema Penyimpanan & Migrasi DDL (`028`):**
     - **5 Halaman Statis (tabel `settings`):** +20 key baru (total 45 key di `SEO_PAGE_SLOTS`): `seo_meta_<slot>_focus_kw_id`, `seo_meta_<slot>_focus_kw_en`, `seo_meta_<slot>_secondary_kw_id`, `seo_meta_<slot>_secondary_kw_en`.
     - **Produk & Artikel (DDL baru `database/migrations/028_add_seo_keywords_to_products_posts.sql`):** migrasi idempoten menambah 4 kolom nullable pada `products` dan `posts`: `focus_keyphrase_id VARCHAR(100) NULL`, `focus_keyphrase_en VARCHAR(100) NULL`, `secondary_keywords_id VARCHAR(255) NULL`, `secondary_keywords_en VARCHAR(255) NULL`.
     - Sanitasi server-side (`utils/pageSeoMeta.js` & `utils/entitySeoHelper.js`): `stripHtmlTags()` + `stripControlChars()`, batas Focus Keyphrase `<= 100` char, normalisasi Secondary Keywords (split koma -> trim -> buang kosong -> deduplikasi case-insensitive -> maks `5` frasa & `<= 255` char).
  3. **Resolver Pola Default Aktual 5 Halaman (`utils/seoDefaultResolver.js`):**
     - Sinkron 100% dengan 5 service publik & `views/partials/head.ejs`:
       - `home` (`/`): `${companyName} | ${t('home.meta_title_suffix')}`
       - `products` (`/products`): `${t('products.catalog_title')} | ${companyName}`
       - `about` (`/about`): `${t('about.meta_title')} | ${companyName}`
       - `news` (`/news`): `${t('news.page_title')} | ${companyName}`
       - `contact` (`/contact`): `${t('contact.page_title')} | ${companyName}`
     - Deskripsi default: `settings.meta_description_<lang>` -> fallback resmi per bahasa.
  4. **Ekstraksi & Parsing Konten HTML (`services/seoPageContentService.js`):**
     - Mode `sourceType === 'page'`: Internal SSR Render (`ejs.renderFile` + 5 loader data publik, whitelist 5 slot, 0 SSRF/loopback) -> `cheerio` mengambil lingkup `<main>` (strip `<header>`, `<nav>`, `<footer>`, `<script>`, `<style>`, `<noscript>`) + cache memori TTL `60` detik (maks 10 entri `5 slot x 2 lang`).
     - Mode `sourceType === 'product' | 'post'`: parser `cheerio` langsung atas `rawHtml` dari form/TinyMCE (batas payload `<= 200KB`, strip `<script>`/`<style>`), menyuntikkan `heading` (Nama Produk / Judul Artikel) sebagai `<h1>` efektif bila body tidak memiliki `<h1>`, serta gambar utama/cover ke daftar `images`.
  5. **Mesin Analisis & Stemmer (`services/seoContentAnalyzerService.js`, `utils/indonesianStemmer.js`):**
     - Menjalankan `@power-seo/content-analysis` + stemming `sastrawijs` untuk `lang === 'id'` (dengan cache kata in-memory maks 2000 entri), ditambah pengecekan `Secondary Keywords`, estimasi lebar piksel judul (`> 580px`), serta evaluasi metadata bawaan sistem saat field SEO kosong.
  6. **Cannibalization Guard (`services/seoCannibalizationService.js`):**
     - Membandingkan `title` efektif & `focusKeyphrase` (`trim().toLowerCase()`) pada bahasa sama lintas `settings` (5 halaman statis), `products (WHERE is_active = 1)`, dan `posts (WHERE status = 'published')`, mengecualikan item yang sedang diedit (`sourceType` + `slot` atau `entityId`).
     - Memfilter `adminEditUrl` sesuai peran user (`superadmin`: semua, `admin`: product & post, `editor`: post saja) agar tautan konflik tidak mengarah ke 403.
  7. **Endpoint API Terpadu & Keamanan (`routes/adminRoutes.js`, `controllers/admin/seoAnalyzerController.js`):**
     - `POST /admin/seo-analyzer/analyze` dan `POST /admin/seo-analyzer/check-duplicate`:
       - Middleware rute: `requireAuth`, `roleMiddleware(['superadmin', 'admin', 'editor'])`, serta proteksi CSRF global (`X-CSRF-Token` / `_csrf`).
       - RBAC ketat per `sourceType` di controller: `'page'` khusus `superadmin`; `'product'` khusus `superadmin|admin`; `'post'` untuk `superadmin|admin|editor` (tolak `403` jika tidak berhak).
       - Mewarisi HTTP header `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` (`FR-35`).
  8. **UI/CSS/Aksesibilitas & Anti-Slop (ENERGY 1 / RHYTHM 1 / MOTION 1):**
     - Class baru terisolasi dengan prefix `.stg-seo-audit-*` di `public/css/admin/seo-panel.css` (tanpa merusak `.stg-seo-*` bersama).
     - Warna 100% token `public/css/admin/tokens.css` (0 hex baru): merah (`--st-ditolak-*`, `--danger-solid`), kuning (`--st-baru-*`, `--warning-text-strong`), hijau (`--st-selesai-*`, `--emerald-*`, `--primary`), netral (`--bg-surface`, `--bg-subtle`, `--border-main`, `--text-*`).
     - Tujuan tiap elemen (R-31): kartu skor 0-100 memberi umpan balik kualitas real-time di kolom pratinjau; ikon SVG + label teks status menjamin aksesibilitas buta warna; hint piksel mencegah pemotongan SERP; banner duplikasi menampilkan sumber bentrok secara langsung.
     - 3 state UI eksplisit (R-27): **Empty/Idle**, **Loading**, dan **Error** (dengan tombol coba lagi).
     - CSP-safe (0 `innerHTML`, 0 inline style/handler), `aria-live="polite"`, `:focus-visible` (`--border-focus`/`--focus-ring`), responsif `320px-1440px` (1 kolom `<= 1024px`, target sentuh `>= 44px` pada `<= 768px`, 0 overflow, `prefers-reduced-motion: reduce`), serta kunci i18n simetris pada `locales/id.json` & `locales/en.json`.

---

## 4. Rencana Task Final (Medium-Ready, `T-547` s/d `T-557`)

Setiap task dibatasi maksimal **1-4 file**, memiliki tag Tier eksplisit, daftar langkah bernomor, kontrak data eksplisit, referensi pola, batasan negatif, maks 2 skill, dan verifikasi deterministik.

### `T-547` `[Tier: Hydrogen Medium]` Instalasi Dependensi SEO, Verifikasi Kontrak ESM, & Perluasan Key + Resolver Default 5 Halaman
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

### `T-548` `[Tier: Hydrogen Medium]` Migrasi DDL Kolom Keywords (`products` & `posts`) + Validasi & Persistensi Entitas
- **File Terdampak (4 file):** `database/migrations/028_add_seo_keywords_to_products_posts.sql` (baru), `utils/entitySeoHelper.js`, `models/productModel.js`, `models/postModel.js`.
- **Langkah Implementasi:**
  1. Buat migrasi idempoten `database/migrations/028_add_seo_keywords_to_products_posts.sql` untuk menambahkan 4 kolom nullable (`focus_keyphrase_id VARCHAR(100)`, `focus_keyphrase_en VARCHAR(100)`, `secondary_keywords_id VARCHAR(255)`, `secondary_keywords_en VARCHAR(255)`) pada tabel `products` dan `posts` (cek `INFORMATION_SCHEMA.COLUMNS` sebelum `ALTER TABLE`).
  2. Perluas `utils/entitySeoHelper.js` (`validateEntitySeoFields`, `resolveEntitySeoValues`, `pickPresentEntitySeoFields`) memakai `normalizeFocusKeyphrase` & `normalizeSecondaryKeywords` dari `utils/pageSeoMeta.js`.
  3. Perbarui query `INSERT` dan peta kolom `UPDATE` di `models/productModel.js` agar menyimpan `focus_keyphrase_id`, `focus_keyphrase_en`, `secondary_keywords_id`, `secondary_keywords_en`.
  4. Perbarui query `INSERT` dan peta kolom `UPDATE` di `models/postModel.js` agar menyimpan keempat kolom yang sama.
- **Kontrak Data Eksplisit:**
  - Kolom DB pada `products` & `posts`: `focus_keyphrase_id VARCHAR(100) NULL`, `focus_keyphrase_en VARCHAR(100) NULL`, `secondary_keywords_id VARCHAR(255) NULL`, `secondary_keywords_en VARCHAR(255) NULL`.
  - Field form/payload: `focus_keyphrase_id`, `focus_keyphrase_en`, `secondary_keywords_id`, `secondary_keywords_en`.
- **Referensi Pola:** `database/migrations/022_add_show_description_tab_to_products.sql`, `utils/entitySeoHelper.js`, `models/productModel.js` (`L353-L514`), `models/postModel.js` (`L157-L216`).
- **Batasan Negatif:** Dilarang mengekspor `users`/`inquiries`, dilarang menghapus kolom SEO eksisting, dan jangan menyentuh view EJS atau controller publik.
- **Skill Relevan:** `deprecation-and-migration`, `incremental-implementation`.
- **Verifikasi Deterministik:** `npm run lint && npm run migrate && npm run test:seed`.

### `T-549` `[Tier: Argon Medium]` Layanan Ekstraksi & Parsing HTML Konten (Internal SSR 5 Halaman + Parser Entitas `cheerio`)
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

### `T-550` `[Tier: Argon Medium]` Mesin Analisis Konten SEO (`@power-seo/content-analysis` + Stemmer `sastrawijs` + Secondary Keywords)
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

### `T-551` `[Tier: Hydrogen Medium]` Layanan Cannibalization Guard Lintas Entitas & Endpoint API Admin Terpadu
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

### `T-552` `[Tier: Hydrogen Medium]` Template EJS `/admin/seo-settings` (Keywords, Kartu Skor, Default Preview) & Kunci i18n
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

### `T-553` `[Tier: Hydrogen Medium]` Template EJS Panel SEO Produk & Artikel (Keywords, Kartu Skor, Sumber Konten Form/TinyMCE)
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

### `T-554` `[Tier: Argon Medium]` JS Klien Inti: Lebar Piksel SERP (`~580px`), Engine Live Analysis, Toggle ID/EN, & Cannibalization Guard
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

### `T-555` `[Tier: Hydrogen Medium]` Integrasi JS Klien pada `/admin/seo-settings` & Form Produk/Artikel (TinyMCE + Konfirmasi Simpan)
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

### `T-556` `[Tier: Hydrogen Medium]` Styling CSS Terisolasi `.stg-seo-audit-*` Berbasis Token, WCAG AA, & Responsif Mobile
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

### `T-557` `[Tier: Argon Medium]` Pengujian Integrasi API, Persistensi Entitas, & E2E Playwright Multi-Viewport (`320px-1440px`)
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

---

## 5. Dampak Ukuran Modul & Pemecahan Sub-Modul

Pengukuran aktual berkas spek saat ini:
- `.agents/prd/seo-security.md`: **8,038 byte** (71 baris) -> sudah pada ambang batas `~8KB`.
- `.agents/tech/seo-security.md`: **7,299 byte** (60 baris).
- `.agents/tech/settings-seo.md`: **6,291 byte** (46 baris) -> penambahan spesifikasi analyzer, DDL `028`, parser, stemmer, cannibalization, API, JS, dan CSS akan menembus `~8KB`.
- `.agents/INDEX.md`: **54 baris** (batas maksimal **60 baris**).

**Rencana Pemecahan (diterapkan pada Tahap 3 MERGE setelah persetujuan final):**
1. Buat sub-modul baru **`.agents/prd/seo-analyzer.md`** (`FR-46`, `FR-47`, `FR-48`, estimasi `~5KB`).
2. Buat sub-modul baru **`.agents/tech/seo-analyzer.md`** (arsitektur `@power-seo/content-analysis` + `sastrawijs` + `cheerio`, DDL `028`, RBAC endpoint `/admin/seo-analyzer/*`, resolver default 5 halaman, cannibalization lintas entitas, piksel SERP, dan CSS `.stg-seo-audit-*`, estimasi `~6KB`).
3. Tambahkan 1 baris referensi silang pada `prd/seo-security.md` dan `tech/settings-seo.md` (menjaga keduanya tetap `<= ~8KB`).
4. Tambahkan tepat **1 baris** di `.agents/INDEX.md` untuk **`SEO Content Analyzer (Fase 1)`** -> total **55 baris** (`<= 60` baris).

---

## 6. Rencana CLOSE (Tahap 5, Setelah Seluruh Task `T-547..T-557` `[DONE]`)

1. Jalankan QA regresi penuh (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, unit test `node --test`, serta Playwright multi-viewport `320px-1440px` ID & EN pada `/admin/seo-settings`, Produk, dan Artikel).
2. Hapus penanda `[PENDING T-547..T-557]` pada `prd/seo-analyzer.md`, `tech/seo-analyzer.md`, `prd/seo-security.md`, dan `tech/settings-seo.md`.
3. Perbarui tanggal verifikasi pada `.agents/prd/seo-analyzer.md`, `.agents/tech/seo-analyzer.md`, `.agents/prd/seo-security.md`, `.agents/tech/settings-seo.md`, dan `.agents/INDEX.md`.
4. Pindahkan `changes/2026-12-09_seo-content-analysis-fase-1.md` ke `.agents/archive/` dan pindahkan `T-547..T-557` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md`.
5. Tambahkan 1 baris entri pada `.agents/CHANGELOG.md`:
   - `2026-12-09 | Tambah SEO Content Analysis Engine Fase 1 untuk 5 halaman statis, Produk, dan Artikel (Focus/Secondary Keywords, DDL 028, skor 0-100 @power-seo + sastrawijs, HTML parser, peringatan piksel SERP, cannibalization guard, preview bawaan sistem) | T-547..T-557`
