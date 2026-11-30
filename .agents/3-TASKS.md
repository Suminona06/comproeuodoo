# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 11 Task (`T-475` s/d `T-485`)
- **Total Task Selesai:** 474 Task (T-01 s/d T-474)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-486**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**. Proposal acuan: [changes/2026-11-30_admin-bulk-delete-pgn-dropdown-gallery-dnd.md](../changes/2026-11-30_admin-bulk-delete-pgn-dropdown-gallery-dnd.md).

---

## Task Aktif / Terbuka (Open Tasks)

### [DONE] `T-475` `[Tier: Argon Medium]` - Backend Bulk Delete Inquiry/RFQ (Model, Service, Controller, Route)
- **File Terdampak (4):** `models/inquiryModel.js`, `services/inquiryService.js`, `controllers/admin/inquiryController.js`, `routes/adminRoutes.js`.
- **Langkah Kerja:**
  1. Di `models/inquiryModel.js`, tambahkan `findByIds(ids)` (`SELECT id, status FROM inquiries WHERE id IN (...)`) dan `deleteMany(ids)` (`DELETE FROM inquiries WHERE id IN (...)`, mengembalikan `result.affectedRows || 0`) dengan guard array kosong.
  2. Di `services/inquiryService.js`, tambahkan `bulkDeleteInquiries(rawBody, deps = {})` yang memvalidasi payload via `parseBulkIds(rawBody)` dari `utils/bulkIdsHelper.js`, mencari baris via `model.findByIds(ids)`, mengembalikan `not_found` bila kosong, menghapus via `model.deleteMany(targetIds)`, menghitung `skippedIds`, dan memanggil `model.getStats()` pasca-hapus untuk mengembalikan `stats` terbaru.
  3. Di `controllers/admin/inquiryController.js`, tambahkan handler `bulkDestroy(req, res)` yang memetakan `validation_error` -> `400`, `not_found` -> `404`, sukses -> `200`, dan error tak terduga -> `500` dengan pesan generik tanpa membocorkan error DB.
  4. Di `routes/adminRoutes.js`, daftarkan `router.post(['/inquiries/bulk-delete', '/leads/bulk-delete'], requireAuth, roleMiddleware(['superadmin', 'admin']), inquiryController.bulkDestroy)` **sebelum** rute `GET/POST ['/inquiries/:id', '/leads/:id']`.
- **Kontrak Data Eksplisit:**
  - Endpoint: `POST /admin/inquiries/bulk-delete` & `POST /admin/leads/bulk-delete` (RBAC `['superadmin', 'admin']`, dilindungi `csrfProtection` global).
  - Request JSON: `{ "ids": [1, 2, 3] }` (maks 100 integer positif unik via `parseBulkIds`).
  - Response `200 OK`: `{ success: true, deletedCount, requestedCount, skippedIds, stats: { total, baru, dibaca, ditindaklanjuti, ditolak }, message }`.
  - Response Error: `400` (`{ success: false, message }`), `403` (CSRF/RBAC), `404` (`{ success: false, message }`), `500` (`{ success: false, message }`).
