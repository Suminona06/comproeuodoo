# Proposal: Fix Scroll Vertikal Year Nav Timeline Mobile & Kustomisasi Ikon/Badge Kartu Kontak

- **Tanggal:** 2026-12-05
- **Status:** MERGED TO SPEC (Pending Implementasi `T-500..T-504`; Keputusan Terkunci: `1a, 2a, 3a, 4a, 5a` + Tanpa Pecah Sub-Modul)
- **Tipe:** Bug Fix (tanpa ubah spek) + Penambahan Fitur CMS & Halaman Kontak Publik

---

## 1. Konteks
1. Pada tampilan mobile `< 1024px` di `/about`, bar chip tahun `.abt-htl-year-nav` mengalami overflow vertikal tak sengaja akibat kombinasi `overflow-x: auto` dan perluasan hit-area `.abt-htl-year-pill::after { inset: -5px 0; }` sehingga pill dapat tergeser atas-bawah dan terpotong.
2. Pada halaman `/contact`, ikon kartu Factory masih *hardcoded* berbentuk *briefcase* dan label badge hijau (`t('contact.badge_factory')`) bersifat statis sehingga admin tidak dapat mengubah ikon maupun label badge dari dashboard CMS.
3. Proposal ini merencanakan perbaikan CSS terisolasi untuk Timeline About (tanpa ubah spek) serta fitur kustomisasi ikon SVG terkurasi (whitelist) dan label badge kartu kontak via CMS Settings, dengan Homepage & Footer tetap dibekukan.

---

## 2. Delta Spesifikasi per Modul

> **Keputusan Terkunci:** Seluruh delta di bawah telah dikunci sesuai jawaban Azis (`1a`, `2a`, `3a`, `4a`, `5a`) dan **tanpa memecah sub-modul baru** (kontrak tetap di `prd/contact-footer.md`, `tech/contact-footer.md`, `prd/settings.md`, dan `tech/settings.md` dengan perampingan redaksi agar masing-masing `< 8 KB`).

### A. Modul `public-about-timeline` (`prd/public-about-timeline.md` & `tech/public-about-timeline.md`)
- **Status Spek:** **Tanpa perubahan spesifikasi (Bug Fix murni).**
- **Akar Masalah Terverifikasi (Kode `public/css/components/about-timeline.css` baris 391–436 & `public/js/about-story.js` baris 127–134):**
  - Di `@media (max-width: 1023px)`, `.abt-htl-year-nav` hanya menetapkan `overflow-x: auto; padding-bottom: 2px;` tanpa `overflow-y: hidden;` dan tanpa `padding-top`. Sesuai spesifikasi CSS Overflow, penetapan `overflow-x: auto` mengubah komputasi `overflow-y` dari `visible` menjadi `auto`.
  - Di dalamnya, `.abt-htl-year-pill::after { content: ""; position: absolute; inset: -5px 0; }` meluaskan area sentuh `5px` ke atas dan `5px` ke bawah tombol (`min-height: 34px` -> total `44px`), sehingga overflow vertikal ~`8px` terbentuk (`scrollHeight > clientHeight`) dan browser mengaktifkan scroll vertikal di dalam `.abt-htl-year-nav`.
  - `public/js/about-story.js` (`centerActiveChip`) hanya memanggil `yearNav.scrollTo({ left: ... })`, sehingga penyebab bug 100% berada pada CSS `.abt-htl-year-nav`.

### B. Modul `contact-footer` (`prd/contact-footer.md` & `tech/contact-footer.md`)

#### PRD (`prd/contact-footer.md`)
- **Kondisi Lama (`FR-14` poin 2):**
  - Kartu Head Office Jakarta merender ikon rumah statis dan badge statis `t('contact.badge_head_office')`.
  - Kartu Factory Bandung merender ikon *briefcase* statis dan badge statis `t('contact.badge_factory')`.
- **Kondisi Baru (Perluasan `FR-14` + Tambahan `FR-29` `[PENDING T-501..T-503]`):**
  - **`FR-29`: Kustomisasi Ikon & Label Badge Kartu Lokasi Kontak (`/contact`):**
    1. Kartu Head Office Jakarta dan Kartu Factory Bandung di `/contact` merender ikon SVG terkurasi berbasis *whitelist* server yang dipilih dari CMS, dengan bawaan ikon **gedung kantor (`building`)** untuk Head Office dan ikon **pabrik (`factory`)** untuk Factory (menggantikan ikon *briefcase*).
    2. Teks label badge pada masing-masing kartu (Head Office: gaya `badge-primary`, Factory: gaya `badge-success`) dapat dikustomisasi dwibahasa (ID & EN, maks `60` karakter) dari CMS. Jika kosong pada bahasa aktif, sistem otomatis menampilkan teks fallback kamus `t('contact.badge_head_office')` / `t('contact.badge_factory')`.
    3. Perubahan ikon & label badge ini **hanya berlaku di halaman `/contact`**; tata letak Footer Global (`views/partials/footer.ejs`) dan Homepage (`views/public/index.ejs`) tetap tidak berubah.

