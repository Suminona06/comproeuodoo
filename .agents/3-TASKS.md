# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 0 Task Open | 6 Task Done (`T-494` s/d `T-499`, menunggu Close)
- **Total Task Selesai Terarsip:** 493 Task (T-01 s/d T-493)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-500**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

> Proposal Acuan: `changes/2026-12-04_wcu-cta-brands-prose-polish.md` (Keputusan Terkunci: **1a, 2a `--color-primary`, 3a, 4a, 5a, 6a**)

### [DONE] T-494: Perbaikan Kontras, Tipografi Mikro & Penyederhanaan Kicker Why Choose Us (`#why-us`) `[Tier: Argon Medium]`
- **File Terdampak (2 file):**
  1. `views/partials/home/why-choose-us.ejs`
  2. `public/css/components/home-why-choose-us.css`
- **Langkah Kerja:**
  1. Baca `views/partials/home/why-choose-us.ejs` (L1-52), `public/css/components/home-why-choose-us.css` (L1-430), dan `public/css/tokens.css` (L52-58, L184-185).
  2. Pada `views/partials/home/why-choose-us.ejs` L15, ubah `<div class="wcu-kicker" tabindex="0" role="status" aria-label="<%= whyChooseUs.chipLabel %>">` menjadi `<div class="wcu-kicker">` non-interaktif sambil mempertahankan kondisional `whyChooseUs.chipLabel`, 3 ikon SVG `whyChooseUs.chipIcon` (`leaf`, `sparkle`, default `tree`), dan seluruh variabel CMS.
  3. Pada `public/css/components/home-why-choose-us.css`:
     - Ubah `.sec-why-us .wcu-title .wcu-accent` dari `var(--color-leaf)` ke `var(--color-primary)` (**5.69:1** di atas `--bg-base`).
     - Sederhanakan `.sec-why-us .wcu-kicker` dan `.sec-why-us .wcu-kicker-icon` menjadi label inline datar non-interaktif (hapus background, border, border-radius, padding, box-shadow, `cursor: pointer`, `user-select: none`, `:hover`, `:active`, `:focus-visible`, dan `@keyframes wcuTreeBreeze`).
     - Naikkan ukuran font `.sec-why-us .wcu-art-label`, `.sec-why-us .wcu-float-eyebrow`, dan `.sec-why-us .wcu-float-desc` ke `var(--font-size-label-sm)` (`11px`) dengan `line-height: var(--line-height-label-sm)`, serta atur `.wcu-float-card` `max-width: min(220px, calc(100% - 30px))` (mobile `<= 860px` tetap `display: none`).
     - Bersihkan selektor usang (`.wcu-tree-svg`, `.wcu-kicker-icon`) di `@media (prefers-reduced-motion: reduce)`.
  4. Jalankan perintah verifikasi deterministik dan pastikan 0 error lint serta uji WCU lulus.
- **Kontrak Data Eksplisit:**
  - DOM `.wcu-kicker`: tanpa `tabindex`, tanpa `role="status"`, tanpa `aria-label` duplikat; tetap merender `.wcu-kicker-icon` (`aria-hidden="true"`) dan `.wcu-kicker-text`.
  - CSS `.sec-why-us .wcu-title .wcu-accent`: `color: var(--color-primary);` (**5.69:1** di atas `--bg-base`).
  - CSS `.sec-why-us .wcu-kicker`: `display: inline-flex; align-items: center; gap: 8px; margin-bottom: 16px; color: var(--color-primary-dark); font-size: var(--font-size-body-sm); font-weight: var(--font-weight-semibold); line-height: 1.4;`.
  - CSS `.sec-why-us .wcu-kicker-icon`: `display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; color: var(--color-primary); flex-shrink: 0;`.
  - CSS Tipografi Mikro: `.wcu-art-label`, `.wcu-float-eyebrow`, `.wcu-float-desc` -> `font-size: var(--font-size-label-sm); line-height: var(--line-height-label-sm);`.
  - CSS `.wcu-float-card`: `max-width: min(220px, calc(100% - 30px));`; `@media (max-width: 860px)` tetap `display: none;`.
