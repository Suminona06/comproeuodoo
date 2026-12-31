# CHANGELOG: Riwayat Perubahan PT Euodoo

*Format: Tanggal (YYYY-MM-DD) | Ringkasan Perubahan | Nomor Task (T-xxx)*

- 2026-09-29 | Fondasi rilis awal website company profile, arsitektur database v1, CMS admin, dan SSR publik | T-01..T-25
- 2026-09-30 | Pembersihan UI anti-slop, CMS halaman Tentang Kami, dan copywriting profil perusahaan | T-26..T-35
- 2026-10-05 | Upgrade platform v2.0, skema database 12 tabel terpadu, storage driver, RBAC, dan audit SEO | T-36..T-60
- 2026-10-06 | Revisi Admin v1: fix CSRF multipart, CMS kontak, favicon, dual logo, custom slug 301, Turnstile | T-61..T-68
- 2026-10-06 | Revisi Admin v2: fix interaktivitas UI form admin dan integrasi Rich Text Editor TinyMCE | T-69..T-75
- 2026-10-07 | Revisi Home v1: standarisasi CSS token tombol CTA dan redesain floating button WhatsApp | T-76..T-79
- 2026-10-07 | Revisi Header Mobile v1: perbaikan offset hero overlap dan redesain drawer menu navigasi mobile | T-80..T-84
- 2026-10-09 | Revisi Home & Admin v3: media library universal picker modal, video banner YouTube, SweetAlert2 | T-85..T-90
- 2026-10-12 | Revisi Home & Admin v4: perbaikan display data merek, badge status admin, modal accessibility | T-91..T-95
- 2026-10-12 | Revisi Home v5: sistem dual-token background #FFFFFF & #F8FAFC, eliminasi total rona #FAF8FF | T-96..T-99
- 2026-10-12 | CMS Konten Homepage v1: manajemen tab intro, WCU, sertifikasi mutu, dan partial CTA global | T-100..T-107
- 2026-10-13 | Revisi About & Gallery v1: pembersihan data lokasi lama, statistik pabrik, timeline sejarah | T-108..T-121
- 2026-10-14 | Revisi Tentang Kami v2: Bento Mosaic Grid galeri berhalaman, animasi count-up, timeline hover | T-122..T-132
- 2026-10-14 | Revisi Tentang Kami v3: isolasi CSS galeri .abt-gal-*, engine transisi Anime.js, title_id nullable | T-133..T-139
- 2026-10-15 | Revisi Footer & Pengaturan v1: single source of truth alamat kontak dan visibilitas medsos dinamis | T-140..T-145
- 2026-10-15 | Revisi Kontak & Footer v1: hapus kartu WA di /contact, dual lokasi fax/email, form RFQ .cf-* | T-146..T-157
- 2026-10-17 | Rebrand Palet Hijau v1: migrasi seluruh palet biru ke hijau #00755A, #7CBE38, #00573F bebas rona biru | T-158..T-168
- 2026-10-19 | Homepage Major Update v1: 4 panel kategori primer .hcat-*, Why Choose Us .wcu-*, drop is_featured | T-169..T-181
- 2026-10-20 | Revisi Homepage CTA & Merek v1: Dual CTA banner hero slider dan strip marquee merek .brand-strip-* | T-182..T-191
- 2026-10-21 | Refaktor dokumentasi spesifikasi modular per domain, pemangkasan riwayat lama & workflow baru | -
- 2026-10-23 | Redesain Katalog Produk (PLP): sidebar kategori dinamis, debounced search, pengurutan, kartu potret minimalis .plp-*, load more AJAX | T-192..T-198
- 2026-10-23 | Redesain halaman detail produk: layout grid, gallery, tab deskripsi+tabel ukuran, admin field baru | T-199–T-203
- 2026-10-27 | Hapus field spesifikasi usang form admin produk & integrasi teks CTA kustom dwibahasa per produk | T-204..T-211
- 2026-10-27 | Tabel Ukuran Produk Dinamis: editor builder admin dinamis, migrasi SQL format JSON, API salin kolom, ekspor CSV gabungan, isolasi data, rendering publik responsif, dan QA E2E | T-212..T-219
- 2026-10-27 | Perbaikan Bug Ikon Tombol Close Modal Salin Kolom Admin: ganti entity &times; ke SVG simetris 14x14px | T-220
- 2026-10-27 | Perbaikan header: transisi blur top bar, animasi drawer mobile Anime.js, header solid putih detail produk & artikel, dan spacing offset | T-221..T-225
- 2026-10-28 | Redesain Modul Berita & Publikasi: breadcrumb unboxed G2, layout editorial detail G2, kartu bersama G4, headline slider G3 & mobile, filter tab Fetch API G4, share buttons domain euodoo.co.id, dan placeholder logo Euodoo putih | T-226..T-232
- 2026-10-28 | Revisi minor homepage: perapian header produk, transisi gradasi halus seksi, layout WCU mobile tanpa elemen penutup, penskalaan logo marquee mobile, dan centering kontrol slider hero laptop | T-233..T-237