#### Tech Spec (`tech/contact-footer.md`)
- **Kondisi Lama:**
  - `views/partials/contact/locations-map.ejs` menyematkan `<svg>` rumah dan *briefcase* langsung serta mencetak `<%= t('contact.badge_head_office') %>` dan `<%= t('contact.badge_factory') %>`.
  - `services/publicContactService.js` belum menyelesaikan aset ikon SVG maupun teks badge dinamis untuk kartu lokasi.
- **Kondisi Baru (`[PENDING T-501, T-503]`):**
  - Tambah kunci pengaturan pada tabel `settings` (tanpa migrasi DDL baru): `office_card_icon`, `office_badge_id`, `office_badge_en`, `factory_card_icon`, `factory_badge_id`, `factory_badge_en` (detail validasi pada `tech/settings.md`).
  - Registry ikon terpusat di `utils/contactIcons.js` (meniru pola `utils/ticketIcons.js`) berisi 8 kunci whitelist: `factory` (default Pabrik), `building` (default Kantor), `warehouse`, `briefcase`, `map-pin`, `home`, `truck`, `store`.
  - `services/publicContactService.js` menyuntikkan objek siap render `locationAppearance` (`officeIconSvg`, `factoryIconSvg`, `officeBadge`, `factoryBadge`) pada `getContactPageData()` dan `buildContactFallbackPayload()` sehingga `views/partials/contact/locations-map.ejs` tetap ramping (`<= 100` baris, nesting `<= 2`), merender SVG whitelist via `<%-` dan teks badge ter-escape via `<%=`.
  - `public/css/components/contact-page.css` menyeragamkan ukuran `.cf-office-icon svg` (`20px x 20px`) memakai token warna existing (`var(--color-primary)`, `var(--color-eco-green-light)`, `var(--color-success)`).

### C. Modul `settings` (`prd/settings.md` & `tech/settings.md`)

#### PRD (`prd/settings.md`)
- **Kondisi Lama (`FR-22` kelompok 2):**
  - Kartu *"3. Alamat Kantor & Pabrik"* pada `/admin/settings` hanya menyediakan nama lokasi (ID/EN), alamat, telepon, fax, email, jam operasional pabrik, toggle visibilitas kartu, dan embed Google Maps.
- **Kondisi Baru (Perluasan `FR-22` + Tambahan `FR-30` `[PENDING T-501..T-502]`):**
  - *(Catatan penomoran: `FR-24` s/d `FR-28` telah digunakan pada `prd/contact-footer.md` & `prd/footer.md`, `FR-29` pada `prd/contact-footer.md` di atas, sehingga fitur baru di `prd/settings.md` menggunakan `FR-30` agar unik lintas modul.)*
  - **`FR-30`: Kustomisasi Ikon & Label Badge Kartu Kontak pada Dual Lokasi (`/admin/settings`):**
    1. Di dalam kartu *"3. Alamat Kantor & Pabrik"* (`/admin/settings`, khusus Superadmin), baik sub-kartu **Lokasi 1: Kantor Pusat** maupun **Lokasi 2: Pabrik Manufaktur** menyediakan:
       - Pemilih **Ikon Kartu Kontak** menggunakan komponen dropdown standar admin (`eu-dd-native`) dari daftar 8 ikon bisnis/industri terkurasi, dilengkapi kotak **pratinjau SVG langsung** yang berubah seketika saat opsi diganti.
       - Input opsional **Label Badge Kartu (Bahasa Indonesia)** dan **Label Badge Kartu (English)** dengan batas maksimal `60` karakter dan keterangan fallback bawaan bila dikosongkan.
    2. Input teks badge disanitasi di sisi server (trim & strip tag HTML) dan ditolak bila melebihi `60` karakter; nilai ikon wajib lolos *whitelist* server (SVG mentah atau nilai asing ditolak dengan pesan error validasi jelas).