- **Referensi Pola:** `services/productCrudService.js` (`bulkDeleteAdminProducts`), `controllers/admin/productController.js` (`bulkDestroy`), `models/productModel.js` (`findByIds`, `deleteMany`).
- **Batasan Negatif:** Dilarang mengubah tampilan EJS, JS klien, query `findAll`/`exportCsv` eksisting, atau data database. Semua fungsi di `inquiryService.js` & `inquiryController.js` wajib memenuhi batas strict ESLint (`<= 40` baris/fungsi, `<= 300` baris/berkas, `max-depth <= 2`, `complexity <= 8`).
- **Skill Relevan:** `api-and-interface-design`, `security-and-hardening`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-admin-batch2-services.js tests/test-admin-batch3-services.js`

### [DONE] `T-476` `[Tier: Argon Medium]` - Backend Bulk Delete Banner Hero (Model, Service, Controller, Route)
- **File Terdampak (4):** `models/bannerModel.js`, `services/bannerBulkService.js` *(baru)*, `controllers/admin/bannerController.js`, `routes/adminRoutes.js`.
- **Langkah Kerja:**
  1. Di `models/bannerModel.js`, tambahkan `findByIds(ids)` (`SELECT id, file_url, poster_url, media_type, is_active, sort_order FROM banners WHERE id IN (...) ORDER BY sort_order ASC, id ASC`) dan `deleteMany(ids)` (`DELETE FROM banners WHERE id IN (...)`, mengembalikan `result.affectedRows || 0`).
  2. Buat modul baru `services/bannerBulkService.js` *(dipisah karena `services/bannerService.js` sudah 291 baris efektif terhadap batas strict ESLint 300 baris)* berisi `bulkDeleteBanners(rawBody, deps = {})`: validasi `parseBulkIds(rawBody)`, cek `existing = await model.findByIds(ids)`, hitung `selectedActiveCount` & `activeCount = await model.countActive()`, tolak seluruh batch dengan `{ status: 'conflict', error, message }` jika `selectedActiveCount > 0 && activeCount - selectedActiveCount < 1` (Keputusan `1a`), hapus via `model.deleteMany(targetIds)`, lalu bersihkan URL lokal unik dari `file_url` dan `poster_url` yang benar-benar terhapus menggunakan `deleteOrphanUploadFile()` dari `./bannerService.js`.
  3. Di `controllers/admin/bannerController.js`, tambahkan `bulkDestroy(req, res)` yang memetakan `validation_error` -> `400`, `not_found` -> `404`, `conflict` -> `409`, sukses -> `200`, dan error tak terduga -> `500` generik.
  4. Di `routes/adminRoutes.js`, daftarkan `router.post('/banners/bulk-delete', requireAuth, roleMiddleware(['superadmin', 'admin']), bannerController.bulkDestroy)` **sebelum** rute `/banners/:id/edit` dan `/banners/:id`.
- **Kontrak Data Eksplisit:**
  - Endpoint: `POST /admin/banners/bulk-delete` (RBAC `['superadmin', 'admin']`).
  - Request JSON: `{ "ids": [1, 2] }`.
  - Response `200 OK`: `{ success: true, deletedCount, requestedCount, skippedIds, message }`.
  - Response `409 Conflict`: `{ success: false, message: 'Minimal harus tersisa 1 banner aktif di sistem.' }`.
  - Response `400` / `403` / `404` / `500`: `{ success: false, message }`.
- **Referensi Pola:** `services/bannerService.js` (`deleteBanner`, `deleteOrphanUploadFile`), `services/productCrudService.js` (`bulkDeleteAdminProducts`), `controllers/admin/productController.js` (`bulkDestroy`).
- **Batasan Negatif:** Dilarang menambah baris ke `services/bannerService.js` melebihi batas 300 baris ESLint; dilarang menghapus file lokal secara langsung via `storage.delete()` tanpa `deleteOrphanUploadFile()`; dilarang mengubah `services/homeService.js`, `pageHeroBannerController`, atau halaman publik.
- **Skill Relevan:** `api-and-interface-design`, `security-and-hardening`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-admin-batch2-services.js`

### [TODO] `T-477` `[Tier: Argon Medium]` - Backend Bulk Delete Merek Terdaftar (Model, Service, Controller, Route)
- **File Terdampak (4):** `models/brandModel.js`, `services/brandService.js`, `controllers/admin/brandController.js`, `routes/adminRoutes.js`.
- **Langkah Kerja:**
  1. Di `models/brandModel.js`, tambahkan `findByIds(ids)` (`SELECT id, name, logo_url FROM brands WHERE id IN (...)`) dan `deleteMany(ids)` (`DELETE FROM brands WHERE id IN (...)`, mengembalikan `result.affectedRows || 0`).
  2. Di `services/brandService.js`, tambahkan `bulkDeleteBrands(rawBody, deps = {})` yang memvalidasi `parseBulkIds(rawBody)`, mengambil `existing = await model.findByIds(ids)`, mengembalikan `not_found` bila kosong, menghapus via `model.deleteMany(targetIds)`, menghitung `skippedIds`, dan membersihkan logo lokal unik via `deleteOrphanUploadFile(logoUrl, deps)`.
  3. Di `controllers/admin/brandController.js`, tambahkan `bulkDestroy(req, res)` yang memetakan `validation_error` -> `400`, `not_found` -> `404`, sukses -> `200`, dan error tak terduga -> `500` generik.
  4. Di `routes/adminRoutes.js`, daftarkan `router.post('/brands/bulk-delete', requireAuth, roleMiddleware(['superadmin', 'admin']), brandController.bulkDestroy)` **sebelum** rute `/brands/:id/edit` dan `/brands/:id`.
- **Kontrak Data Eksplisit:**
  - Endpoint: `POST /admin/brands/bulk-delete` (RBAC `['superadmin', 'admin']`).
  - Request JSON: `{ "ids": [1, 2] }`.
  - Response `200 OK`: `{ success: true, deletedCount, requestedCount, skippedIds, message }`.
  - Response `400` / `403` / `404` / `500`: `{ success: false, message }`.
