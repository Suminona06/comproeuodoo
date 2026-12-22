# Proposal: Hardening Keamanan Trust Proxy, Session Secret, `.htaccess`, dan Efisiensi Auth Admin

- **Tanggal:** 2026-12-22
- **Tahap:** 3 — MERGED TO SPEC (Keputusan Terkunci: `1a, 2a, 3a, 4a`; Siap Implementasi per Task pada Sesi Baru)
- **Lingkup:** Backend security hardening, konfigurasi `.htaccess`/`.env.example`, efisiensi pipeline auth admin, dan unit/integration test keamanan (Homepage dibekukan; tanpa perubahan UI/publik selain redirect/429 `leadLimiter`; tanpa migrasi DB).

---

## 1. Konteks
Hardening ini menutup celah keamanan konfigurasi produksi (`TRUST_PROXY` fallback diam-diam & `SESSION_SECRET` lemah yang melewati validasi boot), memperbaiki bug redirect/429 bilingual `leadLimiter` (`FR-44`) dan lubang blokir direktori `validators` pada `.htaccess`, serta menghilangkan query ganda `userModel.findById` di rute `/admin/*`. Seluruh perubahan menjaga kompatibilitas CSP, CSRF, Turnstile, `noindex` `/admin`, dan blok CloudLinux Passenger cPanel tanpa perubahan skema database maupun UI homepage.

---

## 2. Delta Spesifikasi (Terkunci)

### A. `.agents/prd/seo-security.md` (Pertahankan `FR-51` & `FR-44`)
- **Kondisi Lama (`FR-51`):** Menyatakan rute publik memakai `TRUST_PROXY` env dengan `(default 1, produksi 2 di belakang Cloudflare + cPanel)` dan `MemoryStore` (Passenger 1 worker).
- **Kondisi Baru (`FR-51`):**
  - Saat `NODE_ENV=production`, `TRUST_PROXY` **wajib disetel eksplisit** (`0`/`false` atau integer `1..5`, mis. `2` untuk topologi Cloudflare + cPanel) dan aplikasi **gagal start (fail-fast)** bila kosong atau tidak valid.
  - Pada lingkungan non-produksi (`development`/`test`), fallback ke `false` (0-hop lokal yang aman dari spoofing `X-Forwarded-For`).
  - Perilaku redirect & respons JSON `429` `leadLimiter` selaras `FR-44` (mempertahankan prefiks `/en` pada `/en/contact?error=rate_limited` dan pesan Bahasa Inggris saat diakses via `/en/*`).

### B. `.agents/tech/security-csp-csrf.md` (Seksi 3: `FR-51`)
- **Kondisi Lama:** `resolveTrustProxySetting(process.env.TRUST_PROXY)` mengembalikan `1` jika kosong dan mencatat `logger.warn` + fallback `1` jika tidak valid; `leadLimiter` (3/10 mnt) belum mendokumentasikan perilaku redirect & JSON `429` sadar prefiks bahasa (`/en/contact`).
- **Kondisi Baru:**
  - `resolveTrustProxySetting(rawValue, env = process.env)` pada `middleware/rateLimiter.js` memvalidasi nilai `0`/`false` -> `false` dan integer `1..5` -> `Number(raw)`. Saat `env.NODE_ENV === 'production'`, nilai kosong atau di luar rentang **wajib melempar `Error` (fail-fast)** saat boot `app.js` bersama `validateProductionSecrets()`. Saat non-produksi, nilai kosong mengembalikan `false` dan nilai tidak valid mencatat `logger.warn` lalu fallback ke `false`.
  - `leadLimiter` (`max: 3` per 10 menit, komentar usang `Max 5` dirapikan menjadi `Max 3`) mendeteksi bahasa dari `req.originalUrl` via `detectLangFromPath(req.originalUrl)`:
    - Non-AJAX: redirect ke `/en/contact?error=rate_limited` (EN) atau `/contact?error=rate_limited` (ID).
    - AJAX/JSON (`429`): mengembalikan pesan EN `'Too many requests. Please wait 10 minutes before trying again.'` (selaras `locales/en.json` `contact.err_rate_limited`) saat diakses via `/en/*`, atau pesan ID `'Terlalu banyak permintaan terkirim. Mohon tunggu 10 menit sebelum mengirim kembali.'` untuk rute ID.

