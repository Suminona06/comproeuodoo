# Proposal Perubahan: Kesimetrisan Lencana Counter 2x2 & Penghalusan Overlay T-I-C-K-E-T (`/about`)

Status: DRAFT PROPOSAL (Menunggu Keputusan & Persetujuan Azis)
Tanggal: 2026-11-30
Cakupan Halaman: Halaman Publik Tentang Kami (`/about`) saja (Homepage dibekukan; tanpa perubahan skema/data DB dan tanpa teks i18n baru)

---

## 1. Konteks

Dua isu visual ditemukan pada halaman `/about`: lencana panah bulat di pusat Counter 2x2 (`.abt-cnt-badges`) bergeser ke atas tidak simetris terhadap notch cekung kartu ketika tinggi baris berbeda, serta overlay gelap kartu Budaya Kerja T-I-C-K-E-T (`.abt-tkt-overlay`) terlalu pekat sehingga meredupkan warna asli foto. Proposal ini merumuskan perbaikan bug geometri Counter 2x2 (tanpa ubah spek fungsional) dan pembaruan spek visual + tokenisasi overlay T-I-C-K-E-T dengan kontras WCAG AA (`>= 4.5:1`). Seluruh perubahan diisolasi ke prefix `.abt-cnt-*` dan `.abt-tkt-*` serta token hijau zero-blue di `public/css/tokens.css`.

---

## 2. Delta Spesifikasi per Modul

### A. Bug Fix Counter 2x2 (Tanpa Perubahan Spek Fungsional)

