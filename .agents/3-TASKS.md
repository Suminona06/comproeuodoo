# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 5 Task Open (T-505 s/d T-509)
- **Total Task Selesai Terarsip:** 504 Task (T-01 s/d T-504)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-510**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

*Proposal Sumber:* `changes/2026-12-07_admin-reorder-buttons-and-cta-detail-fix.md`

### `[DONE]` T-505 `[Tier: Argon Medium]` — Fix Pemetaan `pageKey` CTA Global untuk Detail Produk, Detail Berita & Halaman 404
- **Konteks / Akar Masalah:** `services/publicProductService.js` (`buildDetailResult`) menimpa `viewData.path = '/products'` dan `services/publicPostService.js` (`getPostDetailData`) menimpa `viewData.path = '/news'`, sehingga `views/partials/cta-global.ejs` memetakan `pageKey` ke `'products'`/`'news'` alih-alih `'product_detail'`/`'news_detail'`. Selain itu, trailing slash/query string belum dinormalisasi dan halaman 404 (`views/public/404.ejs`, `middleware/errorHandler.js`, notFound/error service) belum mengirim `ctaPageKey: '404'`.
- **File Terdampak (4 file):** `services/publicProductService.js`, `services/publicPostService.js`, `views/partials/cta-global.ejs`, `views/public/404.ejs`
- **Langkah Kerja:**
  1. Di `services/publicProductService.js`: pada `buildDetailResult`, ubah `viewData.path` menjadi `` `/products/${product.slug || product.id}` `` dan tambahkan `ctaPageKey: 'product_detail'`; pada `buildProductNotFoundData` dan `buildProductErrorData`, tambahkan `ctaPageKey: '404'`.
  2. Di `services/publicPostService.js`: pada `getPostDetailData`, ubah `viewData.path` menjadi `` `/news/${post.slug || slug}` `` dan tambahkan `ctaPageKey: 'news_detail'`; pada `resolveMissingPostResult` dan `buildPostErrorData`, tambahkan `ctaPageKey: '404'`.
  3. Di `views/partials/cta-global.ejs`: definisikan whitelist `ALLOWED_PAGE_KEYS = ['home', 'about', 'products', 'product_detail', 'capabilities', 'news', 'news_detail', 'contact', '404']`; jika `typeof ctaPageKey === 'string'` dan ada di whitelist, pakai langsung sebagai `pageKey`. Untuk fallback `currentPath`, normalisasi path dulu (potong query string `split('?')[0]` dan hapus trailing slash kecuali `'/'` dengan `replace(/\/+$/, '') || '/'`), lalu petakan akurat ke 9 `pageKey`.
  4. Di `views/public/404.ejs`: ubah include footer menjadi `<%- include('../partials/footer', { ctaPageKey: '404' }) %>`.
- **Kontrak Data Eksplisit:**
  - `viewData.path`: `/products/<slug_atau_id>` (detail produk), `/news/<slug>` (detail berita); `views/partials/navbar.ejs` sudah mendukung `path.startsWith('/products/')` & `path.startsWith('/news/')`.
  - `viewData.ctaPageKey`: whitelist ketat 9 nilai (`'home' | 'about' | 'products' | 'product_detail' | 'capabilities' | 'news' | 'news_detail' | 'contact' | '404'`).
  - Status HTTP tidak berubah: `200`, `301`, `404`, `500`; fallback aman saat `ctaData` atau `path` kosong.
