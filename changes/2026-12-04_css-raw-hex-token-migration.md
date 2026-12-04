# Proposal: Refactor & Migrasi Raw Hex ke Design Tokens (`base.css`, `admin-tinymce.css`, `layout.css`)

Status: **MERGED TO SPEC (PENDING T-489..T-493)** | Tanggal: 2026-12-04 | Keputusan Terkunci: **1a, 2a, 3b, 4a**

---

## 1. Konteks

Audit `scripts/lint-views.js` mendeteksi 81 peringatan warna hex langsung/fallback yang tersisa di direktori `public/css/`—terkonsentrasi pada `public/css/base.css` (5), `public/css/admin-tinymce.css` (30), dan `public/css/layout.css` (46)—sementara `public/css/components/*.css`, `public/css/admin/*.css`, dan `public/css/lightbox.css` sudah 0 hex.
Di `public/css/admin-tinymce.css`, ditemukan 3 variabel tak terdefinisi pada `public/css/admin/tokens.css` (`--surface-white`, `--color-primary`, `--navy-deep`), serta perbedaan nilai token aktif vs fallback historis pada `--border-main` (`admin-tinymce.css`) dan `--text-on-dark` (`layout.css`); selain itu blok footer legacy di `layout.css` (L181–L259) terbukti memiliki 0 referensi di seluruh repo.
Proposal ini mengunci migrasi menyeluruh ke token resmi terisolasi (publik kanonik `public/css/tokens.css` vs admin `public/css/admin/tokens.css`), pembersihan blok footer legacy mati, penegakan strict lint untuk 3 berkas target, serta sinkronisasi 4 tes regresi dengan hasil visual 100% ekuivalen, WCAG AA terjaga, dan homepage dibekukan.

---

## 2. Delta Spesifikasi per Modul

### 2.1 `.agents/tech/conventions-lint.md`
- **Kondisi Lama (§4 Strategi Penegakan Baseline Lint):** `DEFAULT_STRICT_PATHS` di `scripts/lint-views.js` hanya menandai blocking `ERROR` pada view/partial Admin, `public/css/admin/`, `public/css/components/`, dan sebagian view publik refaktor; berkas `public/css/base.css`, `public/css/admin-tinymce.css`, dan `public/css/layout.css` masih berstatus non-strict (`WARN`).
- **Kondisi Baru (§4 Strategi Penegakan Baseline Lint):** Menambahkan 3 berkas target (`public/css/base.css`, `public/css/admin-tinymce.css`, `public/css/layout.css`) ke dalam `DEFAULT_STRICT_PATHS` di `scripts/lint-views.js` (**Keputusan 1a**) sehingga 0 raw hex, 0 fallback hex, dan 0 hex komentar pada ketiga berkas terkunci secara blocking (`ERROR`) di CI.

### 2.2 `.agents/tech/public-ui-css.md`
- **Kondisi Lama (§1 Tujuan & Prinsip Arsitektur):** Kebijakan *Zero Raw Hex* blocking hanya dinyatakan untuk `public/css/components/*.css` dan menyebut `public/css/layout.css` di luar cakupan siklus modularisasi.
- **Kondisi Baru (§1 Tujuan & Prinsip Arsitektur):** Memperluas kebijakan *Zero Raw Hex* blocking mencakup `public/css/base.css` dan `public/css/layout.css` dengan penamaan token kanonik eksklusif dari `public/css/tokens.css` (**Keputusan 4a**), menghapus blok footer legacy mati di `layout.css` (**Keputusan 3b**), sementara pemecahan file `layout.css` tetap di luar cakupan siklus ini.

### 2.3 `.agents/tech/admin-ui-css.md`
- **Kondisi Lama (§1–§2 Isolasi Token Admin):** Cakupan *Zero Raw Hex* hanya mencatat `public/css/admin/*.css`, belum mendokumentasikan `public/css/admin-tinymce.css` (yang dimuat bersama `views/partials/admin-header.ejs` pada `views/admin/posts/create.ejs` dan `views/admin/posts/edit.ejs`), serta belum memiliki token teks inverse eksplisit di `public/css/admin/tokens.css`.
- **Kondisi Baru (§1–§2 Isolasi Token Admin):** Menegaskan `public/css/admin-tinymce.css` wajib 0 raw hex/fallback hex, masuk strict lint (**Keputusan 1a**), dan terisolasi penuh pada `public/css/admin/tokens.css` (tanpa mencampur token publik), serta menambahkan token semantik `--text-inverse` pada kelompok *Typography Colors* di `public/css/admin/tokens.css` (**Keputusan 2a**).