- **Referensi Pola:** `services/brandService.js` (`deleteBrand`), `services/productCrudService.js` (`bulkDeleteAdminProducts`), `controllers/admin/productController.js` (`bulkDestroy`).
- **Batasan Negatif:** Dilarang menghapus file logo secara langsung tanpa `deleteOrphanUploadFile()`; dilarang mengubah endpoint `/admin/brands/section-title` maupun tampilan marquee publik.
- **Skill Relevan:** `api-and-interface-design`, `security-and-hardening`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-admin-batch2-services.js`

### [TODO] `T-478` `[Tier: Hydrogen Medium]` - Lokalisasi ID/EN & Generalisasi Shared Controller `admin-bulk-delete.js`
- **File Terdampak (3):** `locales/id.json`, `locales/en.json`, `public/js/admin-bulk-delete.js`.
- **Langkah Kerja:**
  1. Di `locales/id.json` dan `locales/en.json`, tambahkan kunci simetris di `admin_bulk`: `confirm_inquiries`, `confirm_banners`, `confirm_brands`, `error_min_active_banner`.
  2. Di `locales/id.json` dan `locales/en.json`, perbarui `admin_products.gallery_hint` untuk instruksi drag-and-drop & keyboard panah, serta tambahkan `admin_products.gallery_drag_aria` dan `admin_products.gallery_moved_aria` (periksa via grep sebelum menghapus `gallery_move_left`/`gallery_move_right` agar tidak memutus test lama).
  3. Di `public/js/admin-bulk-delete.js`, tambahkan registry `refreshHandlers = new Map()` dan metode publik `window.AdminBulkSelect.registerRefreshHandler(tableName, fn)`.
  4. Perbarui `refreshAfterDelete(container, data)` agar memeriksa `refreshHandlers.get(tableName)` untuk mode `data-bulk-mode="fetch"` (meneruskan `(data, container)`), mempertahankan fallback kompatibel `window.reloadAdminProductsAfterBulkDelete()` saat `tableName === 'products'`, dan fallback `window.location.reload()` untuk mode `reload`.
  5. Daftarkan listener `document.addEventListener('admin:table-loaded', resetAllContainers)` bersama `admin:table-filtered` dan `admin:products-loaded`.
- **Kontrak Data Eksplisit:**
  - Key i18n baru: `admin_bulk.confirm_inquiries`, `admin_bulk.confirm_banners`, `admin_bulk.confirm_brands`, `admin_bulk.error_min_active_banner`, `admin_products.gallery_drag_aria`, `admin_products.gallery_moved_aria`; key diperbarui: `admin_products.gallery_hint`.
  - API klien: `window.AdminBulkSelect = { reset, sync, registerRefreshHandler }`.
  - Event klien: `CustomEvent('admin:table-loaded')` untuk mereset seleksi pasca-Fetch.
- **Referensi Pola:** `public/js/admin-bulk-delete.js`, `locales/id.json` (`admin_bulk`, `admin_products`).
- **Batasan Negatif:** Dilarang memutus backward compatibility `window.reloadAdminProductsAfterBulkDelete` maupun event `admin:products-loaded` / `admin:table-filtered`; dilarang mengubah key publik di `locales/{id,en}.json`.
- **Skill Relevan:** `code-simplification`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:i18n`

