# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 5 Task Open (`T-613` s/d `T-617`), 4 Task Done (`T-609`, `T-610`, `T-611`, `T-612`) — Proposal `changes/2026-12-17_admin-tabs-posts-hero-overlay.md`, Keputusan Terkunci: `1b, 2a, 3b, 4a, 5a`
- **Total Task Selesai Terarsip:** 608 Task (`T-01` s/d `T-608`)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-618**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

### [DONE] `T-609` [Tier: Argon Medium] — Backend Hero Banners: Hapus `overlay_opacity` & Tambah Persistensi Tab `?tab=`
- **File Terdampak (3 file):** `services/pageHeroBannerService.js`, `models/pageHeroBannerModel.js`, `controllers/admin/pageHeroBannerController.js`
- **Langkah Kerja:**
  1. Di `services/pageHeroBannerService.js`, hapus `DEFAULT_OVERLAY_OPACITY`, `normalizeOverlayOpacity`, serta properti `overlay_opacity` dari `buildHeroPayload()` dan ekspor default.
  2. Di `models/pageHeroBannerModel.js`, hapus `'overlay_opacity = ?'` dan nilainya dari `updateByPageKey()` sambil tetap mempertahankan pembaruan judul, subjudul, CTA, `is_active`, dan `image_url`.
  3. Di `controllers/admin/pageHeroBannerController.js`, tambahkan whitelist tab (`hbn-tab-about`, `hbn-tab-products`, `hbn-tab-news`, `hbn-tab-contact`), kirim `activeTab` ke view `index` (default `'hbn-tab-about'` bila query `?tab=` kosong/tidak valid), dan ubah `heroRedirect(res, type, message, pageKey)` agar menyertakan `&tab=hbn-tab-${pageKey}` saat `pageKey` valid pada redirect sukses maupun `validation_error`.
- **Kontrak Data Eksplisit:**
  - `GET /admin/hero-banners?tab=hbn-tab-<pageKey>` -> HTTP `200`, view menerima `activeTab` ter-whitelist.
  - `POST /admin/hero-banners/:pageKey` -> HTTP `302` ke `/admin/hero-banners?success=<msg>&tab=hbn-tab-<pageKey>` (atau `?error=<msg>&tab=hbn-tab-<pageKey>` bila `pageKey` valid; tanpa `&tab=` bila `pageKey` tidak valid).
  - `buildHeroPayload()` menghasilkan tepat 8 field: `{ title_id, title_en, subtitle_id, subtitle_en, cta_text_id, cta_text_en, cta_url, is_active }` (tanpa `overlay_opacity`).
