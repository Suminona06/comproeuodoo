# Proposal: Bulk Delete Editor Variasi & Tabel Ukuran Produk Admin serta Upgrade Transisi Animasi GSAP Hero Banner Homepage

Status: MERGED TO SPEC (TAHAP 3: MERGE) | Tanggal: 2026-12-19 | Branch: `chore/prune-specs`

---

## 1. Konteks

Menambahkan fitur hapus massal (*bulk delete*) in-memory pada editor **Variasi Produk** dan **Tabel Ukuran** di formulir Tambah & Edit Produk Admin (`/admin/products/create` dan `/admin/products/:id/edit`) yang selaras dengan komponen `.adm-bulk-*` dan `window.showAdminConfirm`.
Secara bersamaan, memperbaiki bug transisi Hero Banner Homepage (`.hero.hero-slider`) yang kaku/patah serta membangun ulang transisi dan interaksinya memakai **GSAP** self-hosted (`/vendor/gsap/gsap.min.js`) agar mulus, *interruptible*, responsif di mobile & desktop, dan patuh `prefers-reduced-motion: reduce`.
Ruang lingkup beranda publik **hanya** menyentuh section Hero Banner Slider (`.hero.hero-slider`); seluruh 7 seksi beranda lainnya tetap dibekukan.

---

## 2. Delta Spesifikasi (Kondisi Lama -> Baru)

### A. Modul PRD (`prd/admin-products-rfq.md`, `prd/public-home.md`)

| Modul & FR | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| `prd/admin-products-rfq.md` (`FR-26`, `FR-40`, baru **`FR-54`**) | Penghapusan opsi/grup pada Builder Variasi Produk (`partials/variants.ejs`) dan baris pada Builder Tabel Ukuran (`partials/size-table.ejs`) hanya dapat dilakukan satu per satu via tombol hapus per item. Konfirmasi hapus variasi memakai `Swal.fire` mentah dengan teks hardcoded Indonesia. | Tambah **`FR-54: Bulk Delete Editor Variasi Produk & Tabel Ukuran (In-Memory)`**: halaman Tambah (`/admin/products/create`) dan Edit (`/admin/products/:id/edit`) mendukung seleksi massal in-memory: **Variasi Produk** mencakup bulk delete **opsi di dalam tiap grup + bulk delete grup di header kartu** (`1c`), sedangkan **Tabel Ukuran** mencakup bulk delete **baris saja** dengan menyisakan tepat 1 baris kosong bila seluruh baris dihapus agar struktur kolom tetap terjaga (`2a`). UI memakai checkbox pilih semua 3-state (`unchecked`/`checked`/`indeterminate`), highlight item terpilih berbasis token `var(--primary-subtle)`, tombol kontekstual `.adm-btn.adm-btn-danger` dengan counter dinamis (sembunyi via `.adm-bulk-hidden` saat 0 terpilih), serta konfirmasi `window.showAdminConfirm` dwibahasa ID/EN yang tampil **hanya bila minimal 1 item terpilih berisi data teks** (item kosong langsung dihapus, `3a`). State seleksi bertahan saat re-render/reorder, sinkron ke hidden input JSON (`variants_json` & `size_table`) sebelum submit, target sentuh mobile `>= 44x44px`, dan bebas overflow horizontal pada `320px-1440px`. |
| `prd/public-home.md` (`FR-10`, baru **`FR-55`**) | Hero Banner Slider mengandalkan transisi CSS opacity `0.8s` + keyframes `heroFadeInUp` (`1.2s`), lock JS `setTimeout(500ms)` non-interruptible, toggle `position: relative` pada `.hero-slide.is-active` di mobile (`<= 768px`) yang memicu *layout jump*, swipe sentuh berbasis selisih `touchend` saja tanpa *finger-tracking*, dan `prefers-reduced-motion: reduce` belum menonaktifkan transisi slide maupun autoplay. | Perbarui `FR-10` & tambah **`FR-55: Transisi & Interaksi GSAP Hero Banner Homepage`**: animasi transisi slide & konten dibangun ulang dengan **GSAP** (`/vendor/gsap/gsap.min.js`) bergaya ***Cinematic Cross-Slide + Subtle Parallax*** (`4a`) yang 100% *interruptible*, *direction-aware*, GPU-composited (`transform`, `opacity`), stagger terarah pada `.hero-welcome`, heading, `.hero-body`, dan `.hero-actions`, *touch drag / finger-tracking* 1:1 di mobile, serta kontrol panah/dot/keyboard di desktop (tanpa mouse-drag agar klik CTA & seleksi teks tetap bersih). Di mobile (`<= 768px`), seluruh slide bertumpuk absolut dalam kontainer bertinggi seragam minimal `100svh` (terkunci anti-clipping saat init/resize) sehingga `CLS = 0` dan `0` *layout jump* (`5a`). Dot aktif menampilkan animasi *progress fill* halus sinkron autoplay GSAP (`transform: scaleX`, jeda saat hover/focus/drag/tab tidak aktif, statis pada `prefers-reduced-motion: reduce`, `6a`). Mendukung penuh media WebP, video lokal MP4 (`play`/`pause`), & YouTube iframe, mode statis bersih saat `prefers-reduced-motion: reduce`, dan target sentuh kontrol mobile `>= 44x44px`. |
| `prd/products-detail.md` & `prd/public-home-sections.md` | Tidak ada perubahan fungsional PDP publik maupun 7 seksi beranda lain. | **Tetap utuh / tidak berubah** (verifikasi regresi bahwa struktur JSON `variants` & `size_table` di PDP publik serta seksi Intro s/d News di beranda tidak terpengaruh). |