### [TODO] `T-479` `[Tier: Argon Medium]` - UI Bulk Delete Inquiry/RFQ & Sinkronisasi Fetch + Statistik
- **File Terdampak (3):** `views/admin/inquiries/index.ejs`, `views/admin/inquiries/partials/table-rows.ejs`, `public/js/admin-inquiries.js`.
- **Langkah Kerja:**
  1. Di `views/admin/inquiries/index.ejs`, pasang atribut `data-bulk-table="inquiries"`, `data-bulk-endpoint="/admin/inquiries/bulk-delete"`, dan `data-bulk-mode="fetch"` (Keputusan `4a`) pada `.table-card`.
  2. Di `.table-toolbar`, bungkus tombol kontekstual `.adm-btn.adm-btn-danger.adm-btn-sm.adm-bulk-delete-btn.adm-bulk-hidden` (`[data-bulk-delete-btn]`, menggunakan `t('admin_bulk.confirm_inquiries')` dan key `admin_bulk.*`) bersama form `.search-input-wrap` dalam `.adm-bulk-toolbar-group`; tambahkan `<th class="adm-bulk-col">` checkbox `[data-bulk-select-all]` pada `<thead>`; tambahkan atribut `data-inq-stat="baru|dibaca|ditindaklanjuti|total"`, `data-inq-baru-meta`, serta `data-inq-tab-count="all|baru|dibaca|ditindaklanjuti|ditolak"` pada 4 kartu metrik & 5 tab status.
  3. Di `views/admin/inquiries/partials/table-rows.ejs`, tambahkan `<td class="adm-bulk-col">` berisi `<input type="checkbox" class="adm-bulk-check" data-bulk-id="<%= item.id %>" aria-label="<%= t('admin_bulk.select_row', { name: item.name || item.company || ('#' + item.id) }) %>">` di kolom pertama tiap baris, dan perbarui state kosong `colspan="6"` menjadi `colspan="7"`.
  4. Di `public/js/admin-inquiries.js`, tambahkan helper `updateInquiryStatsUI(stats)` untuk memperbarui 4 kartu metrik, teks meta inquiry baru (`[data-inq-baru-meta]`), angka 5 tab status, dan badge sidebar `#sidePendingCount` (tampilkan/sembunyikan sesuai `stats.baru`); panggil pada `loadInquiries` (saat `data.stats` hadir), pancarkan `CustomEvent('admin:table-loaded')`, panggil `window.EuDropdown.init(newBar)` pada bar paginasi baru, dan daftarkan `window.AdminBulkSelect.registerRefreshHandler('inquiries', (data) => { ... })` untuk memperbarui statistik dari `data.stats` dan memuat ulang halaman aktif via `loadInquiries` (termasuk mundur otomatis bila halaman ujung kosong).
- **Kontrak Data Eksplisit:**
  - Atribut DOM: `data-bulk-table="inquiries"`, `data-bulk-endpoint="/admin/inquiries/bulk-delete"`, `data-bulk-mode="fetch"`, `[data-bulk-select-all]`, `[data-bulk-id]`, `[data-bulk-delete-btn]`, `[data-inq-stat]`, `[data-inq-baru-meta]`, `[data-inq-tab-count]`.
  - Empty state: `<td colspan="7" class="adm-inq-empty-td">`.
  - Event: `document.dispatchEvent(new CustomEvent('admin:table-loaded'))`.
- **Referensi Pola:** `views/admin/products/index.ejs`, `views/admin/products/partials/table-rows.ejs`, `public/js/admin-products.js`.
- **Batasan Negatif:** Dilarang menyentuh `views/admin/dashboard.ejs` (tabel ringkasan 10 RFQ), modal `#inquiryDetailModal` (kecuali menjaga tetap bekerja pasca-Fetch), atau menambah inline style/handler.
- **Skill Relevan:** `frontend-ui-engineering`, `antislop-ui`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views && npm run lint:i18n`

### [TODO] `T-480` `[Tier: Hydrogen Medium]` - UI Bulk Delete Banner Hero & Merek Terdaftar
- **File Terdampak (2):** `views/admin/banners/index.ejs`, `views/admin/brands/index.ejs`.
- **Langkah Kerja:**
  1. Di `views/admin/banners/index.ejs`, pasang `data-bulk-table="banners"`, `data-bulk-endpoint="/admin/banners/bulk-delete"`, `data-bulk-mode="reload"` pada `.table-card`; tambahkan `.adm-bulk-toolbar-group` berisi tombol `.adm-btn.adm-btn-danger.adm-btn-sm.adm-bulk-delete-btn.adm-bulk-hidden` (`t('admin_bulk.confirm_banners')`) di `.table-toolbar`.
  2. Di tabel `views/admin/banners/index.ejs`, tambahkan `<th class="adm-bulk-col">` (`[data-bulk-select-all]`) di `<thead>`, `<td class="adm-bulk-col">` (`[data-bulk-id="<%= b.id %>"]`) di tiap `<tr>`, dan ubah empty state `colspan="6"` menjadi `colspan="7"`.
  3. Di `views/admin/brands/index.ejs`, pasang `data-bulk-table="brands"`, `data-bulk-endpoint="/admin/brands/bulk-delete"`, `data-bulk-mode="reload"` pada `.table-card` kedua (Daftar Merek Perusahaan); bungkus tombol kontekstual `.adm-bulk-delete-btn.adm-bulk-hidden` (`t('admin_bulk.confirm_brands')`) dan `.search-input-wrap` (`#liveSearchInput`) di dalam `.adm-bulk-toolbar-group`.
  4. Di tabel `views/admin/brands/index.ejs`, tambahkan `<th class="adm-bulk-col">` (`[data-bulk-select-all]`) di `<thead>`, `<td class="adm-bulk-col">` (`[data-bulk-id="<%= brand.id %>"]`) di tiap `<tr>`, dan ubah empty state `colspan="6"` menjadi `colspan="7"`.