- 2026-10-30 | Revisi Footer, WA Filter & Hero Sub-Page: show/hide kartu alamat, SSR rolling WA multi-nomor berbobot, dynamic repeater admin, filter hero sub-page jernih, dan audit Playwright E2E | T-238..T-244
- 2026-10-30 | Revisi bug CMS & Beranda v1: fix TinyMCE media picker, live search admin, preview hidden class, arrow nav size table, dan eliminasi fallback beranda | T-245..T-249
- 2026-10-31 | Revisi Detail Produk & Lightbox Galeri: kartu produk terkait seragam katalog, sembunyikan tab deskripsi, tabel ukuran langsung, lightbox PhotoSwipe v5 self-hosted di PDP & Bento About, fix rasio aspek portrait/landscape, dan audit regresi | T-250..T-254
- 2026-11-02 | Polish UI Dashboard Admin & Favicon: tombol .adm-btn-*, slug 1 baris, generator favicon circular badge 1:1, validasi form inline, SweetAlert2 bertema, adaptasi viewport pendek/mobile, dan audit regresi Playwright | T-255..T-261
- 2026-11-03 | Komponen dropdown kustom terpadu .eu-dd-* (3 varian WAI-ARIA), penskalaan 2x marquee merek, audit kontras WCAG AA/AAA, dan perbaikan sinkronisasi status inquiry table | T-262..T-269
- 2026-11-03 | Konvensi kode terstandarisasi, flat ESLint, skrip lint-views & lint-i18n, perbaikan sintaks HTML, serta refaktor modular view admin settings | T-270..T-276
- 2026-11-05 | Refaktor & modularisasi menyeluruh 16 batch view admin (66 berkas EJS, eliminasi style/hex/komentar, pemecahan partials <=100 baris, namespace CSS semantik .adm-*), penegakan 100% strict lint views admin, dan verifikasi non-regresi publik Playwright | T-277..T-293
- 2026-11-07 | Redesain Seksi Budaya Kerja (Nilai T-I-C-K-E-T) Menjadi Accordion Interaktif: Accordion desktop horizontal & mobile vertikal beranimasi Anime.js v3, integrasi CMS admin Tab 3 dengan foto latar opsional, whitelist 6 ikon SVG, akronim otomatis, dan audit kontras WCAG AA | T-294..T-300
- 2026-11-10 | Revisi Bug Hover Footer, RFQ Dashboard & Paginasi Bersama Varian 1: Eliminasi efek hover & penguncian kontras WCAG AA kartu alamat footer, penyederhanaan tabel RFQ dashboard LIMIT 10, komponen paginasi bersama Varian 1 .pgn-* terintegrasi tanpa reload pada inquiries & produk admin, penghapusan horizontal scroller desktop/mobile dengan mobile stacked cards, dan audit Playwright multi-viewport | T-301..T-306
- 2026-11-11 | Latar selang-seling About & News, filter geser mobile, judul headline dinamis, dan paginasi terpadu .pgn-* | T-307..T-312
- 2026-11-12 | Redesain counter statistik 2x2 ber-notch, horizontal timeline slider, header linimasa admin, dan uji Playwright E2E | T-313..T-317

