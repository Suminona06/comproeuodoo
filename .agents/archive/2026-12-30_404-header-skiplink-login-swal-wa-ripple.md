# Proposal: Fix Header 404, Bug Skip-Link, SweetAlert2 Validasi Login, & Animated Ripple Floating WhatsApp

**Tanggal:** 2026-12-30 | **Status:** MERGED TO SPEC (Siap Implementasi) | **Task:** `T-676`..`T-680`

---

## 1. Konteks
Proposal ini menyatukan perbaikan 2 bug lintas halaman publik (header halaman 404 yang menyatu transparan dengan latar serta tombol `.skip-link` yang muncul pada fokus non-keyboard/pasca-inspect), peningkatan umpan balik kegagalan & rate limit 429 login `/admin/login` berbasis SweetAlert2 yang aman CSP & anti account-enumeration, serta penambahan efek dual-ring ripple GPU-composited yang halus pada floating button WhatsApp.
Homepage tetap dibekukan (kecuali penyesuaian komponen global `public/css/base.css` untuk `.skip-link` dan `public/css/components/whatsapp-float.css` untuk ripple WA yang ikut termuat lintas halaman publik).

---

## 2. Delta Spesifikasi

### A. Bug Implementasi (Tanpa Ubah Spek)
1. **[404 — Tanpa ubah spek]:** Terapkan `{ headerSolid: true }` pada `views/public/404.ejs` (meniru `views/public/news-detail.ejs`) dan offset atas `.err404-section` di `public/css/layout.css` berbasis `var(--header-actual-height, 96px)`. Teks isi 404 tetap (Keputusan 5a).
2. **[Skip-Link — Tanpa ubah spek]:** Ganti pemicu tampilan `.skip-link:focus` ke `.skip-link:focus-visible` di `public/css/base.css` dengan `position: fixed`, penyembunyian GPU-only (`transform`, `opacity`, `pointer-events: none`), dan instan pada `prefers-reduced-motion: reduce`.

### B. Perubahan Spek — Validasi & SweetAlert2 Login Admin (`prd/admin-ui.md`, `tech/admin-ui.md`, `tech/admin-ui-css.md`)
- `prd/admin-ui.md` (`FR-43` `[PENDING T-678]` `[PENDING T-679]`): Halaman `/admin/login` mengganti banner `.alert-error` statis sepenuhnya (3c) dengan modal SweetAlert2 bertema token Euodoo khusus untuk error respons server (`401`/`400`/`429`/`500`/`session_expired`/`auth_required`), sementara validasi field client-side tetap inline via `admin-form-validation.js` (1a). Rate limit IP HTTP `429` menampilkan hitung mundur `mm:ss` + menonaktifkan tombol submit selama cooldown; account lockout tetap generik demi anti account-enumeration (2a).
- `tech/admin-ui.md` & `tech/admin-ui-css.md` (`[PENDING T-678]` `[PENDING T-679]`): Menambahkan metadata `loginAlert` pada `authController.js` & `rateLimiter.js` (`Retry-After`), memuat `/vendor/sweetalert2/sweetalert2.min.css`, `modals-overlays.css`, dan `sweetalert2.min.js` di `views/admin/login.ejs`, menyalurkan metadata CSP-safe via `data-login-alert-*`, menghapus selector mati `.adm-login-body .alert-error`, serta menambahkan gaya cooldown di `public/css/admin/page-auth.css`.

### C. Perubahan Spek — Animasi Ripple Floating WhatsApp (`prd/contact-footer.md`, `tech/contact-footer.md`)
- `prd/contact-footer.md` (`FR-15` `[PENDING T-680]`) & `tech/contact-footer.md` (`[PENDING T-680]`): Menambahkan dual-ring ripple halus (`.wa-float-ripple--1`, `.wa-float-ripple--2`, `2.8s`, stagger `1.4s`, GPU-only `transform` + `opacity` memakai `var(--color-primary-bright)`, maks `scale(1.55)`), berhenti saat hover/focus, hover dibungkus `@media (hover: hover) and (pointer: fine)`, nonaktif di `@media (prefers-reduced-motion: reduce)`, dan `0` overflow `320px–1440px` (4a).

---

## 3. Keputusan Terkunci (Disetujui Azis — 2026-12-30)

