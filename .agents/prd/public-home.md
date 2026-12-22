Status: ACTIVE | Terakhir diverifikasi: 2026-12-19 | Kode: views/public/index.ejs, controllers/public/homeController.js, services/homeService.js, controllers/admin/bannerController.js, controllers/admin/brandController.js, services/bannerService.js, services/brandService.js

# PRD: Modul Beranda Publik (Public Home)

## 1. Ringkasan & Ruang Lingkup
Modul Beranda adalah etalase digital B2B utama PT Euodoo yang menampilkan identitas korporat, katalog manufaktur unggulan, inovasi material ramah lingkungan, sertifikasi mutu, dan portofolio merek resmi. Rincian perilaku delapan seksi beranda dijabarkan pada sub-modul [prd/public-home-sections.md](public-home-sections.md).

---

## 2. Functional Requirements

### FR-05: Render Halaman Publik Beranda
- Render SSR berbasis EJS lewat `views/public/index.ejs` yang mengorkestrasikan 8 seksi berurutan via partial `views/partials/home/*.ejs`: (1) Hero Banner Slider `.hero.hero-slider`, (2) Company Introduction `.sec-intro`, (3) 4 Panel Kategori `.sec-products`, (4) Why Choose Us `.sec-why-us`, (5) Certifications `.sec-evidence`, (6) Registered Brands Marquee `.brand-strip-sec`, (7) Latest News `.sec-news`, dan (8) Global Pre-Footer CTA `.sec-cta` (`views/partials/cta-global.ejs`).
- **Fallback & CSP:** Zero fallback hardcoded (zero-render jika data CMS kosong, kecuali Hero fallback safety net & News empty-state dwibahasa). Template bebas inline `style`, raw hex, komentar HTML, dan inline handler (`onerror=`). Seksi Why Choose Us mendukung gambar dinamis `home_wcu_image_url` (Media Picker `/admin/home-content` Tab 2) dengan fallback `public/images/wcu-botanical.svg`.

### FR-06: Dukungan Dwibahasa (i18n)
- Mendukung ID (default) & EN via cookie `euodoo_lang` / `/lang/:code` / prefix `/en`. Seluruh teks statis, judul meta (`PT Euodoo Plastic`), `aria-label`, `title`, empty-state berita, dan label modal merek memakai kamus simetris `locales/{id,en}.json` (`t('home.*')`).

### FR-10: Hero Banner Slider Dual CTA
- Carousel banner penuh 1:1 viewport desktop (`height: 100svh; min-height: 100vh`) & tinggi kontainer seragam minimal `100svh` di mobile (`<= 768px`, slide bertumpuk absolut terkunci anti-clipping agar `CLS = 0` & `0` *layout jump*), dengan dual CTA (`.hero-cta-btn--primary`/`.hero-cta-btn--secondary`) serta media WebP, video MP4/WebM, dan YouTube.
- Keterbacaan teks dilindungi *ambient pill blur* hijau gelap lokal (`.hero-inner::before`, token `--hero-ambient-green`, tanpa bentuk kotak atau `filter: brightness(...)`), scrim tipis atas `~104px` untuk navbar transparan, subheadline `max-width: 540px`, memenuhi WCAG AA.
- Indikator scroll dekoratif `JELAJAHI` / `EXPLORE MORE` (`aria-hidden="true"`) di kanan bawah desktop (di atas tombol WA, tersembunyi `<= 768px`) dengan animasi garis vertikal putih `2px` kontinu (statis saat `prefers-reduced-motion: reduce`). Mobile (`< 768px`): CTA stack 100% width; `.hero-slider-controls` terpusat bawah bebas tabrakan pada laptop 14 inci (125%/150%) & desktop.

### FR-55: Transisi & Interaksi GSAP Hero Banner Homepage
- Transisi slide & konten `.hero.hero-slider` memakai **GSAP** self-hosted (`/vendor/gsap/gsap.min.js`) bergaya ***Cinematic Cross-Slide + Subtle Parallax*** (*direction-aware*, 1 timeline *interruptible* tanpa lock `setTimeout`, GPU-composited `transform`/`opacity` dengan `force3D: true` & `clearProps` pasca transisi, stagger `.hero-welcome`, heading, `.hero-body`, `.hero-actions`, pre-decode gambar).
- Interaktivitas responsif: *touch drag / finger-tracking* 1:1 di mobile (tetap menjaga scroll vertikal `touch-action: pan-y`), klik panah/dot/keyboard di desktop (tanpa mouse-drag), dot aktif menampilkan animasi *progress fill* halus sinkron autoplay `5000ms` dengan counter & perpindahan slide tanpa *double-advance* (`[PENDING T-645]`). Autoplay dijeda HANYA saat drag sentuh aktif, tab tidak aktif (`visibilitychange`), atau navigasi keyboard (`:focus-visible`); hover kursor desktop maupun klik pointer tombol/dot tidak menghentikan autoplay (langsung mereset timer dari `0%`) (`[PENDING T-645]`). Sinkronisasi penuh pemutaran video MP4 (`play`/`pause`) & YouTube iframe, target sentuh kontrol mobile `>= 44x44px`, dan mode statis total pada `prefers-reduced-motion: reduce`.

