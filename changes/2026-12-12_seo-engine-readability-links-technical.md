# Proposal Perubahan: SEO Engine Fase 2 (Readability Analysis, Sebaran Keyphrase, Audit Tautan, & Pelengkapan SEO Teknis Frontend)

Status: MERGED TO SPEC (TAHAP 3 SELESAI) | Tanggal: 2026-12-14 | Target Task: `T-558` s/d `T-566`

---

## 1. Konteks
SEO Engine Fase 1 (`FR-46` s/d `FR-48`) telah mengaktifkan Focus/Secondary Keywords, Live SEO Score, stemming Bahasa Indonesia, dan *Cannibalization Guard* pada 5 halaman statis, Produk, serta Artikel.
Hasil audit kode aktual menemukan 2 celah kepatuhan spek JSON-LD (`WebSite` belum diinjeksi di Beranda; `Article` di `news-detail.ejs` masih men-hardcode `/images/logo.png` yang tidak ada di repositori dan nama organisasi statis) serta kebutuhan Fase 2 untuk analisis keterbacaan (*Readability*) dwibahasa, sebaran keyphrase, dan audit tautan internal/eksternal.
Proposal ini mengunci keputusan `1a, 2a, 3b, 4b, 5c` untuk melengkapi gap teknis tersebut serta memperluas panel audit kanan dengan tab **SEO** & **Readability** tanpa migrasi DDL baru dan tanpa mengubah layout/DOM visual halaman publik.

---

## 2. Delta Spesifikasi per Modul

### 2.1 Modul `seo-analyzer` (`prd/seo-analyzer.md`, `tech/seo-analyzer.md`, & sub-modul baru `tech/seo-readability.md`)

#### Perubahan PRD (`prd/seo-analyzer.md`)
- **Kondisi Lama:**
  - Kartu audit panel kanan hanya memiliki 1 daftar checklist SEO (`FR-46`) untuk panjang judul/deskripsi, H1, jumlah kata, alt gambar, penempatan & kepadatan Focus Keyphrase, serta Secondary Keywords.
  - Belum tersedia analisis keterbacaan (*Readability*), pemeriksaan sebaran keyphrase lintas bagian konten, maupun audit jumlah tautan internal/eksternal.
  - `FR-48` (*Cannibalization Guard*) memeriksa 5 halaman statis, `products (is_active = 1)`, dan `posts (status = 'published')` secara non-blocking.
- **Kondisi Baru:**
  - **Tambahkan `FR-49`: Analisis Keterbacaan (*Readability Analysis*) Dwibahasa (ID & EN):**
    - Kartu audit pada panel kanan (`/admin/seo-settings` untuk 5 halaman statis serta `views/partials/admin-seo-panel.ejs` pada Produk & Artikel) menyediakan navigasi tab **SEO** dan **Readability** (pola WAI-ARIA `tablist`/`tab`/`tabpanel`, tersinkronisasi dengan toggle bahasa `ID`/`EN` pada Pratinjau Langsung).
    - **Model Skor Terpisah (`1a`):** Skor & grade Readability (`0-100`, `poor`/`ok`/`good`) berdiri sendiri lengkap dengan badge status ringkas pada tab Readability, terpisah dari skor SEO utama agar sinyal SEO teknis/keyphrase tidak jatuh akibat gaya penulisan singkat.
    - **Aktif di Semua Panel + Guard Konten Pendek (`2a`):** Tab Readability aktif penuh pada 5 halaman statis, Produk, dan Artikel; bila jumlah kalimat konten utama `< 3` kalimat, sistem menampilkan status netral/informatif (`ok`) tanpa menghukum halaman profil/CTA singkat dengan indikator merah.
    - Mengevaluasi 5 metrik keterbacaan dari konten aktual bebas noise navbar/footer: (1) rasio kalimat panjang (`> 20` kata), (2) panjang paragraf (`> 150` kata), (3) penggunaan kata transisi (kamus khusus `ID` dan `EN`), (4) rasio kalimat pasif (aturan `ID` dengan kamus pengecualian kata non-pasif berawalan `di-` yang akurat + aturan `EN`), dan (5) pengulangan kata awal pada 3 kalimat berurutan (*consecutive sentence beginnings*).
  - **Tambahkan `FR-50`: Audit Sebaran Keyphrase & Tautan Internal/Eksternal (Tab SEO):**
    - Menambahkan check **Sebaran Keyphrase (`keyphrase-distribution`)** sadar stemmer Bahasa Indonesia (`sastrawijs`) untuk memeriksa apakah Focus Keyphrase tersebar merata pada bagian awal, tengah, dan akhir konten utama.
    - Menambahkan check **Tautan Internal (`internal-links`)** (path relatif `/` atau domain situs sendiri) dan **Tautan Eksternal (`external-links`)** (domain lain `http(s)://`, mengecualikan `#`, `mailto:`, `tel:`, `javascript:`, `data:`) lengkap dengan ringkasan jumlah tautan di detail checklist.
    - **Aturan `external-links` (`5c`):** Bila `>= 1` -> `good`; bila `0` -> `poor` (merah) khusus Artikel Berita (`post`), dan `ok` (kuning/saran opsional) untuk Halaman Statis (`page`) & Produk (`product`).
  - **Perbarui `FR-48` (*Cannibalization Guard* Diperluas, Keputusan `3b`):**
    - Query pengecekan duplikasi diperluas untuk mencakup 5 halaman statis, seluruh `products` (aktif maupun nonaktif/draft), dan seluruh `posts` (`published` maupun `draft`) pada bahasa yang sama.
    - Setiap konflik entitas non-publik menampilkan label status (`Draft` / `Nonaktif`) pada banner inline maupun dialog konfirmasi. Mode konfirmasi tetap non-blocking ("Tetap Simpan / Perbaiki") dengan fallback aman bila SweetAlert2 belum dimuat.

#### Perubahan Tech Spec (`tech/seo-analyzer.md` + sub-modul baru `tech/seo-readability.md`)
- **Kondisi Lama:**
  - `services/seoPageContentService.js` hanya mengembalikan `{ htmlContent, cleanHtml, h1, h2h3, firstParagraph, bodyText, wordCount, images }`.
  - `services/seoContentAnalyzerService.js` menonaktifkan `transition-words`, `paragraph-length`, `sentence-length`, `keyphrase-distribution`, `internal-links`, dan `external-links`; respons `/admin/seo-analyzer/analyze` mengembalikan `{ score, grade, lang, effectiveMeta, titlePixelEstimate, checks, summary, degraded }`.
  - `seo-live-preview.ejs`, `admin-seo-panel.ejs`, `admin-seo-analyzer.js`, dan `seo-panel.css` hanya merender 1 panel daftar checklist tanpa tab.