#### Tech Spec (`tech/settings.md`)
- **Kondisi Lama:**
  - `settingController.js` & `settingService.js` belum memproses key ikon/badge kartu kontak.
  - `views/admin/settings/partials/dual-location-card.ejs` (118 baris) belum memiliki sub-partial tampilan ikon & badge.
  - Catatan path CSS: `tech/settings.md` masih merujuk `public/css/admin.css`, perlu diselaraskan ke `public/css/admin/page-settings.css`.
- **Kondisi Baru (`[PENDING T-501, T-502]`):**
  - Seluruh kontrak kunci lokasi + ikon/badge tetap di `tech/settings.md` (dengan perampingan redaksi kalimat berulang agar berkas tetap `< 8 KB`, tanpa membuat sub-modul baru).
  - `settingController.index` menyuplai `contactIcons`, `contactIconKeys`, dan `getContactIconSvg` dari `utils/contactIcons.js`.
  - `settingService.js` memvalidasi `office_card_icon` & `factory_card_icon` via `isValidContactIconKey()` (lempar `SettingValidationError` bila invalid) serta menormalisasi/memvalidasi `office_badge_id/en` & `factory_badge_id/en` (`stripHtmlTags`, maks `60` karakter).
  - `views/admin/settings/partials/dual-location-card.ejs` meng-include sub-partial baru `location-appearance-fields.ejs` (`<= 100` baris) berisi dropdown `eu-dd-native` (`data-eu-dropdown="outlined"`), kotak pratinjau `.stg-loc-icon-preview`, input badge ID/EN, dan `<template id="stg-contact-icon-<key>">` untuk pratinjau langsung berbasis `cloneNode(true)` di `public/js/admin-settings.js` (0 `innerHTML`, 100% CSP-safe).
  - Styling baru berprefix `.stg-loc-*` di `public/css/admin/page-settings.css` memakai 100% token `tokens.css` (0 hex, 0 inline style, tanpa mengubah `.form-card`, `.form-group`, `.form-row-2`).
  - **Strategi Data/Seed:** Tidak memerlukan migrasi DDL atau perubahan database produksi langsung; kode menerapkan fallback aman (`'building'`, `'factory'`, dan `t('contact.badge_*')`). Nilai default baru dapat ikut terekspor otomatis bila suatu saat `npm run seed:export` dijalankan.

---

## 3. Keputusan Terkunci (Disetujui Azis — 2026-12-05)

| No | Keputusan | Pilihan Terkunci | Ringkasan Ketentuan |
| :-: | :--- | :--- | :--- |
| **1** | **Cakupan kartu lokasi** | **1a — Kedua kartu** | Head Office default `building`, Factory default `factory`; keduanya memiliki pengaturan ikon & badge independen. |
| **2** | **Lokasi form di Admin** | **2a — `/admin/settings`** | Diletakkan di kartu *"3. Alamat Kantor & Pabrik"* (`dual-location-card.ejs`, khusus Superadmin) sebagai *Single Source of Truth*. |
| **3** | **Opsi ikon & UI pemilih** | **3a — 8 ikon + dropdown `eu-dd-native`** | 8 ikon terkurasi (`factory`, `building`, `warehouse`, `briefcase`, `map-pin`, `home`, `truck`, `store`) dengan dropdown `eu-dd-native` + pratinjau SVG langsung (pola `tab-nilai-card.ejs`). |
| **4** | **Dwibahasa & state kosong badge** | **4a — ID & EN opsional + fallback i18n** | Dua input opsional maks `60` karakter; bila kosong pada bahasa aktif, fallback ke `t('contact.badge_head_office')` / `t('contact.badge_factory')`. |
| **5** | **Pengaruh ke Footer Publik** | **5a — Khusus `/contact`** | Hanya tampil di halaman `/contact`; Footer (`views/partials/footer.ejs`) & Homepage (`views/public/index.ejs`) tetap dibekukan. |
| **6** | **Struktur & ukuran modul spek** | **Tanpa pecah sub-modul** | Tidak membuat berkas baru `tech/settings-locations.md`; ringkas redaksi berulang di berkas eksisting agar konteks tetap menyatu dan tiap berkas `< 8 KB`. |

---

## 4. Rencana Task (Medium-Ready — Mulai dari `T-500`)

### T-500 `[Tier: Hydrogen Medium]` — Perbaikan Bug Scroll Vertikal `.abt-htl-year-nav` Mobile pada Timeline About
- **Scope & File Terdampak (1 file):**
  - `public/css/components/about-timeline.css`
