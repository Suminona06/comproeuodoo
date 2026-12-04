# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 5 Task (`T-489` s/d `T-493`)
- **Total Task Selesai:** 488 Task (T-01 s/d T-488)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-494**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

> Proposal Acuan: `changes/2026-12-04_css-raw-hex-token-migration.md` (Keputusan Terkunci: **1a, 2a, 3b, 4a**)

### [DONE] T-489: Migrasi Fallback Hex ke Token Kanonik Publik pada `public/css/base.css` `[Tier: Hydrogen Medium]`
- **File Terdampak (1 file):** `public/css/base.css`
- **Langkah Kerja:**
  1. Baca `public/css/base.css` (L108–L151) dan cocokkan tiap token terhadap `public/css/tokens.css`.
  2. Hapus fallback hex pada 5 baris target dan standarisasi L149 ke nama kanonik `--color-primary-dark` sesuai Kontrak Data.
  3. Verifikasi tidak ada perubahan urutan deklarasi, spesifisitas, atau nilai warna terkomputasi.
  4. Jalankan perintah verifikasi deterministik dan pastikan 0 temuan pada `public/css/base.css`.
- **Kontrak Data Eksplisit (Target Token `public/css/tokens.css`):**
  - L115 `a:hover` -> `color: var(--color-primary-dark);`
  - L133 `.skip-link` -> `background: var(--surface-dark-deep);`
  - L134 `.skip-link` -> `color: var(--color-on-secondary);`
  - L148 `::selection` -> `background-color: var(--primary-subtle);`
  - L149 `::selection` -> `color: var(--color-primary-dark);`
- **Referensi Pola:** `public/css/components/primitives.css` (zero raw hex & zero fallback hex)
- **Batasan Negatif:** Dilarang mengubah `public/css/tokens.css`, `views/`, `scripts/lint-views.js`, atau properti selain 5 baris target; dilarang mengubah nilai warna terkomputasi atau kontras `:focus-visible`/`.skip-link`/`::selection`.
- **Skill Relevan:** `implement-task`, `antislop-code`
- **Verifikasi Deterministik:**
  - `node scripts/lint-views.js public/css/base.css` (wajib 0 error, 0 warning)
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`

---

### [DONE] T-490: Isolasi Token Admin (`--text-inverse`) & Migrasi Raw Hex pada `public/css/admin-tinymce.css` `[Tier: Argon Medium]`
- **File Terdampak (2 file):** `public/css/admin/tokens.css`, `public/css/admin-tinymce.css`
- **Langkah Kerja:**
  1. Baca `public/css/admin/tokens.css` (102 baris) dan `public/css/admin-tinymce.css` (139 baris).
  2. Tambahkan tepat 1 token semantik `--text-inverse` (putih murni, setara nilai `--bg-surface`) pada kelompok *Typography Colors* di `public/css/admin/tokens.css`.
  3. Migrasikan seluruh 30 baris bare hex dan fallback hex di `public/css/admin-tinymce.css` memakai token terisolasi dari `public/css/admin/tokens.css` sesuai Kontrak Data (memperbaiki 3 variabel tak terdefinisi `--surface-white`, `--color-primary`, `--navy-deep` serta mempertahankan `!important` override skin TinyMCE Silver).
  4. Pertahankan nilai computed border tombol sekunder (`.tox-button--secondary`) sebagai `var(--border-main)` agar 0 pergeseran visual, dan perbarui komentar header L3 yang masih merujuk tema lama.
  5. Jalankan verifikasi deterministik dan pastikan 0 temuan pada `public/css/admin-tinymce.css`.
- **Kontrak Data Eksplisit (`public/css/admin/tokens.css` & `public/css/admin-tinymce.css`):**
  - `public/css/admin/tokens.css` (*Typography Colors*): tambah `--text-inverse` bernilai putih murni (setara `--bg-surface`).
  - `.tox-tinymce` (L7, L9): `border: 1px solid var(--border-main) !important;`, `background-color: var(--bg-surface) !important;`
  - `.tox-tinymce:focus-within` (L17): `border-color: var(--primary) !important;`
  - `.tox-toolbar-overlord`, `.tox-toolbar`, `.tox-toolbar__primary` (L24–L25): `background-color: var(--bg-page) !important;`, `border-bottom: 1px solid var(--border-main) !important;`
  - `.tox-toolbar__group` (L30): `border-color: var(--border-main) !important;`
  - `.tox-tbtn` (L37): `color: var(--text-main) !important;`
  - `.tox-tbtn:hover` & `.tox-tbtn--enabled` (L43–L44, L49–L50): `background-color: var(--primary-subtle) !important;`, `color: var(--primary) !important;`
  - `.tox-statusbar` & `a` (L62–L64, L70): `background-color: var(--bg-page) !important;`, `border-top: 1px solid var(--border-main) !important;`, `color: var(--text-muted) !important;`, link `color: var(--primary) !important;`
  - `.tox-dialog`, `__header`, `__footer` (L81, L87–L88, L99–L100): `border*: 1px solid var(--border-main) !important;`, `background-color: var(--bg-page) !important;`
  - `.tox-dialog__title` (L95): `color: var(--adm-btn-primary-text) !important;`
  - `.tox-button--secondary` & `:hover` (L112–L114, L118): `background-color: var(--bg-surface) !important;`, `border: 1px solid var(--border-main) !important;`, `color: var(--text-main) !important;`, hover `background-color: var(--bg-hover) !important;`
  - `.tox-button:not(.tox-button--secondary)` & `:hover` (L122–L124, L128–L129): `background-color: var(--primary) !important;`, `border-color: var(--primary) !important;`, `color: var(--text-inverse) !important;`, hover `var(--primary-hover) !important;`
- **Referensi Pola:** `public/css/admin/forms-inputs.css` (isolasi token admin 0 raw hex)
- **Batasan Negatif:** Dilarang merujuk token dari `public/css/tokens.css` yang tidak terdefinisi di `public/css/admin/tokens.css`; dilarang mengubah `views/admin/posts/create.ejs`, `views/admin/posts/edit.ejs`, `public/css/admin/forms-inputs.css`, atau path `/css/admin-tinymce.css`; dilarang menghapus `!important` pada override TinyMCE.
- **Skill Relevan:** `implement-task`, `antislop-code`
- **Verifikasi Deterministik:**
  - `node scripts/lint-views.js public/css/admin-tinymce.css` (wajib 0 error, 0 warning)
  - `node tests/test-admin-css-modular.js`
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`

