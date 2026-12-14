# Proposal Perubahan: Audit Hardening Keamanan (CSP, Multer 2.x & CI, Auth/Logout, CSRF, Upload Magic Bytes)

Status: **MERGED TO SPEC (Tahap 3 Selesai, Siap Implementasi Mulai `T-575`)**  
Tanggal: `2026-12-14` | Cakupan Task: `T-575` s/d `T-592`  
Catatan: *Spesifikasi di `prd/`, `tech/`, `INDEX.md`, dan daftar task di `3-TASKS.md` telah diperbarui. Tahap 4 dikerjakan 1 task per sesi.*

---

## 1. Konteks

Audit keamanan aplikasi menemukan lima celah pada panel admin dan pipeline dependensi: direktif CSP `scriptSrc`/`scriptSrcAttr` masih mengizinkan `'unsafe-inline'` (termasuk atribut `onerror` inline di `public/js/admin-dropdown.js`), `multer` masih di versi `1.4.5-lts.1` dengan langkah `npm audit` non-blocking di CI, login rentan timing/enumerasi pengguna serta race condition `recordFailedAttempt()` dan mendukung logout `GET`, validasi CSRF mengandalkan `req.query._csrf` tanpa `timingSafeEqual`, serta validasi upload non-Sharp/pengaturan belum memeriksa magic bytes biner. Proposal ini menutup kelima celah tersebut secara berlapis tanpa mengubah tampilan maupun layout homepage publik.

---

## 2. Delta Spesifikasi per Modul

### A. [prd/seo-security.md](../prd/seo-security.md) & [tech/seo-security.md](../tech/seo-security.md)
- **CSP Helmet Ketat (`tech/seo-security.md` Bagian 5):**
  - *Lama:* `app.js` mengaktifkan header Helmet umum tanpa penegasan penghapusan `'unsafe-inline'` pada direktif skrip.
  - *Baru:* `scriptSrc` wajib hanya `["'self'", 'https://challenges.cloudflare.com']` dan `scriptSrcAttr` wajib `["'none'"]` (bebas `'unsafe-inline'` tanpa inline `<script>` maupun atribut `on*=` di template/JS).
- **Kebijakan Validasi CSRF (`prd/seo-security.md` Bagian 2 & `tech/seo-security.md` Bagian 5):**
  - *Lama:* `csrfProtection` membaca token dari `req.body._csrf`, `req.query._csrf`, dan header `X-CSRF-Token`/`CSRF-Token` dengan perbandingan string biasa (`===`).
  - *Baru:* `req.query._csrf` dihapus total; validasi hanya menerima `req.body._csrf` (untuk form non-multipart dan multipart sesudah `multer`) serta header `X-CSRF-Token` / `CSRF-Token`, menggunakan `crypto.timingSafeEqual` berpenjagaan panjang buffer. Penerbitan token (`initCsrfToken`) dipisah dari verifikasi (`verifyCsrfToken`) agar rute non-multer tetap terlindungi sejak awal (termasuk terhadap request `multipart/form-data` palsu) sementara 14 rute multipart di `adminRoutes.js` memverifikasi CSRF tepat sesudah `multer` dan membersihkan temp file bila ditolak.

### B. [prd/admin-cms.md](../prd/admin-cms.md) & [tech/admin-cms.md](../tech/admin-cms.md)
- **FR-01 Autentikasi Login Admin (`prd/admin-cms.md`):**
  - *Lama:* Penolakan gagal login mengembalikan sisa kesempatan percobaan dan hanya menjalankan `bcrypt.compare` bila email ditemukan.
  - *Baru:* Proses login menjalankan dummy `bcrypt.compare` ketika email tidak ditemukan untuk waktu respons seragam, serta menyamakan seluruh kegagalan kredensial maupun akun terkunci (`locked_until`) menjadi HTTP `401` + pesan error generik (`Kombinasi email atau kata sandi tidak valid.`) tanpa membocorkan sisa percobaan atau status kunci ke klien (catatan lock hanya di log server via `logger.warn`) (*Keputusan 1a*).
- **FR-02 Logout Admin (`prd/admin-cms.md` & `tech/admin-cms.md` Bagian 2):**
  - *Lama:* Mengakhiri sesi melalui `POST` atau `GET /admin/logout` (tautan `<a href="/admin/logout">` pada `views/partials/admin-header.ejs` dan `views/admin/403.ejs`).
  - *Baru:* Logout hanya dilayani melalui `POST /admin/logout` dengan token CSRF tersembunyi (`_csrf`) pada elemen `<form>` di `admin-header.ejs` dan `403.ejs`; rute `GET /admin/logout` dihapus sehingga permintaan `GET` ditolak (`404`).

### C. [tech/admin-auth-security.md](../tech/admin-auth-security.md)
- **Brute-Force Counter Atomik & Anti-Enumerasi (`Bagian 2.4`):**
  - *Lama:* `userModel.recordFailedAttempt(userId, currentAttempts)` menghitung `currentAttempts + 1` di JS sebelum `UPDATE` sehingga rentan *lost update* pada request paralel; `authService.authenticateAdmin` langsung return jika `!user` dan membocorkan `Sisa kesempatan: X kali`.
  - *Baru:* `userModel.recordFailedAttempt(userId)` menjalankan inkremen SQL atomik (`failed_attempts = COALESCE(failed_attempts, 0) + 1`, mengunci `locked_until = DATE_ADD(NOW(), INTERVAL 15 MINUTE)` secara atomik pada percobaan ke-5) lalu membaca nilai aktual dari DB; `authService` mengeksekusi dummy `bcrypt.compare` saat email tidak ditemukan, menyembunyikan sisa percobaan, dan merespons HTTP `401` + pesan generik baik untuk kredensial salah maupun akun terkunci (log lock server-side tetap tercatat di `authController.js`) (*Keputusan 1a*).

