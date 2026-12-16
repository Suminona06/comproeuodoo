# Proposal Perubahan: Security Hardening, Validasi Terpusat & Pembersihan Kode Legacy

Tanggal: 2026-12-16
Status: MERGED TO SPEC (Tahap 3 Selesai pada 2026-12-16; Keputusan Terkunci: `1a, 2a, 3a, 4b, 5b`; Siap Implementasi per Task `T-593`..`T-608` di Sesi Terpisah)
Nomor Task Berikutnya: `T-593` s/d `T-608` (melanjutkan arsip `T-01`..`T-592` di `.agents/3-TASKS.md`)

---

## 1. Konteks
Audit keamanan pasca-hardening sesi/CSP menemukan celah operasional: `generalLimiter` belum aktif di rute publik, `trust proxy` masih hardcoded `1`, validasi payload belum terpusat dengan skema (termasuk batas 72 byte bcrypt), kebocoran `err.message` mentah di 10 controller admin, bug double `decodeURIComponent` pada toast admin berkarakter `%`, serta kode legacy `lead*` dan password seed fallback yang berisiko.
Proposal ini menutup celah tersebut secara terstruktur, menambah defense-in-depth (sanitasi baca artikel, `rel="noopener noreferrer"` menyeluruh di admin, bcrypt cost `12` dengan *transparent rehash* saat login), serta menghapus kode dan tabel legacy `leads` melalui migrasi baru `030`.
Homepage publik (`views/public/index.ejs`, `views/partials/home/*`, `public/js/home.js`), isi konten CMS database produksi, serta berkas migrasi SQL historis (`001`..`029`) dibekukan dan tidak diubah.

---

## 2. Delta Spesifikasi per Modul

### A. Bug Murni (Tanpa Perubahan Spek)
- **Double `decodeURIComponent` pada Flash Toast Admin (`public/js/admin.js`):** *(tanpa perubahan spek)*.
  - **Dugaan Akar Masalah (terverifikasi pada kode):** `public/js/admin.js:635-655` membaca query `?success=` dan `?error=` via `new URLSearchParams(window.location.search).get(...)` yang sudah melakukan URL-decoding otomatis, lalu memanggil `decodeURIComponent(qSuccess)` (baris 640) dan `decodeURIComponent(qError)` (baris 648) untuk kedua kalinya. Pesan validasi yang mengandung tanda `%` literal (mis. `"wajib tepat 100%"` dari `services/settingService.js`) langsung melempar `URIError: URI malformed` dan menghentikan listener toast.
  - **Perbaikan Target:** Teruskan `qSuccess` dan `qError` langsung ke `adminToast(...)` tanpa `decodeURIComponent(...)`. Pemanggilan `decodeURIComponent(data)` untuk atribut `data-*` modal About (`public/js/admin.js:873,880,887`) dipertahankan utuh.

### B. Modul SEO & Keamanan (`prd/seo-security.md`, `tech/seo-security.md`, `tech/security-csp-csrf.md`)
- **`prd/seo-security.md` (lanjut dari `FR-50` di domain SEO):**
  - **Kondisi Lama:** Seksi *Proteksi Keamanan Aplikasi* hanya mencantumkan batas rate limiter `loginLimiter` dan `leadLimiter`, serta sanitasi HTML saat simpan.
  - **Kondisi Baru:**
    - Tambah **`FR-51: Rate Limiting Rute Publik & Konfigurasi Trust Proxy`**: Endpoint publik (termasuk pencarian `LIKE` di `/products?search=...` dan `/news?search=...`) dilindungi `generalLimiter` (120 req/menit per IP) tanpa menghitung aset statis, konfigurasi `TRUST_PROXY` berbasis environment (default `1`, produksi `2` bila di belakang Cloudflare + cPanel), menggunakan `MemoryStore` untuk Passenger single-worker (`Keputusan 1a`).
    - Tambah **`FR-52: Skema Validasi Terpusat & Masking Error Admin`**: Input endpoint kritis (`login`, `users`, `contact`, `settings`, `posts`, `products`) wajib lolos validasi skema terpusat (tipe, batas panjang, password maks 72 byte UTF-8, URL aman bebas `javascript:`/`data:`/`//`), serta seluruh controller admin menyembunyikan detail teknis internal (`err.message` DB/FS) sambil tetap menampilkan pesan validasi bisnis yang terkendali (`Keputusan 2a`).
- **`tech/seo-security.md` & `tech/security-csp-csrf.md`:**
  - **Kondisi Lama:** `app.js` mematok `app.set('trust proxy', 1)` dan belum memasang `generalLimiter`; belum ada lapisan `validators/` berbasis `zod` maupun helper klasifikasi error admin terpusat (`utils/adminError.js`).
  - **Kondisi Baru:** Ringkasan 1 baris di `tech/seo-security.md` yang merujuk ke `tech/security-csp-csrf.md` (menjaga ukuran `tech/seo-security.md` tetap <= 8 KB), sementara rincian kontrak `TRUST_PROXY`, urutan mount `generalLimiter` pasca-`express.static` pada `['/en', '/']` (`MemoryStore`), arsitektur `validators/` (`zod`), dan kontrak masking `utils/adminError.js` lintas seluruh `controllers/admin/` ditulis di `tech/security-csp-csrf.md`.

### C. Modul Admin CMS & Keamanan Auth (`prd/admin-cms.md`, `tech/admin-cms.md`, `tech/admin-auth-security.md`)
- **`prd/admin-cms.md`:**
  - **Kondisi Lama:** `FR-03` dan `FR-23` belum menyebut batas maksimum 72 byte UTF-8 kata sandi maupun cost bcrypt `12`; belum menautkan `FR-52`.
  - **Kondisi Baru:** Perbarui `FR-03` & `FR-23` di tempat untuk menegaskan batas sandi `8` karakter s/d `72` byte UTF-8 (mencegah *silent truncation* bcrypt) dan standar hashing cost `12` dengan upgrade otomatis (*transparent rehash*) saat akun lama berhasil login (`Keputusan 5b`), serta rujuk `FR-52` pada `prd/seo-security.md`. Alias rute `/admin/leads` pada `FR-16` tetap mengarah ke `inquiryController` (bukan kode legacy `lead*`).
- **`tech/admin-cms.md`:**
  - **Kondisi Lama:** Baris 8 menyebut `lead` di daftar refaktor dan baris 25 mencantumkan rute `GET/POST /admin/leads* -> leadController.* (leadService)`.
  - **Kondisi Baru:** Hapus referensi `lead`, `leadController`, `leadService`, `leadModel`, dan `views/admin/leads/` dari `tech/admin-cms.md` lalu pindahkan dokumentasi modul legacy tersebut ke `.agents/archive/deprecated-leads-v1.md`. Perbarui baris `/admin/inquiries*` agar mencatat alias `/admin/leads*` dilayani oleh `inquiryController`.
- **`tech/admin-auth-security.md`:**
  - **Kondisi Lama:** `BCRYPT_SALT_ROUNDS = 10` diduplikasi di `authService.js`, `userService.js`, dan literal `10` di `v2_seed.js`; `DUMMY_PASSWORD_HASH` berbiaya `10`; `ROLES` di `config/constants.js` masih berisi `SUPER_ADMIN: 'super_admin'` tanpa `EDITOR`.
  - **Kondisi Baru:** Konstanta tunggal `BCRYPT_SALT_ROUNDS = 12` dan `ROLES = { SUPERADMIN: 'superadmin', ADMIN: 'admin', EDITOR: 'editor' }` terpusat di `config/constants.js`, digunakan konsisten oleh `authService.js`, `userService.js`, dan `v2_seed.js`; `DUMMY_PASSWORD_HASH` diperbarui ke hash cost `12` agar waktu respons anti-enumerasi tetap seragam; validasi password `<= 72` byte UTF-8 via `zod`; serta *transparent rehash* pada `authService.authenticateAdmin()` yang meng-upgrade hash lama berbiaya `< 12` ke cost `12` setelah login sukses (`Keputusan 5b`).

