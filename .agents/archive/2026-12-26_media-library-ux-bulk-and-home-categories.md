# Proposal: Stabilitas Tab Media Picker, Async Tab & Bulk Delete Media Library, serta Polish Hover & Overlay Kategori Produk Beranda

- **Tanggal:** 2026-12-26
- **Status:** `MERGED TO SPEC (Tahap 3 Selesai — Siap Implementasi T-664..T-670)`
- **Target Scope:** Dashboard Admin (`universalMediaPickerModal`, `/admin/media`) & Homepage Publik (hanya `.sec-products` / `.hcat-*`).

---

## 1. Konteks

Proposal ini menyelesaikan glitch penyusutan tinggi modal & race condition saat berpindah tab pada `universalMediaPickerModal`, memodernisasi `/admin/media` dengan tab/pencarian/paginasi asinkron (`25` item/halaman default, sinkron URL penuh) serta fitur bulk delete di seluruh tab yang kompatibel dengan shared module `admin-bulk-delete.js`, dan menghaluskan animasi hover GPU-only serta nuansa overlay hijau brand lebih cerah pada section Kategori Produk Beranda (`.hcat-*`). Seluruh section beranda selain `.sec-products` dibekukan.

---

## 2. Delta Spesifikasi

### A. Bug Fix — Stabilitas Tab `universalMediaPickerModal` (Tanpa Ubah Spek Fungsional Utama)
- **Akar Masalah Terverifikasi di Kode:**
  1. `public/css/admin/media-picker.css`: `.media-picker-modal .admin-modal-box` hanya menetapkan `max-height: min(calc(100dvh - 24px), 820px)` tanpa `height` tetap, sementara `.media-picker-body` hanya memiliki `min-height: 120px` (ditimpa `100px`/`70px` di `responsive-viewport.css`). Saat konten tab kosong/sedikit atau sedang memuat, tinggi modal menyusut lalu melebar kembali.
  2. `public/js/media-picker.js`: `loadMedia()` langsung memanggil `grid.replaceChildren()` sebelum `fetch` selesai, sehingga tinggi grid turun ke `0` seketika; selain itu tidak ada `AbortController` maupun nomor urut request (`requestSeq`), sehingga klik cepat antar-tab berpotensi memicu *race condition* (respons tab lama menimpa tab aktif).
  3. `public/css/admin/media-picker.css`: `.media-picker-modal-header` dan `.media-picker-tabs` belum memiliki `flex-shrink: 0` (berbeda dari `.media-picker-footer`), sehingga rentan tertekan pada layar pendek `600–768px` atau zoom `125–150%`.
- **Delta Teknis (`tech/media-picker.md`):**
  - **Lama:** Tinggi `.admin-modal-box` hanya dibatasi `max-height`; `loadMedia()` mengosongkan grid sebelum fetch tanpa pembatalan request.
  - **Baru:** Kunci tinggi stabil `.media-picker-modal .admin-modal-box` (`height: min(calc(100dvh - 24px), 760px)`, dengan adaptasi proporsional pada `max-height: 768px` dan `max-height: 520px`), tetapkan `flex-shrink: 0` pada header & tab bar serta `flex: 1 1 auto; min-height: 0` pada `.media-picker-body`; gunakan state loading ter-overlay di area grid tanpa meruntuhkan dimensi kontainer, serta proteksi `AbortController` + `requestSeq` di `loadMedia()`.