### D. [tech/settings-assets.md](../tech/settings-assets.md) & [tech/media-library.md](../tech/media-library.md)
- **Validasi Magic Bytes & Re-encode PNG (`middleware/uploadMiddleware.js`):**
  - *Lama:* `mediaFilter` hanya memeriksa ekstensi dan MIME header; `saveSettingUpload()` menyimpan `.ico` dan `.png` mentah dari `file.buffer`; `saveVideoFile()` dan `saveDocumentFile()` menyimpan buffer/temp file tanpa inspeksi magic bytes.
  - *Baru:* Seluruh unggahan non-Sharp (`PDF`, `MP4`, `WebM`, `ICO`) dan `PNG` pada `saveSettingUpload()` wajib lolos verifikasi magic bytes biner (baik dari `Buffer` maupun pembacaan header awal file temp `uploadLargeMedia`). Penolakan pada file temp wajib memanggil `cleanupTempFile`. Unggahan `.png` pada `saveSettingUpload()` wajib diproses ulang via Sharp untuk mengupas metadata/payload tersembunyi sambil mempertahankan transparansi.

### E. [tech/admin-ui.md](../tech/admin-ui.md) (atau [tech/admin-ui-dropdown.md](../../.agents/tech/admin-ui-dropdown.md))
- **Penanganan Fallback Gambar Dropdown Tanpa `onerror` Inline & Tombol Logout `<form>`:**
  - *Lama:* `public/js/admin-dropdown.js` L379 menyisipkan atribut `onerror="this.style.display='none'"` pada `<img>`; tombol logout di `admin-header.ejs` & `403.ejs` memakai `<a href="/admin/logout">`.
  - *Baru:* Penanganan error gambar ikon dropdown memakai event listener eksternal fase *capture* di `admin-dropdown.js` (menambahkan class sembunyi/menyembunyikan elemen tanpa atribut `onerror`); tombol logout menggunakan `<form action="/admin/logout" method="POST">` dengan `<button type="submit">` mempertahankan tampilan class `.user-signout-btn` & `.err403-logout-link` (warna tetap merujuk token di `public/css/admin/tokens.css`).

### F. [tech/ci-cd-seeding.md](../tech/ci-cd-seeding.md)
- **Upgrade `multer@^2.x` & Blocking Security Audit di CI (`Bagian 2`):**
  - *Lama:* `package.json` memakai `multer: ^1.4.5-lts.1`; `.github/workflows/ci.yml` menjalankan `npm audit --audit-level=high || echo "::warning::..."` (non-blocking).
  - *Baru:* `multer` dinaikkan ke `^2.x` dan `.github/workflows/ci.yml` menegakkan `npm audit --omit=dev --audit-level=high` sebagai gerbang CI yang gagal (blocking) bila terdapat kerentanan produksi tingkat High/Critical.

---

## 3. Keputusan Terkunci (Disetujui Azis)

1. **Temuan #3 (Anti-enumerasi vs DoS informasi lock): Opsi a) DISETUJUI.** Samakan HTTP `401` dan pesan generik (`'Kombinasi email atau kata sandi tidak valid.'`) untuk semua kegagalan kredensial maupun akun terkunci (anti-enumerasi penuh); catatan lock tetap ditulis di log server via `logger.warn`.
2. **Temuan #4 (Urutan middleware CSRF pada rute multipart): Opsi a) DISETUJUI.** Terbitkan cookie/locals CSRF di awal (`app.js` via `initCsrfToken`), jalankan verifikasi CSRF sebelum router untuk non-multipart, dan pasang `verifyCsrfToken` tepat sesudah `multer` pada 14 rute multipart di `adminRoutes.js` (plus `cleanupTempFile` saat ditolak & header `X-CSRF-Token` untuk TinyMCE).
3. **Temuan #2 (Audit dependensi produksi di CI): Opsi a) DISETUJUI.** Perbaiki temuan produksi yang aman langsung pada `T-575`; bila ada paket butuh major bump/risiko regresi, laporkan dulu sebelum mengaktifkan blocking audit di `ci.yml`.
4. **Temuan #5 (Validasi `.ico` di `saveSettingUpload` & file besar `uploadLargeMedia`): Opsi a) DISETUJUI.** Validasi magic bytes ICO (`00 00 01 00` + header direktori ikon valid) untuk `.ico`, re-encode `.png` via Sharp, dan baca header awal file temp pada `uploadLargeMedia` (MP4 `ftyp`, WebM `1A 45 DF A3`, PDF `%PDF-`).
5. **Temuan #1 (CSP tanpa `'unsafe-inline'`): Opsi a) DISETUJUI.** Hapus `'unsafe-inline'` dari `scriptSrc` & `scriptSrcAttr` (`["'none'"]`) tanpa mekanisme nonce, refaktor `admin-dropdown.js` L379, dan perbarui test lama `tests/test-revisi-admin-v2-kelompok-a.js` L159.

---

## 4. Rencana Task (Medium-Ready, Mulai `T-575`)

### T-575 `[Tier: Argon Medium]` - Upgrade `multer@^2.x` & Aktifkan Blocking Production Audit di CI
- **File Terdampak:** `package.json`, `package-lock.json`, `.github/workflows/ci.yml`, `middleware/errorHandler.js`
- **Akar Masalah:** `package.json` L57 masih mengunci `multer: ^1.4.5-lts.1` yang terdampak kerentanan multipart parser, sedangkan `.github/workflows/ci.yml` L37 menelan kegagalan `npm audit` dengan `|| echo "::warning::..."`.
- **Langkah Pengerjaan:**
  1. Jalankan pembaruan dependensi `multer` ke versi `^2.x` pada `package.json` dan perbarui `package-lock.json`.
  2. Verifikasi kompatibilitas API `multer.memoryStorage()`, `multer.diskStorage()`, `fileFilter`, `.single()`, `.fields()`, serta pastikan `middleware/errorHandler.js` memetakan `err.name === 'MulterError'` (seperti `LIMIT_FILE_SIZE`) atau error validasi upload ke status HTTP `400` yang aman.
  3. Jalankan `npm audit --omit=dev --audit-level=high`; terapkan perbaikan patch yang aman pada dependensi produksi secara langsung, atau berhenti dan laporkan terlebih dahulu ke Azis sebelum mengaktifkan blocking audit di `ci.yml` apabila ada paket produksi yang memerlukan major bump berisiko regresi (Keputusan 3a).
  4. Ubah langkah `Security Audit` di `.github/workflows/ci.yml` L36-37 menjadi `npm audit --omit=dev --audit-level=high` tanpa `|| echo "::warning::..."`.
- **Kontrak Data Eksplisit:**
  - `package.json`: `"multer": "^2.x"` (minor/patch terbaru `2.x`).
  - `.github/workflows/ci.yml`: command tepat `npm audit --omit=dev --audit-level=high` (exit code non-zero memblokir job `quality-gates`).
  - `errorHandler.js`: `MulterError` -> HTTP `400` dengan `{ success: false, error: <pesan bahasa Indonesia> }` untuk JSON atau render HTML aman.