- **Referensi Pola:** `public/css/components/home-why-choose-us.css` L22-43 (`.wcu-eyebrow`) dan `public/css/tokens.css` L52-58, L184-185.
- **Batasan Negatif:** Dilarang menyentuh section homepage lain (Hero, Intro, Kategori, Sertifikasi, Brands, News); dilarang mengubah kolom DB, `services/homeService.js`, `services/homeContentService.js`, atau `views/admin/home-content/partials/tab-wcu.ejs`; dilarang menulis hex literal atau inline style.
- **Skill Relevan:** `implement-task`, `antislop-human`
- **Verifikasi Deterministik:**
  - `node scripts/lint-views.js views/partials/home/why-choose-us.ejs public/css/components/home-why-choose-us.css`
  - `node tests/test-wcu-dynamic-media.js`
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`

---

### [DONE] T-495: Kamus i18n & Markup Kontrol Jeda Marquee Merek (`#merek`, WCAG 2.2.2) `[Tier: Hydrogen Medium]`
- **File Terdampak (3 file):**
  1. `locales/id.json`
  2. `locales/en.json`
  3. `views/partials/home/brands-marquee.ejs`
- **Langkah Kerja:**
  1. Baca blok `home.brands_*` di `locales/id.json` & `locales/en.json`, serta `views/partials/home/brands-marquee.ejs` (L1-18).
  2. Tambahkan 4 key i18n simetris pada namespace `home` di `locales/id.json` dan `locales/en.json`.
  3. Perbarui `views/partials/home/brands-marquee.ejs`: render `.brand-strip-header` secara konsisten di atas dan di luar `.brand-strip-wrapper` (dengan `<h2 class="brand-strip-title">` tetap kondisional `brands.sectionTitle`), tambahkan `<button type="button" id="brandMarqueeToggle" class="brand-strip-toggle">` beserta atribut ARIA, `data-*` i18n ter-escape, 2 SVG `aria-hidden="true"` (`.brand-strip-icon-pause`, `.brand-strip-icon-play`), `<span class="brand-strip-toggle-label">`, dan tambahkan `id="brandStripMarquee"` pada `.brand-strip-marquee`.
  4. Jalankan verifikasi i18n, lint views, dan tes refactor brands.
- **Kontrak Data Eksplisit:**
  - `locales/id.json` (`home.*`): `"brands_marquee_pause": "Jeda"`, `"brands_marquee_play": "Putar"`, `"brands_marquee_pause_aria": "Jeda animasi daftar merek"`, `"brands_marquee_play_aria": "Lanjutkan animasi daftar merek"`.
  - `locales/en.json` (`home.*`): `"brands_marquee_pause": "Pause"`, `"brands_marquee_play": "Play"`, `"brands_marquee_pause_aria": "Pause brand logos marquee"`, `"brands_marquee_play_aria": "Resume brand logos marquee"`.
  - Tombol `#brandMarqueeToggle`: `type="button"`, `id="brandMarqueeToggle"`, `class="brand-strip-toggle"`, `aria-pressed="false"`, `aria-controls="brandStripMarquee"`, `aria-label="<%= t('home.brands_marquee_pause_aria') %>"`, `data-label-pause="<%= t('home.brands_marquee_pause') %>"`, `data-label-play="<%= t('home.brands_marquee_play') %>"`, `data-aria-pause="<%= t('home.brands_marquee_pause_aria') %>"`, `data-aria-play="<%= t('home.brands_marquee_play_aria') %>"`.
  - Posisi DOM: di dalam `.brand-strip-header`, di luar `.brand-strip-wrapper`.
- **Referensi Pola:** `views/public/news-detail.ejs` L112 (tombol aksesibel dengan `data-*` i18n ter-escape + SVG `aria-hidden="true"`).
- **Batasan Negatif:** Dilarang mengubah `brand-strip-track.ejs`, `brand-strip-item.ejs`, `brand-preview-modal.ejs`, `public/js/home.js`, atau CSS; dilarang menambah komentar HTML, inline style, atau inline handler; dilarang mengubah key i18n eksisting.
- **Skill Relevan:** `implement-task`, `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint:i18n`
  - `node scripts/lint-views.js views/partials/home/brands-marquee.ejs`
  - `node tests/test-t281-brands-views-refactor-qa.js`
  - `npm run lint:views`

---

### [DONE] T-496: Styling & Logika Jeda Manual Persisten Marquee Merek (`#merek`) `[Tier: Argon Medium]`
- **File Terdampak (2 file):**
  1. `public/css/components/home-cert-brands.css`
  2. `public/js/home.js`