### C. `.agents/tech/admin-auth-security.md` (Seksi 2.1 & 2.3)
- **Kondisi Lama:**
  - Seksi 2.1 menyatakan `sessionMiddleware` memakai `secret: process.env.SESSION_SECRET || getCookieSecret()` tanpa validasi kekuatan `SESSION_SECRET` di `validateProductionSecrets()`, dan menyebut `sessionMiddleware` + `optionalAuth` dipasang bersama di prefix `/admin` pada `app.js`.
  - Seksi 2.1 juga menyebut `app.set('trust proxy', resolveTrustProxySetting(process.env.TRUST_PROXY))` tanpa catatan fail-fast produksi.
- **Kondisi Baru:**
  - **Hardening `SESSION_SECRET` opsional (`config/secrets.js`, `config/session.js`):** `sessionMiddleware` memakai `secret: getSessionSecret()`. Saat `NODE_ENV=production`, jika `SESSION_SECRET` disetel (non-kosong), `validateProductionSecrets()` wajib menegakkan panjang minimal 32 karakter non-spasi dan bukan placeholder `DISALLOWED_SECRETS` (gagal boot bila lemah); jika kosong/tidak disetel, `getSessionSecret()` fallback aman ke `getCookieSecret()`. Dokumentasi opsional ditambahkan di `.env.example`.
  - **Efisiensi pipeline auth `/admin/*` (`app.js`):** `app.js` hanya memasang `app.use('/admin', sessionMiddleware)` tanpa `optionalAuth` global. `GET /admin/login` tetap memasang `optionalAuth` sendiri (`routes/adminRoutes.js`) dan seluruh rute proteksi memasang `requireAuth` (`middleware/authMiddleware.js`), sehingga `userModel.findById` dieksekusi tepat 1 kali per request terautentikasi dan 0 kali pada `POST /admin/login` maupun `/admin/*` 404.
  - Memperbarui rujukan `resolveTrustProxySetting(process.env.TRUST_PROXY, process.env)` sesuai kontrak fail-fast produksi di `tech/security-csp-csrf.md`.

### D. `.agents/tech/ci-cd-seeding.md` (Seksi 2: Deploy Staging & `.htaccess`)
- **Kondisi Lama:** Daftar blokir direktori backend di `.htaccess` belum mencantumkan `validators/`, dan catatan deploy staging belum menegaskan prasyarat env `TRUST_PROXY` sebelum rilis.
- **Kondisi Baru:**
  - `.htaccess` memblokir direktori `validators/` dengan HTTP `404` sebelum aturan passthrough `-f [OR] -d`, tetap menjaga blok `# DO NOT REMOVE. CLOUDLINUX PASSENGER CONFIGURATION BEGIN/END` pada `.github/workflows/deploy.yml`.
  - **Pengingat Operasional Deploy (Wajib):** Sebelum merilis perubahan ini ke staging/produksi, berkas `.env` server **wajib** sudah menyetel `TRUST_PROXY` secara eksplisit (mis. `TRUST_PROXY=2` di belakang Cloudflare + cPanel, atau `TRUST_PROXY=1` di belakang 1 reverse proxy, atau `TRUST_PROXY=0`/`false` tanpa proxy) agar proses boot `NODE_ENV=production` tidak gagal.