### B. Modul Tech Spec (`tech/products-variants.md`, `tech/admin-products-rfq.md`, `tech/public-home.md`, `tech/public-home-sections.md`)

| Modul | Kondisi Lama | Kondisi Baru |
| :--- | :--- | :--- |
| `tech/products-variants.md` (Seksi 2) | `public/js/admin-product-variants.js` (326 baris) merender kartu `.adm-var-group` & baris `.adm-var-opt-row` tanpa checkbox seleksi dan memanggil `Swal.fire(...)` langsung. | Mengintegrasikan helper in-memory `public/js/admin-editor-bulk.js` (`window.AdminEditorBulk`, terisolasi penuh dari `[data-bulk-table]` milik `admin-bulk-delete.js`). Seleksi disimpan berbasis `Set` ID (`grp.id` / `opt.id`) sehingga persisten terhadap `render()`, reorder naik/turun, tambah item, & edit input; memakai atribut ter-scope `data-var-bulk-*` & class `.adm-var-bulk-*` di `public/css/admin/page-product-editors.css`; seluruh konfirmasi destruktif menggunakan `window.showAdminConfirm` bertema dengan kamus simetris `locales/{id,en}.json` (`admin_products.*`) melalui atribut `data-*` di `partials/variants.ejs` (zero inline script/style). Payload `variants_json` & validasi `productVariantService.js` tetap 100% identik. |
| `tech/admin-products-rfq.md` (Seksi 2) *(atau sub-modul baru `tech/admin-product-editors.md`, lihat Seksi 5)* | `public/js/admin-size-table.js` (589 baris) memakai array objek baris polos `{ col_1, ... }` tanpa UID internal dan tanpa seleksi massal. | Mengintegrasikan `window.AdminEditorBulk` di `views/admin/products/partials/size-table.ejs` & `public/js/admin-size-table.js` dengan `WeakMap`/UID stabil non-serialisasi per objek baris agar state seleksi bertahan saat `moveRow`/`moveColumn`/tambah baris/edit sel namun **tidak** bocor ke payload JSON `size_table` (`{ columns, rows }`). Memakai atribut ter-scope `data-size-bulk-*` & class `.prod-size-bulk-*` di `page-product-editors.css`, mereset seleksi saat "Salin Struktur Kolom" (`executeCopy`), dan menjaga seluruh validasi `productSizeTableService.js` serta `validators/productSchemas.js` tetap utuh. |
| `tech/public-home.md` & `tech/public-home-sections.md` *(atau sub-modul baru `tech/public-home-hero.md`, lihat Seksi 5)* | `public/js/home.js` (323 baris) menampung `initHeroYouTube` & `initHeroSlider` dengan `HERO_TRANSITION_MS = 500` dan `setTimeout`. `public/css/components/home-hero.css` (565 baris) memakai transisi CSS `0.8s`, keyframes `heroFadeInUp`, toggle `position: relative` di `<= 768px`, animasi `width` pada `.hero-dot::before`, target sentuh `.hero-dot` `24x24px`, dan `@media (prefers-reduced-motion: reduce)` tidak mematikan transisi slide. | Memisahkan engine Hero Banner ke `public/js/home-hero-slider.js` (`<= 300` baris, fungsi `<= 40` baris, dimuat `defer` di `views/public/index.ejs`, selaras pola `home-news-carousel.js` & terverifikasi berjalan pasca `/vendor/gsap/gsap.min.js` di `views/partials/footer.ejs`). Menggunakan satu timeline GSAP *interruptible* (`kill()`), `force3D: true`, gaya *Cinematic Cross-Slide + Subtle Parallax* (`transform`, `opacity`), pre-decode `img.decode()` untuk gambar slide tujuan, `clearProps` pasca transisi (`0` sisa inline style saat idle), *touch finger-tracking* 1:1 mobile (`touch-action: pan-y` terjaga), *progress fill* GSAP (`transform: scaleX`) pada dot aktif yang pause saat hover (`@media (hover: hover)`), focus, drag, atau `document.hidden` (`visibilitychange`), sinkronisasi MP4 & YouTube `postMessage` origin tervalidasi, serta mode statis total saat `prefers-reduced-motion: reduce`. Di `home-hero.css`: hapus rule transisi bentrok/desync & toggle `position: relative` mobile (seluruh slide bertumpuk absolut di kontainer setinggi `max(100svh, --hero-mobile-h)` agar `CLS = 0`), isolasi layer `.hero-inner::before` agar bebas repaint saat animasi teks anak, ganti animasi dot ke `.hero-dot-pill`/`.hero-dot-fill` GPU-composited (`transform: scaleX`) dengan hit-box mobile `>= 44x44px`, dan bungkus semua hover di `@media (hover: hover)`. |