- **Dugaan Akar Masalah Terverifikasi:**
  - Pada `@media (max-width: 1023px)` baris 391–428, `.abt-htl-year-nav` hanya menetapkan `overflow-x: auto; padding-bottom: 2px;` (mengakibatkan `overflow-y` berkomputasi menjadi `auto`), sementara `.abt-htl-year-pill::after { inset: -5px 0; }` meluas `5px` di atas dan bawah tombol `34px`. Ekstensi tersebut menciptakan overflow vertikal ~`8px` (`scrollHeight > clientHeight`) sehingga bar tahun dapat tergeser vertikal dan memotong pill. `public/js/about-story.js` tidak mengubah `scrollTop`.
- **Langkah Implementasi:**
  1. Buka `public/css/components/about-timeline.css` pada blok `@media (max-width: 1023px)`.
  2. Pada selector `.abt-htl-year-nav`, tambahkan `overflow-y: hidden;`, `overscroll-behavior-x: contain;`, dan `touch-action: pan-x pan-y;` agar scroll vertikal internal nonaktif sementara gestur scroll vertikal halaman tetap meneruskan ke `window`.
  3. Tambahkan ruang vertikal internal yang menampung penuh perluasan `::after` (`inset: -5px 0`) dan *focus ring* tanpa menaikkan tinggi visual sticky bar: `padding-block: 6px; padding-inline: 2px; margin-block: -6px;` (gantikan `padding-bottom: 2px;`).
  4. Pertahankan `.abt-htl-year-pill::after { inset: -5px 0; }` sehingga area sentuh mobile tetap `>= 44px` (`FR-33`) dan tidak terpotong batas container.
  5. Pastikan `.abt-htl-sidebar` tidak memotong *focus ring* atau menimbulkan celah dengan `.site-header` di viewport `320px–1023px`.
- **Kontrak Data / CSS Eksplisit:**
  - Selector: `.abt-htl-year-nav` (`@media (max-width: 1023px)`).
  - Invarian DOM runtime: `yearNav.scrollHeight <= yearNav.clientHeight`, `yearNav.scrollTop === 0`, `getComputedStyle(yearNav).overflowY === 'hidden'`, `getComputedStyle(yearNav).overflowX === 'auto'`.
  - Token warna: 100% token existing (0 hex).
- **Referensi Pola:** `public/css/components/about-timeline.css` (baris 372–444), `public/js/about-story.js` (`centerActiveChip`, baris 127–134).
- **Batasan Negatif:** Dilarang mengedit `public/js/about-story.js`, `views/partials/about/history-timeline.ejs`, `public/css/components/about-story.css`, atau memakai `touch-action: pan-x` tunggal (karena menghalangi scroll vertikal halaman).
- **Skill Relevan (maks 2):** `antislop-layoutmobile`, `modern-web-guidance`.
- **Verifikasi Deterministik:**
  - `npm run lint && npm run lint:views`
  - Cek manual/Playwright singkat di `/about` viewport `320px`, `375px`, `390px`, `768px`: `scrollHeight <= clientHeight`, scroll horizontal jalan, auto-center chip jalan, `documentElement.scrollWidth <= innerWidth`.

### T-501 `[Tier: Argon Medium]` — Registry Ikon Kontak SVG Whitelist & Validasi Backend Settings
- **Scope & File Terdampak (3 file):**
  - `utils/contactIcons.js` *(file baru)*
  - `services/settingService.js`
  - `controllers/admin/settingController.js`
- **Langkah Implementasi:**
  1. Buat `utils/contactIcons.js` meniru persis struktur `utils/ticketIcons.js` dengan 8 ikon SVG terkurasi (`viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`): `factory`, `building`, `warehouse`, `briefcase`, `map-pin`, `home`, `truck`, `store`, lengkap dengan `key`, `label_id`, `label_en`, dan `svg`.
  2. Ekspor konstanta & helper: `CONTACT_ICONS`, `CONTACT_ICON_KEYS`, `DEFAULT_OFFICE_ICON = 'building'`, `DEFAULT_FACTORY_ICON = 'factory'`, `CONTACT_BADGE_MAX_LEN = 60`, `isValidContactIconKey(key)`, `resolveContactIconKey(key, fallbackKey)`, dan `getContactIconSvg(key, className = '', fallbackKey = DEFAULT_OFFICE_ICON)`.
  3. Di `services/settingService.js` (jaga total file `<= 300` baris dan tiap fungsi `<= 40` baris), tambahkan helper `applyContactCardAppearanceUpdates(updates, body)` dan panggil di `buildSettingUpdates()`:
     - Validasi `office_card_icon` & `factory_card_icon`: bila dikirim string kosong/undefined gunakan default (`building`/`factory`), bila diisi nilai di luar `isValidContactIconKey()` lempar `SettingValidationError` (menolak SVG mentah/key asing).
     - Sanitasi `office_badge_id`, `office_badge_en`, `factory_badge_id`, `factory_badge_en` via `stripHtmlTags(val)` (dari `settingFooterService.js`): bila hasil `> 60` karakter lempar `SettingValidationError`; bila kosong simpan `''`.
  4. Di `controllers/admin/settingController.js`, impor `CONTACT_ICONS`, `CONTACT_ICON_KEYS`, `DEFAULT_OFFICE_ICON`, `DEFAULT_FACTORY_ICON`, `CONTACT_BADGE_MAX_LEN`, `getContactIconSvg` dari `utils/contactIcons.js` dan oper ke `res.render('admin/settings/index', ...)`.