- **Referensi Pola:** `views/partials/navbar.ejs` (baris 52 & 62) dan `views/partials/cta-global.ejs` (baris 1–36).
- **Batasan Negatif:** Dilarang mengedit `views/public/index.ejs`, `views/partials/navbar.ejs`, `views/admin/home-content/partials/tab-cta.ejs`, atau `public/css/components/cta-reveal.css`. Dilarang mengubah `global_cta_pages_json`, `isSafeHref`, atau tampilan visual banner CTA.
- **Skill Relevan (1):** `debugging-and-error-recovery`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-public-services.js`

---

### `[DONE]` T-506 `[Tier: Hydrogen Medium]` — Ekstrak Komponen Shared CSS Tombol Urut & Hapus Admin (`.adm-order-btn-*`) & Migrasi Varian Produk
- **Konteks:** Mengekstrak tombol urut/hapus varian produk menjadi komponen global admin `.adm-order-btn-*` di `public/css/admin/buttons.css` berbasis token `public/css/admin/tokens.css` (nol raw hex, tetap 21 file CSS).
- **File Terdampak (3 file):** `public/css/admin/buttons.css`, `public/css/admin/page-product-editors.css`, `public/js/admin-product-variants.js`
- **Langkah Kerja:**
  1. Di `public/css/admin/buttons.css`, tambahkan `.adm-order-actions` (`display: inline-flex; align-items: center; gap: 6px; flex-wrap: nowrap;`) dan `.adm-order-btn` (`width: 36px; height: 36px; min-width: 36px; padding: 0; border-radius: var(--r-md); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; transition: ... var(--ease);`).
  2. Tambahkan varian `.adm-order-btn--move`: default (`var(--primary-subtle)`, `1px solid var(--primary-border)`, `var(--primary)`, `var(--shadow-xs)`), hover dalam `@media (hover: hover)` (`var(--primary)`, `var(--bg-surface)`, `var(--shadow-sm)`, `translateY(-1px)`), active (`var(--primary-hover)`, `var(--bg-surface)`, `translateY(0)`), focus-visible (`outline: 2px solid var(--primary); outline-offset: 2px; box-shadow: var(--focus-ring)`), disabled (`var(--bg-subtle)`, `var(--border-main)`, `var(--text-tertiary)`, `box-shadow: none`, `opacity: 0.55`, `cursor: not-allowed`, `transform: none`).
  3. Tambahkan varian `.adm-order-btn--delete`: default (`var(--bg-surface-alt)`, `1px solid var(--border-main)`, `var(--text-muted)`), hover dalam `@media (hover: hover)` (`var(--danger-hover-bg)`, `var(--st-ditolak-border)`, `var(--danger-solid)`, `var(--shadow-xs)`, `translateY(-1px)`), active (`var(--danger-hover-bg)`, `var(--danger-hover-border)`, `var(--danger-text-deep)`, `translateY(0)`), focus-visible (`outline: 2px solid var(--danger-solid); outline-offset: 2px`), disabled netral konsisten.
  4. Tambahkan `.adm-order-icon-chevron` (`16px x 16px`, `display: block`), `.adm-order-icon-trash` (`15px x 15px`, `display: block`), target sentuh mobile `@media (max-width: 640px), (pointer: coarse)` (`width: 44px; height: 44px; min-width: 44px;`), serta daftarkan `.adm-order-btn`, `.adm-order-icon-chevron`, `.adm-order-icon-trash` di blok `@media (prefers-reduced-motion: reduce)` yang sudah ada (tanpa menduplikasi selector pada konteks `@media` sama).
  5. Di `public/js/admin-product-variants.js`: perbarui `ICON_SPECS` ke class `adm-order-icon-chevron` (`sw: '2.4'`) & `adm-order-icon-trash` (`sw: '2'`); tambahkan `adm-order-actions` pada `.adm-var-opt-actions` & `.adm-var-group-actions`; ganti class tombol menjadi `adm-order-btn adm-order-btn--move adm-var-btn-move` dan `adm-order-btn adm-order-btn--delete adm-var-btn-del-opt` / `adm-var-btn-del-group`.
  6. Di `public/css/admin/page-product-editors.css`: hapus aturan duplikat `.adm-var-btn-move*` dan `.adm-var-btn-del-*` (baris 247–310); biarkan `.btn-row-action.btn-row-move` sementara untuk dihapus di `T-507`.
- **Kontrak Data Eksplisit:**
  - Prefix global baru: `.adm-order-actions`, `.adm-order-btn`, `.adm-order-btn--move`, `.adm-order-btn--delete`, `.adm-order-icon-chevron`, `.adm-order-icon-trash`.
  - Zero raw hex; semua warna dari `public/css/admin/tokens.css`; `buttons.css <= 600` baris; total berkas di `public/css/admin/` tetap 21.
- **Referensi Pola:** `.adm-var-btn-move` di `public/css/admin/page-product-editors.css` (baris 240–310) & `@media (hover: hover)` di `public/css/admin/buttons.css`.
- **Batasan Negatif:** Dilarang mengubah `.adm-btn*`, `.btn-row-action`, atau `.btn-row-delete` di `public/css/admin/forms-inputs.css`. Dilarang menambah file CSS baru atau mengubah payload `variants_json`.
- **Skill Relevan (2):** `antislop-ui`, `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `node --test tests/test-admin-css-modular.js`