- **Referensi Pola:** `.github/workflows/ci.yml` L24-35 (gate `npm run lint*` dan `npm run test:seed` yang bersifat blocking) & `middleware/errorHandler.js` L89-110.
- **Batasan Negatif:** Jangan memodifikasi `devDependencies` (kecuali lockfile terkait), jangan menambahkan `overrides` paksa untuk paket berisiko tanpa konfirmasi, dan jangan ubah `deploy.yml`.
- **Skill:** `ci-cd-and-automation`, `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run test:seed`
  - `node --test tests/test-security-audit-fixes.js`
  - `npm audit --omit=dev --audit-level=high`

### T-576 `[Tier: Argon Medium]` - Atomic `recordFailedAttempt` & Hardening Anti-Enumerasi Autentikasi
- **File Terdampak:** `models/userModel.js`, `services/authService.js`, `controllers/admin/authController.js`
- **Akar Masalah:** `models/userModel.js` L55-72 menghitung `currentAttempts + 1` di JavaScript dari nilai baca lama sehingga rawan *race condition* pada request paralel; `services/authService.js` L138-140 langsung return tanpa `bcrypt.compare` saat email tidak ditemukan (memungkinkan timing attack) dan L119 membocorkan `Sisa kesempatan: ${attemptResult.attemptsLeft} kali`.
- **Langkah Pengerjaan:**
  1. Ubah `userModel.recordFailedAttempt(userId)` di `models/userModel.js` agar melakukan inkremen SQL atomik dalam satu `UPDATE` (`failed_attempts = COALESCE(failed_attempts, 0) + 1`, sekaligus mengeset `locked_until = CASE WHEN COALESCE(failed_attempts, 0) + 1 >= 5 THEN DATE_ADD(NOW(), INTERVAL 15 MINUTE) ELSE locked_until END`) lalu membaca kembali `failed_attempts, locked_until` untuk mengembalikan `{ isLocked, lockedUntil, attemptsLeft }`.
  2. Tambahkan konstanta `DUMMY_PASSWORD_HASH` (cost bcrypt 10 valid) di `services/authService.js`; saat `!user` pada `authenticateAdmin()`, wajib panggil `await hasher.compare(input.password, DUMMY_PASSWORD_HASH)` sebelum mengembalikan HTTP `401`.
  3. Hapus bocoran sisa percobaan dari `handleFailedLoginAttempt()` sehingga pesan error gagal login selalu generik (`'Kombinasi email atau kata sandi tidak valid.'`).
  4. Sesuai Keputusan 1a, samakan respons saat akun baru terkunci (kegagalan ke-5) maupun saat `isAccountLocked(user)` aktif menjadi `statusCode: 401` dan `error: 'Kombinasi email atau kata sandi tidak valid.'` untuk klien, sambil tetap menyertakan metadata internal (`status: 'locked'`, `justLocked`, `email`, `remainingMinutes`) agar `authController.login()` tetap mencatat log server via `logLockedLogin()` (`logger.warn`).
- **Kontrak Data Eksplisit:**
  - `userModel.recordFailedAttempt(userId)`: menerima `userId` (`number`), mengembalikan `{ isLocked: boolean, lockedUntil: Date|string|null, attemptsLeft: number }`.
  - Pesan gagal login klien: `'Kombinasi email atau kata sandi tidak valid.'` (bebas substring `Sisa kesempatan` dan bebas status kunci akun).
  - Status HTTP klien saat salah kredensial maupun saat akun terkunci: `401` (Keputusan 1a).
- **Referensi Pola:** `services/authService.js` L137-165 (`authenticateAdmin`) & `controllers/admin/authController.js` L34-40 (`logLockedLogin`).
- **Batasan Negatif:** Jangan mengubah kontrak `changeAdminPassword`, jangan mengubah logika `establishAuthenticatedSession` atau tabel `users`, dan jangan menyentuh `routes/adminRoutes.js` pada task ini.
- **Skill:** `security-and-hardening`, `debugging-and-error-recovery`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch2-services.js`
  - `node --test tests/test-security-hardening-admin.js`

### T-577 `[Tier: Argon Medium]` - Validasi Magic Bytes Upload Non-Sharp & Re-encode PNG di `uploadMiddleware.js`
- **File Terdampak:** `middleware/uploadMiddleware.js`, `services/settingMediaService.js`
- **Akar Masalah:** `mediaFilter` di `middleware/uploadMiddleware.js` L58-75 hanya memeriksa ekstensi dan `file.mimetype` dari klien; `saveVideoFile` (L167), `saveDocumentFile` (L176), serta `saveSettingUpload` (L217-227 untuk `.ico` & `.png`) langsung menyimpan byte mentah tanpa memeriksa signature biner atau memproses ulang `.png` melalui Sharp.
- **Langkah Pengerjaan:**
  1. Tambahkan helper `readFileHeaderBytes(source, byteLength = 64)` di `middleware/uploadMiddleware.js` untuk membaca header awal secara hemat memori baik dari `Buffer` maupun path file sementara (`fs.promises.open` + `handle.read`).
  2. Implementasikan fungsi `validateMagicBytes(headerBuf, expectedKind)` untuk:
     - `pdf`: prefix `%PDF-` (`0x25 0x50 0x44 0x46 0x2D`)
     - `mp4`: ASCII `ftyp` pada offset `4..7` (`0x66 0x74 0x79 0x70`) dengan ukuran box `>= 8`
     - `webm`: header EBML `0x1A 0x45 0xDF 0xA3` pada offset `0..3`
     - `png`: signature 8-byte `0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A`
     - `ico`: `0x00 0x00 0x01 0x00` pada offset `0..3` dan jumlah entry direktori ikon (`readUInt16LE(4)`) `>= 1` serta ukuran buffer `>= 6 + count * 16` (Keputusan 4a).
  3. Panggil validasi magic bytes pada `saveVideoFile()`, `saveDocumentFile()`, dan `saveSettingUpload()`; apabila `source` berupa path temp file (`typeof source === 'string'`) dan ditolak, panggil `await cleanupTempFile({ path: source })` sebelum melempar Error.
  4. Pada `saveSettingUpload()` untuk `.png`, validasi signature PNG lalu proses ulang buffer melalui `sharp(file.buffer).resize(800, 800, { fit: 'inside', withoutEnlargement: true }).png({ compressionLevel: 9 }).toBuffer()` sebelum `storage.save()`. Pastikan error dari `saveSettingUpload()` dipetakan ke `SettingValidationError` (HTTP `400`) di `services/settingMediaService.js`.
- **Kontrak Data Eksplisit:**
  - Magic bytes: PDF `25 50 44 46 2D`, MP4 offset 4 `66 74 79 70`, WebM `1A 45 DF A3`, PNG `89 50 4E 47 0D 0A 1A 0A`, ICO `00 00 01 00` + `imageCount >= 1`.
  - Error pesan Bahasa Indonesia jelas (tanpa path disk server), melempar `Error` dari `uploadMiddleware.js` dan `SettingValidationError` di `settingMediaService.js`.
- **Referensi Pola:** `cleanupTempFile` & `readFaviconSourceBuffer` di `middleware/uploadMiddleware.js` L89-91 & L232-252.
- **Batasan Negatif:** Jangan mengubah preset dimensi `DIMENSION_PRESETS`, jangan mengizinkan SVG (`isSvgUpload` tetap menolak), dan jangan mengedit controller lain di luar error mapping setting.
- **Skill:** `security-and-hardening`, `api-and-interface-design`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-security-audit-fixes.js`
  - `node --test tests/test-security-hardening-admin.js`

