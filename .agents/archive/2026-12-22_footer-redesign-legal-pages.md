# Proposal: Redesign Footer Publik & Halaman Terms & Conditions + Privacy Policy

**Status:** MERGED KE SPEC (Menunggu Implementasi `T-658..T-663`)

## 1. Konteks
Footer publik (`views/partials/footer.ejs`, `public/css/layout.css`) masih memiliki kotak visual padat, kontras teks baris bawah yang pudar, tautan `Sitemap` di UI, serta tautan legal yang menunjuk ke `/about`. Proposal ini merapikan desain `.site-footer` mengacu struktur 2 kolom bersih pada `Design/Screenshot 2026-12-22 142131.png` (tetap palet hijau token `public/css/tokens.css`, tanpa menyentuh `views/public/index.ejs`) dan menambahkan halaman publik dwibahasa Syarat & Ketentuan serta Kebijakan Privasi.

---

## 2. Delta Spesifikasi

### A. Diagnosa Akar Masalah Bug (dari Kode Aktif)
1. **Tautan legal menunjuk ke `/about`:** Pada `views/partials/footer.ejs` baris 173-174, kedua tautan `Syarat & Ketentuan` (`Terms & Conditions`) dan `Kebijakan Privasi` (`Privacy Policy`) di-hardcode ke `<%= toLocalePath('/about') %>` karena rute dan halaman legal khusus belum pernah dibuat; baris 175 juga merender tautan UI `<a href="/sitemap.xml">Peta Situs / Sitemap</a>`.
2. **Kontras teks footer pudar:** Pada `public/css/layout.css` baris 824 dan 895, `.ft-bottom` dan `.ft-legal-link` memakai `color: rgba(255, 255, 255, 0.65)` di atas latar `var(--surface-dark-footer)` (rasio ~4.6:1, tepat di ambang bawah AA dan tampak pudar pada ukuran `13px`, serta belum mengunci state `:visited`/`:active`). Selain itu, `.ft-office-addr` memakai `font-weight: 700` merata sementara `.ft-office-label` hanya `11px uppercase` dengan titik `.ft-office-dot`, membuat hierarki teks datar dan kurang tegas.

