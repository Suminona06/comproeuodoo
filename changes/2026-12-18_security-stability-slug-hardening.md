# Proposal: Hardening Keamanan URL Hero, Stabilitas CI Unit Test, Validasi .ico Media/Favicon, Perbaikan Update Artikel Scheduled, dan Validasi Slug + 301 Redirect Produk

Tanggal: 2026-12-18 | Status: MERGED KE SPEC (Task T-618..T-628 terdaftar di .agents/3-TASKS.md) | Mode: MERGED

---

## 1. Konteks

Proposal ini menggabungkan perbaikan 3 bug fungsional/stabilitas (hardening karakter breakout pada `isSafeActionUrl`, mock `postModel.slugExists` pada unit test Batch 3, dan bug update artikel `scheduled`/parsial di `postService.js`) serta 3 pembaruan spesifikasi perilaku (eksekusi seluruh unit test bebas MySQL di CI, penghapusan `.ico` dari Media Library dan Settings Favicon beserta penghapusan silent failure favicon, serta penolakan duplikat slug produk/kategori dan HTTP 301 redirect produk end-to-end).
Seluruh perubahan menjaga Homepage dibekukan, tidak mengubah isi data CMS, tidak memerlukan migrasi DDL baru (`slug_redirects.entity_type` sudah `VARCHAR(50)` dengan indeks lengkap), dan mengikuti gerbang lint ketat proyek.
Setiap task dipecah menjadi irisan atomik 2 hingga 4 file agar siap dieksekusi per sesi oleh model Medium.

---

## 2. Delta Spesifikasi per Modul (Final Sesuai Keputusan 1a, 2a, 3a, 4a, 5a)

### 2.1 Modul Media Library (`prd/media-library.md` & `tech/media-library.md`)

| Aspek | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **`prd/media-library.md` (Universal Media Picker)** | Hint format pada tab Upload mencantumkan `gambar (JPG, PNG, WebP, GIF, ICO)`. | Hapus `ICO` dari hint format gambar menjadi `gambar (JPG, PNG, WebP, GIF)`, video (`MP4, WebM`), atau `PDF` maksimal 30 MB; SVG tetap diblokir. |
| **`tech/media-library.md` (Seksi 4 poin 1)** | MIME Whitelist mencantumkan `image/x-icon` dan `image/vnd.microsoft.icon`; validasi magic bytes mencantumkan ICO untuk `saveSettingUpload`. | Hapus `image/x-icon`, `image/vnd.microsoft.icon`, ekstensi `.ico`, dan validasi magic bytes ICO dari `services/mediaService.js` dan `middleware/uploadMiddleware.js`. Whitelist gambar hanya `image/jpeg`, `image/png`, `image/webp`, `image/gif`; video (`video/mp4`, `video/webm`); dan `application/pdf` (SVG tetap ditolak). |

### 2.2 Modul Pengaturan Situs & Aset Favicon (`prd/settings.md` & `tech/settings-assets.md`)

| Aspek | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **`prd/settings.md` (`FR-22`)** | Menjelaskan unggah/pilih `site_favicon` simbol logo persegi `1:1` dan paket PNG multi-ukuran (`16`, `32`, `180`, `192`, `512`), tanpa merinci penolakan `.ico` dan error eksplisit. | Sumber `site_favicon` wajib berupa gambar raster (`PNG`, `JPG`, `WebP`) agar paket PNG multi-ukuran (`16`, `32`, `180`, `192`, `512`) dan sinkronisasi root `/favicon.ico` selalu terbentuk konsisten; berkas `.ico` ditolak dengan error validasi HTTP `400`. |
| **`tech/settings-assets.md` (Seksi 2 poin 4 & 5)** | `saveSettingUpload` mengizinkan `.ico` lewat `saveSettingIco` dengan magic bytes ICO; `applyFaviconUpdates` menangkap error `generateFaviconSet` hanya dengan `logger.warn` (*silent failure*). | Hapus dukungan `.ico` dan `saveSettingIco` dari `mediaFilter` & `saveSettingUpload` (tolak `.ico` dengan `AppValidationError` HTTP `400`, hanya terima raster PNG/JPG/WebP; re-encode PNG melalui Sharp tetap dipertahankan). Ubah blok `catch` di `services/settingMediaService.js` (`applyFaviconUpdates`) agar melempar `SettingValidationError` (HTTP `400` / flash error ramah pengguna tanpa kebocoran path disk) ketika pemrosesan favicon eksplisit gagal. |

### 2.3 Modul Produk & Admin Produk (`prd/products.md`, `tech/products-detail.md`, `tech/admin-products-rfq.md`)

| Aspek | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **`prd/products.md` (FR baru: `FR-53`)** | Belum mendefinisikan perilaku saat slug produk/kategori duplikat atau saat slug produk berubah (rename). | **FR-53: Validasi Keunikan Slug Produk/Kategori & Redirect 301 Produk.** Sistem memvalidasi keunikan slug produk dan kategori produk sebelum simpan/ubah dan menolak slug bentrok dengan pesan validasi yang jelas (tanpa error server 500). Perubahan slug produk otomatis dicatat ke `slug_redirects` agar URL lama `/products/:oldSlug` dan `/en/products/:oldSlug` mengembalikan HTTP `301 Permanent Redirect` ke slug baru; riwayat redirect dibersihkan saat produk dihapus. |
| **`tech/admin-products-rfq.md` (Seksi 1 poin 2 & Seksi 2 poin 2)** | `productCrudService.js`, `productCategoryService.js`, dan model terkait belum mengecek keunikan slug sebelum `create`/`update`, tidak mencatat/membersihkan `slug_redirects` untuk produk, dan `productCategoryController.update` belum menangani `validation_error`. | Tambah `isSlugTaken(slug, excludeId)` di `productModel.js` dan `productCategoryModel.js`; tolak slug kosong/duplikat dengan `validation_error` di `productCrudService.js` dan `productCategoryService.js`; tangani `result.status !== 'ok'` di `productCategoryController.update`; catat `slugRedirectModel.createRedirect('product', product.id, product.slug, nextSlug)` saat rename produk di `updateAdminProduct`; bersihkan `slug_redirects` via `deleteByEntity('product', id)` pada single delete dan `deleteByEntityIds('product', targetIds)` pada bulk delete. |
| **`tech/products-detail.md` (Seksi 4 poin 1 & 3)** | `publicProductService.getProductDetailData` hanya memanggil `findById`/`findBySlug`; jika tidak ditemukan langsung merender `404` tanpa memeriksa `slug_redirects`. | Bila produk `published` & aktif tidak ditemukan oleh `findPublishedProduct` dan parameter `:slug` bukan numerik, periksa `slugRedirectModel.findRedirect('product', slug)`. Jika ditemukan `new_slug` (berbeda dari `slug`), kembalikan `{ status: 'redirect', redirectUrl: '/products/' + redirect.new_slug, slug }` lalu `controllers/public/productController.js` mengirim HTTP `301` ke `localizePath(result.redirectUrl, context.currentLang)`. |

