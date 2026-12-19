# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 11 Task Open (`T-618` s/d `T-628` dari proposal `changes/2026-12-18_security-stability-slug-hardening.md`, keputusan terkunci `1a, 2a, 3a, 4a, 5a`)
- **Total Task Selesai Terarsip:** 617 Task (`T-01` s/d `T-617`)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-629**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

*Catatan batas ESLint strict: seluruh controller & service target terikat aturan `error` di `eslint.config.js` (`max-lines <= 300`, `max-lines-per-function <= 40`, `max-depth <= 2`, `complexity <= 8`). Jaga `services/postService.js`, `services/productCrudService.js`, dan `services/publicProductService.js` tetap ringkas atau pecah helper kecil agar lulus `npm run lint`.*

### `[DONE]` `T-618` `[Tier: Hydrogen Medium]` Hardening Karakter Breakout di `isSafeActionUrl` (Page Hero Banner)
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md` (Bug A1, Keputusan `5a`)
- **File Terdampak (2 file):**
  1. `services/pageHeroBannerService.js`
  2. `tests/test-admin-batch3-services.js`
- **Langkah Bernomor:**
  1. Tambahkan `const UNSAFE_URL_CHARS_RE = /['"();\\<>]/;` pada `services/pageHeroBannerService.js`.
  2. Perketat `isBlockedUrlText(trimmed)` agar mengembalikan `true` jika `UNSAFE_URL_CHARS_RE.test(trimmed)`, sehingga berlaku pada `isSafeActionUrl()` untuk `image_url` maupun `cta_url`.
  3. Tambahkan kasus uji di blok `3b` `tests/test-admin-batch3-services.js` yang memastikan karakter `'`, `"`, `(`, `)`, `;`, `\`, `<`, `>` ditolak baik untuk `cta_url` maupun `image_url`, sementara `/products`, `/uploads/pages/hero.webp`, `#contact`, dan `https://euodoo.co.id/promo?ref=home&lang=en` tetap diterima.
  4. Pastikan pesan `validation_error` pada `updatePageHeroBanner` tetap konsisten.
- **Kontrak Data Eksplisit:**
  - `isSafeActionUrl(rawUrl, allowHash = true) -> boolean`.
  - Karakter ditolak: `'`, `"`, `(`, `)`, `;`, `\`, `<`, `>`, control chars (`<= 31` & `127`), `..`, `//`, `/\`, `javascript:`, `data:`, `vbscript:`.
  - Return `updatePageHeroBanner`: `{ status: 'validation_error', error: string }`.
- **Referensi Pola:** `services/pageHeroBannerService.js` (`hasControlChars`, `isBlockedUrlText`) dan `validators/commonSchemas.js` (`safeUrlSchema`).
- **Batasan Negatif:** Jangan mengubah view publik hero (`views/public/news.ejs`, `products.ejs`, `about.ejs`, `contact.ejs`), Homepage, atau `pageHeroBannerController.js`.
- **Skill Relevan:** `security-and-hardening`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test --test-name-pattern="pageHeroBannerService" tests/test-admin-batch3-services.js`

---

### `[DONE]` `T-619` `[Tier: Hydrogen Medium]` Perbaikan Mock `postModel.isSlugTaken` & Integrasi `npm run test:unit` Bebas DB ke CI
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md` (Bug A2, Keputusan `4a`), `.agents/tech/ci-cd-seeding.md`
- **File Terdampak (3 file):**
  1. `tests/test-admin-batch3-services.js`
  2. `package.json`
  3. `.github/workflows/ci.yml`
- **Langkah Bernomor:**
  1. Pada `tests/test-admin-batch3-services.js` test `7a` (baris 504, 509, 538), ganti `postModel.slugExists` menjadi `postModel.isSlugTaken`, simpan `origIsSlugTaken`, stub `async () => false`, dan pulihkan di blok `finally`.
  2. Audit seluruh file `node --test` murni bebas MySQL di `tests/` dengan `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1` (kandidat: `test-seed-snapshot.js`, `test-admin-batch2-services.js`, `test-admin-batch3-services.js`, `test-t356-t360-admin-services.js`, `test-public-services.js`, `test-security-hardening-batch2.js`, `test-admin-toast-decode.js`, `test-admin-bulk-delete-services.js`, `test-admin-bulk-delete-3mod-services.js`, `test-contact-card-cms.js`, `test-entity-seo-validation.js`, `test-home-news-service.js`, `test-seo-cannibalization.js`, `test-seo-content-analyzer.js`, `test-seo-page-content.js`, `test-seo-readability-links.js`, `test-seo-technical-multilingual.js`, `test-admin-css-modular.js`, `test-public-css-modular.js`, `test-t294-ticket-icons-normalizer.js`), lalu daftarkan seluruh berkas yang terbukti 100% bebas DB ke script `"test:unit"` di `package.json`.
  3. Tambahkan step `Run Unit Tests (No DB)` yang menjalankan `npm run test:unit` (dengan `env: { NODE_ENV: test }`) pada job `quality-gates` di `.github/workflows/ci.yml`.
  4. Jalankan `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1 npm run test:unit` untuk memastikan 0 kegagalan dan proses keluar bersih tanpa koneksi MySQL.
- **Kontrak Data Eksplisit:**
  - Script npm: `"test:unit": "node --test <daftar-file-unit-bebas-db>"` di `package.json`.
  - Step CI: `name: Run Unit Tests (No DB)` -> `run: npm run test:unit`.
  - Mock test `7a`: `postModel.isSlugTaken = async () => false;` dengan pemulihan di `finally`.
- **Referensi Pola:** `.github/workflows/ci.yml` (`Verify Seed Snapshot and Media Assets`) dan `tests/test-security-hardening-batch2.js` baris 380.
- **Batasan Negatif:** Jangan menambahkan container MySQL di `ci.yml`, jangan mengubah script `npm test` lokal yang sudah ada, dan jangan mengubah kode produksi.
- **Skill Relevan:** `ci-cd-and-automation`, `debugging-and-error-recovery`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `NODE_ENV=test DB_HOST=127.0.0.1 DB_PORT=1 npm run test:unit`
  - `npm run test:seed`

---

### `[DONE]` `T-620` `[Tier: Argon Medium]` Backend: Hapus `.ico` dari Media Library & Perbaiki Validasi + Silent Failure Favicon Settings
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md` (Keputusan `1a`), `.agents/tech/media-library.md`, `.agents/tech/settings-assets.md`
- **File Terdampak (3 file):**
  1. `services/mediaService.js`
  2. `middleware/uploadMiddleware.js`
  3. `services/settingMediaService.js`
- **Langkah Bernomor:**
  1. Di `services/mediaService.js`, hapus `'image/x-icon'` dan `'image/vnd.microsoft.icon'` dari `ALLOWED_IMAGE_MIMES` sehingga unggahan `.ico` mengembalikan `{ status: 'unsupported_type', id: null, media: null }` (HTTP `400`).
  2. Di `middleware/uploadMiddleware.js`:
     - Hapus `'image/x-icon'` dan `'image/vnd.microsoft.icon'` dari `ALLOWED_IMAGE_TYPES`, hapus `'.ico'` dari `ALLOWED_IMAGE_EXTS`, dan hapus cabang khusus `ext === '.ico'` pada `isAllowedImageUpload`.
     - Perbarui pesan error `mediaFilter` menjadi `'Format berkas tidak didukung. Harap unggah gambar (JPG, PNG, WebP, GIF), video (MP4, WebM), atau PDF.'`.
     - Hapus `saveSettingIco` dan cabang penyimpanan `.ico` di `saveSettingUpload`; jika input berekstensi `.ico` atau MIME `image/x-icon`/`image/vnd.microsoft.icon`, lempar `new AppValidationError('Format .ico tidak didukung. Harap unggah gambar raster PNG, JPG, atau WebP.')`.
     - Di `generateFaviconSet` / `readFaviconSourceBuffer`, tolak sumber `.ico` (ekstensi `.ico` atau header ICO `00 00 01 00`) dengan `new AppValidationError('Format .ico tidak didukung sebagai sumber favicon. Gunakan PNG, JPG, atau WebP.')`.
     - Pertahankan `syncRootFavicon` (menyalin keluaran 32x32 PNG ke `public/favicon.ico`) dan `saveSettingPng` (validasi magic bytes PNG + re-encode Sharp).
  3. Di `services/settingMediaService.js`, ubah blok `catch` pada `applyFaviconUpdates`:
     - Jika `isExplicit === true` dan `generateFaviconSet` gagal: catat `logger.warn(...)`, lalu lempar `new SettingValidationError(err?.isValidationError ? err.message : 'Gagal memproses favicon. Pastikan berkas berupa gambar raster PNG, JPG, atau WebP yang valid.')` tanpa menyimpan path mentah ke DB.
     - Jika `isExplicit === false` (fallback otomatis logo header): tetap catat `logger.warn(...)` tanpa memblokir simpan pengaturan teks lain dan tanpa menimpa `updates.site_favicon`.
  4. Verifikasi kompatibilitas `tests/test-security-audit-fixes.js` (penolakan `.ico` pada `saveSettingUpload` tetap memicu `AppValidationError`).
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

---

### `[DONE]` `T-621` `[Tier: Hydrogen Medium]` UI & i18n: Sinkronisasi Hint Format Unggah Media Library & Picker (Hapus ICO)
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md` (Keputusan `1a`), `.agents/prd/media-library.md`
- **File Terdampak (4 file):**
  1. `views/admin/media/index.ejs`
  2. `views/partials/media-picker-modal.ejs`
  3. `locales/id.json`
  4. `locales/en.json`
- **Langkah Bernomor:**
  1. Di `views/admin/media/index.ejs` baris 143 & 159: ubah `accept` pada `<input type="file" id="file">` menjadi `image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf` dan ubah `.file-upload-meta` menjadi `Gambar (JPG, PNG, WebP, GIF), Video (MP4, WebM), PDF (Maks 30MB per berkas).`.
  2. Di `views/partials/media-picker-modal.ejs` baris 62-63: hapus `, ICO` dari `.adm-picker-dropzone-hint` dan ubah `accept` pada `#pickerFileInput` menjadi `image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf`.
  3. Perbarui key `media_picker.dropzone_hint` secara simetris di `locales/id.json` (baris 330) dan `locales/en.json` (baris 330) untuk menghapus `ICO`.
  4. Verifikasi `views/admin/settings/partials/visual-identity-card.ejs` tetap bebas referensi `.ico` dan tetap memakai Media Picker `data-picker-type="image"`.
- **Kontrak Data Eksplisit:**
  - Atribut HTML `accept`: `image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,application/pdf`.
  - `locales/id.json` (`media_picker.dropzone_hint`): `"Mendukung format gambar (JPG, PNG, WebP, GIF), video (MP4, WebM), atau PDF (Maks 30MB per berkas; dukung unggah banyak berkas sekaligus)."`
  - `locales/en.json` (`media_picker.dropzone_hint`): `"Supports images (JPG, PNG, WebP, GIF), videos (MP4, WebM), or PDF (Max 30MB per file; batch multi-file upload supported)."`
- **Referensi Pola:** `views/partials/media-picker-modal.ejs` dan blok `media_picker` di `locales/id.json` / `locales/en.json`.
- **Batasan Negatif:** Jangan menambahkan style inline, raw hex, atau komentar HTML pada EJS; jangan mengubah CSS atau JS picker.
- **Skill Relevan:** `antislop-copywriting`, `frontend-ui-engineering`.
- **Verifikasi Deterministik:**
  - `npm run lint:views`
  - `npm run lint:i18n`

---

### `[DONE]` `T-622` `[Tier: Argon Medium]` Perbaikan Update Artikel `scheduled`, Validasi Tanggal & Preservasi Field Parsial di `postService.js`
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md` (Bug A3)
- **File Terdampak (3 file):**
  1. `services/postService.js`
  2. `views/admin/posts/edit.ejs`
  3. `views/admin/posts/create.ejs`
- **Langkah Bernomor:**
  1. Di `views/admin/posts/edit.ejs` (sebelum baris 83) dan `views/admin/posts/create.ejs` (sebelum baris 76), tambahkan `<input type="hidden" name="is_headline" value="0">` tepat sebelum `<input type="checkbox" name="is_headline" value="1" ...>`.
  2. Di `services/postService.js`, perbarui `parseHeadlineFlag(val)` agar mengambil elemen terakhir saat `Array.isArray(val)` (`const raw = Array.isArray(val) ? val[val.length - 1] : val; return HEADLINE_VALUES.has(raw);`).
  3. Di `services/postService.js`, ganti `parseScheduledAt` dengan helper `resolveScheduledAt(postStatus, body, existingScheduledAt = null)`:
     - Jika `postStatus !== 'scheduled'`, kembalikan `{ value: null }`.
     - Jika `!Object.hasOwn(body, 'scheduled_at')`: pertahankan `existingScheduledAt` bila valid (jika null/invalid, kembalikan `{ error: 'Tanggal dan waktu jadwal publikasi wajib diisi untuk artikel terjadwal.' }`).
     - Jika `body.scheduled_at` kosong (`''` / `null`), kembalikan `{ error: 'Tanggal dan waktu jadwal publikasi wajib diisi untuk artikel terjadwal.' }`.
     - Parse `const parsed = new Date(body.scheduled_at)`; jika `Number.isNaN(parsed.getTime())`, kembalikan `{ error: 'Format tanggal dan waktu jadwal publikasi tidak valid.' }`; jika valid, kembalikan `{ value: parsed }`.
  4. Panggil `resolveScheduledAt` pada `createAdminPost` dan `updateAdminPost` sebelum unggah cover & query DB; kembalikan `validationFail(...)` (HTTP `400`) jika ada `error`.
  5. Di `buildUpdatePostPayload`, gunakan `postStatus` dan hasil `scheduledAt`, pertahankan `post.category_id` bila `!Object.hasOwn(body, 'category_id')` (izinkan `''`/`null` untuk mengosongkan), dan pertahankan `Boolean(post.is_headline)` bila `!Object.hasOwn(body, 'is_headline')`.
  6. Pastikan `services/postService.js` lulus strict ESLint (`max-lines <= 300`, `max-lines-per-function <= 40`, `max-depth <= 2`, `complexity <= 8`).
- **Kontrak Data Eksplisit:**
  - Invalid/empty `scheduled_at` saat `status === 'scheduled'`: `{ status: 'validation_error', error: string, categories, post? }` (HTTP `400`).
  - Partial update tanpa `status`, `scheduled_at`, `category_id`, `is_headline`: mempertahankan seluruh nilai lama artikel.
  - Form HTML unchecked (`is_headline: '0'`): `false`; checked (`is_headline: ['0', '1']`): `true`.
- **Referensi Pola:** `services/productService.js` (`parseShowDescriptionTab`) dan `services/postService.js` (`validateSlugAvailability` + `validationFail`).
- **Batasan Negatif:** Jangan mengubah `models/postModel.js`, `controllers/admin/postController.js`, atau struktur 3 tab form artikel.
- **Skill Relevan:** `debugging-and-error-recovery`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `node --test --test-name-pattern="postService" tests/test-t356-t360-admin-services.js`

---

### `[DONE]` `T-623` `[Tier: Argon Medium]` Validasi Duplikat Slug Kategori Produk (`productCategoryModel`, `Service`, & `Controller`)
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md` (Keputusan `3a`, `5a`), `.agents/prd/products.md`, `.agents/tech/admin-products-rfq.md`
- **File Terdampak (3 file):**
  1. `models/productCategoryModel.js`
  2. `services/productCategoryService.js`
  3. `controllers/admin/productCategoryController.js`
- **Langkah Bernomor:**
  1. Di `models/productCategoryModel.js`, tambahkan `async isSlugTaken(slug, excludeId = null)` memakai prepared statement `SELECT id FROM product_categories WHERE slug = ?` (+ `AND id != ?` bila `excludeId` ada) `LIMIT 1`.
  2. Di `services/productCategoryService.js`:
     - Validasi slug hasil `slugify(nameId)` tidak kosong (`validation_error`).
     - Cek `await model.isSlugTaken(slug)` sebelum `create` dan `await model.isSlugTaken(nextSlug, id)` sebelum `update`; jika `true`, kembalikan `{ status: 'validation_error', error: 'Slug kategori "' + slug + '" sudah digunakan. Gunakan nama kategori lain.' }`.
  3. Di `controllers/admin/productCategoryController.js` pada `update()` (baris 123-132), ubah guard menjadi `if (result.status !== 'ok') return categoryRedirect(res, 'error', result.error);` agar `validation_error` diarahkan ke flash error (bukan `?success=undefined`).
- **Kontrak Data Eksplisit:**
  - `productCategoryModel.isSlugTaken(slug: string, excludeId?: number|string|null) -> Promise<boolean>`.
  - Duplikat slug: `{ status: 'validation_error', error: string }` (`store` HTTP `400`, `update` redirect `/admin/product-categories?error=...`).
- **Referensi Pola:** `models/postModel.js` (`isSlugTaken` baris 135-145) dan `controllers/admin/postCategoryController.js` (`update` baris 97-106).
- **Batasan Negatif:** Jangan mengubah `getHomepageCategories` dan jangan menambah 301 redirect kategori.
- **Skill Relevan:** `debugging-and-error-recovery`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test --test-name-pattern="productCategoryService" tests/test-t356-t360-admin-services.js`

---

### `[DONE]` `T-624` `[Tier: Hydrogen Medium]` Validasi Duplikat Slug Kategori Artikel (`postCategoryModel` & `postCategoryService`)
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md` (Keputusan `3a`, `5a`), `.agents/tech/news.md`
- **File Terdampak (2 file):**
  1. `models/postCategoryModel.js`
  2. `services/postCategoryService.js`
- **Langkah Bernomor:**
  1. Di `models/postCategoryModel.js`, tambahkan `async isSlugTaken(slug, excludeId = null)` dengan query terparameter `SELECT id FROM post_categories WHERE slug = ?` (+ `AND id != ?` bila `excludeId` ada) `LIMIT 1`.
  2. Di `services/postCategoryService.js`:
     - Validasi slug hasil `slugify(nameId)` tidak kosong (`validation_error`).
     - Cek `await model.isSlugTaken(slug)` sebelum `create` dan `await model.isSlugTaken(nextSlug, id)` sebelum `update`; jika `true`, kembalikan `{ status: 'validation_error', error: 'Slug kategori berita "' + slug + '" sudah digunakan. Gunakan nama kategori lain.' }`.
  3. Pastikan `controllers/admin/postCategoryController.js` tetap memetakan `validation_error` di `store` (HTTP `400`) dan `update` (redirect `?error=...`).
- **Kontrak Data Eksplisit:**
  - `postCategoryModel.isSlugTaken(slug: string, excludeId?: number|string|null) -> Promise<boolean>`.
  - Duplikat slug: `{ status: 'validation_error', error: string }`.
- **Referensi Pola:** `models/postModel.js` (`isSlugTaken`) dan `services/productCategoryService.js` (`T-623`).
- **Batasan Negatif:** Jangan mengubah whitelist `POST_CATEGORY_TYPES = ['berita', 'blog']` atau `bulkDeletePostCategories`.
- **Skill Relevan:** `debugging-and-error-recovery`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test --test-name-pattern="postCategoryService" tests/test-t356-t360-admin-services.js`

---

### `[DONE]` `T-625` `[Tier: Argon Medium]` Validasi Duplikat Slug Produk & Pencatatan/Cleanup 301 Redirect di Admin Produk
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md` (Keputusan `2a`, `3a`), `.agents/prd/products.md`, `.agents/tech/admin-products-rfq.md`
- **File Terdampak (3 file):**
  1. `models/productModel.js`
  2. `services/productService.js`
  3. `services/productCrudService.js`
- **Langkah Bernomor:**
  1. Di `models/productModel.js`, tambahkan `async isSlugTaken(slug, excludeId = null)` dengan query `SELECT id FROM products WHERE slug = ?` (+ `AND id != ?` bila `excludeId` ada) `LIMIT 1`.
  2. Di `services/productService.js`, rapikan `createSlug` agar menghapus tanda hubung awal/akhir (`.replace(/^-+|-+$/g, '')`) sehingga input simbol saja (mis. `"---"`) menghasilkan `""`.
  3. Di `services/productCrudService.js`:
     - Impor `slugRedirectModel` dari `../models/slugRedirectModel.js`, daftarkan di `DEFAULT_DEPS`, dan pasang `NOOP_SLUG_REDIRECT_MODEL` di `useDeps` bila `deps.productModel` di-mock tanpa `deps.slugRedirectModel` (pola `NOOP_MEDIA_MODEL`).
     - Di `createAdminProduct`: hitung `candidateSlug = createSlug(body.name_id.trim())`; tolak `validation_error` jika slug kosong atau `await d.productModel.isSlugTaken(candidateSlug)` bernilai `true` **sebelum** `processAndSaveWebP` / `productModel.create`.
     - Di `updateAdminProduct`: cek `built.data.slug` non-kosong dan `await d.productModel.isSlugTaken(built.data.slug, id)` sebelum `processAndSaveWebP` / `productModel.update`. Setelah `productModel.update` sukses, bila `built.data.slug && product.slug && built.data.slug !== product.slug`, panggil `await d.slugRedirectModel.createRedirect('product', product.id, product.slug, built.data.slug)`.
     - Di `deleteAdminProduct`: jalankan `d.slugRedirectModel.deleteByEntity('product', id)` paralel dengan `d.productModel.delete(id)`.
     - Di `bulkDeleteAdminProducts`: jalankan `d.slugRedirectModel.deleteByEntityIds('product', targetIds)` paralel dengan `d.productModel.deleteMany(targetIds)`.
  4. Jaga `services/productCrudService.js` lulus strict ESLint (`max-lines <= 300`, `max-lines-per-function <= 40`, `max-depth <= 2`, `complexity <= 8`).
- **Kontrak Data Eksplisit:**
  - `productModel.isSlugTaken(slug: string, excludeId?: number|string|null) -> Promise<boolean>`.
  - Duplikat slug: `{ status: 'validation_error', error: 'Slug produk "<slug>" sudah digunakan oleh produk lain. Silakan ubah nama produk.' }`.
  - Redirect DB: `slug_redirects` (`entity_type = 'product'`, `entity_id = product.id`, `old_slug = product.slug`, `new_slug = built.data.slug`).
- **Referensi Pola:** `services/postService.js` (`validateSlugAvailability`, `finalizePostUpdate`, `deleteAdminPost`, `bulkDeleteAdminPosts`) dan `models/slugRedirectModel.js`.
- **Batasan Negatif:** Jangan mengubah `controllers/admin/productController.js`, jangan menambah migrasi DDL, dan jangan memodifikasi data DB.
- **Skill Relevan:** `debugging-and-error-recovery`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test --test-name-pattern="Product services" tests/test-t356-t360-admin-services.js`

---

### `[DONE]` `T-626` `[Tier: Argon Medium]` Resolver Publik HTTP 301 Redirect untuk Detail Produk (`/products/:slug`)
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md` (Keputusan `2a`), `.agents/prd/products.md`, `.agents/tech/products-detail.md`
- **File Terdampak (2-3 file):**
  1. `services/publicProductService.js`
  2. `controllers/public/productController.js`
  3. *(Opsional jika mendekati `max-lines: 300` di `publicProductService.js`)* `services/publicProductDetailHelper.js`
- **Langkah Bernomor:**
  1. Di `services/publicProductService.js`, impor `slugRedirectModel` dari `../models/slugRedirectModel.js`.
  2. Pada `getProductDetailData(slug, context = {}, deps = {})`, ketika `findPublishedProduct(slug, pModel)` mengembalikan `null`:
     - Jika `!(/^\d+$/.test(slug))`, cek `const redirect = await resolveRedirectModel(deps).findRedirect('product', slug)` (dengan fallback noop `async () => null` bila `deps.productModel` di-mock tanpa `deps.slugRedirectModel` agar unit test existing tetap bebas DB).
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

---

### `[DONE]` `T-627` `[Tier: Argon Medium]` Unit Test Regresi Tanpa DB untuk 5 Domain & Sinkronisasi Mock Eksisting
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md` (Keputusan `1a..5a`)
- **File Terdampak (4 file, plus pendaftaran ke `package.json` `test:unit` bila belum):**
  1. `tests/test-security-stability-slug-hardening.js` *(baru)*
  2. `tests/test-t356-t360-admin-services.js`
  3. `tests/test-security-hardening-batch2.js`
  4. `tests/test-admin-batch3-services.js`
- **Langkah Bernomor:**
  1. Tambahkan stub `isSlugTaken: async () => false` (beserta pemulihan di `finally` untuk stub model global) pada test existing yang memanggil `createAdminProduct`/`updateAdminProduct`/`createProductCategory`/`updateProductCategory`/`createPostCategory`/`updatePostCategory` di `tests/test-t356-t360-admin-services.js`, `tests/test-security-hardening-batch2.js` (`3b`), dan `tests/test-admin-batch3-services.js` (`7b`, `7c`).
  2. Buat `tests/test-security-stability-slug-hardening.js` (didaftarkan ke `"test:unit"` di `package.json`) mencakup 5 domain penuh tanpa DB:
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

---

### `[DONE]` `T-628` `[Tier: High]` QA Regresi Penuh, Verifikasi Tanpa MySQL, Responsive & i18n Audit (Pra-Close)
- **Proposal & Spek Terkait:** `changes/2026-12-18_security-stability-slug-hardening.md`, `.agents/WORKFLOW.md` Tahap 5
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