---

### `[DONE]` T-507 `[Tier: Argon Medium]` — Penyeragaman Tombol Baris Up/Down/Trash pada Tabel Ukuran Produk (`admin-size-table.js`)
- **Konteks:** Menyamakan tombol aksi baris (Up, Down, Trash) di `#dynamicSizeEditor` dengan `.adm-order-btn-*` menggunakan DOM API SVG aman tanpa `innerHTML`, sambil menjaga tombol header kolom (`.btn-col-action`) tetap ringkas.
- **File Terdampak (2 file):** `public/js/admin-size-table.js`, `public/css/admin/page-product-editors.css`
- **Langkah Kerja:**
  1. Di `public/js/admin-size-table.js`: tambahkan `SVG_NS`, `ROW_ICON_SPECS` (`up`, `down`, `trash`), `createSizeSvgIcon(name)` (memakai `document.createElementNS`), dan `createRowActionBtn(config)` mengikuti pola `public/js/admin-product-variants.js`.
  2. Ganti pembuatan `btnUp`, `btnDown`, `btnDeleteRow` di `render()` (baris 193–225) tanpa `innerHTML`:
     - `rowActions.className = 'prod-size-row-actions adm-order-actions'`.
     - `btnUp`: `adm-order-btn adm-order-btn--move`, `data-action="up"`, `title="Geser baris ke atas"`, `aria-label="Geser baris ke atas"`, `disabled = rowIdx === 0`, ikon `'up'` (`adm-order-icon-chevron`, `stroke-width="2.4"`).
     - `btnDown`: `adm-order-btn adm-order-btn--move`, `data-action="down"`, `title="Geser baris ke bawah"`, `aria-label="Geser baris ke bawah"`, `disabled = rowIdx === rows.length - 1`, ikon `'down'` (`adm-order-icon-chevron`, `stroke-width="2.4"`).
     - `btnDeleteRow`: `adm-order-btn adm-order-btn--delete`, `data-action="delete"`, `title="Hapus baris"`, `aria-label="Hapus baris ${rowIdx + 1}"`, ikon `'trash'` (`adm-order-icon-trash`, `stroke-width="2"`).
  3. Di `public/css/admin/page-product-editors.css`: hapus aturan lama `.btn-row-action.btn-row-move*` (baris 129–152); ubah `.prod-size-col-action` menjadi `width: 136px; min-width: 136px;` dan tambah `.prod-size-col-action { width: 160px; min-width: 160px; }` di blok `@media (max-width: 640px)` yang sudah ada; ubah `.prod-size-row-actions` menjadi `gap: 6px; flex-wrap: nowrap;`.
  4. Pertahankan penuh SweetAlert2 `confirmDeleteRow`, clear saat 1 baris tersisa, navigasi keyboard panah/Enter, modal `#modalCopySizeColumns`, dan `serializeAndSync()`.
- **Kontrak Data Eksplisit:**
  - Atribut tombol baris: `type="button"`, `data-action="up" | "down" | "delete"`, `title`, `aria-label`, `disabled` ujung baris; zero `innerHTML` pada tombol baris.
  - Payload `#inputSizeTable` (`name="size_table"`): `{ columns: [{ id, label }], rows: [{ [colId]: string }] }` tidak berubah.
