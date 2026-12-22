Status: ACTIVE | Terakhir diverifikasi: 2026-12-17 | Kode: controllers/public/seoController.js, middleware/seoMiddleware.js, middleware/rateLimiter.js, utils/seoSchemaBuilder.js, utils/sitemapGenerator.js

# PRD: Modul SEO & Keamanan (SEO & Security)

## 1. Ringkasan & Ruang Lingkup
Modul SEO & Keamanan menjamin keterindeksan optimal situs pada mesin pencari internasional/lokal, penegakan metadata terstruktur (JSON-LD), URL multi-bahasa bersih, serta perlindungan aplikasi dari serangan spam, brute-force, dan injeksi data. Pengaturan panel SEO CMS (`FR-43`, `FR-45`) dirinci di [prd/settings-seo.md](settings-seo.md), dan mesin analisis konten (`FR-46..FR-50`) di [prd/seo-analyzer.md](seo-analyzer.md).

---

## 2. Functional Requirements

### FR-20: Pengelolaan Metadata SEO per Entitas Konten
- Setiap entitas publik (Produk, Artikel Berita, Halaman Statis) memiliki field konfigurasi SEO mandiri di CMS:
  - Meta Title (ID/EN, max 70 karakter). Pembentukan `<title>` default, `home.meta_title_fallback`, `og:site_name`, `Organization.name`, serta halaman 404/error publik diseragamkan menggunakan merek `PT Euodoo Plastic`. Pada detail produk/berita, custom `meta_title_id`/`meta_title_en` yang diisi dirender persis apa adanya tanpa auto-append `| PT Euodoo Plastic` (fallback ke `Nama/Judul | PT Euodoo Plastic` bila kosong).
  - Meta Description (ID/EN, max 160 karakter).
  - Open Graph Image (URL gambar pratinjau media sosial 1200x630).
  - Canonical URL untuk mencegah duplikasi konten.
  - Petunjuk Robots (`index, follow` atau `noindex, nofollow`).
- Middleware SEO menginjeksi `<title>`, `<meta name="description">`, Open Graph (`og:title`, `og:description`, `og:image`, `og:url`), Twitter Card, serta `hreflang` (`id`, `en`, `x-default`) berbasis path bersih (`/en/...`).

### FR-21: Generator Otomatis Sitemap.xml & Robots.txt
- `/sitemap.xml`: XML dinamis seluruh URL aktif statis, produk, dan artikel versi ID & EN (`/en/...`) lengkap dengan `lastmod` dan `xhtml:link` alternate timbal balik (`id`, `en`, `x-default`) tanpa `?lang=` dan tanpa `/admin`. Seluruh `<loc>` dan `xhtml:link` wajib selaras karakter-per-karakter dengan `<link rel="canonical">` & `hreflang` pada output HTML publik.
- `/robots.txt`: mengizinkan rute publik, mempertahankan `Disallow: /admin` & `Disallow: /admin/*`, serta merujuk sitemap berbasis `resolveBaseUrl`.

### FR-44: URL Multi-Bahasa Prefix `/en/...` & Hreflang Path Bersih
- ID memakai URL tanpa prefix; EN memakai prefix `/en/...` (`/en`, `/en/products`, `/en/products/:slug`, `/en/about`, `/en/news`, `/en/news/:slug`, `/en/contact`).
- URL selalu menang atas cookie (`/` selalu ID, `/en` selalu EN); `GET`/`HEAD` `?lang=en|id` redirect **301** ke path bersih target; `/lang/:code` redirect **302** ke padanan path bahasa target (anti-open-redirect).
- `<html lang>`, `canonical`, `hreflang` (`id`, `en`, `x-default`), `og:url`, JSON-LD seluruh 7 tipe rute publik, `/sitemap.xml`, switcher ID/EN, seluruh tautan internal publik, filter AJAX produk/berita, form RFQ (CSRF + Turnstile utuh), dan redirect 301 slug berita konsisten mempertahankan bahasa aktif. `/admin/*` tetap tanpa `/en` dan `noindex` (`FR-35`).

### FR-35: Proteksi Noindex Total Area Admin (`/admin`, `/admin/login`, `/admin/*`)
- Seluruh rute dan respons `/admin`, `/admin/login`, dan `/admin/*` (halaman login, dashboard, modul CMS, halaman 401/403/429/404/500, penolakan CSRF HTML/JSON pada `/admin/*`, JSON API admin, serta ekspor CSV) wajib mengirim HTTP header `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`.
- Seluruh template head admin (`views/admin/login.ejs`, `views/partials/admin-header.ejs`, `views/admin/403.ejs`) serta respons HTML fallback error/CSRF untuk jalur `/admin*` wajib menyertakan `<meta name="robots" content="noindex, nofollow">`.
- Middleware SEO otomatis menetapkan `res.locals.seo.robots = 'noindex, nofollow'` untuk seluruh path `/admin` dan `/admin/*` tanpa menyuntikkan skema JSON-LD publik.
- Aturan `Disallow: /admin` dan `Disallow: /admin/*` pada `/robots.txt` tetap dipertahankan, `/sitemap.xml` bebas rute `/admin`, dan seluruh template publik tidak memuat tautan `/admin`.