- **Kontrak Data Eksplisit:**
  - Kunci tabel `settings`: `office_card_icon`, `office_badge_id`, `office_badge_en`, `factory_card_icon`, `factory_badge_id`, `factory_badge_en`.
  - Whitelist ikon: `['factory', 'building', 'warehouse', 'briefcase', 'map-pin', 'home', 'truck', 'store']`.
  - Default ikon: Head Office `'building'`, Factory `'factory'`.
  - Batas panjang badge: `0..60` karakter setelah `stripHtmlTags` + `trim`; `> 60` -> `SettingValidationError` -> redirect `/admin/settings?error=...`.
  - Key i18n publik: menggunakan key simetris existing `contact.badge_head_office` dan `contact.badge_factory` di `locales/id.json` & `locales/en.json` (tanpa menambah teks asimetris).
- **Referensi Pola:** `utils/ticketIcons.js` (baris 1–51), `services/settingFooterService.js` (`stripHtmlTags`, `SettingValidationError`, `validateFooterDescriptions`), `services/settingService.js` (`applyWhatsAppAndToggleUpdates`).
- **Batasan Negatif:** Dilarang menyimpan SVG mentah dari input user; dilarang membuat file migrasi SQL DDL; dilarang menyentuh view EJS, CSS, atau `public/js/` pada task ini; dilarang mengekspor `users`/`inquiries`.
- **Skill Relevan (maks 2):** `security-and-hardening`, `api-and-interface-design`.
- **Verifikasi Deterministik:**
  - `npm run lint && npm run lint:i18n`
  - `node --test tests/test-admin-batch2-services.js` (pastikan tidak ada regresi test settings eksisting).

### T-502 `[Tier: Argon Medium]` — Form Pemilih Ikon, Pratinjau SVG Langsung & Input Badge di Admin Settings
- **Scope & File Terdampak (4 file):**
  - `views/admin/settings/partials/location-appearance-fields.ejs` *(file baru, `<= 100` baris)*
  - `views/admin/settings/partials/dual-location-card.ejs` *(jaga `<= 100` baris)*
  - `public/js/admin-settings.js`
  - `public/css/admin/page-settings.css`
