# Proposal Perubahan: Tabulasi Admin Artikel & Hero Banners, Penghapusan Filter Opacity Overlay, serta Overlay Lokal Hero Banner Sub-Halaman

**Tanggal:** 2026-12-17
**Status:** MERGED TO SPEC — SIAP IMPLEMENTASI PER-TASK (`T-609` s/d `T-617`)
**Keputusan Terkunci:** `1b, 2a, 3b, 4a, 5a`
**Ruang Lingkup:** Admin Form Artikel (`/admin/posts/create`, `/admin/posts/:id/edit`), Admin Hero Banners (`/admin/hero-banners`), Migrasi DB & Snapshot `page_hero_banners`, dan Hero Banner 4 Halaman Publik (`/about`, `/products`, `/news`, `/contact`). Homepage (`views/public/index.ejs`, `views/partials/home/*`, `public/css/components/home-hero.css`) **DIBEKUKAN TOTAL**.

---

## 1. Konteks

1. Form tambah/edit artikel (`/admin/posts/create`, `/admin/posts/:id/edit`) dan halaman `/admin/hero-banners` saat ini memanjang secara vertikal sehingga melelahkan untuk dinavigasi, sementara fitur `overlay_opacity` menghasilkan overlay gelap penuh yang meredupkan foto hero sub-halaman.
2. Proposal ini menata ulang kedua halaman admin ke komponen tab resmi *Growing Underline* (`.about-tabs-nav` / `.about-tab-btn` / `.about-tab-pane`), menghapus fitur & kolom DB `overlay_opacity` secara permanen, serta menyelaraskan overlay hero 4 sub-halaman publik & pratinjau admin ke pendekatan *localized glow* belakang teks + top scrim tipis navbar ala Hero Homepage.
3. Seluruh warna merujuk token kanonik (`public/css/tokens.css` & `public/css/admin/tokens.css`), bebas raw hex, bebas inline `style="..."` pada 4 view publik, dan menjaga kontras WCAG AA di atas gambar terang maupun gelap.

---

## 2. Delta Spesifikasi per Modul

### A. `prd/admin-ui-tabs-bulk.md` & `tech/admin-ui-tabs-bulk.md`

- **Kondisi Lama:**
  - `FR-41` hanya mencantumkan `.about-tabs-nav` / `.about-tab-btn` pada halaman About & Home Content (serta SEO Settings di `prd/settings-seo.md`).
  - `public/js/admin.js` berpindah tab tanpa memancarkan event lintas-komponen (`admin:tab-changed`) dan tanpa navigasi keyboard panah antar tab.
- **Kondisi Baru (Lanjutan ID Baru: `FR-43` di `prd/admin-ui-tabs-bulk.md`):**
  - **`FR-43: Tabulasi Form Artikel (3 Tab + Sticky Bar) & Admin Hero Banners (4 Tab Per-Halaman)`:**
    - Form `/admin/posts/create` & `/admin/posts/:id/edit` dipecah menjadi **3 tab** *Growing Underline* dalam **1 `<form>`** (`1. Publikasi & Info`, `2. Konten Artikel (ID/EN)`, `3. SEO & Open Graph`) disertai **sticky action bar** (`Batal` & `Simpan` selalu dapat diakses dari tab mana pun), menjaga kompatibilitas penuh auto-slug, toggle jadwal rilis, Media Picker, TinyMCE ID/EN, live SEO preview/analyzer, dan auto-buka tab saat validasi gagal.
    - Halaman `/admin/hero-banners` mengubah 4 kartu hero halaman (`about`, `products`, `news`, `contact`) menjadi **4 tab** *Growing Underline* dengan **simpan per tab** (1 form & 1 tombol Simpan per halaman) dan persistensi tab aktif pasca-submit melalui query `?tab=hbn-tab-<pageKey>`.
    - Mobile (`<= 768px`): scroll horizontal mulus, target sentuh `>= 44px`, tanpa pemotongan label pada `320px–768px`.
  - **Tech (`tech/admin-ui-tabs-bulk.md`):**
    - `public/js/admin.js` menambahkan atribut ARIA lengkap (`role="tablist"`, `role="tab"`, `aria-controls`, `aria-selected`, `role="tabpanel"`, `aria-labelledby`), navigasi keyboard (`ArrowLeft`, `ArrowRight`, `Home`, `End`), dan `CustomEvent('admin:tab-changed', { detail: { tabId, pane } })`.
    - `public/js/admin-form-validation.js` memastikan `ensureFieldVisible()` membuka tab berisi field invalid dan memfokuskan instance TinyMCE bila field error berada pada editor rich-text.
    - Namespace lokalisasi simetris baru di `locales/id.json` & `locales/en.json`: `admin_post_tabs.*` dan `admin_hero_tabs.*`.

### B. `prd/news.md` & `tech/news.md`

- **Kondisi Lama:**
  - `FR-13` pada `prd/news.md` & §5 pada `tech/news.md` mendeskripsikan form create/edit artikel sebagai 3 kartu vertikal berurutan tanpa tabulasi dengan tombol aksi statis di bawah form.
- **Kondisi Baru:**
  - `FR-13` pada `prd/news.md` menetapkan bahwa form `/admin/posts/create` & `/admin/posts/:id/edit` menggunakan tata letak **3 tab** *Growing Underline* + sticky action bar (`FR-43`) dalam 1 `<form>` dengan seluruh interaksi editorial (auto-slug, jadwal, Media Picker, TinyMCE ID/EN, SEO Analyzer) tetap utuh lintas tab.
  - `tech/news.md` §5 merujuk pembagian 3 tab form artikel (`post-tab-pub`, `post-tab-content`, `post-tab-seo`), pembaruan layout TinyMCE (`public/js/admin-editor.js`) dan sinkronisasi SEO panel (`public/js/admin-entity-seo.js`) saat menerima event `admin:tab-changed`, tanpa mengubah kontrak endpoint `POST /admin/posts` maupun `POST /admin/posts/:id`.