### B. Delta PRD (`prd/footer.md`, `prd/public-legal.md` [BARU], `prd/seo-security.md`)
| Modul | Kondisi Lama | Kondisi Baru (Terkunci) |
| :--- | :--- | :--- |
| **`prd/footer.md`** | `.ft-top` terpisah dengan garis pemisah; `.ft-desc` tampil di bawah logo; `.ft-office-card`, `.ft-nav-link`, & `.social-btn` berbentuk kotak/card dengan `.ft-office-dot` bullet, label lokasi `11px uppercase`, panah entitas `&rarr;`; baris bawah memuat tautan `Sitemap`, tautan legal ke `/about`, dan teks opacity `0.65`. | **FR-57 (Redesign Footer Publik 2 Kolom Tanpa Kotak & Aksesibilitas AA):** Tata letak 2 kolom menyatu yang bersih dan lapang di atas `var(--surface-dark-footer)` mengacu struktur `Design/Screenshot 2026-12-22 142131.png` (palet hijau token PT Euodoo): (1) baris/garis `.ft-top` dihapus, kolom kiri memuat logo + heading nama perusahaan tegas (`.ft-company-name` dari `settings.company_name`) tanpa menampilkan `.ft-desc` di publik (data DB `footer_desc_*` & CMS `FR-27` tetap utuh tidak dihapus) diikuti blok lokasi `.ft-offices` 2 kolom berdampingan tanpa kotak (otomatis 1 kolom jika hanya 1 lokasi aktif atau mobile `<= 640px`, tidak dirender bila keduanya nonaktif); (2) `.ft-office-dot` dihapus, judul lokasi `.ft-office-label` berukuran lebih besar dan tegas (normal-case); (3) kolom kanan memuat tombol pill `Contact Us` / `Hubungi Kami` di kanan atas langsung di atas daftar `0-4` tautan `.ft-nav-link` polos tanpa kotak dengan ikon panah SVG tajam yang lebih besar, hover garis bawah halus + panah bergeser `4px` ke kanan (`@media (hover: hover)`, patuh `prefers-reduced-motion`); bila `0` item, `<nav class="ft-nav">` tidak dirender sementara tombol pill tetap tampil di kanan atas; (4) baris bawah `.ft-bottom` 3 zona (hak cipta kiri, ikon sosial tengah polos tanpa kotak ber-target sentuh `>= 44px`, tautan legal kanan hanya `Syarat & Ketentuan` -> `/terms-and-conditions` & `Kebijakan Privasi` -> `/privacy-policy` via `localePath`, tanpa tautan UI `Sitemap`). Seluruh teks & state tautan (`normal`, `:hover`, `:focus-visible`, `:active`, `:visited`) memakai token kontras tinggi lolos WCAG AA (`>= 4.5:1`), target sentuh `>= 44px`, rapi `320px-1440px`. Homepage `views/public/index.ejs` dibekukan. |
| **`prd/public-legal.md`** *(Modul Baru)* | Belum ada modul maupun halaman publik khusus Syarat & Ketentuan dan Kebijakan Privasi. | **FR-58 (Halaman Publik Legal Dwibahasa ID & EN):** Menyediakan 2 halaman publik baru pada `/terms-and-conditions` & `/privacy-policy` (EN: `/en/terms-and-conditions` & `/en/privacy-policy`, `FR-44`), konten default dwibahasa di `locales/id.json` & `locales/en.json` tanpa editor CMS/migrasi DB, dilengkapi metadata SEO (`<title>`, `meta description`, `canonical`, `hreflang`, OG), `/sitemap.xml`, dan JSON-LD `WebPage` + `BreadcrumbList`. Konten memakai template hukum standar website B2B/RFQ Republik Indonesia khusus PT Euodoo berbasis data perusahaan dinamis dari `settings` (nama PT, **alamat Pabrik Bandung `factory_address` saja tanpa alamat Jakarta**, email, dan telepon/hotline pabrik) yang mencakup profil & ruang lingkup penggunaan situs, informasi produk & RFQ, privasi data formulir kontak & WhatsApp, HKI, batasan tanggung jawab, perubahan ketentuan, dan hukum RI tanpa klaim tidak terverifikasi. |
| **`prd/seo-security.md`** | `FR-21`, `FR-44`, dan bagian JSON-LD mencatat 5 rute statis publik & 7 tipe rute publik (ID & EN). | Menambahkan `/terms-and-conditions` & `/privacy-policy` (serta `/en/terms-and-conditions` & `/en/privacy-policy`) pada daftar rute berprefix `/en/...` (`FR-44`), `/sitemap.xml` (`FR-21`), dan JSON-LD `WebPage` + `BreadcrumbList` (total 9 tipe rute publik ID & EN). Endpoint `/sitemap.xml` tetap aktif bagi mesin pencari walau tautan UI `Sitemap` dihapus dari footer. |