- **Kontrak Data Eksplisit:**
  - Banners: `data-bulk-table="banners"`, `data-bulk-endpoint="/admin/banners/bulk-delete"`, `data-bulk-mode="reload"`, `colspan="7"`.
  - Brands: `data-bulk-table="brands"`, `data-bulk-endpoint="/admin/brands/bulk-delete"`, `data-bulk-mode="reload"`, sinkron `#liveSearchInput` (`admin:table-filtered`), `colspan="7"`.
- **Referensi Pola:** `views/admin/products/index.ejs`, `views/admin/posts/index.ejs`.
- **Batasan Negatif:** Dilarang mengubah kartu pertama di `views/admin/brands/index.ejs` (form pengaturan judul section merek), dilarang menyentuh `views/admin/hero-banners/` maupun `views/admin/dashboard.ejs`, dan dilarang menambah inline style/handler.
- **Skill Relevan:** `frontend-ui-engineering`, `antislop-layoutmobile`.
- **Verifikasi Deterministik:** `npm run lint:views && npm run lint:i18n`

### [TODO] `T-481` `[Tier: Argon Medium]` - Migrasi Dropdown `Baris per halaman` Paginasi Admin ke `.eu-dd--outlined` Kompak (EJS + JS)
- **File Terdampak (3):** `views/partials/pagination.ejs`, `public/js/pagination.js`, `public/js/admin-products.js`.
- **Langkah Kerja:**
  1. Di `views/partials/pagination.ejs` khusus dalam blok `<% if (!isPublic) { %>`, tambahkan class `.pgn-dd-wrap` pada `.pgn-select-wrap` dan pasang atribut `data-eu-dropdown="outlined"` (Keputusan `3a`), `data-eu-size="sm"`, dan `data-inline="true"` pada `<select id="<%= selectId %>" class="pgn-per-page-select">`.
  2. Di `public/js/pagination.js` dalam `bindBarEvents(bar, options)`, panggil `window.EuDropdown.init(bar)` jika tersedia, serta tambahkan listener klik pada `label.pgn-per-page-label[for="${selectId}"]` agar memfokuskan `.eu-dd-trigger` saat label diklik; pastikan event `change` pada `.pgn-per-page-select` tetap memicu `triggerPageChange(bar, 1, newPerPage, opts)`.
  3. Di `public/js/admin-products.js` dalam `loadProducts`, setelah memperbarui `pgnWrap.innerHTML = data.paginationHtml`, panggil `window.EuDropdown.init(newBar)` jika `window.EuDropdown?.init` tersedia, bersama `window.EuPagination.bind(newBar, paginationOptions)`.
- **Kontrak Data Eksplisit:**
  - Atribut `<select>`: `class="pgn-per-page-select"`, `data-eu-dropdown="outlined"`, `data-eu-size="sm"`, `data-inline="true"`.
  - Opsi nilai: `[10, 25, 50, 100]` (tanpa search box karena `<= 10` opsi).
  - Event: pemilihan item `.eu-dd-item` memicu `change` pada `.pgn-per-page-select` -> `EuPagination` pindah ke halaman `1` dengan `per_page` baru + `history.pushState`.