### 2.4 `.agents/tech/footer.md` (Catatan Kontrak)
- **Kondisi Lama (§3 Template & Kontrak CSS):** Menjaga utuh string CSS `.ft-*` yang diawasi `tests/test-t144-ui-polish.js`, `tests/test-t145-qa-regression.js`, dan `tests/test-t241-public-ui.js`.
- **Kondisi Baru (§3 Template & Kontrak CSS):** Seluruh aturan warna `.site-footer`, `.ft-*`, dan `.social-btn*` pada `public/css/layout.css` merujuk penuh ke token `public/css/tokens.css` (`--surface-dark-footer`, `--color-text-inverse`, `--text-on-dark`) tanpa raw hex/fallback hex; blok footer legacy mati (`.footer-top`, `.footer-col`, `.footer-links`, `.footer-bottom`, dan `.site-footer` duplikat awal) dihapus permanen (**Keputusan 3b**); frasa jangkar komentar `PT Euodoo Footer Layout` dipertahankan utuh (tanpa literal hex), dan assertion pada `tests/test-t140-t141-footer-bugs.js` serta `tests/test-t144-ui-polish.js` diselaraskan ke nama token CSS (**Keputusan 4a**).

### 2.5 `.agents/tech/public-header-motion.md` (Catatan Kontrak)
- **Kondisi Lama (§1 Tipografi Header):** Hanya menyebut token warna untuk `.nav-menu .nav-link` mobile (`--color-text-main`) dan border `.site-header::before` (`--color-border`).
- **Kondisi Baru (§1 Tipografi Header):** Seluruh state warna header, topbar, brand, mobile-toggle, dan CTA mobile pada `public/css/layout.css` wajib 0 raw hex/fallback hex memakai token kanonik `public/css/tokens.css` (`--color-text-inverse`, `--surface-dark-deep`, `--color-surface-container`, `--color-border`, `--color-primary`, `--color-primary-dark`) (**Keputusan 4a**) tanpa mengubah urutan cascade, layering, maupun animasi GSAP.

---

## 3. Tabel Pemetaan Token Final (Audit dari Kode & Keputusan Terkunci)

### 3.1 `public/css/base.css` (5 temuan: 0 bare hex, 5 fallback hex — Konteks `public/css/tokens.css`, Kanonik 4a)

| Baris | Selector & Properti | Pola Lama (Audit Kode) | Token Target Final (`public/css/tokens.css`) | Kontras WCAG AA & Ekuivalensi Visual |
| :---: | :--- | :--- | :--- | :--- |
| L115 | `a:hover` (`color`) | `var(--color-primary-dark, <fallback>)` — terdefinisi, cocok | `var(--color-primary-dark)` | 8.62:1 di atas `--bg-base`, 8.24:1 di atas `--bg-subtle` (PASS AAA); 100% ekuivalen |
| L133 | `.skip-link` (`background`) | `var(--surface-dark-deep, <fallback>)` — terdefinisi, cocok | `var(--surface-dark-deep)` | Latar gelap solid; 100% ekuivalen |
| L134 | `.skip-link` (`color`) | `var(--color-on-secondary, <fallback>)` — terdefinisi, cocok | `var(--color-on-secondary)` | 17.25:1 di atas `--surface-dark-deep` (PASS AAA); 100% ekuivalen |
| L148 | `::selection` (`background-color`) | `var(--primary-subtle, <fallback>)` — terdefinisi, cocok | `var(--primary-subtle)` | Latar seleksi hijau lembut; 100% ekuivalen |
| L149 | `::selection` (`color`) | `var(--primary-dark, <fallback>)` — alias terdefinisi | `var(--color-primary-dark)` *(kanonik 4a)* | 7.78:1 di atas `--primary-subtle` (PASS AAA); 100% ekuivalen |

