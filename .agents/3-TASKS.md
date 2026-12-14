# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 8 Task Open (`T-567` s/d `T-574` - Hardening Keamanan Admin)
- **Total Task Selesai Terarsip:** 566 Task (`T-01` s/d `T-566`)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-575**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.
- **Proposal Sumber:** [changes/2026-12-14_security-hardening-auth-path-xss-htaccess.md](../changes/2026-12-14_security-hardening-auth-path-xss-htaccess.md) (Keputusan terkunci: `1b, 2a, 3a, 4a, 5a`).

---

## Task Aktif / Terbuka (Open Tasks)

### [x] `T-567` `[DONE]` `[Tier: Argon Medium]` - Dependensi Sesi MySQL, Migrasi `sessions`, & Konfigurasi Store/Model Sesi
- **Dugaan / Hasil Verifikasi Akar Masalah:** Aplikasi belum memiliki session store server-side (`express-session` dan `express-mysql-session` belum terpasang di `package.json`, belum ada tabel `sessions` di `database/migrations/`), sehingga status sesi admin tidak dapat dicabut di server.
- **File Terdampak (4 file):**
  1. `package.json` *(serta `package-lock.json` otomatis dari `npm install express-session express-mysql-session`)*
  2. `database/migrations/029_create_sessions_table.sql` *(baru)*
  3. `config/session.js` *(baru)*
  4. `models/sessionModel.js` *(baru)*
- **Langkah Kerja:**
  1. Pasang paket produksi `express-session` dan `express-mysql-session` via `npm install express-session express-mysql-session`.
  2. Buat migrasi idempoten `database/migrations/029_create_sessions_table.sql` dengan `CREATE TABLE IF NOT EXISTS sessions` berisi kolom `session_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY`, `expires INT(11) UNSIGNED NOT NULL`, `data MEDIUMTEXT COLLATE utf8mb4_bin`, `user_id INT NULL`, serta indeks `idx_sessions_user_id (user_id)` dan `idx_sessions_expires (expires)`.
  3. Buat `config/session.js` yang menginisialisasi `MySQLStore` menggunakan `pool` dari `config/database.js` (`createDatabaseTable: false`, `clearExpired: process.env.NODE_ENV !== 'test'`, `checkExpirationInterval: 15 * 60 * 1000`, `expiration: 60 * 60 * 1000`), mengekspor `sessionStore`, `sessionMiddleware` (`express-session` dengan `name: APP_CONFIG.SESSION_COOKIE_NAME`, `secret: process.env.SESSION_SECRET || getCookieSecret()`, `resave: false`, `saveUninitialized: false`, `proxy: true`, cookie `{ path: '/', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 60 * 60 * 1000 }`), `buildSessionClearCookieOptions(env)`, serta `closeSessionStore()`.
  4. Buat `models/sessionModel.js` dengan fungsi `bindSessionUser(sessionId, userId)` (`UPDATE sessions SET user_id = ? WHERE session_id = ?`), `deleteBySessionId(sessionId)`, `deleteByUserId(userId, excludeSessionId = null)` (menghapus baris yang cocok `user_id = ?` atau `JSON_VALID(data) AND JSON_EXTRACT(data, '$.userId') = ?`, mengecualikan `session_id <> ?` bila `excludeSessionId` diberikan), dan `countByUserId(userId)`.
- **Kontrak Data Eksplisit:**
  - Tabel `sessions`: `session_id`, `expires`, `data`, `user_id`.
  - Cookie sesi: nama `euodoo_session`, `Path=/`, `HttpOnly`, `SameSite=Lax`, `Secure` (saat `NODE_ENV=production`), `Max-Age=3600`.
  - Cookie clear options: `{ path: '/', httpOnly: true, sameSite: 'lax', secure: env.NODE_ENV === 'production' }` (tanpa `maxAge`).