---

### [DONE] T-491: Hapus Blok Footer Legacy & Migrasi Token Kanonik pada `public/css/layout.css` `[Tier: Argon Medium]`
- **File Terdampak (1 file):** `public/css/layout.css`
- **Langkah Kerja:**
  1. Gunakan MCP `ctx_execute` untuk memetakan baris target pada `public/css/layout.css` (berkas >400 baris, dilarang dump mentah penuh ke konteks).
  2. Migrasikan L56 (`.section-bg-workspace`) ke `background-color: var(--bg-subtle);`.
  3. Hapus seluruh blok footer legacy mati L181–L259 (komentar `Footer Layout`, `.site-footer` duplikat awal, `.footer-top`, `.footer-col`, `.footer-links`, `.footer-bottom`) tanpa menyentuh blok `:root` header di L261+.
  4. Migrasikan seluruh 14 baris warna header/topbar/brand/mobile-toggle (eks L340–L596) dan 5 baris drawer mobile CTA (eks L1140–L1161) ke token kanonik `public/css/tokens.css` sambil mempertahankan seluruh `!important`, urutan cascade, dan selector `.hdr-wipe-*`.
  5. Bersihkan literal hex pada komentar blok footer (eks L680) **sambil mempertahankan utuh frasa `PT Euodoo Footer Layout`**, lalu migrasikan seluruh 19 baris warna blok footer aktif (eks L683–L994) ke `--surface-dark-footer`, `--color-text-inverse`, dan `--text-on-dark`.
  6. Jalankan verifikasi lint khusus `public/css/layout.css` hingga 0 temuan.