### 2.4 Modul Berita & Kategori Artikel (`tech/news.md`)

| Aspek | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **`tech/news.md` (Seksi 5)** | `postCategoryService.js` melakukan `slugify(nameId)` tanpa memeriksa duplikasi slug pada tabel `post_categories`. | Tambah `postCategoryModel.isSlugTaken(slug, excludeId)` dan tolak slug kosong/duplikat dengan `validation_error` sebelum `create`/`update` di `postCategoryService.js` (tanpa 301 redirect kategori). *(Perbaikan bug `scheduled_at` dan partial update pada `services/postService.js` merupakan bug fix tanpa ubah kontrak PRD.)* |

### 2.5 Modul CI/CD & Seed Snapshot (`tech/ci-cd-seeding.md` & catatan `2-TECH-SPEC.md`)

| Aspek | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **`tech/ci-cd-seeding.md` (Seksi 2)** | Job `quality-gates` di `.github/workflows/ci.yml` hanya menjalankan `npm ci`, `lint`, `lint:views`, `lint:i18n`, `test:seed`, dan `npm audit --omit=dev --audit-level=high`. | Tambahkan script `npm run test:unit` di `package.json` yang mengeksekusi seluruh suite `node --test` murni bebas MySQL dan jalankan langkah `Run Unit Tests (No DB)` (`npm run test:unit`) pada job `quality-gates` di `.github/workflows/ci.yml`. Sinkronkan ringkasan CI Quality Gates di `2-TECH-SPEC.md` saat tahap Merge. |

---

## 3. Keputusan Terkunci (Disetujui Azis: 1a, 2a, 3a, 4a, 5a)

| # | Topik Keputusan | Pilihan Final | Ringkasan Konsekuensi Teknis |
| :---: | :--- | :---: | :--- |
| 1 | Perlakuan unggahan `.ico` di Settings Favicon | **1a** | Tolak `.ico` di Media Library, `mediaFilter`, `saveSettingUpload`, dan `generateFaviconSet` (HTTP `400`, hanya raster PNG/JPG/WebP); hilangkan silent failure di `applyFaviconUpdates` dengan lemparan `SettingValidationError`; hapus teks `ICO` di UI/i18n. |
| 2 | Cakupan 301 redirect saat rename slug produk | **2a** | End-to-end penuh: catat `slug_redirects` (`entity_type = 'product'`) di `updateAdminProduct`, resolver lookup + HTTP `301` terlokalisasi di `publicProductService.js` & `public/productController.js`, dan cleanup `deleteByEntity` / `deleteByEntityIds` saat delete/bulk-delete produk. |
| 3 | Perilaku saat slug produk/kategori duplikat | **3a** | Tolak dengan `validation_error` (HTTP `400` / flash error jelas, konsisten dengan `postService.js`) sebelum proses upload gambar maupun query write DB. |
| 4 | Cakupan unit test di CI `.github/workflows/ci.yml` | **4a** | Tambah script `npm run test:unit` berisi seluruh berkas `node --test` murni bebas koneksi MySQL (termasuk suite baru proposal ini) dan jalankan di job `quality-gates` `ci.yml`. |
| 5 | Redirect kategori & cakupan karakter `isSafeActionUrl` | **5a** | 301 redirect khusus produk (kategori hanya cek duplikat slug); larangan karakter `' " ( ) ; \ < >` diterapkan di `isSafeActionUrl` untuk kedua field (`image_url` dan `cta_url`). |

---

## 4. Hasil Investigasi Bug Aktual (Read-Only Verification)