### D. Modul Admin Products, RFQ, Media Library & Admin UI (`prd/admin-products-rfq.md`, `tech/admin-products-rfq.md`, `prd/media-library.md`, `tech/media-library.md`, `prd/admin-ui.md`, `tech/admin-ui.md`)
- **`tech/admin-products-rfq.md` & `tech/media-library.md`:**
  - **Kondisi Lama:** `inquiryController`, `mediaController`, dan `productController` masih mengembalikan `err.message` mentah pada blok `catch`; tautan `target="_blank"` di `views/admin/inquiries/partials/table-rows.ejs:26` dan `views/admin/inquiries/detail.ejs:73` belum memiliki `rel="noopener noreferrer"`.
  - **Kondisi Baru:** Seluruh blok `catch` mencatat detail error ke `logger.error` dan mengembalikan pesan aman via `utils/adminError.js` (tetap meneruskan error validasi terkendali seperti format/magic-bytes unggahan atau validasi produk); seluruh tautan `target="_blank"` pada modul RFQ wajib menyertakan `rel="noopener noreferrer"`.
- **`tech/admin-ui.md`:**
  - **Kondisi Lama:** Belum mendokumentasikan kewajiban `rel="noopener noreferrer"` pada seluruh tautan `target="_blank"` di panel admin.
  - **Kondisi Baru:** Tambahkan 1 kalimat kontrak bahwa seluruh tautan `target="_blank"` pada `views/admin/**/*.ejs` wajib menyertakan `rel="noopener noreferrer"` (`Keputusan 5b`).
- **`prd/admin-products-rfq.md`, `prd/media-library.md`, `prd/admin-ui.md`:** Tidak ada perubahan fungsional UI/token/layout baru.

### E. Modul Detail Berita (`prd/news-detail.md`, `tech/news-detail.md`)
- **`prd/news-detail.md`:**
  - **Kondisi Lama:** `FR-12B` butir 6 hanya menyebut render HTML TinyMCE pada `.nwd-prose`.
  - **Kondisi Baru:** Tambahkan ketentuan defense-in-depth pada `FR-12B` butir 6 bahwa konten HTML artikel disanitasi ulang saat pembacaan sebelum dirender.
- **`tech/news-detail.md`:**
  - **Kondisi Lama:** `services/publicPostService.js` meneruskan `post.content_id`/`post.content_en` langsung ke `views/public/news-detail.ejs` tanpa sanitasi saat baca.
  - **Kondisi Baru:** `services/publicPostService.js` menjalankan `sanitizeArticleHtml()` saat menyiapkan payload `getPostDetailData()` (meniru pola `services/publicProductDetailHelper.js`), termasuk pembungkusan paragraf teks polos secara aman sebelum sanitasi agar tidak ada HTML mentah tak tersanitasi yang masuk ke `<%- ... %>`.

### F. Modul CI/CD & Seed Snapshot (`tech/ci-cd-seeding.md`)
- **`tech/ci-cd-seeding.md`:**
  - **Kondisi Lama:** `database/seeds/v2_seed.js` memiliki fallback password hardcoded `'AdminEuodoo2026!'` dan selalu menjalankan upsert 3 akun default termasuk `staff.admin@euodoo.com` & `editor@euodoo.com`; berkas legacy `database/seeds/initial_seed.js` dan script `seed:v1` masih ada; tabel legacy `leads` masih ada di database.
  - **Kondisi Baru:**
    - Hapus `initial_seed.js` dan script `seed:v1`.
    - Tambah migrasi baru idempoten `database/migrations/030_drop_legacy_leads_table.sql` (`DROP TABLE IF EXISTS leads;`) tanpa mengubah berkas migrasi historis `001`..`029` (`Keputusan 4b`).
    - `v2_seed.js` menggunakan `BCRYPT_SALT_ROUNDS = 12` dan `ROLES` dari `config/constants.js`, menolak berjalan (throw/exit non-zero) jika `NODE_ENV=production` dan `ADMIN_DEFAULT_PASSWORD` kosong, tetap mengizinkan fallback di dev/test, serta pada `NODE_ENV=production` tidak menghidupkan ulang akun `staff.admin`/`editor` yang telah dihapus (bila tabel `users` sudah memiliki akun maka seed user dilewati; bila kosong hanya membuat 1 akun superadmin awal) (`Keputusan 3a`).

---

## 3. Keputusan Terkunci (Ditetapkan Azis pada 2026-12-16)

| # | Topik | Keputusan Terpilih | Ringkasan Implementasi |
| :-: | :--- | :--- | :--- |
| 1 | Topologi `trust proxy` & Store Rate Limiter | **1a** | `TRUST_PROXY` via env (default `1`, produksi `2` untuk Cloudflare + cPanel) + tetap `MemoryStore` (Passenger 1 worker). |
| 2 | Cakupan Sanitasi `err.message` Controller Admin | **2a** | Terapkan sanitasi `err.message` via `utils/adminError.js` di **seluruh** `controllers/admin/` (seluruh 10 controller yang bocor). |
| 3 | Perilaku `v2_seed.js` & Akun Default | **3a** | Tolak `NODE_ENV=production` tanpa `ADMIN_DEFAULT_PASSWORD`; fallback dev/test tetap aktif; di produksi skip seed user jika tabel `users` sudah terisi, atau hanya seed 1 superadmin awal jika kosong. |
| 4 | Nasib Tabel Database `leads` | **4b** | Hapus kode/view/test/konstanta legacy `lead*` sekaligus tambah migrasi baru idempoten `database/migrations/030_drop_legacy_leads_table.sql` (`DROP TABLE IF EXISTS leads;`). |
| 5 | `rel="noopener noreferrer"` & Migrasi Hash Bcrypt 12 | **5b** | Tambah `rel="noopener noreferrer"` di seluruh 6 view admin `target="_blank"` + *transparent rehash* ke cost `12` saat akun lama (cost `< 12`) berhasil login. |

---

## 4. Rencana Task Final (Medium-Ready, `T-593` s/d `T-608`)

### `T-593` `[Tier: Hydrogen Medium]` Perbaiki Bug Double `decodeURIComponent` Flash Toast Admin (Tanpa Perubahan Spek)
- **File Terdampak (2):** `public/js/admin.js`, `tests/test-admin-toast-decode.js` (baru)
- **Dugaan Akar Masalah:** `URLSearchParams.prototype.get()` di `public/js/admin.js:636-637` sudah melakukan percent-decoding. Memanggil `decodeURIComponent(qSuccess)` (baris 640) dan `decodeURIComponent(qError)` (baris 648) melempar `URIError` saat pesan mengandung `%` literal (mis. `"Total bobot persentase wajib tepat 100%"` dari `services/settingService.js`).
- **Langkah Kerja:**
  1. Pada `public/js/admin.js:639-655`, ubah pemanggilan `adminToast('success', decodeURIComponent(qSuccess))` menjadi `adminToast('success', qSuccess)` dan `adminToast('error', decodeURIComponent(qError))` menjadi `adminToast('error', qError)`.
  2. Pertahankan logika `window.history.replaceState` untuk menghapus query `success`/`error` dari URL.
  3. Buat unit test `tests/test-admin-toast-decode.js` yang memverifikasi simulasi `URLSearchParams` dengan payload `?error=Total%20bobot%20wajib%20tepat%20100%25` dan `?success=Diskon%2050%25%20aktif` tidak melempar `URIError` dan meneruskan teks utuh (`"100%"`, `"50%"`) ke `adminToast`, sekaligus memastikan blok listener `public/js/admin.js:634-656` tidak memanggil `decodeURIComponent`.
