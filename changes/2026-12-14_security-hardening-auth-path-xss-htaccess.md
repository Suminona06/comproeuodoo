# Proposal: Hardening Keamanan Admin (Pencabutan Sesi MySQL, Anti-Path Traversal Storage & Favicon, Hardening `.htaccess` cPanel, dan Anti-Stored XSS Panel Admin)

Tanggal: 2026-12-14  
Status: MERGED TO SPEC (Task `T-567` s/d `T-574` terdaftar di `.agents/3-TASKS.md`; siap Tahap 4: Implement per task pada sesi terpisah)  
Lingkup: Panel Admin CMS, Storage/Upload, Pengaturan Branding/Favicon, dan Konfigurasi Deploy cPanel (Homepage dibekukan; tidak mengubah isi konten CMS database).

---

## 1. Konteks

Audit kode sumber memverifikasi 5 celah keamanan pada panel Admin CMS PT Euodoo: sesi JWT stateless tanpa pencabutan server-side, path traversal hapus berkas di `LocalStorageDriver` dan hapus langsung tanpa cek orphan pada `postService`/`productCrudService`, path traversal baca berkas pada generator favicon serta simpan path mentah saat gagal di `settingMediaService`, penyajian langsung berkas sensitif/backend melalui `.htaccess` cPanel, dan Stored XSS pada dialog SweetAlert2/toast `admin.js` serta atribut `data-initial` di `size-table.ejs`. Proposal ini telah diperbarui sesuai keputusan final Azis (`1b, 2a, 3a, 4a, 5a`) dengan peralihan penuh ke `express-session` + `express-mysql-session` tanpa menyentuh halaman publik/homepage maupun konten database CMS.

---

## 2. Delta Spesifikasi per Modul (Sesuai Keputusan `1b, 2a, 3a, 4a, 5a`)

### A. `prd/admin-cms.md` (Memperbarui `FR-01`, `FR-02`, `FR-03`, `FR-23`, dan Tabel Keputusan)
*Catatan: Seluruh kebutuhan pencabutan sesi melengkapi persyaratan `FR-01`, `FR-02`, `FR-03`, dan `FR-23` yang sudah ada sehingga tidak memerlukan nomor `FR-xx` baru.*

| Bagian | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **`FR-01` (Autentikasi Login Admin)** | Mekanisme sesi berbasis JWT stateless yang disimpan di cookie HttpOnly tanpa validasi status pencabutan di server. | Mekanisme sesi stateful server-side berbasis `express-session` + `express-mysql-session` dengan cookie sesi HttpOnly aman, regenerasi ID sesi saat login (`req.session.regenerate`), serta verifikasi eksistensi dan peran akun langsung dari database pada setiap permintaan admin. |
| **`FR-02` (Logout Admin)** | Menghapus cookie JWT di browser dan mengarahkan ke `/admin/login`; salinan cookie/token lama masih dapat dipakai ulang. | Menghancurkan baris sesi di MySQL melalui `req.session.destroy()`, menghapus cookie `euodoo_session` dengan atribut identik (`path: '/'`, `httpOnly`, `sameSite`, `secure`), dan mengarahkan ke `/admin/login` sehingga cookie lama langsung ditolak. |
| **`FR-03` (Ganti Password Pengguna)** | Memperbarui hash kata sandi tanpa memengaruhi sesi aktif di perangkat lain. | Setelah hash kata sandi diperbarui, sistem meregenerasi sesi baru untuk browser aktif (agar pesan sukses tetap tampil mulus) dan menghapus seluruh baris sesi lama milik `user_id` terkait di MySQL sehingga semua perangkat lain langsung terputus. |
| **`FR-23` (Manajemen Pengguna)** | Edit peran/kata sandi atau penghapusan akun tidak segera memutus sesi pengguna terdampak. | Perubahan peran, perubahan kata sandi, perubahan email oleh Superadmin, maupun penghapusan akun wajib langsung menghapus baris sesi milik `user_id` target di MySQL. |

### B. `tech/admin-cms.md` & Sub-Modul Baru `tech/admin-auth-security.md`
*Lihat Bagian 5: karena `tech/admin-cms.md` sudah 8.030 byte (batas ~8 KB), rincian arsitektur sesi MySQL, pencabutan sesi, dan penjaga batas storage dipisahkan ke `tech/admin-auth-security.md` dengan tautan ringkas di `tech/admin-cms.md`.*