1. **Bug A1 (`services/pageHeroBannerService.js` & view publik hero banner):**
   - Audit seluruh `views/**/*.ejs` memastikan `views/public/news.ejs` (baris 32), `products.ejs` (baris 14), `about.ejs` (baris 23), dan `contact.ejs` (baris 21) sudah memakai `<img src="<%= heroObj.image_url %>" alt="" class="page-hero-bg-img" ...>`, dengan 0 atribut `style=` dan 0 output `<%-` untuk URL banner/gambar.
   - `isSafeActionUrl()` di `services/pageHeroBannerService.js` (baris 30-41) masih meloloskan karakter breakout `'`, `"`, `(`, `)`, `;`, `\`, `<`, `>`.
2. **Bug A2 (`tests/test-admin-batch3-services.js`):**
   - Test `7a` baris 504, 509, dan 538 menimpa `postModel.slugExists` padahal `models/postModel.js` baris 135 mendefinisikan `isSlugTaken`, sehingga memicu koneksi MySQL sungguhan.
   - Mock pada `tests/test-admin-batch3-services.js` (`7b` & `7c`), `tests/test-t356-t360-admin-services.js`, dan `tests/test-security-hardening-batch2.js` (`3b`) juga perlu menambahkan stub `isSlugTaken` setelah validasi slug aktif.
3. **Bug A3 (`services/postService.js` & `views/admin/posts/edit.ejs`):**
   - `buildUpdatePostPayload` baris 125 memanggil `parseScheduledAt(body.status, body.scheduled_at)` alih-alih `postStatus`; `parseScheduledAt` tidak mengecek `Number.isNaN(parsed.getTime())`; baris 121 & 126 selalu mereset `category_id` dan `is_headline` bila key tidak ada di `body`.
   - `views/admin/posts/edit.ejs` baris 83 tidak memiliki `<input type="hidden" name="is_headline" value="0">` sebelum checkbox, sehingga penambahan hidden input + penanganan array di `parseHeadlineFlag` diperlukan agar uncheck HTML form (`'0'`) dapat dibedakan secara presisi dari partial payload (`undefined`).
4. **Temuan Tambahan Media/Favicon `.ico` & Kategori Produk:**
   - `services/settingMediaService.js` baris 98-103 menelan kegagalan `generateFaviconSet` hanya dengan `logger.warn` (*silent failure*).
   - Hint `ICO` di UI berada di `views/admin/media/index.ejs` (baris 159), `views/partials/media-picker-modal.ejs` (baris 62), serta `locales/id.json` & `locales/en.json` (`media_picker.dropzone_hint`). `visual-identity-card.ejs` memakai tombol Media Picker tanpa `<input type="file">`.
   - `controllers/admin/productCategoryController.js` baris 123-132 (`update`) hanya mengecek `result.status === 'not_found'` dan belum menangani `result.status === 'validation_error'`.

---

## 5. Rencana Task Atomik (Medium-Ready, Final dari `T-618` s/d `T-628`)

*Catatan batas ESLint strict: seluruh controller & service target terikat aturan `error` di `eslint.config.js` (`max-lines <= 300`, `max-lines-per-function <= 40`, `max-depth <= 2`, `complexity <= 8`). Jaga `services/postService.js`, `services/productCrudService.js`, dan `services/publicProductService.js` tetap ringkas atau pecah helper kecil agar lulus `npm run lint`.*

### `T-618` [Tier: Hydrogen Medium] Hardening Karakter Breakout di `isSafeActionUrl` (Page Hero Banner)
- **File Terdampak (2 file):**
  1. `services/pageHeroBannerService.js`
  2. `tests/test-admin-batch3-services.js`
- **Langkah Bernomor:**
  1. Tambahkan `const UNSAFE_URL_CHARS_RE = /['"();\\<>]/;` pada `services/pageHeroBannerService.js`.
  2. Perketat `isBlockedUrlText(trimmed)` agar mengembalikan `true` jika `UNSAFE_URL_CHARS_RE.test(trimmed)` sehingga berlaku merata pada `isSafeActionUrl()` untuk `image_url` maupun `cta_url` (Keputusan 5a).
  3. Tambahkan kasus uji di blok `3b` `tests/test-admin-batch3-services.js` untuk memastikan semua karakter `'`, `"`, `(`, `)`, `;`, `\`, `<`, `>` ditolak baik pada `cta_url` maupun `image_url`, sementara `/products`, `/uploads/pages/hero.webp`, `#contact`, dan `https://euodoo.co.id/promo?ref=home&lang=en` tetap diterima.
  4. Konfirmasi pesan `validation_error` pada `updatePageHeroBanner` tetap konsisten.
- **Kontrak Data Eksplisit:**
  - Fungsi: `isSafeActionUrl(rawUrl, allowHash = true) -> boolean`.
  - Karakter ditolak: `'`, `"`, `(`, `)`, `;`, `\`, `<`, `>`, control chars (`<= 31` & `127`), `..`, `//`, `/\`, `javascript:`, `data:`, `vbscript:`.
  - Return `updatePageHeroBanner`: `{ status: 'validation_error', error: string }`.
- **Referensi Pola:** `services/pageHeroBannerService.js` (`hasControlChars`, `isBlockedUrlText`) dan `validators/commonSchemas.js` (`safeUrlSchema`).
- **Batasan Negatif:** Jangan mengubah view publik hero (`news.ejs`, `products.ejs`, `about.ejs`, `contact.ejs`), Homepage, atau `pageHeroBannerController.js`.
- **Skill Relevan:** `security-and-hardening`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test --test-name-pattern="pageHeroBannerService" tests/test-admin-batch3-services.js`

### `T-619` [Tier: Hydrogen Medium] Perbaikan Mock `postModel.isSlugTaken` & Integrasi `npm run test:unit` Bebas DB ke CI
- **File Terdampak (3 file):**
  1. `tests/test-admin-batch3-services.js`
  2. `package.json`
  3. `.github/workflows/ci.yml`
- **Langkah Bernomor:**
  1. Pada `tests/test-admin-batch3-services.js` test `7a` (baris 504, 509, 538), ganti `postModel.slugExists` menjadi `postModel.isSlugTaken`, simpan `origIsSlugTaken`, stub `async () => false`, dan pulihkan di blok `finally`.
  2. Audit seluruh file `node --test` murni bebas MySQL di `tests/` dengan menjalankan verifikasi `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1` (kandidat: `test-seed-snapshot.js`, `test-admin-batch2-services.js`, `test-admin-batch3-services.js`, `test-t356-t360-admin-services.js`, `test-public-services.js`, `test-security-hardening-batch2.js`, `test-admin-toast-decode.js`, `test-admin-bulk-delete-services.js`, `test-admin-bulk-delete-3mod-services.js`, `test-contact-card-cms.js`, `test-entity-seo-validation.js`, `test-home-news-service.js`, `test-seo-cannibalization.js`, `test-seo-content-analyzer.js`, `test-seo-page-content.js`, `test-seo-readability-links.js`, `test-seo-technical-multilingual.js`, `test-admin-css-modular.js`, `test-public-css-modular.js`, `test-t294-ticket-icons-normalizer.js`) lalu daftarkan seluruh berkas yang terbukti 100% bebas DB ke script `"test:unit"` di `package.json` (Keputusan 4a).
  3. Tambahkan step `Run Unit Tests (No DB)` yang menjalankan `npm run test:unit` (dengan `env: { NODE_ENV: test }`) pada job `quality-gates` di `.github/workflows/ci.yml`.
  4. Jalankan `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1 npm run test:unit` untuk membuktikan 0 kegagalan dan exit cepat tanpa koneksi MySQL.
- **Kontrak Data Eksplisit:**
  - Script `package.json`: `"test:unit": "node --test <daftar-file-unit-bebas-db>"`.
  - Step CI: `name: Run Unit Tests (No DB)` -> `run: npm run test:unit`.
  - Mock test `7a`: `postModel.isSlugTaken = async () => false;` dengan restore di `finally`.
- **Referensi Pola:** `.github/workflows/ci.yml` (`Verify Seed Snapshot and Media Assets`) dan `tests/test-security-hardening-batch2.js` baris 380.
- **Batasan Negatif:** Jangan menambahkan container MySQL di `ci.yml`, jangan mengubah script `npm test` lokal yang sudah ada, dan jangan mengubah kode produksi.
- **Skill Relevan:** `ci-cd-and-automation`, `debugging-and-error-recovery`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1 npm run test:unit`
  - `npm run test:seed`

### `T-620` [Tier: Argon Medium] Backend: Hapus `.ico` dari Media Library & Perbaiki Validasi + Silent Failure Favicon Settings
- **File Terdampak (3 file):**
  1. `services/mediaService.js`
  2. `middleware/uploadMiddleware.js`
  3. `services/settingMediaService.js`
- **Langkah Bernomor:**
  1. Di `services/mediaService.js`, hapus `'image/x-icon'` dan `'image/vnd.microsoft.icon'` dari `ALLOWED_IMAGE_MIMES` sehingga `uploadAndCreateMedia` mengembalikan `{ status: 'unsupported_type', id: null, media: null }` (HTTP `400`).
  2. Di `middleware/uploadMiddleware.js` (Keputusan 1a):
     - Hapus `'image/x-icon'` dan `'image/vnd.microsoft.icon'` dari `ALLOWED_IMAGE_TYPES`, hapus `'.ico'` dari `ALLOWED_IMAGE_EXTS`, dan hapus pengecualian `ext === '.ico'` pada `isAllowedImageUpload`.
     - Perbarui pesan error `mediaFilter` menjadi `'Format berkas tidak didukung. Harap unggah gambar (JPG, PNG, WebP, GIF), video (MP4, WebM), atau PDF.'`.
     - Hapus `saveSettingIco` dan cabang `.ico` di `saveSettingUpload`; jika input berekstensi `.ico` atau MIME `image/x-icon`/`image/vnd.microsoft.icon`, lempar `new AppValidationError('Format .ico tidak didukung. Harap unggah gambar raster PNG, JPG, atau WebP.')`.
     - Di `generateFaviconSet` / `readFaviconSourceBuffer`, tolak sumber `.ico` (baik ekstensi `.ico` maupun buffer magic bytes ICO `00 00 01 00`) dengan `new AppValidationError('Format .ico tidak didukung sebagai sumber favicon. Gunakan PNG, JPG, atau WebP.')`.
     - Pertahankan `syncRootFavicon` agar tetap menyalin keluaran 32x32 PNG ke `public/favicon.ico`, serta pertahankan `saveSettingPng` (validasi magic bytes PNG + re-encode Sharp).
  3. Di `services/settingMediaService.js`, perbaiki blok `catch` pada `applyFaviconUpdates`:
     - Jika `isExplicit === true` dan `generateFaviconSet` gagal: catat `logger.warn(...)`, lalu lempar `new SettingValidationError(err?.isValidationError ? err.message : 'Gagal memproses favicon. Pastikan berkas berupa gambar raster PNG, JPG, atau WebP yang valid.')` agar tidak terjadi *silent failure* dan path mentah tidak pernah disimpan ke DB.
     - Jika `isExplicit === false` (fallback otomatis dari logo header): tetap catat `logger.warn(...)` tanpa memblokir simpan pengaturan teks lain dan tanpa menimpa `updates.site_favicon`.
  4. Periksa kompatibilitas `tests/test-security-audit-fixes.js` (test 8 yang mengharapkan `saveSettingUpload` menolak `.ico` palsu tetap terpenuhi karena semua `.ico` ditolak `AppValidationError`).
- **Kontrak Data Eksplisit:**
  - `services/mediaService.js`: `ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])`.
  - `middleware/uploadMiddleware.js`: `mediaFilter`, `saveSettingUpload`, dan `generateFaviconSet` menolak `.ico` dengan `AppValidationError` (`statusCode = 400`).
  - `services/settingMediaService.js`: `applyFaviconUpdates` melempar `SettingValidationError` (`isValidationError = true`) ketika `isExplicit === true` dan `generateFaviconSet` gagal.
- **Referensi Pola:** `services/settingMediaService.js` (`uploadSettingAsset` & `SettingValidationError`) dan `middleware/uploadMiddleware.js` (`isSvgUpload` + `AppValidationError`).
- **Batasan Negatif:** Jangan menghapus `syncRootFavicon` (`public/favicon.ico`), jangan menyentuh `database/seed-assets/uploads/`, dan jangan mengubah layout `head.ejs`/`admin-header.ejs`.
- **Skill Relevan:** `security-and-hardening`, `debugging-and-error-recovery`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1 node --test tests/test-admin-batch2-services.js tests/test-admin-batch3-services.js`

### `T-621` [Tier: Hydrogen Medium] UI & i18n: Sinkronisasi Hint Format Unggah Media Library & Picker (Hapus ICO)
- **File Terdampak (4 file):**
  1. `views/admin/media/index.ejs`
  2. `views/partials/media-picker-modal.ejs`
  3. `locales/id.json`
  4. `locales/en.json`
- **Langkah Bernomor:**
  1. Di `views/admin/media/index.ejs` baris 143 & 159: ubah `accept` pada `<input type="file" id="file">` menjadi `image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf` dan ubah `.file-upload-meta` menjadi `Gambar (JPG, PNG, WebP, GIF), Video (MP4, WebM), PDF (Maks 30MB per berkas).`.
  2. Di `views/partials/media-picker-modal.ejs` baris 62-63: ubah `.adm-picker-dropzone-hint` menghapus `, ICO` dan ubah `accept` pada `#pickerFileInput` menjadi `image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf`.
  3. Perbarui key `media_picker.dropzone_hint` secara simetris di `locales/id.json` (baris 330) dan `locales/en.json` (baris 330) untuk menghapus `ICO`.
  4. Verifikasi `views/admin/settings/partials/visual-identity-card.ejs` tetap bebas referensi `.ico` dan tetap memakai Media Picker `data-picker-type="image"`.
- **Kontrak Data Eksplisit:**
  - Atribut `accept`: `image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf`.
  - `locales/id.json` (`media_picker.dropzone_hint`): `"Mendukung format gambar (JPG, PNG, WebP, GIF), video (MP4, WebM), atau PDF (Maks 30MB per berkas; dukung unggah banyak berkas sekaligus)."`
  - `locales/en.json` (`media_picker.dropzone_hint`): `"Supports images (JPG, PNG, WebP, GIF), videos (MP4, WebM), or PDF (Max 30MB per file; batch multi-file upload supported)."`
- **Referensi Pola:** `views/partials/media-picker-modal.ejs` dan blok `media_picker` di `locales/id.json` / `locales/en.json`.
- **Batasan Negatif:** Jangan menambahkan style inline, raw hex, atau komentar HTML pada EJS; jangan mengubah CSS atau JS picker.
- **Skill Relevan:** `antislop-copywriting`, `frontend-ui-engineering`.
- **Verifikasi Deterministik:**
  - `npm run lint:views`
  - `npm run lint:i18n`

### `T-622` [Tier: Argon Medium] Perbaikan Update Artikel `scheduled`, Validasi Tanggal & Preservasi Field Parsial di `postService.js`
- **File Terdampak (3 file):**
  1. `services/postService.js`
  2. `views/admin/posts/edit.ejs`
  3. `views/admin/posts/create.ejs`
- **Langkah Bernomor:**
  1. Di `views/admin/posts/edit.ejs` (sebelum baris 83) dan `views/admin/posts/create.ejs` (sebelum baris 76), tambahkan `<input type="hidden" name="is_headline" value="0">` tepat sebelum `<input type="checkbox" name="is_headline" value="1" ...>`.
  2. Di `services/postService.js`, perbarui `parseHeadlineFlag(val)` agar mengambil elemen terakhir bila `Array.isArray(val)` (`const raw = Array.isArray(val) ? val[val.length - 1] : val; return HEADLINE_VALUES.has(raw);`).
  3. Di `services/postService.js`, ganti `parseScheduledAt` dengan helper validasi deterministik `resolveScheduledAt(postStatus, body, existingScheduledAt = null)`:
     - Jika `postStatus !== 'scheduled'`, kembalikan `{ value: null }`.
     - Jika `!Object.hasOwn(body, 'scheduled_at')`: pakai `existingScheduledAt` jika valid (bila null/invalid, kembalikan `{ error: 'Tanggal dan waktu jadwal publikasi wajib diisi untuk artikel terjadwal.' }`).
     - Jika `body.scheduled_at` kosong (`''` / `null`), kembalikan `{ error: 'Tanggal dan waktu jadwal publikasi wajib diisi untuk artikel terjadwal.' }`.
     - Parse `const parsed = new Date(body.scheduled_at)`; jika `Number.isNaN(parsed.getTime())`, kembalikan `{ error: 'Format tanggal dan waktu jadwal publikasi tidak valid.' }`; jika valid, kembalikan `{ value: parsed }`.
  4. Panggil `resolveScheduledAt` di `createAdminPost` dan `updateAdminPost` sebelum unggah cover & query DB; kembalikan `validationFail(...)` (HTTP `400`) jika ada `error`.
  5. Di `buildUpdatePostPayload`, gunakan `postStatus` dan `scheduledAt`, pertahankan `post.category_id` bila `!Object.hasOwn(body, 'category_id')` (izinkan `''`/`null` untuk mengosongkan), dan pertahankan `Boolean(post.is_headline)` bila `!Object.hasOwn(body, 'is_headline')`.
  6. Pastikan `services/postService.js` tetap lolos strict ESLint (`max-lines <= 300`, `max-lines-per-function <= 40`, `max-depth <= 2`, `complexity <= 8`).
- **Kontrak Data Eksplisit:**
  - Invalid/empty `scheduled_at` saat `status === 'scheduled'`: return `{ status: 'validation_error', error: string, categories, post? }` (HTTP `400`).
  - Partial update tanpa `status`, `scheduled_at`, `category_id`, `is_headline`: mempertahankan seluruh nilai lama artikel.
  - Form HTML unchecked (`is_headline: '0'`): set `is_headline = false`; checked (`is_headline: ['0', '1']`): set `is_headline = true`.
- **Referensi Pola:** `services/productService.js` (`parseShowDescriptionTab`) dan `services/postService.js` (`validateSlugAvailability` + `validationFail`).
- **Batasan Negatif:** Jangan mengubah `models/postModel.js`, `controllers/admin/postController.js`, atau struktur 3 tab form artikel.
- **Skill Relevan:** `debugging-and-error-recovery`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `node --test --test-name-pattern="postService" tests/test-t356-t360-admin-services.js`

### `T-623` [Tier: Argon Medium] Validasi Duplikat Slug Kategori Produk (`productCategoryModel`, `Service`, & `Controller`)
- **File Terdampak (3 file):**
  1. `models/productCategoryModel.js`
  2. `services/productCategoryService.js`
  3. `controllers/admin/productCategoryController.js`
- **Langkah Bernomor:**
  1. Di `models/productCategoryModel.js`, tambahkan `async isSlugTaken(slug, excludeId = null)` memakai prepared statement `SELECT id FROM product_categories WHERE slug = ?` (+ `AND id != ?` bila `excludeId` ada) `LIMIT 1`.
  2. Di `services/productCategoryService.js` (Keputusan 3a & 5a):
     - Validasi slug hasil `slugify(nameId)` tidak kosong (`validation_error`).
     - Cek `await model.isSlugTaken(slug)` pada `createProductCategory` dan `await model.isSlugTaken(nextSlug, id)` pada `updateProductCategory`; jika `true`, kembalikan `{ status: 'validation_error', error: 'Slug kategori "' + slug + '" sudah digunakan. Gunakan nama kategori lain.' }`.
  3. Di `controllers/admin/productCategoryController.js` pada `update()` (baris 123-132), ubah guard menjadi `if (result.status !== 'ok') return categoryRedirect(res, 'error', result.error);` agar `validation_error` memicu flash error (bukan redirect `?success=undefined`).
- **Kontrak Data Eksplisit:**
  - `productCategoryModel.isSlugTaken(slug: string, excludeId?: number|string|null) -> Promise<boolean>`.
  - `createProductCategory` / `updateProductCategory` saat bentrok: `{ status: 'validation_error', error: string }` (`store` HTTP `400`, `update` redirect `/admin/product-categories?error=...`).
- **Referensi Pola:** `models/postModel.js` (`isSlugTaken` baris 135-145) dan `controllers/admin/postCategoryController.js` (`update` baris 97-106).
- **Batasan Negatif:** Jangan mengubah `getHomepageCategories`, jangan menambah 301 redirect kategori.
- **Skill Relevan:** `debugging-and-error-recovery`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test --test-name-pattern="productCategoryService" tests/test-t356-t360-admin-services.js`

### `T-624` [Tier: Hydrogen Medium] Validasi Duplikat Slug Kategori Artikel (`postCategoryModel` & `postCategoryService`)
- **File Terdampak (2 file):**
  1. `models/postCategoryModel.js`
  2. `services/postCategoryService.js`
- **Langkah Bernomor:**
  1. Di `models/postCategoryModel.js`, tambahkan `async isSlugTaken(slug, excludeId = null)` dengan query `SELECT id FROM post_categories WHERE slug = ?` (+ `AND id != ?` bila `excludeId` ada) `LIMIT 1`.
  2. Di `services/postCategoryService.js` (Keputusan 3a & 5a):
     - Validasi slug hasil `slugify(nameId)` tidak kosong (`validation_error`).
     - Cek `await model.isSlugTaken(slug)` sebelum `create` dan `await model.isSlugTaken(nextSlug, id)` sebelum `update`; jika `true`, kembalikan `{ status: 'validation_error', error: 'Slug kategori berita "' + slug + '" sudah digunakan. Gunakan nama kategori lain.' }`.
  3. Pastikan `controllers/admin/postCategoryController.js` tetap memetakan `validation_error` di `store` (HTTP `400`) dan `update` (redirect `?error=...`).
- **Kontrak Data Eksplisit:**
  - `postCategoryModel.isSlugTaken(slug: string, excludeId?: number|string|null) -> Promise<boolean>`.
  - `createPostCategory` / `updatePostCategory` saat bentrok: `{ status: 'validation_error', error: string }`.
- **Referensi Pola:** `models/postModel.js` (`isSlugTaken`) dan `services/productCategoryService.js` (`T-623`).
- **Batasan Negatif:** Jangan mengubah whitelist `POST_CATEGORY_TYPES = ['berita', 'blog']` atau `bulkDeletePostCategories`.
- **Skill Relevan:** `debugging-and-error-recovery`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test --test-name-pattern="postCategoryService" tests/test-t356-t360-admin-services.js`

### `T-625` [Tier: Argon Medium] Validasi Duplikat Slug Produk & Pencatatan/Cleanup 301 Redirect di Admin Produk
- **File Terdampak (3 file):**
  1. `models/productModel.js`
  2. `services/productService.js`
  3. `services/productCrudService.js`
- **Langkah Bernomor:**
  1. Di `models/productModel.js`, tambahkan `async isSlugTaken(slug, excludeId = null)` memakai `SELECT id FROM products WHERE slug = ?` (+ `AND id != ?` bila `excludeId` ada) `LIMIT 1`.
  2. Di `services/productService.js`, rapikan `createSlug` agar menghapus tanda hubung awal/akhir (`.replace(/^-+|-+$/g, '')`) sehingga input simbol saja (seperti `"---"`) menghasilkan `""` dan tertangkap validasi.
  3. Di `services/productCrudService.js` (Keputusan 2a & 3a):
     - Impor `slugRedirectModel` dari `../models/slugRedirectModel.js`, daftarkan di `DEFAULT_DEPS`, dan pasang fallback `NOOP_SLUG_REDIRECT_MODEL` di `useDeps` bila `deps.productModel` di-mock tanpa `deps.slugRedirectModel` (meniru `NOOP_MEDIA_MODEL`).
     - Di `createAdminProduct`: hitung `candidateSlug = createSlug(body.name_id.trim())`; tolak `validation_error` jika slug kosong atau `await d.productModel.isSlugTaken(candidateSlug)` bernilai `true` **sebelum** `processAndSaveWebP` / `productModel.create`.
     - Di `updateAdminProduct`: cek `built.data.slug` non-kosong dan `await d.productModel.isSlugTaken(built.data.slug, id)` sebelum `processAndSaveWebP` / `productModel.update`. Setelah `productModel.update(id, built.data)` sukses, bila `built.data.slug && product.slug && built.data.slug !== product.slug`, panggil `await d.slugRedirectModel.createRedirect('product', product.id, product.slug, built.data.slug)`.
     - Di `deleteAdminProduct`: jalankan `d.slugRedirectModel.deleteByEntity('product', id)` paralel dengan `d.productModel.delete(id)`.
     - Di `bulkDeleteAdminProducts`: jalankan `d.slugRedirectModel.deleteByEntityIds('product', targetIds)` paralel dengan `d.productModel.deleteMany(targetIds)`.
  4. Jaga `services/productCrudService.js` tetap lulus strict ESLint (`max-lines <= 300`, `max-lines-per-function <= 40`, `max-depth <= 2`, `complexity <= 8`).
- **Kontrak Data Eksplisit:**
  - `productModel.isSlugTaken(slug: string, excludeId?: number|string|null) -> Promise<boolean>`.
  - Duplikat slug: `{ status: 'validation_error', error: 'Slug produk "<slug>" sudah digunakan oleh produk lain. Silakan ubah nama produk.' }`.
  - Redirect DB: `slug_redirects` dengan `entity_type = 'product'`, `entity_id = product.id`, `old_slug = product.slug`, `new_slug = built.data.slug`.
- **Referensi Pola:** `services/postService.js` (`validateSlugAvailability`, `finalizePostUpdate`, `deleteAdminPost`, `bulkDeleteAdminPosts`) dan `models/slugRedirectModel.js`.
- **Batasan Negatif:** Jangan mengubah `controllers/admin/productController.js`, jangan menambah migrasi DDL, dan jangan memodifikasi data DB.
- **Skill Relevan:** `debugging-and-error-recovery`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test --test-name-pattern="Product services" tests/test-t356-t360-admin-services.js`

### `T-626` [Tier: Argon Medium] Resolver Publik HTTP 301 Redirect untuk Detail Produk (`/products/:slug`)
- **File Terdampak (2-3 file):**
  1. `services/publicProductService.js`
  2. `controllers/public/productController.js`
  3. *(Opsional jika mendekati `max-lines: 300` di `publicProductService.js`)* `services/publicProductDetailHelper.js`
- **Langkah Bernomor:**
  1. Di `services/publicProductService.js` (Keputusan 2a), impor `slugRedirectModel` dari `../models/slugRedirectModel.js`.
  2. Pada `getProductDetailData(slug, context = {}, deps = {})`, ketika `findPublishedProduct(slug, pModel)` mengembalikan `null`:
     - Jika `!(/^\d+$/.test(slug))`, cek `const redirect = await resolveRedirectModel(deps).findRedirect('product', slug)` (dengan noop fallback `async () => null` bila `deps.productModel` di-mock tanpa `deps.slugRedirectModel` agar unit test existing tetap bebas DB).
     - Jika `redirect && redirect.new_slug && redirect.new_slug !== slug`, kembalikan `{ status: 'redirect', redirectUrl: '/products/' + redirect.new_slug, slug }`.
     - Jika tidak ada redirect, kembalikan `{ status: 'not_found', notFoundData: buildProductNotFoundData(context) }`.
  3. Di `controllers/public/productController.js`, impor `localizePath` dari `../../utils/localeUrl.js`, dan di `detail()` tambahkan cabang `if (result.status === 'redirect')`: bentuk `targetUrl = localizePath(result.redirectUrl, context.currentLang)`, catat `logger.info(...)`, dan kirim `return res.redirect(301, targetUrl);`.
  4. Jaga `publicProductService.js` & `controllers/public/productController.js` lulus strict ESLint (`max-lines <= 300`, `max-lines-per-function <= 40`, `max-depth <= 2`, `complexity <= 8`).
- **Kontrak Data Eksplisit:**
  - Return `getProductDetailData`: `{ status: 'redirect', redirectUrl: '/products/<new_slug>', slug: '<old_slug>' }`.
  - HTTP `GET /products/:oldSlug` -> `301` ke `/products/<new_slug>`; `GET /en/products/:oldSlug` -> `301` ke `/en/products/<new_slug>`.
- **Referensi Pola:** `services/publicPostService.js` (`resolveMissingPostResult` baris 149-164) dan `controllers/public/postController.js` (`detail` baris 81-85).
- **Batasan Negatif:** Jangan mengubah halaman katalog `/products`, kartu produk, atau Homepage.
- **Skill Relevan:** `api-and-interface-design`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test --test-name-pattern="Product" tests/test-public-services.js`

### `T-627` [Tier: Argon Medium] Unit Test Regresi Tanpa DB untuk 5 Domain & Sinkronisasi Mock Eksisting
- **File Terdampak (4 file):**
  1. `tests/test-security-stability-slug-hardening.js` *(baru, didaftarkan ke `npm run test:unit`)*
  2. `tests/test-t356-t360-admin-services.js`
  3. `tests/test-security-hardening-batch2.js`
  4. `tests/test-admin-batch3-services.js`
- **Langkah Bernomor:**
  1. Tambahkan stub `isSlugTaken: async () => false` (beserta pemulihan di `finally` untuk stub model global) pada seluruh test existing yang memanggil `createAdminProduct`/`updateAdminProduct`/`createProductCategory`/`updateProductCategory`/`createPostCategory`/`updatePostCategory` di `tests/test-t356-t360-admin-services.js`, `tests/test-security-hardening-batch2.js` (`3b`), dan `tests/test-admin-batch3-services.js` (`7b`, `7c`).
  2. Buat `tests/test-security-stability-slug-hardening.js` (didaftarkan ke `"test:unit"` di `package.json` bila belum di `T-619`) mencakup 5 domain penuh tanpa DB:
     - **Domain 1:** `isSafeActionUrl` menolak `'`, `"`, `(`, `)`, `;`, `\`, `<`, `>` untuk `image_url` dan `cta_url`, dan menerima URL valid.
     - **Domain 2:** `postController.store` (`7a`) lolos tanpa MySQL (`DB_PORT=1`).
     - **Domain 3:** `uploadAndCreateMedia` menolak `image/x-icon` & `image/vnd.microsoft.icon` (`unsupported_type`); `mediaFilter`, `saveSettingUpload`, dan `generateFaviconSet` menolak `.ico` (`AppValidationError` 400); `applyFaviconUpdates` melempar `SettingValidationError` saat favicon eksplisit gagal (bukan silent failure) dan tidak menyimpan path mentah.
     - **Domain 4:** `postService` mempertahankan `scheduled_at`, `category_id`, dan `is_headline` pada partial update artikel `scheduled`; menolak tanggal invalid/kosong dengan `validation_error` (400); memetakan `is_headline: '0'` (unchecked) -> `false` dan `['0', '1']` (checked) -> `true`.
     - **Domain 5:** duplikat slug produk, kategori produk, dan kategori artikel ditolak `validation_error` sebelum upload/write DB; `productCategoryController.update` mengarahkan `validation_error` ke `?error=`; `updateAdminProduct` mencatat `createRedirect('product', ...)` saat rename; `deleteAdminProduct` & `bulkDeleteAdminProducts` membersihkan `slug_redirects`; `getProductDetailData` + `public/productController.detail` mengembalikan HTTP `301` terlokalisasi (`/` dan `/en`).
  3. Tutup handle `pool`/`sessionStore` pada blok `after()` jika ada impor transitif agar proses keluar bersih (`exit 0`).
- **Kontrak Data Eksplisit:** Seluruh suite lolos dengan `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1 npm run test:unit`.
- **Referensi Pola:** `tests/test-admin-batch3-services.js` dan `tests/test-public-services.js` (baris 129-145).
- **Batasan Negatif:** Jangan menambahkan dependensi npm baru, jangan melemahkan assertion test existing, jangan menyentuh DB lokal.
- **Skill Relevan:** `test-driven-development`, `debugging-and-error-recovery`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1 npm run test:unit`
  - `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1 node --test tests/test-security-stability-slug-hardening.js`

### `T-628` [Tier: High] QA Regresi Penuh, Verifikasi Tanpa MySQL, Responsive & i18n Audit (Pra-Close)
- **File Terdampak:** Read-only QA (0 edit kode produksi; hasil dicatat untuk Tahap 5 Close).
- **Langkah Bernomor:**
  1. Jalankan gerbang CI penuh: `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, dan `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1 npm run test:unit`.
  2. Verifikasi regresi alur publik & admin (viewport `320px` hingga `1440px`, ID & EN, 0 console error):
     - `/news`, `/products`, `/about`, `/contact`: hero banner aman & tampil utuh.
     - `/products/:oldSlug` & `/en/products/:oldSlug`: HTTP `301` ke slug baru.
     - `/admin/media` & Universal Picker: hint bebas `ICO`, unggah `.ico` ditolak dengan error ramah.
     - `/admin/settings`: favicon PNG/JPG/WebP membentuk paket PNG; sumber invalid menampilkan flash error (bukan silent failure).
     - `/admin/posts/:id/edit`: update artikel `scheduled` mempertahankan jadwal & kategori; uncheck `is_headline` tersimpan `0`; tanggal invalid mengembalikan error `400`.
     - `/admin/products`, `/admin/product-categories`, `/admin/post-categories`: duplikasi slug mengembalikan error validasi ramah (bukan `500`).
  3. Verifikasi `git status` / `git diff --stat`: Homepage tidak tersentuh, tidak ada file upload sementara tertinggal, seluruh modul spek `<= ~8 KB`, dan `INDEX.md` `<= 60` baris.
- **Kontrak Data Eksplisit:** 0 lint error, 100% pass `test:seed` & `test:unit` tanpa MySQL, 0 console error pada `320px-1440px` ID & EN.
- **Referensi Pola:** `.agents/WORKFLOW.md` Tahap 5 (QA Regresi & Close).
- **Batasan Negatif:** Jangan menambahkan fitur baru saat QA; bila ada kegagalan, laporkan error mentah dan perbaiki hanya dalam scope task terkait.
- **Skill Relevan:** `code-review-and-quality`, `browser-testing-with-devtools`.
- **Verifikasi Deterministik:**
  - `npm run lint && npm run lint:views && npm run lint:i18n && npm run test:seed`
  - `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1 npm run test:unit`

---

## 6. Dampak Ukuran Modul (Batas ~8 KB & `INDEX.md` <= 60 Baris)

| Berkas Modul | Ukuran Saat Ini | Estimasi Pasca-Merge | Status vs Batas ~8 KB | Strategi Pengelolaan |
| :--- | :---: | :---: | :--- | :--- |
| `.agents/prd/media-library.md` | 6,074 B | ~6,065 B | Aman | Hapus `ICO` di tempat (ukuran berkurang). |
| `.agents/tech/media-library.md` | 7,928 B | ~7,850 B | Aman | Hapus `.ico` & rapikan poin magic bytes di tempat (ukuran berkurang). |
| `.agents/prd/settings.md` | 8,002 B | ~8,020 B | Ambang 8 KB | Timpa kalimat format raster secara ringkas di `FR-22`. |
| `.agents/tech/settings-assets.md` | 3,486 B | ~3,650 B | Aman | Lega jauh di bawah 8 KB. |
| `.agents/prd/products.md` | 5,999 B | ~6,350 B | Aman | Tambah `FR-53` ringkas (3-4 baris). |
| `.agents/tech/products-detail.md` | 8,058 B | ~8,120 B | Ambang 8 KB | Padatkan 1-2 frasa panjang di Seksi 4 saat menambah aturan lookup `slug_redirects` agar tetap `<= 8,192 B`. |
| `.agents/tech/admin-products-rfq.md` | 7,906 B | ~8,080 B | Ambang 8 KB | Tulis aturan `isSlugTaken` & `slug_redirects` secara padat di Seksi 1 poin 2 / Seksi 2 poin 2 agar tetap `<= 8,192 B`. |
| `.agents/tech/news.md` | 8,000 B | ~8,060 B | Ambang 8 KB | Tambahkan 1 frasa cek duplikat slug di Seksi 5 dengan memadatkan kalimat eksisting agar tetap `<= 8,192 B`. |
| `.agents/tech/ci-cd-seeding.md` | 4,270 B | ~4,450 B | Aman | Lega jauh di bawah 8 KB. |
| `.agents/INDEX.md` | 59 baris | 59 baris | Batas ketat (maks 60 baris) | Tidak menambah modul baru agar jumlah baris tetap `<= 60`. |

---

## 7. Rencana CLOSE (Setelah Seluruh Task `[DONE]`)

1. **Hapus penanda `[PENDING T-618..T-628]`** pada seluruh modul spek terdampak.
2. **Perbarui stempel tanggal verifikasi (`2026-12-18`)** pada header modul & tabel `.agents/INDEX.md`:
   - `prd/media-library.md` & `tech/media-library.md`
   - `prd/settings.md` & `tech/settings-assets.md`
   - `prd/products.md`, `tech/products-detail.md`, & `tech/admin-products-rfq.md`
   - `tech/news.md`
   - `tech/ci-cd-seeding.md`
3. **Arsipkan dokumen & task:**
   - Pindahkan `changes/2026-12-18_security-stability-slug-hardening.md` ke `.agents/archive/`.
   - Pindahkan task selesai `T-618` s/d `T-628` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md` dan perbarui nomor aktif berikutnya ke `T-629`.
4. **Draf 1 baris `.agents/CHANGELOG.md`:**
   `- 2026-12-18 | Hardening karakter URL hero banner, stabilitas unit test tanpa DB di CI, penghapusan .ico Media/Favicon, perbaikan artikel scheduled/parsial, serta validasi duplikat slug & 301 redirect produk | T-618..T-628`