- 2026-11-13 | Refaktor & modularisasi view publik Products, Product Detail, News & News Detail (ekstraksi partials, lokalisasi, .nwd-prose, news-detail.js, kontras AA, serta pembaruan tes regresi) | T-318..T-322
- 2026-11-16 | Footer publik dinamis 0–4 menu & deskripsi dwibahasa terpisah dari SEO, repeater CMS /admin/settings, SweetAlert2 toast 2 detik bertema hijau Euodoo di detail berita, serta audit keamanan & refaktor service | T-323..T-327
- 2026-11-16 | Refaktor & modularisasi frontend halaman Public About (/about) dan Contact (/contact) ke partial <=100 baris, ekstraksi public/js/contact.js, refaktor fungsi controller <=40 baris + guard product_id, perbaikan bug DOM hero & batas karakter RFQ, lokalisasi ID/EN, dan penegakan strict lint:views | T-328..T-331
- 2026-11-16 | Snapshot seed konten terkini (15 tabel), 34 aset upload baseline di `database/seed-assets/uploads/`, migrasi `020_seed_current_content_v1.sql`, sinkronisasi aset non-destruktif pada `migrate`/`seed`, serta CI quality gate `.github/workflows/ci.yml` | T-332..T-335
- 2026-11-17 | Refaktor Beranda Publik: ekstraksi `homeService.js`, perampingan `homeController.js`, modularisasi 11 partial & `wcu-botanical.svg`, ekstraksi `home.js`, tokenisasi CSS, strict `lint:views`, serta polish aksesibilitas WCAG AA & regresi | T-336..T-341
- 2026-11-17 | Penyeragaman meta title frontend & `company_name` (`PT Euodoo Plastic`), perbaikan auto-resume slider merek `#merek` pasca tutup `#brandPreviewModal`, dan proteksi noindex total rute `/admin*` (FR-35) | T-342..T-346
- 2026-11-19 | Refaktor arsitektur berlapis Admin Controllers & Services (About, Home Content, Media Library), penegakan ESLint strict, dan perbaikan 5 temuan keamanan/keandalan | T-347..T-350

- 2026-11-19 | Refaktor arsitektur berlapis Admin Controllers & Services Batch 2 (Auth, Banner, Brand, Inquiry), penegakan ESLint strict, unit test service, dan perbaikan 4 kelompok bug keandalan/validasi | T-351..T-355

- 2026-11-19 | Refaktor arsitektur berlapis (Service layer) & penegakan ESLint strict untuk 5 Admin Controller Batch 2 (Product, ProductCategory, Lead, Post, PostCategory) | T-356..T-362
- 2026-11-19 | Refaktor arsitektur berlapis Admin Controllers & Services Batch 3 (User, Setting, ContactCMS, PageHeroBanner, Capability) + Strict ESLint & unit test | T-363..T-368
- 2026-11-20 | Refaktor arsitektur berlapis 4 public controller (Post, Page, Product, Contact) + penegakan ESLint strict & unit test service publik | T-369..T-374
- 2026-11-21 | Perbaikan galeri foto produk admin (`admin-product-form.js`, `media-picker.js`), audit `check-usage` `products.gallery_images`, multi-upload berurutan (`EuMediaUpload`) di Universal Media Picker & `/admin/media`, serta polish token, a11y, ID/EN & regresi | T-375..T-379
- 2026-11-21 | Perbaikan toolbar search mobile katalog, galeri swipe + foto utama detail produk, dan tab Deskripsi Lengkap dengan toggle admin | T-380..T-386
- 2026-11-21 | Corner wipe drawer mobile, anti-jitter header tanpa inline style, grup varian dinamis multi-pilih (CMS, PDP, WA & RFQ), serta polish ikon & dropdown admin | T-387..T-394
- 2026-11-23 | Revamp timeline sejarah /about menjadi vertikal interaktif (gaya LRT Jakarta), grouping tahun, sort Terkini/Terlama, polish mobile sticky & glow | T-395..T-402
- 2026-11-24 | Gambar penuh dinamis Why Choose Us CMS, penyeragaman dimensi dropdown admin 38px sejajar .form-input, dan unit test/Playwright | T-403..T-407
- 2026-11-24 | Revamp Carousel Latest News Beranda (.hnc-*, maks 6 slide, asimetris 16:9 + compact, autoplay 3s), kartu flat editorial (.nwl-card) 16:9 untuk /news & /news/:slug, penyeragaman panah SVG hijau, dan QA E2E Playwright 6 viewport ID/EN | T-408..T-414