### T-578 `[Tier: Hydrogen Medium]` - Hapus `onerror` Inline & Query `?_csrf=` pada Client JS Admin
- **File Terdampak:** `public/js/admin-dropdown.js`, `public/js/admin-editor.js`, `public/js/admin.js`
- **Akar Masalah:** `public/js/admin-dropdown.js` L379 menyisipkan atribut `onerror="this.style.display='none'"` dalam template HTML string yang melanggar `script-src-attr` ketat; `public/js/admin-editor.js` L22 mengirim token CSRF via `?_csrf=` query string; `public/js/admin.js` L974-986 menyuntikkan `?_csrf=` ke seluruh atribut `action` form admin.
- **Langkah Pengerjaan:**
  1. Di `public/js/admin-dropdown.js` L379, hapus atribut `onerror="this.style.display='none'"` dari tag `<img>` pada `.eu-dd-item-media`; tambahkan listener fase *capture* pada `panel` di `bindEvents(dd)` (`panel.addEventListener('error', ..., true)`) untuk menyembunyikan `<img>` di dalam `.eu-dd-item-media` saat gagal dimuat.
  2. Di `public/js/admin-editor.js` L19-69 (`uploadImageHandler`), ubah `uploadUrl` menjadi `/admin/posts/upload-image` (tanpa query `?_csrf=`) dan kirim token melalui `xhr.setRequestHeader('X-CSRF-Token', csrfToken)` sesudah `xhr.open('POST', uploadUrl)` (serta sertakan `formData.append('_csrf', csrfToken)` sebagai cadangan field).
  3. Di `public/js/admin.js` L954-987 (`injectCsrfIntoForm`), pertahankan sinkronisasi `<input type="hidden" name="_csrf">` dan wrapper `window.fetch` header `X-CSRF-Token`, lalu **hapus seluruh blok** yang menambahkan atau menulis `?_csrf=` ke atribut `action` form (L974-986).
- **Kontrak Data Eksplisit:**
  - `admin-dropdown.js`: tidak ada string `onerror=` di seluruh berkas; `img` error disembunyikan lewat `addEventListener('error', ..., true)`.
  - `admin-editor.js`: endpoint `POST /admin/posts/upload-image` tanpa query string; header `X-CSRF-Token: <csrfToken>`.
  - `admin.js`: `form.getAttribute('action')` tidak dimodifikasi dengan `?_csrf=`; `input[name="_csrf"]` tetap disinkronkan.
- **Referensi Pola:** `public/js/admin.js` L916-924 (global capture error listener untuk `.adm-img-fallback`) & `public/js/media-upload-queue.js` L63 (header `X-CSRF-Token`).
- **Batasan Negatif:** Jangan mengubah behavior visual dropdown, TinyMCE toolbar/plugins, maupun modal About/SweetAlert2 di `admin.js`.
- **Skill:** `frontend-ui-engineering`, `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-security-hardening-admin.js`

### T-579 `[Tier: Hydrogen Medium]` - Konversi Tombol Logout Menjadi `<form>` POST-Only & Styling Aman
- **File Terdampak:** `views/partials/admin-header.ejs`, `views/admin/403.ejs`, `public/css/admin/base-shell.css`, `public/css/admin/page-auth.css`
- **Akar Masalah:** `views/partials/admin-header.ejs` L273 dan `views/admin/403.ejs` L37 masih merender tautan `<a href="/admin/logout">` yang bergantung pada endpoint `GET /admin/logout` dan rentan logout CSRF.
- **Langkah Pengerjaan:**
  1. Di `views/partials/admin-header.ejs` L273-279, ganti `<a href="/admin/logout" class="user-signout-btn" ...>` menjadi `<form action="/admin/logout" method="POST" class="user-signout-form">` berisi `<input type="hidden" name="_csrf" value="<%= typeof csrfToken !== 'undefined' ? csrfToken : '' %>">` dan `<button type="submit" class="user-signout-btn" data-tooltip="Keluar dari sesi admin" title="Keluar dari sesi admin" aria-label="Keluar dari sesi admin">` berisi ikon SVG existing dengan `aria-hidden="true"`.
  2. Di `views/admin/403.ejs` L37, ganti `<a href="/admin/logout" class="err403-logout-link">Keluar</a>` menjadi `<form action="/admin/logout" method="POST" class="err403-logout-form">` berisi `<input type="hidden" name="_csrf" value="<%= typeof csrfToken !== 'undefined' ? csrfToken : '' %>">` dan `<button type="submit" class="err403-logout-link">Keluar</button>`.
  3. Di `public/css/admin/base-shell.css`, tambahkan `cursor: pointer;` pada `.user-signout-btn` (dan `.user-signout-form { display: inline-flex; margin: 0; }`) agar `<button>` tampil identik dengan tautan sebelumnya termasuk tooltip saat sidebar terlipat.
  4. Di `public/css/admin/page-auth.css`, tambahkan `.err403-logout-form { display: inline; margin: 0; }` dan reset button (`background: transparent; border: none; padding: 0; font: inherit; cursor: pointer;`) pada `.err403-logout-link` (serta state `:focus-visible` dengan token CSS dari `public/css/admin/tokens.css`, tanpa hex mentah).
