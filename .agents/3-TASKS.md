# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 11 Task Open (`T-598` s/d `T-608`), 5 Task Done (`T-593`..`T-597`, Proposal: `changes/2026-12-16_security-hardening-and-legacy-cleanup.md`)
- **Total Task Selesai Terarsip:** 592 Task (`T-01` s/d `T-592`)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-609**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

### [DONE] `T-593` `[Tier: Hydrogen Medium]` Perbaiki Bug Double `decodeURIComponent` Flash Toast Admin (Tanpa Perubahan Spek)
- **File Terdampak (2):** `public/js/admin.js`, `tests/test-admin-toast-decode.js` (baru)
- **Dugaan Akar Masalah:** `URLSearchParams.prototype.get()` di `public/js/admin.js:636-637` sudah melakukan percent-decoding. Memanggil `decodeURIComponent(qSuccess)` (baris 640) dan `decodeURIComponent(qError)` (baris 648) melempar `URIError` saat pesan mengandung `%` literal (mis. `"Total bobot persentase wajib tepat 100%"` dari `services/settingService.js`).
- **Langkah Kerja:**
  1. Pada `public/js/admin.js:639-655`, ubah pemanggilan `adminToast('success', decodeURIComponent(qSuccess))` menjadi `adminToast('success', qSuccess)` dan `adminToast('error', decodeURIComponent(qError))` menjadi `adminToast('error', qError)`.
  2. Pertahankan logika `window.history.replaceState` untuk menghapus query `success`/`error` dari URL.
  3. Buat unit test `tests/test-admin-toast-decode.js` yang memverifikasi simulasi `URLSearchParams` dengan payload `?error=Total%20bobot%20wajib%20tepat%20100%25` dan `?success=Diskon%2050%25%20aktif` tidak melempar `URIError` dan meneruskan teks utuh (`"100%"`, `"50%"`) ke `adminToast`, sekaligus memastikan blok listener `public/js/admin.js:634-656` tidak memanggil `decodeURIComponent`.
- **Kontrak Data Eksplisit:** Input URL query `?error=Gagal%3A%20wajib%20tepat%20100%25` -> `urlParams.get('error')` = `'Gagal: wajib tepat 100%'` -> diteruskan langsung ke `adminToast('error', qError)` (`textContent`, bebas XSS).
- **Referensi Pola:** `public/js/admin.js` (`showAdminToast` / `adminToast` berbasis `textContent` & DOM API).
- **Batasan Negatif:** DILARANG mengubah `decodeURIComponent(data)` untuk atribut `data-*` modal About pada `public/js/admin.js:873,880,887`. DILARANG mengubah logika UI/CSS toast.
- **Skill Relevan (1):** `debugging-and-error-recovery`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-toast-decode.js`

### [DONE] `T-594` `[Tier: Argon Medium]` Aktifkan `generalLimiter` (`MemoryStore`) & Konfigurasi `TRUST_PROXY` Env
- **File Terdampak (3):** `middleware/rateLimiter.js`, `app.js`, `.env.example`
- **Langkah Kerja:**
  1. Buat helper ekspor `resolveTrustProxySetting(rawValue)` di `middleware/rateLimiter.js`: `'false'`/`'0'` -> `false`, integer valid `1..5` -> `Number(raw)`, kosong/undefined -> default `1`, nilai tak valid -> `logger.warn` dan fallback ke `1`. Terapkan di `app.js:35` via `app.set('trust proxy', resolveTrustProxySetting(process.env.TRUST_PROXY))`.
  2. Perbarui `generalLimiter` (dan ekspor factory `createGeneralLimiter(overrides)` untuk unit test) di `middleware/rateLimiter.js`: `windowMs: 60 * 1000`, `max: 120`, `standardHeaders: true`, `legacyHeaders: false`, `MemoryStore` default, `skip: () => process.env.NODE_ENV === 'test'`, serta `handler` HTTP `429` JSON `{ success: false, error: 'Terlalu banyak permintaan. Silakan coba beberapa saat lagi.' }` untuk XHR/JSON atau respons teks/HTML `429` aman untuk non-JSON.
  3. Di `app.js`, impor `generalLimiter` & `resolveTrustProxySetting` dari `./middleware/rateLimiter.js` dan pasang pada mount rute publik `app.use(['/en', '/'], generalLimiter, publicCacheMiddleware, verifyCsrfToken, publicRoutes);` (tepat setelah `express.static` public & `/tinymce`).
  4. Dokumentasikan `# TRUST_PROXY=1` (catatan: set `TRUST_PROXY=2` di produksi bila di belakang Cloudflare + cPanel) pada `.env.example`.
