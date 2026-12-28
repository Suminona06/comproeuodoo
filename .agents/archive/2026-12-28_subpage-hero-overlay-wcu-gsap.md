# Proposal: Pembaruan Overlay Hero Sub-Halaman, Penataan Gap Desktop & Animasi Interaktif GSAP Seksi Teknologi Ramah Lingkungan

Status: **MERGED TO SPEC (Siap Implementasi `T-671..T-675`)**  
Tanggal: 2026-12-28 | Lingkup: Hero 4 sub-halaman publik (`/about`, `/products`, `/news`, `/contact`) & seksi Homepage Why Choose Us (`.sec-why-us`)

---

## 1. Konteks
Overlay hero banner pada 4 sub-halaman publik saat ini terlalu tebal dan hijau gelap pekat (`--hero-ambient-green`), sehingga dipertipis agar selaras dengan karakter hijau cerah ringan ala `--hcat-scrim-hover` sambil menjaga kontras WCAG AA (`>= 4.5:1`) dan keutuhan `.page-hero` tanpa foto latar (`views/public/legal.ejs`).
Di beranda, seksi Teknologi Ramah Lingkungan (`.sec-why-us`) memiliki celah kosong vertikal yang terlalu besar di desktop antara `.wcu-header` dan `.wcu-copy`/`.wcu-artbox`, sehingga `.wcu-header` dipindahkan ke kolom kiri sejajar `.wcu-artbox` dengan skala & jarak `.wcu-headline` yang proporsional.
Selain penataan layout desktop, seksi WCU diperkaya dengan animasi GSAP GPU-only yang halus, bebas jitter/sticky-hover mobile, dan patuh `prefers-reduced-motion` pada cincin bullet hijau `.wcu-eyebrow` serta interaksi hover ikon daun/botani `.wcu-kicker-icon`.

---

## 2. Delta Spesifikasi (Kondisi Lama -> Kondisi Baru)

### A. PRD: `prd/contact-footer.md` (`FR-26` & Keputusan Terkunci)
- **Kondisi Lama:** `FR-26` menetapkan overlay hero 4 sub-halaman (`/about`, `/products`, `/news`, `/contact`) memakai glow hijau gelap terblur lokal `.page-hero-inner::before` ala Hero Homepage.
- **Kondisi Baru:** `FR-26` diperbarui agar `.page-hero.page-hero--has-bg` pada 4 sub-halaman publik memakai overlay penuh gradasi hijau cerah tipis setara karakter `--hcat-scrim-hover` berbasis token khusus sub-halaman (`--page-hero-overlay`), top scrim tipis navbar (`--page-hero-top-scrim`), dan scrim kontras sangat tipis terlokalisasi di zona teks/breadcrumb (`--page-hero-text-scrim`, menggantikan blob gelap pekat `--hero-ambient-green`) sehingga teks putih dan breadcrumb memenuhi WCAG AA (`>= 4.5:1` teks normal, `>= 3.0:1` teks besar) di foto terang maupun gelap pada mobile (`320-768px`) & desktop (`1024-1440px`). Halaman `.page-hero` tanpa foto latar (mis. `views/public/legal.ejs`) tetap mempertahankan latar hijau gelap solid tanpa terdampak overlay foto. Hero Homepage tidak diubah.

### B. PRD: `prd/public-about.md` (`FR-05` butir 1)
- **Kondisi Lama:** Butir 1 (`Hero & Breadcrumb`) mendeskripsikan `.page-hero-inner` dengan glow hijau gelap lokal belakang teks & breadcrumb.
- **Kondisi Baru:** Butir 1 (`Hero & Breadcrumb`) diperbarui merujuk kontrak overlay hijau cerah ringan `.page-hero.page-hero--has-bg` berbasis token `--page-hero-*` (gradasi hijau cerah + top scrim tipis + scrim kontras lokal ringan di zona teks/breadcrumb, selaras `FR-26` pada `prd/contact-footer.md`), tetap tanpa inline style dan memenuhi kontras WCAG AA pada foto terang maupun gelap.