- **Referensi Pola:** `ICON_SPECS`, `createSvgIcon`, `createIconBtn` di `public/js/admin-product-variants.js` (baris 112–152).
- **Batasan Negatif:** Dilarang mengubah tombol header kolom `.btn-col-action`, `services/productSizeTableService.js`, `views/admin/products/partials/size-table.ejs`, atau skema `size_table`. Dilarang menambah style/handler inline baru.
- **Skill Relevan (1):** `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-admin-css-modular.js`
  - `node tests/test-product-dynamic-size-table-qa.js`

---

### `[DONE]` T-508 `[Tier: Argon Medium]` — Penyeragaman Tombol Up/Down & Trash pada Settings — Tautan Menu Footer Kanan
- **Konteks:** Mengubah 3 tombol teks ("Naik", "Turun", "Hapus") pada `#footerNavList` menjadi 3 tombol ikon kotak `.adm-order-btn-*` seragam dengan Varian Produk & Tabel Ukuran, tanpa merusak export helper untuk `admin-settings.js`.
- **File Terdampak (3 file):** `public/js/admin-settings-footer.js`, `public/css/admin/page-settings.css`, `views/partials/admin-header.ejs`
- **Langkah Kerja:**
  1. Di `public/js/admin-settings-footer.js`: tambahkan `ORDER_ICON_SPECS` (`up`, `down`, `trash`) dan `createOrderSvgIcon(name)` (memakai `document.createElementNS`, `stroke-width="2.4"` + `adm-order-icon-chevron` untuk Up/Down dan `stroke-width="2"` + garis dalam trash + `adm-order-icon-trash` untuk Trash). Pertahankan export existing (`ICON_PATHS`, `createSvgIcon`, dll.) yang diimpor oleh `public/js/admin-settings.js`.
  2. Perbarui `createFooterControlBtn` dan `createFooterNavRow`: container `controls.className = 'stg-footer-item-controls adm-order-actions'`; tombol Up/Down memakai `adm-order-btn adm-order-btn--move stg-footer-ctrl-btn` (`data-action="up"|"down"`); tombol Delete memakai `adm-order-btn adm-order-btn--delete stg-footer-ctrl-btn` (`data-action="delete"`); ketiganya hanya berisi ikon SVG tanpa `<span>` teks.
  3. Di `syncFooterRowIndexes(rows)`: sinkronkan `title` bersamaan dengan `aria-label` (`Naikkan menu ke-${num}`, `Turunkan menu ke-${num}`, `Hapus menu ke-${num}`); pertahankan `disabled` pada ujung daftar serta `focusRowControlAfterMove(row, dir)`.
  4. Di `public/css/admin/page-settings.css`: ubah `.stg-footer-item-controls` menjadi `gap: 6px; flex-wrap: nowrap;`; pisahkan `.stg-footer-ctrl-btn` dari `.stg-footer-add-btn` (baris 400–408) agar `.stg-footer-add-btn` tetap `min-height: 44px; min-width: 44px; padding: 6px 12px;` sementara `.stg-footer-ctrl-btn` mewarisi dimensi/state dari `.adm-order-btn` (`36x36px` desktop, `44x44px` mobile `<= 640px` / `pointer: coarse`).
  5. Di `views/partials/admin-header.ejs`: perbarui `?v=20261207-1` pada `<link>` `buttons.css` dan loop `activePageStyles`.
- **Kontrak Data Eksplisit:**
  - Selector hook tetap terjaga: `#footerNavList`, `.stg-footer-item`, `.stg-footer-ctrl-btn`, `[data-action="up"|"down"|"delete"]`.
  - Payload `#footer_nav_links_json` (`[{ label_id, label_en, url }]`, `0..4` item) dan validasi `validateFooterNavContext` / `isAllowedClientFooterUrl` tetap identik.
  - Kepatuhan konvensi: `public/js/admin-settings-footer.js <= 300` baris, tiap fungsi `<= 40` baris, kedalaman `<= 2`.
