Status: ACTIVE | Terakhir diverifikasi: 2026-12-18 | Kode: controllers/admin/settingController.js, views/admin/settings/, models/settingModel.js

# PRD: Modul Pengaturan Situs (Site Settings)

## 1. Ringkasan & Ruang Lingkup
Modul Pengaturan Situs berfungsi sebagai pusat kendali variabel global aplikasi yang mengatur identitas korporat, aset branding, kontak resmi dual lokasi, tautan dan visibilitas media sosial, serta parameter WhatsApp.

---

## 2. Functional Requirements

### FR-22: Pengelolaan Pengaturan Global di CMS
- Dikelola melalui antarmuka khusus di `/admin/settings` (khusus peran Superadmin).
- Fitur konfigurasi terbagi dalam 4 kelompok:
  1. **Identitas & Branding Perusahaan:**
     - Nama Perusahaan (`company_name`, default resmi `PT Euodoo Plastic`), Tagline Perusahaan dwibahasa (`company_tagline_id`, `company_tagline_en`).
     - Unggah/Pilih Favicon Situs (`site_favicon`): sumber wajib gambar raster (`PNG`, `JPG`, `WebP`; berkas `.ico` ditolak HTTP `400`) khusus **simbol logo persegi `1:1` tanpa teks** dengan fallback ke Logo Utama bila kosong. Sistem menjaga proporsi asli (`fit: 'contain'`, latar transparan) dan menghasilkan paket PNG (`16`, `32`, `180`, `192`, `512` px) tanpa *silent failure*.
     - Unggah Logo Header (`site_logo_header`): logo berlatar transparan untuk bilah navigasi atas.
     - Unggah Logo Footer (`site_logo_footer`): logo dengan kontras tinggi untuk latar belakang hijau gelap footer.
  2. **Kontak & Alamat Dual Lokasi Resmi:**
     - **Head Office Jakarta:** Nama kantor (`office_name_*`), alamat (`office_address`), telepon (`office_phone`), fax (`office_fax`), email (`office_email`), ikon & badge kartu kontak (`office_card_icon`, `office_badge_*` `FR-30`), serta toggle visibilitas (`office_card_visible`, default `'1'`).
     - **Factory Bandung:** Nama pabrik (`factory_name_*`), alamat (`factory_address`), hotline (`factory_phone`), fax (`factory_fax`), email (`factory_email`), jam operasional (`factory_working_hours_*`), ikon & badge kartu kontak (`factory_card_icon`, `factory_badge_*` `FR-30`), serta toggle visibilitas (`factory_card_visible`, default `'1'`).
     - URL Embed Google Maps resmi (`google_maps_embed` / `contact_maps_embed_url`).
  3. **Visibilitas Media Sosial Dinamis:**
     - Konfigurasi URL dan toggle aktif/nonaktif independen untuk 4 platform: Facebook (`social_facebook_url`, `social_facebook_visible`), Instagram (`social_instagram_url`, `social_instagram_visible`), LinkedIn (`social_linkedin_url`, `social_linkedin_visible`), dan YouTube (`social_youtube_url`, `social_youtube_visible`).
     - Ikon media sosial di footer hanya tampil jika toggle visibilitas bernilai aktif (`1`).
  4. **Pengaturan Layanan WhatsApp:**
     - Toggle switch *"Tampilkan Tombol WhatsApp Melayang"* (`whatsapp_floating_enabled`, default `'1'` aktif) untuk menyembunyikan tombol melayang sementara tanpa menghapus nomor (`[PENDING T-650]`).
     - Nomor resmi WhatsApp (`whatsapp_number`), format internasional (`whatsapp_formatted_number`), repeater multi-nomor rolling (`whatsapp_numbers_json`, total bobot wajib 100%, label internal), pesan salam (`whatsapp_default_message`, `whatsapp_default_message_en`), dan tema tombol (`whatsapp_button_theme`).

### FR-23: Manajemen Konten Footer Publik (`/admin/settings`)
- Kartu konfigurasi **Konten Footer Publik** pada `/admin/settings` (khusus Superadmin) menggunakan antarmuka Bahasa Indonesia baku:
  1. **Deskripsi Footer Dwibahasa:** Input teks deskripsi Bahasa Indonesia (`footer_desc_id`) dan Bahasa Inggris (`footer_desc_en`) dengan batas maksimal `350` karakter per bahasa dan penghitung karakter langsung, terpisah sepenuhnya dari `meta_description_*` SEO global.
  2. **Repeater Menu Footer Kanan (`0–4` Item):** Pengelola daftar tautan dinamis (`footer_nav_links_json`) sebanyak `0` hingga maksimal `4` item dengan field **Label (ID)** (`<= 80` char), **Label (EN)** (`<= 80` char), **URL Tujuan** (`<= 255` char; mendukung path internal `/...` / `#...` maupun URL eksternal `https://...` / `http://...`), 3 tombol ikon kotak seragam **Naik, Turun, dan Hapus** (`.adm-order-btn-*` mengikuti `FR-29` di `prd/admin-ui.md`, tanpa teks tampak, disertai `aria-label` & `title` dinamis per indeks serta pemulihan fokus keyboard), state kosong informatif saat `0` item, serta penonaktifan tombol **Tambah Menu** saat sudah mencapai `4` item.