### C. PRD: `prd/public-home-sections.md` (§3 Why Choose Us & Penambahan `FR-33`)
- **Kondisi Lama:**
  - `.wcu-header` tampil full-width di atas grid 2 kolom `.wcu-layout` dengan `align-items: center`, menimbulkan ruang kosong vertikal lebar di desktop di atas `.wcu-copy` dan `.wcu-artbox`.
  - Bullet hijau `.wcu-eyebrow` berupa pseudo-element statis dengan `box-shadow`.
  - `.wcu-kicker` didefinisikan sepenuhnya non-interaktif tanpa animasi hover.
- **Kondisi Baru:**
  - **Penataan Gap Desktop & Proporsi Headline (§3):** `.wcu-header` (`.wcu-eyebrow` + `.wcu-title`) dipindahkan ke kolom kiri di atas `.wcu-kicker`, `.wcu-headline`, dan `.wcu-desc` sejajar di samping `.wcu-artbox` pada desktop (`> 860px`), menutup ruang kosong di atas `.wcu-artbox`, merapatkan jarak vertikal, serta menyesuaikan posisi dan skala `.wcu-title` & `.wcu-headline` agar proporsional terhadap `.wcu-artbox`. Urutan baca mobile (`<= 860px`) tetap identik beserta penyembunyian `.wcu-float-card`/`.wcu-art-label`.
  - **FR-33 (Animasi Interaktif GSAP Seksi Why Choose Us):**
    1. **Bullet Point Hijau Kontinu (`.wcu-eyebrow` saja):** Cincin hijau pada bullet `.wcu-eyebrow` dirender sebagai elemen DOM terpisah (`aria-hidden="true"`) dengan efek *soft pulse/ripple* kontinu berbasis GSAP (properti GPU-composited saja), otomatis jeda saat seksi di luar viewport atau tab tidak aktif, dan statis saat `prefers-reduced-motion: reduce`. `.wcu-float-dot` pada `.wcu-float-card` tidak diubah.
    2. **Hover Ikon Daun/Botani (`.wcu-kicker-icon` saja):** Merevisi larangan animasi hover pada `.wcu-kicker`: elemen tetap datar secara visual dan semantik (tanpa nested card, tanpa `tabindex="0"`, tanpa `role="status"`, tanpa `cursor: pointer`), namun mendukung mikro-interaksi hover GSAP (gerak ayun daun lembut + *slight scale*) pada `.wcu-kicker-icon`/`.wcu-kicker-svg` (seluruh 3 varian ikon CMS: `leaf`, `tree`, `sparkle`) dengan area pemicu hover seluruh `.wcu-kicker`, dibatasi ketat pada pointer desktop `(hover: hover) and (pointer: fine)` agar bebas *sticky hover* di mobile, mulus saat hover cepat (`overwrite: 'auto'`), dan nonaktif saat `prefers-reduced-motion: reduce`. Ilustrasi `.wcu-art`/`.wcu-artbox` tetap mempertahankan transisi CSS eksisting.
  - *Catatan i18n:* Tidak ada teks UI atau `aria-label` baru; jika implementasi memerlukan key baru, wajib simetris di `locales/id.json` & `locales/en.json`.

### D. Tech Spec: `tech/public-ui-css.md` (§2 & §3)
- **Kondisi Lama:** `tokens.css` berbagi `--hero-overlay-top-scrim` dan `--hero-ambient-green` antara `home-hero.css` dan `page-hero.css`; §3 baris #4 mendeskripsikan `page-hero.css` sebagai glow lokal.
- **Kondisi Baru:**
  - Menambahkan grup token khusus sub-halaman di `public/css/tokens.css`: `--page-hero-overlay` (gradasi hijau cerah tipis berkarakter `--hcat-scrim-hover` berbasis palet `--color-primary-hover`/`--color-primary-bright`/`--color-leaf` zero-blue), `--page-hero-top-scrim` (top scrim tipis navbar), `--page-hero-text-scrim` (scrim kontras sangat tipis terlokalisasi di zona teks/breadcrumb), `--page-hero-heading-shadow`, dan `--page-hero-body-shadow`.
  - Token `--hero-ambient-green` dan `--hero-overlay-top-scrim` **tetap utuh** khusus untuk `home-hero.css`.
  - §3 baris #4 (`page-hero.css`) diperbarui: seluruh overlay foto dan scrim teks di-scope ketat ke `.page-hero.page-hero--has-bg`, menjaga `.page-hero` tanpa gambar latar (`legal.ejs`) tetap solid berbasis `--surface-dark-deep` & `--color-primary-dark`.

