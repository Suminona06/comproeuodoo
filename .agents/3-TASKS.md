# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 3 Task (`T-486` s/d `T-488`)
- **Total Task Selesai:** 485 Task (T-01 s/d T-485)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-489**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

### [DONE] `T-486` [Tier: Hydrogen Medium] Perbaikan Kesimetrisan Geometri & Hover Counter 2x2 (`.abt-cnt-*`)
- **Proposal & Spek:** `changes/2026-11-30_about-counter-alignment-and-ticket-overlay.md`, `.agents/tech/public-about-timeline.md` §2.
- **Tujuan:** Memperbaiki ketidaksimetrisan vertikal `.abt-cnt-badges` terhadap notch cekung 4 kartu statistik (`.abt-cnt-card--q1..q4`) di seluruh ukuran layar dan variasi panjang label ID/EN, serta menghapus pergeseran `translateY` saat hover kartu agar simetri notch-lencana selalu presisi 100%.
- **File Terdampak (1 file):**
  - `public/css/components/about-story.css`
- **Langkah Kerja:**
  1. Baca `public/css/components/about-story.css` (baris 51-235) dan `views/partials/about/story-counter.ejs` (baca-saja) untuk memverifikasi struktur DOM dan custom properties `--abt-cnt-*`.
  2. Pada `.abt-cnt-grid`, tambahkan `grid-auto-rows: 1fr;`, dan pada `.abt-cnt-grid--quad` tambahkan `grid-template-rows: repeat(2, minmax(0, 1fr));` agar tinggi baris 1 (`q1`/`q2`) dan baris 2 (`q3`/`q4`) selalu identik berapa pun jumlah baris teks `.abt-cnt-label` (1-3+ baris di ID & EN).
  3. Verifikasi konsistensi padding vertikal dan variabel `--abt-cnt-gap`, `--abt-cnt-badge-size`, `--abt-cnt-badge-gap`, `--abt-cnt-moat`, `--abt-cnt-cut-offset`, dan `--abt-cnt-notch-r` pada desktop, `@media (max-width: 767px)`, dan `@media (max-width: 374px)` agar lingkaran `mask-image` tetap tepat konsentris dengan masing-masing lencana dan tidak memotong teks pada `320px-1440px`.
  4. Sesuai Keputusan 4a: pada `.abt-cnt-card`, ubah properti `transition` menjadi `box-shadow var(--transition-normal);`, dan pada `@media (hover: hover) { .abt-cnt-card:hover }` hapus `transform: translateY(-2px);` serta pertahankan `box-shadow: var(--shadow-level-2);`.
  5. Pastikan blok `@media (prefers-reduced-motion: reduce)` tetap utuh, kondisi `< 4` stat tetap menyembunyikan notch & lencana, 0 raw hex, 0 duplikat selektor, dan berkas tetap `<= 620` baris.
- **Kontrak Data Eksplisit:**
  - Prefix class: `.abt-cnt-stage`, `.abt-cnt-grid`, `.abt-cnt-grid--quad`, `.abt-cnt-card`, `.abt-cnt-card--q1..q4`, `.abt-cnt-badges`, `.abt-cnt-badge`, `.abt-cnt-label`.
  - Custom properties lokal: `--abt-cnt-gap`, `--abt-cnt-badge-size`, `--abt-cnt-badge-gap`, `--abt-cnt-moat`, `--abt-cnt-badge-offset`, `--abt-cnt-cut-offset`, `--abt-cnt-notch-r`.
  - Breakpoint target: `320px`, `375px`, `480px`, `768px`, `1024px`, `1440px`.
  - Toleransi kesimetrisan geometri: selisih pusat vertikal/horizontal `.abt-cnt-badges` terhadap titik tengah celah antar 4 kartu `<= 1px`; selisih tinggi baris 1 vs baris 2 `<= 0.5px`; drift hover kartu `0px`; kontras teks angka/label tetap WCAG AA (`>= 4.5:1`).
