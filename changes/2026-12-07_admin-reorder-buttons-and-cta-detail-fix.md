# Proposal Perubahan: Penyeragaman Komponen Tombol Reorder/Hapus Admin & Fix Bug Visibilitas CTA Global Detail Produk/Berita

**Tanggal:** 2026-12-07  
**Status:** MERGED KE SPEC (2026-12-07) — SIAP IMPLEMENTASI T-505..T-509 (1 TASK PER SESI)  
**Cakupan:** Bug Fix A1 (tanpa perubahan spek) + Revisi Komponen UI Admin B1 & B2 + QA Regresi C1  

---

## 1. Konteks

Menyeragamkan komponen tombol urut (Up/Down) dan hapus (Trash) pada Tabel Ukuran Produk (`#dynamicSizeEditor`) serta Settings — Tautan Menu Footer Kanan (`#footerNavList`) menggunakan 1 komponen shared CSS `.adm-order-btn-*` di `public/css/admin/buttons.css` agar identik dengan tombol Varian Produk berbasis token `public/css/admin/tokens.css`.  
Memperbaiki bug visibilitas CTA Global pre-footer di mana checkbox `Detail Produk (/products/:slug)`, `Detail Berita (/news/:slug)`, dan `Halaman 404` tidak bekerja independen akibat penimpaan `viewData.path` dan tidak adanya `ctaPageKey` eksplisit.  
Tampilan visual Homepage (`views/public/index.ejs`), banner CTA publik, skema database, dan seed snapshot tetap tidak berubah.

---

## 2. Delta Spesifikasi per Modul (Kondisi Terkunci)

> **Catatan Item A1 (Bug Fix Tanpa Perubahan Spek):**  
> Perbaikan visibilitas CTA Global pre-footer untuk Detail Produk (`/products/:slug`), Detail Berita (`/news/:slug`), dan Halaman `404` merupakan **bug fix terhadap kontrak 9 halaman yang sudah ada** di [prd/contact-footer.md](../.agents/prd/contact-footer.md) dan [tech/contact-footer.md](../.agents/tech/contact-footer.md). Tidak ada perubahan dokumen PRD/Tech untuk item A1.

### A. `.agents/prd/admin-ui.md` (Item B1 & B2)
- **Kondisi Lama (`FR-29`):** Hanya mendefinisikan 4 varian tombol teks/ikon `.adm-btn` (`primary`, `secondary`, `neutral`, `danger`) dan format slug ringkas; tombol urut (Up/Down) dan hapus ikon kotak pada repeater/builder admin belum terstandarisasi lintas modul.
- **Kondisi Baru (`FR-29` poin 5 baru):** Menetapkan standar **Komponen Tombol Aksi Urut & Hapus Baris/Item Admin (`.adm-order-btn-*`)** untuk kontrol urutan naik/turun dan hapus pada repeater/builder admin (Grup & Opsi Varian Produk, Baris Tabel Ukuran Produk, dan Repeater Menu Footer Kanan):
  - 3 tombol ikon kotak sejajar (`gap: 6px`), sudut membulat (`var(--r-md)`), ukuran `36x36px` di desktop dan otomatis `44x44px` di viewport mobile/sentuh (`<= 640px` / `pointer: coarse`).
  - Tombol Naik/Turun (`.adm-order-btn--move`): latar hijau lembut (`var(--primary-subtle)`), border (`var(--primary-border)`), ikon chevron SVG (`var(--primary)`), state `:hover` dalam `@media (hover: hover)` (`var(--primary)` + ikon `var(--bg-surface)`), `:active` (`var(--primary-hover)`), `:focus-visible` (`var(--primary)` + `var(--focus-ring)`), serta `:disabled` netral (`var(--bg-subtle)`, `var(--border-main)`, `var(--text-tertiary)`).
  - Tombol Hapus (`.adm-order-btn--delete`): kotak netral sejajar (`var(--bg-surface-alt)`, `var(--border-main)`, ikon trash `var(--text-muted)`), hover destruktif dalam `@media (hover: hover)` (`var(--danger-hover-bg)`, `var(--st-ditolak-border)`, `var(--danger-solid)`), `:active` (`var(--danger-hover-border)`, `var(--danger-text-deep)`), dan `:focus-visible` (`var(--danger-solid)`).
  - Animasi mikro mematuhi `@media (prefers-reduced-motion: reduce)`; setiap tombol wajib memiliki `aria-label` dan `title` deskriptif.