- **Kontrak Data Eksplisit:**
  - Input URL query: `?error=Gagal%3A%20wajib%20tepat%20100%25` -> `urlParams.get('error')` = `'Gagal: wajib tepat 100%'` -> diteruskan langsung ke `adminToast('error', qError)` (`textContent`, bebas XSS).
- **Referensi Pola:** `public/js/admin.js` (`showAdminToast` / `adminToast` berbasis `textContent` & DOM API).
- **Batasan Negatif:** DILARANG mengubah `decodeURIComponent(data)` untuk atribut `data-*` modal About pada `public/js/admin.js:873,880,887`. DILARANG mengubah logika UI/CSS toast.
- **Skill Relevan (1):** `debugging-and-error-recovery`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-toast-decode.js`

### `T-594` `[Tier: Argon Medium]` Aktifkan `generalLimiter` (`MemoryStore`) & Konfigurasi `TRUST_PROXY` Env
- **File Terdampak (3):** `middleware/rateLimiter.js`, `app.js`, `.env.example`
- **Langkah Kerja:**
  1. Buat helper ekspor `resolveTrustProxySetting(rawValue)` di `middleware/rateLimiter.js` (atau `app.js`): `'false'`/`'0'` -> `false`, integer valid `1..5` -> `Number(raw)`, kosong/undefined -> default `1`, nilai tak valid -> `logger.warn` dan fallback ke `1`. Terapkan di `app.js:35` via `app.set('trust proxy', resolveTrustProxySetting(process.env.TRUST_PROXY))`.
  2. Perbarui `generalLimiter` (dan ekspor factory `createGeneralLimiter(overrides)` agar dapat diuji tanpa `skip`) di `middleware/rateLimiter.js`: `windowMs: 60 * 1000`, `max: 120`, `standardHeaders: true`, `legacyHeaders: false`, `MemoryStore` default, `skip: () => process.env.NODE_ENV === 'test'`, serta `handler` HTTP `429` yang mengembalikan JSON `{ success: false, error: 'Terlalu banyak permintaan. Silakan coba beberapa saat lagi.' }` untuk XHR/JSON atau respons teks/HTML `429` aman untuk permintaan non-JSON.
  3. Di `app.js`, impor `generalLimiter` dari `./middleware/rateLimiter.js` dan pasang pada mount rute publik `app.use(['/en', '/'], generalLimiter, publicCacheMiddleware, verifyCsrfToken, publicRoutes);` (setelah `express.static` public & `/tinymce` agar aset statis tidak dihitung, sambil melindungi `/products?search=...` dan `/news?search=...`).
  4. Dokumentasikan `# TRUST_PROXY=1` (catatan: set `TRUST_PROXY=2` di produksi bila di belakang Cloudflare + cPanel) pada `.env.example`.
- **Kontrak Data Eksplisit:**
  - Env var: `TRUST_PROXY` (`0`/`false` atau integer `1..5`, default `1`; produksi Cloudflare + cPanel = `2`).
  - Rate limit: `generalLimiter` = `120 req / 60_000 ms` per IP (`MemoryStore`), status `429`, header standar `RateLimit-*`, `skip` saat `NODE_ENV=test`.
- **Referensi Pola:** `middleware/rateLimiter.js` (`loginLimiter` & `leadLimiter`), `app.js:35,97-113,164`.
- **Batasan Negatif:** DILARANG memasang `generalLimiter` sebelum `express.static` atau pada `/admin/*`. DILARANG menambah dependensi Redis atau migrasi store baru (`Keputusan 1a`). DILARANG mengubah `helmet` CSP, `csrfMiddleware`, atau markup Homepage.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run test:security`

### `T-595` `[Tier: Argon Medium]` Tambah `zod` & Buat Skema Validasi Terpusat (`common`, `auth/users`, `contact`)
- **File Terdampak (4):** `package.json` (+ `package-lock.json`), `validators/commonSchemas.js` (baru), `validators/authUserSchemas.js` (baru), `validators/contactSchemas.js` (baru)
- **Langkah Kerja:**
  1. Instal paket `zod` (`npm install zod`) sebagai dependency produksi dan pastikan lolos `npm audit --omit=dev --audit-level=high`.
  2. Buat `validators/commonSchemas.js` (`<= 150` baris, fungsi `<= 40` baris) mengekspor:
     - `MAX_PASSWORD_BYTES = 72`, `MIN_PASSWORD_LENGTH = 8`.
     - `isWithinPasswordByteLimit(str)` (`Buffer.byteLength(str, 'utf8') <= 72`).
     - `safeUrlSchema` & `safeOptionalUrlSchema`: mengizinkan `http://`, `https://`, path relatif tunggal `/` (bukan `//`), atau `#`; menolak tegas `javascript:`, `data:`, `vbscript:`, `//`, dan karakter kontrol (`\0`, `\r`, `\n`).
     - `safeMediaPathSchema`: selaras `sanitizeSafePath()` (`/uploads/...` atau `/images/...`, tanpa `..`, maks 500 char).
     - `formatZodFirstError(zodError, fallbackMsg)`: mengambil pesan error pertama secara bersih tanpa membocorkan struktur internal Zod.
  3. Buat `validators/authUserSchemas.js` mengekspor `loginSchema`, `changePasswordSchema`, `createUserSchema`, `updateUserSchema` (`email` maks 150 char, `name` maks 100 char, `role` enum `['superadmin', 'admin', 'editor']`, `password` `>= 8` char serta `<= 72` byte UTF-8).
  4. Buat `validators/contactSchemas.js` mengekspor `rfqSubmitSchema` sesuai batas `publicContactService.js` (`name`/`company`/`email`/`quantity` <= 100 char, `phone` regex 7-30 char, `message` 10-3000 char, `type` enum `['inquiry', 'partnership', 'general']`) dengan kode error i18n `contact.err_*` yang identik.
- **Kontrak Data Eksplisit:**
  - `MAX_PASSWORD_BYTES = 72` dihitung via `Buffer.byteLength(password, 'utf8')` agar karakter multi-byte UTF-8 aman dari silent truncation bcrypt.
  - Return helper parse: `{ success: true, data }` atau `{ success: false, error: '<pesan aman / key i18n>' }`.