- **Referensi Pola:** `controllers/admin/aboutController.js`, `controllers/admin/homeContentController.js`, `services/pageHeroBannerService.js`.
- **Batasan Negatif:** JANGAN ubah `routes/adminRoutes.js`, view EJS, file CSS, atau berkas migrasi/snapshot (dikerjakan di `T-610`).
- **Skill Relevan (1):** `api-and-interface-design`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node -e "import('./services/pageHeroBannerService.js').then(m => { if ('overlay_opacity' in m || 'normalizeOverlayOpacity' in m) process.exit(1); console.log('OK'); })"`

---

### [DONE] `T-610` [Tier: Hydrogen Medium] — Migrasi DB & Snapshot: Hapus Permanen Kolom `overlay_opacity` pada `page_hero_banners`
- **File Terdampak (3 file):** `database/migrations/031_drop_page_hero_overlay_opacity.sql` *(baru)*, `database/seeds/snapshotSchema.js`, `database/seeds/snapshot.json`
- **Langkah Kerja:**
  1. Buat `database/migrations/031_drop_page_hero_overlay_opacity.sql` dengan guard idempoten `INFORMATION_SCHEMA.COLUMNS` (`TABLE_SCHEMA = DATABASE()`, `TABLE_NAME = 'page_hero_banners'`, `COLUMN_NAME = 'overlay_opacity'`), mengeksekusi `ALTER TABLE page_hero_banners DROP COLUMN overlay_opacity` hanya bila kolom masih ada (`PREPARE`/`EXECUTE`/`DEALLOCATE`).
  2. Di `database/seeds/snapshotSchema.js`, hapus `'overlay_opacity'` dari array `columns` pada entri `name: 'page_hero_banners'`.
  3. Di `database/seeds/snapshot.json`, hapus properti `"overlay_opacity"` dari seluruh 4 record `tables.page_hero_banners` tanpa mengubah tabel lain.
  4. Jalankan `npm run migrate` (2 kali untuk uji idempoten) dan `npm run test:seed`.
- **Kontrak Data Eksplisit:**
  - `page_hero_banners` memiliki 10 kolom di `snapshotSchema.js`: `['page_key', 'title_id', 'title_en', 'subtitle_id', 'subtitle_en', 'image_url', 'cta_text_id', 'cta_text_en', 'cta_url', 'is_active']`.
  - 0 kemunculan `"overlay_opacity"` di `database/seeds/snapshot.json`.
- **Referensi Pola:** `database/migrations/028_add_seo_keywords_to_products_posts.sql`, `database/migrations/030_drop_legacy_leads_table.sql`.
- **Batasan Negatif:** DILARANG mengubah migrasi historis (`004_*`, `011_*`, `020_*`); DILARANG menyertakan data `users` atau `inquiries` di `snapshot.json`.
- **Skill Relevan (1):** `deprecation-and-migration`
- **Verifikasi Deterministik:**
  - `npm run migrate`
  - `npm run test:seed`
  - `npm run lint`

---

### [DONE] `T-611` [Tier: Argon Medium] — Shared Admin Tab Runtime (Event, Keyboard ARIA, Validasi Lintas Tab) & Lokalisasi ID/EN
- **File Terdampak (4 file):** `locales/id.json`, `locales/en.json`, `public/js/admin.js`, `public/js/admin-form-validation.js`
- **Langkah Kerja:**
  1. Tambahkan namespace simetris `admin_post_tabs` dan `admin_hero_tabs` pada `locales/id.json` dan `locales/en.json`.
  2. Di `public/js/admin.js` pada blok `.about-tabs-nav` (`switchAboutTab`), sinkronkan `aria-selected`, `tabindex` (`0` aktif / `-1` non-aktif), navigasi keyboard (`ArrowLeft`, `ArrowRight`, `Home`, `End`), dan pancarkan `document.dispatchEvent(new CustomEvent('admin:tab-changed', { detail: { tabId: targetId, pane: activePane } }))`.
  3. Pastikan pemulihan tab di `public/js/admin.js` memprioritaskan query `?tab=` > `#hash` > `sessionStorage.getItem('active_tab_' + pageKey)` dan hanya menerapkan bila `document.getElementById(initialTab)` ada di DOM.
  4. Di `public/js/admin-form-validation.js`, tingkatkan `ensureFieldVisible(firstErrorField)` dan blok fokus pasca-buka tab agar jika `firstErrorField` adalah `<textarea>` TinyMCE (`window.tinymce && tinymce.get(firstErrorField.id)`), gulir ke `.tox-tinymce` dan panggil `editor.focus()`.
- **Kontrak Data Eksplisit:**
  - Key i18n simetris (ID & EN):
    - `admin_post_tabs`: `nav_aria`, `pub_info`, `content_bilingual`, `seo_og`, `sticky_hint`.
    - `admin_hero_tabs`: `nav_aria`, `about`, `products`, `news`, `contact`, `subtitle`.
  - Event DOM: `CustomEvent('admin:tab-changed', { detail: { tabId: string, pane: HTMLElement | null } })`.
  - Atribut ARIA tab: `role="tablist"`, `role="tab"`, `aria-selected="true|false"`, `aria-controls="<paneId>"`, `role="tabpanel"`, `aria-labelledby="<btnId>"`.
- **Referensi Pola:** `public/js/admin.js` L131–177, `public/js/admin-form-validation.js` L253–327.
- **Batasan Negatif:** JANGAN ubah perilaku tab pada `/admin/about`, `/admin/home-content`, atau `/admin/seo-settings`; JANGAN ubah `public/css/admin/tabs-toggles.css`.
- **Skill Relevan (2):** `antislop`, `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:i18n`

---