### C. Dugaan Akar Masalah Bug Hero Banner (Terverifikasi dari Kode)

1. **Desync Durasi `500ms` vs `800ms` (+ `1200ms` Keyframes):** `public/js/home.js` baris 6 mengunci transisi `HERO_TRANSITION_MS = 500` lewat `setTimeout`, sedangkan `public/css/components/home-hero.css` baris 42 & 57 menjalankan transisi `visibility 0.8s` + `opacity 0.8s`, dan baris 65-70 menjalankan `@keyframes heroFadeInUp` hingga `0.4s + 0.8s = 1200ms`. Lock JS terbuka saat animasi CSS baru ~60% sehingga klik berikutnya memotong fade dan memicu kedipan.
2. **Non-Interruptible `setTimeout` Lock:** `goToHeroSlide()` (`public/js/home.js` baris 113-119) menolak input baru selama `ctx.isTransitioning === true` tanpa dapat menginterupsi atau membalik transisi berjalan; pada `touchend` (baris 135), autoplay langsung di-restart meski `goTo` tertolak.
3. **Layout Jump Mobile (`<= 768px`):** `public/css/components/home-hero.css` baris 470-488 menetapkan `.hero-slides-wrapper { height: auto }` dan menukar `.hero-slide` dari `position: absolute` ke `.hero-slide.is-active { position: relative }`. Setiap perpindahan slide mengubah tinggi aliran dokumen mengikuti tinggi teks slide aktif dan memicu *layout shift* (CLS > 0) serta lompatan posisi konten di bawah hero.
4. **Repaint Mahal (`filter: blur(90px)` & Animasi `width`):** `.hero-inner::before` (`home-hero.css` baris 152-163 `filter: blur(90px)`, mobile baris 535 `blur(72px)`) menempel di dalam `.hero-content` yang dianimasikan `opacity`, sehingga perubahan komposit pada `.hero-content` berisiko memicu re-rasterization blur besar pada perangkat CPU lambat (4x throttling). Selain itu `.hero-dot::before` (baris 313-320) menganimasikan `width` (`8px -> 28px`, non-composited layout/paint) dengan `transition: all 0.3s` dan hit-box hanya `24x24px` (di bawah standar sentuh `44x44px`).
5. **`prefers-reduced-motion: reduce` Tidak Lengkap & Tanpa Pre-Decode:** Blok `@media (prefers-reduced-motion: reduce)` (`home-hero.css` baris 434-441) hanya menonaktifkan `.hero-cta-btn` dan `.hero-explore-line::after`, tetapi membiarkan transisi slide, keyframes `heroFadeInUp`, dan autoplay interval `5000ms` di `home.js` tetap berjalan. Gambar slide indeks `> 0` (`hero-slide.ejs` baris 26) memakai `loading="lazy"` tanpa `img.decode()`, berisiko blank frame sesaat ketika slide langsung digeser.