- **Status Spek PRD (`.agents/prd/public-about-timeline.md`):** **Tidak berubah** (kontrak fungsional Counter 2x2, kondisi `< 4` stat, animasi count-up, hover `@media (hover: hover)`, dan `prefers-reduced-motion` tetap sama).
- **Verifikasi Akar Masalah (Audit Kode Aktual):**
  1. Di `views/partials/about/story-counter.ejs` (baris 21-60), `.abt-cnt-grid--quad` dan `.abt-cnt-badges` hanya dirender saat `topStats.length === 4` (perilaku `< 4` stat sudah sesuai spek).
  2. Di `public/css/components/about-story.css` (baris 63-69), `.abt-cnt-grid` hanya menetapkan `grid-template-columns: repeat(2, minmax(0, 1fr))` **tanpa** `grid-auto-rows: 1fr` (atau `grid-template-rows: repeat(2, minmax(0, 1fr))` pada `.abt-cnt-grid--quad`). Akibatnya, saat baris 1 (`q1`/`q2`) lebih tinggi ($H_1$) dibanding baris 2 (`q3`/`q4`, tinggi $H_2$) karena perbedaan jumlah baris label (mis. 3 baris di EN vs 2 baris), pusat celah horizontal jatuh di $H_1 + \text{gap}/2$ sementara `.abt-cnt-badges` berada di `top: 50%` $= (H_1 + H_2 + \text{gap})/2$, menghasilkan pergeseran ke atas sebesar $(H_1 - H_2)/2$ dan celah lengkung besar di bawah lencana baris bawah.
  3. Rumus konsentrisitas notch pada `.abt-cnt-stage` (`--abt-cnt-badge-offset`, `--abt-cnt-cut-offset`, `--abt-cnt-notch-r`) sudah akurat secara geometris di seluruh breakpoint (`desktop`, `<= 767px`, `<= 374px`) **apabila** kedua baris memiliki tinggi identik ($H_1 = H_2$).
  4. Di baris 143-148, `.abt-cnt-card:hover` menerapkan `transform: translateY(-2px)` sementara `.abt-cnt-badges` diam di tengah, sehingga saat hover notch kartu bergeser `2px` dari pusat lencana (menjadi Keputusan Terbuka #4).

- **Sinkronisasi Referensi Teknis di `.agents/tech/public-about-timeline.md` (Hanya Path Modular & Catatan Geometri Grid):**
  - **Kondisi Lama (Baris 1 & §3.C Baris 30):** Masih merujuk berkas monolit lama `public/css/components.css` (sudah dihapus pada `T-453`), dan §2 (Baris 14) belum mencatat kewajiban tinggi baris seragam (`grid-auto-rows: 1fr`) serta pusat potong notch berbasis `var(--abt-cnt-cut-offset)`.
  - **Kondisi Baru:**
    - Header `Kode:` dan judul §3.C diperbarui menunjuk berkas CSS modular aktif: `public/css/components/about-story.css` (Counter 2x2) dan `public/css/components/about-timeline.css` (Vertical Timeline).
    - §2 mencatat `.abt-cnt-grid` wajib menyamakan tinggi baris (`grid-auto-rows: 1fr`) agar pusat celah horizontal selalu tepat di `top: 50%` milik `.abt-cnt-badges` di segala panjang label ID/EN (`320px-1440px`), dengan pusat `mask-image` berbasis `var(--abt-cnt-cut-offset)` dan radius `var(--abt-cnt-notch-r)` (serta perilaku hover mengikuti Keputusan Terbuka #4).

---

### B. Perubahan Spesifikasi Visual Overlay Kartu T-I-C-K-E-T

#### 1. `.agents/prd/public-about.md` (§2 `FR-32: Interactive Expanding Accordion Budaya Kerja`)
- **Kondisi Lama (Baris 32-35):**
  - Mendeskripsikan section T-I-C-K-E-T hanya menyebut scrim latar section (keliru merujuk `var(--bg-overlay-dark)`) tanpa spesifikasi kejernihan foto dan scrim bertahap pada kartu panel `.abt-tkt-overlay` untuk desktop maupun mobile.
- **Kondisi Baru `[PENDING T-487]`:**
  - Memperjelas bahwa kartu panel T-I-C-K-E-T menampilkan warna dan detail foto asli secara jernih/alami melalui overlay terlokalisasi yang halus (berbasis token hijau gelap netral, zero biru) sesuai gaya yang dipilih pada Keputusan Terbuka #1, #2, dan #3.
  - Seluruh elemen teks & ikon putih (`var(--color-text-inverse)`) di atas foto (ikon SVG, huruf akronim, nama vertikal/horizontal, judul, dan deskripsi panel aktif) wajib tetap tajam dan memenuhi rasio kontras WCAG AA (`>= 4.5:1`) pada foto terang maupun gelap di desktop, tablet, dan mobile (`320px-1440px`).
  - Memperbaiki rujukan latar section agar akurat sesuai implementasi (scrim terang berfoto atau latar fallback `var(--bg-soft-green)`).

#### 2. `.agents/tech/public-about-ticket.md` (Header, §2.A, §2.B)
- **Kondisi Lama (Baris 1, 15, 41-50):**
  - Masih merujuk `public/css/components.css` (berkas monolit lama).
  - Belum mendokumentasikan token overlay kartu `.abt-tkt-overlay`; implementasi aktual di `public/css/components/about-ticket.css` (baris 170-181 & 446-450) masih menumpuk dua gradien beropasitas tinggi (`0.48-0.92` inaktif desktop; `0.15-0.96` + `0.62` aktif desktop; `0.74-0.96` mobile inaktif & aktif identik) dengan nilai `rgba(...)` mentah tanpa token.
- **Kondisi Baru `[PENDING T-487]`:**
  - Memperbarui path kode dari `public/css/components.css` ke `public/css/components/about-ticket.css` dan `public/css/tokens.css`.
  - Mendefinisikan kontrak token overlay T-I-C-K-E-T di `public/css/tokens.css` (palet hijau gelap turunan `var(--surface-dark-deep)`, zero biru, zero raw hex di `about-ticket.css`):
    - `--tkt-overlay-idle`: gradien/tint ringan panel inaktif desktop.
    - `--tkt-overlay-active`: gradien lokal lembut panel aktif desktop (area subjek foto jernih, penggelapan bertahap terkonsentrasi di zona teks bawah dan tepi kiri/atas sesuai Keputusan #2).
    - `--tkt-overlay-mobile-idle` & `--tkt-overlay-mobile-active`: varian mobile/tablet (`<= 768px`, memisahkan state inaktif baris ringkas dan state aktif agar area foto tengah tetap jelas, bergantung Keputusan #3).
    - `--tkt-text-shadow-title` & `--tkt-text-shadow-body`: bayangan teks halus berbasis hijau gelap untuk menjaga ketajaman keterbacaan di atas area foto bervariasi.
    - *(Opsional bila Keputusan #1 memilih Opsi b)*: `--tkt-bg-scrim` untuk memindahkan scrim latar `.abt-tkt-bg-scrim` ke token dengan penyesuaian halus.

---

## 3. Keputusan Terbuka (Menunggu Jawaban Azis)

*(Agent tidak memutuskan sendiri; setiap item menampilkan opsi, trade-off, dan rekomendasi awal.)*

### Keputusan 1: Cakupan Penghalusan Overlay di Halaman `/about`
- **Opsi a) Hanya kartu panel T-I-C-K-E-T (`.abt-tkt-overlay`)**
  - *Trade-off:* Perubahan paling presisi sesuai gejala screenshot; nol risiko regresi pada header T-I-C-K-E-T dan tidak menyentuh komponen hero lintas halaman (`page-hero.css`).
- **Opsi b) Kartu panel (`.abt-tkt-overlay`) + scrim latar section T-I-C-K-E-T (`.abt-tkt-bg-scrim`)**
  - *Trade-off:* Foto latar belakang section ikut sedikit lebih tampak, namun perlu kehati-hatian ekstra menjaga kontras teks hijau gelap header `T - I - C - K - E - T` & subjudul di atas foto latar bervariasi.
- **Opsi c) Semua overlay di halaman `/about` termasuk hero (`.page-hero-scrim`)**
  - *Trade-off:* Perubahan seragam se-halaman, tetapi `.page-hero-scrim` berada di `public/css/components/page-hero.css` yang dipakai bersama oleh `/about`, `/products`, `/news`, dan `/contact` (memerlukan override ter-scope atau uji regresi 4 halaman).
- **Rekomendasi awal:** **Opsi a)** Fokus ke `.abt-tkt-overlay` sesuai tangkapan layar agar aman dan tidak memengaruhi komponen hero lintas halaman.

### Keputusan 2: Gaya Gradien Overlay Kartu T-I-C-K-E-T (Kejernihan Foto vs WCAG AA `>= 4.5:1`)
- **Opsi a) Soft localized scrim (gradien terlokalisasi lembut)**
  - *Detail:* Zona subjek/tengah foto dibiarkan sangat jernih; penggelapan bertahap halus terkonsentrasi di zona bawah belakang judul/deskripsi + vignette tipis di atas/kiri untuk ikon, huruf, dan nama vertikal; panel inaktif bertint ringan-sedang.
  - *Trade-off:* Paling natural tanpa bentuk kotak kaku, warna foto tetap hidup, dan tetap memenuhi WCAG AA (`>= 4.5:1`) bahkan pada foto terang; membutuhkan kalibrasi stop gradien yang cermat di desktop & mobile.