---

### 3.2 `public/css/admin-tinymce.css` (30 temuan: 12 bare hex, 18 fallback hex — Konteks Terisolasi `public/css/admin/tokens.css`, Keputusan 2a)

> **Verifikasi Bug A.1 & A.2 dari Kode:**
> - **3 variabel TAK TERDEFINISI** pada `public/css/admin/tokens.css` (`--surface-white` L9, `--color-primary` 6 lokasi, `--navy-deep` L95) dipetakan ke token admin terisolasi (`--bg-surface`, `--primary`, `--adm-btn-primary-text`) + 1 token semantik baru `--text-inverse` (putih murni) di `public/css/admin/tokens.css` (**Keputusan 2a**).
> - **2 ketidaksesuaian nilai token aktif vs fallback:** L113 (`.tox-button--secondary` `border`: `--border-main` aktif vs fallback lebih kuat) dan L37/L114 (`--text-main` aktif vs fallback lebih terang). Browser saat ini sudah merender `--border-main` dan `--text-main`, sehingga menghapus fallback mempertahankan 100% ekuivalensi visual terkomputasi.

| Baris | Selector & Properti | Pola Lama (Audit Kode) | Token Target Final (`public/css/admin/tokens.css`) | Kontras WCAG AA & Ekuivalensi Visual |
| :---: | :--- | :--- | :--- | :--- |
| L7 | `.tox-tinymce` (`border`) | `1px solid var(--border-main, <fallback>) !important` | `1px solid var(--border-main) !important` | Border kontainer netral; 100% ekuivalen |
| L9 | `.tox-tinymce` (`background-color`) | `var(--surface-white, <fallback>) !important` — **TAK TERDEFINISI** | `var(--bg-surface) !important` | Latar editor putih murni; 100% ekuivalen |
| L17 | `.tox-tinymce:focus-within` (`border-color`) | `var(--color-primary, <fallback>) !important` — **TAK TERDEFINISI** | `var(--primary) !important` | Indikator fokus hijau brand; 100% ekuivalen |
| L24 | `.tox-toolbar-overlord`, `.tox-toolbar`, `.tox-toolbar__primary` (`background-color`) | Bare latar halaman lembut `!important` | `var(--bg-page) !important` | Latar toolbar lembut; 100% ekuivalen |
| L25 | `.tox-toolbar-overlord`, `.tox-toolbar`, `.tox-toolbar__primary` (`border-bottom`) | `1px solid var(--border-main, <fallback>) !important` | `1px solid var(--border-main) !important` | Pemisah toolbar; 100% ekuivalen |
| L30 | `.tox-toolbar__group` (`border-color`) | Bare border netral `!important` | `var(--border-main) !important` | Pemisah grup ikon; 100% ekuivalen |
| L37 | `.tox-tbtn` (`color`) | `var(--text-main, <fallback>) !important` — computed aktif `--text-main` | `var(--text-main) !important` | 18.57:1 di atas `--bg-page` (PASS AAA); 100% ekuivalen |
| L43 | `.tox-tbtn:hover` (`background-color`) | Bare hijau lembut subtle `!important` | `var(--primary-subtle) !important` | Latar hover tombol toolbar; 100% ekuivalen |
| L44 | `.tox-tbtn:hover` (`color`) | `var(--color-primary, <fallback>) !important` — **TAK TERDEFINISI** | `var(--primary) !important` | 5.13:1 di atas `--primary-subtle` (PASS AA); 100% ekuivalen |
| L49 | `.tox-tbtn--enabled`, `:hover` (`background-color`) | Bare hijau lembut subtle `!important` | `var(--primary-subtle) !important` | Latar aktif tombol toolbar; 100% ekuivalen |
| L50 | `.tox-tbtn--enabled`, `:hover` (`color`) | `var(--color-primary, <fallback>) !important` — **TAK TERDEFINISI** | `var(--primary) !important` | 5.13:1 di atas `--primary-subtle` (PASS AA); 100% ekuivalen |
| L62 | `.tox-statusbar` (`background-color`) | Bare latar halaman lembut `!important` | `var(--bg-page) !important` | Latar statusbar; 100% ekuivalen |
| L63 | `.tox-statusbar` (`border-top`) | `1px solid var(--border-main, <fallback>) !important` | `1px solid var(--border-main) !important` | Pemisah statusbar; 100% ekuivalen |
| L64 | `.tox-statusbar` (`color`) | `var(--text-muted, <fallback>) !important` | `var(--text-muted) !important` | 4.55:1 di atas `--bg-page` (PASS AA); 100% ekuivalen |
| L70 | `.tox-statusbar a` (`color`) | `var(--color-primary, <fallback>) !important` — **TAK TERDEFINISI** | `var(--primary) !important` | 5.44:1 di atas `--bg-page` (PASS AA); 100% ekuivalen |
| L81 | `.tox-dialog` (`border`) | `1px solid var(--border-main, <fallback>) !important` | `1px solid var(--border-main) !important` | Border dialog modal; 100% ekuivalen |
| L87 | `.tox-dialog__header` (`background-color`) | Bare latar halaman lembut `!important` | `var(--bg-page) !important` | Latar header dialog; 100% ekuivalen |
| L88 | `.tox-dialog__header` (`border-bottom`) | `1px solid var(--border-main, <fallback>) !important` | `1px solid var(--border-main) !important` | Pemisah header dialog; 100% ekuivalen |
| L95 | `.tox-dialog__title` (`color`) | `var(--navy-deep, <fallback>) !important` — **TAK TERDEFINISI** | `var(--adm-btn-primary-text) !important` | 16.49:1 di atas `--bg-page` (PASS AAA); 100% ekuivalen |
| L99 | `.tox-dialog__footer` (`background-color`) | Bare latar halaman lembut `!important` | `var(--bg-page) !important` | Latar footer dialog; 100% ekuivalen |
| L100 | `.tox-dialog__footer` (`border-top`) | `1px solid var(--border-main, <fallback>) !important` | `1px solid var(--border-main) !important` | Pemisah footer dialog; 100% ekuivalen |
| L112 | `.tox-button--secondary` (`background-color`) | Bare putih murni `!important` | `var(--bg-surface) !important` | Latar tombol sekunder; 100% ekuivalen |
| L113 | `.tox-button--secondary` (`border`) | `1px solid var(--border-main, <fallback lebih kuat>) !important` | `1px solid var(--border-main) !important` | Menjaga nilai terkomputasi saat ini 100% identik |
| L114 | `.tox-button--secondary` (`color`) | `var(--text-main, <fallback>) !important` — computed aktif `--text-main` | `var(--text-main) !important` | 19.43:1 di atas `--bg-surface` (PASS AAA); 100% ekuivalen |
| L118 | `.tox-button--secondary:hover` (`background-color`) | Bare latar hover abu lembut `!important` | `var(--bg-hover) !important` | 17.74:1 dengan `--text-main` (PASS AAA); 100% ekuivalen |
| L122 | `.tox-button:not(.tox-button--secondary)` (`background-color`) | `var(--color-primary, <fallback>) !important` — **TAK TERDEFINISI** | `var(--primary) !important` | Latar tombol primer; 100% ekuivalen |
| L123 | `.tox-button:not(.tox-button--secondary)` (`border-color`) | `var(--color-primary, <fallback>) !important` — **TAK TERDEFINISI** | `var(--primary) !important` | Border tombol primer; 100% ekuivalen |
| L124 | `.tox-button:not(.tox-button--secondary)` (`color`) | Bare putih murni `!important` | `var(--text-inverse) !important` *(token baru 2a)* | 5.69:1 di atas `--primary` (PASS AA); 100% ekuivalen |
| L128 | `.tox-button:not(.tox-button--secondary):hover` (`background-color`) | Bare hijau gelap hover `!important` | `var(--primary-hover) !important` | Latar hover tombol primer; 100% ekuivalen |
| L129 | `.tox-button:not(.tox-button--secondary):hover` (`border-color`) | Bare hijau gelap hover `!important` | `var(--primary-hover) !important` | 8.62:1 dengan `--text-inverse` (PASS AAA); 100% ekuivalen |