- **Kontrak Data Eksplisit:** Env var `TRUST_PROXY` (`0`/`false` atau integer `1..5`, default `1`, produksi Cloudflare + cPanel = `2`); `generalLimiter` = `120 req / 60_000 ms` per IP (`MemoryStore`), status `429`, header `RateLimit-*`, `skip` saat `NODE_ENV=test`.
- **Referensi Pola:** `middleware/rateLimiter.js` (`loginLimiter` & `leadLimiter`), `app.js:35,97-113,164`.
- **Batasan Negatif:** DILARANG memasang `generalLimiter` sebelum `express.static` atau pada `/admin/*`. DILARANG menambah Redis atau tabel store baru. DILARANG mengubah `helmet` CSP, `csrfMiddleware`, atau Homepage.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run test:security`

### [DONE] `T-595` `[Tier: Argon Medium]` Tambah `zod` & Buat Skema Validasi Terpusat (`common`, `auth/users`, `contact`)
- **File Terdampak (4):** `package.json` (+ `package-lock.json`), `validators/commonSchemas.js` (baru), `validators/authUserSchemas.js` (baru), `validators/contactSchemas.js` (baru)
- **Langkah Kerja:**
  1. Instal paket `zod` (`npm install zod`) sebagai dependency produksi dan pastikan lolos `npm audit --omit=dev --audit-level=high`.
  2. Buat `validators/commonSchemas.js` (`<= 150` baris, fungsi `<= 40` baris) mengekspor `MAX_PASSWORD_BYTES = 72`, `MIN_PASSWORD_LENGTH = 8`, `isWithinPasswordByteLimit(str)` (`Buffer.byteLength(str, 'utf8') <= 72`), `safeUrlSchema` & `safeOptionalUrlSchema` (izinkan `http://`, `https://`, path relatif tunggal `/`, `#`; tolak `javascript:`, `data:`, `vbscript:`, `//`, dan karakter kontrol `\0`, `\r`, `\n`), `safeMediaPathSchema`, serta `formatZodFirstError(zodError, fallbackMsg)`.
  3. Buat `validators/authUserSchemas.js` mengekspor `loginSchema`, `changePasswordSchema`, `createUserSchema`, `updateUserSchema` (`email <= 150`, `name <= 100`, `role` enum `['superadmin', 'admin', 'editor']`, `password >= 8` char & `<= 72` byte UTF-8).
  4. Buat `validators/contactSchemas.js` mengekspor `rfqSubmitSchema` sesuai batas `publicContactService.js` (`name`/`company`/`email`/`quantity <= 100`, `phone` regex 7-30 char, `message` 10-3000 char, `type` enum `['inquiry', 'partnership', 'general']`) dengan kode error i18n `contact.err_*` identik.
- **Kontrak Data Eksplisit:** `MAX_PASSWORD_BYTES = 72` dihitung via `Buffer.byteLength(password, 'utf8')`; return helper parse `{ success: true, data }` atau `{ success: false, error: '<pesan aman / key i18n>' }`.
- **Referensi Pola:** `utils/sanitizer.js` (`sanitizeSafePath`, `sanitizeSafeHref`), `services/publicContactService.js:17-24`.
- **Batasan Negatif:** DILARANG mengubah file service/controller pada task ini (integrasi dipisah ke `T-596`). DILARANG menambah dependensi lain selain `zod`.
- **Skill Relevan (2):** `security-and-hardening`, `api-and-interface-design`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm audit --omit=dev --audit-level=high`

### [DONE] `T-596` `[Tier: Argon Medium]` Integrasikan Skema `zod` ke `authService`, `userService`, & `publicContactService`
- **File Terdampak (3):** `services/authService.js`, `services/userService.js`, `services/publicContactService.js`
- **Langkah Kerja:**
  1. Di `services/authService.js`, hubungkan `validateLoginInput()` ke `loginSchema` dan `validatePasswordChangeInput()` ke `changePasswordSchema` dari `validators/authUserSchemas.js`, menjaga pesan error Bahasa Indonesia existing serta menolak password `> 72` byte UTF-8 (`'Kata sandi maksimal 72 byte.'`).
  2. Di `services/userService.js`, hubungkan `validateStoreInput()`, `resolveUpdateFields()`, dan `resolveUpdatePassword()` ke `createUserSchema` & `updateUserSchema` (batas 72 byte UTF-8, `name <= 100`, `email <= 150`, whitelist `role`).
  3. Di `services/publicContactService.js`, hubungkan `validateRfqPayload()` ke `rfqSubmitSchema` dari `validators/contactSchemas.js` sambil mempertahankan pengembalian key i18n exact (`contact.err_required_fields`, `contact.err_name_max`, `contact.err_company_max`, `contact.err_email_max`, `contact.err_quantity_max`, `contact.err_message_length`, `contact.err_email_format`, `contact.err_phone_format`).
  4. Pertahankan kepatuhan metrik ESLint strict (`<= 300` baris/berkas, `<= 40` baris/fungsi, `max-depth <= 2`, `complexity <= 8`).
- **Kontrak Data Eksplisit:** Return kompatibel mundur: `{ status: 'validation_error', statusCode: 400, error }` (auth), `{ status: 'validation_error', error }` (user), string key `contact.err_*` atau `null` (contact); login gagal kredensial tetap HTTP `401` + pesan generik anti-enumerasi.
- **Referensi Pola:** `services/authService.js:60-97`, `services/userService.js:37-74`, `services/publicContactService.js:163-183`.
- **Batasan Negatif:** DILARANG mengubah alur CSRF, Cloudflare Turnstile, brute-force lock SQL atomik, atau pencabutan sesi MySQL. DILARANG mengubah `BCRYPT_SALT_ROUNDS` pada task ini (dikerjakan di `T-604`).
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch2-services.js tests/test-admin-batch3-services.js tests/test-public-services.js`