- **Kontrak Data Eksplisit (Target Token Kanonik `public/css/tokens.css`):**
  - `.section-bg-workspace`: `background-color: var(--bg-subtle);`
  - Blok L181–L259: **dihapus permanen** (`.site-footer` awal, `.footer-top`, `.footer-col*`, `.footer-links*`, `.footer-bottom`).
  - Header & Mobile Drawer bare putih (`.top-bar a:hover`, `.lang-sw .active`, `.brand-name`, `.brand-badge`, `.is-scrolled/.--solid .brand-badge`, `.mobile-toggle span`, `.menu-open .brand-badge`, `.btn-nav-mobile`, `.btn-nav-mobile:hover`): `var(--color-text-inverse)` (pertahankan `!important` di `.menu-open .brand-badge`, `.btn-nav-mobile`, `.btn-nav-mobile:hover`).
  - Header & Mobile Drawer kanonik:
    - `.is-scrolled/.--solid .brand-name` (`color`), `.is-scrolled/.--solid .brand-badge` (`background`), `.is-scrolled/.--solid .mobile-toggle span` (`background`), `.mobile-toggle.active/.menu-open .mobile-toggle span` (`background`), `.menu-open .brand-name` (`color ... !important`), `.menu-open .brand-badge` (`background ... !important`) -> `var(--surface-dark-deep)` (pertahankan `!important` eksisting).
    - `.is-scrolled/.--solid .mobile-toggle:hover` (`background`) -> `var(--color-surface-container)`.
    - `@media (max-width: 1024px) .nav-menu-cta` (`border-top`) -> `1px solid var(--color-border) !important`.
    - `@media (max-width: 1024px) .btn-nav-mobile` (`background`) -> `var(--color-primary) !important`.
    - `@media (max-width: 1024px) .btn-nav-mobile:hover` (`background`) -> `var(--color-primary-dark) !important`.
  - Komentar Header Footer (eks L680): `PT Euodoo Footer Layout (Signature Deep Forest Green)` (0 hex, menjaga substring `PT Euodoo Footer Layout`).
  - Footer Aktif (eks L683–L994): `.site-footer` `background: var(--surface-dark-footer);`, `.ft-desc` `color: var(--text-on-dark);`, serta seluruh warna putih/SVG/focus-ring (`.site-footer`, `.ft-brand-badge`, `.ft-nav-link:hover`, `.ft-nav-arrow`, `.ft-nav-link:focus-visible`, `.social-btn*`, `.social-btn svg`, `.ft-legal-link:hover`, `.ft-legal-link:focus-visible`) -> `var(--color-text-inverse)` (pertahankan `2px solid var(--color-text-inverse)` pada `:focus-visible` dan `!important` pada `.social-btn*` serta `:hover svg`).
- **Referensi Pola:** `public/css/layout.css` blok `.ft-office-*` (sudah memakai `var(--color-text-inverse)`) & `public/css/components/primitives.css`
- **Batasan Negatif:** Dilarang memecah `public/css/layout.css` ke multi-file; dilarang mengubah `views/`, `public/js/main.js`, aturan `.hdr-wipe-*`, struktur grid `.ft-main`/`.ft-offices`, atau menghapus frasa komentar `PT Euodoo Footer Layout` maupun `Responsive Media Queries for Header & Footer`; dilarang menyentuh homepage (`views/public/index.ejs`, `public/css/components/home-*.css`).
- **Skill Relevan:** `implement-task`, `antislop-code`
- **Verifikasi Deterministik:**
  - `node scripts/lint-views.js public/css/layout.css` (wajib 0 error, 0 warning)
  - `node tests/test-t241-public-ui.js`
  - `npm run lint`
  - `npm run lint:views`

---

### [DONE] T-492: Sinkronisasi 4 Tes Regresi dari Assertion Hex Literal ke Token CSS `[Tier: Argon Medium]`
- **File Terdampak (4 file):**
  1. `tests/test-rebrand-visual-functional.js`
  2. `tests/test-t140-t141-footer-bugs.js`
  3. `tests/test-t144-ui-polish.js`
  4. `tests/test-revisi-admin-v2-kelompok-b.js`
- **Langkah Kerja:**
  1. Baca baris assertion terkait pada keempat berkas tes di atas.
  2. Perbarui `tests/test-rebrand-visual-functional.js` L85 (`layoutCss`) agar memverifikasi `var(--surface-dark-footer)` dan L108 (`componentsCss`) agar memverifikasi `var(--color-primary-dark)`, disertai pemeriksaan definisi kedua token pada `public/css/tokens.css` (via `readPublicTokensCss()`).
  3. Perbarui `tests/test-t140-t141-footer-bugs.js` L14 agar memverifikasi `color: var(--color-text-inverse) !important` pada `.social-btn`.
  4. Perbarui `tests/test-t144-ui-polish.js` L33 agar memverifikasi `.ft-nav-arrow` memakai `color: var(--color-text-inverse);` dan `font-weight: 700;` (selaras dengan L28–L32 di berkas yang sama).
  5. Perbarui `tests/test-revisi-admin-v2-kelompok-b.js` L73 agar memverifikasi `admin-tinymce.css` merujuk token brand admin `var(--primary)` (dan terdefinisi di `public/css/admin/tokens.css`).
  6. Jalankan seluruh tes terkait termasuk `npm run test:footer`.