- **Opsi b) Uniform tint ringan merata di seluruh kartu + `text-shadow` lebih tegas**
  - *Trade-off:* Implementasi sederhana dan konsisten, tetapi seluruh bidang foto tetap tertutup lapisan gelap merata agar zona teks tetap tembus `4.5:1` di atas foto terang, sehingga warna foto kurang secerah Opsi a.
- **Opsi c) Foto hampir polos dengan lapisan gelap/blur lokal tepat di belakang blok teks bawah**
  - *Trade-off:* Area foto paling polos, namun rentan memunculkan tampilan "kotak kaca/blur" terpisah yang bertabrakan dengan prinsip restraint glassmorphism (`antislop-ui`) serta berisiko membebani performa paint mobile.
- **Rekomendasi awal:** **Opsi a)** Menjaga warna foto paling natural tanpa kotak kaku sekaligus aman untuk foto terang maupun gelap pada WCAG AA `>= 4.5:1`.

### Keputusan 3: Cakupan Perangkat untuk Penghalusan Overlay T-I-C-K-E-T
- **Opsi a) Ya, perhalus secara proporsional di desktop, tablet, dan mobile (`<= 768px`)**
  - *Detail:* Memisahkan token `--tkt-overlay-mobile-idle` (baris ringkas ~70-76px) dan `--tkt-overlay-mobile-active` (area foto tengah jernih, scrim lokal di atas & bawah untuk blok teks).
  - *Trade-off:* Pengalaman visual konsisten di semua ukuran layar dan mengatasi overlay mobile saat ini yang paling pekat; memerlukan verifikasi kontras di viewport `320px`, `375px`, dan `768px`.