### [DONE] `T-597` `[Tier: Argon Medium]` Skema `zod` & Integrasi Validasi Domain `settings` dan `posts`
- **File Terdampak (3):** `validators/contentSchemas.js` (baru), `services/settingService.js`, `services/postService.js`
- **Langkah Kerja:**
  1. Buat `validators/contentSchemas.js` mengekspor `settingsPayloadSchema` (memvalidasi field teks/email/telepon/URL medsos/Google Maps/footer/WA memakai `safeOptionalUrlSchema` dan batas panjang field) serta `postCreateSchema` & `postUpdateSchema` (`title_id` wajib maks 200 char, `title_en` opsional maks 200 char, `slug` regex/maks 200 char, `type` enum `['berita', 'pers', 'blog']`, `status` enum `['draft', 'published', 'scheduled']`, `image_url` opsional via `safeMediaPathSchema`).
  2. Di `services/settingService.js`, jalankan validasi `settingsPayloadSchema` pada awal pembaruan pengaturan dan lempar `SettingValidationError` bila melanggar skema (tetap pertahankan pesan validasi bisnis existing seperti bobot WA `100%` dan whitelist ikon kontak).
  3. Di `services/postService.js`, integrasikan `postCreateSchema` di `createAdminPost()` dan `postUpdateSchema` di `updateAdminPost()`, mengembalikan `validationFail(...)` saat tidak valid sambil mempertahankan validasi SEO (`validateEntitySeoFields`) dan `sanitizeArticleHtml()`.
- **Kontrak Data Eksplisit:** URL medsos (`social_*_url`) & URL eksternal wajib lolos `safeOptionalUrlSchema` (`http(s)://`, tolak `javascript:`, `data:`, `//`); error `settings` dilempar sebagai `SettingValidationError` (`isValidationError = true`); `posts` menolak enum invalid / `title_id > 200` dengan HTTP `400`.
- **Referensi Pola:** `services/settingService.js:47-90`, `services/postService.js:198-255`, `utils/entitySeoHelper.js`.
- **Batasan Negatif:** DILARANG mengubah struktur tabel `settings`/`posts`, kunci registry setting, atau aturan `sanitizeSafePath()` yang sudah lulus tes.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch3-services.js tests/test-t356-t360-admin-services.js`

### [DONE] `T-598` `[Tier: Argon Medium]` Skema `zod` & Integrasi Validasi Domain `products`
- **File Terdampak (3):** `validators/productSchemas.js` (baru), `services/productService.js`, `services/productCrudService.js`
- **Langkah Kerja:**
  1. Buat `validators/productSchemas.js` mengekspor `productWriteSchema` (mode `create` mewajibkan `name_id` 1..200 char; mode `update` opsional; `name_en <= 200`; `short_description_id`/`short_description_en <= 200`; `cta_text_id`/`cta_text_en <= 50`; `status` enum `['published', 'draft', 'archived']`; `category_id` integer positif opsional; `sort_order` integer aman; `image_url` via `safeMediaPathSchema`; `gallery_images` elemen integer positif atau URL/path aman bebas `javascript:`/`data:`/`//`).
  2. Di `services/productService.js`, perkuat `validateProductFields()` dan `normalizeStringGalleryEntry()` menggunakan `productWriteSchema` dan `safeUrlSchema` / `safeMediaPathSchema` sehingga URL `//evil.com`, `javascript:`, atau `data:` pada `gallery_images` pasti ditolak.
  3. Di `services/productCrudService.js`, pastikan `createAdminProduct()` dan `updateAdminProduct()` mengembalikan `{ status: 'validation_error', error }` bila validasi skema gagal tanpa membocorkan raw Zod/DB error.
