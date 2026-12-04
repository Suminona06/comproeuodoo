# Proposal: Perbaikan Kontras, Tipografi, Kontrol Jeda Marquee & Penyederhanaan WCU

- **Tanggal:** 2026-12-04
- **Tahap:** 3 (MERGED KE SPEC - Siap Implementasi per Task di Sesi Terpisah)
- **Status:** APPROVED & MERGED TO SPEC
- **Keputusan Terkunci:** `1a, 2a (--color-primary untuk .wcu-accent), 3a, 4a, 5a, 6a`
- **Modul Terdampak:** `public-home-sections` (+ sub-modul baru `tech/public-home-brands.md`), `contact-footer`, `news-detail`
- **Rentang Task Terencana:** `T-494` s/d `T-499` (melanjutkan task aktif terakhir `T-493` di `.agents/3-TASKS.md`)

---

## 1. Konteks

Proposal ini memperbaiki temuan audit aksesibilitas WCAG AA dan kualitas UI lintas 3 modul: `public-home-sections` (kontras `span.wcu-accent`, penyederhanaan `.wcu-kicker`, kenaikan tipografi mikro `>= 11px`, dan kontrol jeda eksplisit marquee merek WCAG 2.2.2), `contact-footer` (kontras kartu `#global-cta` di seluruh halaman publik), serta `news-detail` (batas lebar baca optimal `~72ch` pada `.nwd-prose`).
Seluruh perubahan murni pada kode tampilan, CSS berbasis token `public/css/tokens.css`, JS klien, kamus i18n, dan uji regresi tanpa mengubah data/skema database CMS.
Homepage tetap dibekukan kecuali section `#why-us`, `#merek`, dan `#global-cta`; section Hero, Intro, Kategori, Sertifikasi, dan News Carousel dilarang disentuh.

---

## 2. Delta Spesifikasi per Modul

### 2.1 Verifikasi Matematis Rasio Kontras WCAG 2.1 (Nilai Aktual Token `public/css/tokens.css`)

Perhitungan menggunakan formula luminansi relatif WCAG 2.1 (termasuk komposit alpha atas setiap stop gradien `--trans-cta-gradient`, tanpa penulisan kode warna hex):

| Komponen & Pasangan Token (Teks di atas Latar) | Kondisi Lama (Rasio) | Status Lama | Kondisi Baru Terusulkan (Rasio) | Status Baru |
| :--- | :--- | :--- | :--- | :--- |
| `span.wcu-accent` di atas `.wcu-card` (`--bg-base`) | `--color-leaf` di atas `--bg-base` (**2.26:1**) | FAIL (`< 3.0:1` & `< 4.5:1`) | `--color-primary` di atas `--bg-base` (**5.69:1**) | PASS AA Normal (`>= 4.5:1`) & AAA Besar |
| `#global-cta .cta-card-title` pada ujung terang `--trans-cta-gradient` (stop 100% `--color-primary-hover`) | `--color-text-inverse` di atas overlay putih 12% (**3.24:1**; 60% stop **4.50:1**) | FAIL (`< 4.5:1`) | `--color-text-inverse` di atas scrim gelap `--surface-dark-deep` 42% (**7.26:1** di stop 100%; **9.35:1** di stop 60%; **11.90:1** di stop 0%) | PASS AA & AAA (`>= 4.5:1`) di seluruh lebar |
| `#global-cta .cta-card-sub` pada ujung terang `--trans-cta-gradient` (stop 100% `--color-primary-hover`) | Putih opasitas 85% di atas overlay putih 12% (**2.75:1** di stop 100%; **3.72:1** di stop 60%) | FAIL (`< 4.5:1`) | `--text-on-dark` di atas scrim `--surface-dark-deep` 42% (**5.89:1** di stop 100%; **7.58:1** di stop 60%; **9.65:1** di stop 0%) | PASS AA (`>= 4.5:1`) di seluruh lebar |
| `#global-cta .cta-card` state `:hover` & `:focus-visible` | `:hover` memakai `--surface-dark-deep` (**17.25:1**) & `--text-variant` (**9.30:1**) di atas `--color-surface-container-lowest`; `:focus-visible` belum didefinisikan | Belum lengkap (`:focus-visible` absen; `:hover` belum terbungkus `@media (hover: hover)`) | `:hover` (dalam `@media (hover: hover)`) & `:focus-visible`: judul **17.25:1**, subjudul **9.30:1**, panah `--primary` **5.69:1**, ditambah ring fokus kontras tinggi | PASS AA & AAA |
| Tombol `#brandMarqueeToggle` di atas `--bg-soft-green` | Belum ada kontrol jeda eksplisit | FAIL WCAG 2.2.2 | Idle: `--color-primary-dark` di atas `--bg-base` (**8.62:1**), border `--color-primary` di atas `--bg-soft-green` (**5.22:1**); Paused (`aria-pressed="true"`): `--color-on-primary` di atas `--color-primary` (**5.69:1**) | PASS AA Teks (`>= 4.5:1`) & Non-Teks (`>= 3.0:1`) |

---

### 2.2 Modul `public-home-sections` (`prd/public-home-sections.md` & `tech/public-home-sections.md`)

#### A. Delta PRD (`prd/public-home-sections.md`)