- **Kontrak Data Eksplisit (Pola Assertion Pengganti):**
  - `tests/test-rebrand-visual-functional.js`: L85 cek `layoutCss.includes('var(--surface-dark-footer)')` + definisi token di `tokens.css`; L108 cek `componentsCss.includes('var(--color-primary-dark)')` + definisi token di `tokens.css`.
  - `tests/test-t140-t141-footer-bugs.js`: L14 cek `cssContent.includes('color: var(--color-text-inverse) !important')`.
  - `tests/test-t144-ui-polish.js`: L33 cek `footerCss.includes('.ft-nav-arrow {\n  color: var(--color-text-inverse);\n  font-weight: 700;')`.
  - `tests/test-revisi-admin-v2-kelompok-b.js`: L73 cek `customCssText.includes('var(--primary)')`.
- **Referensi Pola:** `tests/test-t144-ui-polish.js` L28–L32 (`var(--color-text-inverse)`) dan `tests/helpers/readPublicCss.js`
- **Batasan Negatif:** Dilarang melemahkan, menghapus, atau men-skip assertion perilaku/kontras/zero-blue/aksesibilitas yang ada; dilarang menyentuh file CSS produksi atau `views/` pada task ini.
- **Skill Relevan:** `implement-task`, `antislop-code`
- **Verifikasi Deterministik:**
  - `node tests/test-t140-t141-footer-bugs.js`
  - `node tests/test-t144-ui-polish.js`
  - `npm run test:footer` (dengan server lokal aktif untuk bagian HTTP `test-t145`)
  - `node tests/test-rebrand-visual-functional.js` (dengan server lokal aktif)
  - `node tests/test-revisi-admin-v2-kelompok-b.js` (dengan server lokal aktif)
  - `npm run lint`

---

### [DONE] T-493: Penegakan Strict Lint (`DEFAULT_STRICT_PATHS`) & QA Visual/Kontras Multi-Viewport `[Tier: Argon Medium]`
- **File Terdampak (1 file):** `scripts/lint-views.js`
- **Langkah Kerja:**
  1. Tambahkan tepat 3 path strict baru ke `DEFAULT_STRICT_PATHS` di `scripts/lint-views.js`: `'public/css/base.css'`, `'public/css/admin-tinymce.css'`, `'public/css/layout.css'`.
  2. Jalankan gerbang kualitas CI (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`) dan verifikasi 0 error serta 0 warning di seluruh `public/css/`.
  3. Jalankan verifikasi visual & fungsional multi-viewport (`320px`–`1440px`, ID & EN) memakai suite eksisting (`tests/test-public-css-visual-qa.js`, `tests/test-admin-css-visual-qa.js`, `tests/test-t327-footer-news-alert-regression.js`) + pemeriksaan computed color & kontras WCAG AA pada header (transparan/scrolled/solid), drawer mobile, footer, skip-link, selection, dan TinyMCE (`/admin/posts/create` & `/admin/posts/:id/edit`).
  4. Konfirmasi 0 console error, 0 404 CSS, 0 horizontal overflow, dan 0 regresi visual.
- **Kontrak Data Eksplisit (`scripts/lint-views.js` `DEFAULT_STRICT_PATHS`):**
  - Tambahkan 3 entri: `'public/css/base.css'`, `'public/css/admin-tinymce.css'`, `'public/css/layout.css'`.
- **Referensi Pola:** `scripts/lint-views.js` L10–L23 (`DEFAULT_STRICT_PATHS`)
- **Batasan Negatif:** Dilarang menambahkan berkas non-token ke `excludedTokenCss`; dilarang mengubah `public/css/lightbox.css` atau `views/partials/head.ejs`; dilarang mengubah data DB atau kamus i18n.
- **Skill Relevan:** `implement-task`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views` (wajib 0 error, 0 warning untuk seluruh `public/css/**`)
  - `node scripts/lint-views.js public/css/base.css`
  - `node scripts/lint-views.js public/css/admin-tinymce.css`
  - `node scripts/lint-views.js public/css/layout.css`
  - `npm run lint:i18n`
  - `npm run test:footer`
  - `node tests/test-public-css-modular.js`
  - `node tests/test-admin-css-modular.js`