### B. `.agents/tech/admin-ui.md` & `.agents/tech/admin-ui-pagination.md` (Item B1, B2 & Pemecahan Modul)
- **Kondisi Lama:** `tech/admin-ui.md` (`7,566 B`) menyimpan Seksi 2 (`.adm-btn-*`) sekaligus Seksi 6 (Komponen Paginasi Varian 1 `.pgn-*`). Styling tombol urut/hapus varian tersebar di `page-product-editors.css` dan `page-settings.css`.
- **Kondisi Baru:**
  - **Pemecahan bersih (Keputusan #6a):** Memindahkan Seksi 6 (Komponen Paginasi Bersama Varian 1) dari `tech/admin-ui.md` ke berkas baru `.agents/tech/admin-ui-pagination.md` (simetris 1:1 dengan `prd/admin-ui-pagination.md`) dan memperbarui tautan baris `Admin UI Pagination` di `.agents/INDEX.md` (tetap 54 baris).
  - **Seksi 2.D baru di `tech/admin-ui.md`:** Mendefinisikan arsitektur komponen bersama `.adm-order-actions`, `.adm-order-btn`, `.adm-order-btn--move`, `.adm-order-btn--delete`, `.adm-order-icon-chevron`, dan `.adm-order-icon-trash` di `public/css/admin/buttons.css` (`36x36px` desktop, `44x44px` di `@media (max-width: 640px), (pointer: coarse)`), 100% berbasis token `public/css/admin/tokens.css`, bebas raw hex, dan terisolasi dari `.adm-btn-*` maupun `.btn-row-action`/`.btn-row-delete` di `forms-inputs.css`.

### C. `.agents/tech/admin-ui-css.md` (Item B1 & B2)
- **Kondisi Lama (Tabel Peta 21 Berkas):**
  - Baris #3 (`buttons.css`): `.adm-btn`, `.adm-btn-primary/secondary/neutral/danger`, `.adm-btn-sm/block`, `.is-loading`, hover/reduced-motion.
  - Baris #16 (`page-product-editors.css`): `.prod-size-*`, `.btn-col-*`, `.btn-row-*`, `.adm-var-*`.
- **Kondisi Baru (Tabel Peta 21 Berkas, dengan pemadatan ringan agar tetap `< 8 KB`):**
  - Baris #3 (`buttons.css`): menambahkan `.adm-order-actions`, `.adm-order-btn*` sebagai komponen standar global tombol urut/hapus admin.
  - Baris #16 (`page-product-editors.css`): menghapus `.btn-row-action.btn-row-move` dan duplikasi `.adm-var-btn-move`/`.adm-var-btn-del-*`, menyisakan layout/grid `.prod-size-*`, `.btn-col-*`, `.adm-var-*`.

### D. `.agents/prd/admin-products-rfq.md` (Item B1)
- **Kondisi Lama (`FR-26` poin 6):** Menyebutkan reorder kolom/baris pada Tabel Ukuran Dinamis tanpa menyelaraskan tombol barisnya dengan Grup Varian Produk.
- **Kondisi Baru (`FR-26` poin 6):** Menegaskan kontrol aksi **baris** (Naik, Turun, Hapus) di `#dynamicSizeEditor` memakai komponen tombol seragam `.adm-order-btn-*` (selaras dengan Grup Varian Produk `FR-40`), sedangkan tombol header kolom (`thead`, `.btn-col-action`) tetap ringkas `26x26px`. Konfirmasi SweetAlert2, `disabled` ujung baris, navigasi keyboard sel, dan modal salin kolom tetap dipertahankan.

### E. `.agents/tech/admin-products-rfq.md` (Item B1)
- **Kondisi Lama (Seksi 2.1):** Merinci `#dynamicSizeEditor` secara ringkas; `public/js/admin-size-table.js` masih memakai `innerHTML` dengan ukuran tombol tak seragam (`.btn-row-move` `26x26px` vs `.btn-row-delete` `38x38px`) dan `.prod-size-col-action` selebar `90px`.
- **Kondisi Baru (Seksi 2.1):** `public/js/admin-size-table.js` merender tombol baris Naik/Turun/Hapus memakai `.adm-order-btn` (`.adm-order-btn--move` & `.adm-order-btn--delete`) dengan ikon SVG dibangun lewat DOM API aman (`document.createElementNS`, pola `createSvgIcon`/`createIconBtn` di `public/js/admin-product-variants.js`) tanpa `innerHTML`; `.prod-size-col-action` dilebarkan (`min-width: 136px` desktop, `min-width: 160px` pada `<= 640px`) dengan `.prod-size-row-actions` `gap: 6px; flex-wrap: nowrap;`. Tombol header kolom `.btn-col-action` tetap ringkas.

### F. `.agents/prd/settings.md` (Item B2)
- **Kondisi Lama (`FR-23` poin 2):** Menyebutkan kontrol Naik/Turun dan tombol Hapus pada Repeater Menu Footer Kanan (`0–4` item) tanpa spesifikasi penyeragaman ikon kotak.
- **Kondisi Baru (`FR-23` poin 2):** Menyelaraskan ketiga kontrol item (Naik, Turun, dan Hapus) pada Repeater Menu Footer Kanan menjadi 3 tombol ikon kotak seragam `.adm-order-btn-*` (`FR-29` di `prd/admin-ui.md`, tanpa teks tampak, dilengkapi `aria-label` dan `title` dinamis per indeks), dengan pemulihan fokus keyboard pasca-geser, state `disabled` ujung daftar, dan validasi `footer_nav_links_json`.

### G. `.agents/tech/settings-footer.md` (Item B2)
- **Kondisi Lama (Seksi 4):** Masih merujuk berkas lama `public/js/admin-settings.js` dan `public/css/admin.css` dengan 3 tombol teks `.adm-btn.adm-btn-sm.stg-footer-ctrl-btn` ("Naik", "Turun", "Hapus").
- **Kondisi Baru (Seksi 4):** Memperbarui referensi ke `public/js/admin-settings-footer.js` dan `public/css/admin/page-settings.css`, menggunakan `.adm-order-actions` + 3 tombol ikon kotak `.adm-order-btn.adm-order-btn--move.stg-footer-ctrl-btn` (Up/Down) dan `.adm-order-btn.adm-order-btn--delete.stg-footer-ctrl-btn` (Trash) dengan SVG DOM API (`createElementNS`), mempertahankan `[data-action="up"|"down"|"delete"]`, `aria-label` + `title` dinamis per indeks, `focusRowControlAfterMove`, dan dimensi responsif `36x36px` desktop / `44x44px` mobile (`<= 640px` / `pointer: coarse`).

---

## 3. Keputusan Terkunci (Disetujui Azis — 2026-12-07)

| # | Keputusan | Pilihan Terkunci | Dampak Implementasi |
| :---: | :--- | :--- | :--- |
| 1 | Tombol "Hapus" di Settings → Tautan Menu Footer Kanan | **Opsi a** — 3 tombol ikon kotak sejajar (Up, Down, Trash) | `admin-settings-footer.js` merender `.adm-order-btn--move` (Up/Down) & `.adm-order-btn--delete` (Trash) tanpa teks, dengan `aria-label` & `title` dinamis. |
| 2 | Header kolom (`thead`) Tabel Ukuran Produk | **Opsi a** — Hanya tombol baris (Up/Down/Trash) yang disamakan | `.btn-col-action` tetap ringkas `26x26px`; hanya tombol baris `tbody` di `admin-size-table.js` yang dimigrasi. |
| 3 | Ukuran tombol Desktop vs Mobile | **Opsi a** — `36x36px` desktop, `44x44px` di `<= 640px` / `pointer: coarse` | Diterapkan terpusat di `buttons.css` + penyesuaian lebar `.prod-size-col-action` mobile (`160px`) & 1 assertion di `tests/test-t327-footer-news-alert-regression.js`. |
| 4 | Deteksi halaman `404` pada CTA Global | **Opsi a** — Ikut diperbaiki dalam Bug Fix A1 (`T-505`) | Tambah `ctaPageKey: '404'` di `views/public/404.ejs` + service 404/error + whitelist 9 `ctaPageKey` di `views/partials/cta-global.ejs`. |
| 5 | Arsitektur CSS tombol bersama | **Opsi a** — Ekstrak ke `public/css/admin/buttons.css` | Satu komponen `.adm-order-btn-*` dipakai ulang di Varian Produk, Tabel Ukuran, dan Settings Footer Kanan (tetap 21 file CSS). |
| 6 | Pemecahan `.agents/tech/admin-ui.md` (`~8KB`) | **Opsi a** — Pindahkan Seksi 6 Paginasi ke `tech/admin-ui-pagination.md` | Simetris 1:1 dengan `prd/admin-ui-pagination.md`, `INDEX.md` tetap 54 baris, `tech/admin-ui.md` turun menjadi ~5.9 KB. |

---

## 4. Rencana Task Implementasi (Medium-Ready, Mulai T-505)

> Penomoran melanjutkan task terakhir di `.agents/3-TASKS.md` (`T-504` terarsip &rarr; mulai **T-505**). Dikerjakan 1 task per sesi.

### T-505 `[Tier: Argon Medium]` — Fix Pemetaan `pageKey` CTA Global untuk Detail Produk, Detail Berita & Halaman 404
- **Jenis:** Bug Fix (Item A1 — Tanpa Perubahan Spek)
- **Akar Masalah Terverifikasi di Kode:**
  1. `app.js` (baris 140) menetapkan `res.locals.path = req.path` (mis. `'/products/kantong-hdpe'` dan `'/news/artikel-1'`).
  2. `services/publicProductService.js` (`buildDetailResult`, baris 232) menimpa `viewData.path = '/products'` dan `services/publicPostService.js` (`getPostDetailData`, baris 173) menimpa `viewData.path = '/news'`.
  3. Di `views/partials/cta-global.ejs` (baris 13–22), `currentPath === '/products'` dan `currentPath === '/news'` selalu cocok lebih dulu sehingga `pageKey` jatuh ke `'products'` / `'news'` alih-alih `'product_detail'` / `'news_detail'`.
  4. Selain itu, `cta-global.ejs` belum menormalisasi query string / trailing slash (`'/products/'` salah cocok ke `product_detail`), dan halaman `404` (`middleware/errorHandler.js` baris 22, `buildProductNotFoundData` baris 264, `resolveMissingPostResult` baris 156) tidak memetakan `pageKey = '404'` sehingga jatuh ke `'home'` / `'products'` / `'news'`.
- **File Terdampak (4 file):**
  - `services/publicProductService.js`
  - `services/publicPostService.js`
  - `views/partials/cta-global.ejs`
  - `views/public/404.ejs`
- **Langkah Bernomor:**
  1. Di `services/publicProductService.js`:
     - Pada `buildDetailResult`, ubah `viewData.path` menjadi `` `/products/${product.slug || product.id}` `` dan tambahkan `ctaPageKey: 'product_detail'`.
     - Pada `buildProductNotFoundData` dan `buildProductErrorData`, tambahkan `ctaPageKey: '404'`.
  2. Di `services/publicPostService.js`:
     - Pada `getPostDetailData`, ubah `viewData.path` menjadi `` `/news/${post.slug || slug}` `` dan tambahkan `ctaPageKey: 'news_detail'`.
     - Pada `resolveMissingPostResult` dan `buildPostErrorData`, tambahkan `ctaPageKey: '404'`.
  3. Di `views/partials/cta-global.ejs`:
     - Definisikan whitelist `ALLOWED_PAGE_KEYS = ['home', 'about', 'products', 'product_detail', 'capabilities', 'news', 'news_detail', 'contact', '404']`.
     - Jika `typeof ctaPageKey === 'string'` dan termasuk dalam `ALLOWED_PAGE_KEYS`, gunakan langsung sebagai `pageKey`.
     - Jika tidak, normalisasi `currentPath` dengan memotong query string (`split('?')[0]`) dan menghapus trailing slash berlebih kecuali root `'/'` (`replace(/\/+$/, '') || '/'`), lalu petakan ke 9 `pageKey` yang akurat (`/products` &rarr; `'products'`, `/products/...` &rarr; `'product_detail'`, `/news` &rarr; `'news'`, `/news/...` &rarr; `'news_detail'`, `/404` &rarr; `'404'`, dst.).
  4. Di `views/public/404.ejs`, ubah baris include footer menjadi `<%- include('../partials/footer', { ctaPageKey: '404' }) %>` agar seluruh render `public/404` (termasuk `notFoundHandler` di `middleware/errorHandler.js`) memetakan `pageKey = '404'` secara deterministik.
- **Kontrak Data Eksplisit:**
  - `viewData.path`: `/products/<slug_atau_id>` (detail produk), `/news/<slug>` (detail berita). [navbar.ejs](file:///home/itpc/Euodoo/views/partials/navbar.ejs#L52-L65) sudah mengecek `path === '/products' || path.startsWith('/products/')` dan `path === '/news' || path.startsWith('/news/')`, sehingga highlight menu aktif tetap utuh.
  - `viewData.ctaPageKey`: whitelist ketat 9 nilai (`'home' | 'about' | 'products' | 'product_detail' | 'capabilities' | 'news' | 'news_detail' | 'contact' | '404'`).
  - Status HTTP tidak berubah: `200` (detail valid), `301` (redirect slug berita lama), `404` (tidak ditemukan), `500` (error server).
  - Fallback jika `ctaData` kosong atau `path` kosong tetap aman tanpa runtime error.
- **Referensi Pola:** `views/partials/navbar.ejs` (baris 52 & 62) dan `views/partials/cta-global.ejs` (baris 1–36).
- **Batasan Negatif:**
  - DILARANG mengedit `views/public/index.ejs`, `views/partials/navbar.ejs`, `views/admin/home-content/partials/tab-cta.ejs`, atau `public/css/components/cta-reveal.css`.
  - DILARANG mengubah struktur `global_cta_pages_json`, sanitasi `isSafeHref`, atau tampilan visual banner CTA.
- **Skill Relevan (1):** `debugging-and-error-recovery`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-public-services.js`

---

### T-506 `[Tier: Hydrogen Medium]` — Ekstrak Komponen Shared CSS Tombol Urut & Hapus Admin (`.adm-order-btn-*`) & Migrasi Varian Produk
- **Jenis:** Revisi Komponen UI Admin (Fondasi B1 & B2)
- **File Terdampak (3 file):**
  - `public/css/admin/buttons.css`
  - `public/css/admin/page-product-editors.css`
  - `public/js/admin-product-variants.js`
- **Langkah Bernomor:**
  1. Di `public/css/admin/buttons.css`, tambahkan komponen standar `.adm-order-actions` (`display: inline-flex; align-items: center; gap: 6px; flex-wrap: nowrap;`) dan `.adm-order-btn` (`width: 36px; height: 36px; min-width: 36px; padding: 0; border-radius: var(--r-md); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; transition: background-color var(--ease), border-color var(--ease), color var(--ease), box-shadow var(--ease), transform var(--ease), opacity var(--ease);`).
  2. Definisikan varian `.adm-order-btn--move` berbasis token `public/css/admin/tokens.css`:
     - Default: `background: var(--primary-subtle); border: 1px solid var(--primary-border); color: var(--primary); box-shadow: var(--shadow-xs);`
     - Hover (`@media (hover: hover)`): `background: var(--primary); border-color: var(--primary); color: var(--bg-surface); box-shadow: var(--shadow-sm); transform: translateY(-1px);`
     - Active: `background: var(--primary-hover); border-color: var(--primary-hover); color: var(--bg-surface); transform: translateY(0);`
     - Focus-visible: `outline: 2px solid var(--primary); outline-offset: 2px; box-shadow: var(--focus-ring);`
     - Disabled: `background: var(--bg-subtle); border-color: var(--border-main); color: var(--text-tertiary); box-shadow: none; opacity: 0.55; cursor: not-allowed; transform: none;`
  3. Definisikan varian `.adm-order-btn--delete` sejajar:
     - Default: `background: var(--bg-surface-alt); border: 1px solid var(--border-main); color: var(--text-muted);`
     - Hover (`@media (hover: hover)`): `background: var(--danger-hover-bg); border-color: var(--st-ditolak-border); color: var(--danger-solid); box-shadow: var(--shadow-xs); transform: translateY(-1px);`
     - Active: `background: var(--danger-hover-bg); border-color: var(--danger-hover-border); color: var(--danger-text-deep); transform: translateY(0);`
     - Focus-visible: `outline: 2px solid var(--danger-solid); outline-offset: 2px;`
     - Disabled: `background: var(--bg-subtle); border-color: var(--border-main); color: var(--text-tertiary); box-shadow: none; opacity: 0.55; cursor: not-allowed; transform: none;`
  4. Tambahkan ukuran ikon `.adm-order-icon-chevron` (`16px x 16px`, `display: block`) & `.adm-order-icon-trash` (`15px x 15px`, `display: block`), target sentuh mobile `@media (max-width: 640px), (pointer: coarse)` (`width: 44px; height: 44px; min-width: 44px;`), serta sertakan `.adm-order-btn`, `.adm-order-icon-chevron`, `.adm-order-icon-trash` di blok `@media (prefers-reduced-motion: reduce)` yang sudah ada (tanpa menduplikasi selector pada konteks `@media` sama).
  5. Di `public/js/admin-product-variants.js`:
     - Perbarui `ICON_SPECS` agar memakai class `adm-order-icon-chevron` (untuk `up`/`down`, `sw: '2.4'`) dan `adm-order-icon-trash` (untuk `trash`, `sw: '2'`).
     - Perbarui container `.adm-var-opt-actions` & `.adm-var-group-actions` agar menyertakan class `adm-order-actions`.
     - Perbarui tombol Up/Down menjadi `adm-order-btn adm-order-btn--move adm-var-btn-move` dan tombol Hapus menjadi `adm-order-btn adm-order-btn--delete adm-var-btn-del-opt` / `adm-var-btn-del-group`.
  6. Di `public/css/admin/page-product-editors.css`, hapus aturan duplikat `.adm-var-btn-move*` dan `.adm-var-btn-del-*` (baris 247–310) karena kini ditangani oleh `buttons.css`. Biarkan `.btn-row-action.btn-row-move` sementara sampai dihapus di `T-507`.
- **Kontrak Data Eksplisit:**
  - Class CSS global baru: `.adm-order-actions`, `.adm-order-btn`, `.adm-order-btn--move`, `.adm-order-btn--delete`, `.adm-order-icon-chevron`, `.adm-order-icon-trash`.
  - Zero raw hex; semua warna menggunakan token `public/css/admin/tokens.css`.
  - Total baris `public/css/admin/buttons.css` wajib `<= 600` baris (estimasi ~340 baris); jumlah file di `public/css/admin/` tetap tepat 21 berkas.
- **Referensi Pola:** `.adm-var-btn-move` di `public/css/admin/page-product-editors.css` (baris 240–310) dan struktur `@media (hover: hover)` / `@media (prefers-reduced-motion: reduce)` di `public/css/admin/buttons.css`.
- **Batasan Negatif:**
  - DILARANG mengubah aturan existing `.adm-btn`, `.adm-btn-primary/secondary/neutral/danger`, `.btn-row-action`, atau `.btn-row-delete` di `public/css/admin/forms-inputs.css`.
  - DILARANG menambah berkas `.css` baru di `public/css/admin/`.
  - DILARANG mengubah struktur JSON `variants_json` atau logika preset di `public/js/admin-product-variants.js`.
  - DILARANG menduplikasi selector pada konteks `@media` yang sama (`test-admin-css-modular.js`).
- **Skill Relevan (2):** `antislop-ui`, `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `node --test tests/test-admin-css-modular.js`

---

### T-507 `[Tier: Argon Medium]` — Penyeragaman Tombol Baris Up/Down/Trash pada Tabel Ukuran Produk (`admin-size-table.js`)
- **Jenis:** Revisi Komponen UI Admin (Item B1)
- **File Terdampak (2 file):**
  - `public/js/admin-size-table.js`
  - `public/css/admin/page-product-editors.css`
- **Langkah Bernomor:**
  1. Di `public/js/admin-size-table.js`, tambahkan konstanta `SVG_NS = 'http://www.w3.org/2000/svg'`, peta `ROW_ICON_SPECS` (`up`, `down`, `trash`), helper `createSizeSvgIcon(name)` (menggunakan `document.createElementNS`), dan helper `createRowActionBtn(config)` meniru pola `public/js/admin-product-variants.js`.
  2. Ganti pembuatan tombol `btnUp`, `btnDown`, dan `btnDeleteRow` pada `render()` (baris 193–225) tanpa `innerHTML`:
     - Container `rowActions.className = 'prod-size-row-actions adm-order-actions'`.
     - `btnUp`: class `adm-order-btn adm-order-btn--move`, `data-action="up"`, `title="Geser baris ke atas"`, `aria-label="Geser baris ke atas"`, `disabled = rowIdx === 0`, ikon `'up'` (`stroke-width="2.4"`, class `adm-order-icon-chevron`).
     - `btnDown`: class `adm-order-btn adm-order-btn--move`, `data-action="down"`, `title="Geser baris ke bawah"`, `aria-label="Geser baris ke bawah"`, `disabled = rowIdx === rows.length - 1`, ikon `'down'` (`stroke-width="2.4"`, class `adm-order-icon-chevron`).
     - `btnDeleteRow`: class `adm-order-btn adm-order-btn--delete`, `data-action="delete"`, `title="Hapus baris"`, `aria-label="Hapus baris ${rowIdx + 1}"`, ikon `'trash'` (`stroke-width="2"`, class `adm-order-icon-trash`).
  3. Di `public/css/admin/page-product-editors.css`:
     - Hapus aturan lama `.btn-row-action.btn-row-move*` (baris 129–152) karena sudah tidak dipakai di seluruh repo.
     - Perlebar `.prod-size-col-action` dari `width: 90px; min-width: 90px;` menjadi `width: 136px; min-width: 136px;` dan tambahkan `.prod-size-col-action { width: 160px; min-width: 160px; }` di blok `@media (max-width: 640px)` yang sudah ada.
     - Perbarui `.prod-size-row-actions` menjadi `gap: 6px; flex-wrap: nowrap;`.
  4. Pertahankan penuh konfirmasi SweetAlert2 (`confirmDeleteRow`), logika clear saat 1 baris tersisa, navigasi keyboard panah/Enter, modal `#modalCopySizeColumns`, dan `serializeAndSync()`.
- **Kontrak Data Eksplisit:**
  - Atribut tombol baris: `type="button"`, `data-action="up" | "down" | "delete"`, `title`, `aria-label`, `disabled` pada baris ujung.
  - Payload `#inputSizeTable` (`name="size_table"`): format JSON `{ columns: [{ id, label }], rows: [{ [colId]: string }] }` tidak berubah.
  - Zero `innerHTML` pada pembuatan tombol baris.
- **Referensi Pola:** `ICON_SPECS`, `createSvgIcon`, `createIconBtn` di `public/js/admin-product-variants.js` (baris 112–152).
- **Batasan Negatif:**
  - DILARANG mengubah tombol header kolom `.btn-col-action` (`thead`).
  - DILARANG mengubah `services/productSizeTableService.js`, `views/admin/products/partials/size-table.ejs`, atau skema `size_table`.
  - DILARANG menggunakan handler/style inline baru.
- **Skill Relevan (1):** `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-admin-css-modular.js`
  - `node tests/test-product-dynamic-size-table-qa.js`

---

### T-508 `[Tier: Argon Medium]` — Penyeragaman Tombol Up/Down & Trash pada Settings — Tautan Menu Footer Kanan
- **Jenis:** Revisi Komponen UI Admin (Item B2)
- **File Terdampak (3 file):**
  - `public/js/admin-settings-footer.js`
  - `public/css/admin/page-settings.css`
  - `views/partials/admin-header.ejs` *(hanya pembaruan query cache-buster `?v=` pada `buttons.css` dan loop `activePageStyles`)*
- **Langkah Bernomor:**
  1. Di `public/js/admin-settings-footer.js`, buat peta `ORDER_ICON_SPECS` (`up`, `down`, `trash`) dan helper `createOrderSvgIcon(name)` (menggunakan `document.createElementNS` dengan `stroke-width="2.4"` + `adm-order-icon-chevron` untuk Up/Down, serta `stroke-width="2"` + garis dalam trash + `adm-order-icon-trash` untuk Trash, identik dengan `admin-product-variants.js`). Pertahankan `ICON_PATHS` & `createSvgIcon` yang diekspor karena diimpor oleh `public/js/admin-settings.js`.
  2. Perbarui `createFooterControlBtn` dan `createFooterNavRow`:
     - Container `controls.className = 'stg-footer-item-controls adm-order-actions'`.
     - Tombol `up` & `down`: class `adm-order-btn adm-order-btn--move stg-footer-ctrl-btn`, `data-action="up" | "down"`, hanya berisi ikon SVG (`createOrderSvgIcon('up' | 'down')`, tanpa teks `<span>`).
     - Tombol `delete`: class `adm-order-btn adm-order-btn--delete stg-footer-ctrl-btn`, `data-action="delete"`, hanya berisi ikon SVG (`createOrderSvgIcon('trash')`, tanpa teks `<span>`).
  3. Di `syncFooterRowIndexes(rows)`, sinkronkan atribut `title` bersamaan dengan `aria-label` (`Naikkan menu ke-${num}`, `Turunkan menu ke-${num}`, `Hapus menu ke-${num}`); pertahankan `disabled` pada item pertama/terakhir serta `focusRowControlAfterMove(row, dir)`.
  4. Di `public/css/admin/page-settings.css`:
     - Perbarui `.stg-footer-item-controls` `gap: 6px; flex-wrap: nowrap;`.
     - Pisahkan `.stg-footer-ctrl-btn` dari aturan `.stg-footer-add-btn` (baris 400–408) sehingga `.stg-footer-add-btn` tetap mempertahankan `min-height: 44px; min-width: 44px; padding: 6px 12px;` dan `:focus-visible`, sementara `.stg-footer-ctrl-btn` sepenuhnya mewarisi ukuran/padding/state bersih dari `.adm-order-btn` di `buttons.css` (`36x36px` desktop, `44x44px` mobile `<= 640px` / `pointer: coarse`).
  5. Di `views/partials/admin-header.ejs`, naikkan versi `?v=20261207-1` pada `<link>` `buttons.css` dan loop `activePageStyles` untuk memastikan cache browser diperbarui.
- **Kontrak Data Eksplisit:**
  - Selector hook tetap terjaga: `#footerNavList`, `.stg-footer-item`, `.stg-footer-ctrl-btn`, `[data-action="up"]`, `[data-action="down"]`, `[data-action="delete"]`.
  - `aria-label` & `title` dinamis per indeks (`1..4`); `focusRowControlAfterMove` & fokus pasca-hapus tetap identik.
  - Export publik dari `public/js/admin-settings-footer.js` (`ICON_PATHS`, `createSvgIcon`, `createEl`, `inputVal`, `parseStoredList`, `failValidation`, dst.) tetap kompatibel dengan `public/js/admin-settings.js`.
  - Payload hidden `#footer_nav_links_json` (`[{ label_id, label_en, url }]`, `0..4` item) & validasi `validateFooterNavContext` / `isAllowedClientFooterUrl` tetap identik.
  - Kepatuhan konvensi: `public/js/admin-settings-footer.js` tetap `<= 300` baris, setiap fungsi `<= 40` baris, kedalaman `<= 2`.
- **Referensi Pola:** `ICON_SPECS`/`createSvgIcon` di `public/js/admin-product-variants.js` dan `syncFooterRowIndexes`/`focusRowControlAfterMove` di `public/js/admin-settings-footer.js`.
- **Batasan Negatif:**
  - DILARANG mengedit `public/js/admin-settings.js`, `services/settingService.js`, atau `views/admin/settings/partials/footer-content-card.ejs`.
  - DILARANG mengubah style `.stg-footer-add-btn`, `.stg-footer-fields`, atau komponen Settings lain di luar `.stg-footer-item-controls` / `.stg-footer-ctrl-btn`.
- **Skill Relevan (2):** `antislop-ui`, `antislop-layoutmobile`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-t323-setting-footer-service.js tests/test-admin-css-modular.js`

---

### T-509 `[Tier: Argon Medium]` — Unit & E2E Playwright QA Regresi Multi-Viewport (Admin Reorder Buttons + Matriks CTA Global)
- **Jenis:** Verifikasi & QA Regresi Akhir (Item C1)
- **File Terdampak (3 file):**
  - `tests/test-public-services.js`
  - `tests/test-t505-t508-admin-reorder-cta-qa.js` *(berkas tes baru)*
  - `tests/test-t327-footer-news-alert-regression.js`
- **Langkah Bernomor:**
  1. Di `tests/test-public-services.js`, tambahkan assertion pada tes `getProductDetailData` dan `getPostDetailData`:
     - `detail.viewData.path === '/products/hdpe-bag'`, `detail.viewData.ctaPageKey === 'product_detail'`, `draftDetail.notFoundData.ctaPageKey === '404'`.
     - `okRes.viewData.path === '/news/published-slug'`, `okRes.viewData.ctaPageKey === 'news_detail'`, `draftRes.notFoundData.ctaPageKey === '404'`.
  2. Buat `tests/test-t505-t508-admin-reorder-cta-qa.js` menggunakan `node:test` + Playwright + `ejs.renderFile`:
     - **Bagian 1 — Matriks CTA Global (Unit EJS + Live HTTP/Playwright ID & EN):**
       - Uji seluruh **4 kombinasi ON/OFF** independen untuk `products` vs `product_detail` pada `/products` dan `/products/:slug`.
       - Uji seluruh **4 kombinasi ON/OFF** independen untuk `news` vs `news_detail` pada `/news` dan `/news/:slug`.
       - Uji edge case trailing slash (`/products/`, `/news/`), query string (`/products?sort=newest`, `/news?type=berita`), serta rute 404 (rute acak, `/products/slug-tidak-ada`, `/news/slug-tidak-ada` mengikuti toggle `'404'`).
       - Verifikasi highlight menu aktif `.nav-link.active` di `views/partials/navbar.ejs` tetap menyala pada `Produk` (`/products`, `/products/:slug`) dan `Berita` (`/news`, `/news/:slug`).
       - Simpan snapshot `global_cta_pages_json` sebelum tes dan pulihkan di hook `after()`.
     - **Bagian 2 — Konsistensi Visual, Aksesibilitas & Fungsional Tombol Admin (Playwright Multi-Viewport):**
       - Uji `/admin/products/create` (Varian Produk + Tabel Ukuran), `/admin/settings` (Tautan Menu Footer Kanan), dan `/admin/home-content` (Tab CTA Global) pada viewport `320px`, `375px`, `768px`, `1024px`, dan `1440px`.
       - Verifikasi paritas computed styles (`width`, `height`, `borderRadius`, `backgroundColor`, `borderColor`, `color`) antara `.adm-order-btn--move` dan `.adm-order-btn--delete` di Varian Produk, Tabel Ukuran, dan Settings Footer Kanan (`36x36px` pada `768/1024/1440px`, `44x44px` pada `320/375px`).
       - Verifikasi kontras token WCAG AA (`>= 3:1` komponen UI & ikon), `aria-label`, `title`, state `:disabled` pada baris/item ujung, fokus keyboard (`focus-visible` + `focusRowControlAfterMove`), interaksi reorder/hapus aktual, 0 console error, dan 0 horizontal overflow.
  3. Di `tests/test-t327-footer-news-alert-regression.js` (baris 286), sesuaikan assertion dimensi `.stg-footer-ctrl-btn` agar memverifikasi `>= 44px` saat `viewport.width <= 640` dan `>= 36px` saat `viewport.width > 640` (selaras dengan Keputusan #3a).
- **Kontrak Data Eksplisit:**
  - Hook `after()` wajib mengembalikan nilai `settings` DB ke kondisi awal tanpa residu.
  - 0 console error, 0 page error, 0 HTTP 404 aset CSS/JS pada semua viewport uji.
- **Referensi Pola:** `tests/test-t327-footer-news-alert-regression.js` dan `tests/test-admin-css-visual-qa.js`.
- **Batasan Negatif:**
  - DILARANG memodifikasi kode produksi (`services/`, `controllers/`, `views/`, `public/`) atau `database/seeds/snapshot.json` di task QA ini.
- **Skill Relevan (1):** `browser-testing-with-devtools`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-public-services.js tests/test-admin-css-modular.js tests/test-t505-t508-admin-reorder-cta-qa.js tests/test-t327-footer-news-alert-regression.js`

---

## 5. Dampak Ukuran Modul Spesifikasi (Batas ~8KB & INDEX <= 60 Baris)

| Berkas Spesifikasi | Ukuran Saat Ini | Estimasi Pasca-Merge | Batas | Status |
| :--- | :---: | :---: | :---: | :--- |
| `.agents/INDEX.md` | 54 baris | **54 baris** *(tautan baris `Admin UI Pagination` diperbarui ke `tech/admin-ui-pagination.md`)* | <= 60 baris | **AMAN** |
| `.agents/prd/admin-ui.md` | 7,486 B | ~7,900 B | ~8,192 B | **AMAN (ringkas di `FR-29` poin 5)** |
| `.agents/tech/admin-ui.md` | 7,566 B | **~5,900 B** *(Seksi 6 dipindah ke `tech/admin-ui-pagination.md`)* | ~8,192 B | **AMAN** |
| `.agents/tech/admin-ui-pagination.md` *(baru)* | — | ~2,600 B | ~8,192 B | **AMAN** |
| `.agents/tech/admin-ui-css.md` | 7,960 B | ~7,950 B *(pemadatan ringan ~150 B di Seksi 2/5)* | ~8,192 B | **AMAN (`< 8 KB`)** |
| `.agents/prd/admin-products-rfq.md` | 7,560 B | ~7,700 B | ~8,192 B | **AMAN** |
| `.agents/tech/admin-products-rfq.md` | 6,669 B | ~7,050 B | ~8,192 B | **AMAN** |
| `.agents/prd/settings.md` | 6,934 B | ~7,100 B | ~8,192 B | **AMAN** |
| `.agents/tech/settings-footer.md` | 4,686 B | ~5,150 B | ~8,192 B | **AMAN** |

---

## 6. Rencana CLOSE (Tahap 5 — Setelah T-505..T-509 `[DONE]`)

1. **Verifikasi Gerbang Kualitas Penuh:**
   - `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`
   - `node --test tests/test-public-services.js tests/test-admin-css-modular.js tests/test-t323-setting-footer-service.js tests/test-t505-t508-admin-reorder-cta-qa.js tests/test-t327-footer-news-alert-regression.js`
   - `node tests/test-product-dynamic-size-table-qa.js`
2. **Hapus penanda `[PENDING T-50x]`** dan perbarui tanggal verifikasi (`2026-12-07` atau tanggal selesai) pada modul berikut serta `.agents/INDEX.md`:
   - `.agents/prd/admin-ui.md`
   - `.agents/tech/admin-ui.md`
   - `.agents/tech/admin-ui-pagination.md`
   - `.agents/tech/admin-ui-css.md`
   - `.agents/prd/admin-products-rfq.md`
   - `.agents/tech/admin-products-rfq.md`
   - `.agents/prd/settings.md`
   - `.agents/tech/settings-footer.md`
3. **Arsipkan Proposal & Task:**
   - Pindahkan `changes/2026-12-07_admin-reorder-buttons-and-cta-detail-fix.md` ke `.agents/archive/`.
   - Pindahkan `T-505`..`T-509` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md` dan perbarui header `3-TASKS.md` (0 Task Open; T-01..T-509 terarsip; penomoran berikutnya `T-510`).
4. **Draf 1 Baris `.agents/CHANGELOG.md`:**
   - `| 2026-12-07 | Penyeragaman komponen tombol urut/hapus admin (.adm-order-btn-*) di Varian, Tabel Ukuran & Settings Footer + perbaikan pemetaan pageKey CTA Global detail produk, berita & 404 | T-505..T-509 |`