- **Langkah Kerja:**
  1. Baca `public/css/components/home-cert-brands.css` (L111-288) dan `public/js/home.js` (L213-302).
  2. Pada `public/css/components/home-cert-brands.css`:
     - Perbarui `.brand-strip-header` agar menata judul dan `.brand-strip-toggle` secara responsif (sejajar kanan di desktop, wrap rapi di mobile `<= 640px` tanpa overflow).
     - Tambahkan gaya `.brand-strip-toggle` (`min-width: 44px; min-height: 44px;`, kontras teks `>= 4.5:1` & border `>= 3:1`, `:hover` di `@media (hover: hover)`, `[aria-pressed="true"]`, `:focus-visible`, dan toggle ikon `.brand-strip-icon-pause` / `.brand-strip-icon-play` via `[aria-pressed="true"]`).
     - Tambahkan `.brand-strip-wrapper.is-paused .brand-strip-track { animation-play-state: paused; }` dan sembunyikan `.brand-strip-toggle { display: none; }` di `@media (prefers-reduced-motion: reduce)`.
  3. Pada `public/js/home.js`:
     - Tambahkan `setBrandMarqueePaused(toggleBtn, wrapper, isPaused)` dan `initBrandMarqueeControls()` (masing-masing `<= 25` baris, `max-depth <= 2`, `complexity <= 8`; total baris efektif `public/js/home.js <= 300`).
     - Klik `#brandMarqueeToggle` men-toggle `.is-paused` pada `.brand-strip-wrapper`, memperbarui `aria-pressed`, `aria-label`, dan `textContent` `.brand-strip-toggle-label` dari atribut `data-*`, dengan guard `matchMedia('(prefers-reduced-motion: reduce)').matches`.
     - Pertahankan `closeBrandPreview(state)` hanya melepas fokus tanpa menghapus `.is-paused` sehingga jeda manual tetap persisten saat modal dibuka/ditutup; panggil `initBrandMarqueeControls()` di `initHomePage()`.
  4. Jalankan verifikasi lint dan uji regresi marquee.
- **Kontrak Data Eksplisit:**
  - `.brand-strip-wrapper.is-paused .brand-strip-track { animation-play-state: paused; }`.
  - `.brand-strip-toggle`: `min-width: 44px; min-height: 44px; padding: 10px 16px; border-radius: var(--r-pill); background: var(--bg-base); color: var(--color-primary-dark); border: 1px solid var(--color-primary); font-family: var(--font); font-size: var(--font-size-body-sm); font-weight: var(--font-weight-semibold); cursor: pointer;` (teks **8.62:1**, border **5.22:1**).
  - `.brand-strip-toggle[aria-pressed="true"]`: `background: var(--color-primary); color: var(--color-on-primary); border-color: var(--color-primary);` (**5.69:1**).
  - `.brand-strip-toggle:focus-visible`: `outline: 2px solid var(--color-primary-dark); outline-offset: 2px; box-shadow: var(--focus-ring);`.
- **Referensi Pola:** `public/js/home.js` L222-271 (`blurFocusedWithin`, `initBrandPreviewModal`) dan `public/css/components/home-cert-brands.css` L245-287.
- **Batasan Negatif:** Dilarang mengubah `.sec-evidence`/`.cert-*`, dimensi logo marquee (`clamp(...)` & `--brand-gap`), maupun `initHeroYouTube`/`initHeroSlider`/`initNewsFallbackImages`; dilarang melewati batas ESLint `max-lines: 300` pada `public/js/home.js`.
- **Skill Relevan:** `implement-task`, `antislop-human`
- **Verifikasi Deterministik:**
  - `npm run lint`
  - `node scripts/lint-views.js public/css/components/home-cert-brands.css`
  - `node tests/test-t188-brand-strip-marquee.js`
  - `node tests/test-brand-marquee-scaling.js`
  - `npm run lint:views`

---

### [DONE] T-497: Perbaikan Kontras & State Fokus Kartu Global CTA (`#global-cta`) `[Tier: Hydrogen Medium]`
- **File Terdampak (1 file):**
  1. `public/css/components/cta-reveal.css`