- **Kontrak Data Eksplisit:** Batas sesuai `FR-27` (`short_description_* <= 200`, `cta_text_* <= 50`, `status` whitelist `['published', 'draft', 'archived']`, `gallery_images` bebas skema berbahaya); return `{ status: 'validation_error', error: '<pesan Bahasa Indonesia>' }` -> HTTP `400` / redirect error terkendali.
- **Referensi Pola:** `services/productService.js:77-103`, `services/productCrudService.js:141-230`.
- **Batasan Negatif:** DILARANG mengubah format JSON `size_table` maupun `variants` yang tersimpan di DB, dan DILARANG mengubah katalog publik `/products`.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch2-services.js tests/test-admin-batch3-services.js`

### [DONE] `T-599` `[Tier: Argon Medium]` Helper Error Terkendali (`utils/adminError.js`) & Sanitasi `err.message` (`uploadMiddleware`, `inquiry`, `media`)
- **File Terdampak (4):** `utils/adminError.js` (baru), `middleware/uploadMiddleware.js`, `controllers/admin/inquiryController.js`, `controllers/admin/mediaController.js`
- **Langkah Kerja:**
  1. Buat `utils/adminError.js` mengekspor `AppValidationError` (`isValidationError = true`, `statusCode = 400`), `isSafeClientError(err)` (mengenali `isValidationError === true`, `SettingValidationError`, `MulterError`), `resolveAdminErrorMessage(err, fallbackMessage, prefix = '')`, dan `resolveAdminErrorStatus(err)` (`400` vs `500`).
  2. Di `middleware/uploadMiddleware.js`, tandai seluruh `Error` validasi unggahan terkendali (SVG terlarang, format video/PDF/favicon tidak valid, magic bytes gagal) memakai `new AppValidationError(...)`.
  3. Di `controllers/admin/inquiryController.js`: ganti `err.message` mentah pada `updateStatus` (L137) dan `destroy` (L157) memakai `resolveAdminErrorMessage` (`'Gagal memperbarui status inquiry.'`, `'Gagal menghapus inquiry.'`).
  4. Di `controllers/admin/mediaController.js`: ganti `err.message` mentah pada `upload` (L70), `destroy` (L102), `apiList` (L113), `apiUpload` (L129), dan `apiCheckUsage` (L144, plus tambahkan `logger.error('mediaController.apiCheckUsage error:', err)`) memakai `resolveAdminErrorMessage` dan `resolveAdminErrorStatus`.
- **Kontrak Data Eksplisit:** JSON error sistem (`500`): `{ success: false, message: '<fallback generik>' }` (0 SQL/FS/stack); controlled validation error (`err.isValidationError === true`): HTTP `400` (JSON) atau redirect `?error=<pesan terkendali>`.
- **Referensi Pola:** `controllers/admin/settingController.js:29-34`, `middleware/errorHandler.js:52-71`.
- **Batasan Negatif:** DILARANG menghapus `cleanupTempFile(req.file)` pada blok `finally` di `mediaController.js`. DILARANG membungkam `logger.error`.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch2-services.js`

### [DONE] `T-600` `[Tier: Argon Medium]` Sanitasi `err.message` pada `banner`, `brand`, `about`, & `homeContent` Controller
- **File Terdampak (4):** `controllers/admin/bannerController.js`, `controllers/admin/brandController.js`, `controllers/admin/aboutController.js`, `controllers/admin/homeContentController.js`
- **Langkah Kerja:**
  1. Di `controllers/admin/bannerController.js`: ganti `err.message` mentah pada `store` (L83) dan `update` (L118) memakai `resolveAdminErrorMessage` (tetap `logger.error` penuh dan `finally { await cleanupTempFile(req.file); }`).
  2. Di `controllers/admin/brandController.js`: ganti `err.message` mentah pada `updateSectionTitle` (L66), `store` (L89), dan `toggleStatus` (L177) memakai `resolveAdminErrorMessage` & `resolveAdminErrorStatus`.
  3. Di `controllers/admin/aboutController.js`: ganti `err.message` mentah pada `handleTabMutation` (L46) dan `update` (L75) memakai `resolveAdminErrorMessage` & `resolveAdminErrorStatus`.
  4. Di `controllers/admin/homeContentController.js`: ganti `err.message` mentah pada `update` (L34) memakai `resolveAdminErrorMessage`.