### C. Delta Tech Spec (`tech/footer.md`, `tech/public-legal.md` [BARU], `tech/seo-security.md`, `tech/seo-structured-data.md`, `tech/public-ui-css.md`)
| Modul | Kondisi Lama | Kondisi Baru (Terkunci) |
| :--- | :--- | :--- |
| **`tech/footer.md`** | `views/partials/footer.ejs` merender `.ft-top` terpisah, `.ft-desc`, `.ft-office-dot`, `.ft-office-card` & `.ft-nav-link` & `.social-btn` bergaya kotak, `&rarr;` pada `.ft-nav-arrow`, `.ft-legal-link` ke `/about` + `/sitemap.xml`; `public/css/layout.css` memakai opacity `0.65` pada `.ft-bottom` & `.ft-legal-link`. | Memperbarui `views/partials/footer.ejs` dan blok ter-scope `PT Euodoo Footer Layout` di `public/css/layout.css` (zero raw hex, seluruh warna memakai token `public/css/tokens.css`: `--surface-dark-footer`, `--color-text-inverse`, `--text-on-dark`, `--color-on-primary-container`): (1) menggabungkan struktur atas ke `.ft-main` 2 kolom (`.ft-col-brand` kiri: logo + `.ft-company-name` + `.ft-offices`; `.ft-col-actions` kanan: `.btn-pill-solid-white.ft-contact-cta` + `.ft-nav` kondisional); (2) menyembunyikan `.ft-desc` di DOM publik sambil menjaga kolom/validasi `footer_desc_*` di `settingsMiddleware.js` & `settingService.js` tetap utuh; (3) menghapus `.ft-office-dot`, menghapus box styling pada `.ft-office-card`, `.ft-nav-link`, & `.social-btn`, memperbesar `.ft-office-label` (normal-case `16px-18px` bold), mengganti `.ft-nav-arrow` dengan inline SVG `20px x 20px` (`aria-hidden="true"`, hover `translateX(4px)` + underline teks dalam `@media (hover: hover)`, patuh `prefers-reduced-motion`); (4) mengarahkan `.ft-legal-link` ke `toLocalePath('/terms-and-conditions')` & `toLocalePath('/privacy-policy')` dan menghapus `/sitemap.xml` dari DOM footer; (5) menaikkan kontras `.ft-bottom` & `.ft-legal-link` ke token tinggi (`>= 4.5:1` di semua state), target sentuh `>= 44px` termasuk `.social-btn` & `.ft-legal-link`, serta menjaga jangkar komentar `PT Euodoo Footer Layout` & whitelist URL `isAllowedFooterUrl()`. |
| **`tech/public-legal.md`** *(Modul Baru)* | Belum ada. | Rute `GET /terms-and-conditions` & `GET /privacy-policy` pada `routes/publicRoutes.js` (otomatis terpasang di `/` & `/en`), handler `pageController.terms` & `pageController.privacy` pada `controllers/public/pageController.js`, payload builder `services/publicLegalService.js` (`<= 40` baris/fungsi, interpolasi aman `company_name`, `factory_address` tanpa `office_address` Jakarta, `factory_email || company_email`, `factory_phone || company_phone`), template `views/public/legal.ejs` (nesting EJS `<= 2`, escape `<%= %>`, zero inline style/handler, kompatibel CSP), CSS `public/css/components/legal-page.css` (prefix `.legal-*`, `<= 600` baris, zero raw hex), dan kamus simetris `locales/id.json` & `locales/en.json` pada namespace `legal`. |
| **`tech/seo-security.md`** | `STATIC_ROUTES` pada `utils/sitemapGenerator.js` berisi 5 rute; `resolvePublicPageKey()` di `views/partials/head.ejs` memetakan 7 rute publik. | Menambahkan `/terms-and-conditions` & `/privacy-policy` ke `STATIC_ROUTES` (`utils/sitemapGenerator.js`, `priority: '0.4'`, `changefreq: 'yearly'`) dan memetakan keduanya ke `pageStyle: 'legal'` di `resolvePublicPageKey()` (`views/partials/head.ejs`). |
| **`tech/seo-structured-data.md`** | `STATIC_PAGE_SCHEMAS` pada `utils/seoSchemaBuilder.js` berisi 4 rute (`/about`, `/products`, `/news`, `/contact`). | Menambahkan `/terms-and-conditions` & `/privacy-policy` ke `STATIC_PAGE_SCHEMAS` dengan `@type: 'WebPage'` (ID & EN, `inLanguage`, `isPartOf: WebSite`) + `BreadcrumbList` via `res.locals.seo.buildBreadcrumbSchema`. |
| **`tech/public-ui-css.md`** | 25 berkas di `public/css/components/*.css`, didaftarkan di `views/partials/head.ejs`, `tests/helpers/readPublicCss.js`, dan `tests/test-public-css-modular.js`. | Menambahkan berkas #26 `public/css/components/legal-page.css` (lapisan Halaman, prefix `.legal-*`, rute `legal`), mendaftarkan `legal: ['page-hero.css', 'legal-page.css']` di `PUBLIC_PAGE_STYLES` (`views/partials/head.ejs`), serta memperbarui daftar 26 berkas di `tests/helpers/readPublicCss.js` dan `tests/test-public-css-modular.js`. |

---

## 3. Keputusan Terkunci (Konfirmasi Azis, 2026-12-22)