| Komponen | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **Store & Skema DB `sessions`** | Belum ada tabel sesi server-side; autentikasi memakai token JWT stateless. | Memasang `express-session` + `express-mysql-session` memakai `pool` dari `config/database.js`; migrasi idempoten `029_create_sessions_table.sql` membuat tabel `sessions` (`session_id VARCHAR(128) PK`, `expires INT UNSIGNED`, `data MEDIUMTEXT`, `user_id INT NULL`, indeks `idx_sessions_user_id` & `idx_sessions_expires`). Tabel `sessions` dikecualikan dari `snapshot.json`. |
| **Mount Middleware (`app.js`, `config/session.js`)** | `optionalAuth` membaca cookie JWT secara global di seluruh rute. | `sessionMiddleware` (`name: APP_CONFIG.SESSION_COOKIE_NAME`, `secret: process.env.SESSION_SECRET \|\| getCookieSecret()`, `resave: false`, `saveUninitialized: false`, `proxy: true`, `cookie: { path: '/', httpOnly: true, sameSite: 'lax', secure: prod, maxAge: 3600000 }`, `createDatabaseTable: false`, `clearExpired: NODE_ENV !== 'test'`) dipasang khusus pada prefix `/admin` agar halaman publik tidak membuka sesi MySQL maupun mengirim `Set-Cookie`. |
| **Verifikasi & Pencabutan Sesi (`authMiddleware.js`, `authController.js`, `authService.js`, `userService.js`, `sessionModel.js`)** | `jwt.verify()` stateless; `res.clearCookie()` tanpa opsi; `logout`, `changePassword`, `updateUser`, dan `deleteUser` tidak mencabut sesi. | Login memakai `req.session.regenerate` -> simpan `req.session.userId` -> `sessionModel.bindSessionUser(sid, userId)`. `requireAuth`/`optionalAuth` membaca `req.session?.userId` dan memuat akun terkini via `userModel.findById()` (menolak akun terhapus dan menyinkronkan peran terbaru). Logout memanggil `req.session.destroy` + `res.clearCookie(name, buildSessionClearCookieOptions())`. Ganti password meregenerasi sesi browser aktif lalu menghapus seluruh sesi lain milik `user_id` (`sessionModel.deleteByUserId(userId, req.sessionID)`). Perubahan `role`/`password`/`email` atau hapus user menghapus seluruh sesi `user_id` target di MySQL. |
| **Storage Delete Guard (`config/storage.js`)** | `LocalStorageDriver.delete(fileUrl)` memakai `path.join(rootDir, 'public', cleanPath)` tanpa cek batas `public/uploads/`. | `LocalStorageDriver.delete(fileUrl)` menolak non-string, null byte, atau `..`, menyelesaikan dengan `path.resolve(rootDir, 'public', cleanPath)`, dan menolak operasi (`return false` + log warning) bila hasil tidak diawali `path.resolve(this.baseUploadDir) + path.sep`. |

### C. `tech/admin-products-rfq.md` & `tech/news.md`

| Komponen | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **Validasi `image_url` & Hapus Berkas (`services/postService.js`, `services/productCrudService.js`)** | Menerima `body.image_url` mentah tanpa `sanitizeSafePath()`; memanggil `storage.delete()` langsung pada update, single delete, dan bulk delete. | Menolak tegas (`validation_error`, HTTP 400) bila `body.image_url` non-kosong gagal `sanitizeSafePath()` (nilai kosong/`""` tetap sah untuk menghapus/mengosongkan gambar opsional). Seluruh pembersihan berkas pada update, single delete, dan bulk delete beralih ke `deleteOrphanUploadFile()` meniru pola `services/bannerService.js` (memeriksa `isLocalUploadPath`, `mediaModel.isRegisteredByUrl`, dan `mediaModel.checkUsage`). |
| **Escape `data-initial` Tabel Ukuran (`views/admin/products/partials/size-table.ejs`)** | Merender `data-initial='<%- initialSizeTable %>'` mentah sehingga karakter `'` atau `<` memecah atribut HTML dan membuka Stored XSS. | Diubah menjadi `data-initial="<%= initialSizeTable %>"` memanfaatkan HTML attribute escaping bawaan EJS (`"`, `'`, `<`, `>`, `&`). |

### D. `tech/settings-assets.md`

| Komponen | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **Pembacaan Sumber Favicon (`middleware/uploadMiddleware.js`)** | `readFaviconSourceBuffer()` menerima path absolut/`../` dan memiliki fallback `altPath` ke root proyek (`process.cwd()`). | Wajib memvalidasi string sumber via `sanitizeSafePath()` dan `path.resolve(publicDir, cleanPath)` agar hanya boleh membaca berkas di dalam `public/uploads/` atau `public/images/`; menghapus total fallback `altPath` root proyek serta melempar error generik aman tanpa membocorkan path disk server. |
| **Validasi Logo & Penanganan Gagal Favicon (`services/settingMediaService.js`)** | `site_logo_header`, `site_logo_footer`, dan `site_favicon` disimpan mentah; blok `catch` Sharp tetap menulis `updates.site_favicon = source` ke DB. | Menolak tegas dengan `SettingValidationError` bila nilai non-kosong pada `site_logo_header`, `site_logo_footer`, atau `site_favicon` gagal `sanitizeSafePath()`; menghapus penulisan `updates.site_favicon = source` pada blok `catch` agar kegagalan Sharp/reader bersifat fail-closed. |

### E. `tech/admin-ui.md`