- **Opsi b) Hanya desktop (`>= 769px`), mobile dibiarkan seperti sekarang**
  - *Trade-off:* Lingkup CSS mobile nol perubahan, tetapi pengguna mobile tetap melihat kartu T-I-C-K-E-T yang jauh lebih gelap dibanding desktop.
- **Rekomendasi awal:** **Opsi a)** Konsisten di semua ukuran layar dengan tetap menjaga keterbacaan baris inaktif dan panel aktif di mobile.

### Keputusan 4: Perilaku Hover Kartu Counter 2x2 (`.abt-cnt-card:hover`)
- **Opsi a) Hapus `translateY(-2px)` pada kartu saat hover, gunakan elevasi `box-shadow` halus saja**
  - *Detail:* Gerak mikro tetap ada pada panah lencana kuadran (`.abt-cnt-badge--q1..q4` via `public/js/about-story.js`) dan kartu tetap mendapat `box-shadow: var(--shadow-level-2)`.
  - *Trade-off:* Geometri notch cekung dan lencana panah selalu simetris 100% (drift `0px`) baik saat diam maupun di-hover; efek hover kartu menjadi sedikit lebih tenang.
- **Opsi b) Pertahankan `translateY(-2px)` pada kartu saat hover**
  - *Trade-off:* Kartu tampak sedikit terangkat saat di-hover, tetapi jarak moat antara tepi lengkung kartu dan lencana panah bergeser `2px` selama hover berlangsung.
- **Rekomendasi awal:** **Opsi a)** Menjaga presisi geometris notch dan lencana tetap simetris 100% baik saat diam maupun di-hover.

---

## 4. Rencana Task (Medium-Ready, Mulai dari `T-486`)

*(Nomor melanjutkan task terakhir `T-485` di `.agents/3-TASKS.md`. Seluruh detail parameter final mengikuti jawaban Azis pada Bagian 3 sebelum Merge.)*

### `T-486` [Tier: Hydrogen Medium]: Perbaikan Kesimetrisan Geometri & Hover Counter 2x2 (`.abt-cnt-*`)
- **Tujuan:** Memperbaiki ketidaksimetrisan vertikal `.abt-cnt-badges` terhadap notch cekung 4 kartu statistik (`.abt-cnt-card--q1..q4`) di semua ukuran layar dan variasi panjang label ID/EN, tanpa mengubah perilaku `< 4` stat.
- **File Terdampak (1 file):**
  - `public/css/components/about-story.css`