### C. `tech/admin-cms.md` (dan Pemindahan Spek Fitur Dihapus ke Arsip)

- **Kondisi Lama:**
  - Baris tabel `/admin/hero-banners*` di `tech/admin-cms.md` mencantumkan: `Hero banner halaman (clamp overlay_opacity 0..1/fallback 0.60, URL aman, error generik DB)`.
  - `views/admin/hero-banners/index.ejs`, `services/pageHeroBannerService.js`, `models/pageHeroBannerModel.js`, `page_hero_banners` DB, `database/seeds/snapshotSchema.js`, dan `database/seeds/snapshot.json` memproses kolom `overlay_opacity`.
- **Kondisi Baru:**
  - Baris tabel `/admin/hero-banners*` di `tech/admin-cms.md` diperbarui menjadi: `Hero banner 4 halaman bertab Growing Underline (persistensi ?tab=, simpan per tab, validasi URL aman, error generik DB; fitur & kolom DB overlay_opacity dihapus permanen via migrasi 031)`.
  - **Pemindahan Spek Fitur Dihapus ke Arsip (saat Tahap Merge/Close, BUKAN ditandai deprecated):** ketentuan lama kontrol dropdown `overlay_opacity (0.00 - 1.00)`, fungsi `normalizeOverlayOpacity` / `DEFAULT_OVERLAY_OPACITY`, kolom DB `page_hero_banners.overlay_opacity`, serta mekanisme `[data-scrim-level]` dipindahkan ke `.agents/archive/removed-hero-overlay-opacity.md`.

### D. `prd/contact-footer.md`, `tech/contact-footer.md`, `prd/public-about.md`, & `tech/public-about.md`

- **Kondisi Lama:**
  - `FR-26` (`prd/contact-footer.md`), `prd/public-about.md` (Hero & Breadcrumb), `tech/public-about.md`, dan `tech/contact-footer.md` menetapkan `.page-hero-scrim[data-scrim-level]` dengan 3 lapis gradasi gelap penuh (`--hero-scrim-mid`, `--hero-scrim-edge`).
  - `views/public/products.ejs` dan `views/public/news.ejs` masih menggunakan inline `style="background-image: ...; --hero-scrim-mid: ...; --hero-scrim-edge: ...;"`.
- **Kondisi Baru:**
  - **`FR-26` (diperbarui di tempat):** Overlay hero banner 4 sub-halaman publik (`/about`, `/products`, `/news`, `/contact`) menggunakan pendekatan **overlay lokal belakang teks + top scrim tipis navbar** yang selaras 100% dengan Hero Homepage: foto latar tampil jernih/terang, glow hijau gelap terblur melapisi area belakang teks konten & breadcrumbs (`.page-hero-inner::before`) dengan radius/opasitas adaptif di mobile `<= 768px`, ditambah top scrim tipis di area navbar (`.page-hero-scrim`) dan `text-shadow` memadai sehingga navbar transparan, breadcrumbs, judul, subjudul, dan tombol CTA memenuhi WCAG AA (`>= 4.5:1` teks normal, `>= 3.0:1` teks besar) di atas foto terang maupun gelap.
  - `prd/public-about.md`, `tech/public-about.md`, dan `tech/contact-footer.md`: hapus referensi `[data-scrim-level]` dan `overlay_opacity`; seragamkan keempat view publik (`/about`, `/products`, `/news`, `/contact`) memakai `<img class="page-hero-bg-img" fetchpriority="high" decoding="async">` (0 inline `style="..."`, 100% CSP-safe) + `.page-hero-scrim` (top scrim navbar) + wrapper `.page-hero-inner` untuk glow lokal belakang teks.

### E. `tech/admin-ui-css.md` & `tech/public-ui-css.md`

- **Kondisi Lama:**
  - `public/css/admin/page-content-cms.css` (523 baris) memiliki `.adm-hbn-mockup-overlay` berlatar blok hijau gelap penuh dan merujuk variabel yang tidak ada di `public/css/admin/tokens.css` (`--color-inverse-surface`, `--color-primary-bright`, `--color-text-inverse`).
  - `public/css/components/page-hero.css` (172 baris) berisi 4 selector `[data-scrim-level="soft|light|medium|standard"]` dan gradasi gelap penuh berbasis `rgba(...)` mentah tanpa memakai token `--hero-*` di `public/css/tokens.css`.
- **Kondisi Baru:**
  - `tech/admin-ui-css.md`: menambahkan token gelap/scrim pratinjau hero admin di `public/css/admin/tokens.css` (zero raw hex pada modul CSS lain, zero blue hue) dan menyelaraskan `.adm-hbn-preview-mockup` / `.adm-hbn-mockup-overlay` di `public/css/admin/page-content-cms.css` ke overlay lokal belakang teks + top scrim tipis (tetap `<= 600` baris); form artikel memakai ulang `.about-tabs-nav` / `.about-tab-btn` / `.about-tab-pane` & `.about-sticky-actions` dari `tabs-toggles.css` tanpa memodifikasi class bersama lintas halaman.
  - `tech/public-ui-css.md`: `page-hero.css` menghapus 4 selector mati `[data-scrim-level]` dan memakai token kanonik `public/css/tokens.css` (`--hero-overlay-top-scrim`, `--hero-ambient-green`, `--hero-heading-text-shadow`, `--hero-body-text-shadow`, `--color-text-inverse`, `--surface-dark-deep`, `--color-primary-dark`, `--r-pill`), tetap `<= 600` baris dan zero raw hex.

---

## 3. Keputusan Terkunci (Disetujui Azis: `1b, 2a, 3b, 4a, 5a`)

