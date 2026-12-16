Status: ACTIVE | Terakhir diverifikasi: 2026-12-14 | Kode: public/css/admin/tokens.css, public/css/admin/buttons.css, public/css/admin/forms-inputs.css, public/js/admin-form-validation.js, public/js/admin.js

# Tech Spec: Standar Komponen UI, Tombol & Validasi Form Admin (Admin UI)

## 1. Ruang Lingkup & Isolasi Class
Sub-modul ini mendefinisikan arsitektur teknis komponen tombol terpadu (`.adm-btn-*`), tombol aksi urut/hapus baris (`.adm-order-btn-*`), tampilan slug ringkas (`.adm-slug-text`), modul validasi formulir sisi klien (`public/js/admin-form-validation.js`), serta standarisasi dialog SweetAlert2 di panel Admin CMS tanpa mengubah class tombol publik (`.btn-*`). Spesifikasi paginasi bersama Varian 1 (`.pgn-*`) dipisahkan ke [tech/admin-ui-pagination.md](admin-ui-pagination.md), dropdown kustom (`.eu-dd-*`) ke [tech/admin-ui-dropdown.md](admin-ui-dropdown.md), peta arsitektur CSS modular admin (`public/css/admin/*.css`) ke [tech/admin-ui-css.md](admin-ui-css.md), dan Tabs Growing Underline serta Bulk Delete (`.adm-bulk-*`) ke [tech/admin-ui-tabs-bulk.md](admin-ui-tabs-bulk.md).

---

## 2. Arsitektur Komponen Tombol Admin (`.adm-btn-*`)

### A. Token Desain (`public/css/admin/tokens.css`)
- `--color-leaf-soft`: token warna dasar hijau lembut daun untuk tombol utama admin.
- `--adm-btn-primary-bg`: `var(--color-leaf-soft)`, `--adm-btn-primary-hover-bg`, `--adm-btn-primary-border`, `--adm-btn-primary-hover-border`, dan `--adm-btn-primary-text` (`var(--text-main)`).

### B. Struktur Class & Varian (`public/css/admin/buttons.css`)
- **Base (`.adm-btn`):** `inline-flex`, `align-items: center`, `justify-content: center`, `gap: 6px`, `padding: 6px 14px`, `font-size: 12px`, `font-weight: 600`, `border-radius: var(--r-md)`, `box-shadow: var(--shadow-xs)`, `white-space: nowrap`, transisi berbasis `var(--ease)`.
- **Varian 1 - Primary (`.adm-btn-primary`):** Latar `var(--adm-btn-primary-bg)`, border `var(--adm-btn-primary-border)`, teks & ikon `var(--adm-btn-primary-text)` (WCAG AAA).
- **Varian 2 - Secondary (`.adm-btn-secondary`):** Latar `var(--bg-surface)`, border `var(--border-main)`, teks & ikon `var(--primary)`; hover memakai `var(--primary-subtle)`, `var(--primary-border)`, `var(--primary-hover)`.
- **Varian 3 - Neutral (`.adm-btn-neutral`):** Latar `var(--bg-surface)`, border `var(--border-main)`, teks & ikon `var(--text-secondary)`; hover memakai `var(--bg-subtle)`, `var(--text-main)`.
- **Varian 4 - Danger (`.adm-btn-danger`):** Latar `var(--st-ditolak-bg)`, border `var(--st-ditolak-border)`, teks & ikon `var(--st-ditolak-text)` dengan state hover berbasis token `--danger-hover-*`.
- **Modifier Ukuran & State:** `.adm-btn-sm`, `.adm-btn-block`, `.is-loading` / `:disabled`, dan `min-height: 44px` pada `@media (max-width: 768px)`.

### C. Animasi Mikro & Ikon SVG Kiri
- Setiap `.adm-btn` memuat tepat 1 ikon `<svg class="adm-btn-icon" aria-hidden="true">` (`14px x 14px`, `stroke-width="2"`).
- Efek hover di dalam `@media (hover: hover)` menggunakan `transform: translateY(-1px)` serta rotasi/translasi/skala ikon kontekstual, dan dinonaktifkan pada `@media (prefers-reduced-motion: reduce)`.

### D. Komponen Shared Tombol Urut & Hapus Baris/Item (`.adm-order-btn-*`)
- Didefinisikan terpusat di `public/css/admin/buttons.css` (dimuat global via `views/partials/admin-header.ejs`) agar dipakai ulang di Varian Produk (`admin-product-variants.js`), Tabel Ukuran (`admin-size-table.js`), dan Settings Footer Kanan (`admin-settings-footer.js`) tanpa duplikasi CSS dan tanpa memodifikasi `.adm-btn-*` maupun `.btn-row-action`/`.btn-row-delete` di `forms-inputs.css`.
- **Kontainer & Base:** `.adm-order-actions` (`inline-flex`, `align-items: center`, `gap: 6px`, `flex-wrap: nowrap`); `.adm-order-btn` (`36x36px`, `min-width: 36px`, `padding: 0`, `border-radius: var(--r-md)`, `inline-flex`, `flex-shrink: 0`); otomatis `44x44px` (`min-width: 44px`) pada `@media (max-width: 640px), (pointer: coarse)`.
- **Varian Naik/Turun (`.adm-order-btn--move`):** Default `background: var(--primary-subtle)`, `border: 1px solid var(--primary-border)`, `color: var(--primary)`, `box-shadow: var(--shadow-xs)`; hover (`@media (hover: hover)`) `var(--primary)` / `var(--bg-surface)` + `translateY(-1px)`; active `var(--primary-hover)` / `var(--bg-surface)`; focus-visible `outline: 2px solid var(--primary); outline-offset: 2px; box-shadow: var(--focus-ring)`; disabled `var(--bg-subtle)`, `var(--border-main)`, `var(--text-tertiary)`, `opacity: 0.55`, `cursor: not-allowed`.
- **Varian Hapus (`.adm-order-btn--delete`):** Default `background: var(--bg-surface-alt)`, `border: 1px solid var(--border-main)`, `color: var(--text-muted)`; hover (`@media (hover: hover)`) `var(--danger-hover-bg)`, `var(--st-ditolak-border)`, `var(--danger-solid)`; active `var(--danger-hover-bg)`, `var(--danger-hover-border)`, `var(--danger-text-deep)`; focus-visible `outline: 2px solid var(--danger-solid); outline-offset: 2px`; disabled netral konsisten.
- **Ikon SVG Aman (DOM API `createElementNS`):** `.adm-order-icon-chevron` (`16x16px`, `stroke-width="2.4"`) dan `.adm-order-icon-trash` (`15x15px`, `stroke-width="2"`); transisi/transform dinonaktifkan di `@media (prefers-reduced-motion: reduce)`.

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
- Seluruh interaksi memakai event delegation di script eksternal tanpa handler inline; seluruh tautan `target="_blank"` di `views/admin/**/*.ejs` wajib menyertakan `rel="noopener noreferrer"` `[PENDING T-605, T-606]`.