### FR-30: Kustomisasi Ikon & Label Badge Kartu Kontak pada Dual Lokasi (`/admin/settings`)
- Di dalam kartu *"3. Alamat Kantor & Pabrik"* (`/admin/settings`, khusus Superadmin), baik **Lokasi 1: Kantor Pusat** maupun **Lokasi 2: Pabrik Manufaktur** menyediakan:
  1. **Pemilih Ikon Kartu Kontak:** Dropdown standar admin (`eu-dd-native`) dari 8 ikon bisnis/industri terkurasi (`factory` [default Pabrik], `building` [default Kantor], `warehouse`, `briefcase`, `map-pin`, `home`, `truck`, `store`) dilengkapi kotak **pratinjau SVG langsung** yang berubah seketika saat opsi diganti.
  2. **Label Badge Kartu Dwibahasa (Opsional):** Input Bahasa Indonesia (`office_badge_id`, `factory_badge_id`) dan Bahasa Inggris (`office_badge_en`, `factory_badge_en`) maks `60` karakter per bahasa dengan petunjuk fallback otomatis ke kamus sistem bila dikosongkan.
- Validasi server menolak key ikon di luar *whitelist* (termasuk SVG mentah), menghapus tag HTML dari teks badge, serta menolak badge `> 60` karakter. Pengaturan ini khusus memengaruhi halaman `/contact` (tidak mengubah Footer global).

### FR-43: Pengaturan SEO Halaman (Terpisah di `/admin/seo-settings`)
- Konfigurasi Meta Title (`<= 70`), Meta Description (`<= 160`), dan OG Image untuk halaman publik dikelola pada menu **`SEO Settings`** `/admin/seo-settings` (Superadmin, tabel `settings` tanpa migrasi DDL; detail [prd/settings-seo.md](settings-seo.md) & [tech/settings-seo.md](../tech/settings-seo.md)). Halaman `/admin/settings` mengelola kartu 1–6 (branding, kontak, WhatsApp, medsos, footer).

---

## 3. Keputusan Desain & Fungsional Terkunci

| Keputusan | Alasan 1 Kalimat | Tanggal |
| :--- | :--- | :--- |
| **Favicon Simbol Logo Persegi 1:1 & Fallback Otomatis** | Menjaga ikon tab browser tajam dan proporsional tanpa terdistorsi teks logo. | 2026-11-02 |
| **Pemisahan Berkas Logo Header & Logo Footer** | Menjamin keterbacaan logo pada bilah navigasi terang maupun footer hijau gelap. | 2026-10-06 |
| **Toggle Visibilitas Media Sosial per Akun** | Memungkinkan penyembunyian tautan akun medsos sementara tanpa menghapus URL. | 2026-10-15 |
| **Akses Terbatas Khusus Superadmin** | Melindungi integritas legalitas kontak korporat dari modifikasi tidak sah. | 2026-10-05 |
| **Toggle Switch Kustom Alamat Dual Lokasi** | Menjaga konsistensi UX admin seirama dengan toggle media sosial. | 2026-10-30 |
| **Repeater WhatsApp Dinamis & Validasi Total 100%** | Memastikan distribusi bobot rotasi kontak presisi tanpa persentase parsial/berlebih. | 2026-10-30 |
| **Pemisahan `footer_desc_*` & Repeater 0–4 Menu Footer** | Memusatkan pengaturan footer tanpa mengganggu SEO global dengan whitelist URL ketat. | 2026-11-13 |
| **Ikon Whitelist & Badge Dual Lokasi di `/admin/settings`** | Menjaga *Single Source of Truth* properti kartu lokasi dengan whitelist SVG ketat. | 2026-12-05 |
| **Pemisahan SEO Halaman ke `/admin/seo-settings` (FR-43)** | Menjaga `/admin/settings` tetap ringkas sambil tetap menyimpan di tabel `settings`. | 2026-12-07 |
| **Toggle Visibilitas Tombol WhatsApp Melayang (`4a`)** `[PENDING T-650]` | Memungkinkan admin menyembunyikan tombol WA sementara tanpa menghapus nomor rolling. | 2026-12-22 |