| # | Topik Keputusan | Opsi Terpilih | Implikasi Implementasi |
| :-: | :--- | :--- | :--- |
| **1** | Pembagian tab Form Tambah/Edit Artikel | **1b — 3 Tab** | `1. Publikasi & Info` (Kategori, Status, Jadwal, Headline, Judul ID/EN, Auto-Slug, Foto Sampul), `2. Konten Artikel (ID/EN)` (TinyMCE ID & EN), `3. SEO & Open Graph` (dalam 1 `<form>`). |
| **2** | Tombol aksi Form Artikel & simpan Hero Banners | **2a — Sticky Bar Artikel + Simpan per Tab Hero** | Form Artikel memakai `.about-sticky-actions`; `/admin/hero-banners` tetap 1 `<form>` & 1 tombol `Simpan` per tab dengan persistensi `?tab=`. |
| **3** | Nasib kolom `overlay_opacity` di DB | **3b — Hapus Permanen dari DB & Snapshot** | Migrasi idempoten `031_drop_page_hero_overlay_opacity.sql` (`DROP COLUMN overlay_opacity`) + perbarui `snapshotSchema.js` & `snapshot.json` (dieksekusi setelah backend berhenti merujuk kolom). |
| **4** | Cakupan overlay lokal & pratinjau admin | **4a — Publik (glow lokal + top scrim navbar) + Pratinjau Admin diselaraskan** | `.page-hero-scrim` = top scrim tipis navbar, `.page-hero-inner::before` = glow lokal belakang teks; `.adm-hbn-preview-mockup` di `/admin/hero-banners` diselaraskan memakai token `admin/tokens.css`. |
| **5** | Penyeragaman 4 view publik & mobile `<= 768px` | **5a — Seragamkan ke-4 view + adaptif mobile** | Keempat view (`/about`, `/products`, `/news`, `/contact`) memakai `<img class="page-hero-bg-img">` (hapus inline `style=` di `products.ejs` & `news.ejs`) + `.page-hero-inner` dengan blur/opasitas adaptif di `<= 768px`. |

---

## 4. Rencana Task Final (Medium-Ready — `T-609` s/d `T-617`)

*Penomoran dilanjutkan dari `T-608` (terakhir terarsip di `.agents/3-TASKS.md`). Setiap task berkapasitas 2–4 file dengan urutan dependensi aman (backend dihapus dulu di `T-609` sebelum kolom DB di-drop di `T-610`).*

---

### `T-609` [Tier: Argon Medium] — Backend Hero Banners: Hapus `overlay_opacity` & Tambah Persistensi Tab `?tab=`
- **File Terdampak (3 file):**
  1. `services/pageHeroBannerService.js`
  2. `models/pageHeroBannerModel.js`
  3. `controllers/admin/pageHeroBannerController.js`
- **Langkah Kerja:**
  1. Di `services/pageHeroBannerService.js`, hapus `DEFAULT_OVERLAY_OPACITY`, `normalizeOverlayOpacity`, serta properti `overlay_opacity` dari `buildHeroPayload()` dan ekspor default.
  2. Di `models/pageHeroBannerModel.js`, hapus `'overlay_opacity = ?'` dan nilainya dari `updateByPageKey()` (tetap pertahankan pembaruan kolom judul, subjudul, CTA, `is_active`, dan `image_url`).
  3. Di `controllers/admin/pageHeroBannerController.js`, tambahkan whitelist tab (`hbn-tab-about`, `hbn-tab-products`, `hbn-tab-news`, `hbn-tab-contact`), kirim `activeTab` ke view `index` (default `'hbn-tab-about'` bila query `?tab=` kosong/tidak valid), dan ubah `heroRedirect(res, type, message, pageKey)` agar menyertakan `&tab=hbn-tab-${pageKey}` saat `pageKey` valid pada redirect sukses maupun `validation_error`.
- **Kontrak Data Eksplisit:**
  - `GET /admin/hero-banners?tab=hbn-tab-<pageKey>` -> HTTP `200`, view menerima `activeTab` ter-whitelist.
  - `POST /admin/hero-banners/:pageKey` -> HTTP `302` ke `/admin/hero-banners?success=<msg>&tab=hbn-tab-<pageKey>` (atau `?error=<msg>&tab=hbn-tab-<pageKey>` bila `pageKey` valid; tanpa `&tab=` bila `pageKey` invalid).
  - `buildHeroPayload()` menghasilkan tepat 8 field: `{ title_id, title_en, subtitle_id, subtitle_en, cta_text_id, cta_text_en, cta_url, is_active }` (tanpa `overlay_opacity`).
