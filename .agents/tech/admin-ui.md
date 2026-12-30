Status: ACTIVE | Terakhir diverifikasi: 2026-12-17 | Kode: public/css/admin/tokens.css, public/css/admin/buttons.css, public/css/admin/forms-inputs.css, public/js/admin-form-validation.js, public/js/admin.js

# Tech Spec: Standar Komponen UI, Tombol & Validasi Form Admin (Admin UI)

## 1. Ruang Lingkup & Isolasi Class
Sub-modul ini mendefinisikan arsitektur teknis komponen tombol terpadu (`.adm-btn-*`), tombol aksi urut/hapus baris (`.adm-order-btn-*`), tampilan slug ringkas (`.adm-slug-text`), modul validasi formulir sisi klien (`public/js/admin-form-validation.js`), serta standarisasi dialog SweetAlert2 di panel Admin CMS tanpa mengubah class tombol publik (`.btn-*`). Spesifikasi paginasi bersama Varian 1 (`.pgn-*`) dipisahkan ke [tech/admin-ui-pagination.md](admin-ui-pagination.md), dropdown kustom (`.eu-dd-*`) ke [tech/admin-ui-dropdown.md](admin-ui-dropdown.md), peta arsitektur CSS modular admin (`public/css/admin/*.css`) ke [tech/admin-ui-css.md](admin-ui-css.md), dan Tabs Growing Underline serta Bulk Delete (`.adm-bulk-*`) ke [tech/admin-ui-tabs-bulk.md](admin-ui-tabs-bulk.md).

---

## 2. Arsitektur Komponen Tombol Admin (`.adm-btn-*`)

### A. Token Desain (`public/css/admin/tokens.css`)
- `--color-leaf-soft`: token warna dasar hijau lembut daun untuk tombol utama admin.
- `--adm-btn-primary-bg`: `var(--color-leaf-soft)`, `--adm-btn-primary-hover-bg`, `--adm-btn-primary-border`, `--adm-btn-primary-hover-border`, dan `--adm-btn-primary-text` (`var(--text-main)`).

### B. Struktur Class & Varian (`public/css/admin/buttons.css`)
- **Base (`.adm-btn`):** `inline-flex`, `align-items: center`, `justify-content: center`, `gap: 6px`, `padding: 6px 14px`, `font-size: 12px`, `font-weight: 600`, `border-radius: var(--r-md)`, `box-shadow: var(--shadow-xs)`, `white-space: nowrap`, transisi `var(--ease)`.
- **4 Varian:** `.adm-btn-primary` (`var(--adm-btn-primary-*)`, AAA), `.adm-btn-secondary` (`var(--bg-surface)`/`var(--border-main)`/`var(--primary)`, hover `var(--primary-*)`), `.adm-btn-neutral` (`var(--text-secondary)`, hover `var(--bg-subtle)`/`var(--text-main)`), `.adm-btn-danger` (`var(--st-ditolak-*)`, hover `var(--danger-hover-*)`).
- **Modifier & Animasi Mikro:** `.adm-btn-sm`, `.adm-btn-block`, `.is-loading` / `:disabled`, `min-height: 44px` (`<= 768px`), ikon `<svg class="adm-btn-icon" aria-hidden="true">` (`14x14px`, `stroke-width="2"`), hover `translateY(-1px)` di `@media (hover: hover)`, nonaktif di `prefers-reduced-motion: reduce`.

### C. Komponen Shared Tombol Urut & Hapus Baris/Item (`.adm-order-btn-*`)
- Terpusat di `public/css/admin/buttons.css` (dipakai di `admin-product-variants.js`, `admin-size-table.js`, `admin-settings-footer.js` tanpa memodifikasi `.adm-btn-*` atau `.btn-row-action`/`.btn-row-delete`).
- **Kontainer & Ukuran:** `.adm-order-actions` (`inline-flex`, `gap: 6px`, `flex-wrap: nowrap`); `.adm-order-btn` (`36x36px`, `border-radius: var(--r-md)`, otomatis `44x44px` pada `<= 640px` / `pointer: coarse`).
- **Varian:** `.adm-order-btn--move` (`var(--primary-subtle)`/`var(--primary-border)`/`var(--primary)`, hover `@media (hover: hover)` `var(--primary)`/`var(--bg-surface)` + `translateY(-1px)`, focus `var(--focus-ring)`, disabled `opacity: 0.55`); `.adm-order-btn--delete` (`var(--bg-surface-alt)`/`var(--border-main)`/`var(--text-muted)`, hover `var(--danger-hover-bg)`/`var(--st-ditolak-border)`/`var(--danger-solid)`). Ikon SVG via `createElementNS` (`.adm-order-icon-chevron` `16px`, `.adm-order-icon-trash` `15px`); nonaktif di `prefers-reduced-motion: reduce`.

---

