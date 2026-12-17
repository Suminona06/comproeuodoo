Status: ACTIVE | Terakhir diverifikasi: 2026-12-14 | Kode: controllers/public/postController.js, services/publicPostService.js, controllers/admin/postController.js, controllers/admin/postCategoryController.js, services/postService.js, services/postCategoryService.js, utils/slugHelper.js, models/slugRedirectModel.js

# Tech Spec: Modul Berita & Publikasi (News & Articles)

## 1. Arsitektur & Komponen
Modul Berita mengelola publikasi korporat melalui editor TinyMCE, kategorisasi, kompresi sampul otomatis, HTTP 301 Redirect slug, serta penyajian portal `/news` (SSR + Fetch API) dengan arsitektur berlapis `postController` -> `services/publicPostService.js` -> Model. Rincian teknis halaman detail (`/news/:slug`) berada pada [tech/news-detail.md](news-detail.md).

---

## 2. Rute & Controller

| Method | Path | Controller / Handler | Middleware | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/news` | `postController.index` (`publicPostService`) | `seoMiddleware`, `i18nMiddleware` | Portal berita & headline; JSON jika fetch/ajax; fallback 500 simetris (`headlinePosts: []`, `heroBanner: null`) & judul via `t(...)` |
| `GET` | `/news/:slug` | `postController.detail` (`publicPostService`) | `seoMiddleware`, `i18nMiddleware` | Detail artikel G2 / cek 301 (lihat `tech/news-detail.md`) |
| `GET` | `/admin/posts` | `admin/postController.index` (`postService`) | `requireAuth`, `roleMiddleware(['superadmin','admin','editor'])` | Daftar artikel admin |
| `POST` | `/admin/posts` | `admin/postController.store` (`postService`) | `requireAuth`, `roleMiddleware`, `uploadMedia` | Simpan artikel baru |
| `POST` | `/admin/posts/bulk-delete` | `admin/postController.bulkDestroy` (`postService`) | `requireAuth`, `roleMiddleware` | Hapus massal artikel + `slug_redirects` & storage |
| `POST` | `/admin/posts/:id` | `admin/postController.update` (`postService`) | `requireAuth`, `roleMiddleware`, `uploadMedia` | Update artikel & catat slug 301 |
| `POST` | `/admin/posts/upload-image` | `admin/postController.uploadEditorImage` (`postService`) | `requireAuth`, `roleMiddleware`, `uploadMedia` | Upload gambar TinyMCE |
| `GET/POST`| `/admin/post-categories*` | `postCategoryController.*` (`postCategoryService`) | `requireAuth`, `roleMiddleware` | Kelola kategori berita & `/bulk-delete` |

---

## 3. Skema Data Terkait

### A. Tabel `posts`
*File Migrasi:* `database/migrations/001_create_initial_schema.sql`, `003_upgrade_v2_schema.sql`
- Kolom: `id` (INT PK), `category_id` (INT FK), `title_id` / `title_en` (VARCHAR 255), `slug` (VARCHAR 191 UNIQUE), `excerpt_id` / `excerpt_en` (TEXT), `content_id` / `content_en` (LONGTEXT), `cover_image` (VARCHAR 500), `is_headline` (TINYINT(1) DEFAULT 0), `status` (ENUM 'draft','published','archived'), `published_at` (DATETIME), `meta_*`, `og_image`, `canonical_url`, `robots`.

### B. Tabel `post_categories` & `slug_redirects`
- `post_categories`: `id`, `name_id`, `name_en`, `slug`, `type` (`news`, `press`, `blog`), `sort_order`.
- `slug_redirects`: `id`, `entity_type`, `entity_id`, `old_slug`, `new_slug`, `created_at`.

---

## 4. Alur Logika Custom Slug & Auto Redirect 301
1. `services/postService.js` (dipanggil dari `admin/postController`) menangani validasi format slug ketat (`formatSlug` terisolasi) & keunikan slug, sanitasi HTML TinyMCE (`sanitizeArticleHtml`), upload/hapus cover WebP & gambar TinyMCE, guard `not_found` pada `destroy`, invalidasi sitemap, serta pencatatan entri baru ke `slug_redirects` dan pembaruan rantai redirect lama agar menunjuk langsung ke `new_slug` saat `slug` berubah pada `update`.
2. Pada `postController.detail`: jika artikel tidak ditemukan, cek `slugRedirectModel.findByOldSlug('post', slug)`. Jika ada, kirim HTTP `301 Moved Permanently` ke `/news/${redirect.new_slug}`.

---

## 5. Keamanan, Sanitasi & Validasi
- Konten HTML disanitasi menggunakan `sanitize-html` di server sebelum disimpan.
- Query parameter (`type`, `category`, `search`, `page`) divalidasi whitelist di server.
- `services/postCategoryService.js` memakai `utils/slugHelper.js` untuk normalisasi slug kategori, menerapkan guard `NaN` pada `sort_order`, memvalidasi whitelist `type` (`['berita', 'blog']`) selaras `postCategoryModel` pada `index`/`store`/`update`, serta menerapkan guard `not_found` pada `destroy`.
- Validasi SEO artikel (`meta_title_* <= 70`, `meta_description_* <= 160`, `og_image` whitelist) via `utils/entitySeoHelper.js` di `postService.js`; `body.image_url` wajib lolos `sanitizeSafePath()` (`400`) & pembersihan berkas via `deleteOrphanUploadFile()` ([tech/admin-auth-security.md](admin-auth-security.md)).
- **Form Artikel 3 Tab (`views/admin/posts/{create,edit}.ejs`) `[PENDING T-612]`:** Satu `<form>` dengan 3 `.about-tab-pane` (`post-tab-pub`: Publikasi, Judul ID/EN, Slug, Sampul; `post-tab-content`: TinyMCE `#content_id`/`#content_en`; `post-tab-seo`: `views/partials/admin-seo-panel.ejs`) + `.about-sticky-actions`. `admin-editor.js` & `admin-entity-seo.js` mendengarkan `admin:tab-changed` untuk refresh layout TinyMCE & sinkronisasi preview/analyzer SEO ([tech/settings-seo.md](settings-seo.md), [tech/admin-ui-tabs-bulk.md](admin-ui-tabs-bulk.md)).