- **Kondisi Baru:**
  - `services/seoPageContentService.js` diperluas agar `parseHtmlForSeo`, `extractStaticPageContent`, dan `extractEntityFormContent` mengekstrak `paragraphs: string[]` serta `links: { internal: [], external: [], internalCount, externalCount }` di dalam `<main>` / fragmen konten bebas noise `header, nav, footer, script, style, noscript`.
  - Menambahkan modul pure `utils/seoReadabilityAnalyzer.js` (5 metrik readability ID/EN, segmentasi kalimat aman singkatan, kamus transisi ID/EN, detektor pasif ID/EN + pengecualian non-pasif, guard `< 3` kalimat, skor & grade terpisah `0-100`) dan `utils/seoDistributionLinksChecks.js` (check `keyphrase-distribution`, `internal-links`, `external-links`).
  - Respons `POST /admin/seo-analyzer/analyze` menambahkan 3 item baru pada `checks[]` serta objek terpisah `readability: { score, grade, checks, summary, metrics, isShortContent }`. 0 migrasi DDL baru; validasi server-side, RBAC, CSRF, dan `X-Robots-Tag` tetap utuh.
  - `services/seoCannibalizationService.js` menyertakan produk nonaktif/draft & artikel draft beserta properti `entityStatus: 'published' | 'draft' | 'inactive'` pada setiap konflik; `adminEditUrl` tetap difilter ketat sesuai peran user.
  - UI kartu audit menambahkan tab WAI-ARIA (`role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, `role="tabpanel"`, navigasi keyboard `ArrowLeft`/`ArrowRight`/`Home`/`End`), prefix class CSS `.stg-seo-audit-tab*` & `.stg-seo-audit-tabpanel*` memakai 100% token `public/css/admin/tokens.css`, 0 `innerHTML`, serta key i18n simetris di `admin_seo_analyzer.*` (`locales/id.json` & `locales/en.json`).

---

### 2.2 Modul `seo-security` (`prd/seo-security.md`, `prd/settings-seo.md`, `tech/seo-security.md`, & `tech/seo-structured-data.md`)

#### Perubahan PRD (`prd/seo-security.md`)
- **Kondisi Lama:**
  - Bagian `JSON-LD Structured Data` mensyaratkan Beranda memiliki skema `Organization` & `WebSite`, Produk memiliki `Product`, dan Berita memiliki `Article`, namun implementasi Beranda hanya merender `Organization` dan `Article` memakai logo hardcode yang tidak ada.
  - Belum mencakup `BreadcrumbList` pada detail produk/berita maupun skema khusus halaman statis (`AboutPage`, `CollectionPage`, `ContactPage`).
- **Kondisi Baru (`4b`):**
  - **Beranda (`/` & `/en`):** Selalu menginjeksi pasangan JSON-LD `Organization` dan `WebSite` dwibahasa (`inLanguage`, `url`, `description` sadar bahasa).
  - **Halaman Statis Lainnya (ID & EN):** Menginjeksi `AboutPage` (`/about`, `/en/about`), `CollectionPage` (`/products`, `/en/products`, `/news`, `/en/news`), dan `ContactPage` (`/contact`, `/en/contact`).
  - **Detail Produk (`/products/:slug` & `/en/products/:slug`):** Menginjeksi `Product` (nama perusahaan dinamis dari `settings`) + `BreadcrumbList` dinamis (Home -> Products -> Category -> Product).
  - **Detail Berita (`/news/:slug` & `/en/news/:slug`):** Menginjeksi `Article` (`author.name`, `publisher.name`, dan `publisher.logo.url` dinamis dari `settings`, bebas path hardcode `/images/logo.png`, plus `mainEntityOfPage`) + `BreadcrumbList` dinamis (Home -> News -> Article).
  - Menegaskan keselarasan karakter-per-karakter antara `<link rel="canonical">`, `hreflang` (`id`, `en`, `x-default`), dan `<loc>` pada `/sitemap.xml` untuk seluruh 7 tipe rute publik (ID & EN) tanpa mengubah DOM visual publik.

#### Perubahan Tech Spec (`tech/seo-security.md` + sub-modul baru `tech/seo-structured-data.md`)
- **Kondisi Lama:**
  - `middleware/seoMiddleware.js` (`resolveInitialSchemas`) hanya mengembalikan `[buildOrganizationSchema(...)]` untuk `canonicalPath === '/'` dan `[]` untuk rute publik lain.
  - `views/public/news-detail.ejs` menyusun JSON-LD `Article` inline dengan `publisher.logo.url: ${siteOrigin}/images/logo.png` dan `name: 'PT Euodoo Plastic'` hardcode.
  - `utils/sitemapGenerator.js` (`renderBilingualUrlPair`) memakai `${cleanBaseUrl}/` untuk `idLoc` pada `/` sementara `buildAlternateUrls` menghasilkan URL tanpa trailing slash.
- **Kondisi Baru:**
  - Mengekstrak builder JSON-LD ke modul bersama `utils/seoSchemaBuilder.js` (`resolveCompanyName`, `resolveOrgLogo`, `buildOrganizationSchema`, `buildWebsiteSchema`, `buildStaticPageSchema`, `buildBreadcrumbSchema`, `buildArticleSchema`, `buildProductSchema`) yang digunakan seragam oleh `middleware/seoMiddleware.js`, `views/public/news-detail.ejs`, dan `views/public/product-detail.ejs`.
  - Menyinkronkan normalisasi URL Beranda (`/`) pada `utils/sitemapGenerator.js` dengan `buildAlternateUrls` agar `<loc>` dan `xhtml:link` di `/sitemap.xml` 100% identik dengan `<link rel="canonical">` & `hreflang` pada HTML publik.

---

## 3. Keputusan Terkunci (Disetujui Azis pada 2026-12-12)

| No | Topik Keputusan | Pilihan Terkunci | Dampak Implementasi |
| :--- | :--- | :--- | :--- |
| **1** | Model Skor Tab Readability | **1a) Skor & grade berdiri sendiri per tab** | `POST /admin/seo-analyzer/analyze` mengembalikan skor SEO terpisah dari `readability.score` (`0-100`) & `readability.grade`; tab menampilkan badge status masing-masing. |
| **2** | Readability pada 5 Halaman Statis vs Produk/Artikel | **2a) Aktif di semua panel + guard konten pendek (`< 3` kalimat)** | Semua panel memakai tab Readability yang sama; konten `< 3` kalimat menghasilkan `isShortContent: true` dengan status netral/informatif (`ok`). |
| **3** | Cakupan & Mode `FR-48` (*Cannibalization Guard*) | **3b) Perluas ke produk nonaktif/draft & artikel draft (tetap non-blocking)** | Query `seoCannibalizationService.js` mencakup seluruh `products` & `posts`, melampirkan `entityStatus` (`published`/`draft`/`inactive`) untuk label status konflik, konfirmasi tetap "Tetap Simpan / Perbaiki". |
| **4** | Cakupan Schema.org JSON-LD Frontend | **4b) Lengkap seluruh 7 tipe rute publik (ID & EN)** | `Organization` + `WebSite` di Beranda, `AboutPage`/`CollectionPage`/`ContactPage` di halaman statis, `Product` + `BreadcrumbList` di Detail Produk, dan `Article` (logo & nama dinamis) + `BreadcrumbList` di Detail Berita. |
| **5** | Penilaian `external-links` bila jumlah `0` | **5c) `poor` untuk Artikel (`post`); `ok` (opsional) untuk Halaman Statis & Produk** | `evaluateExternalLinksCheck` membedakan `sourceType === 'post'` (`poor`) vs `page`/`product` (`ok`) saat `externalCount === 0`, dan `good` bila `>= 1`. |

---

## 4. Rencana Task (Medium-Ready, Terkunci, Mulai `T-558`)

### `T-558` `[Tier: Argon Medium]` Perluas Parser HTML Konten untuk Ekstraksi Paragraf & Tautan Internal/Eksternal
- **File Terdampak (2 file):**
  1. `services/seoPageContentService.js`
  2. `tests/test-seo-page-content.js`
- **Langkah Kerja:**
  1. Tambahkan helper `extractParagraphs($, $scope)` di `services/seoPageContentService.js` untuk mengekstrak daftar teks paragraf non-kosong dari `<p>` di dalam `$scope` (setelah `NOISE_SELECTOR` dihapus); bila tidak ada `<p>` tetapi `bodyText` tidak kosong, pecah blok teks fallback agar konten tetap terukur.
  2. Tambahkan helper `extractLinks($, $scope, siteHosts)` untuk membaca `<a href>` di dalam `$scope`, mengecualikan tautan kosong, `#...`, `mailto:`, `tel:`, `javascript:`, dan `data:`, lalu mengklasifikasikan ke `internal` (path relatif `/` bukan `//`, atau URL `http(s)://` ber-hostname situs seperti `euodoo.co.id`, `www.euodoo.co.id`, atau origin dari `APP_BASE_URL`) dan `external` (URL `http(s)://` atau `//` ke host lain).
  3. Perluas output `parseHtmlForSeo`, `extractStaticPageContent`, dan `extractEntityFormContent` agar menyertakan `paragraphs` dan `links` (termasuk menggabungkan `shortDescription` ke `paragraphs` entitas bila belum tercakup). Pastikan fungsi tetap `<= 40` baris dan struktur field lama 100% kompatibel mundur.
  4. Tambahkan unit test di `tests/test-seo-page-content.js` yang memverifikasi ekstraksi `paragraphs` (bebas navbar/footer), klasifikasi `internal` vs `external` links, dan eksklusi `mailto:`/`tel:`/`#`/`javascript:`.
- **Kontrak Data Eksplisit:**
  - Field tambahan pada return `parseHtmlForSeo`, `extractStaticPageContent`, & `extractEntityFormContent`:
    - `paragraphs: string[]`
    - `links: { internal: Array<{ href: string, text: string }>, external: Array<{ href: string, text: string }>, internalCount: number, externalCount: number }`
- **Referensi Pola:** `parseHtmlForSeo`, `extractFirstParagraph`, `extractImages` pada `services/seoPageContentService.js`.
- **Batasan Negatif:** Dilarang mengubah daftar whitelist 5 slot, cache TTL `60000ms`, batas `MAX_RAW_HTML_BYTES`, atau template view publik.
- **Skill Relevan:** `test-driven-development`, `incremental-implementation`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-seo-page-content.js`

---

### `T-559` `[Tier: Argon Medium]` Bangun Modul Readability Dwibahasa (ID/EN) & Helper Check Sebaran Keyphrase + Tautan
- **File Terdampak (3 file):**
  1. `utils/seoReadabilityAnalyzer.js` (baru)
  2. `utils/seoDistributionLinksChecks.js` (baru)
  3. `tests/test-seo-readability-links.js` (baru)
- **Langkah Kerja:**
  1. Buat `utils/seoReadabilityAnalyzer.js` berisi `splitSentences(paragraphs)` yang aman terhadap singkatan (`PT.`, `CV.`, `No.`, `Jl.`, `Rp.`, `Dr.`, `Mr.`, `Mrs.`, `Inc.`, `Ltd.`, `e.g.`, `i.e.`, angka desimal) serta 5 evaluator check dwibahasa (`id` & `en`):
     - `readability-sentence-length`: rasio kalimat `> 20` kata (`<= 25%` -> `good`, `<= 35%` -> `ok`, `> 35%` -> `poor`).
     - `readability-paragraph-length`: jumlah paragraf `> 150` kata (`0` -> `good`, `1` dan maks `<= 200` kata -> `ok`, lainnya `poor`).
     - `readability-transition-words`: rasio kalimat berkamus kata transisi `ID`/`EN` (`>= 30%` -> `good`, `>= 20%` -> `ok`, `< 20%` -> `poor`).
     - `readability-passive-voice`: rasio kalimat pasif (`<= 10%` -> `good`, `<= 15%` -> `ok`, `> 15%` -> `poor`) dengan kamus pengecualian non-pasif `ID` (`diri`, `dini`, `dinding`, `dingin`, `dinas`, `dinamis`, `direktur`, `distribusi`, `distributor`, `digital`, `dimensi`, `diskon`, `diskusi`, `disiplin`, `display`, `divisi`, dll. + eksklusi preposisi `di <lokasi>`) serta aturan auxiliary + past participle `EN` dengan pengecualian adjektiva umum.
     - `readability-consecutive-sentences`: deteksi `>= 3` kalimat berurutan berawalan kata sama (`0` -> `good`, `1` -> `ok`, `>= 2` -> `poor`).
  2. Terapkan **Keputusan `1a` & `2a`**: hitung `score (0-100)`, `grade ('poor'|'ok'|'good')`, `summary`, dan `metrics` berdiri sendiri; jika `sentenceCount < 3`, tandai `isShortContent: true` dan beri status netral/informatif (`ok`) pada metrik berbasis kalimat agar halaman statis singkat tidak menghasilkan penalti merah palsu.
  3. Buat `utils/seoDistributionLinksChecks.js` berisi:
     - `evaluateKeyphraseDistributionCheck(bodyText, focusKw, lang)`: bagi token konten menjadi 3 segmen berimbang (awal, tengah, akhir), cocokkan via `hasPhraseMatch(..., lang)` dari `utils/seoKeyphraseMatcher.js` (sadar stemmer `ID`); guard `< 30` kata -> `ok`; 3/3 segmen -> `good`, 2/3 -> `ok`, 0-1/3 -> `poor`.
     - `evaluateInternalLinksCheck(links, lang)`: `>= 1` -> `good`, `0` -> `poor`.
     - `evaluateExternalLinksCheck(links, sourceType, lang)` (**Keputusan `5c`**): `>= 1` -> `good`; jika `0` -> `poor` khusus `sourceType === 'post'` dan `ok` (saran opsional) untuk `sourceType === 'page' | 'product'`.
  4. Tulis unit test komprehensif di `tests/test-seo-readability-links.js` (ID & EN, pengecualian non-pasif ID, guard `< 3` kalimat, sebaran 3 segmen berimbuhan ID, serta internal/external links untuk `page`, `product`, dan `post`).
- **Kontrak Data Eksplisit:**
  - ID Check Readability: `readability-sentence-length`, `readability-paragraph-length`, `readability-transition-words`, `readability-passive-voice`, `readability-consecutive-sentences` dengan `labelKey`: `admin_seo_analyzer.check_readability_sentence_length`, `check_readability_paragraph_length`, `check_readability_transition_words`, `check_readability_passive_voice`, `check_readability_consecutive_sentences`.
  - ID Check SEO Baru: `keyphrase-distribution`, `internal-links`, `external-links` dengan `labelKey`: `admin_seo_analyzer.check_keyphrase_distribution`, `check_internal_links`, `check_external_links`.
  - Return `analyzeReadability(content, lang, options)`: `{ score, grade, checks, summary: { good, ok, poor }, metrics: { sentenceCount, paragraphCount, longSentenceRatio, longParagraphCount, transitionRatio, passiveRatio, consecutiveStartsCount }, isShortContent }`.
- **Referensi Pola:** `evaluateDensityCheck` di `services/seoContentAnalyzerService.js` dan `hasPhraseMatch` / `validateFocusKeyphrase` di `utils/seoKeyphraseMatcher.js`.
- **Batasan Negatif:** Dilarang menambah dependensi npm baru, memodifikasi DB/view/CSS, atau mengembalikan HTML mentah pada `detail`.
- **Skill Relevan:** `test-driven-development`, `code-simplification`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-seo-readability-links.js`

---

### `T-560` `[Tier: Argon Medium]` Integrasikan Readability, Sebaran Keyphrase, & Audit Tautan ke Service & API Analyzer
- **File Terdampak (3 file):**
  1. `services/seoContentAnalyzerService.js`
  2. `tests/test-seo-content-analyzer.js`
  3. `tests/test-seo-analyzer-api.js`
- **Langkah Kerja:**
  1. Hubungkan `evaluateKeyphraseDistributionCheck` (hanya saat `focusKeyphrase` valid), `evaluateInternalLinksCheck`, dan `evaluateExternalLinksCheck(content.links, safeInput.sourceType, lang)` ke dalam daftar check SEO di `services/seoContentAnalyzerService.js`.
  2. Hubungkan `analyzeReadability(content, lang, { sourceType: safeInput.sourceType })` ke `analyzeSeoContent` dan sertakan properti `readability` terpisah pada respons API (**Keputusan `1a`**: skor SEO utama tetap dihitung murni dari checks SEO tanpa dicampur skor Readability). Jaga `services/seoContentAnalyzerService.js` tetap modular (fungsi `<= 40` baris).
  3. Verifikasi `POST /admin/seo-analyzer/analyze` tetap mengembalikan HTTP `200` untuk input valid, `400` untuk `sourceType`/`slot`/`lang`/`rawHtml` invalid, dan `403` untuk pelanggaran RBAC peran.
  4. Perbarui `tests/test-seo-content-analyzer.js` dan `tests/test-seo-analyzer-api.js` untuk menguji 3 check SEO baru + objek `readability` terpisah pada `page`, `product`, dan `post` dalam bahasa `id` & `en`.
- **Kontrak Data Eksplisit:**
  - Response `POST /admin/seo-analyzer/analyze` (`200 OK`): `{ success: true, data: { score, grade, lang, effectiveMeta, titlePixelEstimate, checks, summary, readability: { score, grade, checks, summary, metrics, isShortContent }, degraded } }`.
  - Status HTTP error tetap `400` / `403` / `500` dengan `{ success: false, error }`.
- **Referensi Pola:** `runEngineAndChecks` dan `computeScoreAndSummary` pada `services/seoContentAnalyzerService.js`.
- **Batasan Negatif:** Dilarang mengubah kontrak request `POST /admin/seo-analyzer/analyze`, menghapus check Fase 1 yang sudah ada, atau menyentuh file frontend/EJS/CSS.
- **Skill Relevan:** `api-and-interface-design`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-seo-content-analyzer.js tests/test-seo-analyzer-api.js`

---

### `T-561` `[Tier: Hydrogen Medium]` Perluas Cakupan & Uji Regresi Cannibalization Guard (`FR-48`, Keputusan `3b`)
- **File Terdampak (3 file):**
  1. `services/seoCannibalizationService.js`
  2. `public/js/admin-seo-analyzer.js` (khusus helper konflik `createConflictNode` & `confirmSaveWithDuplicates`)
  3. `tests/test-seo-cannibalization.js` (baru)
- **Langkah Kerja:**
  1. Perbarui `loadCannibalizationData` & `mapEntityCandidate` pada `services/seoCannibalizationService.js` (**Keputusan `3b`**) agar memuat seluruh baris `products` (ambil juga `is_active`, `status` bila tersedia) dan seluruh baris `posts` (ambil juga `status`), lalu hitung `entityStatus`: `'published'` (aktif & published), `'draft'` (`status === 'draft'`), atau `'inactive'` (`is_active === 0` / non-published). Sertakan `entityStatus` pada setiap objek konflik (untuk `page`, `entityStatus: 'published'`).
  2. Pada `public/js/admin-seo-analyzer.js`, perbarui `createConflictNode` agar menambahkan penanda teks status `[Draft]` / `[Nonaktif]` saat `conflict.entityStatus` bernilai `'draft'` atau `'inactive'`, serta tambahkan fallback aman (`window.confirm`) pada `confirmSaveWithDuplicates` bila `Swal` belum termuat agar konfirmasi non-blocking tidak terlewati diam-diam.
  3. Buat unit test lengkap di `tests/test-seo-cannibalization.js` yang memverifikasi deteksi kesamaan persis (*case-insensitive* & *trimmed*) Judul SEO dan Focus Keyphrase lintas 5 halaman statis, produk (aktif & nonaktif/draft), dan artikel (`published` & `draft`) pada `id` & `en`, pengecualian entitas sendiri, `draftPages` antar-tab `/admin/seo-settings`, serta filter `adminEditUrl` per peran (`superadmin`, `admin`, `editor`).
- **Kontrak Data Eksplisit:**
  - Item `conflicts[]` pada respons `POST /admin/seo-analyzer/check-duplicate` (`200 OK`): `{ sourceType, label, publicPath, adminEditUrl, matchedField, entityStatus: 'published' | 'draft' | 'inactive' }`.
- **Referensi Pola:** `loadCannibalizationData`, `mapEntityCandidate`, `collectConflicts` di `services/seoCannibalizationService.js`; `createConflictNode` di `public/js/admin-seo-analyzer.js`.
- **Batasan Negatif:** Dilarang membocorkan `adminEditUrl` ke peran yang tidak berwenang, dilarang memakai `innerHTML`, dilarang mengubah mode non-blocking menjadi hard-block, dan dilarang menyentuh fitur tab Readability pada task ini.
- **Skill Relevan:** `test-driven-development`, `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-seo-cannibalization.js tests/test-seo-analyzer-api.js`

---

### `T-562` `[Tier: Argon Medium]` Perbaikan & Pelengkapan JSON-LD Dinamis Frontend (`WebSite`, `Article`, Halaman Statis, & `BreadcrumbList`, Keputusan `4b`)
- **Dugaan Akar Masalah (Temuan Kode Aktual):**
  - Bug A.1: `resolveInitialSchemas` di `middleware/seoMiddleware.js` (baris 164-167) hanya memanggil `buildOrganizationSchema` untuk `canonicalPath === '/'` dan belum menginjeksi `WebSite`.
  - Bug A.2: `views/public/news-detail.ejs` (baris 33-45) men-hardcode `publisher.logo.url: ${siteOrigin}/images/logo.png` (file tidak ada di `public/images/`) dan `author.name`/`publisher.name: 'PT Euodoo Plastic'`, tidak memakai helper dinamis `settings` seperti `middleware/seoMiddleware.js`.
- **File Terdampak (4 file):**
  1. `utils/seoSchemaBuilder.js` (baru)
  2. `middleware/seoMiddleware.js`
  3. `views/public/news-detail.ejs`
  4. `views/public/product-detail.ejs`
- **Langkah Kerja:**
  1. Buat `utils/seoSchemaBuilder.js` berisi helper terpusat:
     - `resolveCompanyName(settings)` & `resolveOrgLogo(baseUrl, settings)` (fallback `site_logo_header || site_logo_footer || '/images/brands/brand-euodoo.webp'`).
     - `buildOrganizationSchema(baseUrl, currentLang, settings)` dan `buildWebsiteSchema(baseUrl, currentLang, settings)` (`@type: 'WebSite'`, `name`, `url` sadar bahasa, `inLanguage: 'id-ID'|'en-US'`, `description`, `publisher`).
     - `buildStaticPageSchema(canonicalPath, baseUrl, currentLang, settings, pageMeta)`: `AboutPage` (`/about`), `CollectionPage` (`/products`, `/news`), dan `ContactPage` (`/contact`) dengan `url`, `name`, `description`, `inLanguage`, `isPartOf`.
     - `buildBreadcrumbSchema(items)`: menghasilkan `@type: 'BreadcrumbList'` dengan `itemListElement` (`ListItem`, `position` 1..N, `name`, `item` URL absolut).
  2. Perbarui `middleware/seoMiddleware.js` untuk menggunakan `utils/seoSchemaBuilder.js`: injeksi `[Organization, WebSite]` pada `/` & `/en`, injeksi `[AboutPage|CollectionPage|ContactPage]` pada `/about`, `/products`, `/news`, `/contact` (ID & EN), lewati total pada `/admin*`, serta expose helper `companyName`, `orgLogoUrl`, dan `buildBreadcrumbSchema` pada `res.locals.seo`.
  3. Perbarui blok `<% ... %>` JSON-LD di `views/public/news-detail.ejs` agar `Article` memakai `companyName` & `orgLogoUrl` dinamis (0 referensi `/images/logo.png`), tambahkan `mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl }`, fallback `description` ke `seo.description`, serta tambahkan `BreadcrumbList` dinamis (Home -> News -> Article).
  4. Perbarui blok `<% ... %>` JSON-LD di `views/public/product-detail.ejs` agar memakai `companyName` seragam dan menambahkan `BreadcrumbList` dinamis (Home -> Products -> Category [jika ada] -> Product).
- **Kontrak Data Eksplisit:**
  - `WebSite` JSON-LD: `{ "@context": "https://schema.org", "@type": "WebSite", "name", "url", "inLanguage": "id-ID" | "en-US", "description", "publisher": { "@type": "Organization", "name", "logo": { "@type": "ImageObject", "url" } } }`.
  - `Article` JSON-LD: `publisher.logo.url` wajib URL absolut dari `settings.site_logo_header || settings.site_logo_footer || '/images/brands/brand-euodoo.webp'` (0 referensi `/images/logo.png`).
  - `BreadcrumbList` JSON-LD: `{ "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [{ "@type": "ListItem", "position": 1, "name", "item" }, ...] }`.
  - Seluruh JSON-LD tetap di-serialize lewat `safeJsonForHtml` (aman XSS/CSP).
- **Referensi Pola:** `buildOrganizationSchema` & `resolveOrgLogo` pada `middleware/seoMiddleware.js`; blok `seo.addSchema` pada `views/public/product-detail.ejs`.
- **Batasan Negatif:** DILARANG mengubah markup HTML visual, CSS, layout, atau teks tampil pada halaman publik; hanya menyentuh blok data JSON-LD pada `<head>` / scriptlet metadata.
- **Skill Relevan:** `incremental-implementation`, `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `node --test tests/test-t512-seo-middleware.js`

---

### `T-563` `[Tier: Hydrogen Medium]` Verifikasi & Sinkronisasi Teknis Multilingual (`canonical`, `hreflang`, `/sitemap.xml`) + Unit Test JSON-LD
- **Dugaan Celah (Temuan Kode Aktual):**
  - `utils/sitemapGenerator.js` baris 48 memakai `${cleanBaseUrl}/` (dengan trailing slash) untuk `<loc>` Beranda ID, sedangkan `buildAlternateUrls` menghasilkan URL Beranda ID tanpa trailing slash (`${cleanBaseUrl}`), berpotensi memicu ketidakselarasan kecil antara `<loc>` sitemap dan `<link rel="canonical">` / `hreflang`.
- **File Terdampak (3 file):**
  1. `utils/sitemapGenerator.js`
  2. `tests/test-t512-seo-middleware.js`
  3. `tests/test-seo-technical-multilingual.js` (baru)
- **Langkah Kerja:**
  1. Audit & selaraskan `renderBilingualUrlPair` di `utils/sitemapGenerator.js` agar `<loc>` ID/EN dan `xhtml:link` alternate (`id`, `en`, `x-default`) 100% identik karakter-per-karakter dengan `canonicalUrl` dan `alternateUrls` dari `middleware/seoMiddleware.js` & `views/partials/head.ejs`.
  2. Perluas `tests/test-t512-seo-middleware.js` untuk menguji kehadiran JSON-LD `Organization` + `WebSite` dwibahasa pada `/` & `/en`, `AboutPage`/`CollectionPage`/`ContactPage` pada 4 halaman statis lain (ID & EN), serta 0 JSON-LD pada `/admin*`.
  3. Buat `tests/test-seo-technical-multilingual.js` yang memverifikasi render template `head.ejs`, `product-detail.ejs`, `news-detail.ejs`, dan `generateSitemap()` untuk seluruh 7 tipe rute publik (ID & EN): pasangan `canonical`, `hreflang="id"`, `hreflang="en"`, `hreflang="x-default"`, tidak adanya `?lang=`, tidak adanya `/images/logo.png`, serta validitas seluruh JSON-LD parseable (`Organization`, `WebSite`, `AboutPage`, `CollectionPage`, `ContactPage`, `Product`, `Article`, `BreadcrumbList`).
- **Kontrak Data Eksplisit:**
  - Setiap 7 tipe rute publik (`/`, `/about`, `/products`, `/products/:slug`, `/news`, `/news/:slug`, `/contact`) dan padanan `/en/...` memiliki tepat 1 `canonical` sesuai bahasa aktif, 3 `hreflang` (`id`, `en`, `x-default`) tanpa `?lang=`, dan JSON-LD valid.
- **Referensi Pola:** `renderBilingualUrlPair` di `utils/sitemapGenerator.js`; test case di `tests/test-t512-seo-middleware.js`.
- **Batasan Negatif:** Dilarang mengubah perilaku redirect 301 `?lang=` atau 302 `/lang/:code`, dilarang menyentuh file admin atau layout visual publik.
- **Skill Relevan:** `test-driven-development`, `debugging-and-error-recovery`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-t512-seo-middleware.js tests/test-seo-technical-multilingual.js`

---

### `T-564` `[Tier: Argon Medium]` Implementasi Tab SEO & Readability pada View EJS Panel Kanan & Client JS
- **File Terdampak (3 file):**
  1. `views/admin/seo-settings/partials/seo-live-preview.ejs`
  2. `views/partials/admin-seo-panel.ejs`
  3. `public/js/admin-seo-analyzer.js`
- **Langkah Kerja:**
  1. Pada `views/admin/seo-settings/partials/seo-live-preview.ejs` dan `views/partials/admin-seo-panel.ejs`, tambahkan navigasi tab WAI-ARIA di dalam `.stg-seo-audit-card`:
     - `<div class="stg-seo-audit-tabs" role="tablist" aria-label="Kategori analisis konten">` dengan 2 `<button type="button" role="tab">`: tab **SEO** (`data-seo-audit-tab="seo"`, `aria-selected="true"`, `tabindex="0"`) dan tab **Readability** (`data-seo-audit-tab="readability"`, `aria-selected="false"`, `tabindex="-1"`), masing-masing memuat badge status/skor ringkas (ikon + teks, WCAG AA).
     - 2 container `<div class="stg-seo-audit-tabpanel" role="tabpanel">`: `data-seo-audit-tabpanel="seo"` dan `data-seo-audit-tabpanel="readability"` (`hidden` saat tidak aktif), masing-masing memiliki `<ul class="stg-seo-audit-list">`.
     - Pastikan seluruh ID unik per slot (`seo-tab-seo-<%= slot %>`, `seo-panel-seo-<%= slot %>`, dst.), output di-escape `<%= ... %>`, 0 inline style/handler, 0 komentar HTML.
  2. Pada `public/js/admin-seo-analyzer.js`:
     - Tambahkan pemetaan label `CHECK_LABELS` untuk 8 check baru (`keyphrase_distribution`, `internal_links`, `external_links`, `readability_sentence_length`, `readability_paragraph_length`, `readability_transition_words`, `readability_passive_voice`, `readability_consecutive_sentences`).
     - Implementasikan pengalih tab (klik + navigasi keyboard `ArrowLeft`, `ArrowRight`, `Home`, `End`) yang memperbarui `aria-selected`, `tabindex`, `hidden`, serta menampilkan skor/grade/progress bar header sesuai tab aktif (**Keputusan `1a`**) dan memperbarui badge ringkas di kedua tab.
     - Sinkronkan kedua panel saat respons analisis tiba atau saat toggle bahasa `ID`/`EN` berubah (`seo-preview:lang-change`), termasuk pesan informatif guard konten pendek (`data.readability.isShortContent`, **Keputusan `2a`**). Gunakan hanya `document.createElement` + `textContent` (0 `innerHTML`).
- **Kontrak Data Eksplisit:**
  - Atribut DOM: `[data-seo-audit-tablist]`, `[data-seo-audit-tab="seo|readability"]`, `[data-seo-audit-tab-badge="seo|readability"]`, `[data-seo-audit-tabpanel="seo|readability"]`, `[data-seo-audit-list="seo|readability"]`.
  - Class CSS baru: `.stg-seo-audit-tabs`, `.stg-seo-audit-tab`, `.stg-seo-audit-tab.is-active`, `.stg-seo-audit-tab-badge`, `.stg-seo-audit-tabpanel`.
- **Referensi Pola:** `syncCheckList`, `setGradeBadge`, `renderAnalysisResult`, `bindPanelListeners` pada `public/js/admin-seo-analyzer.js`.
- **Batasan Negatif:** Dilarang menggunakan `innerHTML`, inline style/handler, mengubah endpoint API, atau mengedit CSS/i18n di task ini.
- **Skill Relevan:** `frontend-ui-engineering`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`

---

### `T-565` `[Tier: Hydrogen Medium]` Styling Token CSS Tab Audit & Simetri Kamus i18n (`locales/id.json` & `locales/en.json`)
- **File Terdampak (3 file):**
  1. `public/css/admin/seo-panel.css`
  2. `locales/id.json`
  3. `locales/en.json`
- **Langkah Kerja:**
  1. Tambahkan aturan CSS berprefix unik `.stg-seo-audit-tabs`, `.stg-seo-audit-tab`, `.stg-seo-audit-tab.is-active`, `.stg-seo-audit-tab-badge` (varian `data-grade="good|ok|poor|idle"`), dan `.stg-seo-audit-tabpanel` pada `public/css/admin/seo-panel.css` menggunakan 100% token `public/css/admin/tokens.css` (0 hex).
  2. Terapkan aksesibilitas & responsivitas penuh: `cursor: pointer`, `:focus-visible` (`--border-focus`, `--focus-ring`), hover/active state jelas, kontras WCAG AA, target sentuh `>= 44px` pada `@media (max-width: 768px)` dan `@media (pointer: coarse)`, 0 horizontal overflow `320px-1440px`, serta matikan transisi pada `@media (prefers-reduced-motion: reduce)`.
  3. Tambahkan key i18n baru secara simetris di bawah `admin_seo_analyzer` pada `locales/id.json` dan `locales/en.json` tanpa karakter em dash:
     - `tab_seo`, `tab_readability`, `tablist_aria`
     - `readability_score_aria`, `readability_short_content`
     - `check_keyphrase_distribution`, `check_internal_links`, `check_external_links`
     - `check_readability_sentence_length`, `check_readability_paragraph_length`, `check_readability_transition_words`, `check_readability_passive_voice`, `check_readability_consecutive_sentences`
     - `dup_status_draft`, `dup_status_inactive`.
- **Kontrak Data Eksplisit:**
  - Token warna wajib merujuk `public/css/admin/tokens.css` (`--bg-surface`, `--bg-subtle`, `--bg-page`, `--border-main`, `--border-subtle`, `--border-focus`, `--focus-ring`, `--text-heading`, `--text-secondary`, `--text-muted`, `--primary`, `--emerald-*`, `--st-baru-*`, `--st-ditolak-*`, `--r-sm`, `--r-md`, `--r-pill`, `--shadow-xs`).
  - Namespace i18n: `admin_seo_analyzer.*` 100% identik antara `locales/id.json` dan `locales/en.json`.
- **Referensi Pola:** `.stg-seo-lang-switch`, `.stg-seo-audit-grade`, media queries mobile & `prefers-reduced-motion` di `public/css/admin/seo-panel.css`; blok `admin_seo_analyzer` di `locales/id.json`.
- **Batasan Negatif:** Dilarang menulis kode warna hex, mengubah class bersama di luar `.stg-seo-audit-*`, atau mengubah file CSS publik.
- **Skill Relevan:** `antislop-ui`, `antislop-layoutmobile`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:i18n`

---

### `T-566` `[Tier: Argon Medium]` Uji E2E Playwright & Regresi Lintas Viewport (Admin Panel SEO & Halaman Publik Multilingual)
- **File Terdampak (2 file):**
  1. `tests/e2e/seo-content-analysis.spec.js`
  2. `tests/e2e/seo-technical-public.spec.js` (baru)
- **Langkah Kerja:**
  1. Perluas `tests/e2e/seo-content-analysis.spec.js` untuk memverifikasi alur nyata di `/admin/seo-settings` (5 halaman statis), form Produk, dan form Artikel:
     - Navigasi tab **SEO** & **Readability** via klik dan keyboard (`ArrowRight`/`ArrowLeft`/`Home`/`End`), skor/badge terpisah per tab, guard konten pendek, serta sinkronisasi dengan toggle `ID`/`EN`.
     - Kemunculan 3 check SEO baru (`keyphrase-distribution`, `internal-links`, `external-links`) dan 5 check Readability.
     - Validasi duplikasi live (termasuk entitas draft/nonaktif berlabel status) & konfirmasi simpan non-blocking (`FR-48`).
     - Pengecekan responsivitas `320px`, `768px`, `1440px` (0 horizontal overflow, target sentuh tombol tab `>= 44px` di mobile, 0 console error, 0 page error).
  2. Buat `tests/e2e/seo-technical-public.spec.js` untuk menguji 7 tipe rute publik versi ID & EN (`/`, `/en`, `/about`, `/en/about`, `/products`, `/en/products`, `/products/:slug`, `/en/products/:slug`, `/news`, `/en/news`, `/news/:slug`, `/en/news/:slug`, `/contact`, `/en/contact`) dan `/sitemap.xml`:
     - Verifikasi `<link rel="canonical">`, `hreflang="id"`, `hreflang="en"`, `hreflang="x-default"` tanpa `?lang=`.
     - Verifikasi JSON-LD parseable (`Organization` & `WebSite` di `/` & `/en`, `AboutPage`/`CollectionPage`/`ContactPage` di halaman statis, `Product` + `BreadcrumbList`, `Article` tanpa `/images/logo.png` + `BreadcrumbList`), 0 console error.
  3. Jalankan gerbang kualitas penuh (`lint`, `lint:views`, `lint:i18n`, seluruh unit test SEO, dan Playwright terkait).
- **Kontrak Data Eksplisit:**
  - 0 console error, 0 uncaught pageerror, 0 horizontal overflow (`scrollWidth <= innerWidth`) pada viewport `320px`, `768px`, dan `1440px`.
- **Referensi Pola:** `tests/e2e/seo-content-analysis.spec.js` dan `tests/test-seo-meta-en-url-e2e.js`.
- **Batasan Negatif:** Dilarang memodifikasi data produksi/snapshot atau mengedit kode aplikasi di luar perbaikan tes; jika ditemukan bug kode, laporkan untuk ditangani pada task terkait.
- **Skill Relevan:** `browser-testing-with-devtools`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint && npm run lint:views && npm run lint:i18n`
  - `node --test tests/test-seo-page-content.js tests/test-seo-readability-links.js tests/test-seo-content-analyzer.js tests/test-seo-analyzer-api.js tests/test-seo-cannibalization.js tests/test-t512-seo-middleware.js tests/test-seo-technical-multilingual.js`
  - `npx playwright test tests/e2e/seo-content-analysis.spec.js tests/e2e/seo-technical-public.spec.js`

---

## 5. Dampak Ukuran Modul & Strategi Pemecahan Terkunci

Hasil pemeriksaan ukuran aktual per `2026-12-12`:
- `.agents/prd/seo-analyzer.md`: **5,919 bytes** (~5.8 KB) -> setelah tambah `FR-49` & `FR-50` diperkirakan **~7.6 KB** (tetap `<= 8 KB`).
- `.agents/tech/seo-analyzer.md`: **7,000 bytes** (~6.8 KB) -> dipecah agar tetap `<= 8 KB`.
- `.agents/prd/seo-security.md`: **7,939 bytes** (~7.8 KB) -> dipecah agar tetap `<= 8 KB`.
- `.agents/tech/seo-security.md`: **7,299 bytes** (~7.1 KB) -> dipecah karena Keputusan `4b` menambah seluruh skema JSON-LD 7 tipe rute.
- `.agents/INDEX.md`: **55 baris** (batas maksimal **60 baris**, sisa ruang **5 baris**).

**Strategi Pemecahan pada Tahap 3 (MERGE) -> `INDEX.md` menjadi 57 baris (tetap `<= 60` baris):**
1. **Pecah `tech/seo-analyzer.md` -> tambah `tech/seo-readability.md` (+1 baris -> 56 baris):**
   - `tech/seo-analyzer.md` (~5.8 KB): Fase 1 (dependensi, DDL `028`, resolver default, parser konten, keyword matcher, cannibalization guard diperluas, API).
   - `tech/seo-readability.md` (~4.5 KB): Fase 2 (5 metrik Readability ID/EN, sebaran keyphrase, audit tautan internal/eksternal, tab WAI-ARIA, CSS `.stg-seo-audit-tab*`, i18n).
   - Baris baru di `INDEX.md`: **SEO Readability & Link Audit (Fase 2)** -> PRD `[prd/seo-analyzer.md]`, Tech `[tech/seo-readability.md]`.
2. **Ekstrak `FR-43` & `FR-45` dari `prd/seo-security.md` ke `prd/settings-seo.md` (+0 baris di `INDEX.md`):**
   - Arahkan baris 47 `INDEX.md` (**Site Settings SEO (5 Halaman & Entitas)**) yang sudah ada ke `[prd/settings-seo.md]`. Ukuran `prd/seo-security.md` turun dari ~7.9 KB menjadi **~6.0 KB** tanpa menambah baris `INDEX.md`.
3. **Pecah detail JSON-LD 7 tipe rute dari `tech/seo-security.md` ke `tech/seo-structured-data.md` (+1 baris -> 57 baris):**
   - `tech/seo-security.md` (~6.2 KB): Routing `/en`, `seoMiddleware`, `sitemap.xml`, `robots.txt`, keamanan Helmet/CSRF/Turnstile/`FR-35`.
   - `tech/seo-structured-data.md` (~3.8 KB): Kontrak `utils/seoSchemaBuilder.js` (`Organization`, `WebSite`, `AboutPage`, `CollectionPage`, `ContactPage`, `Product`, `Article`, `BreadcrumbList`).
   - Baris baru di `INDEX.md`: **SEO Structured Data (JSON-LD)** -> PRD `[prd/seo-security.md]`, Tech `[tech/seo-structured-data.md]`.

---

## 6. Rencana CLOSE
- **Modul yang Tanggal Verifikasinya Diperbarui (`2026-12-xx`):**
  - `.agents/prd/seo-analyzer.md`
  - `.agents/tech/seo-analyzer.md` dan `.agents/tech/seo-readability.md`
  - `.agents/prd/seo-security.md` dan `.agents/prd/settings-seo.md`
  - `.agents/tech/seo-security.md` dan `.agents/tech/seo-structured-data.md`
  - `.agents/INDEX.md`
- **Penghapusan Penanda & Pengarsipan:**
  - Hapus seluruh `[PENDING T-558]` s/d `[PENDING T-566]` pada modul spek terkait.
  - Pindahkan proposal ini dari `changes/` ke `.agents/archive/`.
  - Pindahkan `T-558` s/d `T-566` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md`.
- **Draf 1 Baris `CHANGELOG.md`:**
  - `2026-12-xx | SEO Engine Fase 2: Tab Readability ID/EN terpisah, sebaran keyphrase, audit tautan internal/eksternal, perluasan cannibalization guard ke draft/nonaktif, dan pelengkapan JSON-LD 7 rute publik | T-558..T-566`