- **Referensi Pola:** `utils/sanitizer.js` (`sanitizeSafePath`, `sanitizeSafeHref`), `services/publicContactService.js:17-24`.
- **Batasan Negatif:** DILARANG mengubah file service/controller pada task ini (integrasi dipisah ke `T-596`). DILARANG menambah dependensi lain selain `zod`.
- **Skill Relevan (2):** `security-and-hardening`, `api-and-interface-design`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm audit --omit=dev --audit-level=high`

### `T-596` `[Tier: Argon Medium]` Integrasikan Skema `zod` ke `authService`, `userService`, & `publicContactService`
- **File Terdampak (3):** `services/authService.js`, `services/userService.js`, `services/publicContactService.js`
- **Langkah Kerja:**
  1. Di `services/authService.js`, hubungkan `validateLoginInput()` ke `loginSchema` dan `validatePasswordChangeInput()` ke `changePasswordSchema` dari `validators/authUserSchemas.js`, menjaga pesan error Bahasa Indonesia existing serta menolak password `> 72` byte UTF-8 (`'Kata sandi maksimal 72 byte.'`).
  2. Di `services/userService.js`, hubungkan `validateStoreInput()`, `resolveUpdateFields()`, dan `resolveUpdatePassword()` ke `createUserSchema` & `updateUserSchema` (batas 72 byte UTF-8, `name <= 100`, `email <= 150`, whitelist `role`).
  3. Di `services/publicContactService.js`, hubungkan `validateRfqPayload()` ke `rfqSubmitSchema` dari `validators/contactSchemas.js` sambil mempertahankan pengembalian key i18n exact (`contact.err_required_fields`, `contact.err_name_max`, `contact.err_company_max`, `contact.err_email_max`, `contact.err_quantity_max`, `contact.err_message_length`, `contact.err_email_format`, `contact.err_phone_format`).
  4. Pertahankan kepatuhan metrik ESLint strict (`<= 300` baris/berkas, `<= 40` baris/fungsi, `max-depth <= 2`, `complexity <= 8`).
- **Kontrak Data Eksplisit:**
  - Status & format return service 100% kompatibel mundur: `{ status: 'validation_error', statusCode: 400, error }` (auth), `{ status: 'validation_error', error }` (user), string key `contact.err_*` atau `null` (contact).
  - HTTP `400` untuk pelanggaran skema; login gagal kredensial tetap HTTP `401` + pesan generik anti-enumerasi.
- **Referensi Pola:** `services/authService.js:60-97`, `services/userService.js:37-74`, `services/publicContactService.js:163-183`.
- **Batasan Negatif:** DILARANG mengubah alur CSRF, Cloudflare Turnstile, brute-force lock SQL atomik, atau pencabutan sesi MySQL. DILARANG mengubah `BCRYPT_SALT_ROUNDS` pada task ini (dikerjakan terpadu di `T-604`).
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch2-services.js tests/test-admin-batch3-services.js tests/test-public-services.js`

### `T-597` `[Tier: Argon Medium]` Skema `zod` & Integrasi Validasi Domain `settings` dan `posts`
- **File Terdampak (3):** `validators/contentSchemas.js` (baru), `services/settingService.js`, `services/postService.js`
- **Langkah Kerja:**
  1. Buat `validators/contentSchemas.js` mengekspor `settingsPayloadSchema` (memvalidasi field teks/email/telepon/URL medsos/Google Maps/footer/WA memakai `safeOptionalUrlSchema` dari `validators/commonSchemas.js` dan batas panjang field) serta `postCreateSchema` & `postUpdateSchema` (`title_id` wajib maks 200 char, `title_en` opsional maks 200 char, `slug` regex/maks 200 char, `type` enum `['berita', 'pers', 'blog']`, `status` enum `['draft', 'published', 'scheduled']`, `image_url` opsional via `safeMediaPathSchema`).
  2. Di `services/settingService.js`, jalankan validasi `settingsPayloadSchema` pada awal pembaruan pengaturan dan lempar `SettingValidationError` bila melanggar skema (tetap pertahankan pesan validasi bisnis existing seperti bobot WA `100%` dan whitelist ikon kontak).
  3. Di `services/postService.js`, integrasikan `postCreateSchema` di `createAdminPost()` dan `postUpdateSchema` di `updateAdminPost()`, mengembalikan `validationFail(...)` saat tidak valid sambil mempertahankan validasi SEO (`validateEntitySeoFields`) dan `sanitizeArticleHtml()`.
- **Kontrak Data Eksplisit:**
  - URL medsos (`social_*_url`) & URL eksternal wajib lolos `safeOptionalUrlSchema` (`http(s)://`, tolak `javascript:`, `data:`, `//`); error `settings` dilempar sebagai `SettingValidationError` (`isValidationError = true`).
  - `posts`: menolak tipe/status di luar enum dan `title_id > 200` char dengan HTTP `400` render form + pesan error terstruktur.
- **Referensi Pola:** `services/settingService.js:47-90`, `services/postService.js:198-255`, `utils/entitySeoHelper.js`.
- **Batasan Negatif:** DILARANG mengubah struktur tabel `settings`/`posts`, kunci registry setting, atau aturan `sanitizeSafePath()` yang sudah lulus tes.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch3-services.js tests/test-t356-t360-admin-services.js`

### `T-598` `[Tier: Argon Medium]` Skema `zod` & Integrasi Validasi Domain `products`
- **File Terdampak (3):** `validators/productSchemas.js` (baru), `services/productService.js`, `services/productCrudService.js`
- **Langkah Kerja:**
  1. Buat `validators/productSchemas.js` mengekspor `productWriteSchema` (mode `create` mewajibkan `name_id` 1..200 char; mode `update` opsional; `name_en` <= 200 char; `short_description_id`/`short_description_en` <= 200 char; `cta_text_id`/`cta_text_en` <= 50 char; `status` enum `['published', 'draft', 'archived']`; `category_id` integer positif opsional; `sort_order` integer aman; `image_url` via `safeMediaPathSchema`; `gallery_images` elemen integer positif atau URL/path aman bebas `javascript:`/`data:`/`//`).
  2. Di `services/productService.js`, perkuat `validateProductFields()` dan `normalizeStringGalleryEntry()` menggunakan `productWriteSchema` dan `safeUrlSchema` / `safeMediaPathSchema` sehingga URL `//evil.com`, `javascript:`, atau `data:` pada `gallery_images` pasti ditolak.
  3. Di `services/productCrudService.js`, pastikan `createAdminProduct()` dan `updateAdminProduct()` mengembalikan `{ status: 'validation_error', error }` bila validasi skema gagal tanpa membocorkan raw Zod/DB error.
- **Kontrak Data Eksplisit:**
  - Batas field sesuai `FR-27` (`short_description_* <= 200`, `cta_text_* <= 50`, `status` whitelist `['published', 'draft', 'archived']`, `gallery_images` bebas skema berbahaya).
  - Return error: `{ status: 'validation_error', error: '<pesan Bahasa Indonesia>' }` -> controller merender status HTTP `400` atau redirect error terkendali.