### E. Bug Fix & Analisis Akar Masalah
- **Bug A1 (`leadLimiter` redirect `/en/contact` & komentar usang):**
  - *Akar Masalah:* `middleware/rateLimiter.js:54` meng-hardcode `res.redirect('/contact?error=rate_limited')` tanpa memeriksa prefiks `/en` pada `req.originalUrl` (karena `publicRoutes` di-mount di `['/en', '/']` pada `app.js:162`, `req.path` tetap `/contact` sedangkan `req.originalUrl` memuat `/en/contact`). Komentar baris 38 juga masih menulis `Max 5 requests` padahal nilai aktual baris 42 adalah `max: 3`, dan respons JSON `429` baris 49–52 masih statis Bahasa Indonesia.
- **Bug A2 (`.htaccess` melewatkan `validators`):**
  - *Akar Masalah:* Daftar blokir direktori backend pada `.htaccess:20` dibuat sebelum `validators/` ditambahkan pada batch hardening `zod` (`T-595..T-598`), sehingga `GET /validators/authUserSchemas.js` jatuh ke aturan `-f [OR] -d` baris 29–31 bila Apache melayani root proyek.
- **Dampak Test Suite Existing akibat Fail-Fast `TRUST_PROXY`:**
  - `tests/test-security-audit-fixes.js:291` (`validProd`) mem-boot `app.js` dalam `NODE_ENV=production` hanya dengan `JWT_SECRET` dan `COOKIE_SECRET` tanpa `TRUST_PROXY` — akan gagal boot setelah fail-fast diaktifkan sehingga wajib diperbarui.
  - `tests/test-security-hardening-batch2.js:155-166` (kasus `1a`) mengasersi fallback `1` untuk input kosong/invalid pada `resolveTrustProxySetting` — wajib diperbarui ke kontrak `false` (non-produksi) dan `throw` fail-fast (produksi).

---

## 3. Keputusan Terbuka (Terkunci oleh Azis)

| # | Topik | Keputusan Final | Ringkasan Kontrak Terkunci |
| :--- | :--- | :--- | :--- |
| 1 | Fallback `TRUST_PROXY` non-produksi & validasi produksi | **Opsi a** | Produksi fail-fast (`throw Error`) jika kosong/invalid; non-produksi fallback ke `false` (0-hop lokal). |
| 2 | Penanganan `SESSION_SECRET` | **Opsi a** | Tetap dukung `SESSION_SECRET` opsional: jika diisi saat `NODE_ENV=production`, wajib >= 32 karakter non-spasi & bukan placeholder di `validateProductionSecrets()`; jika kosong fallback ke `getCookieSecret()`; dokumentasikan opsional di `.env.example`. |
| 3 | Eliminasi double query `userModel.findById` `/admin/*` | **Opsi a** | Hapus `optionalAuth` dari `app.use('/admin', sessionMiddleware)` di `app.js:124` (dan import tak terpakainya); `GET /admin/login` tetap memakai `optionalAuth` sendiri dan rute proteksi tetap memakai `requireAuth`. |
| 4 | JSON `429` `leadLimiter` & direktori `.htaccess` | **Opsi a** | `leadLimiter` bilingual penuh (redirect `/en/contact?error=rate_limited` + JSON `429` EN saat diakses via `/en/*`); `.htaccess` menambahkan `validators` saja. |

---

## 4. Daftar Task Aktif (Terkunci, Terdaftar di `.agents/3-TASKS.md`)

| ID | Tier | Judul | Bergantung | Detail Task |
| :--- | :--- | :--- | :--- | :--- |
| `T-641` | `Neon Medium` | Hardening `TRUST_PROXY` Fail-Fast Produksi & Perbaikan Redirect Bilingual `leadLimiter` | `-` | [.agents/tasks/T-641.md](../.agents/tasks/T-641.md) |
| `T-642` | `Neon Medium` | Hardening `SESSION_SECRET` Opsional Produksi & Sinkronisasi `.env.example` | `T-641` | [.agents/tasks/T-642.md](../.agents/tasks/T-642.md) |
| `T-643` | `Neon Medium` | Eliminasi Double Query `userModel.findById` pada Rute `/admin/*` | `T-641` | [.agents/tasks/T-643.md](../.agents/tasks/T-643.md) |
| `T-644` | `Helium Medium` | Blokir Direktori `validators` di `.htaccess` & Asersi Regresi | `T-643` | [.agents/tasks/T-644.md](../.agents/tasks/T-644.md) |