---

## 3. Keputusan Terkunci (Disetujui Azis: `1c, 2a, 3a, 4a, 5a, 6a`)

| # | Topik Keputusan | Keputusan Terkunci | Alasan Ringkas |
| :--- | :--- | :--- | :--- |
| **1** | Cakupan bulk delete pada **Variasi Produk** (maks 5 grup, maks 20 opsi/grup) | **1c) Keduanya** (bulk delete opsi di dalam tiap grup + bulk delete grup di header kartu) | Admin leluasa menghapus banyak opsi dalam 1 grup maupun membersihkan beberapa grup sekaligus. |
| **2** | Cakupan bulk delete pada **Tabel Ukuran** (maks 8 kolom, maks 30 baris) | **2a) Baris saja** (menyisakan 1 baris kosong bila seluruh baris dihapus agar struktur kolom terjaga) | Data terbanyak berada di baris dan menjaga header kolom `thead` tetap ringkas & lega di mobile. |
| **3** | Perilaku konfirmasi modal (`window.showAdminConfirm`) pada bulk delete client-side | **3a) Kondisional data teks** (tampilkan konfirmasi hanya bila minimal 1 item terpilih berisi data teks; item kosong langsung dihapus) | Konsisten 100% dengan perilaku hapus satuan existing di editor variasi & tabel ukuran produk. |
| **4** | Gaya transisi & interaktivitas **GSAP Hero Banner** (desktop & mobile) | **4a) *Cinematic Cross-Slide + Subtle Parallax*** (*direction-aware*, stagger teks/CTA, *touch finger-tracking* di mobile, klik panah/dot/keyboard di desktop) | Halus, modern, responsif terhadap sentuhan mobile 1:1 tanpa mengganggu klik CTA atau seleksi teks di desktop. |
| **5** | Perilaku tinggi Hero Banner di **mobile (`<= 768px`)** saat transisi GSAP | **5a) Tinggi kontainer seragam & slide absolut** (minimal `100svh`, dikunci anti-clipping via `--hero-mobile-h` saat init/resize) | Menghilangkan total akar *layout jump* & menjaga `CLS = 0` saat slide berganti di mobile. |
| **6** | Indikator progres autoplay pada kontrol Hero Banner | **6a) *Progress fill* halus pada dot aktif** (sinkron autoplay GSAP via `transform: scaleX`, jeda otomatis saat hover/focus/drag/tab tidak aktif, statis pada `prefers-reduced-motion: reduce`) | Memberi umpan balik visual waktu tunggu slide secara jelas dengan biaya performa GPU-composited nol. |

---

## 4. Daftar Task Terdaftar (`T-635` s/d `T-640`)

Seluruh detail task telah di-merge ke `.agents/tasks/` dan didaftarkan pada `.agents/3-TASKS.md` (`Task berikutnya: T-641`). QA regresi penuh dijalankan pada Tahap 5 (CLOSE / B3).

| ID | Tier | Judul | Bergantung | Berkas Task |
| :--- | :--- | :--- | :--- | :--- |
| `T-635` | Helium Medium | Tambah Key i18n & Styling CSS Bulk Delete Editor Produk | `-` | [.agents/tasks/T-635.md](../.agents/tasks/T-635.md) |
| `T-636` | Neon Medium | Buat Helper Seleksi Bulk In-Memory Editor Produk & Unit Test | `T-635` | [.agents/tasks/T-636.md](../.agents/tasks/T-636.md) |
| `T-637` | Neon Medium | Implementasi Bulk Delete pada Editor Variasi Produk Admin | `T-635`, `T-636` | [.agents/tasks/T-637.md](../.agents/tasks/T-637.md) |
| `T-638` | Neon Medium | Implementasi Bulk Delete pada Editor Tabel Ukuran Produk Admin | `T-635`, `T-636` | [.agents/tasks/T-638.md](../.agents/tasks/T-638.md) |
| `T-639` | Neon Medium | Refactor Markup, Token & CSS Hero Banner GSAP-Ready | `-` | [.agents/tasks/T-639.md](../.agents/tasks/T-639.md) |
| `T-640` | Neon Medium | Bangun Engine GSAP Hero Banner Slider (`home-hero-slider.js`) & Integrasi | `T-639` | [.agents/tasks/T-640.md](../.agents/tasks/T-640.md) |

