Status: ACTIVE | Terakhir diverifikasi: 2026-12-05 | Kode: controllers/admin/settingController.js, controllers/admin/contactCmsController.js, services/settingService.js, services/settingMediaService.js, services/settingFooterService.js, utils/contactIcons.js, models/settingModel.js, views/admin/settings/

# Tech Spec: Modul Pengaturan Situs (Site Settings)

## 1. Arsitektur & Komponen
Modul Pengaturan Situs bertindak sebagai penyimpan terpusat pasangan kunci-nilai (*key-value registry*) yang dimuat ke dalam memori aplikasi (`res.locals.settings`) melalui `settingsMiddleware.js` untuk digunakan di seluruh view publik dan admin.

---

## 2. Rute & Controller

| Method | Path | Controller / Handler | Middleware | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/admin/settings` | `settingController.index` | `requireAuth`, `roleMiddleware(['superadmin'])` | Tinjauan form pengaturan CMS |
| `POST` | `/admin/settings` | `settingController.update` | `requireAuth`, `roleMiddleware(['superadmin'])`, `uploadMedia.fields(...)` | Update nilai setting & upload aset |

---

## 3. Skema Data Terkait

### Tabel `settings`
*File Migrasi:* `database/migrations/001_create_initial_schema.sql`, `009_revisi_footer_pengaturan_v1.sql`, `010_revisi_kontak_footer_v1.sql`, `011_revisi_footer_wa_filter_v1.sql`, `019_footer_dynamic_content_v1.sql`, `021_update_company_name_euodoo_plastic.sql`

| Kolom | Tipe | Nullable | Default | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `setting_key` | `VARCHAR(100)` | NO | - | Primary Key (identifikator unik) |
| `setting_value` | `TEXT` | YES | NULL | Nilai konfigurasi / teks / JSON |

---

## 4. Registri Kunci Pengaturan Aktif (Setting Keys Registry)

### A. Identitas & Branding
- `company_name`: Nama resmi korporat (`PT Euodoo Plastic`, migrasi `021` & `snapshot.json`).
- `company_tagline_id`, `company_tagline_en`: Slogan resmi korporat.
- `site_favicon`: Path berkas utama ikon browser persegi (simbol logo saja tanpa teks), disertai kunci ukuran turunan `site_favicon_16`, `site_favicon_32`, `site_favicon_180`, `site_favicon_192`, dan `site_favicon_512` di tabel `settings` (tanpa migrasi DDL baru).
- `site_logo_header`: Path berkas logo header navigasi atas.
- `site_logo_footer`: Path berkas logo footer berkontras tinggi.

### B. Alamat & Kontak Dual Lokasi Resmi
- **Head Office Jakarta:** `office_name_id`, `office_name_en`, `office_address`, `office_phone`, `office_fax`, `office_email`, `office_card_visible` (`'1'`/`'0'`), plus `office_card_icon` (whitelist default `'building'`), `office_badge_id`, `office_badge_en` (opsional maks `60` char).
- **Factory Bandung:** `factory_name_id`, `factory_name_en`, `factory_address`, `factory_phone`, `factory_fax`, `factory_email`, `factory_working_hours_id`, `factory_working_hours_en`, `factory_card_visible` (`'1'`/`'0'`), plus `factory_card_icon` (whitelist default `'factory'`), `factory_badge_id`, `factory_badge_en` (opsional maks `60` char).
- **Peta Google Maps:** `google_maps_embed`, `contact_maps_embed_url`.

### C. Media Sosial & Visibilitas
- `social_facebook_url`, `social_facebook_visible` (`'1'` atau `'0'`).
- `social_instagram_url`, `social_instagram_visible` (`'1'` atau `'0'`).
- `social_linkedin_url`, `social_linkedin_visible` (`'1'` atau `'0'`).
- `social_youtube_url`, `social_youtube_visible` (`'1'` atau `'0'`).

### D. Layanan WhatsApp
- `whatsapp_number`: Nomor telepon resmi (mis. `+628123456789`).
- `whatsapp_formatted_number`: Nomor format numerik bersih (mis. `628123456789`).
- `whatsapp_numbers_json`: Format JSON array multi-nomor rolling (`[{"number":"...","formatted":"...","label":"...","percentage":...}]`).
- `whatsapp_default_message`, `whatsapp_default_message_en`: Teks pembuka chat otomatis.
- `whatsapp_button_theme`: Variasi styling tema tombol mengambang.

### E. SEO Fallback Global & SEO per Halaman
- `meta_title_id`, `meta_title_en`, `meta_description_id`, `meta_description_en`: Fallback global `<head>` (terpisah dari `footer_desc_*`).
- `seo_meta_<slot>_{title_id,title_en,desc_id,desc_en,og_image}` (30 key untuk 6 halaman): Dikelola via Kartu #7 pada [tech/settings-seo.md](settings-seo.md) `[PENDING T-516..T-517]`.

### F. Konten Footer Publik
- `footer_desc_id`, `footer_desc_en`, `footer_nav_links_json`: Dikelola via kartu CMS footer pada [tech/settings-footer.md](settings-footer.md).

---

## 5. Middleware Pemuat Pengaturan (`settingsMiddleware.js`)
- Mengeksekusi `settingModel.getAllAsMap()` dengan cache in-memory dan menginjeksinya ke `res.locals.settings` (fallback `company_name`: `'PT Euodoo Plastic'`).

---

## 6. Penanganan Controller & Service (`settingController` & `setting*Service.js`)
- **Modularisasi 4 Service (`<= 300` baris, fungsi `<= 40` baris):** `settingController.js` memanggil `settingService.js` dan menyuplai `contactIcons` + `seoPageSlots` pada `index`. Domain terbagi ke `settingService.js` (orkestrator, teks/kontak, WA, sosmed), `settingMediaService.js` (logo & favicon), `settingFooterService.js` (footer; [tech/settings-footer.md](settings-footer.md)), dan `settingSeoService.js` (SEO 6 halaman; [tech/settings-seo.md](settings-seo.md)) `[PENDING T-516]`.
- **Error Redirect Aman:** `SettingValidationError` -> `?error=<pesan>`; error DB/sistem -> pesan generik + `logger.error`.
- **Toggle Visibilitas:** `office_card_visible` & `factory_card_visible` dipaksa ke `'1'`/`'0'`.
- **Ikon Whitelist & Badge Kartu Kontak (`applyContactCardAppearanceUpdates`):** `office_card_icon` & `factory_card_icon` wajib lolos `isValidContactIconKey()` dari `utils/contactIcons.js` (`factory`, `building`, `warehouse`, `briefcase`, `map-pin`, `home`, `truck`, `store`; kosong -> default `'building'`/`'factory'`; key asing/SVG mentah -> lempar `SettingValidationError`). `office_badge_{id,en}` & `factory_badge_{id,en}` disanitasi `stripHtmlTags()`, tolak jika `> 60` char (tanpa migrasi DDL; fallback kode aman).
- **Validasi Multi-Nomor WA:** Parsing JSON `whatsapp_numbers_json` (`number` 9–16 digit, `label` strip HTML maks 50 char, `percentage` 1–100, $\sum \text{percentage} === 100$); kosong -> pertahankan `whatsapp_number` legacy.
- **Generator Favicon & Cache:** `generateFaviconSet` di `settingMediaService.js` ([tech/settings-assets.md](settings-assets.md)); `clearSettingsCache()` dipanggil setelah `settingModel.updateMany()` sukses.

---

## 7. Arsitektur View Admin Settings Modular & Token (`.stg-*`)
- **Orkestrator Ramping:** `views/admin/settings/index.ejs` (`< 50` baris) mengorkestrasikan partial `views/admin/settings/partials/` (`<= 100` baris/partial):
  1. `visual-identity-card.ejs`: Favicon, logo header, & logo footer.
  2. `corporate-identity-card.ejs`: Nama perusahaan (`PT Euodoo Plastic`), tagline, email, & telepon.
  3. `dual-location-card.ejs` + sub-partial `location-appearance-fields.ejs`: Alamat dual lokasi, Google Maps, dropdown ikon `eu-dd-native` (`data-eu-dropdown="outlined"`), kotak pratinjau `.stg-loc-icon-preview`, input badge ID/EN (`maxlength="60"`), dan `<template id="stg-contact-icon-<key>">` untuk swap SVG via `cloneNode(true)` di `public/js/admin-settings.js` (0 `innerHTML`, CSP-safe).
  4. `whatsapp-service-card.ejs`: Nomor WA, tema tombol, salam, & repeater rotasi multi-nomor.
  5. `social-media-card.ejs`: 4 akun medsos + toggle visibilitas.
  6. `footer-content-card.ejs`: Deskripsi footer (`<= 350` char) & repeater 0–4 menu ([tech/settings-footer.md](settings-footer.md)).
  7. `seo-pages-card.ejs`: Meta Title (`<= 70`), Description (`<= 160`), & OG Image 6 halaman publik ([tech/settings-seo.md](settings-seo.md)) `[PENDING T-517]`.
- **Isolasi Class, Token & Markup:** Prefix unik `.stg-*`, `.stg-loc-*`, & `.stg-seo-*` di `public/css/admin/page-settings.css` (tanpa mengubah `.form-card`, `.form-group`, `.form-row-2`), 100% token `tokens.css` (0 hex, 0 inline style/handler, 0 komentar HTML), state media via `.is-empty`/`.has-preview`.