- **Kontrak Data Eksplisit:**
  - Kedua form memakai `action="/admin/logout"`, `method="POST"`, field `_csrf`, dan class `.user-signout-btn` / `.err403-logout-link` yang tetap utuh.
  - Tidak ada `style="..."`, warna hex mentah, atau handler JS inline.
- **Referensi Pola:** `public/css/admin/base-shell.css` L243-259 (`.user-signout-btn`) & `public/css/admin/page-auth.css` L89-97 (`.err403-logout-link`).
- **Batasan Negatif:** Jangan mengubah layout header, navigasi sidebar, maupun warna token di `public/css/admin/tokens.css`.
- **Skill:** `frontend-ui-engineering`, `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint:views`
  - `npm run lint`

### T-580 `[Tier: Hydrogen Medium]` - Hapus `?_csrf=` & Tambah Hidden `_csrf` Views Multipart Batch 1 (Banners & Brands)
- **File Terdampak:** `views/admin/banners/create.ejs`, `views/admin/banners/edit.ejs`, `views/admin/brands/create.ejs`, `views/admin/brands/edit.ejs`
- **Langkah Pengerjaan:**
  1. Hapus `?_csrf=<%= csrfToken %>` dari atribut `action` form pada keempat template (`banners/create.ejs` L19, `banners/edit.ejs` L19, `brands/create.ejs` L19, `brands/edit.ejs` L19).
  2. Sisipkan `<input type="hidden" name="_csrf" value="<%= csrfToken %>">` tepat di dalam tag `<form>` pada keempat template multipart tersebut agar unggahan SSR tetap menyertakan field `_csrf`.
- **Kontrak Data Eksplisit:** Setiap `<form ... enctype="multipart/form-data">` memiliki `action` bersih tanpa query string dan tepat satu `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`.
- **Referensi Pola:** `views/admin/about/index.ejs` L16-17 (setelah dibersihkan: form multipart + hidden `_csrf`).
- **Batasan Negatif:** Jangan mengubah field input lain, class CSS, maupun atribut validasi form.
- **Skill:** `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint:views`

### T-581 `[Tier: Hydrogen Medium]` - Hapus `?_csrf=` & Tambah Hidden `_csrf` Views Multipart Batch 2 (Posts & Products)
- **File Terdampak:** `views/admin/posts/create.ejs`, `views/admin/posts/edit.ejs`, `views/admin/products/create.ejs`, `views/admin/products/edit.ejs`
- **Langkah Pengerjaan:**
  1. Hapus `?_csrf=<%= csrfToken %>` dari atribut `action` form pada keempat template (`posts/create.ejs` L17, `posts/edit.ejs` L17, `products/create.ejs`, `products/edit.ejs`).
  2. Sisipkan `<input type="hidden" name="_csrf" value="<%= csrfToken %>">` tepat di dalam tag `<form>` pada keempat template multipart tersebut.
- **Kontrak Data Eksplisit:** Setiap `<form ... enctype="multipart/form-data">` memiliki `action` bersih tanpa `?_csrf=` dan memuat `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`.
- **Referensi Pola:** `views/admin/hero-banners/index.ejs` L53 (penempatan hidden `_csrf` pada form multipart).
- **Batasan Negatif:** Jangan mengubah field TinyMCE, SEO panel, maupun variant/size-table partial.
- **Skill:** `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint:views`

### T-582 `[Tier: Hydrogen Medium]` - Hapus `?_csrf=` Views Batch 3 (Media, Banners, Brands, Posts Index)
- **File Terdampak:** `views/admin/media/index.ejs`, `views/admin/banners/index.ejs`, `views/admin/brands/index.ejs`, `views/admin/posts/index.ejs`
- **Langkah Pengerjaan:**
  1. Hapus `?_csrf=<%= csrfToken %>` dari seluruh atribut `action` form pada keempat template (`media/index.ejs` 3 form termasuk `mediaLibraryUploadForm`, `banners/index.ejs` 2 form, `brands/index.ejs` 2 form, `posts/index.ejs` 1 form).
  2. Pastikan `mediaLibraryUploadForm` di `views/admin/media/index.ejs` L137 menyertakan `<input type="hidden" name="_csrf" value="<%= csrfToken %>">` (dan verifikasi seluruh form delete/toggle lain pada 4 berkas ini sudah memiliki hidden `_csrf`).
- **Kontrak Data Eksplisit:** Zero substring `_csrf=` pada 4 file; seluruh form POST memuat `input[name="_csrf"]`.
- **Referensi Pola:** `views/admin/brands/index.ejs` L22 (`<input type="hidden" name="_csrf" value="<%= csrfToken %>">`).
- **Batasan Negatif:** Jangan mengubah markup tabel, atribut `data-confirm-delete`, atau queue upload JS.
- **Skill:** `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint:views`

### T-583 `[Tier: Hydrogen Medium]` - Hapus `?_csrf=` Views Batch 4 (Kategori Produk & Baris Produk)
- **File Terdampak:** `views/admin/product-categories/create.ejs`, `views/admin/product-categories/edit.ejs`, `views/admin/product-categories/index.ejs`, `views/admin/products/partials/table-rows.ejs`
- **Langkah Pengerjaan:**
  1. Hapus `?_csrf=<%= csrfToken %>` dari seluruh atribut `action` form pada keempat template.
  2. Pastikan setiap form mutasi di keempat file tetap memuat `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`.
- **Kontrak Data Eksplisit:** Zero substring `_csrf=` pada 4 file; seluruh form POST memiliki field `_csrf`.
- **Referensi Pola:** `views/admin/product-categories/create.ejs` L20.
- **Batasan Negatif:** Jangan mengubah kolom tabel, slug display `.adm-slug-text`, atau paginasi AJAX produk.
- **Skill:** `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint:views`