| Komponen | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **Dialog SweetAlert2 (`public/js/admin.js`, `public/js/media-picker.js`, `public/css/admin/modals-overlays.css`)** | `showAdminAlert` & `showAdminConfirm` memakai `html: msg.includes('<') ? msg : msg.replace(/\n/g, '<br>')` sehingga teks dinamis berkarakter `<` dieksekusi sebagai HTML mentah. | Default menggunakan properti `text: msg` (teks murni aman) disertai class `.adm-swal-preline` (`white-space: pre-line`) agar pemisah baris `\n` tampil rapi. Properti `html:` hanya digunakan jika pemanggil secara eksplisit mengirim `isTrustedHtml: true`. `media-picker.js` mengirim `isTrustedHtml: true` untuk peringatan media sedang dipakai dan menjamin seluruh data dinamis di-escape (`& < > " '`). |
| **Toast Fallback (`public/js/admin.js`, `public/css/admin/modals-overlays.css`)** | `showAdminToast` memakai `toast.innerHTML` dengan `${message}` mentah dan warna hex inline pada `<svg>`. | Menggunakan DOM API aman (`document.createElementNS` untuk SVG statis `.adm-toast-icon`, `aria-hidden="true"`, `stroke="currentColor"`, ditambah `<span>` ber-`textContent`). Warna ikon di `modals-overlays.css` memakai token `var(--emerald-border)` dari `public/css/admin/tokens.css` (tanpa hex mentah). |

### F. `tech/ci-cd-seeding.md` & `tech/seo-security.md`

| Komponen | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| **Proteksi Berkas Backend di cPanel (`.htaccess`, `.github/workflows/deploy.yml`)** | `.htaccess` menyajikan seluruh berkas/direktori disk via `-f [OR] -d` sebelum Passenger sementara seluruh repo dideploy ke direktori domain cPanel. | Menambahkan `Options -Indexes` dan aturan blokir di bagian paling atas `.htaccess` sebelum redirect/passthrough `-f`/`-d`: izinkan eksplisit `.well-known/acme-challenge/` (AutoSSL), blokir seluruh dotfile lain serta seluruh direktori/berkas backend di luar `public/` dengan HTTP **`404`**, mempertahankan `DocumentRoot` saat ini dan preservasi blok CloudLinux Passenger di `.github/workflows/deploy.yml`. |

---

## 3. Keputusan Terkunci (Finalized Decisions)

| # | Keputusan | Pilihan Terkunci | Ringkasan Implementasi |
| :---: | :--- | :---: | :--- |
| **1** | Arsitektur Pencabutan Sesi Admin | **Opsi b (`1b`)** | Beralih penuh ke `express-session` + `express-mysql-session` (`req.session.regenerate` saat login, `req.session.destroy` saat logout, hapus baris sesi `user_id` di MySQL saat ganti password, ubah role/password/email, atau hapus akun). |
| **2** | Sesi Browser Aktif saat Ganti Password | **Opsi a (`2a`)** | Regenerasi sesi baru untuk browser aktif (`req.session.regenerate` + `save` + `bindSessionUser`) agar pesan sukses tampil mulus, lalu hapus seluruh baris sesi lain milik `user_id` di MySQL (`session_id <> req.sessionID`). |
| **3** | Respons Input Path Tidak Valid (`image_url`, `site_favicon`, `site_logo_*`) | **Opsi a (`3a`)** | Tolak tegas dengan `validation_error` (HTTP 400 / `SettingValidationError`) bila nilai non-kosong gagal `sanitizeSafePath()`; input kosong tetap sah untuk mengosongkan field opsional. |
| **4** | Proteksi Berkas Backend & `.htaccess` cPanel | **Opsi a (`4a`)** | Tambahkan `Options -Indexes`, pengecualian AutoSSL `.well-known/acme-challenge/`, dan aturan blokir dotfile serta direktori/berkas backend dengan HTTP `404` di bagian atas `.htaccess` sambil mempertahankan `DocumentRoot` dan blok Passenger di `deploy.yml`. |
| **5** | Escape `data-initial` di `size-table.ejs` | **Opsi a (`5a`)** | Ubah ke `data-initial="<%= initialSizeTable %>"` (HTML attribute escaping bawaan EJS tanpa raw `<%-`). |

*Catatan terbuka ringan untuk konfirmasi akhir:* persetujuan pemecahan `.agents/tech/admin-cms.md` (8.030 byte) menjadi sub-modul `.agents/tech/admin-auth-security.md` agar tetap di bawah batas ~8 KB.

---

## 4. Rencana Task (Medium-Ready, Mulai dari `T-567` s/d `T-574`)

### `T-567` `[Tier: Argon Medium]` - Dependensi Sesi MySQL, Migrasi `sessions`, & Konfigurasi Store/Model Sesi
- **Dugaan / Hasil Verifikasi Akar Masalah:**
  - Aplikasi belum memiliki session store server-side (`express-session` dan `express-mysql-session` belum terpasang di `package.json`, belum ada tabel `sessions` di `database/migrations/`), sehingga status sesi admin tidak dapat dicabut di server.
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
- **Batasan Negatif:** Jangan menghapus `jsonwebtoken` dari `package.json` atau mengubah `validateProductionSecrets()` di `config/secrets.js` (agar tes keamanan lama tetap kompatibel); jangan menyentuh `app.js`, `middleware/authMiddleware.js`, atau mengekspor `sessions`/`users` ke `snapshot.json`.
- **Skill Relevan:** `security-and-hardening`, `incremental-implementation`.
- **Verifikasi Deterministik:**
  - `npm run migrate`
  - `npm run lint`
  - `npm run test:seed`