---

## 6. Detail Artikel (`/news/:slug`)
- Seluruh struktur `.nwd-*`, breadcrumb mandiri, `.nwd-prose`, `public/js/news-detail.js`, serta integrasi SweetAlert2 Toast 2 detik (`useSweetAlert: true`) didokumentasikan pada sub-modul [tech/news-detail.md](news-detail.md).

---

## 7. Struktur Section, Latar Selang-Seling, & Komponen Kartu Bersama
- **Pemecahan 2 Section (`views/public/news.ejs`):** Di bawah `.page-hero` (`<img class="page-hero-bg-img">` + `.page-hero-inner` tanpa inline style `[PENDING T-615]`), `/news` memakai 2 `<section>` via partial `headline-section.ejs` & `filter-bar.ejs` (`<= 100` baris, CSP-safe): `.nwl-sec-headline#nwlHeadlineSec` (`var(--bg-soft-green)`) dan `.nwl-sec-directory` (`var(--bg-subtle)` dengan gradasi transisi `48px`/`80px` `var(--trans-soft-green-to-subtle)`).
- **Lokalisasi, Kartu Bersama & Isolasi:** Empty state via `t('news.empty_desc')`/`t('news.empty_reset')`; kartu flat editorial 16:9 (`.nwl-card`/`.news-card-v2`) & panah SVG `.nwl-arrow-btn` dirinci pada [tech/news-card.md](news-card.md); isolasi prefix `.nwl-*` (listing) dan `.nwd-*` (detail).

---

## 8. Headline Slider & Judul Dinamis per Slide Aktif
- **Controller & Judul Dinamis:** `postController.index` mengambil hingga 5 artikel (`is_headline = 1`, `status = 'published'`) lintas tipe. Tiap `.nwl-slide` menyematkan `data-post-type` dan `#nwlHeadlineSlider` menyimpan kamus `news.headline_title_*`/`headline_aria_*` untuk menyinkronkan `.nwl-headline-sec-title` & `aria-label` `#nwlHeadlineSec` saat berpindah slide.
- **Perilaku Responsif:** Desktop asimetris 2 col (~420–450px); mobile terpusat. Headline = 1 statis; > 1 autoplay 6 detik, pause saat hover/fokus, mati saat `prefers-reduced-motion` aktif ([tech/news-card.md](news-card.md)).

---

## 9. Sistem Filter Fetch API, Kategori Geser Mobile, & Paginasi Bersama `.pgn-*`
- **Endpoint Fetch (`postController.index`):** `limit = 9`, JSON `{ success: true, posts, currentPage, totalPages, totalPosts }` bila `Accept: application/json` atau `ajax=1`.
- **Kategori Geser Mobile (`.nwl-cat-pills`):** `< 768px` 1 baris `overflow-x: auto; scroll-snap-type: x proximity; scrollbar-width: none;`, pill `>= 44px`, `:focus-visible`, `scrollActivePillIntoView()`; `.nwl-search-form` selebar 100% di bawahnya.
- **Paginasi Bersama (`views/partials/pagination.ejs` / `.pgn-bar--public`):** Tampil saat `totalPosts > 0` (`disabled` bila `totalPages === 1`), desktop nomor+elipsis, mobile 4 tombol `>= 44x44px` + `currentPage / totalPages`, `t('pagination.*')`, `aria-current="page"`, `renderPagination()` (`public/js/news-filter.js`), `history.pushState`/`popstate`.

---

## 10. Penanganan Fallback Gambar Netral
- Mencegah 404 saat berkas hilang/`cover_image = null`: placeholder netral `public/images/` atau `var(--color-surface-container)`, rasio 16:9 (CLS 0), CSP-safe tanpa inline `onerror`.
