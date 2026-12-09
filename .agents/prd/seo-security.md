Status: ACTIVE | Terakhir diverifikasi: 2026-12-09 | Kode: controllers/public/seoController.js, middleware/seoMiddleware.js, middleware/rateLimiter.js

# PRD: Modul SEO & Keamanan (SEO & Security)

## 1. Ringkasan & Ruang Lingkup
Modul SEO & Keamanan menjamin keterindeksan optimal situs pada mesin pencari internasional/lokal, penegakan metadata terstruktur, serta perlindungan aplikasi dari serangan spam, brute-force, dan injeksi data.

---

## 2. Functional Requirements

### FR-20: Pengelolaan Metadata SEO per Entitas Konten
- Setiap entitas publik (Produk, Artikel Berita, Halaman Statis) memiliki field konfigurasi SEO mandiri di CMS:
  - Meta Title (ID/EN, max 70 karakter). Pembentukan `<title>` default, `home.meta_title_fallback`, `og:site_name`, `Organization.name`, serta halaman 404/error publik diseragamkan menggunakan merek `PT Euodoo Plastic`. Pada detail produk/berita, custom `meta_title_id`/`meta_title_en` yang diisi dirender persis apa adanya tanpa auto-append `| PT Euodoo Plastic` (fallback ke `Nama/Judul | PT Euodoo Plastic` bila kosong) `[PENDING T-529]`.
  - Meta Description (ID/EN, max 160 karakter).
  - Open Graph Image (URL gambar pratinjau media sosial 1200x630).
  - Canonical URL untuk mencegah duplikasi konten.
  - Petunjuk Robots (`index, follow` atau `noindex, nofollow`).
- Middleware SEO menginjeksi `<title>`, `<meta name="description">`, Open Graph (`og:title`, `og:description`, `og:image`, `og:url`), Twitter Card, serta `hreflang` (`id`, `en`, `x-default`) berbasis path bersih (`/en/...`).

### FR-21: Generator Otomatis Sitemap.xml & Robots.txt
- `/sitemap.xml`: XML dinamis seluruh URL aktif statis, produk, dan artikel versi ID & EN (`/en/...`) lengkap dengan `lastmod` dan `xhtml:link` alternate timbal balik (`id`, `en`, `x-default`) tanpa `?lang=` dan tanpa `/admin`.
- `/robots.txt`: mengizinkan rute publik, mempertahankan `Disallow: /admin` & `Disallow: /admin/*`, serta merujuk sitemap berbasis `resolveBaseUrl`.

### FR-43: Meta Title, Description (ID/EN), & OG Image 5 Halaman Publik `[PENDING T-537]`
- Halaman admin khusus **`SEO Settings`** di `/admin/seo-settings` (khusus Superadmin, tabel `settings`, tanpa DDL baru) untuk **5 halaman**: **Homepage**, **Products**, **About Us**, **News**, dan **Contact** (25 key; slot Capabilities dihapus).
- Per halaman: **Meta Title (ID/EN)** maks `70` char, **Meta Description (ID/EN)** maks `160` char, dan **OG Image** opsional via Universal Media Picker (`1200x630`), lengkap dengan live counter dan sanitasi HTML.
- Meta Title kustom dirender **persis apa adanya** (tanpa auto-append `| PT Euodoo Plastic`); field kosong otomatis fallback ke default sistem. Nilai dinamis mengisi `<title>`, `meta[name="description"]`, `og:*` (URL absolut `og:image`), dan `twitter:*` tanpa menimpa detail `/products/:slug` & `/news/:slug`.

### FR-44: URL Multi-Bahasa Prefix `/en/...` & Hreflang Path Bersih
- ID memakai URL tanpa prefix; EN memakai prefix `/en/...` (`/en`, `/en/products`, `/en/products/:slug`, `/en/about`, `/en/news`, `/en/news/:slug`, `/en/contact`) `[PENDING T-534]`.
- URL selalu menang atas cookie (`/` selalu ID, `/en` selalu EN); `GET`/`HEAD` `?lang=en|id` redirect **301** ke path bersih target; `/lang/:code` redirect **302** ke padanan path bahasa target (anti-open-redirect).
- `<html lang>`, `canonical`, `hreflang` (`id`, `en`, `x-default`), `og:url`, JSON-LD (`Organization` di `/` & `/en`, `Product`, `Article`), `/sitemap.xml`, switcher ID/EN, seluruh tautan internal publik, filter AJAX produk/berita, form RFQ (CSRF + Turnstile utuh), dan redirect 301 slug berita konsisten mempertahankan bahasa aktif. `/admin/*` tetap tanpa `/en` dan `noindex` (`FR-35`).