### T-584 `[Tier: Hydrogen Medium]` - Hapus `?_csrf=` Views Batch 5 (Kategori Artikel & Daftar User)
- **File Terdampak:** `views/admin/post-categories/create.ejs`, `views/admin/post-categories/edit.ejs`, `views/admin/post-categories/index.ejs`, `views/admin/users/index.ejs`
- **Langkah Pengerjaan:**
  1. Hapus `?_csrf=<%= csrfToken %>` dari seluruh atribut `action` form pada keempat template.
  2. Pastikan setiap form mutasi di keempat file tetap memuat `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`.
- **Kontrak Data Eksplisit:** Zero substring `_csrf=` pada 4 file; seluruh form POST memiliki field `_csrf`.
- **Referensi Pola:** `views/admin/post-categories/create.ejs` L20.
- **Batasan Negatif:** Jangan mengubah kolom tabel maupun bulk delete checkbox.
- **Skill:** `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint:views`

### T-585 `[Tier: Hydrogen Medium]` - Hapus `?_csrf=` Views Batch 6 (User Forms, Ganti Sandi, Login)
- **File Terdampak:** `views/admin/users/create.ejs`, `views/admin/users/edit.ejs`, `views/admin/change-password.ejs`, `views/admin/login.ejs`
- **Langkah Pengerjaan:**
  1. Hapus `?_csrf=<%= csrfToken %>` dari atribut `action` form pada `users/create.ejs`, `users/edit.ejs`, `change-password.ejs`, dan `login.ejs`.
  2. Verifikasi keempat form tetap memuat `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`.
- **Kontrak Data Eksplisit:** Zero substring `_csrf=` pada 4 file; form login/change-password/users POST tetap menyertakan field `_csrf`.
- **Referensi Pola:** `views/admin/login.ejs` L61.
- **Batasan Negatif:** Jangan mengubah markup alert error login atau field password.
- **Skill:** `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint:views`

### T-586 `[Tier: Hydrogen Medium]` - Hapus `?_csrf=` Views Batch 7 (Inquiries, Leads, About, Contact)
- **File Terdampak:** `views/admin/inquiries/detail.ejs`, `views/admin/leads/index.ejs`, `views/admin/about/index.ejs`, `views/admin/contact/index.ejs`
- **Langkah Pengerjaan:**
  1. Hapus `?_csrf=<%= csrfToken %>` dari seluruh atribut `action` form pada `inquiries/detail.ejs` (3 form), `leads/index.ejs`, `about/index.ejs`, dan `contact/index.ejs`.
  2. Verifikasi seluruh form mutasi di keempat file tetap memiliki `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`.
- **Kontrak Data Eksplisit:** Zero substring `_csrf=` pada 4 file; form multipart `about/index.ejs` tetap mengirim `_csrf` di body form.
- **Referensi Pola:** `views/admin/about/index.ejs` L17.
- **Batasan Negatif:** Jangan mengubah modal About, WhatsApp repeater, atau filter status RFQ.
- **Skill:** `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint:views`

### T-587 `[Tier: Hydrogen Medium]` - Hapus `?_csrf=` Views Batch 8 (Hero Banners, Home Content, Settings, SEO Settings)
- **File Terdampak:** `views/admin/hero-banners/index.ejs`, `views/admin/home-content/index.ejs`, `views/admin/settings/index.ejs`, `views/admin/seo-settings/index.ejs`
- **Langkah Pengerjaan:**
  1. Hapus `?_csrf=<%= csrfToken %>` dari seluruh atribut `action` form pada keempat template.
  2. Verifikasi keempat template (termasuk form multipart `hero-banners/index.ejs` dan `settings/index.ejs`) tetap menyertakan `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`.
- **Kontrak Data Eksplisit:** Zero substring `_csrf=` pada seluruh direktori `views/`.
- **Referensi Pola:** `views/admin/settings/index.ejs` L11.
- **Batasan Negatif:** Jangan mengubah field pengaturan SEO, favicon, atau konten homepage.
- **Skill:** `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint:views`
  - `npm run lint:i18n`

### T-588 `[Tier: High]` - Hardening `csrfMiddleware.js` (`timingSafeEqual` & Split Init/Verify), Hapus `GET /admin/logout`, & Helmet CSP Ketat
- **File Terdampak:** `middleware/csrfMiddleware.js`, `app.js`, `routes/adminRoutes.js`
- **Akar Masalah:** `csrfMiddleware.js` L64 & L68 menerima `req.query._csrf` dan memakai `===`; `app.js` L50-51 mengizinkan `'unsafe-inline'` pada `scriptSrc` & `scriptSrcAttr`, serta L126 menjalankan verifikasi CSRF tunggal sebelum `multer`; `routes/adminRoutes.js` L31 masih membuka `GET /admin/logout`.
- **Langkah Pengerjaan:**
  1. Di `middleware/csrfMiddleware.js`:
     - Tambahkan helper `tokensEqualConstantTime(a, b)` memakai `crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'))` dengan penjagaan tipe string non-kosong dan `bufA.length === bufB.length`.
     - Hapus `...toTrimmedTokenList(req.query?._csrf)` dari `resolveIncomingToken()`.
     - Pisahkan menjadi `initCsrfToken(req, res, next)` (menjalankan `ensureCsrfToken(req, res)` lalu `next()`) dan `verifyCsrfToken(req, res, next)` (asinkron: memverifikasi token pada method non-SAFE; jika invalid dan terdapat `req.file` atau `req.files`, memanggil `cleanupTempFile` sebelum mengirim `403`). Pertahankan ekspor `csrfProtection` (gabungan `initCsrfToken` + `verifyCsrfToken`) untuk kompatibilitas unit test yang mengimpornya langsung.
  2. Di `app.js`:
     - Pada Helmet `contentSecurityPolicy.directives`: ubah `scriptSrc` menjadi `["'self'", 'https://challenges.cloudflare.com']` dan `scriptSrcAttr` menjadi `["'none'"]` tanpa nonce (Keputusan 5a).
     - Ganti `app.use(csrfProtection)` (L126) dengan `app.use(initCsrfToken)` agar `res.locals.csrfToken` dan cookie `_csrf_token` selalu tersedia di seluruh rute, serta pasang `verifyCsrfToken` pada mount `publicRoutes` (`app.use(['/en', '/'], publicCacheMiddleware, verifyCsrfToken, publicRoutes)`).
  3. Di `routes/adminRoutes.js`:
     - Hapus `router.get('/logout', requireAuth, authController.logout)` (L31), pertahankan `router.post('/logout', ...)`.
     - Terapkan `verifyCsrfToken` sebelum handler untuk seluruh rute mutasi non-multipart (atau guard router berbasis daftar eksak 14 rute multipart sehingga request `multipart/form-data` palsu ke rute non-multer tetap langsung ditolak `403`), DAN pasang `verifyCsrfToken` **tepat sesudah** middleware `uploadMedia`/`uploadLargeMedia` pada seluruh **14 rute multipart** (L51, 55, 63, 65, 84, 88, 102, 103, 106, 119-128, 142, 145, 151, 174) (Keputusan 2a).