- **Referensi Pola:** `config/database.js` (`pool`, `execute`, `query`), `config/secrets.js` (`getCookieSecret`), `database/migrations/028_add_seo_keywords_to_products_posts.sql`.
- **Batasan Negatif:** Jangan menghapus `jsonwebtoken` dari `package.json` atau mengubah `validateProductionSecrets()` di `config/secrets.js`; jangan menyentuh `app.js`, `middleware/authMiddleware.js`, atau mengekspor `sessions`/`users` ke `snapshot.json`.
- **Skill Relevan:** `security-and-hardening`, `incremental-implementation`.
- **Verifikasi Deterministik:** `npm run migrate && npm run lint && npm run test:seed`

---

### [x] `T-568` `[DONE]` `[Tier: Argon Medium]` - Pemasangan `sessionMiddleware` di `/admin` & Revokasi Sesi pada `authService` dan `userService`
- **Dugaan / Hasil Verifikasi Akar Masalah:** `app.js` (baris 125) memasang `optionalAuth` global berbasis JWT tanpa `express-session`; `services/authService.js` menerbitkan JWT stateless dan tidak mencabut sesi saat ganti password; `services/userService.js` memperbarui `role`/`password`/`email` dan menghapus user tanpa membersihkan baris sesi `user_id` di MySQL.
- **File Terdampak (3 file):**
  1. `app.js`
  2. `services/authService.js`
  3. `services/userService.js`
- **Langkah Kerja:**
  1. Di `app.js`: pasang `sessionMiddleware` dari `config/session.js` khusus pada rute `/admin` (tepat setelah middleware header noindex/no-cache `/admin` dan sebelum `adminRoutes`), serta pindahkan `optionalAuth` ke dalam prefix `/admin` agar halaman publik/homepage tidak menyentuh tabel `sessions` maupun menerbitkan `Set-Cookie`. Pastikan `res.locals.user = req.user || null` tetap aman pada rute publik.
  2. Di `services/authService.js`: sesuaikan `authenticateAdmin()` agar mengembalikan `{ status: 'ok', user }` (tanpa menerbitkan JWT untuk sesi cookie); ekspor ulang `buildSessionClearCookieOptions` dari `config/session.js` serta tambahkan helper `revokeUserSessions(userId, excludeSessionId, deps)` yang memanggil `sessionModel.deleteByUserId()`; pertahankan validasi brute-force, reset lock kedaluwarsa, dan validasi kata sandi pada `changeAdminPassword()` sambil mengembalikan `{ status: 'ok', userId: user.id, email: user.email, message }`.
  3. Di `services/userService.js`: suntikkan `sessionModel` melalui `deps` (default `models/sessionModel.js`). Pada `updateUser(rawId, rawBody, deps)`, deteksi perubahan `role`, `email`, atau adanya `new_password`; bila berubah, panggil `await sessions.deleteByUserId(id, deps.excludeSessionId || null)` dan kembalikan `{ status: 'ok', message, sessionRevoked: true, roleChanged: fields.role !== user.role }`. Pada `deleteUser()`, hapus baris sesi akun target via `await sessions.deleteByUserId(id)`.
- **Kontrak Data Eksplisit:**
  - Mount `app.js`: `/admin` -> noindex/no-cache -> `sessionMiddleware` -> `optionalAuth` -> `adminRoutes` (`csrfProtection` tetap utuh).
  - `authenticateAdmin` sukses: `{ status: 'ok', user }`.
  - `changeAdminPassword` sukses: `{ status: 'ok', userId, email, message }`.
  - `userService.updateUser` saat data sensitif berubah: memanggil `sessionModel.deleteByUserId(id, excludeSessionId)` dan mengembalikan `{ status: 'ok', message, sessionRevoked: true, roleChanged }`.