- **Langkah Kerja:**
  1. Baca `public/css/components/cta-reveal.css` (L1-186) dan cocokkan token di `public/css/tokens.css`.
  2. Ganti latar `.cta-card` (L36-50) menjadi scrim gelap berbasis `--surface-dark-deep` 42% (fallback `var(--surface-dark-surface)`) + border terang terkalibrasi tanpa mengubah `--trans-cta-gradient` pada `.sec-cta`.
  3. Ubah `.cta-card-sub` (L66-71) ke `color: var(--text-on-dark);`.
  4. Bungkus blok `.cta-card:hover` (L52-57, L81-92) di dalam `@media (hover: hover)` dan tambahkan state `.cta-card:focus-visible` lengkap (permukaan `var(--color-surface-container-lowest)`, judul `var(--surface-dark-deep)`, subjudul `var(--text-variant)`, panah `var(--primary)`, plus `outline: 3px solid var(--color-text-inverse); outline-offset: 3px;`).
  5. Jalankan verifikasi lint & zero-blue test.
- **Kontrak Data Eksplisit:**
  - `.cta-card` default: `background: var(--surface-dark-surface); background: color-mix(in srgb, var(--surface-dark-deep) 42%, transparent); border: 1px solid color-mix(in srgb, var(--color-text-inverse) 32%, transparent);`.
  - `.cta-card-title` default: `color: var(--color-text-inverse);` (**7.26:1** di stop 100%, **9.35:1** di stop 60%, **11.90:1** di stop 0%).
  - `.cta-card-sub` default: `color: var(--text-on-dark);` (**5.89:1** di stop 100%, **7.58:1** di stop 60%, **9.65:1** di stop 0%).
  - `.cta-card:focus-visible` & `@media (hover: hover) { .cta-card:hover }`: latar `var(--color-surface-container-lowest)`, judul `var(--surface-dark-deep)` (**17.25:1**), subjudul `var(--text-variant)` (**9.30:1**), panah `var(--primary)` (**5.69:1**); `:focus-visible` menyertakan `outline: 3px solid var(--color-text-inverse); outline-offset: 3px;`.
- **Referensi Pola:** `public/css/components/cta-reveal.css` L81-92 dan `public/css/tokens.css` L78-80, L260.
- **Batasan Negatif:** Dilarang mengubah `--trans-cta-gradient` di `public/css/tokens.css`; dilarang mengubah `views/partials/cta-global.ejs`, `views/partials/footer.ejs`, atau blok `.reveal`; dilarang menulis hex literal.
- **Skill Relevan:** `implement-task`, `antislop-human`
- **Verifikasi Deterministik:**
  - `node scripts/lint-views.js public/css/components/cta-reveal.css`
  - `node tests/test-rebrand-zero-blue.js`
  - `npm run lint:views`
  - `npm run lint`

---

### [DONE] T-498: Pembatasan Lebar Baca Optimal (`~72ch`) pada Detail Berita (`.nwd-prose`) `[Tier: Hydrogen Medium]`
- **File Terdampak (1 file):**
  1. `public/css/components/news-detail.css`
- **Langkah Kerja:**
  1. Baca `public/css/components/news-detail.css` (L143-248).
  2. Tambahkan `max-width: 680px;` (`~72` karakter baca efektif pada `1.0625rem` `Plus Jakarta Sans`, `< 840px`) langsung pada `.nwd-prose` (rata kiri selaras `.nwd-article-col`).
  3. Perkuat responsivitas elemen anak `.nwd-prose` untuk viewport `320px-375px`: `blockquote` `padding: 8px 16px 8px 20px;`, `table` `display: block; width: 100%; max-width: 100%; overflow-x: auto; border-collapse: collapse;`, serta pastikan `img` & `pre` tetap responsif tanpa overflow.
  4. Jalankan verifikasi lint dan uji regresi detail berita.
- **Kontrak Data Eksplisit:**
  - `.nwd-prose`: `max-width: 680px;` (mempertahankan `font-size: 1.0625rem`, `line-height: 1.8`).
  - `.nwd-prose blockquote`: `padding: 8px 16px 8px 20px;`.
  - `.nwd-prose table`: `display: block; width: 100%; max-width: 100%; overflow-x: auto; border-collapse: collapse;`.