## 3. Standar Tampilan Slug Admin (`.adm-slug-text`)
- Di tabel daftar Produk, Artikel Berita, Merek, dan Kategori (`public/css/admin/forms-inputs.css`), sub-baris slug dirender sebagai **1 baris slug tunggal** `<div class="adm-slug-text" title="<%= item.slug %>"><%= item.slug %></div>` (`font-family: var(--font-mono)`, `font-size: 11.5px`, `color: var(--text-muted)`, `max-width: clamp(140px, 28vw, 320px)`, `text-overflow: ellipsis`, `white-space: nowrap`) tanpa `&bull;`, tanpa judul EN, dan tanpa prefix `slug:`.

---

## 4. Modul Validasi Formulir Terpusat (`public/js/admin-form-validation.js`)
1. **Inisialisasi & Siklus Validasi:** Mengatur `novalidate` pada seluruh `<form>` admin; memvalidasi field standar dan komponen kustom (TinyMCE, Media Picker, `.eu-dd`, repeater WhatsApp, tabel ukuran) saat Submit, lalu memvalidasi secara *live* (`input`/`change`) pada field yang memiliki `data-had-error="true"`.
2. **Error Inline & Auto-Open Tab:** Menampilkan `<div class="adm-field-error" role="alert">` dengan token `var(--color-error)`, membuka panel tab tersembunyi bila diperlukan, melakukan smooth scroll ke field error pertama, dan mengunci tombol submit dengan `.is-loading` saat valid.

---

## 5. Dialog SweetAlert2 Bertema, Toast Aman & Kepatuhan CSP
- Menggantikan `alert()` dan `confirm()` native dengan `window.showAdminAlert` dan `window.showAdminConfirm` di `public/js/admin.js` (`confirmButton: 'adm-btn adm-btn-danger'`, `cancelButton: 'adm-btn adm-btn-neutral'`), dengan gaya modal di `public/css/admin/modals-overlays.css`.
- **Anti-Stored XSS Dialog & Toast (`public/js/admin.js`, `public/js/media-picker.js`, `public/css/admin/modals-overlays.css`):**
  - `showAdminAlert` dan `showAdminConfirm` secara default menggunakan properti `text:` SweetAlert2 (teks murni aman) disertai class `.adm-swal-preline` (`white-space: pre-line`) agar karakter `\n` (seperti di `public/js/admin-bulk-delete.js`) tampil rapi tanpa parsing HTML. Properti `html:` hanya aktif bila pemanggil mengirim `isTrustedHtml: true` secara eksplisit (termasuk dialog peringatan media sedang dipakai di `public/js/media-picker.js` dengan seluruh nilai dinamis ter-escape `& < > " '`).
  - `showAdminToast` membangun ikon centang SVG statis via DOM API (`createElementNS`, class `.adm-toast-icon`, `aria-hidden="true"`, `stroke="currentColor"`, warna token `var(--emerald-border)` di `modals-overlays.css` tanpa hex mentah) dan menulis pesan melalui `textContent` (bebas `innerHTML`).
- Seluruh interaksi memakai event delegation di script eksternal tanpa handler inline; seluruh tautan `target="_blank"` di `views/admin/**/*.ejs` wajib menyertakan `rel="noopener noreferrer"`.
- **SweetAlert2 Error & Rate Limit Login Admin (`/admin/login`) `[PENDING T-678]` `[PENDING T-679]`:**
  - `controllers/admin/authController.js` & `middleware/rateLimiter.js` (`loginLimiter` HTTP `429` + header `Retry-After`) mempertahankan `error` & whitelist `LOGIN_ERROR_MESSAGES`, serta meneruskan `loginAlert` (`{ code, title, icon, retryAfterSeconds }` atau `null`). Status `locked` dan `unauthorized` keduanya memancarkan `code: 'invalid_credentials'` & pesan generik identik (anti account-enumeration).
  - `views/admin/login.ejs` menghapus banner statis `.alert-error` sepenuhnya, memuat `/vendor/sweetalert2/sweetalert2.min.css`, `/css/admin/modals-overlays.css`, dan `/vendor/sweetalert2/sweetalert2.min.js`, serta menyalurkan metadata ter-escape via `data-login-alert-{code,title,message,icon,retry-after}` pada `.adm-login-card` (CSP-safe: 0 inline script/handler/style).
  - `public/js/admin-login.js` memicu `Swal.fire` bertema Euodoo (`buttonsStyling: false`, `swal2-custom-*`, `adm-btn adm-btn-primary`, bebas `innerHTML` dinamis) hanya untuk error respons server (validasi field client-side tetap inline via `admin-form-validation.js`), menampilkan hitung mundur `mm:ss` berbasis DOM API + menonaktifkan `.adm-login-btn-submit` saat `code === 'rate_limited'` hingga cooldown `0`, serta membersihkan `?error=` via `history.replaceState`. Style cooldown (`.adm-login-cooldown-badge`, `.adm-login-cooldown-note`) ter-scope di `public/css/admin/page-auth.css`.