- **Referensi Pola:** `services/productService.js:77-103`, `services/productCrudService.js:141-230`.
- **Batasan Negatif:** DILARANG mengubah format JSON `size_table` maupun `variants` yang tersimpan di DB, dan DILARANG mengubah katalog publik `/products`.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch2-services.js tests/test-admin-batch3-services.js`

### `T-599` `[Tier: Argon Medium]` Helper Error Terkendali (`utils/adminError.js`) & Sanitasi `err.message` (`uploadMiddleware`, `inquiry`, `media`)
- **File Terdampak (4):** `utils/adminError.js` (baru), `middleware/uploadMiddleware.js`, `controllers/admin/inquiryController.js`, `controllers/admin/mediaController.js`
- **Langkah Kerja:**
  1. Buat `utils/adminError.js` mengekspor:
     - `class AppValidationError extends Error` (set `this.isValidationError = true`, `this.statusCode = 400`).
     - `isSafeClientError(err)`: mengembalikan `true` jika `err?.isValidationError === true` atau `err?.name === 'SettingValidationError'` atau `err?.name === 'MulterError'`.
     - `resolveAdminErrorMessage(err, fallbackMessage, prefix = '')`: jika `isSafeClientError(err)` mengembalikan `${prefix}${err.message}`, selain itu mengembalikan `fallbackMessage` (tanpa pernah menyertakan `err.message` mentah dari MySQL/FS/Sharp).
     - `resolveAdminErrorStatus(err)`: mengembalikan `400` jika `isSafeClientError(err)`, selain itu `500`.
  2. Di `middleware/uploadMiddleware.js`, tandai seluruh `Error` validasi unggahan terkendali (SVG terlarang, format video/PDF/favicon tidak valid, magic bytes gagal) menggunakan `new AppValidationError(...)` agar pesan validasi berkas tetap informatif bagi admin sementara error sistem tetap dimasking.
  3. Di `controllers/admin/inquiryController.js`: ganti `err.message` mentah pada `updateStatus` (L137) dan `destroy` (L157) menjadi pesan aman via `resolveAdminErrorMessage` (`'Gagal memperbarui status inquiry.'`, `'Gagal menghapus inquiry.'`).
  4. Di `controllers/admin/mediaController.js`: ganti `err.message` mentah pada `upload` (L70), `destroy` (L102), `apiList` (L113), `apiUpload` (L129), dan `apiCheckUsage` (L144, plus tambahkan `logger.error('mediaController.apiCheckUsage error:', err)`) memakai `resolveAdminErrorMessage` dan `resolveAdminErrorStatus`.
- **Kontrak Data Eksplisit:**
  - JSON error sistem (`500`): `{ success: false, message: '<fallback generik Bahasa Indonesia>' }` (0 SQL state, 0 path filesystem, 0 stack trace).
  - Controlled validation error: `err.isValidationError === true` -> HTTP `400` (JSON) atau redirect `?error=<pesan terkendali>`.
- **Referensi Pola:** `controllers/admin/settingController.js:29-34`, `middleware/errorHandler.js:52-71`.
- **Batasan Negatif:** DILARANG menghapus `cleanupTempFile(req.file)` pada blok `finally` di `mediaController.js`. DILARANG membungkam `logger.error`.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch2-services.js`

### `T-600` `[Tier: Argon Medium]` Sanitasi `err.message` pada `banner`, `brand`, `about`, & `homeContent` Controller (`Keputusan 2a`)
- **File Terdampak (4):** `controllers/admin/bannerController.js`, `controllers/admin/brandController.js`, `controllers/admin/aboutController.js`, `controllers/admin/homeContentController.js`
- **Langkah Kerja:**
  1. Di `controllers/admin/bannerController.js`: ganti `err.message` mentah pada `store` (L83) dan `update` (L118) menggunakan `resolveAdminErrorMessage` (tetap `logger.error` penuh dan `finally { await cleanupTempFile(req.file); }`).
  2. Di `controllers/admin/brandController.js`: ganti `err.message` mentah pada `updateSectionTitle` (L66), `store` (L89), dan `toggleStatus` (L177) menggunakan `resolveAdminErrorMessage` & `resolveAdminErrorStatus`.
  3. Di `controllers/admin/aboutController.js`: ganti `err.message` mentah pada `handleTabMutation` (L46) dan `update` (L75) menggunakan `resolveAdminErrorMessage` & `resolveAdminErrorStatus`.
  4. Di `controllers/admin/homeContentController.js`: ganti `err.message` mentah pada `update` (L34) menggunakan `resolveAdminErrorMessage`.
- **Kontrak Data Eksplisit:**
  - Seluruh blok `catch` mencatat detail error via `logger.error(...)` dan mengembalikan pesan aman lewat `resolveAdminErrorMessage(err, fallbackMsg)` (pesan `AppValidationError`/`SettingValidationError` tetap lolos, error DB/FS dimasking).
- **Referensi Pola:** `utils/adminError.js` (`T-599`), `controllers/admin/settingController.js:29-34`.
- **Batasan Negatif:** DILARANG mengubah berkas view/CSS/JS Homepage publik (`views/public/index.ejs`, `views/partials/home/*`, `public/js/home.js`). DILARANG mengubah logika bisnis service.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch2-services.js`

### `T-601` `[Tier: Argon Medium]` Sanitasi `err.message` pada `post`, `product`, `postCategory`, & `productCategory` Controller (`Keputusan 2a`)
- **File Terdampak (4):** `controllers/admin/postController.js`, `controllers/admin/productController.js`, `controllers/admin/postCategoryController.js`, `controllers/admin/productCategoryController.js`
- **Langkah Kerja:**
  1. Di `controllers/admin/postController.js`: ganti `err.message` mentah pada `store` (L97), `update` (L130), dan `uploadEditorImage` (L174) menggunakan `resolveAdminErrorMessage` & `resolveAdminErrorStatus`.
  2. Di `controllers/admin/productController.js`: ganti `err.message` mentah pada `store` (L194) dan `update` (L229) menggunakan `resolveAdminErrorMessage`.
  3. Di `controllers/admin/postCategoryController.js`: ganti `err.message` mentah pada `store` (L71) menggunakan `resolveAdminErrorMessage` & `resolveAdminErrorStatus`.
  4. Di `controllers/admin/productCategoryController.js`: ganti `err.message` mentah pada `store` (L97) menggunakan `resolveAdminErrorMessage` & `resolveAdminErrorStatus`.
- **Kontrak Data Eksplisit:**
  - Respons `uploadEditorImage` error tetap mempertahankan key JSON `{ error: '<pesan aman>' }` sesuai kontrak TinyMCE.
  - Respons `store`/`update` redirect tetap mempertahankan query `?error=<encoded safe message>`.
- **Referensi Pola:** `utils/adminError.js`, `controllers/admin/postController.js:167-176`.
- **Batasan Negatif:** DILARANG mengubah format sukses TinyMCE `{ location }` atau alur `validation_error` (HTTP 400) dari service.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-admin-batch3-services.js`

### `T-602` `[Tier: Hydrogen Medium]` Hapus Berkas Legacy `lead*`, `initial_seed.js` (`seed:v1`), & Tambah Migrasi `030` Drop Tabel `leads` (`Keputusan 4b`)
- **File Terdampak (3 edit/baru + 5 hapus):**
  - Hapus: `controllers/admin/leadController.js`, `services/leadService.js`, `models/leadModel.js`, `views/admin/leads/index.ejs` (dan folder kosong `views/admin/leads/`), `database/seeds/initial_seed.js`
  - Edit: `package.json`, `eslint.config.js`
  - Baru: `database/migrations/030_drop_legacy_leads_table.sql`
- **Langkah Kerja:**
  1. Pastikan tidak ada impor aktif dari `routes/`, `app.js`, `controllers/`, `services/`, atau `models/` yang mengarah ke `leadController`, `leadService`, `leadModel`, atau `views/admin/leads`.
  2. Hapus 5 berkas legacy: `controllers/admin/leadController.js`, `services/leadService.js`, `models/leadModel.js`, `views/admin/leads/index.ejs`, dan `database/seeds/initial_seed.js`.
  3. Hapus script `"seed:v1"` dari `package.json:16`, serta hapus `'controllers/admin/leadController.js'` (L98) dan `'services/leadService.js'` (L119) dari daftar strict `eslint.config.js`.
  4. Buat migrasi baru idempoten `database/migrations/030_drop_legacy_leads_table.sql` berisi `DROP TABLE IF EXISTS leads;` (selaras pola `database/migrations/027_remove_capabilities_module.sql`).