- **Referensi Pola:** `public/js/admin-dropdown.js` (`enhanceSelect`, `initAll`), `views/admin/inquiries/partials/table-rows.ejs` (`data-eu-dropdown`).
- **Batasan Negatif:** Dilarang menyentuh markup/perilaku blok `isPublic` (`.pgn-bar--public` di `/news`), dilarang mengubah `public/js/news-filter.js` atau `public/js/admin-dropdown.js`, dan dilarang menambah inline handler.
- **Skill Relevan:** `frontend-ui-engineering`, `antislop-human`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views && node --test tests/test-t312-unified-pagination.js`

### [TODO] `T-482` `[Tier: Hydrogen Medium]` - Styling Kompak `.eu-dd--outlined` pada Paginasi Admin & Anti-Overflow Panel
- **File Terdampak (2):** `public/css/admin/pagination.css`, `public/css/admin/dropdown.css`.
- **Langkah Kerja:**
  1. Di `public/css/admin/pagination.css`, ganti aturan styling `<select>` native (`.pgn-per-page-select` termasuk data-URI SVG panah) dengan aturan ter-scope khusus `.pgn-per-page .eu-dd*` & `.pgn-dd-wrap`:
     - Desktop (`> 768px`): `.pgn-per-page .eu-dd-trigger` (`height: 34px; min-height: 34px; min-width: 68px; padding: 0 8px 0 10px; font-size: 13px; font-weight: 600; border-radius: var(--r-md);`), `.pgn-per-page .eu-dd-value` (`font-size: 13px; font-weight: 600;`), `.pgn-per-page .eu-dd-caret` (`margin-left: 6px;`), `.pgn-per-page .eu-dd-panel` (`min-width: 84px; margin-top: 6px;`), `.pgn-per-page .eu-dd-panel.eu-dd-panel--top` (`margin-bottom: 6px;`), `.pgn-per-page .eu-dd-item` (`min-height: 32px; padding: 6px 10px; font-size: 12.5px; gap: 6px;`).
     - Mobile (`<= 768px`): `.pgn-per-page .eu-dd-trigger` & `.pgn-per-page .eu-dd-item` `min-height: 44px; height: auto;` agar memenuhi target sentuh WCAG.
  2. Di `public/css/admin/dropdown.css`, perluas aturan anti-clipping `.table-card:has(.eu-dd.is-open), .table-scroll-wrapper:has(.eu-dd.is-open)` untuk menyertakan `.pgn-bar:has(.eu-dd.is-open)`, `.adm-inq-pagination-wrap:has(.eu-dd.is-open)`, dan `.adm-prod-pagination-wrap:has(.eu-dd.is-open)` (`overflow: visible !important`).
  3. Verifikasi zero raw hex dan pastikan kedua file CSS tetap `<= 600` baris.
- **Kontrak Data Eksplisit:**
  - Selector baru ter-scope: `.pgn-dd-wrap`, `.pgn-per-page .eu-dd-trigger`, `.pgn-per-page .eu-dd-value`, `.pgn-per-page .eu-dd-caret`, `.pgn-per-page .eu-dd-panel`, `.pgn-per-page .eu-dd-item`.
  - Token warna & radius: seluruhnya memakai `public/css/admin/tokens.css` (`var(--bg-surface)`, `var(--bg-subtle)`, `var(--border-main)`, `var(--primary)`, `var(--r-md)`).
- **Referensi Pola:** `public/css/admin/dropdown.css` (baris 15-18 & 116-131), `public/css/admin/pagination.css`.
- **Batasan Negatif:** Dilarang mengubah tinggi `.eu-dd` standar di form admin (`38px`) atau `.eu-dd--sm` di luar `.pgn-per-page`; dilarang menyentuh `public/css/components*.css` atau `public/css/tokens.css`.
- **Skill Relevan:** `antislop-ui`, `antislop-layoutmobile`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-dropdown-css.js`

### [TODO] `T-483` `[Tier: Argon Medium]` - Drag-and-Drop Reorder Galeri Foto Produk (EJS + Pointer Events, Keyboard & Badge Urut)
- **File Terdampak (2):** `views/admin/products/partials/gallery.ejs`, `public/js/admin-product-form.js`.
- **Langkah Kerja:**
  1. Di `views/admin/products/partials/gallery.ejs`:
     - Hapus blok `.prod-gallery-reorder`, `.prod-gallery-btn-up`, dan `.prod-gallery-btn-down`.
     - Perbarui `.prod-gallery-hint` memakai `t('admin_products.gallery_hint')` (dengan fallback aman).
     - Tambahkan `role="list"`, `aria-label`, atribut `data-msg-drag-aria="<%= t('admin_products.gallery_drag_aria') %>"`, `data-msg-moved-aria="<%= t('admin_products.gallery_moved_aria') %>"`, `data-msg-remove="<%= t('admin_products.gallery_remove') %>"` pada `#prodGalleryStrip`, serta elemen `<div class="prod-gallery-live sr-only" id="prodGalleryLive" aria-live="polite" aria-atomic="true"></div>`.
     - Pada SSR `.prod-gallery-item`, tambahkan `tabindex="0"`, `role="listitem"`, `data-index="<%= idx %>"`, `draggable="false"` pada `<img>`, tombol hapus `.prod-gallery-btn-del`, serta badge nomor urut `<span class="prod-gallery-order-badge" aria-hidden="true"><%= idx + 1 %></span>` (Keputusan `5b`).
  2. Di `public/js/admin-product-form.js`:
     - Hapus `buildReorderWrap`, handler `.prod-gallery-btn-up`, dan handler `.prod-gallery-btn-down`.
     - Perbarui `buildGalleryCard` & `buildThumbBox` untuk merender `tabindex="0"`, `role="listitem"`, `aria-label` terlokalisasi, `img.draggable = false`, tombol `.prod-gallery-btn-del`, serta `<span class="prod-gallery-order-badge" aria-hidden="true">${index + 1}</span>` (Keputusan `5b`).
     - Implementasikan pengurutan drag-and-drop murni Vanilla JS berbasis Pointer Events (`pointerdown`, `pointermove`, `pointerup`, `pointercancel`) pada `#prodGalleryStrip`: abaikan klik di dalam `.prod-gallery-btn-del`, gunakan drag threshold `6px`, `setPointerCapture(e.pointerId)`, deteksi target via `document.elementFromPoint(e.clientX, e.clientY)?.closest('.prod-gallery-item')`, pasang kelas `.is-dragging`, `.is-sorting`, `.is-drop-target`, `.is-drop-before`/`.is-drop-after`, dan pindahkan item memakai `splice(fromIdx, 1)` lalu `splice(toIdx, 0, moved)` saat drop.
     - Implementasikan keyboard reorder pada `keydown` di `.prod-gallery-item` (`ArrowLeft`/`ArrowUp` ke `idx - 1`, `ArrowRight`/`ArrowDown` ke `idx + 1`), pulihkan fokus ke kartu di posisi baru, umumkan perubahan posisi ke `#prodGalleryLive`, perbarui angka badge nomor urut otomatis, dan sinkronkan `#gallery_images_input`.
     - Pastikan tiap fungsi `<= 40` baris, total berkas `<= 300` baris, `max-depth <= 2`, dan bebas inline handler/style.