---

### `T-568` `[Tier: Argon Medium]` - Pemasangan `sessionMiddleware` di `/admin` & Revokasi Sesi pada `authService` dan `userService`
- **Dugaan / Hasil Verifikasi Akar Masalah:**
  - `app.js` (baris 125) memasang `optionalAuth` global berbasis JWT tanpa `express-session`; `services/authService.js` menerbitkan JWT stateless dan tidak mencabut sesi saat ganti password; `services/userService.js` memperbarui `role`/`password`/`email` dan menghapus user tanpa membersihkan baris sesi `user_id` di MySQL.
- **File Terdampak (3 file):**
  1. `app.js`
  2. `services/authService.js`
  3. `services/userService.js`
- **Langkah Kerja:**
  1. Di `app.js`: pasang `sessionMiddleware` dari `config/session.js` khusus pada rute `/admin` (tepat setelah middleware header noindex/no-cache `/admin` dan sebelum `adminRoutes`), serta pindahkan `optionalAuth` ke dalam prefix `/admin` agar permintaan halaman publik/homepage tidak menyentuh tabel `sessions` maupun menerbitkan `Set-Cookie`. Pastikan `res.locals.user = req.user || null` tetap aman pada rute publik.
  2. Di `services/authService.js`: sesuaikan `authenticateAdmin()` agar mengembalikan `{ status: 'ok', user }` (tanpa menandatangani JWT untuk sesi cookie); ekspor ulang `buildSessionClearCookieOptions` dari `config/session.js` serta tambahkan helper `revokeUserSessions(userId, excludeSessionId, deps)` yang memanggil `sessionModel.deleteByUserId()`; pertahankan seluruh validasi brute-force, reset lock kedaluwarsa, dan aturan kekuatan kata sandi pada `changeAdminPassword()` sambil mengembalikan `{ status: 'ok', userId: user.id, email: user.email, message }`.
  3. Di `services/userService.js`: suntikkan `sessionModel` melalui `deps` (default `models/sessionModel.js`). Pada `updateUser(rawId, rawBody, deps)`, deteksi perubahan `role`, `email`, atau adanya `new_password`; bila berubah, panggil `await sessions.deleteByUserId(id, deps.excludeSessionId || null)` dan kembalikan flag `sessionRevoked: true` + `roleChanged: fields.role !== user.role`. Pada `deleteUser()`, hapus baris sesi akun target via `await sessions.deleteByUserId(id)` sebelum/sesudah `model.delete(id)`.
- **Kontrak Data Eksplisit:**
  - Mount `app.js`: `/admin` -> noindex/no-cache -> `sessionMiddleware` -> `csrfProtection` (atau `csrfProtection` global tetap utuh) -> `optionalAuth` -> `adminRoutes`.
  - `authenticateAdmin` sukses: `{ status: 'ok', user }`.
  - `changeAdminPassword` sukses: `{ status: 'ok', userId, email, message }`.
  - `userService.updateUser` saat sensitif berubah: memanggil `sessionModel.deleteByUserId(id, excludeSessionId)` dan mengembalikan `{ status: 'ok', message, sessionRevoked: true, roleChanged }`.