### E. Tech Spec: `tech/contact-footer.md` (§4) & `tech/public-about.md` (§4)
- **Kondisi Lama:** Keduanya merujuk `.page-hero-scrim` (`--hero-overlay-top-scrim`) dan `.page-hero-inner::before` (`--hero-ambient-green`, blur adaptif).
- **Kondisi Baru:** Keduanya diperbarui merujuk kontrak `.page-hero.page-hero--has-bg` pada `public/css/components/page-hero.css` dengan token `--page-hero-overlay`, `--page-hero-top-scrim`, `--page-hero-text-scrim`, `--page-hero-heading-shadow`, dan `--page-hero-body-shadow` (bebas inline `style=`, bebas raw hex, kontras WCAG AA `>= 4.5:1` / `>= 3.0:1`).

### F. Tech Spec: `tech/public-home-sections.md` (§1, §2, §3)
- **Kondisi Lama:**
  - `views/partials/home/why-choose-us.ejs` merender `.wcu-header` terpisah full-width di atas `.wcu-layout` dan `.wcu-eyebrow` tanpa elemen DOM bullet.
  - `public/css/components/home-why-choose-us.css` memakai `.wcu-eyebrow::before` ber-`box-shadow` dan mendefinisikan `.wcu-kicker` tanpa animasi hover.
  - Tidak ada modul skrip klien untuk animasi GSAP WCU.
- **Kondisi Baru:**
  - **Markup (`why-choose-us.ejs`):** Memindahkan `.wcu-header` ke dalam kolom kiri (`.wcu-copy`) di dalam `.wcu-layout` sejajar `.wcu-artbox`, serta menambahkan elemen DOM terpisah `.wcu-eyebrow-dot` > `.wcu-eyebrow-ring` + `.wcu-eyebrow-core` (`aria-hidden="true"`, menggantikan `.wcu-eyebrow::before`) dengan tetap menjaga `<= 100` baris, nesting `<= 2`, anchor `#pilar`, dan 0 inline style/handler.
  - **CSS (`home-why-choose-us.css`):** Prefix ketat `.wcu-*`, zero raw hex, merapatkan celah vertikal desktop & menyesuaikan skala/posisi `.wcu-title` serta `.wcu-headline` terhadap `.wcu-artbox`, menghapus `.wcu-eyebrow::before` ber-`box-shadow`, memberi state statis bersih pada `@media (prefers-reduced-motion: reduce)`, dan mempertahankan aturan mobile `<= 860px`.
  - **Skrip Klien (`public/js/home-wcu-motion.js`, dimuat `defer` di `views/public/index.ejs`):** Memanfaatkan `window.gsap` (`/vendor/gsap/gsap.min.js` yang sudah dimuat global di `footer.ejs`), properti GPU-composited saja (`transform`, `opacity`, `force3D: true`), jeda otomatis *soft pulse/ripple* `.wcu-eyebrow-ring` lewat `IntersectionObserver` & `visibilitychange`, hover desktop `.wcu-kicker` -> `.wcu-kicker-icon`/`.wcu-kicker-svg` dibungkus `matchMedia('(hover: hover) and (pointer: fine)')` dengan `overwrite: 'auto'`, dan patuh `prefers-reduced-motion: reduce` (termasuk listener perubahan media query). `public/js/home.js` tetap bersih pada `133` baris.

---

## 3. Keputusan Terkunci (Disetujui Azis: `1a, 2a, 3a, 4a`)