### B. Fitur Baru — Media Library Async Tabs, Search, Pagination 25 & Bulk Delete (`FR-59`, `FR-60`)
- **Delta PRD (`prd/media-library.md` & `prd/admin-ui-tabs-bulk.md`):**
  - **Lama (`FR-19`):** Perpindahan tab tipe media, pencarian, dan paginasi `40` item/halaman di `/admin/media` memakai reload penuh SSR dan tombol angka sederhana; penghapusan hanya mendukung satu per satu; bulk delete mencakup `7` tabel operasional admin.
  - **Baru — `FR-59` (Async Tabs, Search & Pagination 25 Media Library — 1a, 3a, 5a):** Perpindahan tab tipe (`all`, `image`, `video`, `document`, `youtube`), pencarian, dan navigasi halaman di `/admin/media` berjalan asinkron tanpa reload memakai komponen paginasi bersama (`views/partials/pagination.ejs` opsi standar `10/25/50/100` dengan default `25` item/halaman + `window.EuPagination`), berlaku seragam di seluruh 5 tab, tersinkron penuh ke URL (`?type=...&search=...&page=...&per_page=25`) via `history.pushState` + dukungan Back/Forward (`popstate`), memperbarui counter tab (`countsByType`) pasca-aksi, mundur otomatis ke halaman valid terakhir bila halaman ujung kosong, serta menjaga fallback tautan `<a href="...">` SSR tetap berfungsi tanpa JS.
  - **Baru — `FR-60` (Bulk Delete Media Library & Pre-Check Penggunaan Batch — 1a, 2a, 3a, 5a):** Menambahkan seleksi massal seragam di seluruh 5 tab (centang manual per kartu + tombol aksi cepat di toolbar `Pilih 5`, `Pilih 10`, dan `Pilih Semua di Halaman`, otomatis ter-reset saat pindah tab/pencarian/halaman) serta aksi hapus massal khusus peran `superadmin` & `admin` melalui `POST /admin/media/bulk-delete`. Sebelum hapus, sistem menjalankan *pre-check* batch (`POST /admin/api/media/check-usage-batch`): jika ditemukan media aktif dipakai di modul lain, dialog konfirmasi SweetAlert2 menampilkan ringkasan berkas & lokasi penggunaannya beserta pilihan **Hapus yang Tidak Terpakai Saja** (*skip* item aktif) atau **Paksa Hapus Semua** (`force=true`). Berkas fisik non-YouTube dibersihkan dari storage driver aktif, dan shared module `public/js/admin-bulk-delete.js` diperluas secara *backward-compatible* (cakupan `FR-42` menjadi `8` modul operasional tanpa mengubah perilaku `7` tabel existing).
- **Delta Tech (`tech/media-library.md`, sub-modul baru `tech/media-library-async-bulk.md`, & `tech/admin-ui-tabs-bulk.md`):**
  - **Lama:** `MEDIA_LIBRARY_LIMIT = 40` hardcoded; `mediaController.index` hanya merender HTML; belum ada endpoint batch `check-usage` maupun `bulk-delete`; `admin-bulk-delete.js` hanya mencari baris `tr`.
  - **Baru:**
    - Whitelist query server-side di `mediaService.getMediaLibraryViewData`: `type` (`all|image|video|document|youtube`), `page >= 1`, `per_page` (`10|25|50|100`, default `25`). `views/partials/pagination.ejs` tetap baca-saja tanpa modifikasi.
    - `mediaController.index` mendeteksi `wantsJson(req)` dan mengembalikan `{ success: true, gridHtml, paginationHtml, countsByType, currentType, searchQuery, currentPage, perPage, totalPages, totalCount }`.
    - Endpoint baru di `routes/adminRoutes.js` (didaftarkan **sebelum** `/media/:id/delete`, dan `/media/bulk-delete` masuk `NON_MULTIPART_PREFIX_COLLISIONS`):
      - `POST /admin/api/media/check-usage-batch` (`superadmin`, `admin`, `editor`) — audit penggunaan massal memakai `parseBulkIds` + query 7 tabel existing.
      - `POST /admin/media/bulk-delete` (`superadmin`, `admin`) — validasi `parseBulkIds` (`MAX_BULK_DELETE_IDS = 100`), mendukung `skipInUse: true` (hapus item aman & laporkan item dilewati), `force: true` (hapus seluruh item valid), serta guard default `409 Conflict` bila ada item aktif tanpa kedua flag; cleanup `storage.delete(file_url)` hanya untuk `media_type !== 'youtube'`; mengembalikan `countsByType` terbaru.
    - `public/js/admin-bulk-delete.js` diperluas mendukung kontainer kartu (`[data-bulk-item]` selain `tr`), tombol pilih cepat `[data-bulk-select-n]`, dan `registerBeforeDeleteHook(tableName, fn)` via `window.AdminBulkSelect` tanpa mematahkan `7` tabel existing.