---

### 3.3 `public/css/layout.css` (46 temuan -> 6 dihapus bersama blok legacy mati + 39 kode & 1 komentar dimigrasi — Konteks `public/css/tokens.css`, Keputusan 3b & 4a)

> **Verifikasi Audit Kode pada `layout.css`:**
> - **Blok Footer Legacy (L181–L259) DIHAPUS (**Keputusan 3b**):** `.footer-top`, `.footer-col`, `.footer-links`, `.footer-bottom` memiliki **0 referensi** di seluruh `views/`, `public/js/`, `public/css/`, dan `tests/`; `.site-footer` L184–L190 sepenuhnya ditimpa oleh L682–L687.
> - **Komentar Jangkar Footer (L680):** Hapus literal hex dari komentar sambil mempertahankan utuh frasa `PT Euodoo Footer Layout` agar `test-t144-ui-polish.js`, `test-t145-qa-regression.js`, dan `test-t327-footer-news-alert-regression.js` tetap lulus.
> - **Kesesuaian Tes terhadap Penamaan Kanonik (Keputusan 4a):** Audit seluruh berkas `tests/*.js` memastikan 0 tes memeriksa nama alias `--navy`, `--primary`, `--primary-dark`, `--surface-container`, atau `--border` di `layout.css`/`base.css`.