- **Kontrak Data Eksplisit:** Seluruh blok `catch` mencatat detail error via `logger.error(...)` dan mengembalikan pesan aman lewat `resolveAdminErrorMessage(err, fallbackMsg)` (pesan `AppValidationError`/`SettingValidationError` tetap lolos, error DB/FS dimasking).
- **Referensi Pola:** `utils/adminError.js` (`T-599`), `controllers/admin/settingController.js:29-34`.
- **Batasan Negatif:** DILARANG mengubah berkas view/CSS/JS Homepage publik (`views/public/index.ejs`, `views/partials/home/*`, `public/js/home.js`). DILARANG mengubah logika bisnis service.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch2-services.js`

### [DONE] `T-601` `[Tier: Argon Medium]` Sanitasi `err.message` pada `post`, `product`, `postCategory`, & `productCategory` Controller
- **File Terdampak (4):** `controllers/admin/postController.js`, `controllers/admin/productController.js`, `controllers/admin/postCategoryController.js`, `controllers/admin/productCategoryController.js`
- **Langkah Kerja:**
  1. Di `controllers/admin/postController.js`: ganti `err.message` mentah pada `store` (L97), `update` (L130), dan `uploadEditorImage` (L174) memakai `resolveAdminErrorMessage` & `resolveAdminErrorStatus`.
  2. Di `controllers/admin/productController.js`: ganti `err.message` mentah pada `store` (L194) dan `update` (L229) memakai `resolveAdminErrorMessage`.
  3. Di `controllers/admin/postCategoryController.js`: ganti `err.message` mentah pada `store` (L71) memakai `resolveAdminErrorMessage` & `resolveAdminErrorStatus`.
  4. Di `controllers/admin/productCategoryController.js`: ganti `err.message` mentah pada `store` (L97) memakai `resolveAdminErrorMessage` & `resolveAdminErrorStatus`.
- **Kontrak Data Eksplisit:** Respons `uploadEditorImage` error mempertahankan key JSON `{ error: '<pesan aman>' }` sesuai kontrak TinyMCE; redirect `store`/`update` mempertahankan `?error=<encoded safe message>`.
- **Referensi Pola:** `utils/adminError.js`, `controllers/admin/postController.js:167-176`.
- **Batasan Negatif:** DILARANG mengubah format sukses TinyMCE `{ location }` atau alur `validation_error` (HTTP 400) dari service.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch3-services.js`

### [DONE] `T-602` `[Tier: Hydrogen Medium]` Hapus Berkas Legacy `lead*`, `initial_seed.js` (`seed:v1`), & Tambah Migrasi `030` Drop Tabel `leads`
- **File Terdampak (3 edit/baru + 5 hapus):**
  - Hapus: `controllers/admin/leadController.js`, `services/leadService.js`, `models/leadModel.js`, `views/admin/leads/index.ejs` (dan folder kosong `views/admin/leads/`), `database/seeds/initial_seed.js`
  - Edit: `package.json`, `eslint.config.js`
  - Baru: `database/migrations/030_drop_legacy_leads_table.sql`
- **Langkah Kerja:**
  1. Pastikan tidak ada impor aktif dari `routes/`, `app.js`, `controllers/`, `services/`, atau `models/` yang mengarah ke `leadController`, `leadService`, `leadModel`, atau `views/admin/leads`.
  2. Hapus 5 berkas legacy: `controllers/admin/leadController.js`, `services/leadService.js`, `models/leadModel.js`, `views/admin/leads/index.ejs`, dan `database/seeds/initial_seed.js`.
  3. Hapus script `"seed:v1"` dari `package.json:16`, serta hapus `'controllers/admin/leadController.js'` (L98) dan `'services/leadService.js'` (L119) dari daftar strict `eslint.config.js`.
  4. Buat migrasi baru idempoten `database/migrations/030_drop_legacy_leads_table.sql` berisi `DROP TABLE IF EXISTS leads;` (selaras pola `database/migrations/027_remove_capabilities_module.sql`).
- **Kontrak Data Eksplisit:** `030_drop_legacy_leads_table.sql` idempoten (`DROP TABLE IF EXISTS leads;`); alias rute `/admin/leads*` di `routes/adminRoutes.js:160-165` tetap menunjuk ke `inquiryController`, dan `POST /leads` di `routes/publicRoutes.js:90` tetap menunjuk ke `contactController.submit`.
- **Referensi Pola:** `database/migrations/027_remove_capabilities_module.sql`.
- **Batasan Negatif:** DILARANG mengubah berkas migrasi SQL historis (`001`..`029`), termasuk `001_create_initial_schema.sql` dan `003_upgrade_v2_schema.sql`. DILARANG menyentuh tabel `inquiries`.
- **Skill Relevan (1):** `deprecation-and-migration`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `npm run migrate`