### C. UI Polish — Section Kategori Produk Beranda (`.sec-products` / `.hcat-*`)
- **Delta PRD (`prd/public-home-sections.md` Seksi 2 — 4b):**
  - **Lama:** Panel kategori memakai scrim overlay gelap pekat dan transisi `background` pada hover; ikon panah memakai `--color-leaf` saat idle lalu berubah putih saat hover.
  - **Baru:** Transisi hover zoom gambar, elevasi konten, panah, dan intensitas overlay memakai animasi GPU-only (`transform`, `opacity`) dengan kurva easing serasi agar perpindahan kursor antar-panel mulus tanpa patah; overlay scrim menggunakan nuansa hijau brand lebih terang berbasis `--color-primary` / `--color-primary-bright` dengan *scrim* halus terlokalisasi tepat di belakang area teks bawah agar foto terlihat lebih cerah sekaligus mempertahankan kontras judul, jumlah produk, dan ikon `.hcat-arrow` putih (`>= 4.5:1` WCAG AA) saat idle maupun hover.
- **Delta Tech (`tech/public-home-sections.md` Seksi 2 & `public/css/tokens.css` — 4b):**
  - **Lama:** `.sec-products .hcat-scrim` menganimasikan `transition: background 400ms ease` dengan nilai `rgba(...)` gelap hardcoded di `home-intro-categories.css`; hover panel mengganti seluruh properti `background: linear-gradient(...)`.
  - **Baru:**
    - Penambahan token semantik baru di `public/css/tokens.css` (tanpa nilai hex di spek; turunan dari `--color-primary`, `--color-primary-dark`, `--color-primary-bright`, `--surface-dark-deep`, `--color-text-inverse`, `--color-leaf-soft`, dan `--hero-motion-ease`):
      - `--hcat-scrim-idle`: overlay hijau brand terang berbasis `--color-primary` / `--color-primary-bright` yang meluruh ke transparan di atas, dipadukan *scrim* halus terlokalisasi di belakang zona teks bawah.
      - `--hcat-scrim-hover`: lapisan overlay hover hijau brand terpisah pada `.hcat-scrim::after` yang ditransisikan murni via `opacity: 0 -> 1` (GPU-only).
      - `--hcat-text-shadow`: bayangan teks lembut berbasis `--surface-dark-deep` untuk mengunci kontras teks putih `>= 4.5:1`.
      - `--hcat-arrow-idle`: warna ikon panah kondisi idle berkontras tinggi (`--color-text-inverse` / `--color-leaf-soft`) agar tajam dan tidak bentrok dengan latar hijau.
      - `--hcat-motion-dur` & `--hcat-motion-ease`: durasi & kurva easing terpadu untuk `.hcat-img`, `.hcat-scrim::after`, `.hcat-content`, dan `.hcat-arrow`.
    - Hapus transisi `background` pada `.hcat-scrim`; seluruh efek hover tetap terbungkus `@media (hover: hover) and (pointer: fine)` dan dimatikan penuh pada `@media (prefers-reduced-motion: reduce)`.

---

## 3. Keputusan Terkunci (Disetujui Azis — 2026-12-26)

| # | Keputusan | Pilihan Final | Ringkasan Kontrak Terkunci |
| :---: | :--- | :---: | :--- |
| 1 | Mekanisme pilih jumlah bulk delete `/admin/media` | **1a** | Paginasi default `25` memakai opsi standar `pagination.ejs` (`10/25/50/100`) + tombol cepat di toolbar (`Pilih 5`, `Pilih 10`, `Pilih Semua di Halaman`) + centang manual per kartu. |
| 2 | Penanganan `check-usage` saat Bulk Delete | **2a** | *Pre-check* batch via `POST /admin/api/media/check-usage-batch` -> dialog SweetAlert2 tampilkan ringkasan berkas aktif + opsi **Hapus yang Tidak Terpakai Saja** (`skipInUse: true`) atau **Paksa Hapus Semua** (`force: true`). |
| 3 | Cakupan paginasi 25 & bulk delete `/admin/media` | **3a** | Berlaku seragam di seluruh 5 tab (`Semua`, `Gambar`, `Video`, `Dokumen`, `YouTube`). |
| 4 | Karakter warna hijau & overlay `.hcat-*` beranda | **4b** | Overlay hijau lebih terang berbasis `--color-primary` / `--color-primary-bright` dengan *scrim* halus terlokalisasi di zona teks bawah agar foto lebih cerah dengan kontras teks & ikon putih `>= 4.5:1`. |
| 5 | Sinkronisasi URL async `/admin/media` | **5a** | Sinkron penuh ke URL (`?type=...&search=...&page=...&per_page=25`) via `history.pushState` + dukungan Back/Forward (`popstate`) + reset seleksi bulk otomatis saat filter/tab/halaman berubah. |