> QA regresi penuh dijalankan pada Tahap 5 (Close), bukan task terpisah.

---

## 5. Dampak Ukuran Modul (Batas ~8 KB & `.agents/INDEX.md` <= 60 Baris)

| Berkas Modul | Ukuran Saat Ini | Sisa ke 8.192 B | Estimasi Pasca-Merge | Keputusan / Usulan |
| :--- | ---: | ---: | ---: | :--- |
| `.agents/prd/seo-security.md` | 7.942 B (63 baris) | ~250 B | ~8.010 B | **Waspada:** Timpa ringkas kalimat `FR-51` di tempat (hemat karakter, <= 8.192 B) tanpa memecah modul sekarang. Jika perubahan berikutnya melewati ~8 KB, pecah seksi *Proteksi Keamanan Aplikasi* ke `prd/security-hardening.md`. |
| `.agents/tech/security-csp-csrf.md` | 7.110 B (55 baris) | ~1.082 B | ~7.450 B | **Aman:** Timpa Seksi 3 (`FR-51`) di tempat; tidak perlu pemecahan. |
| `.agents/tech/admin-auth-security.md` | 7.706 B (65 baris) | ~486 B | ~7.820 B | **Mendekati batas:** Timpa ringkas Seksi 2.1/2.3 di tempat. Jika melampaui ~8 KB pada iterasi mendatang, pisahkan Seksi 3 (*Hardening Batas Path Storage*) ke `tech/storage-security.md`. |
| `.agents/tech/ci-cd-seeding.md` | 4.391 B (16 baris) | ~3.801 B | ~4.650 B | **Aman:** Tambah ringkasan blokir `validators` & pengingat pra-deploy `TRUST_PROXY` di Seksi 2; tidak perlu pemecahan. |
| `.agents/INDEX.md` | 59 baris | 1 baris (maks 60) | 59 baris | **Tidak berubah jumlah baris** karena keempat modul ditimpa di tempat tanpa menambah modul baru. |

---

## 6. Rencana CLOSE (Tahap 5 — Setelah Seluruh Task `DONE`)
1. Jalankan QA regresi penuh: `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, `npm run test:unit`, serta suite keamanan penuh (`tests/test-security-audit-fixes.js`, `tests/test-security-hardening-batch2.js`, `tests/test-security-hardening-admin.js`).
2. Hapus seluruh tanda `[PENDING T-641..T-644]` dan perbarui tanggal verifikasi pada:
   - `.agents/prd/seo-security.md`
   - `.agents/tech/security-csp-csrf.md`
   - `.agents/tech/admin-auth-security.md`
   - `.agents/tech/ci-cd-seeding.md`
   - `.agents/INDEX.md` (baris `SEO & Security`, `SEO Security (CSP & CSRF)`, `Admin Auth & Storage Security`, dan `CI/CD & Seed Snapshot`).
3. Arsipkan proposal ke `.agents/archive/` dan task ke `.agents/archive/tasks/2026-12-22_security-hardening-proxy-session-auth/` lewat `git mv`, serta hapus baris `T-641..T-644` dari `.agents/3-TASKS.md`.
4. Draf 1 baris `.agents/CHANGELOG.md`:
   - `- 2026-12-22 | Hardening TRUST_PROXY fail-fast produksi, validasi SESSION_SECRET opsional produksi, eliminasi double query auth admin, blokir direktori validators di .htaccess, dan perbaikan redirect/429 bilingual leadLimiter | T-641..T-644`
5. **Pengingat Operasional Pra-Deploy:** Pastikan `.env` staging/produksi sudah mengisi `TRUST_PROXY` secara eksplisit (mis. `TRUST_PROXY=2` di belakang Cloudflare + cPanel) sebelum push/deploy ke server agar boot `NODE_ENV=production` tidak gagal.