### [DONE] `T-603` `[Tier: Hydrogen Medium]` Bersihkan 4 Berkas Test dari Referensi Legacy `lead*` & `views/admin/leads/index.ejs`
- **File Terdampak (4):** `tests/test-t356-t360-admin-services.js`, `tests/test-security-should-fix.js`, `tests/test-admin-dropdown-migration.js`, `tests/test-t283-hero-banners-leads-views-refactor-qa.js`
- **Langkah Kerja:**
  1. Di `tests/test-t356-t360-admin-services.js`: hapus impor `leadService.js` & `leadController.js` serta blok `describe('3. leadService & leadController (T-358)', ...)`, sambil mempertahankan seluruh blok test service admin lainnya.
  2. Di `tests/test-security-should-fix.js`: hapus impor `leadController.js` & `leadModel.js` serta sub-test khusus `leadController.exportCsv`, lalu pastikan test CSV neutralization pada `inquiryController` / `csvExporter` tetap aktif.
  3. Di `tests/test-admin-dropdown-migration.js`: hapus 2 entri array yang menunjuk ke `views/admin/leads/index.ejs` (L25-26).
  4. Di `tests/test-t283-hero-banners-leads-views-refactor-qa.js`: hapus blok lint & render `views/admin/leads/index.ejs`, pertahankan verifikasi `hero-banners`.
- **Kontrak Data Eksplisit:** 0 impor yang mengarah ke `leadController.js`, `leadService.js`, `leadModel.js`, atau `views/admin/leads/index.ejs` di seluruh direktori `tests/`.
- **Referensi Pola:** `tests/test-admin-batch2-services.js` (struktur `node:test`).
- **Batasan Negatif:** DILARANG menghapus test alias HTTP `/admin/leads` yang menguji `inquiryController` (`tests/test-admin-bulk-delete-3mod-http.js`, `tests/test-admin-crud.js`). DILARANG mengurangi cakupan test non-lead pada 4 berkas tersebut.
- **Skill Relevan (1):** `deprecation-and-migration`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-t356-t360-admin-services.js tests/test-security-should-fix.js`

### [DONE] `T-604` `[Tier: Argon Medium]` Samakan `ROLES`, Sentralisasi `BCRYPT_SALT_ROUNDS = 12` (+ Transparent Rehash), & Hardening `v2_seed.js`
- **File Terdampak (4):** `config/constants.js`, `database/seeds/v2_seed.js`, `services/authService.js`, `services/userService.js`
- **Langkah Kerja:**
  1. Di `config/constants.js`: hapus `LEAD_STATUS` & `LEAD_TYPE`; perbarui `ROLES = { SUPERADMIN: 'superadmin', ADMIN: 'admin', EDITOR: 'editor' }`; tambahkan `export const BCRYPT_SALT_ROUNDS = 12;` dan `export const ALLOWED_ROLES = Object.values(ROLES);`.
  2. Di `services/authService.js`: impor `BCRYPT_SALT_ROUNDS` dari `../config/constants.js`; perbarui `DUMMY_PASSWORD_HASH` menjadi hash bcrypt valid cost `12`; tambahkan **transparent rehash** di `authenticateAdmin()`: bila `isMatch === true` dan `hasher.getRounds(user.password_hash) < BCRYPT_SALT_ROUNDS`, hash ulang `input.password` dengan `BCRYPT_SALT_ROUNDS` (`12`) dan panggil `model.updatePassword(user.id, upgradedHash)` dalam `try/catch` aman (log warning bila gagal tanpa memblokir login sah).
  3. Di `services/userService.js`: impor `BCRYPT_SALT_ROUNDS` dan `ROLES` dari `../config/constants.js`.
  4. Di `database/seeds/v2_seed.js`: impor `BCRYPT_SALT_ROUNDS` dan `ROLES` dari `../../config/constants.js`; ekstrak `resolveSeedAdminPassword(env)` (tolak `NODE_ENV=production` tanpa `ADMIN_DEFAULT_PASSWORD` dengan error + exit non-zero; fallback dev/test tetap ada) dan `resolveDefaultUsersToSeed(existingUserCount, env)` (di produksi: skip jika `existingUserCount > 0`, atau hanya seed 1 superadmin awal jika `0`, tanpa menghidupkan ulang `staff.admin`/`editor`; di non-production tetap 3 akun default); lindungi eksekusi CLI dengan guard `isMainModule` agar dapat diimpor unit test.
- **Kontrak Data Eksplisit:** `ROLES = { SUPERADMIN: 'superadmin', ADMIN: 'admin', EDITOR: 'editor' }`, `BCRYPT_SALT_ROUNDS = 12`, `bcrypt.getRounds(DUMMY_PASSWORD_HASH) === 12`; login sukses ber-hash cost `< 12` memicu 1x `updatePassword` cost `12`; `v2_seed.js` di produksi tanpa `ADMIN_DEFAULT_PASSWORD` -> exit code `1`.
- **Referensi Pola:** `config/secrets.js` (`validateProductionSecrets`), `services/authService.js:10-15,158-168`.
- **Batasan Negatif:** DILARANG mengubah `database/seeds/snapshot.json`, mengekspor tabel `users`/`inquiries`/`sessions`, atau mengubah berkas migrasi SQL historis.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run test:seed`
  - `node --test tests/test-admin-batch2-services.js tests/test-admin-batch3-services.js`