| # | Topik | Keputusan Final | Catatan Implementasi |
| :-: | :--- | :--- | :--- |
| 1 | Paragraf `.ft-desc` | **1b** | Sembunyikan `.ft-desc` di footer publik dan tampilkan heading nama PT tegas (`.ft-company-name` dari `settings.company_name`); data & kolom DB `footer_desc_*` serta form `/admin/settings` tetap aman tanpa dihapus. |
| 2 | Susunan Dual Lokasi Desktop | **2a** | 2 kolom berdampingan tanpa box dengan jarak lega (otomatis 1 kolom via `:has(> :only-child)` bila hanya 1 lokasi aktif atau pada `<= 640px`). |
| 3 | Struktur `.ft-top` & `.social-btn` | **3a** | Hapus baris/garis `.ft-top`; gabung menjadi 2 kolom menyatu (tombol pill `Contact Us` langsung di atas `.ft-nav` kanan); hapus kotak border `.social-btn` (ikon polos putih, target sentuh `>= 44px`). |
| 4 | Interaksi Hover `.ft-nav-link` | **4a** | Tanpa kotak hover; garis bawah halus pada teks label + ikon panah SVG bergeser `4px` ke kanan (`@media (hover: hover)`, patuh `prefers-reduced-motion: reduce`). |
| 5 | URL, Konten, & SEO Legal | **5a** | `/terms-and-conditions` & `/privacy-policy` (EN: `/en/terms-and-conditions` & `/en/privacy-policy`), konten di `locales/id.json` & `locales/en.json` (tanpa editor CMS/migrasi DB), masuk `/sitemap.xml` & JSON-LD `WebPage`. |
| 6 | Konten Default Legal | **6a (khusus: tanpa alamat Jakarta)** | Template hukum standar website B2B/RFQ Republik Indonesia PT Euodoo berbasis data dinamis `settings` (`company_name`, `factory_address` Bandung, email, telepon) **tanpa membawa alamat Jakarta (`office_address`)**, dan tanpa klaim tambahan tak terverifikasi. |

---

## 4. Rencana Task (Sudah Di-Merge ke `.agents/tasks/`)

Seluruh task atomik telah dibuat di `.agents/tasks/` dan didaftarkan di `.agents/3-TASKS.md` (`Task berikutnya: T-664`):

| ID | Tier | Judul | Bergantung | File Task |
| :--- | :--- | :--- | :--- | :--- |
| `T-658` | Helium Medium | Tambah Kamus i18n Dwibahasa Halaman Legal & Label Footer | `-` | [.agents/tasks/T-658.md](../.agents/tasks/T-658.md) |
| `T-659` | Neon Medium | Tambah Service, Controller, Rute, & View EJS Halaman Legal Dwibahasa | `T-658` | [.agents/tasks/T-659.md](../.agents/tasks/T-659.md) |
| `T-660` | Neon Medium | Buat CSS Ter-scope `.legal-*`, Registrasi `head.ejs`, & Kontrak CSS Modular | `T-659` | [.agents/tasks/T-660.md](../.agents/tasks/T-660.md) |
| `T-661` | Neon Medium | Integrasi Sitemap.xml, JSON-LD `WebPage`, & Test Parity SEO Halaman Legal | `T-659`, `T-660` | [.agents/tasks/T-661.md](../.agents/tasks/T-661.md) |
| `T-662` | Neon Medium | Redesign Footer Publik (`.site-footer`), Fix Bug Tautan Legal & Kontras WCAG AA | `T-658`, `T-659` | [.agents/tasks/T-662.md](../.agents/tasks/T-662.md) |
| `T-663` | Helium Medium | Perbarui Kontrak Tes Regresi Footer & Tambah Verifikasi Halaman Legal | `T-662`, `T-661` | [.agents/tasks/T-663.md](../.agents/tasks/T-663.md) |

---

## 5. Dampak Ukuran Modul & Penataan `.agents/INDEX.md`