### [DONE] `T-612` [Tier: Argon Medium] — Tabulasi 3 Tab + Sticky Bar Form Tambah & Edit Artikel (`/admin/posts/create` & `/:id/edit`)
- **File Terdampak (4 file):** `views/admin/posts/create.ejs`, `views/admin/posts/edit.ejs`, `public/js/admin-editor.js`, `public/js/admin-entity-seo.js`
- **Langkah Kerja:**
  1. Refactor `views/admin/posts/create.ejs` dan `views/admin/posts/edit.ejs` tetap dalam **1 `<form>`** (`action`, `enctype`, `_csrf` identik) memakai `.about-tabs-nav[role="tablist"]` + 3 `.about-tab-btn[role="tab"]` + 3 `.about-tab-pane[role="tabpanel"]` dengan label `t('admin_post_tabs.*')`:
     - **Tab 1 (`post-btn-pub` / `post-tab-pub`):** Tipe Konten (`#type`), Kategori (`#category_id`), Status (`#status`), Jadwal (`#scheduledRow`/`#scheduled_at`), Checkbox `is_headline`, Judul ID (`#title_id`), Judul EN (`#title_en`), URL Slug Kustom (`#slug`), Foto Sampul Media Library (`#post_image_url`).
     - **Tab 2 (`post-btn-content` / `post-tab-content`):** Editor TinyMCE Isi Artikel ID (`#content_id`) & Isi Artikel EN (`#content_en`).
     - **Tab 3 (`post-btn-seo` / `post-tab-seo`):** `include('../../partials/admin-seo-panel', ...)`.
  2. Ganti `.form-actions-bar.adm-post-actions-bar` dengan sticky action bar `.about-sticky-actions` (`t('admin_post_tabs.sticky_hint')`, tombol `Batal` & `Simpan` mempertahankan `aria-label` existing: `Simpan dan publikasikan artikel` / `Simpan perubahan artikel`).
  3. Di `public/js/admin-editor.js`, dengarkan `admin:tab-changed` untuk memicu penyesuaian ukuran container/toolbar TinyMCE (`window.dispatchEvent(new Event('resize'))` + jaga `height: 480`) saat `post-tab-content` aktif.
  4. Di `public/js/admin-entity-seo.js`, dengarkan `admin:tab-changed` agar saat `post-tab-seo` aktif, live preview SERP/OG & hasil SEO Content Analyzer langsung disinkronkan dari `#title_id`, `#title_en`, `#slug`, `#post_image_url`, serta konten TinyMCE `#content_id` & `#content_en`.
- **Kontrak Data Eksplisit:**
  - Seluruh ID & `name` input `<form>` tetap identik (`#type`, `#category_id`, `#status`, `#scheduledRow`, `#scheduled_at`, `name="is_headline"`, `#title_id`, `#title_en`, `#slug`, `#post_image_url`, `#content_id`, `#content_en`, `#post_og_image`).
  - ID tab/pane: `post-btn-pub`/`post-tab-pub`, `post-btn-content`/`post-tab-content`, `post-btn-seo`/`post-tab-seo` dengan `aria-controls` & `aria-labelledby` simetris.
  - 0 inline `style=""` atau `<script>` inline baru (CSP-safe).