### [DONE] `T-605` `[Tier: Hydrogen Medium]` Defense-in-Depth: Sanitasi Baca HTML Artikel & `rel="noopener noreferrer"` pada View Inquiries
- **File Terdampak (4):** `services/publicPostService.js`, `views/public/news-detail.ejs`, `views/admin/inquiries/partials/table-rows.ejs`, `views/admin/inquiries/detail.ejs`
- **Langkah Kerja:**
  1. Di `services/publicPostService.js`: impor `sanitizeArticleHtml` dari `../utils/sanitizer.js`, buat helper `prepareSafeArticleHtml(rawContent)` yang membungkus teks polos non-HTML menjadi `<p>...</p>` lalu mensanitasinya melalui `sanitizeArticleHtml()`.
  2. Dalam `getPostDetailData()`, terapkan `prepareSafeArticleHtml()` pada `post.content_id` dan `post.content_en` (pada salinan objek `safePost`) serta sertakan `renderedArticleHtml` sesuai `context.currentLang` di `viewData`.
  3. Di `views/public/news-detail.ejs:110-127`, sederhanakan blok `.nwd-prose` agar langsung merender `renderedArticleHtml` (dengan fallback aman bila template dirender langsung oleh unit test) tanpa manipulasi HTML mentah di EJS.
  4. Tambahkan `rel="noopener noreferrer"` pada tautan `target="_blank"` di `views/admin/inquiries/partials/table-rows.ejs:26` dan `views/admin/inquiries/detail.ejs:73`.
- **Kontrak Data Eksplisit:** `getPostDetailData()` selalu menghilangkan `<script>`, `<iframe>`, `onerror=`, `javascript:` dari `viewData.post.content_id`, `viewData.post.content_en`, dan `viewData.renderedArticleHtml`; kedua tautan `target="_blank"` inquiry wajib memiliki `rel="noopener noreferrer"`.
- **Referensi Pola:** `services/publicProductDetailHelper.js:55-66` (`buildProductSpecPayload`).
- **Batasan Negatif:** DILARANG mengubah layout editorial `.nwd-prose`, skema JSON-LD `Article`, atau SweetAlert2 toast pada `news-detail.ejs`. DILARANG menambah inline style/handler.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `node --test tests/test-public-services.js`

### [DONE] `T-606` `[Tier: Hydrogen Medium]` Tambah `rel="noopener noreferrer"` pada 4 View Admin `target="_blank"` Lainnya
- **File Terdampak (4):** `views/admin/about/index.ejs`, `views/admin/contact/index.ejs`, `views/admin/hero-banners/index.ejs`, `views/admin/home-content/index.ejs`
- **Langkah Kerja:**
  1. Tambahkan atribut `rel="noopener noreferrer"` pada `<a href="/about" target="_blank" ...>` di `views/admin/about/index.ejs:9`.
  2. Tambahkan atribut `rel="noopener noreferrer"` pada `<a href="/contact" target="_blank" ...>` di `views/admin/contact/index.ejs:9`.
  3. Tambahkan atribut `rel="noopener noreferrer"` pada `<a href="<%= cfg.route %>" target="_blank" ...>` di `views/admin/hero-banners/index.ejs:45`.
  4. Tambahkan atribut `rel="noopener noreferrer"` pada `<a href="/" target="_blank" ...>` di `views/admin/home-content/index.ejs:9`.