> **Catatan Arsitektur Modul & Token:** Pemecahan sub-modul `.agents/tech/media-library-async-bulk.md`, ekstraksi `public/css/admin/page-media.css`, dan nama token `--hcat-scrim-idle`, `--hcat-scrim-hover`, `--hcat-text-shadow`, `--hcat-arrow-idle`, `--hcat-motion-dur`, `--hcat-motion-ease` siap dikunci bersamaan pada Tahap 3 (Merge) setelah persetujuan final Anda.

---

## 4. Rencana Task (Dimerging ke `.agents/tasks/` & `.agents/3-TASKS.md`)

| ID | Tier | Judul | Bergantung | Berkas Task |
| :---: | :--- | :--- | :--- | :--- |
| `T-664` | Neon Medium | Perbaiki Stabilitas Tinggi Modal & Anti-Race Condition Universal Media Picker | `-` | [`.agents/tasks/T-664.md`](../.agents/tasks/T-664.md) |
| `T-665` | Neon Medium | Backend Model, Service & Endpoint Paginasi 25 + Bulk Delete Media Library | `-` | [`.agents/tasks/T-665.md`](../.agents/tasks/T-665.md) |
| `T-666` | Helium Medium | Ekstraksi CSS `page-media.css` & Gaya Toolbar Bulk/Async Media Library | `-` | [`.agents/tasks/T-666.md`](../.agents/tasks/T-666.md) |
| `T-667` | Neon Medium | Lokalisasi ID/EN, Partial Grid & Template Index Media Library | `T-665`, `T-666` | [`.agents/tasks/T-667.md`](../.agents/tasks/T-667.md) |
| `T-668` | Neon Medium | Integrasi Async Tabs/Search/Pagination & Bulk Delete Klien Media Library | `T-665`, `T-667` | [`.agents/tasks/T-668.md`](../.agents/tasks/T-668.md) |
| `T-669` | Helium Medium | Unit Test Backend Paginasi 25, Audit Usage Batch & Bulk Delete Media | `T-665`, `T-668` | [`.agents/tasks/T-669.md`](../.agents/tasks/T-669.md) |
| `T-670` | Helium Medium | Polish Hover GPU-Only & Overlay Hijau Cerah Section Kategori Produk Beranda (`.hcat-*`) | `-` | [`.agents/tasks/T-670.md`](../.agents/tasks/T-670.md) |

---

## 5. Dampak Ukuran Modul

### A. Modul Spesifikasi (`.agents/`, Batas `~8 KB` per Modul & `<= 60` Baris `INDEX.md`)
| Berkas Modul | Ukuran Saat Ini | Estimasi Pasca-Merge | Rencana Penanganan |
| :--- | :---: | :---: | :--- |
| `.agents/prd/media-library.md` | 6.063 B | ~7.400 B | Tambah `FR-59` & `FR-60` secara padat di tempat (aman `<= 8 KB`). |
| `.agents/tech/media-library.md` | **7.917 B** | **> 8.500 B** *(melampaui)* | **Pemecahan:** Buat sub-modul baru `.agents/tech/media-library-async-bulk.md` (~4 KB) untuk kontrak async index, paginasi 25, batch `check-usage`, dan bulk delete; tambahkan 1 baris tautan singkat di `tech/media-library.md` & 1 baris di `.agents/INDEX.md` (`58 -> 59` baris, masih `<= 60` baris). |
| `.agents/tech/media-picker.md` | 5.338 B | ~6.000 B | Tambah poin stabilitas tinggi modal & `AbortController` di tempat (aman `<= 8 KB`). |
| `.agents/prd/admin-ui-tabs-bulk.md` | **7.979 B** | ~8.000 B *(dekat batas)* | Timpa angka `7` -> `8` modul & tambah 1 poin ringkas merujuk `prd/media-library.md` (`FR-60`) sambil merapikan redaksi agar tetap `<= 8.000 B`. |
| `.agents/tech/admin-ui-tabs-bulk.md` | **7.988 B** | ~8.000 B *(dekat batas)* | Timpa ringkas untuk dukungan `[data-bulk-item]` + `[data-bulk-select-n]` + `registerBeforeDeleteHook` & rujuk `tech/media-library-async-bulk.md` agar tetap `<= 8.000 B`. |
| `.agents/prd/public-home-sections.md` | 7.507 B | ~7.750 B | Timpa Seksi 2 (`.hcat-*`) di tempat (aman `<= 8 KB`). |
| `.agents/tech/public-home-sections.md` | 5.644 B | ~6.150 B | Timpa poin `.hcat-*` & daftar token `--hcat-*` di tempat (aman `<= 8 KB`). |