| Baris | Selector & Properti | Pola Lama (Audit Kode) | Aksi / Token Target Final (`public/css/tokens.css`) | Kontras WCAG AA & Ekuivalensi Visual |
| :---: | :--- | :--- | :--- | :--- |
| L56 | `.section-bg-workspace` (`background-color`) | `var(--bg-subtle, var(--color-workspace-bg, <fallback>))` | `var(--bg-subtle)` | Dual-token latar publik subtle; 100% ekuivalen |
| L181–L259 | Blok Footer Legacy (komentar `Footer Layout`, `.site-footer` duplikat L185, `.footer-top`, `.footer-col` L213/L222, `.footer-links` L235/L241, `.footer-bottom` L250) | 1 fallback + 5 bare hex pada CSS mati (0 referensi repo) | **HAPUS BLOK L181–L259** (**Keputusan 3b**) | 0 dampak visual (`.site-footer` aktif tetap di L682–L687; membersihkan 79 baris CSS mati & 2 pasangan kontras rendah) |
| L340 | `.top-bar a:hover` (`color`) | Bare putih murni | `var(--color-text-inverse)` | Kontras tinggi di atas `--topbar-bg` / hero gelap; 100% ekuivalen |
| L355 | `.lang-sw .active` (`color`) | Bare putih murni | `var(--color-text-inverse)` | Kontras tinggi pada topbar; 100% ekuivalen |
| L424 | `.brand-name` (`color`) | Bare putih murni | `var(--color-text-inverse)` | Header transparan di atas hero; 100% ekuivalen |
| L431 | `.header-wrap.is-scrolled/.header-wrap--solid .brand-name` (`color`) | `var(--navy, <fallback>)` | `var(--surface-dark-deep)` *(kanonik 4a)* | 17.25:1 di atas header solid putih (PASS AAA); 100% ekuivalen |
| L439 | `.brand-badge` (`color`) | Bare putih murni | `var(--color-text-inverse)` | Badge header transparan; 100% ekuivalen |
| L447 | `.header-wrap.is-scrolled/.header-wrap--solid .brand-badge` (`background`) | `var(--navy, <fallback>)` | `var(--surface-dark-deep)` *(kanonik 4a)* | Latar gelap badge scrolled/solid; 100% ekuivalen |
| L448 | `.header-wrap.is-scrolled/.header-wrap--solid .brand-badge` (`color`) | Bare putih murni | `var(--color-text-inverse)` | 17.25:1 di atas `--surface-dark-deep` (PASS AAA); 100% ekuivalen |
| L540 | `@media (hover: hover)` `.is-scrolled/--solid .mobile-toggle:hover` (`background`) | `var(--surface-container, <fallback>)` | `var(--color-surface-container)` *(kanonik 4a)* | Latar hover tombol hamburger; 100% ekuivalen |
| L548 | `.mobile-toggle span` (`background`) | Bare putih murni | `var(--color-text-inverse)` | Garis ikon menu header transparan; 100% ekuivalen |
| L557 | `.is-scrolled/--solid .mobile-toggle span` (`background`) | `var(--navy, <fallback>)` | `var(--surface-dark-deep)` *(kanonik 4a)* | 17.25:1 di atas header solid; 100% ekuivalen |
| L574 | `.mobile-toggle.active span`, `.menu-open .mobile-toggle span` (`background`) | `var(--navy, <fallback>)` | `var(--surface-dark-deep)` *(kanonik 4a)* | 17.25:1 pada state menu terbuka; 100% ekuivalen |
| L591 | `.header-wrap.menu-open .brand-name` (`color`) | `var(--navy, <fallback>) !important` | `var(--surface-dark-deep) !important` *(kanonik 4a)* | 17.25:1 pada state drawer terbuka; 100% ekuivalen |
| L595 | `.header-wrap.menu-open .brand-badge` (`background`) | `var(--navy, <fallback>) !important` | `var(--surface-dark-deep) !important` *(kanonik 4a)* | Latar badge drawer terbuka; 100% ekuivalen |
| L596 | `.header-wrap.menu-open .brand-badge` (`color`) | Bare putih murni `!important` | `var(--color-text-inverse) !important` | 17.25:1 di atas latar gelap badge; 100% ekuivalen |
| L680 | Komentar blok footer | Komentar memuat literal hex di samping `PT Euodoo Footer Layout` | Ubah komentar menjadi `PT Euodoo Footer Layout (Signature Deep Forest Green)` | 0 perubahan visual; menjaga kontrak string 3 tes footer |
| L683 | `.site-footer` (`background`) | `var(--surface-dark-footer, <fallback>)` | `var(--surface-dark-footer)` | Latar hijau hutan footer; 100% ekuivalen (update tes rebrand L85) |
| L684 | `.site-footer` (`color`) | Bare putih murni | `var(--color-text-inverse)` | 8.62:1 di atas `--surface-dark-footer` (PASS AAA); 100% ekuivalen |
| L702 | `.ft-brand-badge` (`color`) | Bare putih murni | `var(--color-text-inverse)` | Teks putih di atas badge semi-transparan footer; 100% ekuivalen |
| L725 | `.ft-desc` (`color`) | `var(--text-on-dark, <fallback lebih gelap>)` — computed aktif `--text-on-dark` | `var(--text-on-dark)` | 7.00:1 di atas `--surface-dark-footer` (PASS AAA); 100% ekuivalen |
| L861, L868 | `.ft-nav-link:hover` (global & `@media (hover: hover)`) (`color`) | Bare putih murni | `var(--color-text-inverse)` | >= 7.5:1 di atas latar hover footer (PASS AAA); 100% ekuivalen |
| L874, L884 | `.ft-nav-link:hover .ft-nav-arrow` & `.ft-nav-arrow` (`color`) | Bare putih murni | `var(--color-text-inverse)` | 8.62:1 (PASS AAA); 100% ekuivalen (update tes T-144 L33) |
| L879 | `.ft-nav-link:focus-visible` (`outline`) | `2px solid <bare putih>` | `2px solid var(--color-text-inverse)` | Focus ring 8.62:1 (PASS WCAG 2.2 AA); 100% ekuivalen |
| L926, L947, L962 | `.social-btn`, `:hover`, `:focus-visible` (`color`) | Bare putih murni `!important` | `var(--color-text-inverse) !important` | 8.62:1 (PASS AAA); `!important` dijaga (update tes T-140/141 L14) |
| L937, L938, L953, L954 | `.social-btn svg` & `:hover svg` (`fill`, `color`) | Bare putih murni (dan `!important` saat hover) | `var(--color-text-inverse)` (pertahankan `!important` pada `:hover svg`) | Ikon SVG kontras 8.62:1 (PASS AAA); 100% ekuivalen |
| L960 | `.social-btn:focus-visible` (`outline`) | `2px solid <bare putih>` | `2px solid var(--color-text-inverse)` | Focus ring 8.62:1; 100% ekuivalen |
| L989 | `.ft-legal-link:hover` (`color`) | Bare putih murni | `var(--color-text-inverse)` | 8.62:1 (PASS AAA); 100% ekuivalen |
| L994 | `.ft-legal-link:focus-visible` (`outline`) | `2px solid <bare putih>` | `2px solid var(--color-text-inverse)` | Focus ring 8.62:1; 100% ekuivalen |
| L1140 | `@media (max-width: 1024px)` `.nav-menu-cta` (`border-top`) | `1px solid var(--border, <fallback>) !important` | `1px solid var(--color-border) !important` *(kanonik 4a)* | Pemisah CTA drawer mobile; 100% ekuivalen |
| L1153 | `@media (max-width: 1024px)` `.btn-nav-mobile` (`background`) | `var(--primary, <fallback>) !important` | `var(--color-primary) !important` *(kanonik 4a)* | Latar tombol CTA mobile; 100% ekuivalen |
| L1154 | `@media (max-width: 1024px)` `.btn-nav-mobile` (`color`) | Bare putih murni `!important` | `var(--color-text-inverse) !important` | 5.69:1 di atas `--color-primary` (PASS AA); 100% ekuivalen |
| L1160 | `@media (max-width: 1024px)` `.btn-nav-mobile:hover` (`background`) | `var(--primary-dark, <fallback>) !important` | `var(--color-primary-dark) !important` *(kanonik 4a)* | Latar hover CTA mobile; 100% ekuivalen |
| L1161 | `@media (max-width: 1024px)` `.btn-nav-mobile:hover` (`color`) | Bare putih murni `!important` | `var(--color-text-inverse) !important` | 8.62:1 di atas `--color-primary-dark` (PASS AAA); 100% ekuivalen |