- **Referensi Pola:** `public/css/components/news-detail.css` L174-232 (`.nwd-prose img`, `.nwd-prose pre`).
- **Batasan Negatif:** Dilarang mengubah `views/public/news-detail.ejs`, `public/js/news-detail.js`, `.nwd-article-col`, `.nwd-hero-media`, `.nwd-share-*`, `.nwd-related-*`, atau `.nwd-swal-*`; dilarang menulis hex literal.
- **Skill Relevan:** `implement-task`, `antislop-layoutmobile`
- **Verifikasi Deterministik:**
  - `node scripts/lint-views.js public/css/components/news-detail.css`
  - `node tests/test-t320-t321-news-regression.js`
  - `npm run lint:views`
  - `npm run lint`

---

### [DONE] T-499: Uji Regresi End-to-End & Audit Aksesibilitas Multi-Viewport (Playwright + Kontras + Lint) `[Tier: Argon Medium]`
- **File Terdampak (1 file baru):**
  1. `tests/test-t494-t499-wcu-cta-brands-prose-qa.js`
- **Langkah Kerja:**
  1. Baca pola Playwright & pengukuran computed style pada `tests/test-homepage-hero-cta-merek-qa.js` dan `tests/test-t327-footer-news-alert-regression.js`.
  2. Tulis skrip uji `tests/test-t494-t499-wcu-cta-brands-prose-qa.js` (lulus ESLint) yang memverifikasi viewport `320px`, `375px`, `768px`, `1440px` pada ID & EN (0 console error, 0 pageerror, 0 horizontal overflow):
     - Homepage (`/`, `/?lang=en`): kontras `span.wcu-accent >= 4.5:1`, `.wcu-kicker` tanpa `tabindex`/`role="status"`/`cursor: pointer`, `.wcu-art-label` & `.wcu-float-eyebrow >= 11px` di desktop, `.wcu-float-card` bebas luapan/tabrakan di `320px-375px` & `1440px`; tombol `#brandMarqueeToggle` di luar `.brand-strip-wrapper`, tap target `>= 44x44px`, label ID/EN simetris, jeda manual persisten saat `#brandPreviewModal` dibuka/ditutup, `prefers-reduced-motion: reduce`; kontras `#global-cta .cta-card-title` & `.cta-card-sub >= 4.5:1` di default, hover, dan `:focus-visible`.
     - Detail Berita (`/news/:slug`, ID & EN): lebar `.nwd-prose` pada `1440px` terbatas `~72ch` (`< 840px`), 0 horizontal overflow di `320px-1440px`, media/blockquote/code/table tetap utuh.
     - Halaman publik lain pemakai `#global-cta` (`/about` atau `/products`, ID & EN): render & kontras `#global-cta >= 4.5:1`, 0 overflow.
  3. Jalankan skrip QA baru, seluruh uji regresi terkait, serta 3 gerbang lint CI.
- **Kontrak Data Eksplisit (Ambang Kelulusan):**
  - Kontras `span.wcu-accent`: `>= 4.5`
  - Kontras `#global-cta .cta-card-title` & `.cta-card-sub` (default/hover/focus-visible): `>= 4.5`
  - Tap target `#brandMarqueeToggle`: `width >= 44 && height >= 44`
  - Font size `.wcu-art-label` & `.wcu-float-eyebrow` (desktop): `>= 11` px
  - Horizontal overflow (`320`, `375`, `768`, `1440`): `scrollWidth <= innerWidth`
  - Console errors & pageerrors: `0`
- **Referensi Pola:** `tests/test-homepage-hero-cta-merek-qa.js` dan `tests/test-t327-footer-news-alert-regression.js`.
- **Batasan Negatif:** Dilarang memodifikasi berkas kode produksi (`views/`, `public/`, `controllers/`, `services/`, `locales/`) atau data DB; dilarang melemahkan atau men-skip assertion.
- **Skill Relevan:** `implement-task`, `antislop-human`
- **Verifikasi Deterministik:**
  - `node tests/test-t494-t499-wcu-cta-brands-prose-qa.js` (dengan server lokal aktif)
  - `node tests/test-wcu-dynamic-media.js`
  - `node tests/test-t188-brand-strip-marquee.js`
  - `node tests/test-brand-marquee-scaling.js`
  - `node tests/test-t320-t321-news-regression.js`
  - `npm run lint`
  - `npm run lint:views`
  - `npm run lint:i18n`