### FR-11: Pengelolaan Banner Hero (CMS)
- CRUD slide banner (judul, subtitle, caption, media upload/URL/YouTube, dual CTA, status aktif, urutan) dengan penjagaan minimal 1 banner aktif & respons error akurat bila ID tidak ditemukan. Validasi URL CTA mengizinkan path relatif (`/products`, `/contact`, `#anchor`), `http(s)://`, `tel:`, `mailto:`; validasi URL YouTube konsisten saat create/edit; hapus file fisik lokal hanya jika bukan YouTube ID dan tidak terdaftar di tabel `media` atau dipakai entitas lain.

### FR-18: Pengelolaan Merek Terdaftar di CMS (CRUD Brands)
- CRUD merek dagang & toggle aktif di `/admin/brands` (logo upload/Media Picker tersanitasi, respons 404/error akurat bila ID absen, hapus file fisik lokal hanya jika tidak terdaftar di `media`/dipakai entitas lain) serta pembaruan judul seksi merek dwibahasa via `/admin/brands/section-title` (`home_brand_title_id`/`en`).

---

## 3. Keputusan Desain & Fungsional Terkunci

| Keputusan | Alasan 1 Kalimat | Tanggal |
| :--- | :--- | :--- |
| **Penskalaan 2x Logo Merek Desktop & Harmonisasi Spasi** | Memperkuat brand authority (2x desktop, ~1.5x mobile) dengan gap rapat seimbang. | 2026-11-02 |
| **Dual CTA Hero Banner** | Memungkinkan pengunjung memilih jelajah katalog atau konsultasi langsung. | 2026-10-20 |
| **Marquee Strip Merek Minimalis** | Menghemat ruang vertikal beranda dengan tampilan portofolio merek elegan. | 2026-10-20 |
| **Retensi Modal Zoom Preview Merek** | Mempertahankan bukti legalitas resolusi tinggi untuk pemeriksaan logo mitra B2B. | 2026-10-20 |
| **4 Panel Kategori Primer** | Memudahkan pembeli B2B memfilter segmen manufaktur yang relevan secara langsung. | 2026-10-19 |
| **Why Choose Us menggantikan 3 Pilar** | Memperkuat diferensiasi pionir aditif plastik ramah lingkungan dengan narasi terarah. | 2026-10-19 |
| **Pembersihan Rona Biru ke Palet Hijau** | Menyelaraskan warna beranda dengan identitas merek di `Design/DESIGN.md`. | 2026-10-17 |
| **Header Produk Single CTA & Spasi Adaptif** | Menghilangkan duplikasi tombol katalog di header dan merapikan hierarki jarak vertikal judul-deskripsi. | 2026-10-28 |
| **Why Choose Us Mobile Bersih Tanpa Floating Card & Chip** | Menjaga agar ilustrasi daun botani tampil utuh tanpa tertutup elemen floating card maupun chip label di mobile. | 2026-10-28 |
| **Transisi Gradasi Halus Latar Seksi Why Choose Us** | Menghilangkan garis batas tegas (hard edge) pada peralihan latar abu-muda dan hijau botani menggunakan token semantik. | 2026-10-28 |
| **Penskalaan Logo Marquee Mobile** | Memastikan logo merek dagang terdaftar terbaca jelas pada layar ponsel kecil tanpa overflow. | 2026-10-28 |
| **Centering Kontrol Slider Hero Banner** | Menempatkan kontrol slider di tengah bawah layar agar bebas tabrakan dengan tombol CTA pada resolusi laptop 14 inci dan desktop. | 2026-10-28 |
| **Hero 1:1 Viewport, Ambient Pill Blur, & Scroll Cue** | Menyamakan tinggi hero penuh viewport dengan media jernih merata, melindungi teks WCAG AA via ambient pill blur hijau gelap, dan menjaga jarak aman indikator JELAJAHI. | 2026-11-27 |
| **Hero GSAP Cross-Slide Parallax, Mobile Fixed Height & Progress Dot (`4a, 5a, 6a`)** | Menghilangkan desync/layout jump mobile dan menghadirkan transisi interruptible + finger-tracking mobile + umpan balik progres autoplay GPU-only. | 2026-12-19 |
| **Hero Autoplay Pause Hanya pada Drag, Tab Hidden & Keyboard `:focus-visible` (`1a`)** `[PENDING T-645]` | Mencegah autoplay tampak macet di desktop (`100svh`) atau pasca klik pointer tombol/dot, sambil menjaga sinkronisasi ketat trackbar-slide. | 2026-12-22 |