- **Referensi Pola:** `views/admin/home-content/index.ejs`, `views/admin/home-content/partials/sticky-actions.ejs`, `views/admin/seo-settings/index.ejs`, `public/js/admin-posts.js`.
- **Batasan Negatif:** JANGAN ubah `views/partials/admin-seo-panel.ejs`, `controllers/admin/postController.js`, `services/postService.js`, atau `public/js/admin-posts.js`.
- **Skill Relevan (2):** `antislop-ui`, `frontend-ui-engineering`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`

---

### [DONE] `T-613` [Tier: Argon Medium] — Tabulasi 4 Tab & Hapus Kontrol `overlay_opacity` pada Admin Hero Banners + Penyelarasan Pratinjau CSS
- **File Terdampak (3 file):** `views/admin/hero-banners/index.ejs`, `public/css/admin/tokens.css`, `public/css/admin/page-content-cms.css`
- **Langkah Kerja:**
  1. Di `views/admin/hero-banners/index.ejs`, perbarui subtitle header memakai `t('admin_hero_tabs.subtitle')` (hapus penyebutan "tingkat kegelapan overlay") dan ubah 4 kartu bertumpuk menjadi 4 tab Growing Underline (`.about-tabs-nav[role="tablist"]` + 4 `.about-tab-btn` + 4 `.about-tab-pane`) dengan state aktif awal mengikuti `activeTab` SSR (`hbn-tab-about` default).
  2. Hapus blok `<select id="overlay_opacity_...">`, wrapper `.form-group`-nya, dan fallback `overlay_opacity`; tata ulang blok Media Picker agar lebar penuh rapi; pertahankan `id="card-<%= cfg.key %>"` dan 1 `<form action="/admin/hero-banners/<%= cfg.key %>" method="POST" enctype="multipart/form-data">` + 1 tombol `Simpan` per tab.
  3. Di `public/css/admin/tokens.css`, tambahkan token pratinjau hero admin (`--adm-hbn-surface-dark`, `--adm-hbn-ambient-green`, `--adm-hbn-top-scrim`, `--adm-hbn-text-shadow`, `--adm-hbn-tag-color`) tanpa merusak 8 token zero-blue wajib.
  4. Di `public/css/admin/page-content-cms.css`, selaraskan `.adm-hbn-preview-mockup` & `.adm-hbn-mockup-overlay` menjadi overlay lokal belakang teks + top scrim tipis (hapus blok hijau gelap penuh & variabel tak terdefinisi `--color-inverse-surface`/`--color-primary-bright`/`--color-text-inverse`), hapus `.adm-post-actions-bar`, jaga file `<= 600` baris dan zero raw hex.
- **Kontrak Data Eksplisit:**
  - ID tab/pane: `hbn-btn-about`/`hbn-tab-about`, `hbn-btn-products`/`hbn-tab-products`, `hbn-btn-news`/`hbn-tab-news`, `hbn-btn-contact`/`hbn-tab-contact` dengan `aria-controls` & `aria-labelledby` simetris.
  - 0 elemen `[name="overlay_opacity"]` di DOM `/admin/hero-banners`.
  - `public/css/admin/page-content-cms.css` `<= 600` baris, 0 raw hex, lolos `tests/test-admin-css-modular.js`.
- **Referensi Pola:** `views/admin/seo-settings/index.ejs`, `public/css/components/home-hero.css` L127–163 (baca-saja).
- **Batasan Negatif:** JANGAN ubah `public/css/admin/tabs-toggles.css`, class bersama `.form-card`/`.form-group`, atau `public/css/components/home-hero.css`.
- **Skill Relevan (2):** `antislop-ui`, `antislop-layoutmobile`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node tests/test-admin-css-modular.js`

---

### [DONE] `T-614` [Tier: Argon Medium] — Penyesuaian CSS Overlay Lokal Hero Banner Sub-Halaman (`page-hero.css`)
- **File Terdampak (2 file):** `public/css/components/page-hero.css`, `public/css/tokens.css` *(opsional bila perlu 1 token kontras breadcrumb/separator; utamakan pakai ulang `--hero-*` eksisting)*
- **Langkah Kerja:**
  1. Di `public/css/components/page-hero.css`, hapus seluruh 4 aturan mati `.page-hero-scrim[data-scrim-level="soft|light|medium|standard"]` serta 3 lapis gradasi gelap penuh (desktop & mobile).
  2. Ubah `.page-hero-scrim` menjadi top scrim tipis navbar berbasis token kanonik `background: var(--hero-overlay-top-scrim) top left / 100% 104px no-repeat;` (`position: absolute; inset: 0; z-index: 1; pointer-events: none;`).
  3. Tambahkan `.page-hero-inner` (`position: relative; z-index: 1; width: fit-content; max-width: 840px;`) dan `.page-hero-inner::before` dengan `background: var(--hero-ambient-green); border-radius: var(--r-pill); opacity: 0.76; filter: blur(90px); transform: scale(1.2); z-index: -1; pointer-events: none;` (desktop) serta override `@media (max-width: 768px)` (`width: 100%; max-width: 100%;` dan `::before` `opacity: 0.82; filter: blur(72px); transform: scale(1.18);`).
  4. Perbarui `.page-hero-title` memakai `text-shadow: var(--hero-heading-text-shadow)`, `.page-hero-desc` memakai `color: var(--color-text-inverse); text-shadow: var(--hero-body-text-shadow)`, dan naikkan kontras `.page-hero .breadcrumbs` (`a`, `.current`, `.separator`) + `text-shadow: var(--hero-body-text-shadow)` agar memenuhi WCAG AA (`>= 4.5:1`).