- **Langkah Kerja:**
  1. Baca `public/css/components/about-story.css` (baris 51-235) dan `views/partials/about/story-counter.ejs` (baca-saja) untuk memverifikasi struktur DOM dan custom properties `--abt-cnt-*`.
  2. Pada `.abt-cnt-grid`, tambahkan `grid-auto-rows: 1fr;` (dan `grid-template-rows: repeat(2, minmax(0, 1fr));` pada `.abt-cnt-grid--quad`) agar tinggi baris 1 (`q1`/`q2`) dan baris 2 (`q3`/`q4`) selalu identik berapa pun jumlah baris teks `.abt-cnt-label` (1-3+ baris di ID & EN).
  3. Verifikasi konsistensi padding vertikal dan variabel `--abt-cnt-gap`, `--abt-cnt-badge-size`, `--abt-cnt-badge-gap`, `--abt-cnt-moat`, `--abt-cnt-cut-offset`, dan `--abt-cnt-notch-r` di desktop, `@media (max-width: 767px)`, dan `@media (max-width: 374px)` agar lingkaran `mask-image` tetap tepat konsentris dengan masing-masing lencana dan tidak memotong teks pada `320px-1440px`.
  4. Perbarui blok `@media (hover: hover)` pada `.abt-cnt-card:hover` sesuai Keputusan Terbuka #4 (bila Opsi a dipilih: hapus `transform: translateY(-2px)` dan ganti properti `transition` pada `.abt-cnt-card` hanya ke `box-shadow var(--transition-normal)`).
  5. Pastikan blok `@media (prefers-reduced-motion: reduce)` tetap utuh, kondisi `< 4` stat tetap tidak menampilkan notch/lencana, 0 raw hex, 0 duplikat selektor, dan berkas tetap `<= 620` baris.
- **Kontrak Data Eksplisit:**
  - Prefix class: `.abt-cnt-stage`, `.abt-cnt-grid`, `.abt-cnt-grid--quad`, `.abt-cnt-card`, `.abt-cnt-card--q1..q4`, `.abt-cnt-badges`, `.abt-cnt-badge`, `.abt-cnt-label`.
  - Custom properties lokal: `--abt-cnt-gap`, `--abt-cnt-badge-size`, `--abt-cnt-badge-gap`, `--abt-cnt-moat`, `--abt-cnt-badge-offset`, `--abt-cnt-cut-offset`, `--abt-cnt-notch-r`.
  - Breakpoint target: `320px`, `375px`, `480px`, `768px`, `1024px`, `1440px`.
  - Toleransi kesimetrisan geometri: selisih pusat vertikal/horizontal `.abt-cnt-badges` terhadap titik tengah celah antar 4 kartu `<= 1px`; selisih tinggi baris 1 vs baris 2 `<= 0.5px`; kontras teks angka/label tetap WCAG AA (`>= 4.5:1`).
