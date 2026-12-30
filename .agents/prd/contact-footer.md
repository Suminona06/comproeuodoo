Status: ACTIVE | Terakhir diverifikasi: 2026-12-28 | Kode: views/public/contact.ejs, views/partials/contact/*.ejs, views/partials/footer.ejs, views/partials/cta-global.ejs

# PRD: Modul Kontak, Footer & WhatsApp (Contact, Footer & WhatsApp)

## 1. Ringkasan & Ruang Lingkup
Modul Kontak & Footer menangani saluran komunikasi konversi prospek B2B, penanganan formulir Request for Quotation (RFQ), floating button WhatsApp, navigasi penutup footer, dan banner pre-footer call-to-action di seluruh situs.

---

## 2. Functional Requirements

### FR-14: Halaman Kontak Publik & Formulir RFQ (`/contact`)
- Antarmuka kontak dua kolom di `/contact` melalui *thin page* `views/public/contact.ejs` (`.page-hero.page-hero--has-bg` dengan `<img class="page-hero-bg-img" fetchpriority="high">`, `.page-hero-scrim` overlay hijau cerah tipis + top scrim navbar, dan `.page-hero-inner` scrim kontras lokal ringan) mengorkestrasikan partial `status-alerts.ejs`, `rfq-form.ejs`, dan `locations-map.ejs` tanpa inline style/script/komentar HTML, dengan teks fallback & validasi dari `t('contact.*')` (`locales/id.json` & `locales/en.json`):
  1. **Kolom Kiri - Formulir RFQ Terisolasi (`.cf-*`):**
     - Input: Nama (`name`, required, max 100), Perusahaan (`company`, optional, max 100), Email Bisnis (`email`, required, max 100), Telepon/WA (`phone`, required, 7–30 char), Produk Terkait (`product_id` auto-select), Estimasi Kuantitas (`quantity`, max 100), Jenis Permintaan (`type`: RFQ / Kemitraan Distributor / Umum), dan Pesan Detail (`message`, required, 10–3000 char).
     - Konteks Varian Produk (`.cf-var-*`): menerima parameter varian dari PDP, menampilkan chip terpilih yang dapat dihapus/dipilih ulang sesuai produk aktif pada `product_id` (reset/sinkron otomatis), dan tersimpan bersama inquiry.
     - Validasi interaktif terlokalisasi serta proteksi anti-spam (CSRF, honeypot, Cloudflare Turnstile).
  2. **Kolom Kanan - Dual Lokasi Kantor & Peta Google Maps:**
     - **Kartu Head Office Jakarta:** Ikon & badge dinamis (`FR-29`), alamat, telepon, fax, dan email kantor pusat; kondisional saat `office_card_visible = '1'`.
     - **Kartu Factory Bandung:** Ikon & badge dinamis (`FR-29`), alamat pabrik, hotline, fax, email, dan jam operasional (fallback `t('contact.*')`); kondisional saat `factory_card_visible = '1'`.
     - **Sematan Google Maps Responsif (`.cf-maps-wrap`):** Iframe peta pabrik (`loading="lazy"`). Jika kedua kartu dinonaktifkan, peta mengisi penuh kolom tanpa celah kosong atau *layout shift*.

### FR-15: Floating Button WhatsApp & Pengaturan WA Global
- Tombol mengambang persisten di sudut kanan bawah seluruh halaman publik (`views/partials/whatsapp-btn.ejs`) menuju `https://wa.me/<nomor_terpilih>?text=<pesan>` berbasis SSR *weighted rolling*, salam pembuka dwibahasa, dan fallback otomatis ke nomor tunggal legacy; hanya dirender saat `whatsapp_floating_enabled` aktif (default `'1'`, tidak dirender saat `'0'`).
- **Animasi Dual-Ring Ripple `[PENDING T-680]`:** Tombol menampilkan efek dual-ring ripple halus berulang tiap ~2.8–3 detik (stagger ~1.4 detik) di belakang tombol lintas desktop & mobile, berhenti saat hover/focus, nonaktif total pada `prefers-reduced-motion: reduce`, dan bebas konflik scroll/layout maupun `.hero-explore-indicator`.

### FR-24: Kendali Visibilitas Kartu Alamat Dual Lokasi di Publik
- Visibilitas kartu Head Office dan Factory dikendalikan independen via `office_card_visible` & `factory_card_visible`. Pada footer (`views/partials/footer.ejs`), jika keduanya nonaktif, `.ft-offices` tidak dirender ke DOM.

### FR-25: Distribusi Rolling Floating WhatsApp Multi-Nomor Berbasis Persentase
- Distribusi prospek B2B ke multi-nomor sales berdasarkan bobot integer kumulatif (total wajib 100%) saat SSR; hanya nomor terpilih yang dicetak ke DOM publik dan tooltip memakai teks standar dwibahasa.

### FR-26: Standardisasi Overlay Hijau Cerah Ringan Hero Banner Sub-Page
- Overlay hero 4 sub-halaman publik (`/about`, `/products`, `/news`, `/contact`) pada `.page-hero.page-hero--has-bg` menampilkan foto latar jernih/terang dengan `<img class="page-hero-bg-img">` (tanpa inline `style=`), overlay penuh gradasi hijau cerah tipis setara karakter `--hcat-scrim-hover` + top scrim tipis navbar (`.page-hero-scrim`), serta scrim kontras sangat tipis terlokalisasi di zona teks/breadcrumb (`.page-hero-inner::before`, menggantikan blob gelap `--hero-ambient-green`) disertai `text-shadow` memadai sehingga navbar transparan, breadcrumbs, judul, deskripsi, dan CTA memenuhi WCAG AA (`>= 4.5:1` teks normal, `>= 3.0:1` teks besar) di mobile (`320-768px`) & desktop (`1024-1440px`) pada foto terang maupun gelap. `.page-hero` tanpa foto latar (seperti `views/public/legal.ejs`) tetap solid dan tidak terdampak; Hero Homepage dibekukan. Fitur lama `overlay_opacity` dihapus permanen (`archive/removed-hero-overlay-opacity.md`).

### FR-29: Kustomisasi Ikon & Label Badge Kartu Lokasi Kontak (`/contact`)
- Kedua kartu lokasi di `/contact` (Head Office & Factory) merender ikon SVG terkurasi berbasis *whitelist* server dari CMS dengan bawaan **`building`** (Head Office) dan **`factory`** (Factory, menggantikan ikon *briefcase*).
- Teks badge kartu (Head Office: `badge-primary`, Factory: `badge-success`) dapat dikustomisasi dwibahasa (ID & EN, maks `60` karakter) melalui `/admin/settings`. Bila kosong pada bahasa aktif, sistem fallback ke `t('contact.badge_head_office')` / `t('contact.badge_factory')`.
- Pengaturan ikon & badge ini **hanya berlaku di halaman `/contact`**; Footer Global (`views/partials/footer.ejs`) dan Homepage (`views/public/index.ejs`) tetap dibekukan.

### Global Pre-Footer Call to Action (`.sec-cta`)
- Banner pra-footer (`views/partials/cta-global.ejs`) menampilkan headline konsultasi B2B dan 2 tombol aksi (Katalog `/products` & Sales WhatsApp), dikendalikan per halaman via `global_cta_pages_json`.
- **Kontras & Fokus WCAG AA:** Teks `#global-cta .cta-card-title` & `.cta-card-sub` wajib `>= 4.5:1` di seluruh lebar kartu (termasuk atas `--trans-cta-gradient`) pada default, `:hover` (`@media (hover: hover)`), dan `:focus-visible` (indikator fokus `>= 3:1`).

### Master Site Footer (`.site-footer`)
- Spesifikasi lengkap Footer Global Publik (`.ft-desc` `FR-27`, menu kanan `0–4` item `FR-28`, `.ft-offices` `FR-24`, `.ft-office-card`, media sosial) berada di [prd/footer.md](footer.md). Homepage `views/public/index.ejs` dibekukan.

---

## 3. Keputusan Desain & Fungsional Terkunci

| Keputusan | Alasan 1 Kalimat | Tanggal |
| :--- | :--- | :--- |
| **Penghapusan Kartu WhatsApp di Body `/contact`** | Mencegah kanibalisasi formulir RFQ resmi agar prospek tersimpan di database. | 2026-10-15 |
| **Fax & Email Dual Lokasi Terpisah** | Membedakan korespondensi administratif Head Office vs logistik Factory. | 2026-10-15 |
| **Isolasi CSS Form Kontak (`.cf-*`)** | Mencegah kebocoran styling ke beranda dan dashboard admin. | 2026-10-15 |
| **Single Source of Truth Alamat & Kontak** | Mengeliminasi inkonsistensi kontak antar `/contact`, footer, dan WA. | 2026-10-15 |
| **Visibilitas Kartu Alamat Terpisah** | Memungkinkan penyembunyian tiap kartu tanpa celah kosong atau *layout shift*. | 2026-10-30 |
| **Rotasi Rolling WA SSR Berbobot** | Membagi beban sales proporsional tanpa membocorkan daftar nomor ke DOM. | 2026-10-30 |
| **Overlay Hijau Cerah Ringan Hero Sub-Page (1a)** | Menyamakan karakter hijau cerah ringan ala `--hcat-scrim-hover` pada 4 sub-halaman dengan scrim kontras lokal ringan & isolasi `.page-hero--has-bg` agar WCAG AA tetap aman dan halaman legal solid. | 2026-12-28 |
| **Ikon Whitelist & Badge Kartu Kontak Khusus `/contact`** | Memberi fleksibilitas branding kartu lokasi dwibahasa secara aman tanpa mengubah tata letak Footer global. | 2026-12-05 |