- 2026-11-26 | Audit dead CSS (18 class mati, 7 duplikat) & refaktor modular CSS Admin CMS menjadi 21 berkas berurutan (`public/css/admin/*.css`), 0 raw hex di luar `admin/tokens.css`, penghapusan monolit `admin.css`, penegakan strict lint, helper `readAdminCss.js` + sinkronisasi 13 skrip QA, dan QA visual Playwright 19 rute x 5 viewport + zoom 125% | T-415..T-432

- 2026-11-26 | Audit dead CSS (70 class mati, 36 duplikat) & refaktor modular CSS Publik menjadi 25 berkas berurutan (`public/css/components/*.css`), konsolidasi token PDP, pemuatan kondisional per rute di `head.ejs`, isolasi total `login`/`403` admin, penghapusan monolit `components.css`, penegakan strict lint, helper `readPublicCss.js` + sinkronisasi 34 tes, dan QA visual/performa Playwright 11 rute (-54.3% s/d -93.6% byte CSS) | T-433..T-453

- 2026-11-26 | Batch Bug Fix Admin: migrasi ENUM status 'ditolak' pada inquiries (025), perbaikan simetri tombol & ikon modal SweetAlert2 (showAdminConfirm), serta perbaikan badge hapus galeri produk (.prod-gallery-btn-del) & token CSS admin | T-454..T-456

- 2026-11-27 | Revamp Tabs Dashboard Admin (Growing Underline hijau Euodoo pada 3 jenis tab), Bulk Delete 4 modul (`products`, `product-categories`, `posts`, `post-categories`) + migrasi nullable `products.category_id` (`026`), penyelarasan toolbar search/bulk, unit/HTTP tests, dan QA E2E Playwright | T-457..T-467

- 2026-11-27 | Penyempurnaan Hero 1:1 viewport dengan ambient pill blur hijau gelap WCAG AA, animasi scroll cue JELAJAHI aman di atas WA, perbaikan bug stale focus outline kartu berita (`.nwl-card`) pasca-klik & navigasi Back, serta QA Playwright 7 viewport ID/EN | T-468..T-471

- 2026-11-28 | Pembersihan legacy CSS header, eliminasi garis batas header-hero, peningkatan tipografi `.nav-link`, animasi drawer mobile GSAP GPU swipe-down interaktif dengan gestur swipe-up mengikuti jari, serta QA E2E Playwright 7 viewport ID/EN & audit CDP 4x CPU throttling | T-472..T-474

- 2026-11-30 | Bulk delete 3 modul admin (`inquiries`, `banners` proteksi 409 min 1 aktif, `brands` sinkron `#liveSearchInput`), migrasi dropdown paginasi admin `.eu-dd--outlined` kompak anti-clipping, drag-and-drop galeri foto produk (Pointer Events, badge urut, keyboard + `aria-live`), serta unit/HTTP/Playwright QA multi-viewport | T-475..T-485

- 2026-11-30 | Perbaikan kesimetrisan geometri & hover Counter 2x2 (`.abt-cnt-*` `grid-auto-rows: 1fr`, `0px` drift), tokenisasi & penghalusan *soft localized scrim* overlay kartu T-I-C-K-E-T (`--tkt-overlay-*` zero-blue WCAG AA), serta regression guard CSS modular & QA Playwright `/about` 6 viewport ID/EN | T-486..T-488