### JSON-LD Structured Data (7 Tipe Rute Publik ID & EN)
- Menginjeksi skema data terstruktur Schema.org berbasis JSON-LD dinamis pada `<head>` tanpa mengubah layout maupun DOM visual halaman publik:
  - **Beranda (`/` & `/en`):** Skema `Organization` & `WebSite` dwibahasa (`inLanguage`, `url`, `description` sadar bahasa).
  - **Halaman Statis lain (ID & EN):** `AboutPage` (`/about`), `CollectionPage` (`/products`, `/news`), dan `ContactPage` (`/contact`).
  - **Detail Produk (`/products/:slug` & `/en/products/:slug`):** Skema `Product` (nama, deskripsi, merek dinamis dari `settings`, gambar, kategori) + `BreadcrumbList` dinamis.
  - **Detail Berita (`/news/:slug` & `/en/news/:slug`):** Skema `Article` (judul, tanggal publikasi/modifikasi, `mainEntityOfPage`, `author.name`, `publisher.name`, dan `publisher.logo.url` dinamis dari `settings` tanpa path hardcode `/images/logo.png`) + `BreadcrumbList` dinamis.

### Proteksi Keamanan Aplikasi
- **Cross-Site Request Forgery (CSRF):** Validasi token CSRF konstan-waktu (`timingSafeEqual`) pada seluruh permintaan metode mutasi (`POST`, `PUT`, `DELETE`) melalui field body `_csrf` atau header `X-CSRF-Token` tanpa dukungan parameter query string `?_csrf=`.
- **Content Security Policy (CSP):** Penegakan CSP Helmet ketat tanpa `'unsafe-inline'` pada `scriptSrc` maupun `scriptSrcAttr` di seluruh halaman publik dan admin.
- **Rate Limiting (`FR-51`):** Login Admin maks 5 gagal/IP/15 mnt; Form Kontak/RFQ maks 3/IP/10 mnt (redirect/JSON 429 sadar prefiks `/en` sesuai `FR-44` `[PENDING T-641]`); rute publik (`/products?search=...`, `/news?search=...`) dibatasi `generalLimiter` 120 req/mnt tanpa aset statis, memakai `MemoryStore` (Passenger 1 worker) & `TRUST_PROXY` eksplisit di produksi (fail-fast bila kosong/invalid; non-prod `false` `[PENDING T-641]`).
- **Validasi Skema & Masking Error Admin (`FR-52`):** Endpoint kritis (`login`, `users`, `contact`, `settings`, `posts`, `products`) wajib lolos validasi skema terpusat (tipe, panjang, sandi <= 72 byte UTF-8, URL bebas `javascript:`/`data:`/`//`); seluruh controller admin me-masking `err.message` internal sambil mempertahankan pesan validasi bisnis terkendali.
- **Cloudflare Turnstile CAPTCHA:** Verifikasi token interaktif tak kasat mata (*invisible CAPTCHA*) pada pengiriman formulir kontak publik.
- **Sanitasi HTML Anti-XSS:** Pembersihan kode berbahaya pada seluruh input teks dan konten rich text editor TinyMCE, baik saat simpan maupun saat baca (`news-detail`, `product-detail`).

---

## 3. Keputusan Desain & Fungsional Terkunci

| Keputusan | Alasan 1 Kalimat | Tanggal |
| :--- | :--- | :--- |
| **Sitemap XML Dinamis Terkoneksi Database** | Memastikan setiap produk dan artikel baru langsung terindeks mesin pencari tanpa pembaruan file manual. | 2026-09-29 |
| **Proteksi Cloudflare Turnstile** | Melindungi tim penjualan dari spam formulir RFQ tanpa membebani pengguna seperti CAPTCHA gambar. | 2026-10-06 |
| **Penegakan Tag Hreflang Dwibahasa** | Mencegah penalti mesin pencari atas halaman berstruktur serupa dalam dua bahasa (ID & EN). | 2026-09-29 |
| **Penyeragaman Identitas Meta Title `PT Euodoo Plastic`** | Menyatukan konsistensi merek pada `<title>`, `og:site_name`, fallback error, dan `settings.company_name`. | 2026-11-17 |
| **Proteksi Berlapis `X-Robots-Tag` + `Disallow: /admin` (FR-35)** | Menutup crawling sekaligus menjamin seluruh respons `/admin/*` menolak pengindeksan mesin pencari. | 2026-11-17 |
| **URL Multi-Bahasa Prefix `/en/...` & URL Menang atas Cookie (FR-44)** | Mengikuti standar Google Search Central dan menjamin URL konsisten lewat redirect 301 dari `?lang=`. | 2026-12-07 |
| **Pelengkapan JSON-LD Seluruh 7 Tipe Rute Publik (ID & EN)** | Memberikan struktur data Schema.org penuh (`WebSite`, `Article` dinamis, `BreadcrumbList`, halaman statis) tanpa risiko regresi visual. | 2026-12-12 |