- **Langkah Implementasi:**
  1. Buat partial `views/admin/settings/partials/location-appearance-fields.ejs` (`<= 100` baris, nesting `<= 2`, 0 komentar HTML, 0 inline style/handler) yang menerima parameter `{ prefix, tone, defaultIcon, defaultBadgeId, defaultBadgeEn, settings, contactIcons, contactIconKeys, getContactIconSvg }`:
     - Baris tampilan ikon: kotak pratinjau `.stg-loc-icon-preview.stg-loc-icon-preview--<%= tone %>` (`id="<%= prefix %>_icon_preview"`) merender `<%- getContactIconSvg(activeIcon, 'stg-loc-icon-svg', defaultIcon) %>` berdampingan dengan `<select id="<%= prefix %>_card_icon" name="<%= prefix %>_card_icon" class="form-select eu-dd-native" data-eu-dropdown="outlined" data-stg-icon-preview="<%= prefix %>_icon_preview">`.
     - Baris 2 kolom (`.form-row-2`): input `id="<%= prefix %>_badge_id"` (`maxlength="60"`, placeholder `defaultBadgeId`) dan `id="<%= prefix %>_badge_en"` (`maxlength="60"`, placeholder `defaultBadgeEn`) disertai `.form-hint` singkat bahwa bila dikosongkan akan memakai label bawaan sistem.
  2. Perbarui `views/admin/settings/partials/dual-location-card.ejs`:
     - Sertakan `location-appearance-fields` pada kartu Lokasi 1 (`prefix: 'office'`, `tone: 'primary'`, `defaultIcon: 'building'`, `defaultBadgeId: 'Kantor Pusat & Sales'`, `defaultBadgeEn: 'Corporate Head Office'`) dan Lokasi 2 (`prefix: 'factory'`, `tone: 'accent'`, `defaultIcon: 'factory'`, `defaultBadgeId: 'Pabrik Manufaktur & Gudang'`, `defaultBadgeEn: 'Manufacturing Plant'`).
     - Render sekali blok `<template id="stg-contact-icon-<%= k %>"><%- getContactIconSvg(k, 'stg-loc-icon-svg') %></template>` untuk seluruh `contactIconKeys`.
     - Ringkas/pertahankan panjang `dual-location-card.ejs` tetap ramping (`<= 100` baris jika memungkinkan, atau pecah blok lokasi secara bersih).
  3. Di `public/js/admin-settings.js` (fungsi `<= 40` baris), tambahkan `initLocationIconPreviews()` dan panggil dari `bootAdminSettings()`: dengarkan event `change` pada `select[data-stg-icon-preview]`, cari `<template id="stg-contact-icon-${select.value}">`, dan perbarui kotak pratinjau via `previewBox.replaceChildren(template.content.cloneNode(true))` (bebas `innerHTML`).
  4. Di `public/css/admin/page-settings.css`, tambahkan aturan terisolasi `.stg-loc-appearance`, `.stg-loc-icon-row`, `.stg-loc-icon-preview`, `.stg-loc-icon-preview--primary`, `.stg-loc-icon-preview--accent`, dan `.stg-loc-icon-svg` dengan 100% token `tokens.css` (`var(--bg-base)`, `var(--color-border)`, `var(--primary-subtle)`, `var(--color-primary)`, `var(--color-eco-green-light)`, `var(--color-success)`, `var(--radius-md)`).
- **Kontrak Data / UI Eksplisit:**
  - Field POST: `office_card_icon`, `office_badge_id`, `office_badge_en`, `factory_card_icon`, `factory_badge_id`, `factory_badge_en`.
  - Dropdown: class `form-select eu-dd-native`, atribut `data-eu-dropdown="outlined"`, `data-stg-icon-preview="<target-id>"`.
  - Template ID: `stg-contact-icon-<iconKey>`.
  - Class CSS baru: hanya prefix `.stg-loc-*`.
- **Referensi Pola:** `views/admin/about/partials/tab-nilai-card.ejs` (baris 4–28), `public/js/admin.js` (baris 180–191), `public/css/admin/page-settings.css`.
- **Batasan Negatif:** Dilarang mengubah class bersama `.form-card`, `.form-group`, `.form-row-2`; dilarang menulis hex, `style="..."`, inline script/handler, `innerHTML`, atau komentar HTML; dilarang menyentuh view publik `/contact` atau `/admin/contact`.
- **Skill Relevan (maks 2):** `antislop-ui`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `npm run lint && npm run lint:views`

### T-503 `[Tier: Hydrogen Medium]` — Render Ikon & Label Badge Dinamis pada Halaman `/contact` Publik
- **Scope & File Terdampak (3 file):**
  - `services/publicContactService.js`
  - `views/partials/contact/locations-map.ejs`
  - `public/css/components/contact-page.css`
- **Langkah Implementasi:**
  1. Di `services/publicContactService.js`, impor `DEFAULT_OFFICE_ICON`, `DEFAULT_FACTORY_ICON`, `getContactIconSvg` dari `../utils/contactIcons.js` dan tambahkan fungsi `buildLocationCardAppearance(settings = {}, currentLang = 'id', t)` (`<= 30` baris):
     - Resolusi `officeIconSvg = getContactIconSvg(settings.office_card_icon, 'cf-office-icon-svg', DEFAULT_OFFICE_ICON)`.
     - Resolusi `factoryIconSvg = getContactIconSvg(settings.factory_card_icon, 'cf-office-icon-svg', DEFAULT_FACTORY_ICON)`.
     - Resolusi `officeBadge = (isEn ? settings.office_badge_en : settings.office_badge_id)?.trim() || translate(t, 'contact.badge_head_office')`.
     - Resolusi `factoryBadge = (isEn ? settings.factory_badge_en : settings.factory_badge_id)?.trim() || translate(t, 'contact.badge_factory')`.
  2. Sertakan `locationAppearance` dalam return value `getContactPageData()` dan `buildContactFallbackPayload()`.
  3. Di `views/partials/contact/locations-map.ejs` (`<= 100` baris, nesting `<= 2`), ganti SVG *hardcoded* rumah & *briefcase* dengan `<%- appearance.officeIconSvg %>` dan `<%- appearance.factoryIconSvg %>`, serta ganti `<%= t('contact.badge_head_office') %>` & `<%= t('contact.badge_factory') %>` dengan `<%= appearance.officeBadge %>` & `<%= appearance.factoryBadge %>` (wajib `<%=` escaped, dengan guard fallback jika `locationAppearance` undefined).
  4. Di `public/css/components/contact-page.css`, tambahkan aturan `.cf-office-icon-svg { width: 20px; height: 20px; flex-shrink: 0; display: block; }` agar seluruh 8 ikon registry tampil proporsional di dalam `.cf-office-icon`.