- 2026-12-04 | Eliminasi menyeluruh raw/fallback hex pada CSS global (`base.css`, `admin-tinymce.css`, `layout.css`), penghapusan blok footer legacy mati, isolasi `--text-inverse` admin, sinkronisasi 4 tes regresi ke token CSS, penegakan strict lint `DEFAULT_STRICT_PATHS`, dan QA visual/kontras multi-viewport | T-489..T-493

- 2026-12-04 | Polish aksesibilitas & keterbacaan: non-interaktivitas & kontras AA Why Choose Us, tombol jeda persisten marquee merek WCAG 2.2.2, scrim & state fokus AA Global CTA, batas lebar baca 680px detail berita (.nwd-prose), perbaikan tinggi peta /contact saat 0 kartu alamat aktif, serta QA Playwright multi-viewport ID/EN | T-494..T-499

- 2026-12-05 | Perbaikan scroll vertikal .abt-htl-year-nav mobile pada Timeline About (/about), kustomisasi 8 ikon SVG whitelist & label badge kartu lokasi dwibahasa pada /admin/settings + /contact, serta unit test & QA Playwright multi-viewport ID/EN | T-500..T-504

- 2026-12-07 | Fix pemetaan `pageKey` CTA Global pre-footer untuk detail produk, detail berita & 404 (`ctaPageKey`), ekstraksi komponen shared tombol urut/hapus admin `.adm-order-btn-*` (`buttons.css`), penyeragaman tombol Up/Down/Trash di Varian Produk, Tabel Ukuran Produk (`admin-size-table.js`) & Settings Menu Footer Kanan (`admin-settings-footer.js`), serta QA unit & Playwright multi-viewport (`320px`–`1440px`) ID/EN | T-505..T-509