- **Kontrak Data Eksplisit:**
  - `030_drop_legacy_leads_table.sql`: idempoten (`DROP TABLE IF EXISTS leads;`), aman dijalankan berulang dan tidak mengganggu tabel `inquiries` (0 FK mengarah ke `leads`).
  - Alias rute `/admin/leads*` di `routes/adminRoutes.js:160-165` tetap menunjuk ke `inquiryController`, dan `POST /leads` di `routes/publicRoutes.js:90` tetap menunjuk ke `contactController.submit`.
- **Referensi Pola:** `database/migrations/027_remove_capabilities_module.sql`.
- **Batasan Negatif:** DILARANG mengubah berkas migrasi SQL historis (`001`..`029`), termasuk `001_create_initial_schema.sql` dan `003_upgrade_v2_schema.sql`. DILARANG menyentuh tabel `inquiries`.
- **Skill Relevan (1):** `deprecation-and-migration`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `npm run migrate`

### `T-603` `[Tier: Hydrogen Medium]` Bersihkan 4 Berkas Test dari Referensi Legacy `lead*` & `views/admin/leads/index.ejs`
- **File Terdampak (4):** `tests/test-t356-t360-admin-services.js`, `tests/test-security-should-fix.js`, `tests/test-admin-dropdown-migration.js`, `tests/test-t283-hero-banners-leads-views-refactor-qa.js`
- **Langkah Kerja:**
  1. Di `tests/test-t356-t360-admin-services.js`: hapus impor `leadService.js` & `leadController.js` serta blok `describe('3. leadService & leadController (T-358)', ...)`, sambil mempertahankan seluruh blok test service admin lainnya.
  2. Di `tests/test-security-should-fix.js`: hapus impor `leadController.js` & `leadModel.js` serta sub-test khusus `leadController.exportCsv`, lalu pastikan test CSV neutralization pada `inquiryController` / `csvExporter` tetap aktif.
  3. Di `tests/test-admin-dropdown-migration.js`: hapus 2 entri array yang menunjuk ke `views/admin/leads/index.ejs` (L25-26).
  4. Di `tests/test-t283-hero-banners-leads-views-refactor-qa.js`: hapus blok lint & render `views/admin/leads/index.ejs`, pertahankan verifikasi `hero-banners`.
- **Kontrak Data Eksplisit:**
  - 0 impor yang mengarah ke `leadController.js`, `leadService.js`, `leadModel.js`, atau `views/admin/leads/index.ejs` di seluruh direktori `tests/`.
- **Referensi Pola:** `tests/test-admin-batch2-services.js` (struktur `node:test`).
- **Batasan Negatif:** DILARANG menghapus test alias HTTP `/admin/leads` yang menguji `inquiryController` (seperti di `tests/test-admin-bulk-delete-3mod-http.js` atau `tests/test-admin-crud.js`). DILARANG mengurangi cakupan test non-lead pada 4 berkas tersebut.
- **Skill Relevan (1):** `deprecation-and-migration`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-t356-t360-admin-services.js tests/test-security-should-fix.js`

### `T-604` `[Tier: Argon Medium]` Samakan `ROLES`, Sentralisasi `BCRYPT_SALT_ROUNDS = 12` (+ Transparent Rehash), & Hardening `v2_seed.js` (`Keputusan 3a & 5b`)
- **File Terdampak (4):** `config/constants.js`, `database/seeds/v2_seed.js`, `services/authService.js`, `services/userService.js`
- **Langkah Kerja:**
  1. Di `config/constants.js`:
     - Hapus konstanta mati `LEAD_STATUS` dan `LEAD_TYPE`.
     - Perbarui `ROLES` menjadi `{ SUPERADMIN: 'superadmin', ADMIN: 'admin', EDITOR: 'editor' }` (selaras skema DB v2 & `roleMiddleware`).
     - Tambahkan `export const BCRYPT_SALT_ROUNDS = 12;` dan `export const ALLOWED_ROLES = Object.values(ROLES);`.
  2. Di `services/authService.js`:
     - Impor `BCRYPT_SALT_ROUNDS` dari `../config/constants.js` (hapus konstanta lokal `10`).
     - Perbarui `DUMMY_PASSWORD_HASH` menjadi hash bcrypt valid berbiaya `12` (`$2a$12$...` / `$2b$12$...`) agar waktu `bcrypt.compare` pada email tak terdaftar setara cost `12` (menjaga anti-enumerasi).
     - Implementasikan **transparent rehash (`Keputusan 5b`)** di `authenticateAdmin()`: setelah `isMatch === true`, periksa `needsPasswordRehash(user.password_hash, hasher)` (`hasher.getRounds(user.password_hash) < BCRYPT_SALT_ROUNDS`); bila `true`, hash ulang `input.password` dengan `BCRYPT_SALT_ROUNDS` (`12`) dan panggil `model.updatePassword(user.id, upgradedHash)` secara aman (bungkus `try/catch` log warning agar kegagalan rehash opsional tidak memblokir login sah).
  3. Di `services/userService.js`: impor `BCRYPT_SALT_ROUNDS` dan `ROLES` dari `../config/constants.js` (ganti konstanta lokal `10` dan daftar role duplikat).
  4. Di `database/seeds/v2_seed.js` (`Keputusan 3a`):
     - Impor `BCRYPT_SALT_ROUNDS` dan `ROLES` dari `../../config/constants.js` (hapus literal `10`).
     - Ekstrak helper ekspor yang dapat diuji unit:
       - `resolveSeedAdminPassword(env)`: bila `env.NODE_ENV === 'production'` dan `!env.ADMIN_DEFAULT_PASSWORD?.trim()`, lempar `Error('ADMIN_DEFAULT_PASSWORD wajib disetel pada environment production.')`; di non-production tetap izinkan fallback `'AdminEuodoo2026!'`.
       - `resolveDefaultUsersToSeed(existingUserCount, env)`: bila `env.NODE_ENV === 'production'`: kembalikan `[]` (skip) jika `existingUserCount > 0`, atau hanya `[superadminUser]` jika `existingUserCount === 0` (tidak pernah menghidupkan ulang `staff.admin`/`editor`); di non-production kembalikan 3 akun default (`superadmin`, `admin`, `editor`) memakai `ROLES`.
     - Guard eksekusi CLI (`isMainModule`) agar `v2_seed.js` dapat diimpor unit test tanpa langsung mengeksekusi `runV2Seed()`.
- **Kontrak Data Eksplisit:**
  - `config/constants.js`: `ROLES = { SUPERADMIN: 'superadmin', ADMIN: 'admin', EDITOR: 'editor' }`, `BCRYPT_SALT_ROUNDS = 12`.
  - `authService.js`: `bcrypt.getRounds(DUMMY_PASSWORD_HASH) === 12`; login sukses dengan hash cost `10` memicu 1x `updatePassword(user.id, hashCost12)`.
  - `v2_seed.js`: `NODE_ENV=production` tanpa `ADMIN_DEFAULT_PASSWORD` -> throw error + exit code `1` sebelum transaksi DB; `NODE_ENV=production` dengan `existingUserCount > 0` -> 0 upsert user.
- **Referensi Pola:** `config/secrets.js` (`validateProductionSecrets`), `services/authService.js:10-15,158-168`.
- **Batasan Negatif:** DILARANG mengubah `database/seeds/snapshot.json` atau mengekspor tabel `users`/`inquiries`/`sessions`. DILARANG mengubah berkas migrasi SQL historis.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run test:seed`
  - `node --test tests/test-admin-batch2-services.js tests/test-admin-batch3-services.js`