- **Referensi Pola:** `controllers/admin/aboutController.js` & `controllers/admin/homeContentController.js` (pola redirect `?tab=`), `services/pageHeroBannerService.js` (`ALLOWED_PAGE_KEYS` & `isSafeActionUrl`).
- **Batasan Negatif:** JANGAN ubah `routes/adminRoutes.js`, view EJS, file CSS, atau berkas migrasi/snapshot (dikerjakan di `T-610`).
- **Skill Relevan (1):** `api-and-interface-design`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node -e "import('./services/pageHeroBannerService.js').then(m => { if ('overlay_opacity' in m || 'normalizeOverlayOpacity' in m) process.exit(1); console.log('OK'); })"`

---

### `T-610` [Tier: Hydrogen Medium] — Migrasi DB & Snapshot: Hapus Permanen Kolom `overlay_opacity` pada `page_hero_banners`
- **File Terdampak (3 file):**
  1. `database/migrations/031_drop_page_hero_overlay_opacity.sql` *(baru)*
  2. `database/seeds/snapshotSchema.js`
  3. `database/seeds/snapshot.json`
- **Langkah Kerja:**
  1. Buat `database/migrations/031_drop_page_hero_overlay_opacity.sql` dengan guard idempoten `INFORMATION_SCHEMA.COLUMNS` (`SELECT COUNT(*) ... WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'page_hero_banners' AND COLUMN_NAME = 'overlay_opacity'`), mengeksekusi `ALTER TABLE page_hero_banners DROP COLUMN overlay_opacity` hanya bila kolom masih ada (`PREPARE`/`EXECUTE`/`DEALLOCATE`).
  2. Di `database/seeds/snapshotSchema.js`, hapus `'overlay_opacity'` dari array `columns` pada entri `name: 'page_hero_banners'`.
  3. Di `database/seeds/snapshot.json`, hapus properti `"overlay_opacity"` dari seluruh 4 record pada `tables.page_hero_banners` tanpa mengubah kolom/record tabel lain.
  4. Jalankan `npm run migrate` (verifikasi idempoten 2 kali) dan `npm run test:seed` untuk memastikan integritas skema & snapshot.
- **Kontrak Data Eksplisit:**
  - Tabel `page_hero_banners` pasca-migrasi 031 tidak lagi memiliki kolom `overlay_opacity`; 10 kolom aktif di `snapshotSchema.js`: `['page_key', 'title_id', 'title_en', 'subtitle_id', 'subtitle_en', 'image_url', 'cta_text_id', 'cta_text_en', 'cta_url', 'is_active']`.
  - `snapshot.json` memiliki 0 kemunculan `"overlay_opacity"`.
- **Referensi Pola:** `database/migrations/028_add_seo_keywords_to_products_posts.sql` (pola guard `INFORMATION_SCHEMA.COLUMNS` + `PREPARE`/`EXECUTE`), `database/migrations/030_drop_legacy_leads_table.sql`.
- **Batasan Negatif:** DILARANG mengubah berkas migrasi historis (`004_*`, `011_*`, `020_*`); DILARANG menyertakan data `users` atau `inquiries` di `snapshot.json`.
- **Skill Relevan (1):** `deprecation-and-migration`
- **Verifikasi Deterministik:**
  - `npm run migrate`
  - `npm run test:seed`
  - `npm run lint`

---

### `T-611` [Tier: Argon Medium] — Shared Admin Tab Runtime (Event, Keyboard ARIA, Validasi Lintas Tab) & Lokalisasi ID/EN
- **File Terdampak (4 file):**
  1. `locales/id.json`
  2. `locales/en.json`
  3. `public/js/admin.js`
  4. `public/js/admin-form-validation.js`
- **Langkah Kerja:**
  1. Tambahkan namespace simetris `admin_post_tabs` dan `admin_hero_tabs` pada `locales/id.json` dan `locales/en.json`.
  2. Di `public/js/admin.js` pada blok `.about-tabs-nav` (`switchAboutTab`), sinkronkan `aria-selected`, `tabindex` (`0` aktif / `-1` non-aktif), navigasi keyboard (`ArrowLeft`, `ArrowRight`, `Home`, `End`), dan pancarkan `document.dispatchEvent(new CustomEvent('admin:tab-changed', { detail: { tabId: targetId, pane: activePane } }))`.
  3. Pastikan pemulihan tab di `public/js/admin.js` memprioritaskan query `?tab=` > `#hash` > `sessionStorage.getItem('active_tab_' + pageKey)` dan hanya menerapkan bila `document.getElementById(initialTab)` ada di DOM halaman aktif.
  4. Di `public/js/admin-form-validation.js`, tingkatkan `ensureFieldVisible(firstErrorField)` dan blok fokus pasca-buka tab agar jika `firstErrorField` adalah `<textarea>` yang dikelola TinyMCE (`window.tinymce && tinymce.get(firstErrorField.id)`), gulir ke `.tox-tinymce` dan panggil `editor.focus()`.
- **Kontrak Data Eksplisit:**
  - Key i18n simetris (ID & EN):
    - `admin_post_tabs`: `nav_aria`, `pub_info`, `content_bilingual`, `seo_og`, `sticky_hint`.
    - `admin_hero_tabs`: `nav_aria`, `about`, `products`, `news`, `contact`, `subtitle`.
  - Event DOM: `CustomEvent('admin:tab-changed', { detail: { tabId: string, pane: HTMLElement | null } })`.
  - Atribut ARIA tab: `role="tablist"`, `role="tab"`, `aria-selected="true|false"`, `aria-controls="<paneId>"`, `role="tabpanel"`, `aria-labelledby="<btnId>"`.
- **Referensi Pola:** `public/js/admin.js` L131–177 (`switchAboutTab`), `public/js/admin-form-validation.js` L253–327 (`ensureFieldVisible` & `validateForm`).
- **Batasan Negatif:** JANGAN ubah perilaku tab pada `/admin/about`, `/admin/home-content`, atau `/admin/seo-settings`; JANGAN ubah `public/css/admin/tabs-toggles.css`.
- **Skill Relevan (2):** `antislop`, `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:i18n`

---

### `T-612` [Tier: Argon Medium] — Tabulasi 3 Tab + Sticky Bar Form Tambah & Edit Artikel (`/admin/posts/create` & `/:id/edit`)
- **File Terdampak (4 file):**
  1. `views/admin/posts/create.ejs`
  2. `views/admin/posts/edit.ejs`
  3. `public/js/admin-editor.js`
  4. `public/js/admin-entity-seo.js`