---

## 4. Keputusan Terkunci (Diputuskan Azis: 2026-12-04)

| # | Topik Keputusan | Pilihan Terkunci | Dampak Implementasi |
| :-: | :--- | :---: | :--- |
| 1 | Penegakan `DEFAULT_STRICT_PATHS` di `scripts/lint-views.js` | **Opsi a** | Tambahkan tepat 3 berkas target (`public/css/base.css`, `public/css/admin-tinymce.css`, `public/css/layout.css`) ke `DEFAULT_STRICT_PATHS` (`public/css/lightbox.css` tidak diubah). |
| 2 | Pemetaan token `admin-tinymce.css` terhadap `public/css/admin/tokens.css` | **Opsi a** | Petakan ke `--primary`, `--bg-surface`, `--adm-btn-primary-text` + tambah 1 token semantik `--text-inverse` (putih murni) di `public/css/admin/tokens.css`; path `/css/admin-tinymce.css` dan EJS tetap. |
| 3 | Penanganan blok footer legacy di `public/css/layout.css` (L181–L259) | **Opsi b** | Hapus permanen blok mati L181–L259 (`.site-footer` duplikat awal, `.footer-top`, `.footer-col`, `.footer-links`, `.footer-bottom`; terverifikasi 0 referensi repo). |
| 4 | Pembaruan 4 tes regresi & konvensi nama token di `base.css`/`layout.css` | **Opsi a** | Perbarui assertion 4 tes (termasuk L108 `test-rebrand-visual-functional.js`) ke nama token CSS + standarisasi variabel alias di `base.css`/`layout.css` ke nama kanonik (`--color-primary`, `--color-primary-dark`, `--surface-dark-deep`, `--color-surface-container`, `--color-border`). |