- **Referensi Pola:** `services/authService.js` (pola dependency injection `deps`), `app.js` (baris 114-127).
- **Batasan Negatif:** Jangan mengubah `middleware/csrfMiddleware.js`, `middleware/roleMiddleware.js`, `middleware/rateLimiter.js`, rute publik, atau `views/`.
- **Skill Relevan:** `security-and-hardening`, `incremental-implementation`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-admin-batch3-services.js`

---

### [x] `T-569` `[DONE]` `[Tier: Argon Medium]` - Verifikasi Sesi MySQL pada `authMiddleware`, `authController`, & `userController`
- **Dugaan / Hasil Verifikasi Akar Masalah:** `middleware/authMiddleware.js` (baris 20, 26, 46, 52) memanggil `jwt.verify()` stateless dan `res.clearCookie(name)` tanpa opsi cookie seragam; `controllers/admin/authController.js` (`login`, `logout`, `changePassword`) belum memakai `req.session.regenerate`, `req.session.destroy`, maupun pencabutan sesi perangkat lain saat ganti password.
- **File Terdampak (3 file):**
  1. `middleware/authMiddleware.js`
  2. `controllers/admin/authController.js`
  3. `controllers/admin/userController.js`
- **Langkah Kerja:**
  1. Di `middleware/authMiddleware.js`: ubah `requireAuth` dan `optionalAuth` menjadi `async` yang membaca `const userId = req.session?.userId`. Bila ada `userId`, muat user terkini via `userModel.findById(userId)`. Jika tidak ditemukan (akun terhapus), hancurkan sesi (`req.session.destroy`), panggil `res.clearCookie(APP_CONFIG.SESSION_COOKIE_NAME, buildSessionClearCookieOptions())`, lalu kembalikan `401` JSON (XHR/JSON) atau `302 /admin/login` (HTML pada `requireAuth`). Jika valid, pasang `{ id: user.id, email: user.email, name: user.name || user.full_name, role: user.role }` ke `req.user` dan `res.locals.user`.
  2. Di `controllers/admin/authController.js`:
     - `login`: setelah `authenticateAdmin` mengembalikan `status: 'ok'`, jalankan Promise wrapper `req.session.regenerate()`, set `req.session.userId = result.user.id`, jalankan `req.session.save()`, panggil `await sessionModel.bindSessionUser(req.sessionID, result.user.id)`, lalu redirect `/admin/dashboard`.
     - `logout`: jalankan `req.session.destroy()` (aman bila sesi sudah hilang), panggil `res.clearCookie(APP_CONFIG.SESSION_COOKIE_NAME, buildSessionClearCookieOptions())`, lalu redirect `/admin/login`.
     - `changePassword` (Keputusan `2a`): setelah `changeAdminPassword` sukses, jalankan `req.session.regenerate()`, set `req.session.userId = result.userId`, jalankan `req.session.save()`, panggil `await sessionModel.bindSessionUser(req.sessionID, result.userId)`, lalu panggil `await revokeUserSessions(result.userId, req.sessionID)` agar seluruh sesi perangkat lain langsung dicabut sementara browser aktif tetap login dan merender pesan sukses.
  3. Di `controllers/admin/userController.js` (`update`): bila Superadmin memperbarui akunnya sendiri (`Number(req.params.id) === Number(req.user?.id)`), teruskan `excludeSessionId: req.sessionID` hanya jika `role` tidak diturunkan; bila `role` diturunkan, cabut seluruh sesi termasuk sesi aktif.
- **Kontrak Data Eksplisit:**
  - Sesi tidak valid/hilang di `requireAuth`: HTTP `401` `{ success: false, error: 'Sesi kedaluwarsa. Silakan login kembali.' }` (XHR/JSON) atau HTTP `302 Location: /admin/login` (HTML).
  - Header `Set-Cookie` clear: `euodoo_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax` (+ `Secure` pada produksi).
  - `req.session` payload: `{ userId: number }` (profil/role selalu dibaca segar dari DB).
- **Referensi Pola:** `middleware/authMiddleware.js` (branch XHR/JSON vs HTML), `controllers/admin/authController.js`.
- **Batasan Negatif:** Jangan mengubah kontrak view `views/admin/login.ejs`, `views/admin/change-password.ejs`, atau `roleMiddleware.js`.
- **Skill Relevan:** `security-and-hardening`.
- **Verifikasi Deterministik:** `npm run lint && npm run test:security && npm run test:admin-http`

---

### [x] `T-570` `[DONE]` `[Tier: Argon Medium]` - Hardening Anti-Path Traversal Delete di Storage, Post & Product Service
- **Dugaan / Hasil Verifikasi Akar Masalah:** `config/storage.js` (`LocalStorageDriver.delete`, baris 61-76) memakai `path.join(rootDir, 'public', cleanPath)` tanpa cek batas `this.baseUploadDir + path.sep`; `services/postService.js` (baris 81, 89, 138, 234, 262) dan `services/productCrudService.js` (baris 124, 160, 164, 202, 226) menerima `body.image_url` mentah tanpa `sanitizeSafePath()` serta memanggil `storage.delete()` langsung (update, single delete, bulk delete).
- **File Terdampak (3 file):**
  1. `config/storage.js`
  2. `services/postService.js`
  3. `services/productCrudService.js`
- **Langkah Kerja:**
  1. Di `config/storage.js` (`LocalStorageDriver.delete`): tolak nilai non-string, string kosong, null byte (`\0`), atau mengandung `..`; hitung `const resolvedBase = path.resolve(this.baseUploadDir)` dan `const fullPath = path.resolve(rootDir, 'public', cleanPath)`; bila `!fullPath.startsWith(resolvedBase + path.sep)`, catat `logger.warn(...)` dan kembalikan `false` tanpa memanggil `fs.promises.unlink`.
  2. Di `services/postService.js`: impor `sanitizeSafePath` (`../utils/sanitizer.js`) dan `deleteOrphanUploadFile` (`./bannerService.js`, masukkan juga ke `DEFAULT_DEPS`). Pada create & update, bila `!file` dan `body.image_url` non-kosong gagal `sanitizeSafePath()`, tolak tegas (Keputusan `3a`) dengan `validationFail(d.postCategoryModel, 'Path gambar tidak valid. Gunakan berkas dari Media Library atau unggah gambar baru.', ...)` -> HTTP `400`.
  3. Ganti seluruh panggilan `d.storage.delete(...)` di `finalizePostUpdate`, `deleteAdminPost`, dan `bulkDeleteAdminPosts` menjadi `d.deleteOrphanUploadFile(oldUrl, { storage: d.storage, mediaModel: d.mediaModel })` (pada update, hapus gambar lama hanya jika gambar berubah dan berstatus orphan).
  4. Terapkan pola identik di `services/productCrudService.js`: tolak tegas (Keputusan `3a`) `{ status: 'validation_error', error: 'Path gambar produk tidak valid. Gunakan berkas dari Media Library atau unggah gambar baru.' }` bila `!file` dan `body.image_url` non-kosong gagal `sanitizeSafePath()` pada create/update; ganti seluruh panggilan `storage.delete()` pada `cleanupReplacedImage`, `deleteAdminProduct`, dan `bulkDeleteAdminProducts` dengan `d.deleteOrphanUploadFile(...)`.
- **Kontrak Data Eksplisit:**
  - `LocalStorageDriver.delete(fileUrl) -> Promise<boolean>`: `false` untuk path di luar `public/uploads/`.
  - `image_url` valid: kosong/`null` atau lolos `sanitizeSafePath()` (`^(\/uploads\/|\/images\/)[a-zA-Z0-9_.\-/]+$` tanpa `..`, maks 500 char).
  - `image_url` invalid: `{ status: 'validation_error', error: string }` (HTTP `400` di `postController` & `productController.store`, redirect error di `productController.update`).
- **Referensi Pola:** `services/bannerService.js` (`deleteOrphanUploadFile`, `isLocalUploadPath`), `utils/sanitizer.js` (`sanitizeSafePath`).
- **Batasan Negatif:** Jangan memodifikasi `services/bannerService.js`, logika force-delete `services/mediaService.js`, atau skema database.
- **Skill Relevan:** `security-and-hardening`.
- **Verifikasi Deterministik:** `npm run lint && npm run test:storage && node --test tests/test-admin-batch3-services.js tests/test-admin-bulk-delete-services.js tests/test-admin-bulk-delete-3mod-services.js`

---

### [x] `T-571` `[DONE]` `[Tier: Argon Medium]` - Hardening Anti-Path Traversal Baca Favicon & Validasi Logo Settings
- **Dugaan / Hasil Verifikasi Akar Masalah:** `middleware/uploadMiddleware.js` (`readFaviconSourceBuffer`, baris 231-243) menerima path absolut/`../` dan memiliki fallback `altPath = path.join(process.cwd(), cleanPath)` ke root proyek; `services/settingMediaService.js` menyimpan `site_logo_header`, `site_logo_footer` (baris 20), dan `site_favicon` (baris 54) tanpa `sanitizeSafePath()`, serta menulis `updates.site_favicon = source` di blok `catch` (baris 79) saat Sharp/reader gagal.
- **File Terdampak (2 file):**
  1. `middleware/uploadMiddleware.js`
  2. `services/settingMediaService.js`
- **Langkah Kerja:**
  1. Perbarui `readFaviconSourceBuffer(source)` di `middleware/uploadMiddleware.js`: bila `source` bertipe string, validasi memakai `sanitizeSafePath(source, '')` untuk menolak path absolut OS, `..`, null byte, dan prefix di luar `/uploads/` atau `/images/`.
  2. Selesaikan jalur fisik melalui `const publicDir = path.resolve(process.cwd(), 'public')`, `const uploadsDir = path.resolve(publicDir, 'uploads')`, `const imagesDir = path.resolve(publicDir, 'images')`, dan `const resolvedPath = path.resolve(publicDir, safeUrl.slice(1))`. Izinkan baca HANYA jika `resolvedPath.startsWith(uploadsDir + path.sep) || resolvedPath.startsWith(imagesDir + path.sep)`. Hapus total fallback `altPath` root proyek dan lempar `new Error('Sumber berkas favicon tidak valid atau tidak ditemukan.')` tanpa menyertakan path disk server.
  3. Di `services/settingMediaService.js`: impor `sanitizeSafePath` (`../utils/sanitizer.js`) dan `SettingValidationError` (`./settingFooterService.js`). Pada `applyLogoUpdates()` (`site_logo_header`, `site_logo_footer`) dan `resolveFaviconInput()` (`site_favicon`), izinkan string kosong (mengosongkan logo/memicu fallback favicon), dan lempar `SettingValidationError` (Keputusan `3a`) bila nilai non-kosong gagal `sanitizeSafePath()`.
  4. Hapus baris `if (typeof source === 'string') updates.site_favicon = source;` di blok `catch` `applyFaviconUpdates()` agar kegagalan Sharp/reader tidak pernah menyimpan path mentah ke DB.
- **Kontrak Data Eksplisit:**
  - Direktori baca sah `readFaviconSourceBuffer`: hanya `public/uploads/**` dan `public/images/**` (atau `Buffer` unggahan Multer).
  - Input non-kosong invalid pada `site_logo_header`/`site_logo_footer`/`site_favicon`: melempar `SettingValidationError` -> ditangani `settingController.update` tanpa `model.updateMany()`.
  - Kegagalan Sharp: `updates.site_favicon` tidak diisi nilai mentah `source`.
- **Referensi Pola:** `services/settingService.js` (`SettingValidationError`), `utils/sanitizer.js` (`sanitizeSafePath`).
- **Batasan Negatif:** Jangan mengubah dimensi favicon `[16, 32, 180, 192, 512]`, `syncRootFavicon`, atau view `views/admin/settings/partials/visual-identity-card.ejs`.
- **Skill Relevan:** `security-and-hardening`.
- **Verifikasi Deterministik:** `npm run lint && node --test tests/test-admin-batch3-services.js tests/test-security-audit-fixes.js`

---

### [x] `T-572` `[DONE]` `[Tier: Hydrogen Medium]` - Hardening `.htaccess` cPanel & Verifikasi Deploy Workflow
- **Dugaan / Hasil Verifikasi Akar Masalah:** `.htaccess` (baris 14-17) menyajikan berkas/direktori disk secara langsung via `RewriteCond %{REQUEST_FILENAME} -f [OR] -d` -> `RewriteRule ^ - [L]` sementara `.github/workflows/deploy.yml` men-deploy seluruh repo ke `$HOME/staging.euodoo.co.id`, membuka risiko paparan langsung `.env`, `.git/`, `package.json`, `database/seeds/snapshot.json`, `config/`, dan kode backend.
- **File Terdampak (2 file):**
  1. `.htaccess`
  2. `.github/workflows/deploy.yml` *(hanya verifikasi/penyelarasan bila perlu menjaga urutan blok CloudLinux Passenger terhadap aturan blokir)*
- **Langkah Kerja:**
  1. Tambahkan `Options -Indexes` di bagian paling atas `.htaccess` (Keputusan `4a`).
  2. Di dalam `<IfModule mod_rewrite.c>` **sebelum** redirect HTTPS dan sebelum `RewriteCond %{REQUEST_FILENAME} -f [OR] -d`:
     - Izinkan eksplisit jalur AutoSSL: `RewriteRule ^\.well-known/acme-challenge/ - [L]`.
     - Blokir seluruh dotfile/dotdir lainnya (`RewriteCond %{REQUEST_URI} !^/\.well-known/acme-challenge/` diikuti `RewriteRule (^|/)\. - [R=404,L]`).
     - Blokir seluruh direktori backend/non-publik (`RewriteRule ^(config|controllers|database|locales|logs|middleware|models|node_modules|routes|scripts|services|tests|tmp|utils|views|changes|Design|scratch)(/|$) - [R=404,L,NC]`).
     - Blokir seluruh berkas sensitif di root & ekstensi backend (`RewriteRule ^(app\.js|server\.js|package(-lock)?\.json|eslint\.config\.js|AGENTS\.md|README\.md|.*\.(sql|env|log|bak|yml|yaml|md))$ - [R=404,L,NC]`).
  3. Pertahankan Force HTTPS, penyajian aset statis publik (`/uploads/`, `/css/`, `/js/`, `/images/`, `/videos/`, `/vendor/`, `/tinymce/`, `/favicon.ico`), `mod_expires`, `mod_headers`, dan `mod_deflate`.
  4. Verifikasi blok preservasi `# DO NOT REMOVE. CLOUDLINUX PASSENGER CONFIGURATION BEGIN/END` pada `.github/workflows/deploy.yml` (baris 54-67) agar tetap utuh saat git deploy tanpa memutus aturan blokir `.htaccess`.
- **Kontrak Data Eksplisit:**
  - `GET /.env`, `GET /.git/config`, `GET /package.json`, `GET /config/database.js`, `GET /database/seeds/snapshot.json`, `GET /server.js` -> HTTP `404` oleh aturan `.htaccess`.
  - `GET /.well-known/acme-challenge/<token>` -> diizinkan (tidak diblokir aturan dotfile).
  - Blok CloudLinux Passenger tetap dipertahankan saat deploy.
- **Referensi Pola:** `.htaccess` (blok existing), `.github/workflows/deploy.yml` (baris 54-67).
- **Batasan Negatif:** Jangan mengubah `DocumentRoot` cPanel, jalur virtualenv Node 24, `npm run migrate`/`npm run seed`, atau cache header aset publik di `app.js`.
- **Skill Relevan:** `security-and-hardening`, `ci-cd-and-automation`.
- **Verifikasi Deterministik:** `npm run lint` *(verifikasi regex/direktif `.htaccess` dan `deploy.yml` dilanjutkan secara otomatis di `T-574`)*

---

### [x] `T-573` `[DONE]` `[Tier: Argon Medium]` - Anti-Stored XSS Dialog/Toast Admin & Escape `size-table.ejs`
- **Dugaan / Hasil Verifikasi Akar Masalah:** `public/js/admin.js` (baris 483 & 541) memakai `html: msg.includes('<') ? msg : msg.replace(/\n/g, '<br>')` sehingga pesan atau judul entitas berkarakter `<` dirender sebagai HTML mentah; `showAdminToast` (baris 440-443) memakai `toast.innerHTML` + hex inline pada `<svg>`; `public/js/media-picker.js` (baris 688-694) mengirim HTML tanpa flag opt-in; `views/admin/products/partials/size-table.ejs` (baris 27) merender `data-initial='<%- initialSizeTable %>'` mentah.
- **File Terdampak (4 file):**
  1. `public/js/admin.js`
  2. `public/js/media-picker.js`
  3. `public/css/admin/modals-overlays.css`
  4. `views/admin/products/partials/size-table.ejs`
- **Langkah Kerja:**
  1. Di `public/js/admin.js` (`showAdminAlert` & `showAdminConfirm`): tambahkan dukungan flag eksplisit `isTrustedHtml === true` (dari objek opsi atau `extraOptions.isTrustedHtml`). Secara default (`!isTrustedHtml`), kirim `text: msg` ke `Swal.fire(...)` (bukan `html:`) dan tambahkan class `adm-swal-preline` pada `customClass.htmlContainer` agar baris baru `\n` (mis. `public/js/admin-bulk-delete.js`) tampil rapi. Hanya kirim `html: msg` (tanpa `adm-swal-preline`) jika `isTrustedHtml === true`.
  2. Di `public/js/media-picker.js`: tambahkan `isTrustedHtml: true` pada panggilan `window.showAdminConfirm(...)` untuk peringatan media sedang digunakan (baris 688-694) dan pastikan seluruh nilai dinamis (`u.source`, `u.label`) melewati `escapeHtml()` (`&`, `<`, `>`, `"`, `'`).
  3. Di `public/js/admin.js` (`showAdminToast`, baris 431-449): hapus `toast.innerHTML`; bangun ikon centang SVG statis melalui `document.createElementNS('http://www.w3.org/2000/svg', 'svg')` ber-class `adm-toast-icon`, `aria-hidden="true"`, `stroke="currentColor"` (tanpa hex inline), lalu buat `<span>` dengan `textContent = String(message ?? '')` dan pasang via `toast.replaceChildren(svg, span)`.
  4. Di `public/css/admin/modals-overlays.css`: tambahkan `.adm-swal-preline { white-space: pre-line; }` dan `.adm-toast-icon { color: var(--emerald-border); flex-shrink: 0; }` memakai token `public/css/admin/tokens.css` (tanpa kode hex mentah).
  5. Di `views/admin/products/partials/size-table.ejs` (baris 27, Keputusan `5a`): ubah `data-initial='<%- initialSizeTable %>'` menjadi `data-initial="<%= initialSizeTable %>"`.
- **Kontrak Data Eksplisit:**
  - Kontrak dialog aman: `showAdminConfirm({ title, text, isDanger, isTrustedHtml?: boolean })` & `showAdminAlert({ title, text, icon, isTrustedHtml?: boolean })` (default `isTrustedHtml = false` -> `Swal.fire({ text })`).
  - Class CSS baru: `.adm-swal-preline` (`white-space: pre-line`), `.adm-toast-icon` (`color: var(--emerald-border)`).
  - Toast fallback: zero `innerHTML`, zero hex inline.
- **Referensi Pola:** `public/js/admin-size-table.js` (`createElementNS` SVG), `public/css/admin/tokens.css`.
- **Batasan Negatif:** Jangan mengubah `public/js/admin-bulk-delete.js`, `public/css/tokens.css` (publik), maupun file homepage; dilarang menulis kode hex mentah atau inline style/handler baru.
- **Skill Relevan:** `security-and-hardening`, `antislop-ui`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views && npm run lint:i18n && node --test tests/test-admin-css-modular.js`

---

### [x] `T-574` `[DONE]` `[Tier: Argon Medium]` - Unit Test Keamanan (`node:test`), Penyelarasan Suite `npm test`, & E2E Playwright
- **Dugaan / Hasil Verifikasi Akar Masalah:** Belum ada pengujian otomatis terpadu untuk seluruh 5 temuan keamanan; selain itu peralihan penuh ke `express-session` + `express-mysql-session` (`1b`) memengaruhi `tests/test-admin-batch2-services.js` (kontrak return `authenticateAdmin`/`changeAdminPassword`) dan `tests/test-modul13-seo-audit.js` (helper cookie JWT manual) yang berjalan dalam `npm test`.
- **File Terdampak (4 file):**
  1. `tests/test-security-hardening-admin.js` *(baru, `node:test` mencakup seluruh 5 temuan)*
  2. `tests/e2e/admin-security-hardening.spec.js` *(baru, Playwright QA regresi admin)*
  3. `tests/test-admin-batch2-services.js` *(penyelarasan kontrak return `authenticateAdmin` & `changeAdminPassword`)*
  4. `tests/test-modul13-seo-audit.js` *(penyelarasan helper autentikasi cookie dari JWT ke sesi `express-session` / login)*
- **Langkah Kerja:**
  1. Buat `tests/test-security-hardening-admin.js` (`node:test` + `assert/strict`) yang mencakup seluruh 5 temuan:
     - **Pencabutan sesi MySQL (`1b` & `2a`):** login memutar `sessionID` (`regenerate`) dan menyimpan baris `sessions` dengan `user_id`; salinan cookie lama langsung ditolak (`401`/`302`) setelah `logout` (beserta verifikasi `Set-Cookie` clear memuat `Path=/`, `HttpOnly`, `SameSite=Lax`), setelah ganti password (perangkat lain ditolak, browser aktif tetap sah dengan `sessionID` baru), setelah ubah role/password oleh superadmin, serta setelah hapus akun; halaman publik (`/`) tidak membuat baris sesi baru maupun mengirim `Set-Cookie: euodoo_session`.
     - **Path traversal delete & orphan Media Library (`3a`):** `LocalStorageDriver.delete('../../.env')` dan `/uploads/../../package.json` mengembalikan `false` tanpa menghapus berkas; `postService` & `productCrudService` menolak `body.image_url` invalid dengan `validation_error` (HTTP 400) dan mempertahankan aset Media Library yang terdaftar/terpakai saat update, single delete, maupun bulk delete.
     - **Path traversal read favicon & Settings (`3a`):** `generateFaviconSet('../../.env')` dan `generateFaviconSet('/etc/passwd')` gagal tertutup tanpa membaca disk; `settingMediaService` melempar `SettingValidationError` untuk `site_favicon`/`site_logo_*` invalid dan tidak menulis path mentah ke `updates.site_favicon` saat Sharp gagal.
     - **Aturan `.htaccess` (`4a`):** verifikasi direktif `Options -Indexes`, pengecualian `.well-known/acme-challenge/`, blokir dotfile dan direktori/berkas backend dengan `404` sebelum `-f`/`-d`, serta preservasi blok CloudLinux Passenger di `.github/workflows/deploy.yml`.
     - **Anti-XSS dialog & `size-table.ejs` (`5a`):** render EJS `size-table.ejs` dengan payload `'` dan `"><img src=x onerror=alert(1)>` valid tanpa attribute breakout dan dapat di-`JSON.parse()` kembali; verifikasi `showAdminConfirm`/`showAdminAlert` memakai `text:` secara default (opt-in `isTrustedHtml: true` di `media-picker.js`) dan `showAdminToast` bebas `innerHTML` serta bebas hex inline.
  2. Selaraskan `tests/test-admin-batch2-services.js` dan `tests/test-modul13-seo-audit.js` terhadap kontrak `express-session` baru.
  3. Buat `tests/e2e/admin-security-hardening.spec.js` (Playwright) untuk QA regresi nyata: login -> logout (salinan cookie lama ditolak), ganti password (sesi perangkat kedua langsung terputus, browser aktif tetap menampilkan sukses), hapus kategori/produk/media-in-use (baris `\n` rapi & HTML media-in-use ter-escape tanpa eksekusi script), simpan & muat ulang tabel ukuran berisi karakter `'` dan `<img src=x onerror=...>`, pada viewport `320px` dan `1440px`, bahasa ID & EN, dengan 0 console error.
- **Kontrak Data Eksplisit:** Seluruh data uji sementara (akun uji, produk/artikel uji, baris `sessions` uji, file dummy di `public/uploads/`) wajib dibersihkan dalam blok `finally`/`after`, serta `closeSessionStore()` & `pool.end()` dipanggil agar proses Node keluar bersih.
- **Referensi Pola:** `tests/test-security-audit-fixes.js`, `tests/e2e/seo-content-analysis.spec.js`.
- **Batasan Negatif:** Jangan mengubah kode produksi pada task ini (kecuali bug kecil pada helper tes); jangan menghapus atau mengubah konten CMS asli di database lokal.
- **Skill Relevan:** `test-driven-development`, `security-and-hardening`.
- **Verifikasi Deterministik:** `npm run lint && npm run lint:views && npm run lint:i18n && node --test tests/test-security-hardening-admin.js && npm test && npx playwright test tests/e2e/admin-security-hardening.spec.js`