- **Referensi Pola:** `ICON_SPECS`/`createSvgIcon` di `public/js/admin-product-variants.js` & `syncFooterRowIndexes`/`focusRowControlAfterMove` di `public/js/admin-settings-footer.js`.
- **Batasan Negatif:** Dilarang mengedit `public/js/admin-settings.js`, `services/settingService.js`, atau `views/admin/settings/partials/footer-content-card.ejs`. Dilarang mengubah style `.stg-footer-add-btn` atau `.stg-footer-fields`.
- **Skill Relevan (2):** `antislop-ui`, `antislop-layoutmobile`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-t323-setting-footer-service.js tests/test-admin-css-modular.js`

---

### `[DONE]` T-509 `[Tier: Argon Medium]` — Unit & E2E Playwright QA Regresi Multi-Viewport (Admin Reorder Buttons + Matriks CTA Global)
- **Konteks:** Verifikasi menyeluruh unit & Playwright E2E atas fix CTA Global (4×2 kombinasi ON/OFF + 404 + navbar active state) dan paritas visual/aksesibilitas tombol `.adm-order-btn-*` lintas 5 viewport (`320px`–`1440px`) ID & EN.
- **File Terdampak (3 file):** `tests/test-public-services.js`, `tests/test-t505-t508-admin-reorder-cta-qa.js`, `tests/test-t327-footer-news-alert-regression.js`
- **Langkah Kerja:**
  1. Di `tests/test-public-services.js`: tambahkan assertion pada `getProductDetailData` (`viewData.path === '/products/hdpe-bag'`, `viewData.ctaPageKey === 'product_detail'`, `draftDetail.notFoundData.ctaPageKey === '404'`) dan `getPostDetailData` (`viewData.path === '/news/published-slug'`, `viewData.ctaPageKey === 'news_detail'`, `draftRes.notFoundData.ctaPageKey === '404'`).
  2. Buat `tests/test-t505-t508-admin-reorder-cta-qa.js` (`node:test` + Playwright + `ejs.renderFile`):
     - **Matriks CTA Global (ID & EN):** uji 4 kombinasi ON/OFF independen `products` vs `product_detail` (`/products` & `/products/:slug`), 4 kombinasi `news` vs `news_detail` (`/news` & `/news/:slug`), edge case trailing slash & query string, serta rute 404 (`/halaman-tidak-ada`, `/products/tidak-ada`, `/news/tidak-ada`); verifikasi `.nav-link.active` pada `Produk` dan `Berita` tetap benar; simpan & pulihkan `global_cta_pages_json` di `after()`.
     - **Konsistensi Tombol Admin Multi-Viewport (`320px`, `375px`, `768px`, `1024px`, `1440px`):** uji `/admin/products/create` (Varian + Tabel Ukuran), `/admin/settings` (Menu Footer Kanan), dan `/admin/home-content` (Tab CTA Global); verifikasi paritas computed styles (`width`, `height`, `borderRadius`, `backgroundColor`, `borderColor`, `color`) antara `.adm-order-btn--move` dan `.adm-order-btn--delete` di ketiga lokasi (`36x36px` di `768/1024/1440px`, `44x44px` di `320/375px`), kontras WCAG AA (`>= 3:1` UI), `aria-label`, `title`, `:disabled`, fokus keyboard (`focus-visible` + `focusRowControlAfterMove`), interaksi reorder/hapus, 0 console error, dan 0 horizontal overflow.
  3. Di `tests/test-t327-footer-news-alert-regression.js` (baris 286): perbarui assertion `.stg-footer-ctrl-btn` menjadi `>= 44px` pada `viewport.width <= 640` dan `>= 36px` pada `viewport.width > 640`.
- **Kontrak Data Eksplisit:** Hook `after()` wajib mengembalikan `settings` DB ke kondisi semula; 0 console/page error dan 0 404 aset pada seluruh viewport uji.
- **Referensi Pola:** `tests/test-t327-footer-news-alert-regression.js` dan `tests/test-admin-css-visual-qa.js`.
- **Batasan Negatif:** Dilarang memodifikasi kode produksi (`services/`, `controllers/`, `views/`, `public/`) atau `database/seeds/snapshot.json`.
- **Skill Relevan (1):** `browser-testing-with-devtools`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-public-services.js tests/test-admin-css-modular.js tests/test-t505-t508-admin-reorder-cta-qa.js tests/test-t327-footer-news-alert-regression.js`