| # | Topik | Keputusan Terkunci | Alasan Ringkas |
| :-: | :--- | :--- | :--- |
| **1** | **Komposisi overlay `.page-hero--has-bg`** | **1a:** Overlay penuh gradasi hijau cerah tipis setara `--hcat-scrim-hover` + top scrim tipis navbar + scrim kontras sangat tipis terlokalisasi di zona teks/breadcrumb. | Memberi karakter hijau cerah ringan sekaligus menjamin keterbacaan WCAG AA (`>= 4.5:1`) pada foto terang di mobile & desktop. |
| **2** | **Layout desktop `.sec-why-us`** | **2a:** Pindahkan `.wcu-header` masuk ke kolom kiri di atas `.wcu-copy` sejajar di samping `.wcu-artbox`, rapatkan jarak vertikal, dan sesuaikan posisi/skala `.wcu-title` & `.wcu-headline`. | Langsung menghilangkan ruang kosong di atas `.wcu-artbox` dan merapatkan hubungan judul dengan konten kiri di desktop tanpa mengubah urutan mobile. |
| **3** | **Cakupan animasi bullet hijau GSAP** | **3a:** Hanya cincin hijau pada bullet `.wcu-eyebrow` dengan efek *soft pulse/ripple* kontinu GPU-only, otomatis pause di luar viewport & saat tab tersembunyi. | Fokus visual rapi, bebas tumpang-tindih dengan animasi `wcuFloat`, dan hemat baterai mobile. |
| **4** | **Target hover ikon daun GSAP & mobile** | **4a:** Fokus pada `.wcu-kicker-icon`/`.wcu-kicker-svg` (varian `leaf`/`tree`/`sparkle`) dengan pemicu seluruh `.wcu-kicker`, gerak ayun daun lembut + *slight scale* khusus desktop `(hover: hover) and (pointer: fine)`; mobile statis tanpa *sticky hover*. | Nyaman di-hover di desktop, tidak bentrok dengan transisi CSS `.wcu-artbox`, dan mulus bebas *sticky hover* di mobile. |

---

## 4. Daftar Task (Merged ke `.agents/tasks/`)

Urutan eksekusi:
- Jalur A (Hero Sub-Halaman): `T-671` -> `T-672`
- Jalur B (WCU Layout & GSAP): `T-673` -> `T-674` -> `T-675`

| ID | Tier | Judul | Bergantung | Berkas Task |
| :--- | :--- | :--- | :--- | :--- |
| `T-671` | Helium Medium | Tambah Token Overlay Hero Sub-Halaman & Kalibrasi `page-hero.css` | `-` | [.agents/tasks/T-671.md](../.agents/tasks/T-671.md) |
| `T-672` | Neon Medium | Perbarui Tes Kontrak & E2E Overlay Hero Sub-Halaman | `T-671` | [.agents/tasks/T-672.md](../.agents/tasks/T-672.md) |
| `T-673` | Neon Medium | Penataan Gap Desktop, Posisi Headline & Markup Bullet WCU | `-` | [.agents/tasks/T-673.md](../.agents/tasks/T-673.md) |
| `T-674` | Neon Medium | Implementasi Skrip GSAP Interaktif WCU (Bullet Ring & Hover Ikon Daun) | `T-673` | [.agents/tasks/T-674.md](../.agents/tasks/T-674.md) |
| `T-675` | Neon Medium | Perbarui Tes Regresi & Tambah Verifikasi Layout/GSAP WCU | `T-673`, `T-674` | [.agents/tasks/T-675.md](../.agents/tasks/T-675.md) |

---

## 5. Dampak Ukuran Modul & Berkas Kode

### A. Modul Spesifikasi (Batas `<= 8 KB` / `8.192 B`, `INDEX.md <= 60` baris)