1. **Seksi 3: Why Choose Us (`.sec-why-us`, `.wcu-*`)**
   - **Kondisi Lama:**
     - `span.wcu-accent` pada judul `.wcu-title` tidak memiliki kontrak kontras minimum eksplisit dan memakai `--color-leaf` di atas latar terang `--bg-base` (2.26:1).
     - `.wcu-kicker` berperilaku seperti chip/nested card semu yang dapat difokuskan (`tabindex="0"`, `role="status"`, `cursor: pointer`, kotak ikon berbayangan, dan efek hover/active layaknya tombol).
     - Tipografi mikro `.wcu-art-label` (9.5px), `.wcu-float-eyebrow` (9px), dan `.wcu-float-desc` (10px) berada di bawah ambang baca 11px.
   - **Kondisi Baru:**
     - `span.wcu-accent` wajib memenuhi rasio kontras WCAG AA (`>= 4.5:1` di atas `--bg-base`) menggunakan token `--color-primary` (**5.69:1**, Keputusan `2a`).
     - `.wcu-kicker` disederhanakan menjadi elemen teks/ikon inline datar non-interaktif tanpa pola nested card, tanpa `tabindex="0"`, tanpa `role="status"`, tanpa `cursor: pointer`, dan tanpa animasi hover/active layaknya tombol, sambil mempertahankan seluruh konten CMS (`whyChooseUs.eyebrow`, `chipLabel`, `chipIcon`) dan tanpa mengubah form CMS admin `tab-wcu.ejs` (Keputusan `3a`).
     - Seluruh label mikro pada `.wcu-artbox` (`.wcu-art-label`, `.wcu-float-eyebrow`, dan `.wcu-float-desc`) berukuran minimal `11px` (`var(--font-size-label-sm)`). Pada viewport mobile (`<= 860px`, termasuk `320px-375px`), `.wcu-float-card` dan `.wcu-art-label` tetap tersembunyi sehingga 0 luapan atau tabrakan konten, sementara pada desktop `>= 861px` kartu melayang tetap terukur aman di dalam batas `.wcu-artbox`.