- **Kontrak Data Eksplisit:**
  - Header CSP: `script-src 'self' https://challenges.cloudflare.com; script-src-attr 'none'`.
  - CSRF sources: hanya `req.body._csrf`, `req.headers['x-csrf-token']`, `req.headers['csrf-token']`; `?_csrf=` ditolak `403`.
  - `GET /admin/logout` mengembalikan `404` (dari `notFoundHandler`).
  - Temp file dari `uploadLargeMedia` / `uploadMedia` wajib bersih (`cleanupTempFile`) bila `verifyCsrfToken` menolak request multipart dengan `403`.
- **Referensi Pola:** `middleware/csrfMiddleware.js` L40-70 & `routes/adminRoutes.js` L51-174.
- **Batasan Negatif:** Jangan menghapus header `X-Robots-Tag` / `Cache-Control: no-store` di `/admin`, jangan memindahkan `sessionMiddleware` ke rute publik, dan jangan melewatkan verifikasi CSRF untuk request `multipart/form-data` ke rute non-multer.
- **Skill:** `security-and-hardening`, `api-and-interface-design`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `node --test tests/test-modul13-seo-audit.js`

### T-589 `[Tier: Argon Medium]` - Unit & HTTP Test Hardening (Auth, CSRF, CSP, Logout, Magic Bytes)
- **File Terdampak:** `tests/test-admin-batch2-services.js`, `tests/test-security-hardening-admin.js`, `tests/test-security-audit-fixes.js`, `tests/test-revisi-admin-v2-kelompok-a.js`
- **Langkah Pengerjaan:**
  1. Di `tests/test-admin-batch2-services.js`: sesuaikan mock `recordFailedAttempt` (L78-100), uji dummy `bcrypt.compare` saat user tidak ditemukan (`authenticateAdmin`), uji pesan error generik tanpa `Sisa kesempatan`, dan perbarui ekspektasi status lock menjadi HTTP `401` + pesan generik (Keputusan 1a).
  2. Di `tests/test-security-hardening-admin.js`: tambahkan uji penolakan `GET /admin/logout` (`404`), uji CSRF menolak query string `?_csrf=` dengan `403`, uji upload multipart dengan `_csrf` di body/header `X-CSRF-Token`, serta uji konkurensi/atomik `userModel.recordFailedAttempt`.
  3. Di `tests/test-security-audit-fixes.js`: tambahkan uji penolakan magic bytes palsu (teks/HTML/ELF disamarkan sebagai `.mp4`, `.webm`, `.pdf`, `.png`, `.ico` pada `saveVideoFile`, `saveDocumentFile`, dan `saveSettingUpload`) termasuk verifikasi cleanup temp file `uploadLargeMedia` dan re-encode PNG `saveSettingUpload`.
  4. Di `tests/test-revisi-admin-v2-kelompok-a.js`: perbarui assertion L159 dari `script-src-attr 'self' 'unsafe-inline'` menjadi `script-src 'self' https://challenges.cloudflare.com` & `script-src-attr 'none'`, serta ubah request `?_csrf=` pada L102, 116, 188, 226 agar mengirim token lewat `X-CSRF-Token` atau body multipart.
- **Kontrak Data Eksplisit:** Seluruh assertion di keempat berkas test hijau tanpa melewati atau melemahkan pengecekan keamanan.
- **Referensi Pola:** `tests/test-security-audit-fixes.js` L160-202 (pola uji penolakan upload & cleanup artefak).
- **Batasan Negatif:** Jangan melemahkan assertion security existing di `test-security-hardening-admin.js` maupun `test-security-audit-fixes.js`.
- **Skill:** `test-driven-development`, `security-and-hardening`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch2-services.js tests/test-security-hardening-admin.js tests/test-security-audit-fixes.js`
  - `node tests/test-revisi-admin-v2-kelompok-a.js`

### T-590 `[Tier: Hydrogen Medium]` - Sinkronisasi Test HTTP Admin Legacy Batch 1
- **File Terdampak:** `tests/test-admin-http.js`, `tests/test-admin-crud.js`, `tests/test-revisi-admin-v1.js`
- **Langkah Pengerjaan:**
  1. Perbarui seluruh pemanggilan mutasi HTTP di `test-admin-http.js` (L211, 241, 272, 298) dan `test-revisi-admin-v1.js` (L138, 166, 194) agar tidak lagi menyematkan `?_csrf=` pada URL, melainkan mengirim header `X-CSRF-Token` dan/atau field `_csrf` di body form.
  2. Verifikasi `test-admin-crud.js` tetap kompatibel dengan form non-query CSRF dan tidak memakai `GET /admin/logout`.
- **Kontrak Data Eksplisit:** Zero pengiriman `?_csrf=` pada query string request uji; header `X-CSRF-Token` atau body `_csrf` digunakan konsisten.
- **Referensi Pola:** `tests/test-admin-bulk-delete-http.js` L33-36 (pengiriman cookie `_csrf_token` + header `X-CSRF-Token`).
- **Batasan Negatif:** Jangan menonaktifkan atau menghapus skenario CRUD maupun pengecekan error di ketiga berkas test.
- **Skill:** `test-driven-development`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run test:admin-http`

### T-591 `[Tier: Hydrogen Medium]` - Sinkronisasi Test HTTP Admin Legacy Batch 2
- **File Terdampak:** `tests/test-revisi-admin-v2-kelompok-b.js`, `tests/test-revisi-admin-v2-kelompok-c.js`, `tests/test-product-detail-redesign-qa.js`
- **Langkah Pengerjaan:**
  1. Di `test-revisi-admin-v2-kelompok-b.js` (L102, 109, 130, 156, 192) dan `test-revisi-admin-v2-kelompok-c.js` (L94): ganti pengiriman `?_csrf=` pada URL endpoint upload/create dengan header `X-CSRF-Token` (dan `_csrf` di body `FormData` bila perlu).
  2. Di `test-product-detail-redesign-qa.js` (L268): perbarui assertion HTML form agar memeriksa keberadaan `<input type="hidden" name="_csrf"` (bukan `_csrf=` di atribut `action`).