- **Kontrak Data Eksplisit:**
  - `locationAppearance`: `{ officeIconSvg: string, factoryIconSvg: string, officeBadge: string, factoryBadge: string }`.
  - Default tanpa nilai DB: Head Office menampilkan ikon `building` + `t('contact.badge_head_office')`; Factory menampilkan ikon `factory` + `t('contact.badge_factory')`.
  - Keamanan output: SVG hanya berasal dari whitelist `utils/contactIcons.js`; badge dicetak via `<%=` (auto-escaped).
- **Referensi Pola:** `views/partials/contact/locations-map.ejs` (baris 24–77), `services/publicContactService.js` (`getContactPageData`, `buildContactFallbackPayload`).
- **Batasan Negatif:** Dilarang menyentuh `views/public/index.ejs`, `views/partials/footer.ejs`, `views/partials/contact/rfq-form.ejs`, `public/js/contact.js`, CSRF, maupun Cloudflare Turnstile.
- **Skill Relevan (maks 2):** `antislop-ui`, `antislop-human`.
- **Verifikasi Deterministik:**
  - `npm run lint && npm run lint:views && npm run lint:i18n`

### T-504 `[Tier: Argon Medium]` — Unit Test & E2E Playwright Regresi Timeline Mobile + Contact Card CMS
- **Scope & File Terdampak (2 file):**
  - `tests/test-contact-card-cms.js` *(file baru — `node:test`)*
  - `tests/test-about-timeline-and-contact-qa.js` *(file baru — Playwright E2E)*
- **Langkah Implementasi:**
  1. Buat unit test `tests/test-contact-card-cms.js` memakai `node:test` & `node:assert/strict` yang menguji:
     - `utils/contactIcons.js`: semua 8 key valid, key asing/SVG mentah gagal `isValidContactIconKey()`, fallback default `building` & `factory` bekerja.
     - `services/settingService.js` (`buildSettingUpdates`): terima key valid & badge `<= 60` char (strip tag HTML); tolak key ikon di luar whitelist & SVG mentah dengan `SettingValidationError`; tolak badge `> 60` char dengan `SettingValidationError`.
     - `services/publicContactService.js`: `getContactPageData` & `buildContactFallbackPayload` menghasilkan ikon default `factory` & `building`, badge kustom sesuai bahasa ID/EN, dan fallback ke `t('contact.badge_*')` saat kosong.
  2. Buat Playwright E2E test `tests/test-about-timeline-and-contact-qa.js` pada viewport `320px`, `375px`, `390px`, `768px`, `1024px`, dan `1440px`:
     - `/about` (ID & EN) pada `320px/375px/390px/768px`: pastikan `.abt-htl-year-nav` memiliki `scrollHeight <= clientHeight`, `scrollTop === 0` setelah upaya scroll vertikal, scroll horizontal berfungsi, auto-center chip aktif berjalan saat scroll/klik, area sentuh pill `>= 44px`, tanpa horizontal overflow halaman, 0 console error.
     - `/admin/settings`: login Superadmin, verifikasi dropdown `eu-dd-native` & pratinjau SVG langsung berubah saat pilihan ikon diganti, simpan ikon (`warehouse`/`building`) & badge kustom (ID/EN), reload untuk pastikan persisten, uji penolakan input invalid, lalu pulihkan nilai awal di blok `finally`.
     - `/contact` (ID & EN) pada `320px` & `1440px`: verifikasi ikon & badge dinamis tampil tepat, form RFQ (`#rfqForm`) dan peta (`.cf-maps-iframe`) tetap utuh, 0 console error, 0 horizontal overflow.
- **Kontrak Data Eksplisit:**
  - Zero console errors & zero uncaught page errors di seluruh skenario.
  - DB lokal wajib dikembalikan ke nilai semula setelah tes admin selesai (`try ... finally`).