---

## 5. Dampak Ukuran Modul & Rekomendasi Pemecahan

Pengukuran aktual berkas spek (batas `~8 KB` / `8,192 B`), `.agents/INDEX.md` (batas `<= 60` baris), CSS (batas `<= 600` baris), dan JS (batas `<= 300` baris):

| Berkas | Ukuran Saat Ini | Batas | Status & Estimasi Pasca-Perubahan | Usulan Penanganan / Pemecahan |
| :--- | :--- | :--- | :--- | :--- |
| `.agents/INDEX.md` | **60 baris** | `<= 60` baris | **Tepat di batas** (0 baris tersisa) | Jika menambah 1-2 sub-modul spek baru, padatkan 2 baris kosong/deskripsi header di `INDEX.md` agar tetap `<= 60` baris. |
| `.agents/prd/products-detail.md` | `7,805 B` (61 brs) | `~8 KB` | Tidak diubah (tetap aman) | Tidak perlu pemecahan. |
| `.agents/tech/products-variants.md` | `6,213 B` (55 brs) | `~8 KB` | Estimasi `~7.0 KB` (aman) | Tambah rincian bulk delete variasi di Seksi 2 tanpa pemecahan. |
| `.agents/prd/admin-products-rfq.md` | **`8,119 B`** (63 brs) | `~8 KB` | **Sudah melewati 8 KB**; tambah `FR-54` -> `~9.1 KB` | **Usulan:** Pecah spesifikasi editor form produk (`FR-26` editor galeri/varian/size-table + `FR-54`) ke sub-modul baru `prd/admin-product-editors.md`, atau padatkan narasi `FR-31`/`FR-32` yang duplikat dengan `prd/admin-ui-pagination.md` agar kembali `< 7.5 KB`. |
| `.agents/tech/admin-products-rfq.md` | **`8,003 B`** (38 brs) | `~8 KB` | **Di ambang 8 KB**; tambah detail bulk tabel ukuran -> `~8.9 KB` | **Usulan:** Pecah Seksi 2 (Form Produk CMS: galeri, tabel ukuran, `admin-editor-bulk.js`) ke `tech/admin-product-editors.md` agar kedua berkas `~4.5 KB` yang lega. |
| `.agents/prd/public-home.md` | **`7,819 B`** (61 brs) | `~8 KB` | Sangat dekat batas (`~370 B` sisa); tambah `FR-55` -> `~8.6 KB` | **Usulan:** Timpa & padatkan `FR-10` di tempat + ringkas kalimat duplikat pada tabel Keputusan Desain agar tetap `<= 7.9 KB` (atau rujuk detail `FR-55` di sub-modul `prd/public-home-hero.md` jika diperlukan). |
| `.agents/tech/public-home.md` | **`9,020 B`** (79 brs) | `~8 KB` | Sudah `> 8 KB` (perubahan hanya +1 baris nama skrip `home-hero-slider.js`) | Tidak menambah konten besar ke berkas ini; simpan seluruh spek teknis GSAP Hero di sub-modul terpisah. |
| `.agents/prd/public-home-sections.md` | `7,507 B` (64 brs) | `~8 KB` | Tidak diubah (tetap aman) | 7 seksi lain dibekukan; tidak perlu edit. |
| `.agents/tech/public-home-sections.md` | **`7,760 B`** (44 brs) | `~8 KB` | Sangat dekat batas (`~430 B` sisa); detail GSAP Hero -> `~9.5 KB` | **Usulan Kuat:** Pecah spesifikasi teknis Hero Banner (`home-hero.css` + `home-hero-slider.js`) ke sub-modul **`tech/public-home-hero.md`** (selaras pola `tech/public-home-brands.md` dan `tech/public-home-news-carousel.md` yang sudah dipisahkan!), lalu ganti paragraf panjang Hero di `tech/public-home-sections.md` dengan tautan 1 baris ke `tech/public-home-hero.md`. |
| `public/css/admin/page-product-editors.css` | `258` baris | `<= 600` baris | Estimasi `~350` baris (sangat lega) | Semua class baru `.adm-var-bulk-*` & `.prod-size-bulk-*` masuk ke sini; `tables-badges.css` (`565` baris) tidak disentuh. |
| `public/css/components/home-hero.css` | **`565` baris** | `<= 600` baris | **Sangat dekat 600 baris** (`35` baris sisa) | Pembersihan rule lama (`heroFadeInUp`, toggle mobile `position: relative`, duplikasi breakpoint) diperkirakan menjaga file di `~530-585` baris. **Fallback pemecahan:** bila pasca-implementasi melewati `585` baris, ekstrak kontrol slider & explore indicator ke `public/css/components/home-hero-controls.css` dan daftarkan di `PUBLIC_PAGE_STYLES.home` (`views/partials/head.ejs`). |
| `public/js/home.js` | `323` baris | `<= 300` baris | Turun ke `~140` baris + baru `home-hero-slider.js` `<= 300` baris | Pemisahan `home-hero-slider.js` langsung menuntaskan kelebihan batas baris `home.js`. |
| `public/js/admin-product-variants.js` & `admin-size-table.js` | `326` & `589` baris | `<= 300` baris (konvensi baru) | Terkontrol dengan ekstraksi `public/js/admin-editor-bulk.js` (`<= 180` baris) | Ekstraksi helper bulk bersama mencegah duplikasi dan menjaga penambahan baris di kedua file editor seminimal mungkin. |