- **Kontrak Data Eksplisit:** Zero `?_csrf=` query string pada request valid; form HTML diverifikasi memiliki hidden input `_csrf`.
- **Referensi Pola:** `tests/test-admin-bulk-delete-3mod-http.js` L31-42.
- **Batasan Negatif:** Jangan melonggarkan assertion status HTTP atau validasi produk/artikel yang ada.
- **Skill:** `test-driven-development`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node tests/test-revisi-admin-v2-kelompok-b.js`
  - `node tests/test-revisi-admin-v2-kelompok-c.js`

### T-592 `[Tier: Argon Medium]` - E2E Playwright Hardening & Regresi Penuh (ID & EN, 320px-1440px)
- **File Terdampak:** `tests/e2e/admin-security-hardening.spec.js`
- **Langkah Pengerjaan:**
  1. Perluas `tests/e2e/admin-security-hardening.spec.js` untuk menguji:
     - Header CSP bebas `'unsafe-inline'` pada `script-src` & `script-src-attr` dan 0 error konsol/CSP violation saat membuka dashboard, dropdown `.eu-dd`, form produk/artikel (TinyMCE upload gambar via `X-CSRF-Token`), serta halaman `/admin/403`.
     - Klik tombol logout berbasis `<form>` di `admin-header.ejs` dan `403.ejs` berhasil mengakhiri sesi (`POST /admin/logout`), sementara `GET /admin/logout` ditolak (`404`).
     - Submisi form multipart tanpa/salah token CSRF ditolak `403` tanpa menyisakan file temp; upload magic bytes palsu ditolak bersih.
     - Alur publik form RFQ (`/contact` & `/en/contact`) dan login/CRUD admin pada viewport `320px` dan `1440px` dengan 0 console error.
  2. Jalankan gerbang kualitas penuh (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm test`, dan Playwright suite terkait).
- **Kontrak Data Eksplisit:** 0 `console.error`, 0 `pageerror`, 0 CSP violation event, status HTTP `200`/`302`/`403`/`404` sesuai skenario uji di viewport `320x800` dan `1440x900`.
- **Referensi Pola:** `tests/e2e/admin-security-hardening.spec.js` L127-210 (setup browser, monitoring console/network, dan uji 320px/1440px).
- **Batasan Negatif:** Jangan mengubah halaman publik/homepage; pastikan seluruh data/user sementara dibersihkan pada blok `afterAll`.
- **Skill:** `browser-testing-with-devtools`, `test-driven-development`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `npm test`
  - `npx playwright test tests/e2e/admin-security-hardening.spec.js`

---

## 5. Dampak Ukuran Modul Spesifikasi (~8 KB Limit)

Pemeriksaan ukuran berkas modul saat ini (sebelum Merge):
- `.agents/tech/seo-security.md`: **7.884 byte** (sangat dekat dengan batas ~8 KB). Penambahan detail CSP ketat dan arsitektur split CSRF `initCsrfToken` / `verifyCsrfToken` akan melampaui 8 KB. **Usulan:** Saat Tahap Merge, ringkas narasi pengulangan pada Bagian 3/5 atau pecah kontrak CSP & CSRF menjadi sub-modul baru `.agents/tech/security-csp-csrf.md` (dan tautkan dari `INDEX.md`, selama `INDEX.md` <= 60 baris, saat ini 58 baris).
- `.agents/prd/admin-cms.md`: **7.871 byte** (mendekati batas ~8 KB). Pembaruan `FR-01` & `FR-02` hampir netral ukurannya jika menimpa kalimat lama dengan ringkas (~7.9 KB); perlu menjaga penulisan padat agar tidak menembus 8 KB.
- `.agents/tech/admin-ui.md`: **7.813 byte** (mendekati batas ~8 KB). **Usulan:** Catat penghapusan `onerror` inline dropdown `.eu-dd` pada `.agents/tech/admin-ui-dropdown.md` (sub-modul khusus dropdown yang sudah ada) alih-alih memperbesar `tech/admin-ui.md`, dan simpan catatan form tombol logout secara ringkas di `tech/admin-cms.md` / `tech/admin-ui-css.md`.
- `.agents/tech/media-library.md`: **7.307 byte** (aman bila penambahan magic bytes ditulis ringkas <= 400 byte dan merujuk detail header ke `tech/settings-assets.md` atau helper terpusat).
- Modul lain (`prd/seo-security.md` 6.986 B, `tech/admin-auth-security.md` 6.741 B, `tech/admin-cms.md` 5.579 B, `tech/ci-cd-seeding.md` 3.550 B, `tech/settings-assets.md` 2.815 B) aman di bawah 8 KB.

---

## 6. Rencana CLOSE (Setelah Seluruh Task `[DONE]`)

1. Jalankan regresi penuh (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm test`, `npx playwright test tests/e2e/admin-security-hardening.spec.js`, dan `npm audit --omit=dev --audit-level=high`).
2. Hapus seluruh penanda `[PENDING T-xxx]` dan perbarui tanggal verifikasi menjadi tanggal eksekusi Close pada:
   - `.agents/prd/seo-security.md`, `.agents/tech/seo-security.md` (atau sub-modul baru bila dipecah)
   - `.agents/prd/admin-cms.md`, `.agents/tech/admin-cms.md`, `.agents/tech/admin-auth-security.md`
   - `.agents/tech/settings-assets.md`, `.agents/tech/media-library.md`, `.agents/tech/admin-ui-dropdown.md`, `.agents/tech/ci-cd-seeding.md`
   - `.agents/INDEX.md`
3. Pindahkan `changes/2026-12-14_security-hardening-audit.md` ke `.agents/archive/` dan arsipkan `T-575`..`T-592` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md`.
4. Tambahkan 1 baris entri di `.agents/CHANGELOG.md`:
   `- 2026-12-14 | Hardening keamanan menyeluruh: CSP tanpa unsafe-inline, upgrade multer 2.x & blocking CI audit, anti-enumerasi login & recordFailedAttempt atomik, POST-only logout, CSRF timingSafeEqual tanpa query string, serta validasi magic bytes upload | T-575..T-592`