- **Referensi Pola:** `services/authService.js` (pola dependency injection `deps`), `app.js` (baris 114-127).
- **Batasan Negatif:** Jangan mengubah `middleware/csrfMiddleware.js`, `middleware/roleMiddleware.js`, `middleware/rateLimiter.js`, rute publik, atau `views/`.
- **Skill Relevan:** `security-and-hardening`, `incremental-implementation`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch3-services.js`

---

### `T-569` `[Tier: Argon Medium]` - Verifikasi Sesi MySQL pada `authMiddleware`, `authController`, & `userController`
- **Dugaan / Hasil Verifikasi Akar Masalah:**
  - `middleware/authMiddleware.js` (baris 20, 26, 46, 52) masih memanggil `jwt.verify()` stateless dan `res.clearCookie(name)` tanpa opsi cookie seragam.
  - `controllers/admin/authController.js` (`login`, `logout`, `changePassword`) belum memakai `req.session.regenerate`, `req.session.destroy`, maupun pencabutan sesi perangkat lain saat ganti password.
- **File Terdampak (3 file):**
  1. `middleware/authMiddleware.js`
  2. `controllers/admin/authController.js`
  3. `controllers/admin/userController.js`
- **Langkah Kerja:**
  1. Di `middleware/authMiddleware.js`: ubah `requireAuth` dan `optionalAuth` menjadi `async` yang membaca `const userId = req.session?.userId`. Bila ada `userId`, muat user terkini dari `userModel.findById(userId)`. Jika user tidak ditemukan di DB (akun terhapus), hancurkan sesi (`req.session.destroy`), panggil `res.clearCookie(APP_CONFIG.SESSION_COOKIE_NAME, buildSessionClearCookieOptions())`, lalu kembalikan `401` JSON (untuk XHR/JSON) atau `302 /admin/login` (HTML pada `requireAuth`). Jika valid, pasang objek user terverifikasi `{ id: user.id, email: user.email, name: user.name || user.full_name, role: user.role }` ke `req.user` dan `res.locals.user`.
  2. Di `controllers/admin/authController.js`:
     - `login`: setelah `authenticateAdmin` mengembalikan `status: 'ok'`, jalankan Promise wrapper `req.session.regenerate()`, tetapkan `req.session.userId = result.user.id`, jalankan `req.session.save()`, panggil `await sessionModel.bindSessionUser(req.sessionID, result.user.id)`, lalu redirect `/admin/dashboard`.
     - `logout`: jalankan `req.session.destroy()` (aman bila sesi sudah hilang), panggil `res.clearCookie(APP_CONFIG.SESSION_COOKIE_NAME, buildSessionClearCookieOptions())`, lalu redirect `/admin/login`.
     - `changePassword` (**Keputusan `2a`**): setelah `changeAdminPassword` sukses, jalankan `req.session.regenerate()`, set `req.session.userId = result.userId`, jalankan `req.session.save()`, panggil `await sessionModel.bindSessionUser(req.sessionID, result.userId)`, lalu panggil `await revokeUserSessions(result.userId, req.sessionID)` agar seluruh sesi di perangkat lain langsung dicabut sementara browser aktif tetap login dan merender pesan sukses.
  3. Di `controllers/admin/userController.js` (`update`): apabila Superadmin memperbarui data sensitif akunnya sendiri (`Number(req.params.id) === Number(req.user?.id)`), teruskan `excludeSessionId: req.sessionID` hanya jika `role` tidak diturunkan (agar tetap dapat melanjutkan kerja setelah update email/password sendiri sambil memutus perangkat lain); bila `role` diturunkan, cabut seluruh sesi termasuk sesi aktif.
- **Kontrak Data Eksplisit:**
  - Sesi tidak valid/hilang di `requireAuth`: HTTP `401` `{ success: false, error: 'Sesi kedaluwarsa. Silakan login kembali.' }` (XHR/JSON) atau HTTP `302 Location: /admin/login` (HTML).
  - Header `Set-Cookie` clear: `euodoo_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax` (+ `Secure` pada produksi).
  - `req.session` payload: `{ userId: number }` (data profil/role selalu dibaca segar dari DB agar perubahan role berlaku instan).
- **Referensi Pola:** `middleware/authMiddleware.js` (branch XHR/JSON vs HTML), `controllers/admin/authController.js`.
- **Batasan Negatif:** Jangan mengubah kontrak view `views/admin/login.ejs`, `views/admin/change-password.ejs`, atau `roleMiddleware.js`.
- **Skill Relevan:** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run test:security`
  - `npm run test:admin-http`

---

### `T-570` `[Tier: Argon Medium]` - Hardening Anti-Path Traversal Delete di Storage, Post & Product Service
- **Dugaan / Hasil Verifikasi Akar Masalah:**
  - `config/storage.js` (`LocalStorageDriver.delete`, baris 61-76) memakai `path.join(rootDir, 'public', cleanPath)` tanpa memvalidasi batas `this.baseUploadDir + path.sep`, sehingga input `../` dapat menghapus berkas server di luar `public/uploads/`.
  - `services/postService.js` (baris 81, 89, 138, 234, 262) dan `services/productCrudService.js` (baris 124, 160, 164, 202, 226) menerima `body.image_url` mentah tanpa `sanitizeSafePath()` serta memanggil `storage.delete()` langsung (update, single delete, bulk delete), berisiko menghapus berkas non-upload atau aset Media Library yang masih digunakan modul lain.
- **File Terdampak (3 file):**
  1. `config/storage.js`
  2. `services/postService.js`
  3. `services/productCrudService.js`