### `T-605` `[Tier: Hydrogen Medium]` Defense-in-Depth: Sanitasi Baca HTML Artikel & `rel="noopener noreferrer"` pada View Inquiries
- **File Terdampak (4):** `services/publicPostService.js`, `views/public/news-detail.ejs`, `views/admin/inquiries/partials/table-rows.ejs`, `views/admin/inquiries/detail.ejs`
- **Langkah Kerja:**
  1. Di `services/publicPostService.js`: impor `sanitizeArticleHtml` dari `../utils/sanitizer.js`, buat helper `prepareSafeArticleHtml(rawContent)` yang membungkus teks polos non-HTML menjadi `<p>...</p>` lalu mensanitasinya melalui `sanitizeArticleHtml()`.
  2. Dalam `getPostDetailData()`, terapkan `prepareSafeArticleHtml()` pada `post.content_id` dan `post.content_en` (pada salinan objek `safePost`) serta sertakan `renderedArticleHtml` sesuai `context.currentLang` di `viewData`.
  3. Di `views/public/news-detail.ejs:110-127`, sederhanakan blok `.nwd-prose` agar langsung merender `renderedArticleHtml` (dengan fallback aman bila template dirender langsung oleh unit test) tanpa manipulasi HTML mentah di EJS.
  4. Tambahkan `rel="noopener noreferrer"` pada tautan `target="_blank"` di `views/admin/inquiries/partials/table-rows.ejs:26` dan `views/admin/inquiries/detail.ejs:73`.
- **Kontrak Data Eksplisit:**
  - `getPostDetailData()` selalu menghilangkan `<script>`, `<iframe>`, `onerror=`, `javascript:` dari `viewData.post.content_id`, `viewData.post.content_en`, dan `viewData.renderedArticleHtml`.
  - Tag `<a>` dengan `target="_blank"` di kedua view inquiry wajib memiliki atribut tepat `rel="noopener noreferrer"`.
- **Referensi Pola:** `services/publicProductDetailHelper.js:55-66` (`buildProductSpecPayload` memakai `sanitizeArticleHtml`).
- **Batasan Negatif:** DILARANG mengubah layout editorial `.nwd-prose`, skema JSON-LD `Article`, atau SweetAlert2 toast pada `news-detail.ejs`. DILARANG menambah inline style/handler.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `node --test tests/test-public-services.js`

### `T-606` `[Tier: Hydrogen Medium]` Tambah `rel="noopener noreferrer"` pada 4 View Admin `target="_blank"` Lainnya (`Keputusan 5b`)
- **File Terdampak (4):** `views/admin/about/index.ejs`, `views/admin/contact/index.ejs`, `views/admin/hero-banners/index.ejs`, `views/admin/home-content/index.ejs`
- **Langkah Kerja:**
  1. Tambahkan atribut `rel="noopener noreferrer"` pada `<a href="/about" target="_blank" ...>` di `views/admin/about/index.ejs:9`.
  2. Tambahkan atribut `rel="noopener noreferrer"` pada `<a href="/contact" target="_blank" ...>` di `views/admin/contact/index.ejs:9`.
  3. Tambahkan atribut `rel="noopener noreferrer"` pada `<a href="<%= cfg.route %>" target="_blank" ...>` di `views/admin/hero-banners/index.ejs:45`.
  4. Tambahkan atribut `rel="noopener noreferrer"` pada `<a href="/" target="_blank" ...>` di `views/admin/home-content/index.ejs:9`.
- **Kontrak Data Eksplisit:**
  - 0 elemen `<a ... target="_blank">` di seluruh `views/admin/**/*.ejs` yang tidak memiliki `rel="noopener noreferrer"`.
- **Referensi Pola:** `views/public/news-detail.ejs:134,139,144` (`target="_blank" rel="noopener noreferrer"`).
- **Batasan Negatif:** DILARANG mengubah class tombol `.adm-btn`, `href`, `aria-label`, atau markup lain pada 4 berkas tersebut.
- **Skill Relevan (1):** `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint:views`

### `T-607` `[Tier: Argon Medium]` Unit & Integration Test Security Hardening Terpadu
- **File Terdampak (3):** `tests/test-security-hardening-batch2.js` (baru), `tests/test-public-services.js`, `tests/test-seed-snapshot.js`
- **Langkah Kerja:**
  1. Buat `tests/test-security-hardening-batch2.js` menggunakan `node:test` & `node:assert/strict` yang memverifikasi secara deterministik:
     - `resolveTrustProxySetting` (`'1'`, `'2'`, `'false'`, `'0'`, nilai invalid -> fallback `1`) dan aktivasi `createGeneralLimiter` / `generalLimiter` (mengembalikan HTTP `429` saat melewati batas, dan tidak memblokir saat `NODE_ENV=test`).
     - Skema `zod` (`authUserSchemas`, `contactSchemas`, `contentSchemas`, `productSchemas`): menolak password `> 72` byte UTF-8 (termasuk karakter multi-byte), menolak URL `javascript:`, `data:`, `//evil.com`, menerima `https://`, `/products`, `#section`.
     - `utils/adminError.js` + simulasi blok `catch` pada seluruh 10 controller admin yang disanitasi: error DB mentah (`ER_DUP_ENTRY` / SQL syntax) dimasking menjadi pesan generik aman, sedangkan `SettingValidationError` (`"wajib tepat 100%"`) dan `AppValidationError` tetap diteruskan.
     - `BCRYPT_SALT_ROUNDS === 12`, `ROLES` (`superadmin`, `admin`, `editor`), `bcrypt.getRounds(DUMMY_PASSWORD_HASH) === 12`, serta **transparent rehash** (`Keputusan 5b`) yang memanggil `updatePassword` ber-cost `12` saat login dengan hash cost `10` dan tidak merehash bila sudah cost `12`.
     - Guard `v2_seed.js` (`Keputusan 3a`): menolak `NODE_ENV=production` tanpa `ADMIN_DEFAULT_PASSWORD`, skip user saat `existingUserCount > 0` di produksi, hanya seed 1 superadmin saat `existingUserCount === 0` di produksi, dan tetap seed 3 akun di dev/test.
     - Keberadaan dan idempotensi `database/migrations/030_drop_legacy_leads_table.sql` (`DROP TABLE IF EXISTS leads;`), ketiadaan berkas legacy `lead*` & `initial_seed.js`, serta audit statis 0 `<a target="_blank">` tanpa `rel="noopener noreferrer"` di seluruh `views/admin/**/*.ejs`.
  2. Tambahkan kasus uji di `tests/test-public-services.js` yang memastikan `getPostDetailData()` menyaring `<script>alert(1)</script>` dan `<img src=x onerror=alert(1)>` pada `content_id`/`content_en` sebelum dirender.
  3. Verifikasi `tests/test-seed-snapshot.js` tetap lulus tanpa error.
- **Kontrak Data Eksplisit:**
  - Seluruh test bersifat deterministik, tidak bergantung pada jaringan eksternal, dan menutup seluruh resource/pool agar tidak menggantung.