---

## 5. Rencana Task Final (Medium-Ready & Context-Engineered)

> Penomoran melanjutkan `3-TASKS.md` aktif (**T-488** -> mulai **T-489**). Seluruh cabang keputusan sudah dikunci (**1a, 2a, 3b, 4a**) dan tiap task dibatasi 1–4 file untuk eksekusi **1 sesi = 1 task** pada model Medium.

### T-489: Migrasi Fallback Hex ke Token Kanonik Publik pada `public/css/base.css` `[Tier: Hydrogen Medium]`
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

### T-490: Isolasi Token Admin (`--text-inverse`) & Migrasi Raw Hex pada `public/css/admin-tinymce.css` `[Tier: Argon Medium]`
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

### T-491: Hapus Blok Footer Legacy & Migrasi Token Kanonik pada `public/css/layout.css` `[Tier: Argon Medium]`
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

### T-492: Sinkronisasi 4 Tes Regresi dari Assertion Hex Literal ke Token CSS `[Tier: Argon Medium]`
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

### T-493: Penegakan Strict Lint (`DEFAULT_STRICT_PATHS`) & QA Visual/Kontras Multi-Viewport `[Tier: Argon Medium]`
- **File Terdampak (1 file):** `scripts/lint-views.js`
- **Langkah Kerja:**
  1. Tambahkan tepat 3 path strict baru ke `DEFAULT_STRICT_PATHS` di `scripts/lint-views.js` (**Keputusan 1a**): `'public/css/base.css'`, `'public/css/admin-tinymce.css'`, `'public/css/layout.css'`.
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