- **Kontrak Data Eksplisit:**
  - Token wajib dipakai dari `public/css/tokens.css`: `--hero-overlay-top-scrim`, `--hero-ambient-green`, `--hero-heading-text-shadow`, `--hero-body-text-shadow`, `--color-text-inverse`, `--surface-dark-deep`, `--color-primary-dark`, `--r-pill`.
  - Selector & variabel dihapus total: `.page-hero-scrim[data-scrim-level="*"]`, `--hero-scrim-mid`, `--hero-scrim-edge`.
  - Zero raw hex, `<= 600` baris, 0 duplikat `@media`.
- **Referensi Pola:** `public/css/components/home-hero.css` L127–193 & L489–538 (baca-saja), `public/css/tokens.css` L82–91.
- **Batasan Negatif:** **HOMEPAGE DIBEKUKAN TOTAL** — DILARANG mengubah `public/css/components/home-hero.css`, `views/partials/home/*`, `views/public/index.ejs`, atau nilai token `--hero-*` eksisting.
- **Skill Relevan (2):** `antislop-ui`, `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint:views`
  - `node tests/test-public-css-modular.js`

---

### [DONE] `T-615` [Tier: Hydrogen Medium] — Penyeragaman Markup 4 View Publik Hero Banner (`/about`, `/products`, `/news`, `/contact`)
- **File Terdampak (4 file):** `views/public/about.ejs`, `views/public/products.ejs`, `views/public/news.ejs`, `views/public/contact.ejs`
- **Langkah Kerja:**
  1. Di `views/public/about.ejs` dan `views/public/contact.ejs`, hapus logika `userOpacity` & `scrimLevel` serta atribut `data-scrim-level="<%= scrimLevel %>"` dari `.page-hero-scrim`.
  2. Di `views/public/products.ejs` dan `views/public/news.ejs`, hapus kalkulasi `userOpacity`, `midOpacity`, `edgeOpacity`, serta inline `style="background-image:..."` (`heroBgAttr` / `heroBg`); ganti dengan `<img src="<%= heroObj.image_url %>" alt="" class="page-hero-bg-img" fetchpriority="high" decoding="async">` (100% CSP-safe).
  3. Pada keempat view, bungkus seluruh konten teks hero (`nav.breadcrumbs` bila ada, `h1.page-hero-title`, `p.page-hero-desc`, dan tombol CTA `.page-hero-cta-wrap` / `.cf-hero-cta`) di dalam `<div class="page-hero-inner">` di dalam `.container`.
  4. Pertahankan seluruh class existing (`.page-hero*`, `.abt-hero-content`, `.plp-hero-content`, `.nwl-hero-content`, `.cf-hero-content`) serta jaga `about.ejs` & `contact.ejs` tetap `<= 100` baris dengan nesting `<= 2`.
- **Kontrak Data Eksplisit:**
  - 0 kemunculan `overlay_opacity`, `scrimLevel`, `data-scrim-level`, `--hero-scrim-mid`, `--hero-scrim-edge`, maupun inline `style=` pada `.page-hero` di keempat view publik.
  - Struktur seragam: `section.page-hero > img.page-hero-bg-img + div.page-hero-scrim + div.container > div.page-hero-inner`.