| Berkas | Status Pasca-Merge |
| :--- | :--- |
| `.agents/prd/public-home-sections.md` | Dipadatkan di tempat agar tetap `<= 8 KB` tanpa menambah baris di `.agents/INDEX.md`. |
| `.agents/tech/public-ui-css.md` | Ditimpa ringkas di tempat agar tetap `<= 8 KB`. |
| `.agents/tech/contact-footer.md` | Aman (`<= 8 KB`, ditimpa di tempat pada §4). |
| `.agents/prd/contact-footer.md` | Aman (`<= 8 KB`, ditimpa di tempat pada `FR-14`, `FR-26`, §3). |
| `.agents/tech/public-about.md` | Aman (`<= 8 KB`, ditimpa di tempat pada §4). |
| `.agents/prd/public-about.md` | Aman (`<= 8 KB`, ditimpa di tempat pada `FR-05` butir 1). |
| `.agents/tech/public-home-sections.md` | Aman (`<= 8 KB`). |
| `.agents/INDEX.md` | Tetap `59` baris (`<= 60` baris, update tanggal verifikasi dilakukan saat Close). |

### B. Berkas Kode CSS & JS Publik (Batas CSS `<= 600` baris, `public/js/home.js <= 300` baris)

| Berkas | Baris Saat Ini | Estimasi Pasca-Implement | Status & Keputusan Arsitektur |
| :--- | :---: | :---: | :--- |
| `public/css/tokens.css` | 381 | ~396 | Aman (`<< 600` baris). |
| `public/css/components/page-hero.css` | 163 | ~190 | Aman (`<< 600` baris; tes batas keras `<= 620`). |
| `public/css/components/home-why-choose-us.css` | 367 | ~420 | Aman (`<< 600` baris; tes batas keras `<= 620`). |
| `public/css/components/home-hero.css` | 593 | **593 (dibekukan)** | Tidak diubah (0 penambahan baris). |
| `public/js/home.js` | 133 | **133 (tidak ditambah)** | **Pemisahan Terkunci:** Animasi GSAP WCU dipisah ke `public/js/home-wcu-motion.js` (~120-150 baris) agar `public/js/home.js` tetap ramping jauh di bawah 300 baris. |
| `views/partials/home/why-choose-us.ejs` | 52 | ~60 | Aman (`<= 100` baris, nesting `<= 2`). |
| `views/public/index.ejs` | 27 | ~28 | Aman (`<= 100` baris). |

---

## 6. Rencana CLOSE (Tahap 5, Setelah `T-671..T-675` Berstatus `DONE`)

1. **Gerbang Kualitas Penuh (Tahap 5):**
   - `npm run lint && npm run lint:views && npm run lint:i18n && npm run test:unit`
   - `node tests/test-t243-hero-filter.js`
   - `NODE_ENV=test node tests/e2e/admin-tabs-hero-overlay.spec.js`
   - `NODE_ENV=test node --test tests/test-wcu-motion-layout.js tests/test-t494-t499-wcu-cta-brands-prose-qa.js`
   - Audit visual Playwright / `impeccable detect` pada rute `/`, `/about`, `/products`, `/news`, `/contact`, `/privacy-policy` (`320-1440px`, ID & EN).
2. **Pembaruan Tanggal Verifikasi (`2026-12-28` -> tanggal aktual Close) & Penghapusan `[PENDING T-xxx]`:**
   - `.agents/tech/public-ui-css.md`
   - `.agents/prd/contact-footer.md` & `.agents/tech/contact-footer.md`
   - `.agents/prd/public-about.md` & `.agents/tech/public-about.md`
   - `.agents/prd/public-home-sections.md` & `.agents/tech/public-home-sections.md`
   - `.agents/INDEX.md` (sinkronkan kolom `Verifikasi` pada 4 baris modul terkait)
3. **Arsip Proposal & Task:**
   - `git mv changes/2026-12-28_subpage-hero-overlay-wcu-gsap.md .agents/archive/`
   - `git mv .agents/tasks/T-671.md .agents/tasks/T-672.md .agents/tasks/T-673.md .agents/tasks/T-674.md .agents/tasks/T-675.md .agents/archive/tasks/2026-12-28_subpage-hero-overlay-wcu-gsap/`
   - Hapus baris `T-671..T-675` dari `.agents/3-TASKS.md`.
4. **Draf 1 Baris `.agents/CHANGELOG.md`:**
   - `2026-12-28 | Overlay hero sub-halaman hijau cerah ringan (--page-hero-*), penataan gap desktop & headline WCU, serta animasi GSAP GPU-only bullet ring & hover ikon daun WCU | T-671..T-675`