| # | Topik | Pilihan Terkunci | Ringkasan Kontrak |
| :-: | :--- | :---: | :--- |
| 1 | Cakupan SweetAlert2 `/admin/login` | **1a** | Hanya error dari server memicu SweetAlert2; validasi field kosong/format email client-side tetap inline via `admin-form-validation.js`. |
| 2 | Detail HTTP 429 & Account Lockout | **2a** | Modal peringatan + countdown `mm:ss` & nonaktif tombol login selama cooldown untuk rate limit IP HTTP 429; account lockout `authService.js` tetap pesan & kode generik (`invalid_credentials`). |
| 3 | Nasib banner `.alert-error` di `login.ejs` | **3c** | Hapus banner `.alert-error` inline sepenuhnya dari `views/admin/login.ejs` beserta selector mati `.adm-login-body .alert-error` di `public/css/admin/page-auth.css`. |
| 4 | Pola animasi ripple Floating WA | **4a** | Dual-ring ripple halus berulang tiap ~2.8–3 detik (stagger ~1.4 detik), berhenti saat hover/focus, dan mati total pada `prefers-reduced-motion: reduce`. |
| 5 | Migrasi teks 404 ke dwibahasa | **5a** | Fokus hanya header solid + spacing atas `.err404-section`; teks isi `views/public/404.ejs` tetap (tanpa ubah `locales/*.json`). |

---

## 4. Daftar Task Terdaftar
Seluruh detail task telah digabung ke `.agents/3-TASKS.md` (`Task berikutnya: T-681`) dan berkas task masing-masing:
- [T-676](../.agents/tasks/T-676.md) `[Tier: Helium Medium]` — Perbaiki Header Solid & Spacing Atas Halaman 404 *(Bergantung: `-`)*
- [T-677](../.agents/tasks/T-677.md) `[Tier: Helium Medium]` — Perbaiki Bug Fokus Non-Keyboard Tombol Skip-Link *(Bergantung: `-`)*
- [T-678](../.agents/tasks/T-678.md) `[Tier: Neon Medium]` — Tambah Metadata Alert Login & Rate Limit 429 pada Backend Auth *(Bergantung: `-`)*
- [T-679](../.agents/tasks/T-679.md) `[Tier: Neon Medium]` — Integrasi SweetAlert2 Interaktif & Countdown Cooldown di Halaman `/admin/login` *(Bergantung: `T-678`)*
- [T-680](../.agents/tasks/T-680.md) `[Tier: Helium Medium]` — Tambah Animasi Dual-Ring Ripple GPU-Composited pada Floating Button WhatsApp *(Bergantung: `-`)*

---

## 5. Rencana CLOSE (Tahap 5 — Setelah Seluruh Task `DONE`)
1. **QA Regresi Penuh (Tahap 5):** Jalankan `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:unit`, serta suite terkait (`tests/test-login-error-whitelist.js`, `tests/test-security-audit-fixes.js`, `tests/test-admin-css-modular.js`, `tests/test-t242-wa-rolling.js`, dan verifikasi Playwright multi-viewport `320px–1440px` + `prefers-reduced-motion`).
2. **Pembaruan Tanggal Verifikasi Modul & `.agents/INDEX.md`:**
   - `.agents/prd/contact-footer.md` & `.agents/tech/contact-footer.md` -> `2026-12-30` (hapus `[PENDING T-680]`)
   - `.agents/prd/admin-ui.md`, `.agents/tech/admin-ui.md`, & `.agents/tech/admin-ui-css.md` -> `2026-12-30` (hapus `[PENDING T-678]`/`[PENDING T-679]`)
   - Perbarui kolom `Verifikasi` baris terkait di `.agents/INDEX.md`.
3. **Arsip Proposal & Task:** Pindahkan `changes/2026-12-30_404-header-skiplink-login-swal-wa-ripple.md` ke `.agents/archive/` dan arsipkan `.agents/tasks/T-676.md`..`T-680.md` ke `.agents/archive/tasks/2026-12-30_404-header-skiplink-login-swal-wa-ripple/`, lalu bersihkan tabel `.agents/3-TASKS.md`.
4. **Draf 1 Baris `.agents/CHANGELOG.md`:**
   ```markdown
   - 2026-12-30 | Perbaikan header solid & spacing 404, bug fokus non-keyboard skip-link, SweetAlert2 validasi & cooldown rate limit 429 login admin, serta animasi dual-ring ripple GPU-composited floating WhatsApp | T-676..T-680
   ```