- **Kontrak Data Eksplisit:** 0 elemen `<a ... target="_blank">` di seluruh `views/admin/**/*.ejs` yang tidak memiliki `rel="noopener noreferrer"`.
- **Referensi Pola:** `views/public/news-detail.ejs:134,139,144` (`target="_blank" rel="noopener noreferrer"`).
- **Batasan Negatif:** DILARANG mengubah class tombol `.adm-btn`, `href`, `aria-label`, atau markup lain pada 4 berkas tersebut.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint:views`

### [OPEN] `T-607` `[Tier: Argon Medium]` Unit & Integration Test Security Hardening Terpadu
- **File Terdampak (3):** `tests/test-security-hardening-batch2.js` (baru), `tests/test-public-services.js`, `tests/test-seed-snapshot.js`
- **Langkah Kerja:**
  1. Buat `tests/test-security-hardening-batch2.js` (`node:test` & `node:assert/strict`) yang memverifikasi:
     - `resolveTrustProxySetting` (`'1'`, `'2'`, `'false'`, `'0'`, nilai invalid -> fallback `1`) dan `createGeneralLimiter` / `generalLimiter` (HTTP `429` saat melampaui batas, skip saat `NODE_ENV=test`).
     - Skema `zod` (`authUserSchemas`, `contactSchemas`, `contentSchemas`, `productSchemas`): tolak password `> 72` byte UTF-8 (termasuk multi-byte), tolak `javascript:`/`data:`/`//evil.com`, terima `https://`, `/products`, `#section`.
     - `utils/adminError.js` + simulasi `catch` 10 controller admin: error DB mentah dimasking ke pesan generik aman, sedangkan `SettingValidationError` (`"wajib tepat 100%"`) & `AppValidationError` tetap diteruskan.
     - `BCRYPT_SALT_ROUNDS === 12`, `ROLES` (`superadmin`, `admin`, `editor`), `bcrypt.getRounds(DUMMY_PASSWORD_HASH) === 12`, serta transparent rehash cost `10` -> `12` pada login sukses (dan tidak merehash bila sudah cost `12`).
     - Guard `v2_seed.js`: tolak `NODE_ENV=production` tanpa `ADMIN_DEFAULT_PASSWORD`, skip user bila `existingUserCount > 0` di produksi, hanya 1 superadmin bila `0` di produksi, dan 3 akun di dev/test.
     - Keberadaan `database/migrations/030_drop_legacy_leads_table.sql`, ketiadaan berkas legacy `lead*`/`initial_seed.js`, serta 0 `<a target="_blank">` tanpa `rel="noopener noreferrer"` di seluruh `views/admin/**/*.ejs`.
  2. Tambahkan kasus uji di `tests/test-public-services.js` yang memastikan `getPostDetailData()` menyaring `<script>alert(1)</script>` dan `<img src=x onerror=alert(1)>` pada `content_id`/`content_en`.
  3. Verifikasi `tests/test-seed-snapshot.js` tetap lulus tanpa error.
- **Kontrak Data Eksplisit:** Seluruh test deterministik, tanpa jaringan eksternal, dan menutup resource/pool agar tidak menggantung.
- **Referensi Pola:** `tests/test-security-hardening-admin.js`, `tests/test-public-services.js`.
- **Batasan Negatif:** DILARANG mengubah data CMS produksi di DB lokal saat menjalankan unit test.
- **Skill Relevan (2):** `test-driven-development`, `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-security-hardening-batch2.js tests/test-public-services.js tests/test-seed-snapshot.js tests/test-admin-toast-decode.js`

### [OPEN] `T-608` `[Tier: Argon Medium]` QA Regresi Penuh (Lint, Suite Test, & Playwright 320px-1440px ID/EN)
- **File Terdampak (2):** `tests/e2e/security-hardening-regression.spec.js` (baru), `package.json` (daftarkan `tests/test-security-hardening-batch2.js` & `tests/test-admin-toast-decode.js` pada script `test`)
- **Langkah Kerja:**
  1. Buat `tests/e2e/security-hardening-regression.spec.js` yang memverifikasi via Playwright pada viewport `320px`, `768px`, dan `1440px` untuk ID (`/`, `/products?search=plastik`, `/news`, `/news/:slug`, `/contact`) dan EN (`/en`, `/en/products?search=plastic`, `/en/news`, `/en/contact`) serta admin (`/admin/login`, `/admin/inquiries`, `/admin/settings`): 0 console error, 0 uncaught pageerror (termasuk toast `?error=Total%20bobot%20wajib%20tepat%20100%25`), CSRF & Turnstile utuh, `/news/:slug` aman, tautan `target="_blank"` admin memiliki `rel="noopener noreferrer"`, 0 horizontal overflow di 320px, dan Homepage publik tetap utuh.
  2. Jalankan seluruh gerbang kualitas proyek: `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, `npm audit --omit=dev --audit-level=high`, `npm test`, dan Playwright suite terkait.
- **Kontrak Data Eksplisit:** Seluruh gerbang lint dan test keluar dengan exit code `0`, 0 console error, 0 horizontal overflow (`scrollWidth <= clientWidth` pada 320px-1440px).
- **Referensi Pola:** `tests/e2e/admin-security-hardening.spec.js`.
- **Batasan Negatif:** DILARANG mengubah kode aplikasi produksi di task QA ini kecuali memperbaiki skrip test itu sendiri.
- **Skill Relevan (1):** `browser-testing-with-devtools`.
- **Verifikasi Deterministik:**
  - `npm run lint && npm run lint:views && npm run lint:i18n && npm run test:seed`
  - `npm test`
  - `npx playwright test tests/e2e/security-hardening-regression.spec.js`