Hasil pemeriksaan ukuran berkas saat ini (`wc -c -l`):
| Berkas | Ukuran / Baris Saat Ini | Batas | Proyeksi Pasca-Merge & Usulan Penataan |
| :--- | :--- | :--- | :--- |
| `.agents/INDEX.md` | **59 baris** (12.6 KB) | **<= 60 baris** | **Kritis (tersisa 1 baris).** Menambah 1 baris modul baru `Public Legal Pages` akan menyentuh 60 baris. **Penataan:** padatkan 2 baris non-tabel di Bagian 1/3 (hapus baris kosong ekstra sebelum `## 2` dan gabungkan catatan `changes/` + `archive/` di Bagian 3 menjadi 1 baris) sehingga total setelah tambah baris `Public Legal Pages` menjadi **58 baris** (aman `<= 60` baris). |
| `.agents/prd/footer.md` | 3.6 KB (37 baris) | ~8 KB | Tetap **~4.3 KB** setelah menimpa kondisi lama dengan `FR-57`. Aman. |
| `.agents/tech/footer.md` | 3.6 KB (27 baris) | ~8 KB | Tetap **~4.6 KB** setelah menimpa kontrak template & CSS `.ft-*`. Aman. |
| `.agents/prd/public-legal.md` *(BARU)* | 0 KB | ~8 KB | **~2.5 KB** (khusus `FR-58`, mencegah `prd/footer.md` & `prd/seo-security.md` membengkak). Aman. |
| `.agents/tech/public-legal.md` *(BARU)* | 0 KB | ~8 KB | **~3.0 KB** (rute, controller, service, view, CSS `.legal-*`, i18n). Aman. |
| `.agents/prd/seo-security.md` | **7.98 KB** (63 baris) | ~8 KB | **Mepet 8 KB.** Pembaruan dilakukan dengan menimpa angka "7 tipe rute publik" -> "9 tipe rute publik" dan menambah 2 rute legal secara ringkas sembari memadatkan 2-3 frasa berulang di `FR-20`/`FR-35` agar tetap `<= 8.0 KB`. |
| `.agents/tech/seo-security.md` | **7.84 KB** (58 baris) | ~8 KB | **Mepet 8 KB.** Timpa daftar `STATIC_ROUTES` & `resolvePublicPageKey` secara ringkas agar tetap `<= 8.0 KB`. |
| `.agents/tech/seo-structured-data.md` | 4.3 KB (40 baris) | ~8 KB | Tetap **~4.6 KB** setelah tambah 2 rute `WebPage`. Aman. |
| `.agents/tech/public-ui-css.md` | **7.91 KB** (68 baris) | ~8 KB | **Mepet 8 KB.** Tambah baris #26 `legal-page.css` (`.legal-*`, rute `legal`), perbarui `25` -> `26`, dan rapatkan 1-2 deskripsi panjang pada §5 agar tetap `<= 8.0 KB`. |

---

## 6. Rencana CLOSE (Tahap 5)

### Modul yang Tanggal Verifikasinya Diperbarui (serta penghapusan tanda `[PENDING T-xxx]`)
1. `.agents/prd/footer.md` & `.agents/tech/footer.md`
2. `.agents/prd/public-legal.md` & `.agents/tech/public-legal.md` *(modul baru)*
3. `.agents/prd/seo-security.md`, `.agents/tech/seo-security.md`, & `.agents/tech/seo-structured-data.md`
4. `.agents/tech/public-ui-css.md`
5. `.agents/INDEX.md` (tanggal verifikasi seluruh modul terdampak + entri modul `Public Legal Pages`, total `<= 60` baris)

### Draf 1 Baris `.agents/CHANGELOG.md`
```markdown
| 2026-12-22 | Redesign footer publik 2 kolom tanpa kotak berstandar WCAG AA, hapus tautan UI Sitemap, & tambah halaman dwibahasa Terms & Conditions serta Privacy Policy (`FR-57`, `FR-58`) | T-658..T-663 |
```

### Arsip Saat Close
- Pindahkan `changes/2026-12-22_footer-redesign-legal-pages.md` -> `.agents/archive/`
- Pindahkan `.agents/tasks/T-658.md` s/d `.agents/tasks/T-663.md` -> `.agents/archive/tasks/2026-12-22_footer-redesign-legal-pages/`
- Hapus baris `T-658..T-663` selesai dari `.agents/3-TASKS.md`
- Jalankan QA regresi penuh (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, unit test footer/CSS/SEO, serta `tests/e2e/seo-technical-public.spec.js` & `impeccable detect`).