- **Langkah Kerja:**
  1. Di `config/storage.js` (`LocalStorageDriver.delete`): tolak nilai non-string, string kosong, null byte (`\0`), atau mengandung `..`; hitung `const resolvedBase = path.resolve(this.baseUploadDir)` dan `const fullPath = path.resolve(rootDir, 'public', cleanPath)`; bila `!fullPath.startsWith(resolvedBase + path.sep)`, catat `logger.warn(...)` dan kembalikan `false` tanpa memanggil `fs.promises.unlink`.
  2. Di `services/postService.js`: impor `sanitizeSafePath` (`../utils/sanitizer.js`) dan `deleteOrphanUploadFile` (`./bannerService.js`, masukkan juga ke `DEFAULT_DEPS`). Pada create & update, bila `!file` dan `body.image_url` non-kosong gagal `sanitizeSafePath()`, tolak tegas (**Keputusan `3a`**) dengan `validationFail(d.postCategoryModel, 'Path gambar tidak valid. Gunakan berkas dari Media Library atau unggah gambar baru.', ...)` -> HTTP `400`.
  3. Ganti seluruh panggilan `d.storage.delete(...)` di `finalizePostUpdate`, `deleteAdminPost`, dan `bulkDeleteAdminPosts` menjadi `d.deleteOrphanUploadFile(oldUrl, { storage: d.storage, mediaModel: d.mediaModel })` (pada update, hapus gambar lama hanya jika gambar berubah dan berstatus orphan).
  4. Terapkan pola identik di `services/productCrudService.js`: tolak tegas (**Keputusan `3a`**) `{ status: 'validation_error', error: 'Path gambar produk tidak valid. Gunakan berkas dari Media Library atau unggah gambar baru.' }` bila `!file` dan `body.image_url` non-kosong gagal `sanitizeSafePath()` pada create/update; ganti seluruh panggilan `storage.delete()` pada `cleanupReplacedImage`, `deleteAdminProduct`, dan `bulkDeleteAdminProducts` dengan `d.deleteOrphanUploadFile(...)`.
- **Kontrak Data Eksplisit:**
  - `LocalStorageDriver.delete(fileUrl) -> Promise<boolean>`: `false` untuk path di luar `public/uploads/`.
  - `image_url` valid: kosong/`null` atau lolos `sanitizeSafePath()` (`^(\/uploads\/|\/images\/)[a-zA-Z0-9_.\-/]+$` tanpa `..`, maks 500 char).
  - `image_url` invalid: `{ status: 'validation_error', error: string }` (HTTP `400` di `postController` & `productController.store`, redirect error di `productController.update`).