- **Langkah Kerja:**
  1. Refactor `views/admin/posts/create.ejs` dan `views/admin/posts/edit.ejs` tetap dalam **1 `<form>`** (`action`, `enctype`, `_csrf` identik) memakai `.about-tabs-nav[role="tablist"]` + 3 `.about-tab-btn[role="tab"]` + 3 `.about-tab-pane[role="tabpanel"]` dengan label dari `t('admin_post_tabs.*')`:
     - **Tab 1 (`post-btn-pub` / `post-tab-pub` — `1. Publikasi & Info`):** Tipe Konten (`#type`), Kategori (`#category_id`), Status (`#status`), Jadwal (`#scheduledRow`/`#scheduled_at`), Checkbox `is_headline`, Judul ID (`#title_id`), Judul EN (`#title_en`), URL Slug Kustom (`#slug`, berdampingan satu tab dengan `#title_id` agar auto-slug langsung terlihat), dan Foto Sampul Media Library (`#post_image_url`).
     - **Tab 2 (`post-btn-content` / `post-tab-content` — `2. Konten Artikel (ID/EN)`):** Editor TinyMCE Isi Artikel ID (`#content_id`) & Isi Artikel EN (`#content_en`).
     - **Tab 3 (`post-btn-seo` / `post-tab-seo` — `3. SEO & Open Graph`):** `include('../../partials/admin-seo-panel', ...)` tanpa mengubah partial.
  2. Ganti `.form-actions-bar.adm-post-actions-bar` dengan sticky action bar `.about-sticky-actions` (teks status `t('admin_post_tabs.sticky_hint')`, tombol `Batal` & `Simpan` dengan `aria-label` persis seperti sebelumnya: `Simpan dan publikasikan artikel` pada create, `Simpan perubahan artikel` pada edit).
  3. Di `public/js/admin-editor.js`, dengarkan event `admin:tab-changed` untuk memicu penyesuaian ukuran container/toolbar TinyMCE (`window.dispatchEvent(new Event('resize'))` + jaga `height: 480`) saat `post-tab-content` menjadi aktif sehingga kedua editor TinyMCE ID/EN tampil penuh tanpa terpotong.
  4. Di `public/js/admin-entity-seo.js`, dengarkan `admin:tab-changed` agar saat `post-tab-seo` dibuka, live preview SERP/OG & hasil SEO Content Analyzer langsung disinkronkan dari `#title_id`, `#title_en`, `#slug`, `#post_image_url`, serta konten TinyMCE `#content_id` & `#content_en`.
- **Kontrak Data Eksplisit:**
  - Seluruh ID & `name` input `<form>` tidak berubah (`#type`, `#category_id`, `#status`, `#scheduledRow`, `#scheduled_at`, `name="is_headline"`, `#title_id`, `#title_en`, `#slug`, `#post_image_url`, `#content_id`, `#content_en`, `#post_og_image`).
  - ID tab/pane: `post-btn-pub`/`post-tab-pub`, `post-btn-content`/`post-tab-content`, `post-btn-seo`/`post-tab-seo` dengan `aria-controls` & `aria-labelledby` simetris.
  - Tanpa inline `style=""` atau `<script>` inline baru (CSP-safe).
- **Referensi Pola:** `views/admin/home-content/index.ejs`, `views/admin/home-content/partials/sticky-actions.ejs`, `views/admin/seo-settings/index.ejs`, `public/js/admin-posts.js`.
- **Batasan Negatif:** JANGAN ubah `views/partials/admin-seo-panel.ejs`, `controllers/admin/postController.js`, `services/postService.js`, atau `public/js/admin-posts.js` (tetap kompatibel karena `#title_id`, `#slug`, `#status`, `#scheduledRow` berada dalam 1 tab dan ID tidak berubah).
- **Skill Relevan (2):** `antislop-ui`, `frontend-ui-engineering`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`

---

### `T-613` [Tier: Argon Medium] — Tabulasi 4 Tab & Hapus Kontrol `overlay_opacity` pada Admin Hero Banners + Penyelarasan Pratinjau CSS
- **File Terdampak (3 file):**
  1. `views/admin/hero-banners/index.ejs`
  2. `public/css/admin/tokens.css`
  3. `public/css/admin/page-content-cms.css`
- **Langkah Kerja:**
  1. Di `views/admin/hero-banners/index.ejs`, perbarui subtitle header memakai `t('admin_hero_tabs.subtitle')` (menghapus penyebutan "tingkat kegelapan overlay") dan ubah 4 kartu bertumpuk menjadi 4 tab *Growing Underline* (`.about-tabs-nav[role="tablist"]` + 4 `.about-tab-btn` + 4 `.about-tab-pane`) dengan tab aktif awal mengikuti `activeTab` SSR (`hbn-tab-about` default).
  2. Hapus blok `<select id="overlay_opacity_...">`, wrapper `.form-group`-nya, dan properti default `overlay_opacity` di `views/admin/hero-banners/index.ejs`; tata ulang blok Media Picker agar menempati lebar penuh yang proporsional; pertahankan `id="card-<%= cfg.key %>"` dan 1 `<form action="/admin/hero-banners/<%= cfg.key %>" method="POST" enctype="multipart/form-data">` + 1 tombol `Simpan` per tab.
  3. Di `public/css/admin/tokens.css`, tambahkan token pratinjau hero admin (`--adm-hbn-surface-dark`, `--adm-hbn-ambient-green`, `--adm-hbn-top-scrim`, `--adm-hbn-text-shadow`, `--adm-hbn-tag-color`) tanpa mengubah 8 token zero-blue wajib.
  4. Di `public/css/admin/page-content-cms.css`, selaraskan `.adm-hbn-preview-mockup`, `.adm-hbn-mockup-overlay`, dan elemen glow lokal pratinjau (menghapus blok hijau gelap penuh `rgba(0, 87, 63, 0.65)` serta variabel tak terdefinisi `--color-inverse-surface`, `--color-primary-bright`, `--color-text-inverse`), hapus `.adm-post-actions-bar` yang tidak terpakai bila tergantikan `.about-sticky-actions`, jaga file `<= 600` baris dan zero raw hex.
- **Kontrak Data Eksplisit:**
  - ID tab/pane: `hbn-btn-about`/`hbn-tab-about`, `hbn-btn-products`/`hbn-tab-products`, `hbn-btn-news`/`hbn-tab-news`, `hbn-btn-contact`/`hbn-tab-contact` dengan `aria-controls` & `aria-labelledby` simetris.
  - 0 elemen `[name="overlay_opacity"]` di DOM `/admin/hero-banners`.
  - `public/css/admin/page-content-cms.css` `<= 600` baris, 0 raw hex, lolos `tests/test-admin-css-modular.js`.
- **Referensi Pola:** `views/admin/seo-settings/index.ejs` (loop tab + ARIA), `public/css/components/home-hero.css` L127–163 (baca-saja pola glow lokal & top scrim).
- **Batasan Negatif:** JANGAN ubah `public/css/admin/tabs-toggles.css`, class bersama `.form-card`/`.form-group`, atau `public/css/components/home-hero.css`.
- **Skill Relevan (2):** `antislop-ui`, `antislop-layoutmobile`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node tests/test-admin-css-modular.js`