- **Referensi Pola:** `tests/test-about-counter-ticket-qa.js`, `tests/test-admin-batch2-services.js`.
- **Batasan Negatif:** Dilarang memodifikasi kode produksi di luar test pada task ini; dilarang meninggalkan kredensial hardcoded sensitif atau data uji kotor di DB.
- **Skill Relevan (maks 2):** `browser-testing-with-devtools`, `test-driven-development`.
- **Verifikasi Deterministik:**
  - `npm run lint && npm run lint:views && npm run lint:i18n`
  - `node --test tests/test-contact-card-cms.js`
  - `node tests/test-about-timeline-and-contact-qa.js`

---

## 5. Dampak Ukuran Modul (Batas ~8 KB & `INDEX.md` Maks 60 Baris — Tanpa Pecah Sub-Modul)

Sesuai arahan Azis, **tidak ada pemecahan sub-modul baru** agar konteks tetap menyatu. Perampingan redaksi berulang (tanpa menghapus satu pun syarat fungsional atau kontrak teknis) diterapkan saat Tahap 3 (`MERGE`):

| Berkas | Ukuran Saat Ini | Target Pasca-Merge | Status | Strategi Perampingan Redaksi |
| :--- | :---: | :---: | :---: | :--- |
| `.agents/INDEX.md` | 54 baris | **54 baris** | Aman (`<= 60`) | Tidak menambah baris baru |
| `.agents/prd/contact-footer.md` | 7,60 KB (7.597 B) | **<= 7,85 KB** | Aman (`< 8 KB`) | Ringkas pengulangan detail field di `FR-14` & frasa panjang di `FR-26`/CTA sebelum menyisipkan `FR-29` |
| `.agents/tech/contact-footer.md` | 7,78 KB (7.778 B) | **<= 7,85 KB** | Aman (`< 8 KB`) | Padatkan deskripsi berulang di Bagian 4 (CTA/CSS) dan catat key ikon/badge + `locationAppearance` secara ringkas merujuk `utils/contactIcons.js` |
| `.agents/prd/settings.md` | 5,61 KB (5.614 B) | **~6,20 KB** | Aman (`< 8 KB`) | Tambah `FR-30` langsung di tempat |
| `.agents/tech/settings.md` | 7,89 KB (7.885 B) | **<= 7,85 KB** | Aman (`< 8 KB`) | Padatkan kalimat prosa pada Bagian 4–7 (termasuk menyelaraskan `admin.css` -> `admin/page-settings.css`) sebelum menambahkan 6 key ikon/badge, validasi whitelist, & partial `location-appearance-fields.ejs` |
| `.agents/prd/public-about-timeline.md` | 6,55 KB (6.549 B) | Tidak diubah | Aman | Bug fix CSS tanpa ubah spek |
| `.agents/tech/public-about-timeline.md` | 8,18 KB (8.181 B) | Tidak diubah | Tidak tersentuh | Hanya pembaruan tanggal verifikasi saat CLOSE |

---

## 6. Rencana CLOSE (Setelah Seluruh Task `T-500..T-504` `[DONE]`)
1. Jalankan gerbang kualitas penuh: `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, `node --test tests/test-contact-card-cms.js`, dan `node tests/test-about-timeline-and-contact-qa.js`.
2. Hapus seluruh penanda `[PENDING T-500..T-504]` pada `prd/contact-footer.md`, `tech/contact-footer.md`, `prd/settings.md`, dan `tech/settings.md`.
3. Pindahkan `changes/2026-12-05_about-timeline-mobile-and-contact-card-cms.md` ke `.agents/archive/`.
4. Pindahkan `T-500..T-504` dari `.agents/3-TASKS.md` ke `.agents/archive/tasks-index-full.md` (perbarui total arsip menjadi `504 Task (T-01 s/d T-504)`, nomor berikutnya `T-505`).
5. Perbarui stempel `Terakhir diverifikasi` ke tanggal selesai pada:
   - `prd/contact-footer.md`, `tech/contact-footer.md`
   - `prd/settings.md`, `tech/settings.md`
   - `tech/public-about-timeline.md`
   - `.agents/INDEX.md` (tetap 54 baris)
6. **Draf 1 baris `.agents/CHANGELOG.md`:**
   `- 2026-12-05 | Perbaikan scroll vertikal nav tahun timeline mobile (/about) & kustomisasi ikon SVG whitelist + badge kartu lokasi kontak via CMS Settings | T-500..T-504`