---

## 6. Rencana CLOSE (Tahap 5 / B3)

1. **Verifikasi Gerbang Kualitas Penuh (hanya di Tahap 5):**
   - `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:unit`, `node --test tests/test-admin-editor-bulk.js`.
   - Uji regresi Playwright multi-viewport (`320px`, `375px`, `768px`, `1024px`, `1440px`, ID & EN) untuk:
     - Form Tambah & Edit Produk Admin (bulk delete Variasi & Tabel Ukuran, persistensi seleksi saat reorder, sinkronisasi hidden JSON & simpan ke DB, bebas bentrok `admin-bulk-delete.js`).
     - Hero Banner Homepage + CDP **CPU throttling 4x**: `0` long task `> 50ms`, `CLS = 0`, `0` layout jump mobile, `0` sisa inline style pasca transisi GSAP, klik cepat 100% interruptible, touch drag mobile lancar, media MP4/YouTube normal, `prefers-reduced-motion: reduce` statis bersih, serta 0 regresi pada 7 seksi beranda lain & header drawer.
2. **Pembaruan Tanggal Verifikasi & Hapus `[PENDING T-xxx]`:**
   - `.agents/prd/admin-products-rfq.md`
   - `.agents/tech/products-variants.md`
   - `.agents/tech/admin-products-rfq.md` & `.agents/tech/admin-product-editors.md`
   - `.agents/prd/public-home.md`
   - `.agents/tech/public-home.md`
   - `.agents/tech/public-home-sections.md` & `.agents/tech/public-home-hero.md`
   - `.agents/INDEX.md` (perbarui kolom `Verifikasi` modul terkait ke tanggal close + pastikan `<= 60` baris).
3. **Pengarsipan:**
   - Pindahkan `changes/2026-12-19_admin-product-bulk-delete-and-hero-gsap.md` ke `.agents/archive/`.
   - Arsipkan `.agents/tasks/T-635.md` s/d `T-640.md` ke `.agents/archive/tasks/2026-12-19_admin-product-bulk-delete-and-hero-gsap/` dan hapus baris selesai dari `.agents/3-TASKS.md`.
4. **Draf 1 Baris `.agents/CHANGELOG.md`:**
   - `2026-12-19 | Tambah bulk delete in-memory editor variasi & tabel ukuran produk admin serta upgrade transisi animasi GSAP interruptible Hero Banner homepage | T-635..T-640`