- **Referensi Pola:** `tests/test-security-hardening-admin.js`, `tests/test-public-services.js`.
- **Batasan Negatif:** DILARANG menulis atau memodifikasi data CMS produksi di database lokal saat menjalankan unit test.
- **Skill Relevan (2):** `test-driven-development`, `security-and-hardening`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node --test tests/test-security-hardening-batch2.js tests/test-public-services.js tests/test-seed-snapshot.js tests/test-admin-toast-decode.js`

### `T-608` `[Tier: Argon Medium]` QA Regresi Penuh (Lint, Suite Test, & Playwright 320px-1440px ID/EN)
- **File Terdampak (2):** `tests/e2e/security-hardening-regression.spec.js` (baru), `package.json` (daftarkan `tests/test-security-hardening-batch2.js` & `tests/test-admin-toast-decode.js` pada script `test`)
- **Langkah Kerja:**
  1. Buat `tests/e2e/security-hardening-regression.spec.js` yang memverifikasi via Playwright pada viewport `320px`, `768px`, dan `1440px` untuk bahasa ID (`/`, `/products?search=plastik`, `/news`, `/news/:slug`, `/contact`) dan EN (`/en`, `/en/products?search=plastic`, `/en/news`, `/en/contact`) serta panel admin (`/admin/login`, `/admin/inquiries`, `/admin/settings`):
     - 0 console error & 0 uncaught pageerror (khususnya saat `?error=Total%20bobot%20wajib%20tepat%20100%25` dibuka di halaman admin).
     - Form publik & admin tetap berfungsi (CSRF & Turnstile utuh, toast `%` tampil bersih).
     - Halaman detail berita aman dan tidak merender tag berbahaya.
     - Seluruh tautan `target="_blank"` admin memiliki `rel="noopener noreferrer"`.
     - Tidak ada horizontal overflow pada 320px dan Homepage publik tetap utuh tanpa regresi visual.
  2. Jalankan seluruh gerbang kualitas proyek: `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, `npm audit --omit=dev --audit-level=high`, `npm test`, dan Playwright suite terkait.
- **Kontrak Data Eksplisit:**
  - Seluruh gerbang lint dan test keluar dengan exit code `0`, 0 console error, 0 horizontal overflow (`scrollWidth <= clientWidth` pada 320px-1440px).
- **Referensi Pola:** `tests/e2e/admin-security-hardening.spec.js`.
- **Batasan Negatif:** DILARANG mengubah kode aplikasi produksi di task QA ini kecuali memperbaiki skrip test itu sendiri (jika ditemukan bug aplikasi, laporkan untuk task perbaikan terpisah).
- **Skill Relevan (1):** `browser-testing-with-devtools`.
- **Verifikasi Deterministik:**
  - `npm run lint && npm run lint:views && npm run lint:i18n && npm run test:seed`
  - `npm test`
  - `npx playwright test tests/e2e/security-hardening-regression.spec.js`

---

## 5. Dampak Ukuran Modul (Batas ~8 KB / Modul & 60 Baris `INDEX.md`)

Hasil pengukuran aktual berkas terdampak sebelum Merge:

| Berkas | Ukuran Saat Ini | Estimasi Pasca-Merge | Status & Rekomendasi |
| :--- | :---: | :---: | :--- |
| `.agents/INDEX.md` | **59 baris** (limit 60) | **59 baris** (tanpa modul baru) | **Hampir penuh (sisa 1 baris).** Tidak menambah baris baru; seluruh rincian B1 & B2 masuk ke `tech/security-csp-csrf.md`. |
| `.agents/prd/seo-security.md` | 7.29 KB | ~7.9 KB | **Mendekati 8 KB.** Tulis `FR-51` & `FR-52` ringkas; bila >8 KB saat Merge, pecah ke `prd/security-hardening.md`. |
| `.agents/tech/seo-security.md` | **7.73 KB** | ~7.8 KB | **Sangat dekat batas (sisa ~270 B).** Letakkan hanya 1 baris tautan ke `tech/security-csp-csrf.md`. |
| `.agents/tech/security-csp-csrf.md` | 4.45 KB | ~6.8 KB | **Aman (~3.5 KB ruang).** Menampung kontrak `TRUST_PROXY`, `generalLimiter`, `validators/` (`zod`), dan `utils/adminError.js`. |
| `.agents/prd/admin-cms.md` | **7.93 KB** | ~7.96 KB | **Di ambang batas.** Edit in-place ringkas pada `FR-03`/`FR-16`/`FR-23` agar tetap <= 8 KB. |
| `.agents/tech/admin-cms.md` | 5.63 KB | ~5.4 KB | **Menyusut** setelah seksi `/admin/leads*` dipindahkan ke `.agents/archive/deprecated-leads-v1.md`. |
| `.agents/tech/admin-auth-security.md` | 7.58 KB | ~7.9 KB | **Mendekati 8 KB.** Edit in-place ringkas untuk `BCRYPT_SALT_ROUNDS = 12`, `ROLES`, `DUMMY_PASSWORD_HASH`, & transparent rehash. |
| `.agents/prd/admin-products-rfq.md` | **8.12 KB** | **8.12 KB** | Tidak ditambah pada Merge ini (bila nanti ditambah, wajib dipecah). |
| `.agents/tech/admin-products-rfq.md` | 7.81 KB | ~7.95 KB | **Mendekati 8 KB.** Tambah 1 kalimat ringkas error masking & `rel="noopener noreferrer"`. |
| `.agents/prd/admin-ui.md` | **7.98 KB** | **7.98 KB** | Tidak ditambah (bug toast tanpa perubahan spek). |
| `.agents/tech/admin-ui.md` | 7.81 KB | ~7.95 KB | **Mendekati 8 KB.** Tambah 1 kalimat ringkas aturan `rel="noopener noreferrer"` admin. |
| `.agents/prd/media-library.md` | 6.07 KB | 6.07 KB | **Aman** (tidak diubah). |
| `.agents/tech/media-library.md` | 7.83 KB | ~7.95 KB | **Mendekati 8 KB.** Tambah 1 kalimat ringkas error masking `mediaController`. |
| `.agents/prd/news-detail.md` | 4.23 KB | ~4.4 KB | **Aman.** |
| `.agents/tech/news-detail.md` | 6.22 KB | ~6.6 KB | **Aman.** |
| `.agents/tech/ci-cd-seeding.md` | 3.68 KB | ~4.3 KB | **Aman.** |

---

## 6. Rencana CLOSE (Setelah Seluruh Task `T-593`..`T-608` Berstatus `[DONE]`)

1. **Pembaruan Tanggal Verifikasi (`2026-12-XX`) pada Modul Terkait & `.agents/INDEX.md`:**
   - `prd/seo-security.md`, `tech/seo-security.md`, `tech/security-csp-csrf.md`
   - `prd/admin-cms.md`, `tech/admin-cms.md`, `tech/admin-auth-security.md`
   - `tech/admin-products-rfq.md`, `tech/media-library.md`, `tech/admin-ui.md`
   - `prd/news-detail.md`, `tech/news-detail.md`
   - `tech/ci-cd-seeding.md`
2. **Pemindahan Spek & Proposal ke `.agents/archive/`:**
   - Pindahkan seksi dokumentasi legacy `/admin/leads*` (`leadController`/`leadService`/`leadModel`/`views/admin/leads/`) dari `tech/admin-cms.md` ke `.agents/archive/deprecated-leads-v1.md` (dilakukan saat Tahap Merge).
   - Pindahkan `changes/2026-12-16_security-hardening-and-legacy-cleanup.md` ke `.agents/archive/2026-12-16_security-hardening-and-legacy-cleanup.md`.
   - Pindahkan task selesai `T-593`..`T-608` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md`.
   - Hapus seluruh penanda `[PENDING T-xxx]` pada modul PRD/Tech terkait.
3. **Draf 1 Baris `.agents/CHANGELOG.md`:**
   - `| 2026-12-XX | Security hardening (generalLimiter, TRUST_PROXY, validasi Zod terpusat, masking error seluruh admin controller, bcrypt cost 12 + transparent rehash, sanitasi baca artikel, noopener admin), fix double decode toast %, dan hapus modul/tabel legacy leads (migrasi 030) | T-593..T-608 |`