---

## 6. Dampak Ukuran Modul Spesifikasi

| Berkas Spesifikasi | Ukuran Saat Ini | Baris Saat Ini | Batas Aturan | Status & Mitigasi Saat Merge |
| :--- | :---: | :---: | :---: | :--- |
| `.agents/INDEX.md` | 9.60 KB | 54 baris | <= 60 baris | **AMAN** (54 <= 60 baris; update tanggal verifikasi tidak menambah baris). |
| `.agents/tech/conventions-lint.md` | 2.49 KB | 29 baris | <= ~8 KB | **AMAN** (delta 1 kalimat di §4). |
| `.agents/tech/footer.md` | 2.79 KB | 28 baris | <= ~8 KB | **AMAN** (delta 1–2 baris di §3). |
| `.agents/tech/public-header-motion.md` | 6.84 KB | 57 baris | <= ~8 KB | **AMAN** (delta 1 baris di §1; tetap ~7.0 KB). |
| `.agents/tech/admin-ui-css.md` | **7.69 KB** | 79 baris | <= ~8 KB | **MENDEKATI BATAS:** saat Merge, padatkan redaksi §1/§2/§5 saat menambahkan `admin-tinymce.css` & `--text-inverse` agar tetap `<= 7.9 KB` (atau pecah §5 ke sub-modul bila lewat 8 KB). |
| `.agents/tech/public-ui-css.md` | **10.13 KB** | 69 baris | <= ~8 KB | **SUDAH MELEBIHI BATAS (~8 KB):** saat Merge, timpa 1 kalimat di §1 tanpa menambah ukuran byte; pemecahan peta 25 berkas (§3) / daftar 70 class mati (§5) dapat diusulkan bila diinginkan (kuota `INDEX.md` masih tersisa 6 baris). |

---

## 7. Rencana CLOSE (Setelah Seluruh Task T-489..T-493 `[DONE]`)

1. Jalankan gerbang kualitas penuh (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, `npm run test:footer`, serta suite Playwright/regresi terkait).
2. Hapus penanda `[PENDING T-489..T-493]` pada modul `tech/` terkait.
3. Pindahkan `changes/2026-12-04_css-raw-hex-token-migration.md` ke `.agents/archive/`.
4. Pindahkan task selesai `T-489..T-493` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md` dan perbarui ringkasan jumlah task selesai (493 task, next `T-494`).
5. Perbarui tanggal verifikasi pada modul terkait dan `.agents/INDEX.md`:
   - `.agents/tech/conventions-lint.md`
   - `.agents/tech/public-ui-css.md`
   - `.agents/tech/admin-ui-css.md`
   - `.agents/tech/footer.md`
   - `.agents/tech/public-header-motion.md`
6. Tambahkan 1 baris entri di `.agents/CHANGELOG.md`:
   - `2026-12-04 | Migrasi 0 raw hex/fallback ke design tokens terisolasi & kanonik pada base.css, admin-tinymce.css, dan layout.css (hapus blok footer legacy mati) + penegakan strict lint & sinkronisasi tes regresi | T-489..T-493`