2. **Fitur Baru `FR-32`: Kontrol Jeda Eksplisit Marquee Merek (WCAG 2.2.2) (melanjutkan `FR-31` & memperluas `FR-17`)**
   - **Kondisi Lama:**
     - Marquee `.brand-strip-track` hanya berhenti sementara saat pointer desktop hover atau fokus keyboard berada di dalam `.brand-strip-wrapper`. Belum tersedia kontrol jeda eksplisit bagi pengguna sentuh, pembaca layar, atau pengguna yang ingin menghentikan pergerakan secara persisten.
     - Menutup `#brandPreviewModal` selalu melepas fokus agar marquee langsung aktif kembali tanpa syarat.
   - **Kondisi Baru:**
     - Seksi `#merek` menyediakan tombol kontrol eksplisit `<button type="button">` untuk menjeda dan melanjutkan animasi `.brand-strip-track` sesuai WCAG 2.2.2 (*Pause, Stop, Hide*).
     - Tombol diletakkan di luar `.brand-strip-wrapper` (di area header/kontrol seksi sesuai Keputusan #4) sehingga memfokuskan tombol tidak memicu aturan `.brand-strip-wrapper:focus-within`.
     - Kontrol menggunakan atribut aksesibilitas lengkap (`aria-pressed`, `aria-controls`, label dwibahasa ID/EN simetris via `locales/id.json` & `locales/en.json`), indikator fokus `:focus-visible` yang jelas, dan ukuran target sentuh minimal `44x44px`.
     - **Persistensi State Jeda Manual:** Ketika pengguna menjeda marquee secara manual melalui tombol, status jeda tetap bertahan meskipun pengguna membuka lalu menutup modal zoom `#brandPreviewModal`. Jika pengguna tidak menjeda manual, perilaku auto-resume saat modal ditutup tetap berjalan seperti semula.
     - **Konsistensi `prefers-reduced-motion: reduce`:** Saat preferensi gerak terbatas aktif, marquee dirender statis (flex-wrap, tanpa animasi) dan tombol Jeda/Putar disembunyikan agar tidak menampilkan kontrol yang tidak berefek.

#### B. Delta Tech Spec (`tech/public-home-sections.md` & sub-modul baru `tech/public-home-brands.md`)

1. **Why Choose Us (`views/partials/home/why-choose-us.ejs`, `public/css/components/home-why-choose-us.css`, di `tech/public-home-sections.md`):**
   - **Kondisi Lama:** `<div class="wcu-kicker" tabindex="0" role="status" aria-label="...">` dengan `.wcu-kicker-icon` kotak berbayangan, hover/active state, `@keyframes wcuTreeBreeze`; `.wcu-title .wcu-accent { color: var(--color-leaf); }`; `.wcu-art-label` 9.5px, `.wcu-float-eyebrow` 9px, `.wcu-float-desc` 10px.
   - **Kondisi Baru:** `<div class="wcu-kicker">` datar non-interaktif (tanpa `tabindex`, `role="status"`, `aria-label` duplikat, `cursor: pointer`, background/border/shadow nested card, atau keyframe hover); `.wcu-title .wcu-accent` menggunakan `var(--color-primary)` (**5.69:1**); `.wcu-art-label`, `.wcu-float-eyebrow`, dan `.wcu-float-desc` menggunakan `var(--font-size-label-sm)` (`11px`) + `var(--line-height-label-sm)`; `.wcu-float-card` memakai `max-width: min(220px, calc(100% - 30px))`; blok `@media (prefers-reduced-motion: reduce)` dibersihkan dari selektor animasi kicker yang sudah dihapus.
2. **Brands Marquee Controls (dipisah ke sub-modul baru `tech/public-home-brands.md` sesuai Keputusan `6a`, dirujuk dari `tech/public-home-sections.md` & `.agents/INDEX.md`):**
   - **Kondisi Lama:** `.brand-strip-header` hanya dirender jika `brands.sectionTitle` terisi dan hanya berisi `<h2 class="brand-strip-title">`; tidak ada tombol kontrol dan tidak ada class state jeda manual di CSS/JS.
   - **Kondisi Baru:**
     - Partial `brands-marquee.ejs` merender `.brand-strip-header` secara konsisten (judul `<h2>` tetap kondisional terhadap `brands.sectionTitle`) beserta tombol `<button type="button" id="brandMarqueeToggle" class="brand-strip-toggle" aria-pressed="false" aria-controls="brandStripMarquee" ...>` di luar `.brand-strip-wrapper`, serta menambahkan `id="brandStripMarquee"` pada `.brand-strip-marquee`.
     - CSS `home-cert-brands.css` menambahkan aturan `.brand-strip-toggle` (`min-width: 44px; min-height: 44px;`, token warna & border kontras tinggi, hover dalam `@media (hover: hover)`, `[aria-pressed="true"]`, `:focus-visible`), state jeda `.brand-strip-wrapper.is-paused .brand-strip-track { animation-play-state: paused; }`, dan menyembunyikan `.brand-strip-toggle` di dalam `@media (prefers-reduced-motion: reduce)`.
     - JS `public/js/home.js` menambahkan fungsi `initBrandMarqueeControls` (`<= 40` baris/fungsi, total non-blank/non-comment lines `public/js/home.js <= 300`, `max-depth <= 2`, `complexity <= 8`) yang men-toggle class `.is-paused` pada `.brand-strip-wrapper`, memperbarui `aria-pressed`, teks tombol, dan `aria-label` dari atribut `data-*` terlokalisasi tanpa mengubah perilaku `closeBrandPreview` (pelepasan `:focus-within` tidak menyentuh `.is-paused`).
     - Kunci i18n baru simetris di `locales/id.json` & `locales/en.json`: `home.brands_marquee_pause`, `home.brands_marquee_play`, `home.brands_marquee_pause_aria`, `home.brands_marquee_play_aria`.

---

### 2.3 Modul `contact-footer` (`prd/contact-footer.md` & `tech/contact-footer.md`)

#### A. Delta PRD (`prd/contact-footer.md`)
- **Seksi `Global Pre-Footer Call to Action (.sec-cta)`:**
  - **Kondisi Lama:** Hanya mendeskripsikan struktur headline, 2 tombol aksi, dan toggle visibilitas `global_cta_pages_json` tanpa ketentuan kontras WCAG AA di atas gradien latar maupun state fokus keyboard.
  - **Kondisi Baru:** Seluruh teks pada kartu aksi `#global-cta` (`.cta-card-title` dan `.cta-card-sub`) wajib memenuhi rasio kontras WCAG AA minimal `4.5:1` di seluruh lebar kartu (termasuk area kanan yang berada di atas ujung terang gradien `--trans-cta-gradient`) pada state default, `:hover` (hanya perangkat pointer `@media (hover: hover)`), dan `:focus-visible` (dengan indikator fokus kontras tinggi `>= 3:1`). Konsisten di seluruh halaman publik yang mengaktifkan `#global-cta`.

#### B. Delta Tech Spec (`tech/contact-footer.md`)
- **Seksi 4 (`Komponen Antarmuka & Prefix CSS`):**
  - **Kondisi Lama:** Tidak merinci kontrak token permukaan dan state kontras `.sec-cta` / `.cta-card*` pada `public/css/components/cta-reveal.css`.
  - **Kondisi Baru:** Menambahkan kontrak komponen `#global-cta` (`views/partials/cta-global.ejs`, `public/css/components/cta-reveal.css`):
    - `.cta-card` (Opsi 2a): mengganti latar putih semi-transparan dengan scrim gelap berbasis `--surface-dark-deep` (fallback `--surface-dark-surface`) + border terang terkalibrasi tanpa mengubah `--trans-cta-gradient` di `tokens.css`; `.cta-card-title` memakai `var(--color-text-inverse)` dan `.cta-card-sub` memakai `var(--text-on-dark)` (mencapai `>= 7.2:1` dan `>= 5.8:1` pada titik paling terang gradien).
    - State `:hover` dibungkus `@media (hover: hover)` dan state `:focus-visible` disetarakan memakai latar `var(--color-surface-container-lowest)`, teks `var(--surface-dark-deep)` / `var(--text-variant)`, panah `var(--primary)`, serta `outline` fokus kontras tinggi (`>= 3:1`).

---

### 2.4 Modul `news-detail` (`prd/news-detail.md` & `tech/news-detail.md`)

#### A. Delta PRD (`prd/news-detail.md`)
- **Seksi `FR-12B` poin 6:**
  - **Kondisi Lama:** Isi konten artikel HTML TinyMCE ditampilkan selebar penuh kolom artikel (840px) tanpa batasan panjang baris baca.
  - **Kondisi Baru:** Isi konten artikel `.nwd-prose` dibatasi lebar bacanya ke rentang editorial optimal `~72ch` (sesuai Keputusan #5) untuk meningkatkan keterbacaan teks panjang, tanpa merusak responsivitas gambar (`img`), kutipan (`blockquote`), blok kode (`pre`), dan tabel (`table`) di seluruh viewport `320px-1440px`.

#### B. Delta Tech Spec (`tech/news-detail.md`)
- **Seksi 1 & Seksi 3 poin 4 (`.nwd-prose`):**
  - **Kondisi Lama:** Merujuk berkas monolitik lama `public/css/components.css` dan belum menetapkan `max-width: 72ch` maupun pengaman overflow horizontal tabel pada `.nwd-prose`.
  - **Kondisi Baru:** Memutakhirkan rujukan styling ke berkas modular `public/css/components/news-detail.css`; menetapkan aturan lebar baca `max-width: 72ch` (sesuai Keputusan #5) serta menjamin elemen lebar (`img` `max-width: 100%; height: auto;`, `pre` `overflow-x: auto;`, `blockquote` proporsional, dan `table` aman terhadap overflow horizontal pada layar sempit `320px-375px`).

---

## 3. Keputusan Terkunci (Ditetapkan Azis: `1a, 2a, 3a, 4a, 5a, 6a`)

| # | Topik Keputusan | Pilihan Terkunci | Dampak Implementasi & Spek |
| :--- | :--- | :--- | :--- |
| **1** | Cakupan lintas 3 modul | **1a (Gabung dalam 1 proposal)** | Seluruh perubahan digabung dalam 1 proposal dengan 6 task atomik terpisah per modul & layer (`T-494` s/d `T-499`). |
| **2** | Strategi kontras `#global-cta` & `span.wcu-accent` | **2a (Token eksisting terisolasi)** | `span.wcu-accent` memakai `var(--color-primary)` (**5.69:1**); `.cta-card` memakai scrim gelap `color-mix(in srgb, var(--surface-dark-deep) 42%, transparent)` (fallback `var(--surface-dark-surface)`) + `.cta-card-sub` memakai `var(--text-on-dark)` tanpa mengubah `--trans-cta-gradient` di `tokens.css`. |
| **3** | Penyederhanaan `.wcu-kicker` & CMS admin | **3a (Kicker inline datar non-interaktif)** | `.wcu-kicker` tampil di publik sebagai teks + ikon datar tanpa nested card/hover/`tabindex`/`role="status"`; form admin `tab-wcu.ejs` & kolom DB tidak diubah. |
| **4** | Posisi & gaya tombol jeda marquee | **4a (Tombol ikon + teks di `.brand-strip-header`)** | `<button type="button" id="brandMarqueeToggle">` diletakkan di kanan `.brand-strip-header` (di luar `.brand-strip-wrapper`), tap target `>= 44x44px`, label simetris `Jeda`/`Putar` & `Pause`/`Play`, tersembunyi saat `prefers-reduced-motion: reduce`. |
| **5** | Batas lebar `~72ch` pada `.nwd-prose` | **5a (`max-width: 72ch` langsung pada `.nwd-prose`)** | Kontainer `.nwd-prose` dibatasi `max-width: 72ch` rata kiri selaras header artikel; `table` diamankan dengan horizontal scroll di layar sempit (`320px-375px`). |
| **6** | Batas ukuran `tech/public-home-sections.md` (8.39 KB) | **6a (Pecah ke `tech/public-home-brands.md`)** | Pada Tahap Merge, spek teknis Brands Marquee, Kontrol Jeda & Modal Zoom dipindah ke sub-modul baru `.agents/tech/public-home-brands.md` dan didaftarkan di `.agents/INDEX.md` (53 -> 54 baris). |

---

## 4. Rencana Task (Medium-Ready, Mulai dari `T-494`)

> Seluruh rencana task berikut telah diselaraskan dengan keputusan terkunci **`1a, 2a, 3a, 4a, 5a, 6a`**.

### T-494: Perbaikan Kontras, Tipografi Mikro & Penyederhanaan Kicker Why Choose Us (`#why-us`) `[Tier: Argon Medium]`
- **File Terdampak (2 file):**
  1. `views/partials/home/why-choose-us.ejs`
  2. `public/css/components/home-why-choose-us.css`
- **Langkah Kerja:**
  1. Baca `views/partials/home/why-choose-us.ejs` (L1-52) dan `public/css/components/home-why-choose-us.css` (L1-430) serta cek definisi token di `public/css/tokens.css`.
  2. Pada `views/partials/home/why-choose-us.ejs` L15, ubah `<div class="wcu-kicker" tabindex="0" role="status" aria-label="<%= whyChooseUs.chipLabel %>">` menjadi elemen statis non-interaktif `<div class="wcu-kicker">` sambil mempertahankan kondisional `whyChooseUs.chipLabel`, pilihan 3 ikon SVG `whyChooseUs.chipIcon` (`leaf`, `sparkle`, default `tree`), dan seluruh variabel CMS lainnya.
  3. Pada `public/css/components/home-why-choose-us.css`:
     - Ubah `.sec-why-us .wcu-title .wcu-accent` dari `var(--color-leaf)` ke `var(--color-primary)` (**5.69:1** di atas `--bg-base`).
     - Sederhanakan `.sec-why-us .wcu-kicker` dan `.sec-why-us .wcu-kicker-icon` menjadi label inline datar non-interaktif (hapus `background`, `border`, `border-radius`, `padding`, `box-shadow`, `cursor: pointer`, `user-select: none`, aturan `:hover`, `:active`, `:focus-visible`, dan `@keyframes wcuTreeBreeze`).
     - Naikkan ukuran font `.sec-why-us .wcu-art-label`, `.sec-why-us .wcu-float-eyebrow`, dan `.sec-why-us .wcu-float-desc` ke `var(--font-size-label-sm)` (`11px`) dengan `line-height: var(--line-height-label-sm)`, serta pastikan `.wcu-float-card` memakai `max-width: min(220px, calc(100% - 30px))` agar bebas luapan/tabrakan di desktop maupun `320px-375px` (mobile `<= 860px` tetap menyembunyikan `.wcu-float-card` & `.wcu-art-label`).
     - Bersihkan selektor usang (`.wcu-tree-svg`, `.wcu-kicker-icon`) pada blok `@media (prefers-reduced-motion: reduce)` bila tidak lagi memiliki animasi/transisi.
  4. Jalankan perintah verifikasi deterministik dan pastikan 0 error lint serta uji WCU lulus.
- **Kontrak Data Eksplisit:**
  - DOM `.wcu-kicker`: tidak memiliki atribut `tabindex`, `role="status"`, maupun `aria-label`; tetap menampilkan `.wcu-kicker-icon` (`aria-hidden="true"`) dan `.wcu-kicker-text` (`<%= whyChooseUs.chipLabel %>`).
  - CSS `.sec-why-us .wcu-title .wcu-accent`: `color: var(--color-primary);` (kontras **5.69:1** di atas `--bg-base`, `>= 4.5:1`).
  - CSS `.sec-why-us .wcu-kicker`: `display: inline-flex; align-items: center; gap: 8px; margin-bottom: 16px; color: var(--color-primary-dark); font-size: var(--font-size-body-sm); font-weight: var(--font-weight-semibold); line-height: 1.4;` (tanpa `cursor: pointer`, tanpa background/border/shadow nested card).
  - CSS `.sec-why-us .wcu-kicker-icon`: `display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; color: var(--color-primary); flex-shrink: 0;` (tanpa box putih/shadow/hover transform).
  - CSS Tipografi Mikro: `.wcu-art-label`, `.wcu-float-eyebrow`, `.wcu-float-desc` -> `font-size: var(--font-size-label-sm);` (`11px`), `line-height: var(--line-height-label-sm);`.
  - CSS `.wcu-float-card`: `max-width: min(220px, calc(100% - 30px));`; pada `@media (max-width: 860px)` tetap `display: none;`.
- **Referensi Pola:** `public/css/components/home-why-choose-us.css` L22-43 (`.wcu-eyebrow`) dan `public/css/tokens.css` L52-58, L184-185 (`--color-primary`, `--font-size-label-sm`).
- **Batasan Negatif:** Dilarang menyentuh section homepage lain (Hero, Intro, Kategori, Sertifikasi, Brands, News); dilarang mengubah kolom DB, `services/homeService.js`, `services/homeContentService.js`, atau form CMS `views/admin/home-content/partials/tab-wcu.ejs` (pada Opsi 3a); dilarang menulis hex literal atau inline style.
- **Skill Relevan (2):** `implement-task`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `node scripts/lint-views.js views/partials/home/why-choose-us.ejs public/css/components/home-why-choose-us.css`
  - `node tests/test-wcu-dynamic-media.js`
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`

---

### T-495: Kamus i18n & Markup Kontrol Jeda Marquee Merek (`#merek`, WCAG 2.2.2) `[Tier: Hydrogen Medium]`
- **File Terdampak (3 file):**
  1. `locales/id.json`
  2. `locales/en.json`
  3. `views/partials/home/brands-marquee.ejs`
- **Langkah Kerja:**
  1. Baca blok `home.brands_*` di `locales/id.json` dan `locales/en.json`, serta `views/partials/home/brands-marquee.ejs` (L1-18).
  2. Tambahkan 4 key i18n simetris pada namespace `home` di `locales/id.json` dan `locales/en.json` sesuai Kontrak Data.
  3. Perbarui `views/partials/home/brands-marquee.ejs`:
     - Render `.brand-strip-header` secara konsisten di atas (dan di luar) `.brand-strip-wrapper` agar tombol kontrol tetap tersedia meski `brands.sectionTitle` kosong; bungkus `<h2 class="brand-strip-title">` tetap di dalam guard `<% if (brands.sectionTitle) { %>`.
     - Tambahkan tombol `<button type="button" id="brandMarqueeToggle" class="brand-strip-toggle">` lengkap dengan atribut ARIA, atribut `data-*` dwibahasa ter-escape, 2 ikon SVG kecil (`aria-hidden="true"`, class `.brand-strip-icon-pause` & `.brand-strip-icon-play`), dan `<span class="brand-strip-toggle-label">`.
     - Tambahkan `id="brandStripMarquee"` pada `<div class="brand-strip-marquee">` sebagai target `aria-controls`.
  4. Jalankan verifikasi i18n & lint views.
- **Kontrak Data Eksplisit:**
  - Key i18n `locales/id.json` (`home.*`):
    - `"brands_marquee_pause": "Jeda"`
    - `"brands_marquee_play": "Putar"`
    - `"brands_marquee_pause_aria": "Jeda animasi daftar merek"`
    - `"brands_marquee_play_aria": "Lanjutkan animasi daftar merek"`
  - Key i18n `locales/en.json` (`home.*`):
    - `"brands_marquee_pause": "Pause"`
    - `"brands_marquee_play": "Play"`
    - `"brands_marquee_pause_aria": "Pause brand logos marquee"`
    - `"brands_marquee_play_aria": "Resume brand logos marquee"`
  - Atribut tombol `#brandMarqueeToggle`:
    - `type="button"`, `id="brandMarqueeToggle"`, `class="brand-strip-toggle"`, `aria-pressed="false"`, `aria-controls="brandStripMarquee"`, `aria-label="<%= t('home.brands_marquee_pause_aria') %>"`, `data-label-pause="<%= t('home.brands_marquee_pause') %>"`, `data-label-play="<%= t('home.brands_marquee_play') %>"`, `data-aria-pause="<%= t('home.brands_marquee_pause_aria') %>"`, `data-aria-play="<%= t('home.brands_marquee_play_aria') %>"`.
  - Posisi DOM: anak dari `.brand-strip-header`, saudara sebelum `.brand-strip-wrapper` (bukan turunan `.brand-strip-wrapper`).
- **Referensi Pola:** `views/public/news-detail.ejs` L112 (tombol `<button type="button">` dengan atribut `data-*` i18n ter-escape + SVG `aria-hidden="true"` bebas inline handler/style).
- **Batasan Negatif:** Dilarang mengubah `brand-strip-track.ejs`, `brand-strip-item.ejs`, `brand-preview-modal.ejs`, `public/js/home.js`, atau file CSS pada task ini; dilarang menambah komentar HTML, inline style, atau inline `onclick`; dilarang mengubah key i18n eksisting.
- **Skill Relevan (2):** `implement-task`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `npm run lint:i18n`
  - `node scripts/lint-views.js views/partials/home/brands-marquee.ejs`
  - `node tests/test-t281-brands-views-refactor-qa.js`
  - `npm run lint:views`

---

### T-496: Styling & Logika Jeda Manual Persisten Marquee Merek (`#merek`) `[Tier: Argon Medium]`
- **File Terdampak (2 file):**
  1. `public/css/components/home-cert-brands.css`
  2. `public/js/home.js`
- **Langkah Kerja:**
  1. Baca `public/css/components/home-cert-brands.css` (L111-288) dan `public/js/home.js` (L213-302).
  2. Pada `public/css/components/home-cert-brands.css`:
     - Perbarui `.brand-strip-header` agar menata judul dan tombol `.brand-strip-toggle` secara responsif (sejajar rapi di desktop dengan tombol di kanan, merapat/wrap bersih di mobile `<= 640px` tanpa horizontal overflow).
     - Tambahkan gaya `.brand-strip-toggle` berbasis token murni: `min-width: 44px; min-height: 44px;`, kontras teks & border memenuhi WCAG AA (`>= 4.5:1` teks, `>= 3:1` non-teks), `:hover` dibungkus `@media (hover: hover)`, state `[aria-pressed="true"]`, dan `:focus-visible`.
     - Atur visibilitas ikon: default `.brand-strip-icon-play { display: none; }`, saat `.brand-strip-toggle[aria-pressed="true"]` maka `.brand-strip-icon-pause { display: none; }` dan `.brand-strip-icon-play { display: block; }`.
     - Tambahkan aturan jeda manual: `.brand-strip-wrapper.is-paused .brand-strip-track { animation-play-state: paused; }`.
     - Pada blok `@media (prefers-reduced-motion: reduce)`, tambahkan `.brand-strip-toggle { display: none; }`.
  3. Pada `public/js/home.js`:
     - Tambahkan fungsi `setBrandMarqueePaused(toggleBtn, wrapper, isPaused)` dan `initBrandMarqueeControls()` (masing-masing `<= 25` baris, `max-depth <= 2`, `complexity <= 8`; pastikan total baris efektif `public/js/home.js` tetap `<= 300` agar lulus ESLint `max-lines`).
     - Saat tombol `#brandMarqueeToggle` diklik, toggle state `isPaused`, perbarui `wrapper.classList.toggle('is-paused', isPaused)`, `toggleBtn.setAttribute('aria-pressed', String(isPaused))`, `toggleBtn.setAttribute('aria-label', ...)`, dan `textContent` pada `.brand-strip-toggle-label`.
     - Pastikan `closeBrandPreview(state)` tetap hanya melepas fokus (`blurFocusedWithin`) tanpa menghapus class `.is-paused`, sehingga jeda manual tetap persisten saat modal dibuka dan ditutup.
     - Panggil `initBrandMarqueeControls()` di dalam `initHomePage()`.
  4. Jalankan verifikasi lint JS, lint CSS, dan uji regresi marquee eksisting.
- **Kontrak Data Eksplisit:**
  - CSS Class State: `.brand-strip-wrapper.is-paused .brand-strip-track { animation-play-state: paused; }`.
  - CSS `.brand-strip-toggle`: `min-width: 44px; min-height: 44px; padding: 10px 16px; border-radius: var(--r-pill); background: var(--bg-base); color: var(--color-primary-dark); border: 1px solid var(--color-primary); font-family: var(--font); font-size: var(--font-size-body-sm); font-weight: var(--font-weight-semibold); cursor: pointer;` (kontras teks **8.62:1**, border di atas `--bg-soft-green` **5.22:1**).
  - CSS `.brand-strip-toggle[aria-pressed="true"]`: `background: var(--color-primary); color: var(--color-on-primary); border-color: var(--color-primary);` (kontras **5.69:1**).
  - CSS `.brand-strip-toggle:focus-visible`: `outline: 2px solid var(--color-primary-dark); outline-offset: 2px; box-shadow: var(--focus-ring);`.
  - JS Guard: bila `window.matchMedia('(prefers-reduced-motion: reduce)').matches` aktif, tombol tidak mengubah state animasi (CSS menyembunyikannya).
- **Referensi Pola:** `public/js/home.js` L222-271 (`blurFocusedWithin` & `initBrandPreviewModal`) dan `public/css/components/home-cert-brands.css` L245-287 (`@media (hover: hover)` & `@media (prefers-reduced-motion: reduce)`).
- **Batasan Negatif:** Dilarang mengubah blok `.sec-evidence`/`.cert-*` di `home-cert-brands.css`; dilarang mengubah dimensi logo marquee (`clamp(...)` & `--brand-gap`); dilarang mengubah `initHeroYouTube`, `initHeroSlider`, atau `initNewsFallbackImages` di `home.js`; dilarang melampaui batas ESLint `max-lines: 300` pada `public/js/home.js`.
- **Skill Relevan (2):** `implement-task`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node scripts/lint-views.js public/css/components/home-cert-brands.css`
  - `node tests/test-t188-brand-strip-marquee.js`
  - `node tests/test-brand-marquee-scaling.js`
  - `npm run lint:views`

---

### T-497: Perbaikan Kontras & State Fokus Kartu Global CTA (`#global-cta`) `[Tier: Hydrogen Medium]`
- **File Terdampak (1 file):**
  1. `public/css/components/cta-reveal.css`
- **Langkah Kerja:**
  1. Baca `public/css/components/cta-reveal.css` (L1-186) dan cocokkan token di `public/css/tokens.css`.
  2. Pada `.cta-card` (L36-50), ganti latar putih semi-transparan dengan permukaan scrim gelap berbasis `--surface-dark-deep` (dengan fallback `var(--surface-dark-surface)`) dan border terang terkalibrasi, tanpa mengubah `--trans-cta-gradient` pada `.sec-cta`.
  3. Perkuat `.cta-card-sub` (L66-71) ke `color: var(--text-on-dark);` agar mencapai rasio kontras `>= 5.89:1` di atas titik paling terang gradien.
  4. Bungkus blok `.cta-card:hover` (L52-57 dan L81-92) di dalam `@media (hover: hover)` agar perangkat sentuh bebas *sticky hover*.
  5. Tambahkan state `.cta-card:focus-visible` dengan permukaan `var(--color-surface-container-lowest)`, teks judul `var(--surface-dark-deep)` (17.25:1), subjudul `var(--text-variant)` (9.30:1), panah `var(--primary)` (5.69:1), serta `outline: 3px solid var(--color-text-inverse); outline-offset: 3px;`.
  6. Pastikan target sentuh `.cta-card` tetap `>= 48px` di semua breakpoint (`320px-1440px`) dan jalankan verifikasi lint.
- **Kontrak Data Eksplisit:**
  - `.cta-card` default:
    - `background: var(--surface-dark-surface);`
    - `background: color-mix(in srgb, var(--surface-dark-deep) 42%, transparent);`
    - `border: 1px solid color-mix(in srgb, var(--color-text-inverse) 32%, transparent);`
  - `.cta-card-title` default: `color: var(--color-text-inverse);` (rasio kontras terverifikasi: **7.26:1** di stop 100%, **9.35:1** di stop 60%, **11.90:1** di stop 0%).
  - `.cta-card-sub` default: `color: var(--text-on-dark);` (rasio kontras terverifikasi: **5.89:1** di stop 100%, **7.58:1** di stop 60%, **9.65:1** di stop 0%).
  - `.cta-card:focus-visible` & `@media (hover: hover) { .cta-card:hover }`: latar `var(--color-surface-container-lowest)`, judul `var(--surface-dark-deep)` (**17.25:1**), subjudul `var(--text-variant)` (**9.30:1**), panah `var(--primary)` (**5.69:1**); khusus `:focus-visible` wajib menyertakan `outline: 3px solid var(--color-text-inverse); outline-offset: 3px;`.
- **Referensi Pola:** `public/css/components/cta-reveal.css` L81-92 (pasangan warna hover kontras tinggi) dan `public/css/tokens.css` L78-80, L260 (`--surface-dark-deep`, `--surface-dark-surface`, `--text-on-dark`).
- **Batasan Negatif:** Dilarang mengubah `--trans-cta-gradient` di `public/css/tokens.css` (pada Opsi 2a); dilarang mengubah `views/partials/cta-global.ejs`, `views/partials/footer.ejs`, atau blok `.reveal` di `cta-reveal.css`; dilarang menulis hex literal.
- **Skill Relevan (2):** `implement-task`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `node scripts/lint-views.js public/css/components/cta-reveal.css`
  - `node tests/test-rebrand-zero-blue.js`
  - `npm run lint:views`
  - `npm run lint`

---

### T-498: Pembatasan Lebar Baca Optimal (`~72ch`) pada Detail Berita (`.nwd-prose`) `[Tier: Hydrogen Medium]`
- **File Terdampak (1 file):**
  1. `public/css/components/news-detail.css`
- **Langkah Kerja:**
  1. Baca `public/css/components/news-detail.css` (L143-248).
  2. Tambahkan `max-width: 72ch;` langsung pada `.nwd-prose` (Keputusan `5a`) sehingga panjang baris teks optimal di layar desktop sambil tetap rata kiri selaras dengan `.nwd-article-col`.
  3. Verifikasi & perkuat responsivitas elemen anak `.nwd-prose` pada layar sempit (`320px-375px`): pastikan `img` tetap `max-width: 100%; height: auto;`, `pre` tetap `overflow-x: auto;`, `blockquote` tetap proporsional (`padding-right: 16px` agar tidak menempel ke tepi kanan), dan `table` aman terhadap horizontal overflow (`display: block; max-width: 100%; overflow-x: auto;` dengan sel tabel tidak memotong konten).
  4. Jalankan verifikasi lint dan uji regresi detail berita.
- **Kontrak Data Eksplisit:**
  - `.nwd-prose`: `max-width: 72ch;` (selaras kiri dengan `.nwd-article-col`, tidak mengubah `font-size: 1.0625rem` atau `line-height: 1.8`).
  - `.nwd-prose blockquote`: `padding: 8px 16px 8px 20px;` (menjaga jarak teks kanan saat menyempit di `72ch`/mobile).
  - `.nwd-prose table`: `display: block; width: 100%; max-width: 100%; overflow-x: auto; border-collapse: collapse;` (mencegah tabel lebar memecah viewport `320px-375px`).
  - `.nwd-prose img`, `.nwd-prose pre`: tetap responsif di dalam kontainer tanpa overflow.
- **Referensi Pola:** `public/css/components/news-detail.css` L174-232 (aturan `.nwd-prose img` dan `.nwd-prose pre`).
- **Batasan Negatif:** Dilarang mengubah `views/public/news-detail.ejs`, `public/js/news-detail.js`, `.nwd-article-col` (`840px`), `.nwd-hero-media`, `.nwd-share-*`, `.nwd-related-*`, maupun aturan toast `.nwd-swal-*`; dilarang menulis hex literal.
- **Skill Relevan (2):** `implement-task`, `antislop-layoutmobile`.
- **Verifikasi Deterministik:**
  - `node scripts/lint-views.js public/css/components/news-detail.css`
  - `node tests/test-t320-t321-news-regression.js`
  - `npm run lint:views`
  - `npm run lint`

---

### T-499: Uji Regresi End-to-End & Audit Aksesibilitas Multi-Viewport (Playwright + Kontras + Lint) `[Tier: Argon Medium]`
- **File Terdampak (1 file baru):**
  1. `tests/test-t494-t499-wcu-cta-brands-prose-qa.js`
- **Langkah Kerja:**
  1. Baca pola Playwright & pengukuran computed style pada `tests/test-homepage-hero-cta-merek-qa.js` dan `tests/test-t327-footer-news-alert-regression.js`.
  2. Tulis skrip uji deterministik `tests/test-t494-t499-wcu-cta-brands-prose-qa.js` (mematuhi aturan ESLint repo) yang memeriksa seluruh viewport `320px`, `375px`, `768px`, dan `1440px` pada bahasa ID & EN dengan 0 console error, 0 pageerror, dan 0 horizontal overflow (`scrollWidth <= innerWidth`):
     - **Homepage (`/`, `/?lang=en`):**
       - `#why-us`: hitung rasio kontras aktual `span.wcu-accent` terhadap latar `.wcu-card` (`>= 4.5:1`), pastikan `.wcu-kicker` tidak memiliki `tabindex`, `role="status"`, atau `cursor === 'pointer'`, verifikasi `font-size` `.wcu-art-label` & `.wcu-float-eyebrow >= 11px` pada desktop `1440px`, dan pastikan `.wcu-float-card` tidak meluap/menabrak pada `320px-375px` (tersembunyi di `<= 860px`) maupun `1440px` (di dalam bounding box `.wcu-artbox`).
       - `#merek`: verifikasi `#brandMarqueeToggle` berada di luar `.brand-strip-wrapper`, bounding box `>= 44x44px`, label ID (`Jeda`/`Putar`) & EN (`Pause`/`Play`) simetris, klik menjeda animasi (`animationPlayState === 'paused'`, `aria-pressed="true"`), membuka lalu menutup `#brandPreviewModal` tetap mempertahankan status jeda manual, klik ulang melanjutkan animasi (`running`), dan pada emulasi `reducedMotion: 'reduce'` marquee statis serta tombol tersembunyi.
       - `#global-cta`: verifikasi kontras `.cta-card-title` dan `.cta-card-sub` terhadap warna latar aktual kartu `>= 4.5:1` pada state default, hover, dan `:focus-visible`.
     - **Detail Berita (`/news/:slug`, ID & EN):** ambil slug artikel aktif pertama dari `/news`, verifikasi lebar terkomputasi `.nwd-prose` pada `1440px` terbatas `~72ch` (lebih sempit dari `.nwd-article-col` 840px dan `<= 720px`), 0 horizontal overflow di `320px-1440px`, serta `img`, `blockquote`, `pre`, dan `table` tidak meluap.
     - **Halaman Publik Tambahan Pemakai `#global-cta` (`/about` atau `/products`, ID & EN):** verifikasi `#global-cta` tampil konsisten dengan kontras `>= 4.5:1` dan 0 horizontal overflow.
  3. Jalankan skrip QA baru bersama seluruh uji regresi terkait dan 3 gerbang lint CI.
- **Kontrak Data Eksplisit (Ambang Kelulusan Assertion):**
  - Kontras `span.wcu-accent`: `>= 4.5`
  - Kontras `#global-cta .cta-card-title` & `.cta-card-sub` (default, hover, focus-visible): `>= 4.5`
  - Ukuran tap target `#brandMarqueeToggle`: `width >= 44 && height >= 44`
  - Ukuran font `.wcu-art-label` & `.wcu-float-eyebrow` (desktop): `>= 11` (px)
  - Overflow horizontal di semua viewport (`320`, `375`, `768`, `1440`): `document.documentElement.scrollWidth <= window.innerWidth`
  - Console errors & uncaught pageerrors: `0`
- **Referensi Pola:** `tests/test-homepage-hero-cta-merek-qa.js` dan `tests/test-t327-footer-news-alert-regression.js`.
- **Batasan Negatif:** Dilarang memodifikasi berkas kode produksi (`views/`, `public/`, `controllers/`, `services/`, `locales/`) atau data DB pada task ini; dilarang melemahkan atau men-skip assertion jika ditemukan kegagalan.
- **Skill Relevan (2):** `implement-task`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `node tests/test-t494-t499-wcu-cta-brands-prose-qa.js` (dengan server lokal aktif)
  - `node tests/test-wcu-dynamic-media.js`
  - `node tests/test-t188-brand-strip-marquee.js`
  - `node tests/test-brand-marquee-scaling.js`
  - `node tests/test-t320-t321-news-regression.js`
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`

---

## 5. Dampak Ukuran Modul

Evaluasi ukuran aktual seluruh berkas dokumen terdampak terhadap batas keras `AGENTS.md` (maks ~8 KB per file modul, maks 60 baris untuk `.agents/INDEX.md`):

| Berkas Dokumen | Ukuran Saat Ini | Baris Saat Ini | Proyeksi Pasca-Merge | Status & Rekomendasi |
| :--- | :--- | :--- | :--- | :--- |
| `.agents/INDEX.md` | 9,840 B | **53 / 60 baris** | **54 / 60 baris** (tambah baris `Public Home Brands`) | AMAN (`<= 60` baris) |
| `.agents/prd/public-home-sections.md` | 7,092 B (6.93 KB) | 62 | ~7.6 KB | MENDEKATI BATAS: timpa seksi WCU di tempat dan tulis `FR-32` ringkas agar tetap `< 8 KB` |
| `.agents/tech/public-home-sections.md` | **8,587 B (8.39 KB)** | 44 | **~6.8 KB** (setelah split `tech/public-home-brands.md`) | TERATASI (Keputusan `6a`): sub-modul baru `.agents/tech/public-home-brands.md` (~2.3 KB) menjaga kedua berkas `< 8 KB` |
| `.agents/prd/contact-footer.md` | 7,156 B (6.99 KB) | 67 | ~7.5 KB | AMAN (`< 8 KB`) |
| `.agents/tech/contact-footer.md` | 6,465 B (6.31 KB) | 70 | ~6.9 KB | AMAN (`< 8 KB`) |
| `.agents/prd/news-detail.md` | 3,991 B (3.90 KB) | 41 | ~4.1 KB | AMAN (`< 8 KB`) |
| `.agents/tech/news-detail.md` | 5,887 B (5.75 KB) | 50 | ~6.1 KB | AMAN (`< 8 KB`) |

---

## 6. Rencana CLOSE (Setelah `T-494` s/d `T-499` Seluruhnya `[DONE]`)

1. Jalankan gerbang kualitas penuh (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, serta seluruh uji regresi WCU, Brands Marquee, News Detail, dan Playwright `tests/test-t494-t499-wcu-cta-brands-prose-qa.js`).
2. Hapus seluruh penanda `[PENDING T-494..T-499]` pada modul spek terkait.
3. Perbarui tanggal verifikasi (`Terakhir diverifikasi: <YYYY-MM-DD>`) pada:
   - `.agents/prd/public-home-sections.md`
   - `.agents/tech/public-home-sections.md`
   - `.agents/tech/public-home-brands.md`
   - `.agents/prd/contact-footer.md`
   - `.agents/tech/contact-footer.md`
   - `.agents/prd/news-detail.md`
   - `.agents/tech/news-detail.md`
   - `.agents/INDEX.md` (kolom `Verifikasi` untuk baris `Public Home Sections`, `Public Home Brands`, `Contact, Footer & WA`, dan `News Detail`)
4. Pindahkan berkas proposal `changes/2026-12-04_wcu-cta-brands-prose-polish.md` ke `.agents/archive/`.
5. Pindahkan entri selesai `T-494` s/d `T-499` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md` dan perbarui ringkasan jumlah task selesai & nomor task berikutnya (`T-500`).
6. Tambahkan 1 baris entri di `.agents/CHANGELOG.md`:
   `| 2026-12-04 | Perbaikan kontras WCAG AA WCU & Global CTA, kontrol jeda marquee merek, penyederhanaan kicker WCU, tipografi mikro >=11px, dan batas lebar baca 72ch detail berita | T-494..T-499 |`