- **Kontrak Data Eksplisit:**
  - Input form tetap sama: `#gallery_images_input` (`name="gallery_images"`, JSON array ID media integer atau URL valid).
  - Class state DOM: `.prod-gallery-item`, `.is-dragging`, `.is-drop-target`, `.is-drop-before`, `.is-drop-after`, `.prod-gallery-strip.is-sorting`, `.prod-gallery-order-badge`, `.prod-gallery-live`.
  - Kelas dihapus: `.prod-gallery-reorder`, `.prod-gallery-btn-move`, `.prod-gallery-btn-up`, `.prod-gallery-btn-down`.
- **Referensi Pola:** `public/js/admin-product-form.js`, `public/js/admin-product-variants.js`.
- **Batasan Negatif:** Dilarang menambah library eksternal (SortableJS/dll); dilarang mengubah mekanisme `window.openMediaPicker` atau struktur JSON `gallery_images` yang dikirim ke backend; dilarang menyentuh `views/partials/products/gallery.ejs` (galeri publik).
- **Skill Relevan:** `frontend-ui-engineering`, `antislop-human`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views && npm run lint:i18n`

### [TODO] `T-484` `[Tier: Hydrogen Medium]` - CSS Drag-and-Drop Galeri Produk, Badge Urut & Pembersihan CSS Mati
- **File Terdampak (1):** `public/css/admin/page-catalog.css`.
- **Langkah Kerja:**
  1. Hapus aturan CSS mati `.prod-gallery-reorder`, `.prod-gallery-btn-move`, `.prod-gallery-btn-move:hover`, dan selector `.prod-gallery-btn-move:focus-visible`.
  2. Perbarui `.prod-gallery-item`: tambahkan `cursor: grab; touch-action: none; user-select: none;`, bungkus hover `.prod-gallery-item:hover` di dalam `@media (hover: hover)`, dan tambahkan `:focus-visible` (`outline: 2px solid var(--primary); outline-offset: 2px; box-shadow: var(--focus-ring);`).
  3. Tambahkan state visual drag berbasis token (`public/css/admin/tokens.css`, zero raw hex, animasi GPU-only `transform` & `opacity`):
     - `.prod-gallery-strip.is-sorting` (`cursor: grabbing;`).
     - `.prod-gallery-item.is-dragging` (`cursor: grabbing; opacity: 0.55; transform: scale(0.96); border-color: var(--primary);`).
     - `.prod-gallery-item.is-drop-target` (`border-color: var(--primary); box-shadow: var(--focus-ring); transform: scale(1.03);`) serta penanda sisi sisip `.is-drop-before::before` / `.is-drop-after::after` (`background: var(--primary)`).
     - `.prod-gallery-order-badge` di sudut kiri atas `.prod-gallery-thumb-box` (`top: -6px; left: -6px; width: 18px; height: 18px; border-radius: var(--r-pill); background: var(--text-main); color: var(--bg-surface); border: 2px solid var(--bg-surface); font-size: 10px; font-weight: 700; pointer-events: none;`, Keputusan `5b`) dan `.prod-gallery-live` (screen-reader only).
  4. Tambahkan `@media (prefers-reduced-motion: reduce)` yang menonaktifkan transisi pada `.prod-gallery-item` dan `.prod-gallery-btn-del`, serta pastikan tombol hapus tetap nyaman di mobile (`<= 768px`) tanpa menutupi area drag.
- **Kontrak Data Eksplisit:**
  - Class CSS berprefix unik `.prod-gallery-*` hanya di `public/css/admin/page-catalog.css` (`<= 600` baris, zero raw hex).
- **Referensi Pola:** `public/css/admin/page-catalog.css` (baris 4-150), `public/css/admin/tokens.css`.
- **Batasan Negatif:** Dilarang menyentuh class `.adm-pcat-*`, `.adm-brd-*`, `.adm-prod-*`, atau file CSS publik apa pun.
- **Skill Relevan:** `antislop-ui`, `antislop-layoutmobile`.
- **Verifikasi Deterministik:** `npm run lint && node -e "const fs=require('fs');const c=fs.readFileSync('public/css/admin/page-catalog.css','utf8');if(/#[0-9a-fA-F]{3,8}/.test(c))process.exit(1);if(c.split('\n').length>600)process.exit(1);console.log('OK');"`

### [TODO] `T-485` `[Tier: Argon Medium]` - Unit Test, HTTP Security Test & Playwright QA Multi-Viewport
- **File Terdampak (3):** `tests/test-admin-bulk-delete-3mod-services.js` *(baru)*, `tests/test-admin-bulk-delete-3mod-http.js` *(baru)*, `tests/test-admin-pgn-dd-gallery-dnd-qa.js` *(baru)*.
- **Langkah Kerja:**
  1. Buat `tests/test-admin-bulk-delete-3mod-services.js` (unit test `node --test` dengan mock model/storage): uji `bulkDeleteInquiries` (`400`/`404`/`200` + `stats`), `bulkDeleteBanners` (`400`/`404`/`409` tolak batch bila sisa banner aktif `< 1`/`200` + `deleteOrphanUploadFile` untuk `file_url` & `poster_url` + skip media terdaftar Media Library), dan `bulkDeleteBrands` (`400`/`404`/`200` + `deleteOrphanUploadFile`), serta controller `bulkDestroy` (termasuk 500 menyembunyikan error DB).
  2. Buat `tests/test-admin-bulk-delete-3mod-http.js`: uji HTTP nyata CSRF (403 tanpa token), RBAC (`editor` -> 403, `superadmin`/`admin` -> valid), urutan rute `/bulk-delete` sebelum `/:id`, serta CRUD + cleanup record dummy (tanpa merusak data CMS eksisting).
  3. Buat `tests/test-admin-pgn-dd-gallery-dnd-qa.js` (Playwright multi-viewport `320px`, `375px`, `768px`, `1024px`, `1440px` + zoom `125%`, ID & EN, 0 console error):
     - Bulk select & delete di `/admin/inquiries` (Fetch + update 4 kartu metrik, 5 tab status, `#sidePendingCount` + mundur halaman), `/admin/banners` (termasuk uji penolakan `409` saat seluruh banner aktif dipilih), dan `/admin/brands` (termasuk sinkronisasi `#liveSearchInput`).
     - Dropdown `.eu-dd--outlined` kompak di paginasi `/admin/inquiries` & `/admin/products` (`34px` desktop, `>= 44px` mobile, bebas overflow clipping / auto-flip `.eu-dd-panel--top`, tetap aktif pasca-Fetch).
     - Drag-and-drop galeri produk di `/admin/products/create` & `/admin/products/:id/edit` (Pointer Events drag mouse & touch, badge angka urut `1`/`2`/`3` ikut terbarui, tombol `▲`/`▼` tidak ada di DOM, klik `×` tidak memicu drag, keyboard `ArrowLeft`/`ArrowRight` + `aria-live`, sinkronisasi `#gallery_images_input`).
     - Regresi nol pada `/news` (`.pgn-bar--public` tanpa `.pgn-left` / `.eu-dd`) dan beranda publik (`/`).
- **Kontrak Data Eksplisit:**
  - Seluruh data uji dummy dibuat dalam transaksi/setup test dan wajib dibersihkan di blok `after`/`finally`.
- **Referensi Pola:** `tests/test-admin-bulk-delete-services.js`, `tests/test-admin-bulk-delete-http.js`, `tests/test-admin-tabs-bulk-delete-qa.js`.
- **Batasan Negatif:** Dilarang memodifikasi data CMS produksi/seed snapshot maupun kode aplikasi di task test ini.
- **Skill Relevan:** `test-driven-development`, `browser-testing-with-devtools`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views && npm run lint:i18n && node --test tests/test-admin-bulk-delete-3mod-services.js tests/test-admin-bulk-delete-3mod-http.js && node tests/test-admin-pgn-dd-gallery-dnd-qa.js`