- **Referensi Pola:** `public/css/components/about-story.css` (blok `.abt-cnt-stage` baris 51-69 untuk kalkulasi custom properties konsentris).
- **Batasan Negatif:** Dilarang mengubah `views/partials/about/story-counter.ejs` (kecuali ditemukan bug markup tak terduga, stop & lapor), `public/js/about-story.js`, Homepage, CSS halaman lain, database, atau file i18n. Dilarang menulis kode warna hex mentah atau komentar riwayat task.
- **Skill Relevan (2):** `antislop-layoutmobile`, `antislop-ui`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-public-css-modular.js`

---

### `T-487` [Tier: Argon Medium]: Tokenisasi & Penghalusan Overlay Kartu T-I-C-K-E-T (`.abt-tkt-overlay`)
- **Tujuan:** Memindahkan definisi overlay gelap kartu T-I-C-K-E-T ke token desain hijau gelap zero-blue di `public/css/tokens.css`, menurunkan kepekatan overlay agar warna foto alami dan jelas, sambil menjamin kontras WCAG AA (`>= 4.5:1`) seluruh teks putih di atas foto terang maupun gelap.
- **File Terdampak (3 file):**
  - `public/css/tokens.css`
  - `public/css/components/about-ticket.css`
  - `views/partials/head.ejs` (pembaruan parameter cache-busting `?v=` untuk stylesheet publik)
- **Langkah Kerja:**
  1. Baca `public/css/tokens.css` (blok `--hero-overlay-*` baris 78-91) dan `public/css/components/about-ticket.css` (baris 160-310 & 430-530).
  2. Tambahkan blok token T-I-C-K-E-T baru di `public/css/tokens.css` menggunakan basis warna hijau gelap netral turunan `var(--surface-dark-deep)` (zero biru) sesuai Keputusan Terbuka #1, #2, dan #3:
     - `--tkt-overlay-idle` (panel inaktif desktop: tint ringan-sedang sehingga warna foto terlihat jelas dan nama vertikal tetap `>= 4.5:1`),
     - `--tkt-overlay-active` (panel aktif desktop: zona subjek tengah/kanan-atas jernih, scrim bertahap lembut pada zona bawah `.abt-tkt-content` + vignette tipis tepi kiri/atas untuk ikon, huruf, dan nama vertikal),
     - `--tkt-overlay-mobile-idle` & `--tkt-overlay-mobile-active` (varian `<= 768px` jika Keputusan #3 Opsi a dipilih: baris inaktif bertint proporsional, panel aktif menjaga area foto tengah jernih dengan scrim lembut pada baris atas dan blok teks bawah),
     - `--tkt-text-shadow-title` & `--tkt-text-shadow-body` (bayangan teks halus berbasis hijau gelap tanpa rona biru),
     - *(hanya bila Keputusan #1 memilih Opsi b)* `--tkt-bg-scrim` untuk `.abt-tkt-bg-scrim`.
  3. Di `public/css/components/about-ticket.css`, ganti nilai `background: linear-gradient(...)` mentah pada `.abt-tkt-overlay`, `.abt-tkt-panel.is-active .abt-tkt-overlay`, serta varian `@media (max-width: 768px)` agar merujuk penuh ke token `var(--tkt-overlay-*)`; sinkronkan `text-shadow` pada `.abt-tkt-letter`, `.abt-tkt-vert-text`, `.abt-tkt-content-title`, dan `.abt-tkt-content-desc` ke `var(--tkt-text-shadow-*)`.
  4. Perbarui query string versi `?v=` di `views/partials/head.ejs` agar browser memuat token dan stylesheet terbaru tanpa cache basi.
  5. Pastikan `public/css/components/about-ticket.css` tetap `<= 620` baris (target `~575-590` baris), 0 raw hex, 0 duplikat selektor/media query, hover tetap dibungkus `@media (hover: hover)`, dan `prefers-reduced-motion: reduce` tetap utuh.
- **Kontrak Data Eksplisit:**
  - Token baru (`public/css/tokens.css`): `--tkt-overlay-idle`, `--tkt-overlay-active`, `--tkt-overlay-mobile-idle`, `--tkt-overlay-mobile-active`, `--tkt-text-shadow-title`, `--tkt-text-shadow-body` (+ opsional `--tkt-bg-scrim` sesuai Keputusan #1).
  - Selektor target (`public/css/components/about-ticket.css`): `.abt-tkt-overlay`, `.abt-tkt-panel.is-active .abt-tkt-overlay`, `.abt-tkt-letter`, `.abt-tkt-vert-text`, `.abt-tkt-content-title`, `.abt-tkt-content-desc`.
  - Breakpoint target: Desktop (`>= 1025px`), Tablet (`769px-1024px`), Mobile (`<= 768px` dan `<= 420px`, termasuk `320px` & `375px`).
  - Target aksesibilitas: Kontras efektif teks putih `var(--color-text-inverse)` di zona teks mencapai WCAG AA `>= 4.5:1` bahkan pada skenario latar foto terang; palet murni hijau gelap zero-blue.
- **Referensi Pola:** `public/css/tokens.css` (baris 82-89, pola definisi `--hero-overlay-desktop`, `--hero-overlay-top-scrim`, `--hero-text-scrim`, `--hero-overlay-mobile`, dan `--hero-body-text-shadow`).
- **Batasan Negatif:** Dilarang mengubah `public/css/components/page-hero.css` (kecuali disetujui lewat Keputusan #1 Opsi c), dilarang mengubah Homepage, `public/js/ticket-accordion.js`, `views/partials/about/ticket-accordion.ejs`, database, atau `locales/*.json`. Dilarang menulis raw hex atau fallback hex di `about-ticket.css`.
- **Skill Relevan (2):** `antislop-ui`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-public-css-modular.js`

---

### `T-488` [Tier: Argon Medium]: Pengujian Kontrak CSS Modular & QA Playwright Multi-Viewport `/about`
- **Tujuan:** Menambahkan regression guard otomatis pada tes CSS modular dan menjalankan verifikasi Playwright deterministik multi-viewport (`320px-1440px`, ID & EN) untuk kesimetrisan Counter 2x2, overlay & kontras T-I-C-K-E-T, serta regresi penuh halaman `/about`.
- **File Terdampak (2 file):**
  - `tests/test-public-css-modular.js`
  - `tests/test-about-counter-ticket-qa.js` (skrip verifikasi Playwright terfokus halaman `/about`, meniru pola `tests/test-public-css-visual-qa.js`)
- **Langkah Kerja:**
  1. Baca `tests/test-public-css-modular.js` dan `tests/test-public-css-visual-qa.js` (baca-saja sebagai referensi pola).
  2. Tambahkan assertion pada `tests/test-public-css-modular.js` untuk mengunci:
     - `about-story.css` memuat `grid-auto-rows: 1fr` pada `.abt-cnt-grid`, tetap `<= 620` baris, 0 raw hex,
     - `tokens.css` mendefinisikan seluruh token `--tkt-overlay-*` & `--tkt-text-shadow-*` tanpa rona biru,
     - `about-ticket.css` menggunakan `var(--tkt-overlay-*)` pada `.abt-tkt-overlay` (tanpa gradien `rgba(...)` mentah pada rule overlay), tetap `<= 620` baris, 0 raw hex.
  3. Buat `tests/test-about-counter-ticket-qa.js` berbasis Playwright untuk menguji `/about` (bahasa `ID` & `EN`) pada viewport `320`, `375`, `480`, `768`, `1024`, dan `1440`:
     - **Counter 2x2:** ukur `getBoundingClientRect()` 4 kartu `.abt-cnt-card--q1..q4` dan `.abt-cnt-badges`; pastikan selisih tinggi baris 1 vs baris 2 `<= 0.5px` dan offset pusat lencana terhadap titik tengah celah horizontal & vertikal `<= 1px` (termasuk uji injeksi DOM sementara label panjang 3 baris di kartu `q1` dan simulasi `< 4` stat yang menyembunyikan notch & lencana), serta verifikasi perilaku hover & `prefers-reduced-motion: reduce`.
     - **T-I-C-K-E-T Overlay & Interaksi:** verifikasi computed style `.abt-tkt-overlay` (panel inaktif vs aktif pada desktop & mobile), uji klik panel, navigasi keyboard (`ArrowRight`/`ArrowLeft`/`Enter`/`Space`), dan indikator `.abt-tkt-dot`, serta cek kalkulasi kontras efektif WCAG AA (`>= 4.5:1`) pada zona teks terhadap latar terang & gelap.
     - **Regresi Penuh `/about`:** cek Counter 2x2, Timeline vertikal (sort & pill tahun), Visi-Misi, T-I-C-K-E-T, Galeri Bento (paginasi & buka/tutup Lightbox dengan `Escape`), navbar & footer, `0` console error, `0` page error, `0` failed CSS request, dan `0` horizontal overflow (`scrollWidth <= innerWidth`).
  4. Jalankan seluruh suite lint, unit test CSS modular, dan skrip QA Playwright; pastikan lulus 100%.
- **Kontrak Data Eksplisit:**
  - Viewport uji: `320x640`, `375x812`, `480x800`, `768x1024`, `1024x768`, `1440x900`.
  - Bahasa uji: `ID` (`/about`) dan `EN` (`/about?lang=en` atau toggle bahasa sesuai rute aktual).
  - Ambang lulus: `0` console error, `0` horizontal overflow, offset simetri Counter `<= 1px`, tinggi baris Counter delta `<= 0.5px`, kontras teks T-I-C-K-E-T `>= 4.5:1`, semua berkas CSS modular `<= 620` baris.
- **Referensi Pola:** `tests/test-public-css-modular.js` (pola assertion CSS modular) dan `tests/test-public-css-visual-qa.js` (pola harness Playwright multi-viewport).
- **Batasan Negatif:** Dilarang memodifikasi kode produksi (`public/css/*`, `views/*`, `controllers/*`, `services/*`) di task ini kecuali jika menemukan bug regresi (hentikan dan laporkan ke Azis sesuai batas retry). Dilarang mengubah Homepage atau database.
- **Skill Relevan (2):** `browser-testing-with-devtools`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
  - `node --test tests/test-public-css-modular.js`
  - `node tests/test-about-counter-ticket-qa.js`

---

## 5. Dampak Ukuran Modul & CSS Modular

| Berkas | Kondisi Saat Ini | Batas | Proyeksi Setelah Perubahan | Status & Rekomendasi |
| :--- | :---: | :---: | :---: | :--- |
| `.agents/INDEX.md` | 53 baris (9.8 KB) | <= 60 baris | 53 baris | **Aman** (hanya pembaruan tanggal verifikasi). |
| `.agents/prd/public-about.md` | 56 baris (5.56 KB) | ~8 KB | ~5.75 KB | **Aman** (jauh di bawah batas). |
| `.agents/prd/public-about-timeline.md` | 42 baris (6.55 KB) | ~8 KB | 6.55 KB | **Aman** (tidak diubah; bug fix tanpa ubah spek fungsional). |
| `.agents/tech/public-about-timeline.md` | 57 baris (**8.08 KB**) | **~8 KB** | ~8.05 KB | **Di ambang batas ~8 KB.** Saat Merge, tulis delta secara sangat ringkas menimpa teks lama agar tidak naik ukuran. Jika di siklus mendatang ada penambahan lagi, usulkan pemecahan §2 Counter 2x2 ke sub-modul `tech/public-about-story-counter.md` (menjadikan `tech/public-about-timeline.md` ~5.8 KB). |
| `.agents/tech/public-about-ticket.md` | 125 baris (**7.55 KB**) | **~8 KB** | ~7.85 KB | **Mendekati batas (~7.85 KB).** Tulis kontrak token `--tkt-overlay-*` secara padat agar tetap `<= 8 KB`. Jika melampaui 8 KB pada revisi berikutnya, pecah §6 Admin CMS ke `tech/admin-about.md`. |
| `public/css/components/about-story.css` | 235 baris (7.03 KB) | <= 620 baris | ~236-240 baris | **Sangat aman** (sisa > 380 baris). |
| `public/css/components/about-ticket.css` | **580 baris** (12.03 KB) | **<= 620 baris** | ~576-588 baris | **Mendekati batas (sisa ~32-44 baris).** Memindahkan gradien ke `public/css/tokens.css` mencegah pertambahan baris signifikan. Jika kelak mendekati 600 baris, pecah blok media query `@media (max-width: 768px)` & `420px` ke `public/css/components/about-ticket-responsive.css`. |

---

## 6. Rencana CLOSE (Setelah `T-486`, `T-487`, `T-488` Selesai `[DONE]`)

1. Jalankan gerbang kualitas penuh (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `node --test tests/test-public-css-modular.js`, `node tests/test-about-counter-ticket-qa.js`).
2. Hapus penanda `[PENDING T-487]` pada `.agents/prd/public-about.md` dan `.agents/tech/public-about-ticket.md` (serta penanda pending apa pun di `.agents/tech/public-about-timeline.md`).
3. Pindahkan berkas proposal `changes/2026-11-30_about-counter-alignment-and-ticket-overlay.md` ke `.agents/archive/`.
4. Pindahkan task selesai `T-486` s/d `T-488` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md`.
5. Perbarui tanggal verifikasi ke tanggal close (`2026-11-30` atau tanggal aktual close) pada:
   - `.agents/prd/public-about.md`
   - `.agents/tech/public-about-timeline.md`
   - `.agents/tech/public-about-ticket.md`
   - `.agents/INDEX.md` (baris **Public About**, **Public About Story & Timeline**, dan **Public About Ticket Accordion**)
6. **Draf 1 baris `.agents/CHANGELOG.md`:**
   `| 2026-11-30 | Perbaikan simetri lencana Counter 2x2 (.abt-cnt-*) dan penghalusan overlay tokenisasi T-I-C-K-E-T (.abt-tkt-overlay) halaman /about | T-486..T-488 |`