### FR-45: Panel SEO Terpadu (OG Image, Counter 70/160, & Live Preview) Produk & Artikel `[PENDING T-527..T-533]`
- Form tambah/edit Produk (`/admin/products/create`, `/admin/products/:id/edit`) dan Artikel (`/admin/posts/create`, `/admin/posts/:id/edit`) memakai blok Pengaturan SEO 2 kolom (1 kolom `<= 1024px`) seragam `/admin/seo-settings`: kiri form `Judul SEO (ID/EN)` (`<= 70` char + counter), `Deskripsi SEO (ID/EN)` (`<= 160` char + counter), dan `Gambar OG (1200x630)` via Universal Media Picker; kanan **Pratinjau Langsung** (Google SERP + Social OG Card + toggle `ID`/`EN`) yang sinkron real-time dari field konten form saat field SEO kosong.
- Memakai kolom DB existing (`meta_title_*`, `meta_description_*`, `og_image`) tanpa migrasi DDL baru, dengan validasi klien + sanitasi & whitelist server-side.

### FR-35: Proteksi Noindex Total Area Admin (`/admin`, `/admin/login`, `/admin/*`)
- Seluruh rute dan respons `/admin`, `/admin/login`, dan `/admin/*` (halaman login, dashboard, modul CMS, halaman 401/403/429/404/500, penolakan CSRF HTML/JSON pada `/admin/*`, JSON API admin, serta ekspor CSV) wajib mengirim HTTP header `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` agar tidak diindeks oleh mesin pencari mana pun.
- Seluruh template head admin (`views/admin/login.ejs`, `views/partials/admin-header.ejs`, `views/admin/403.ejs`) serta respons HTML fallback error/CSRF untuk jalur `/admin*` wajib menyertakan `<meta name="robots" content="noindex, nofollow">`.
- Middleware SEO otomatis menetapkan `res.locals.seo.robots = 'noindex, nofollow'` untuk seluruh path `/admin` dan `/admin/*` tanpa menyuntikkan skema JSON-LD publik.
- Aturan `Disallow: /admin` dan `Disallow: /admin/*` pada `/robots.txt` tetap dipertahankan, `/sitemap.xml` bebas rute `/admin`, dan seluruh template publik tidak memuat tautan `/admin`.

### JSON-LD Structured Data
- Menginjeksi skema data terstruktur Schema.org berbasis JSON-LD pada setiap template view:
  - Beranda: Skema `Organization` & `WebSite`.
  - Halaman Produk: Skema `Product` (nama, deskripsi, merek, gambar, spesifikasi).
  - Halaman Berita: Skema `Article` (judul, tanggal publikasi, penulis, gambar).

### Proteksi Keamanan Aplikasi
- **Cross-Site Request Forgery (CSRF):** Validasi token CSRF pada seluruh permintaan metode mutasi (`POST`, `PUT`, `DELETE`).
- **Rate Limiting:**
  - Login Admin: maksimal 5 percobaan gagal per IP/akun dalam 15 menit.
  - Pengiriman Formulir Kontak/RFQ: maksimal 10 submisi per IP dalam 15 menit guna mencegah spam bot.
- **Cloudflare Turnstile CAPTCHA:** Verifikasi token interaktif tak kasat mata (*invisible CAPTCHA*) pada pengiriman formulir kontak publik.
- **Sanitasi HTML Anti-XSS:** Pembersihan kode berbahaya pada seluruh input teks dan konten rich text editor TinyMCE.

---

## 3. Keputusan Desain & Fungsional Terkunci

| Keputusan | Alasan 1 Kalimat | Tanggal |
| :--- | :--- | :--- |
| **Sitemap XML Dinamis Terkoneksi Database** | Memastikan setiap produk dan artikel baru langsung terindeks mesin pencari tanpa perlu pembaruan file manual. | 2026-09-29 |
| **Proteksi Cloudflare Turnstile** | Melindungi tim penjualan dari serangan spam formulir RFQ tanpa membebani pengalaman pengguna seperti CAPTCHA gambar tradisional. | 2026-10-06 |
| **Penegakan Tag Hreflang Dwibahasa** | Mencegah penalti mesin pencari atas halaman berstruktur serupa dalam dua bahasa (ID & EN). | 2026-09-29 |
| **Penyeragaman Identitas Meta Title `PT Euodoo Plastic`** | Menyatukan konsistensi merek pada `<title>`, `og:site_name`, fallback error, dan `settings.company_name` tanpa mengubah perilaku custom `meta_title` produk/berita. | 2026-11-17 |
| **Proteksi Berlapis `X-Robots-Tag` + `Disallow: /admin` (FR-35)** | Menutup akses crawling (`robots.txt`) sekaligus menjamin seluruh respons `/admin/*` (termasuk error/CSRF/API/CSV) menolak pengindeksan mesin pencari. | 2026-11-17 |
| **Meta SEO + OG Image 5 Halaman & Entitas Tanpa Auto-Append (FR-43, FR-45)** | Memberi tim CMS kendali penuh judul `<= 70` char, deskripsi `<= 160` char, OG Image via Media Picker, serta Live Preview SERP/OG yang 100% sinkron dengan output publik tanpa migrasi DDL baru. | 2026-12-09 |
| **URL Multi-Bahasa Prefix `/en/...` & URL Menang atas Cookie (FR-44)** | Mengikuti standar Google Search Central, aman dari bentrok `:slug`, dan menjamin URL konsisten bagi crawler, cache, dan share link lewat redirect 301 dari `?lang=`. | 2026-12-07 |