- **Referensi Pola:** `services/bannerService.js` (`deleteOrphanUploadFile`, `isLocalUploadPath`), `utils/sanitizer.js` (`sanitizeSafePath`).
- **Batasan Negatif:** Jangan memodifikasi `services/bannerService.js`, logika force-delete `services/mediaService.js`, atau skema database.
- **Skill Relevan:** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run test:storage`
  - `node --test tests/test-admin-batch3-services.js tests/test-admin-bulk-delete-services.js tests/test-admin-bulk-delete-3mod-services.js`

---

### `T-571` `[Tier: Argon Medium]` - Hardening Anti-Path Traversal Baca Favicon & Validasi Logo Settings
- **Dugaan / Hasil Verifikasi Akar Masalah:**
  - `middleware/uploadMiddleware.js` (`readFaviconSourceBuffer`, baris 231-243) menerima path absolut/`../` dan memiliki fallback `altPath = path.join(process.cwd(), cleanPath)` yang membuka pembacaan berkas di root proyek (seperti `.env`).
  - `services/settingMediaService.js` menyimpan `site_logo_header`, `site_logo_footer` (baris 20), dan `site_favicon` (baris 54) tanpa `sanitizeSafePath()`, serta menulis path mentah `updates.site_favicon = source` di blok `catch` (baris 79) saat Sharp/reader gagal.
- **File Terdampak (2 file):**
  1. `middleware/uploadMiddleware.js`
  2. `services/settingMediaService.js`
- **Langkah Kerja:**
  1. Perbarui `readFaviconSourceBuffer(source)` di `middleware/uploadMiddleware.js`: bila `source` bertipe string, validasi memakai `sanitizeSafePath(source, '')` untuk menolak path absolut OS, `..`, null byte, dan prefix di luar `/uploads/` atau `/images/`.
  2. Selesaikan jalur fisik melalui `const publicDir = path.resolve(process.cwd(), 'public')`, `const uploadsDir = path.resolve(publicDir, 'uploads')`, `const imagesDir = path.resolve(publicDir, 'images')`, dan `const resolvedPath = path.resolve(publicDir, safeUrl.slice(1))`. Izinkan baca HANYA jika `resolvedPath.startsWith(uploadsDir + path.sep) || resolvedPath.startsWith(imagesDir + path.sep)`. Hapus total fallback `altPath` root proyek dan lempar `new Error('Sumber berkas favicon tidak valid atau tidak ditemukan.')` tanpa menyertakan path disk server.
  3. Di `services/settingMediaService.js`: impor `sanitizeSafePath` (`../utils/sanitizer.js`) dan `SettingValidationError` (`./settingFooterService.js`). Pada `applyLogoUpdates()` (`site_logo_header`, `site_logo_footer`) dan `resolveFaviconInput()` (`site_favicon`), izinkan string kosong (untuk mengosongkan logo/memicu fallback favicon), dan lempar `SettingValidationError` (**Keputusan `3a`**) bila nilai non-kosong gagal `sanitizeSafePath()`.
  4. Hapus baris `if (typeof source === 'string') updates.site_favicon = source;` di blok `catch` `applyFaviconUpdates()` agar kegagalan Sharp/reader tidak pernah menyimpan path mentah ke DB.
- **Kontrak Data Eksplisit:**
  - Direktori baca sah `readFaviconSourceBuffer`: hanya `public/uploads/**` dan `public/images/**` (atau `Buffer` unggahan Multer).
  - Input non-kosong invalid pada `site_logo_header`/`site_logo_footer`/`site_favicon`: melempar `SettingValidationError` -> ditangani `settingController.update` tanpa `model.updateMany()`.
  - Kegagalan Sharp: `updates.site_favicon` tidak diisi nilai mentah `source`.
- **Referensi Pola:** `services/settingService.js` (`SettingValidationError`), `utils/sanitizer.js` (`sanitizeSafePath`).
- **Batasan Negatif:** Jangan mengubah dimensi favicon `[16, 32, 180, 192, 512]`, `syncRootFavicon`, atau view `views/admin/settings/partials/visual-identity-card.ejs`.
- **Skill Relevan:** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch3-services.js tests/test-security-audit-fixes.js`

---

### `T-572` `[Tier: Hydrogen Medium]` - Hardening `.htaccess` cPanel & Verifikasi Deploy Workflow
- **Dugaan / Hasil Verifikasi Akar Masalah:**
  - `.htaccess` (baris 14-17) menyajikan berkas/direktori disk secara langsung via `RewriteCond %{REQUEST_FILENAME} -f [OR] -d` -> `RewriteRule ^ - [L]` sementara `.github/workflows/deploy.yml` men-deploy seluruh repo ke `$HOME/staging.euodoo.co.id`, membuka risiko paparan langsung `.env`, `.git/`, `package.json`, `database/seeds/snapshot.json`, `config/`, dan kode backend.
- **File Terdampak (2 file):**
  1. `.htaccess`
  2. `.github/workflows/deploy.yml` *(hanya verifikasi/penyelarasan bila perlu menjaga urutan blok CloudLinux Passenger terhadap aturan blokir)*
- **Langkah Kerja:**
  1. Tambahkan `Options -Indexes` di bagian paling atas `.htaccess` (**Keputusan `4a`**).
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
- **Verifikasi Deterministik:**
  - `npm run lint`
  - Verifikasi direktif `.htaccess` dan `deploy.yml` melalui unit test otomatis di `T-574`.

---

### `T-573` `[Tier: Argon Medium]` - Anti-Stored XSS Dialog/Toast Admin & Escape `size-table.ejs`
- **Dugaan / Hasil Verifikasi Akar Masalah:**
  - `public/js/admin.js` (baris 483 & 541) memakai `html: msg.includes('<') ? msg : msg.replace(/\n/g, '<br>')` sehingga pesan atau judul entitas mengandung `<` dirender sebagai HTML mentah (Stored XSS).
  - `public/js/admin.js` (baris 440-443) menulis `${message}` lewat `toast.innerHTML` serta mencantumkan hex inline pada `<svg>`.
  - `public/js/media-picker.js` (baris 688-694) memanggil `showAdminConfirm({ text: warningHtml, ... })` tanpa flag opt-in `isTrustedHtml: true`.
  - `views/admin/products/partials/size-table.ejs` (baris 27) memakai `data-initial='<%- initialSizeTable %>'` tanpa HTML attribute escaping.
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
  5. Di `views/admin/products/partials/size-table.ejs` (baris 27, **Keputusan `5a`**): ubah `data-initial='<%- initialSizeTable %>'` menjadi `data-initial="<%= initialSizeTable %>"`.
- **Kontrak Data Eksplisit:**
  - Kontrak dialog aman: `showAdminConfirm({ title, text, isDanger, isTrustedHtml?: boolean })` & `showAdminAlert({ title, text, icon, isTrustedHtml?: boolean })` (default `isTrustedHtml = false` -> `Swal.fire({ text })`).
  - Class CSS baru: `.adm-swal-preline` (`white-space: pre-line`), `.adm-toast-icon` (`color: var(--emerald-border)`).
  - Toast fallback: zero `innerHTML`, zero hex inline.
- **Referensi Pola:** `public/js/admin-size-table.js` (`createElementNS` SVG), `public/css/admin/tokens.css`.
- **Batasan Negatif:** Jangan mengubah `public/js/admin-bulk-delete.js`, `public/css/tokens.css` (publik), maupun file homepage; dilarang menulis kode hex mentah atau inline style/handler baru.
- **Skill Relevan:** `security-and-hardening`, `antislop-ui`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-admin-css-modular.js`

---

### `T-574` `[Tier: Argon Medium]` - Unit Test Keamanan (`node:test`), Penyelarasan Suite `npm test`, & E2E Playwright
- **Dugaan / Hasil Verifikasi Akar Masalah:**
  - Belum ada pengujian otomatis terpadu untuk seluruh 5 temuan keamanan.
  - Peralihan penuh ke `express-session` + `express-mysql-session` (`1b`) memengaruhi 2 tes yang masuk di `npm test`: `tests/test-admin-batch2-services.js` (memeriksa kontrak return `authenticateAdmin`/`changeAdminPassword`) dan `tests/test-modul13-seo-audit.js` (menandatangani cookie JWT manual alih-alih cookie sesi `express-session`), sehingga perlu diselaraskan agar `npm test` hijau 100%.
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
- **Kontrak Data Eksplisit:**
  - Seluruh data uji sementara (akun uji, produk/artikel uji, baris `sessions` uji, file dummy di `public/uploads/`) wajib dibersihkan dalam blok `finally`/`after`, serta `closeSessionStore()` & `pool.end()` dipanggil agar proses Node keluar bersih.
- **Referensi Pola:** `tests/test-security-audit-fixes.js`, `tests/e2e/seo-content-analysis.spec.js`.
- **Batasan Negatif:** Jangan mengubah kode produksi pada task ini (kecuali bug kecil pada helper tes); jangan menghapus atau mengubah konten CMS asli di database lokal.
- **Skill Relevan:** `test-driven-development`, `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-security-hardening-admin.js`
  - `npm test`
  - `npx playwright test tests/e2e/admin-security-hardening.spec.js`

---

## 5. Dampak Ukuran Modul (Batas ~8 KB per Modul & <= 60 Baris `INDEX.md`)

| Berkas Modul | Ukuran Saat Ini | Estimasi Setelah Merge | Status & Rekomendasi |
| :--- | :---: | :---: | :--- |
| `.agents/prd/admin-cms.md` | 7.122 byte | ~7.700 byte | Aman (di bawah 8 KB); jaga penulisan delta tetap ringkas. |
| `.agents/tech/admin-cms.md` | **8.030 byte** | **> 9.200 byte** | **Melewati batas ~8 KB -> Wajib dipecah.** Ekstrak arsitektur sesi MySQL (`express-session` + `express-mysql-session`, tabel `sessions`, pencabutan sesi, dan batas `LocalStorageDriver.delete`) ke sub-modul baru `.agents/tech/admin-auth-security.md` (~3,8 KB), sisakan tautan ringkas di `tech/admin-cms.md` sehingga turun ke ~6,2 KB. |
| `.agents/tech/settings-assets.md` | 1.867 byte | ~2.600 byte | Aman (jauh di bawah 8 KB). |
| `.agents/tech/admin-ui.md` | 6.870 byte | ~7.550 byte | Aman (jaga delta Seksi 5 ringkas <= 700 byte). |
| `.agents/tech/ci-cd-seeding.md` | 2.968 byte | ~4.000 byte | Aman (detail `.htaccess` cPanel & pengecualian tabel `sessions` dari `snapshot.json` ditempatkan di sini). |
| `.agents/tech/seo-security.md` | 7.429 byte | ~7.650 byte | Aman bila hanya menambahkan 1-2 baris referensi lintas modul ke `tech/ci-cd-seeding.md` & `tech/admin-auth-security.md`. |
| `.agents/tech/admin-products-rfq.md` | 7.498 byte | ~7.800 byte | Aman dengan 2 baris ringkas (`sanitizeSafePath`/`deleteOrphanUploadFile` & `size-table.ejs`). |
| `.agents/tech/news.md` | **8.313 byte** | **> 8.450 byte** | **Sudah melewati batas ~8 KB.** Pada Merge ini cukup 1 baris referensi singkat di Seksi 5 ke `tech/admin-auth-security.md`; pemecahan Seksi 7-10 ke `tech/news-listing.md` dapat dilakukan terpisah bila disetujui. |
| `.agents/INDEX.md` | 57 baris | 58 baris | Aman (penambahan 1 baris untuk `tech/admin-auth-security.md` tetap <= batas 60 baris). |

---

## 6. Rencana CLOSE

Setelah seluruh task (`T-567` s/d `T-574`) berstatus `[DONE]` dan seluruh gerbang kualitas (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm test`, `node --test tests/test-security-hardening-admin.js`, dan Playwright E2E) lulus 100%:

1. Hapus seluruh penanda `[PENDING T-567..T-574]` dan perbarui stempel `Terakhir diverifikasi: <YYYY-MM-DD>` pada modul berikut + `.agents/INDEX.md`:
   - `prd/admin-cms.md`
   - `tech/admin-cms.md`
   - `tech/admin-auth-security.md`
   - `tech/admin-products-rfq.md`
   - `tech/news.md`
   - `tech/settings-assets.md`
   - `tech/admin-ui.md`
   - `tech/ci-cd-seeding.md`
   - `tech/seo-security.md`
2. Pindahkan berkas proposal `changes/2026-12-14_security-hardening-auth-path-xss-htaccess.md` ke `.agents/archive/`.
3. Pindahkan task selesai `T-567` s/d `T-574` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md`.
4. Draf 1 baris entri `.agents/CHANGELOG.md`:
   - `2026-12-14 | Hardening keamanan admin: sesi MySQL express-session + revokasi, anti-path traversal storage & favicon/settings, proteksi .htaccess cPanel, anti-Stored XSS dialog/toast & size-table | T-567..T-574`