---

### `T-614` [Tier: Argon Medium] — Penyesuaian CSS Overlay Lokal Hero Banner Sub-Halaman (`page-hero.css`)
- **File Terdampak (2 file):**
  1. `public/css/components/page-hero.css`
  2. `public/css/tokens.css` *(opsional — hanya bila diperlukan 1 token kontras breadcrumb/separator sub-page; utamakan pakai ulang token `--hero-*` eksisting)*
- **Langkah Kerja:**
  1. Di `public/css/components/page-hero.css`, hapus seluruh 4 aturan mati `.page-hero-scrim[data-scrim-level="soft|light|medium|standard"]` serta 3 lapis gradasi gelap penuh yang menutup foto latar (baik desktop maupun `@media (max-width: 768px)`).
  2. Ubah `.page-hero-scrim` menjadi top scrim tipis navbar berbasis token kanonik `background: var(--hero-overlay-top-scrim) top left / 100% 104px no-repeat;` (`position: absolute; inset: 0; z-index: 1; pointer-events: none;`) di desktop & mobile, 100% konsisten dengan `.hero-slider > .hero-grad`.
  3. Tambahkan `.page-hero-inner` (`position: relative; z-index: 1; width: fit-content; max-width: 840px;`) dan `.page-hero-inner::before` dengan `content: ''; position: absolute; inset: 0; border-radius: var(--r-pill); background: var(--hero-ambient-green); opacity: 0.76; filter: blur(90px); transform: scale(1.2); z-index: -1; pointer-events: none;` (desktop) serta override `@media (max-width: 768px)` (`width: 100%; max-width: 100%;` dan `.page-hero-inner::before` `opacity: 0.82; filter: blur(72px); transform: scale(1.18);`).
  4. Perbarui `.page-hero-title` memakai `text-shadow: var(--hero-heading-text-shadow)`, `.page-hero-desc` memakai `color: var(--color-text-inverse); text-shadow: var(--hero-body-text-shadow)`, dan naikkan kontras `.page-hero .breadcrumbs` (`a`, `.current`, `.separator`) disertai `text-shadow: var(--hero-body-text-shadow)` sehingga seluruh teks & tautan memenuhi WCAG AA (`>= 4.5:1`) di atas foto terang maupun gelap.
- **Kontrak Data Eksplisit:**
  - Token wajib dipakai dari `public/css/tokens.css`: `--hero-overlay-top-scrim`, `--hero-ambient-green`, `--hero-heading-text-shadow`, `--hero-body-text-shadow`, `--color-text-inverse`, `--surface-dark-deep`, `--color-primary-dark`, `--r-pill`.
  - Selector & custom property dihapus total: `.page-hero-scrim[data-scrim-level="*"]`, `--hero-scrim-mid`, `--hero-scrim-edge`.
  - Zero raw hex, `<= 600` baris, 0 duplikat `@media`.
- **Referensi Pola:** `public/css/components/home-hero.css` L127–193 & L489–538 (baca-saja), `public/css/tokens.css` L82–91.
- **Batasan Negatif:** **HOMEPAGE DIBEKUKAN TOTAL** — DILARANG mengubah `public/css/components/home-hero.css`, `views/partials/home/*`, atau `views/public/index.ejs`; DILARANG mengubah nilai token `--hero-*` eksisting yang dipakai Homepage.
- **Skill Relevan (2):** `antislop-ui`, `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint:views`
  - `node tests/test-public-css-modular.js`

---

### `T-615` [Tier: Hydrogen Medium] — Penyeragaman Markup 4 View Publik Hero Banner (`/about`, `/products`, `/news`, `/contact`)
- **File Terdampak (4 file):**
  1. `views/public/about.ejs`
  2. `views/public/products.ejs`
  3. `views/public/news.ejs`
  4. `views/public/contact.ejs`
- **Langkah Kerja:**
  1. Di `views/public/about.ejs` dan `views/public/contact.ejs`, hapus logika `userOpacity` & `scrimLevel` serta atribut `data-scrim-level="<%= scrimLevel %>"` dari `.page-hero-scrim`.
  2. Di `views/public/products.ejs` dan `views/public/news.ejs`, hapus kalkulasi `userOpacity`, `midOpacity`, `edgeOpacity`, serta atribut inline `style="background-image:..."` (`heroBgAttr` / `heroBg`); ganti dengan `<img src="<%= heroObj.image_url %>" alt="" class="page-hero-bg-img" fetchpriority="high" decoding="async">` di dalam `<section class="page-hero ...">` (100% CSP-safe).
  3. Pada keempat view (`about`, `products`, `news`, `contact`), bungkus seluruh elemen teks hero (termasuk `<nav class="breadcrumbs">` bila ada, `h1.page-hero-title`, `p.page-hero-desc`, dan tombol CTA `.page-hero-cta-wrap` / `.cf-hero-cta`) di dalam `<div class="page-hero-inner">` di dalam `.container` agar glow lokal `.page-hero-inner::before` melapisi seluruh teks & breadcrumbs secara merata.
  4. Pertahankan seluruh class existing (`.page-hero`, `.page-hero--has-bg`, `.page-hero-bg-img`, `.page-hero-scrim`, `.page-hero-content`, `.abt-hero-content`, `.plp-hero-content`, `.nwl-hero-content`, `.cf-hero-content`, `.page-hero-title`, `.page-hero-desc`) serta jaga `about.ejs` & `contact.ejs` tetap `<= 100` baris dengan nesting `<= 2`.