- 2026-12-09 | Pengaturan Meta SEO dinamis 6 halaman publik + OG Image (halaman khusus Superadmin `/admin/seo-settings` dengan tab interaktif & Live Preview SERP/OG tanpa auto-append maupun DDL baru, `FR-43`), migrasi URL Bahasa Inggris ke prefix `/en/...` dengan prioritas URL menang atas cookie, redirect `301` `?lang=` & `/en/`, `sitemap.xml` & `hreflang` path bersih, lokalisasi seluruh tautan/AJAX/RFQ/redirect publik, serta QA unit, smoke & Playwright E2E multi-viewport (`320px`–`1440px`) ID/EN (`FR-44`) | T-510..T-526
- 2026-12-09 | Panel SEO terpadu 2 kolom + Live Preview SERP/OG & Media Picker `og_image` untuk Produk & Artikel (FR-45, fix Bug A1), penghapusan permanen modul Capabilities publik/admin/DB/seed/SEO (5 halaman, migrasi `027`), perbaikan fallback & partial update SEO, serta QA Playwright E2E penuh | T-527..T-546
- 2026-12-11 | SEO Content Analysis Engine Fase 1: Focus & Secondary Keywords (45 key + DDL 028), Internal SSR + `cheerio` content parser, stemming `sastrawijs` + whole-word keyphrase matcher, live score `0-100` & estimasi piksel SERP (`>580px`), *Cannibalization Guard* lintas halaman, dan QA E2E Playwright multi-viewport (`320px-1440px`) | T-547..T-557
- 2026-12-14 | SEO Content Analysis Fase 2 & Technical SEO: Mesin Readability dwibahasa (ID/EN, 5 check + guard `< 3` kalimat), audit sebaran keyphrase & tautan internal/eksternal, perluasan *Cannibalization Guard* lintas draft/nonaktif, tab WAI-ARIA SEO/Readability bertoken CSS + simetri i18n, pelengkapan JSON-LD dinamis 7 tipe rute publik (ID/EN) & paritas `canonical`/`hreflang`/`/sitemap.xml`, serta QA E2E Playwright multi-viewport (`320px-1440px`) | T-558..T-566
- 2026-12-14 | Hardening Keamanan Admin, Storage, `.htaccess` & Anti-XSS: migrasi sesi stateful MySQL (`express-session` + `express-mysql-session` + pencabutan instan logout/ganti password/ubah user/hapus akun), pembatasan path `LocalStorageDriver.delete()`/`readFaviconSourceBuffer()` + validasi `image_url`/`SettingValidationError` + `deleteOrphanUploadFile()`, proteksi `404` dotfile & backend `.htaccess` + pengecualian AutoSSL, anti-XSS `showAdminAlert`/`showAdminConfirm`/`showAdminToast` & escape `size-table.ejs`, serta unit test `node:test` & Playwright E2E multi-viewport | T-567..T-574
- 2026-12-15 | Hardening keamanan menyeluruh: CSP tanpa `'unsafe-inline'`, upgrade `multer` 2.x & blocking CI audit, anti-enumerasi login & `recordFailedAttempt` atomik, POST-only logout, CSRF `timingSafeEqual` tanpa query string, serta validasi magic bytes upload | T-575..T-592
- 2026-12-17 | Security hardening (generalLimiter, TRUST_PROXY, validasi Zod terpusat, masking error seluruh admin controller, bcrypt cost 12 + transparent rehash, sanitasi baca artikel, noopener admin), fix double decode toast %, dan hapus modul/tabel legacy leads (migrasi 030) | T-593..T-608
- 2026-12-17 | Tabulasi Growing Underline 3 tab form artikel & 4 tab hero banners, hapus permanen fitur & kolom DB overlay_opacity, serta overlay lokal hero 4 sub-halaman publik ala homepage | T-609..T-617
- 2026-12-18 | Hardening karakter URL hero banner, stabilitas unit test tanpa DB di CI, penghapusan .ico Media/Favicon, perbaikan artikel scheduled/parsial, serta validasi duplikat slug & 301 redirect produk | T-618..T-628
- 2026-12-19 | Task per file (.agents/tasks/), daftar 3-TASKS ringkas, tier diseragamkan, skill task-euodoo dipangkas | T-629..T-634
- 2026-12-19 | Tambah bulk delete in-memory editor variasi & tabel ukuran produk admin serta upgrade transisi animasi GSAP interruptible Hero Banner homepage | T-635..T-640
- 2026-12-22 | Hardening TRUST_PROXY fail-fast produksi, validasi SESSION_SECRET opsional produksi, eliminasi double query auth admin, blokir direktori validators di .htaccess, dan perbaikan redirect/429 bilingual leadLimiter | T-641..T-644
- 2026-12-22 | Sinkronisasi autoplay & trackbar hero slider, optimasi query SQL SEO cannibalization & streaming CSV berbatas (FR-56), aktivasi toggle whatsapp_floating_enabled, whitelist ?error= login admin, dan penghapusan total JWT legacy | T-645..T-657
- 2026-12-23 | Redesign footer publik 2 kolom tanpa kotak berstandar WCAG AA, hapus tautan UI Sitemap, & tambah halaman dwibahasa Terms & Conditions serta Privacy Policy (FR-57, FR-58) | T-658..T-663
- 2026-12-28 | Stabilitas tab modal Media Picker, async tab/paginasi 25 & bulk delete Media Library (FR-59, FR-60), ekstraksi page-media.css, serta polish hover GPU-only & overlay hijau kategori beranda | T-664..T-670
- 2026-12-28 | Overlay hero sub-halaman hijau cerah ringan (--page-hero-*), penataan gap desktop & headline WCU, serta animasi GSAP GPU-only bullet ring & hover ikon daun WCU | T-671..T-675
- 2026-12-31 | Perbaikan header solid & spacing 404, bug fokus non-keyboard skip-link, SweetAlert2 validasi & cooldown rate limit 429 login admin, serta animasi dual-ring ripple GPU-composited floating WhatsApp | T-676..T-680