- **Referensi Pola:** `views/public/about.ejs` L25–43, `views/partials/home/hero-slide.ejs` (baca-saja).
- **Batasan Negatif:** JANGAN ubah `views/public/index.ejs`, `views/partials/home/*`, `controllers/public/*`, atau section di bawah `.page-hero`.
- **Skill Relevan (1):** `modern-web-guidance`
- **Verifikasi Deterministik:**
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node tests/test-modul12-public.js`

---

### [OPEN] `T-616` [Tier: Argon Medium] — Pembaruan Unit Test & Tes Kontrak Terdampak (`overlay_opacity`, Hero Filter, Dropdown)
- **File Terdampak (4 file):** `tests/test-admin-batch3-services.js`, `tests/test-admin-dropdown-migration.js`, `tests/test-t243-hero-filter.js`, `tests/test-revisi-admin-v1.js`
- **Langkah Kerja:**
  1. Di `tests/test-admin-batch3-services.js`, perbarui test case `3c. updatePageHeroBanner` untuk memverifikasi payload tidak mengirim `overlay_opacity`, URL aman tetap divalidasi, dan `pageHeroBannerController.update` melakukan redirect dengan `&tab=hbn-tab-<pageKey>`.
  2. Di `tests/test-admin-dropdown-migration.js`, hapus entri `views/admin/hero-banners/index.ejs` selector `name="overlay_opacity"`.
  3. Di `tests/test-t243-hero-filter.js`, perbarui asersi CSS & SSR 4 sub-halaman ke kontrak overlay lokal baru (`.page-hero-inner::before` `--hero-ambient-green`, `.page-hero-scrim` `--hero-overlay-top-scrim`, `<img class="page-hero-bg-img">`, 0 inline `style=`, 0 `data-scrim-level`, kontras WCAG AA `>= 4.5:1`).
  4. Di `tests/test-revisi-admin-v1.js`, hapus pengiriman/ekspektasi `overlay_opacity` pada kasus hero banner dan pastikan sisa suite tetap hijau.
- **Kontrak Data Eksplisit:**
  - Keempat berkas tes lulus 100% tanpa `.skip()` (`exit code 0`), serta `npm test` & `npm run test:seed` hijau.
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

### [OPEN] `T-617` [Tier: Argon Medium] — Penyesuaian E2E Eksisting & Suite Playwright Multi-Viewport (Tab Admin & Overlay Publik)
- **File Terdampak (4 file):** `tests/test-entity-seo-e2e.js`, `tests/e2e/seo-content-analysis.spec.js`, `tests/test-t289-posts-views-refactor-qa.js`, `tests/e2e/admin-tabs-hero-overlay.spec.js` *(baru)*
- **Langkah Kerja:**
  1. Pada `tests/test-entity-seo-e2e.js`, `tests/e2e/seo-content-analysis.spec.js`, dan `tests/test-t289-posts-views-refactor-qa.js`, tambahkan klik tab artikel (`button[data-tab="post-tab-pub|post-tab-content|post-tab-seo"]`) sebelum mengisi/memeriksa field terkait pada `/admin/posts/create` dan `/admin/posts/:id/edit`.
  2. Buat `tests/e2e/admin-tabs-hero-overlay.spec.js` (server Express ephemeral `127.0.0.1:0` + `NODE_ENV=test` + penutupan server & DB pool eksplisit) untuk memverifikasi 5 viewport (`320px`, `375px`, `768px`, `1024px`, `1440px`, ID & EN):
     - Form artikel `/admin/posts/create` & `/admin/posts/:id/edit`: 3 tab Growing Underline, sticky bar tampak, target sentuh `>= 44px` di `<= 768px`, auto-slug di Tab 1, toggle jadwal `scheduled`, kedua TinyMCE ID/EN di Tab 2 interaktif (`height > 200px`), SEO live preview/analyzer di Tab 3 sinkron, dan auto-buka tab invalid saat submit kosong.
     - `/admin/hero-banners`: 4 tab Growing Underline, absensi `[name="overlay_opacity"]`, persistensi `?tab=hbn-tab-products` pasca-submit, dan pratinjau mockup tanpa blok hijau penuh.
     - 4 halaman publik (`/about`, `/products`, `/news`, `/contact` + `/en/*`): `<img class="page-hero-bg-img">` termuat (0 broken image), `.page-hero-scrim` & `.page-hero-inner::before` aktif, 0 `[data-scrim-level]`, 0 inline `style` pada `.page-hero`, 0 console error, 0 404 CSS, 0 horizontal overflow.
  3. Verifikasi `tests/test-t244-playwright-audit.js` dan `tests/test-t283-hero-banners-leads-views-refactor-qa.js` tetap kompatibel.
- **Kontrak Data Eksplisit:**
  - Zero `console.error`, zero `pageerror`, zero HTTP `>= 400` aset CSS/JS, `scrollWidth <= clientWidth` di 5 viewport (`320`, `375`, `768`, `1024`, `1440`), tombol tab mobile `height >= 44px`.
- **Referensi Pola:** `tests/test-entity-seo-e2e.js`, `tests/test-admin-css-visual-qa.js`.
- **Batasan Negatif:** JANGAN meninggalkan data dummy di DB setelah tes selesai (wajib cleanup/restore state); JANGAN ubah kode produksi.
- **Skill Relevan (2):** `browser-testing-with-devtools`, `antislop-layoutmobile`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node tests/e2e/admin-tabs-hero-overlay.spec.js`
  - `node tests/test-entity-seo-e2e.js`