- **Kontrak Data Eksplisit:**
  - 0 kemunculan `overlay_opacity`, `scrimLevel`, `data-scrim-level`, `--hero-scrim-mid`, `--hero-scrim-edge`, maupun inline `style=` pada `.page-hero` di keempat view publik.
  - Keempat view merender struktur identik: `section.page-hero > img.page-hero-bg-img + div.page-hero-scrim + div.container > div.page-hero-inner`.
- **Referensi Pola:** `views/public/about.ejs` L25–43 (`<img class="page-hero-bg-img">`), `views/partials/home/hero-slide.ejs` (pola `.hero-inner` baca-saja).
- **Batasan Negatif:** JANGAN ubah `views/public/index.ejs`, `views/partials/home/*`, `controllers/public/*`, atau section di bawah `.page-hero`.
- **Skill Relevan (1):** `modern-web-guidance`
- **Verifikasi Deterministik:**
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node tests/test-modul12-public.js`

---

### `T-616` [Tier: Argon Medium] — Pembaruan Unit Test & Tes Kontrak Terdampak (`overlay_opacity`, Hero Filter, Dropdown)
- **File Terdampak (4 file):**
  1. `tests/test-admin-batch3-services.js`
  2. `tests/test-admin-dropdown-migration.js`
  3. `tests/test-t243-hero-filter.js`
  4. `tests/test-revisi-admin-v1.js`
- **Langkah Kerja:**
  1. Di `tests/test-admin-batch3-services.js`, perbarui test case `3c. updatePageHeroBanner` agar memverifikasi payload TIDAK mengirim `overlay_opacity`, URL aman tetap divalidasi, dan `pageHeroBannerController.update` melakukan redirect dengan query `&tab=hbn-tab-<pageKey>`.
  2. Di `tests/test-admin-dropdown-migration.js`, hapus entri `views/admin/hero-banners/index.ejs` selector `name="overlay_opacity"`.
  3. Di `tests/test-t243-hero-filter.js`, perbarui asersi CSS & SSR 4 sub-halaman ke kontrak overlay lokal baru: verifikasi `.page-hero-inner::before` (`--hero-ambient-green`), `.page-hero-scrim` (`--hero-overlay-top-scrim`), `<img class="page-hero-bg-img">` di 4 halaman, 0 inline `style=`, 0 `data-scrim-level`, dan kalkulasi kontras WCAG AA (`>= 4.5:1`).
  4. Di `tests/test-revisi-admin-v1.js`, hapus pengiriman/ekspektasi `overlay_opacity` pada kasus hero banner dan pastikan sisa suite tetap hijau.
- **Kontrak Data Eksplisit:**
  - Keempat berkas tes lulus 100% tanpa `.skip()` (`exit code 0`), serta `npm test` & `npm run test:seed` tetap hijau.
- **Referensi Pola:** `tests/test-admin-batch3-services.js` L290–335, `tests/test-t243-hero-filter.js` L1–120.
- **Batasan Negatif:** JANGAN melemahkan asersi keamanan/kontras atau menambah `.skip()`; JANGAN ubah kode produksi pada task ini.
- **Skill Relevan (1):** `test-driven-development`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch3-services.js`
  - `node tests/test-admin-dropdown-migration.js`
  - `node tests/test-t243-hero-filter.js`
  - `npm test`

---

### `T-617` [Tier: Argon Medium] — Penyesuaian E2E Eksisting & Suite Playwright Multi-Viewport (Tab Admin & Overlay Publik)
- **File Terdampak (4 file):**
  1. `tests/test-entity-seo-e2e.js`
  2. `tests/e2e/seo-content-analysis.spec.js`
  3. `tests/test-t289-posts-views-refactor-qa.js`
  4. `tests/e2e/admin-tabs-hero-overlay.spec.js` *(baru)*
- **Langkah Kerja:**
  1. Pada `tests/test-entity-seo-e2e.js`, `tests/e2e/seo-content-analysis.spec.js`, dan `tests/test-t289-posts-views-refactor-qa.js`, tambahkan klik tab artikel (`button[data-tab="post-tab-pub"]`, `post-tab-content`, `post-tab-seo`) sebelum mengisi/memeriksa field terkait pada `/admin/posts/create` dan `/admin/posts/:id/edit`.
  2. Buat `tests/e2e/admin-tabs-hero-overlay.spec.js` (server Express ephemeral `127.0.0.1:0` + `NODE_ENV=test` + penutupan server & DB pool eksplisit) untuk memverifikasi pada 5 viewport (`320px`, `375px`, `768px`, `1024px`, `1440px`, ID & EN):
     - Form artikel `/admin/posts/create` & `/admin/posts/:id/edit`: 3 tab Growing Underline, sticky action bar selalu tampak, target sentuh `>= 44px` di `<= 768px`, auto-slug di Tab 1, toggle jadwal `scheduled`, kedua TinyMCE ID/EN di Tab 2 interaktif (`height > 200px`), SEO live preview/analyzer di Tab 3 sinkron, dan auto-buka tab invalid saat submit kosong dari Tab 2/3.
     - `/admin/hero-banners`: 4 tab Growing Underline, absensi `[name="overlay_opacity"]`, persistensi `?tab=hbn-tab-products` pasca-submit, dan pratinjau mockup tanpa blok hijau penuh.
     - 4 halaman publik (`/about`, `/products`, `/news`, `/contact` + versi `/en/*`): `<img class="page-hero-bg-img">` termuat (0 broken image), `.page-hero-scrim` (top scrim) & `.page-hero-inner::before` (glow lokal) aktif, 0 `[data-scrim-level]`, 0 inline `style` pada `.page-hero`, 0 console error, 0 404 CSS, 0 horizontal overflow.
  3. Verifikasi `tests/test-t244-playwright-audit.js` dan `tests/test-t283-hero-banners-leads-views-refactor-qa.js` tetap kompatibel.