### B. Berkas CSS Terdampak (Batas `<= 600` Baris per Berkas)
| Berkas CSS | Baris Saat Ini | Estimasi Pasca-Implement | Rencana Penanganan |
| :--- | :---: | :---: | :--- |
| `public/css/admin/page-content-cms.css` | **535 baris** | **> 620 baris** *(melampaui bila ditambah)* | **Ekstraksi (`T-666`):** Pindahkan blok `.adm-media-*` ke `public/css/admin/page-media.css` baru (~180–240 baris) sehingga `page-content-cms.css` turun ke ~440 baris. |
| `public/css/admin/tables-badges.css` | **565 baris** | 565 baris | Tidak ditambah aturan khusus media (tetap `<= 600` baris). |
| `public/css/admin/media-picker.css` | 433 baris | ~450 baris | Aman `<= 600` baris. |
| `public/css/admin/media-picker-upload.css` | 461 baris | ~485 baris | Aman `<= 600` baris. |
| `public/css/admin/responsive-viewport.css` | 368 baris | ~385 baris | Aman `<= 600` baris. |
| `public/css/components/home-intro-categories.css` | 445 baris | ~470 baris | Aman `<= 600` baris. |
| `public/css/tokens.css` | 369 baris | ~380 baris | Aman `<= 600` baris. |

---

## 6. Rencana CLOSE (Tahap 5 — Setelah `T-664..T-670` Seluruhnya `DONE`)

1. **Verifikasi Penuh & QA Regresi:**
   - Jalankan `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, serta unit test `tests/test-admin-media-bulk-*.js` dan regresi `tests/test-admin-bulk-delete-*.js`.
   - QA visual & interaksi browser (desktop, `768px`, `600px`, mobile `360–480px`, zoom `100–150%`) pada `universalMediaPickerModal`, `/admin/media` (async tabs, search, pagination 25, bulk delete + pre-check batch `skipInUse`/`force`), 7 tabel bulk delete existing, dan section `.hcat-*` homepage (hover smoothness, reduced-motion, kontras WCAG AA `>= 4.5:1`).
2. **Pembaruan Tanggal Verifikasi Modul & `.agents/INDEX.md`:**
   - Hapus seluruh penanda `[PENDING T-664..T-670]` dan perbarui tanggal verifikasi pada:
     - `.agents/prd/media-library.md`, `.agents/tech/media-library.md`, `.agents/tech/media-library-async-bulk.md` *(baru)*, `.agents/tech/media-picker.md`
     - `.agents/prd/admin-ui-tabs-bulk.md`, `.agents/tech/admin-ui-tabs-bulk.md`
     - `.agents/prd/public-home-sections.md`, `.agents/tech/public-home-sections.md`
     - `.agents/INDEX.md`
3. **Arsip:**
   - Pindahkan `changes/2026-12-26_media-library-ux-bulk-and-home-categories.md` -> `.agents/archive/`.
   - Arsipkan `.agents/tasks/T-664.md`..`T-670.md` -> `.agents/archive/tasks/2026-12-26_media-library-ux-bulk-and-home-categories/` via `git mv`, dan hapus barisnya dari `.agents/3-TASKS.md`.
4. **Draf 1 Baris `.agents/CHANGELOG.md`:**
   - `2026-12-26 | Stabilitas tab modal Media Picker, async tab/paginasi 25 & bulk delete Media Library, serta polish hover GPU-only & overlay hijau kategori beranda | T-664..T-670`