- **Referensi Pola:** `public/css/components/about-story.css` (blok `.abt-cnt-stage` baris 51-69 untuk kalkulasi custom properties konsentris).
- **Batasan Negatif:** Dilarang mengubah `views/partials/about/story-counter.ejs`, `public/js/about-story.js`, Homepage, CSS halaman lain, database, atau file i18n. Dilarang menulis kode warna hex mentah atau komentar riwayat task.
- **Skill Relevan (2):** `antislop-layoutmobile`, `antislop-ui`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-public-css-modular.js`

---

### [DONE] `T-487` [Tier: Argon Medium] Tokenisasi & Penghalusan Overlay Kartu T-I-C-K-E-T (`.abt-tkt-overlay`)
- **Proposal & Spek:** `changes/2026-11-30_about-counter-alignment-and-ticket-overlay.md`, `.agents/prd/public-about.md` (`FR-32`), `.agents/tech/public-about-ticket.md` §2.B.
- **Tujuan:** Memindahkan definisi overlay gelap kartu T-I-C-K-E-T ke token hijau gelap zero-blue di `public/css/tokens.css`, menerapkan gaya *soft localized scrim* (Keputusan 1a, 2a, 3a) pada desktop, tablet, dan mobile agar warna foto alami dan jelas sambil menjaga kontras teks putih WCAG AA (`>= 4.5:1`).
- **File Terdampak (3 file):**
  - `public/css/tokens.css`
  - `public/css/components/about-ticket.css`
  - `views/partials/head.ejs` (pembaruan parameter cache-busting `?v=` untuk stylesheet publik)
- **Langkah Kerja:**
  1. Baca `public/css/tokens.css` (blok `--hero-overlay-*` baris 78-91) dan `public/css/components/about-ticket.css` (baris 160-310 & 430-530).
  2. Tambahkan blok 6 token T-I-C-K-E-T baru di `public/css/tokens.css` menggunakan basis warna hijau gelap netral turunan `var(--surface-dark-deep)` (zero biru):
     - `--tkt-overlay-idle`: gradien vertikal ringan-sedang untuk panel inaktif desktop (sekitar opasitas `0.32` atas -> `0.44` tengah -> `0.60` bawah),
     - `--tkt-overlay-active`: *soft localized scrim* untuk panel aktif desktop, menggabungkan gradien vertikal (sangat jernih di zona subjek atas-tengah ~`0.10-0.14`, naik lembut di zona bawah `.abt-tkt-content` ke `0.58-0.78`) dan vignette horizontal tipis tepi kiri (~`0.42` di `0%` -> `0.18` di `22%` -> `0` di `42%`) untuk ikon, huruf, dan label vertikal,
     - `--tkt-overlay-mobile-idle`: gradien lembut proporsional untuk baris inaktif mobile/tablet (`<= 768px`, opasitas ~`0.52-0.60`),
     - `--tkt-overlay-mobile-active`: *soft localized scrim* untuk panel aktif mobile/tablet (`<= 768px`: scrim atas lembut ~`0.48 -> 0.16`, zona foto tengah jernih ~`0.12`, scrim bawah lembut di belakang `.abt-tkt-content` ~`0.58 -> 0.78`),
     - `--tkt-text-shadow-title` dan `--tkt-text-shadow-body`: bayangan teks halus berbasis hijau gelap tanpa rona biru.
  3. Di `public/css/components/about-ticket.css`:
     - Ganti `background` pada `.abt-tkt-overlay` menjadi `var(--tkt-overlay-idle)` dan `.abt-tkt-panel.is-active .abt-tkt-overlay` menjadi `var(--tkt-overlay-active)`.
     - Di `@media (max-width: 768px)`, pisahkan selektor overlay menjadi `.abt-tkt-overlay { background: var(--tkt-overlay-mobile-idle); transition: none; }` dan `.abt-tkt-panel.is-active .abt-tkt-overlay { background: var(--tkt-overlay-mobile-active); }`.
     - Ganti nilai `text-shadow` mentah pada `.abt-tkt-letter`, `.abt-tkt-vert-text`, `.abt-tkt-content-title`, dan `.abt-tkt-content-desc` ke `var(--tkt-text-shadow-title)` dan `var(--tkt-text-shadow-body)`.
  4. Perbarui query string versi `?v=` di `views/partials/head.ejs` agar browser memuat token dan stylesheet terbaru tanpa cache lama.
  5. Pastikan `public/css/components/about-ticket.css` tetap `<= 620` baris (target `~576-588` baris), 0 raw hex, 0 duplikat selektor/media query, hover tetap dibungkus `@media (hover: hover)`, dan `prefers-reduced-motion: reduce` tetap utuh.
- **Kontrak Data Eksplisit:**
  - Token baru (`public/css/tokens.css`): `--tkt-overlay-idle`, `--tkt-overlay-active`, `--tkt-overlay-mobile-idle`, `--tkt-overlay-mobile-active`, `--tkt-text-shadow-title`, `--tkt-text-shadow-body`.
  - Selektor target (`public/css/components/about-ticket.css`): `.abt-tkt-overlay`, `.abt-tkt-panel.is-active .abt-tkt-overlay`, `.abt-tkt-letter`, `.abt-tkt-vert-text`, `.abt-tkt-content-title`, `.abt-tkt-content-desc`.
  - Breakpoint target: Desktop (`>= 1025px`), Tablet (`769px-1024px`), Mobile (`<= 768px` dan `<= 420px`, termasuk `320px` & `375px`).
  - Target aksesibilitas: Kontras efektif teks putih `var(--color-text-inverse)` di zona teks mencapai WCAG AA `>= 4.5:1` pada latar foto terang maupun gelap; palet murni hijau gelap zero-blue.
- **Referensi Pola:** `public/css/tokens.css` (baris 82-89, pola definisi `--hero-overlay-desktop`, `--hero-overlay-top-scrim`, `--hero-text-scrim`, `--hero-overlay-mobile`, dan `--hero-body-text-shadow`).
- **Batasan Negatif:** Dilarang mengubah `.abt-tkt-bg-scrim`, `public/css/components/page-hero.css`, Homepage, `public/js/ticket-accordion.js`, `views/partials/about/ticket-accordion.ejs`, database, atau `locales/*.json`. Dilarang menulis raw hex atau fallback hex di `about-ticket.css`.
- **Skill Relevan (2):** `antislop-ui`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-public-css-modular.js`

---

### [DONE] `T-488` [Tier: Argon Medium] Pengujian Kontrak CSS Modular & QA Playwright Multi-Viewport `/about`
- **Proposal & Spek:** `changes/2026-11-30_about-counter-alignment-and-ticket-overlay.md`, `.agents/tech/public-ui-css.md` §5.
- **Tujuan:** Menambahkan regression guard otomatis pada tes CSS modular dan menjalankan verifikasi Playwright deterministik multi-viewport (`320px-1440px`, ID & EN) untuk kesimetrisan Counter 2x2, overlay & kontras T-I-C-K-E-T, serta regresi penuh halaman `/about`.
- **File Terdampak (2 file):**
  - `tests/test-public-css-modular.js`
  - `tests/test-about-counter-ticket-qa.js`
- **Langkah Kerja:**
  1. Baca `tests/test-public-css-modular.js` dan `tests/test-public-css-visual-qa.js` (baca-saja sebagai referensi pola).
  2. Tambahkan assertion pada `tests/test-public-css-modular.js` untuk mengunci:
     - `about-story.css` memuat `grid-auto-rows: 1fr` pada `.abt-cnt-grid`, tidak memakai `translateY` pada `.abt-cnt-card:hover`, tetap `<= 620` baris, 0 raw hex,
     - `tokens.css` mendefinisikan ke-6 token `--tkt-overlay-idle`, `--tkt-overlay-active`, `--tkt-overlay-mobile-idle`, `--tkt-overlay-mobile-active`, `--tkt-text-shadow-title`, `--tkt-text-shadow-body` tanpa rona biru,
     - `about-ticket.css` menggunakan `var(--tkt-overlay-*)` pada `.abt-tkt-overlay` (desktop & mobile) tanpa gradien `rgba(...)` mentah, tetap `<= 620` baris, 0 raw hex.
  3. Buat `tests/test-about-counter-ticket-qa.js` berbasis Playwright untuk menguji `/about` (bahasa `ID` & `EN`) pada viewport `320`, `375`, `480`, `768`, `1024`, dan `1440`:
     - **Counter 2x2:** ukur `getBoundingClientRect()` 4 kartu `.abt-cnt-card--q1..q4` dan `.abt-cnt-badges`; pastikan selisih tinggi baris 1 vs baris 2 `<= 0.5px` dan offset pusat lencana terhadap titik tengah celah horizontal & vertikal `<= 1px` (termasuk uji simulasi DOM label panjang 3 baris pada `q1` dan simulasi `< 4` stat yang menyembunyikan notch & lencana), hover kartu memiliki `0px` drift vertikal, serta verifikasi `prefers-reduced-motion: reduce`.
     - **T-I-C-K-E-T Overlay & Interaksi:** verifikasi computed style `.abt-tkt-overlay` (panel inaktif vs aktif pada desktop & mobile memakai gradien yang berbeda dan lebih jernih di zona subjek), uji klik panel, navigasi keyboard (`ArrowRight`/`ArrowLeft`/`Enter`/`Space`), dan `.abt-tkt-dot`, serta verifikasi kalkulasi kontras efektif WCAG AA (`>= 4.5:1`) pada zona teks terhadap sampel latar terang & gelap.
     - **Regresi Penuh `/about`:** cek Counter 2x2, Timeline vertikal (sort & pill tahun), Visi-Misi, T-I-C-K-E-T, Galeri Bento (paginasi & buka/tutup Lightbox dengan `Escape`), navbar & footer, `0` console error, `0` page error, `0` failed CSS request, dan `0` horizontal overflow (`scrollWidth <= innerWidth`).
  4. Jalankan seluruh suite lint, unit test CSS modular, dan skrip QA Playwright; pastikan lulus 100%.
- **Kontrak Data Eksplisit:**
  - Viewport uji: `320x640`, `375x812`, `480x800`, `768x1024`, `1024x768`, `1440x900`.
  - Bahasa uji: `ID` (`/about`) dan `EN` (`/about?lang=en` atau toggle bahasa sesuai rute aktual).
  - Ambang lulus: `0` console error, `0` horizontal overflow, offset simetri Counter `<= 1px`, tinggi baris Counter delta `<= 0.5px`, drift hover Counter `0px`, kontras teks T-I-C-K-E-T `>= 4.5:1`, semua berkas CSS modular `<= 620` baris.
- **Referensi Pola:** `tests/test-public-css-modular.js` (pola assertion CSS modular) dan `tests/test-public-css-visual-qa.js` (pola harness Playwright multi-viewport).
- **Batasan Negatif:** Dilarang memodifikasi kode produksi (`public/css/*`, `views/*`, `controllers/*`, `services/*`) di task ini kecuali jika menemukan bug regresi (hentikan dan laporkan ke Azis sesuai batas retry). Dilarang mengubah Homepage atau database.
- **Skill Relevan (2):** `browser-testing-with-devtools`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-public-css-modular.js`
  - `node tests/test-about-counter-ticket-qa.js`