- **Kontrak Data Eksplisit:**
  - Zero `console.error`, zero `pageerror`, zero HTTP `>= 400` aset CSS/JS, `scrollWidth <= clientWidth` di semua 5 viewport (`320`, `375`, `768`, `1024`, `1440`), tombol tab mobile `height >= 44px`.
- **Referensi Pola:** `tests/test-entity-seo-e2e.js` (setup server lokal & helper login session), `tests/test-admin-css-visual-qa.js` (matriks 5 viewport).
- **Batasan Negatif:** JANGAN meninggalkan data artikel/hero dummy di DB setelah tes selesai (wajib cleanup/restore state); JANGAN ubah kode produksi.
- **Skill Relevan (2):** `browser-testing-with-devtools`, `antislop-layoutmobile`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node tests/e2e/admin-tabs-hero-overlay.spec.js`
  - `node tests/test-entity-seo-e2e.js`

---

## 5. Dampak Ukuran Modul & `.agents/INDEX.md`

| Dokumen | Ukuran Saat Ini | Batas | Status & Usulan |
| :--- | :---: | :---: | :--- |
| `.agents/INDEX.md` | **59 baris** | 60 baris | **Mendekati batas (59/60).** Jangan tambah baris modul baru pada siklus ini. |
| `.agents/prd/admin-ui-tabs-bulk.md` | 6.522 B (~6,4 KB) | ~8 KB | Aman untuk penambahan `FR-43` ringkas (+~0,8 KB -> ~7,3 KB). |
| `.agents/tech/admin-ui-tabs-bulk.md` | 7.232 B (~7,1 KB) | ~8 KB | Aman bila delta tab artikel/hero ditulis padat (+~0,6 KB -> ~7,8 KB). |
| `.agents/prd/news.md` | 7.870 B (~7,7 KB) | ~8 KB | **Mendekati 8 KB.** Batasi pembaruan `FR-13` menjadi 1–2 kalimat rujukan silang ke `FR-43` di `prd/admin-ui-tabs-bulk.md` agar tetap `<= 8 KB`. |
| `.agents/tech/news.md` | **8.533 B (~8,3 KB)** | ~8 KB | **Melewati 8 KB (pra-ada).** Saat Merge, ringkas §5 & §7–§9 (menghapus duplikasi dengan `tech/news-card.md`) agar turun `< 8 KB` tanpa menambah baris di `INDEX.md`. |
| `.agents/tech/admin-cms.md` | 5.578 B (~5,4 KB) | ~8 KB | Aman (pengeditan 1 baris di tabel rute, ukuran tetap ~5,5 KB). |
| `.agents/prd/public-about.md` & `tech/public-about.md` | 6.259 B & 6.719 B | ~8 KB | Aman (penggantian di tempat, ukuran relatif netral). |
| `.agents/prd/contact-footer.md` & `tech/contact-footer.md` | 6.466 B & 7.736 B | ~8 KB | Aman (penggantian `FR-26` & §Hero Scrim di tempat, ukuran tetap `< 8 KB`). |
| `.agents/tech/admin-ui-css.md` | **8.052 B (~7,9 KB)** | ~8 KB | **Di ambang batas.** Update di tempat (net-zero byte); bila tumbuh saat Merge, pindahkan daftar 18 class mati §5 ke `.agents/archive/`. |
| `.agents/tech/public-ui-css.md` | **10.463 B (~10,2 KB)** | ~8 KB | **Melewati 8 KB (pra-ada).** Saat Merge, pindahkan katalog 70 class mati historis §5 ke `.agents/archive/public-css-removed-classes.md` sehingga berkas turun ke `~7 KB` tanpa menambah baris di `INDEX.md`. |

---

## 6. Rencana CLOSE (Setelah Seluruh Task `T-609`..`T-617` `[DONE]`)

1. **Verifikasi Gerbang Kualitas Penuh:** Jalankan `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, `npm test`, `node tests/test-admin-css-modular.js`, `node tests/test-public-css-modular.js`, `node tests/test-t243-hero-filter.js`, dan `node tests/e2e/admin-tabs-hero-overlay.spec.js`.
2. **Pembersihan Penanda & Arsip:**
   - Hapus seluruh penanda `[PENDING T-609..T-617]` di modul `prd/` & `tech/`.
   - Pindahkan spesifikasi lama fitur dihapus (`overlay_opacity`, kolom DB `page_hero_banners.overlay_opacity`, & `[data-scrim-level]`) ke `.agents/archive/removed-hero-overlay-opacity.md`.
   - Pindahkan proposal ini ke `.agents/archive/2026-12-17_admin-tabs-posts-hero-overlay.md`.
   - Arsipkan task `T-609` s/d `T-617` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md`.
3. **Pembaruan Tanggal Verifikasi pada Modul Terkait & `.agents/INDEX.md`:**
   - `prd/admin-ui-tabs-bulk.md`, `tech/admin-ui-tabs-bulk.md`
   - `prd/news.md`, `tech/news.md`
   - `tech/admin-cms.md`
   - `prd/public-about.md`, `tech/public-about.md`
   - `prd/contact-footer.md`, `tech/contact-footer.md`
   - `tech/admin-ui-css.md`, `tech/public-ui-css.md`
   - `.agents/INDEX.md` (kolom `Verifikasi` baris modul di atas + ringkasan jumlah task terarsip)
4. **Draf 1 Baris `.agents/CHANGELOG.md`:**
   - `| 2026-12-17 | Tabulasi Growing Underline 3 tab form artikel & 4 tab hero banners, hapus permanen fitur & kolom DB overlay_opacity, serta overlay lokal hero 4 sub-halaman publik ala homepage | T-609..T-617 |`
