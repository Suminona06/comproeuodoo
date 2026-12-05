# TASKS: Website Company Profile PT Euodoo

## Ringkasan Status Task

- **Task Aktif Terbuka:** 5 Task Open (`T-500` s/d `T-504`)
- **Total Task Selesai Terarsip:** 499 Task (T-01 s/d T-499)
- **Arsip Task Lengkap:** Seluruh riwayat dan detail task historis disimpan di [archive/tasks-index-full.md](archive/tasks-index-full.md).
- **Aturan Penomoran Task Baru:** Setiap penambahan task implementasi baru berikutnya WAJIB melanjutkan penomoran mulai dari **T-505**.
- **Aturan Eksekusi Multi-Sesi:** Kerjakan **hanya 1 `T-xxx`** per sesi baru. Setelah `[DONE]`, **BERHENTI**.

---

## Task Aktif / Terbuka (Open Tasks)

*Sumber Proposal:* [changes/2026-12-05_about-timeline-mobile-and-contact-card-cms.md](../changes/2026-12-05_about-timeline-mobile-and-contact-card-cms.md) (Keputusan terkunci: `1a, 2a, 3a, 4a, 5a`, tanpa pecah sub-modul).

- [x] **T-500** [DONE] `[Tier: Hydrogen Medium]` — **Perbaikan Bug Scroll Vertikal `.abt-htl-year-nav` Mobile pada Timeline About (Tanpa Ubah Spek)**
  - **File Terdampak (1 file):** `public/css/components/about-timeline.css`
  - **Akar Masalah Terverifikasi:** Di `@media (max-width: 1023px)` (baris 391–428), `.abt-htl-year-nav` hanya menyetel `overflow-x: auto; padding-bottom: 2px;` (mengomputasi `overflow-y: auto`), sedangkan `.abt-htl-year-pill::after { inset: -5px 0; }` meluas `5px` ke atas/bawah tombol `34px`, memicu overflow vertikal ~`8px` (`scrollHeight > clientHeight`). `public/js/about-story.js` tidak mengubah `scrollTop`.
  - **Langkah Kerja:**
    1. Buka `public/css/components/about-timeline.css` pada blok `@media (max-width: 1023px)`.
    2. Pada `.abt-htl-year-nav`, tambahkan `overflow-y: hidden;`, `overscroll-behavior-x: contain;`, dan `touch-action: pan-x pan-y;` agar scroll vertikal internal nonaktif tanpa memblokir gestur scroll vertikal halaman.
    3. Ganti `padding-bottom: 2px;` pada `.abt-htl-year-nav` dengan `padding-block: 6px; padding-inline: 2px; margin-block: -6px;` agar perluasan `::after` (`inset: -5px 0`) dan *focus ring* tertampung penuh tanpa menambah tinggi sticky bar.
    4. Pertahankan `.abt-htl-year-pill::after { inset: -5px 0; }` agar area sentuh mobile tetap `>= 44px` (`FR-33`).
    5. Pastikan tidak ada celah antara `.abt-htl-sidebar` dan `.site-header` di viewport `320px–1023px`.
  - **Kontrak Data / CSS:** Invarian runtime di `< 1024px`: `yearNav.scrollHeight <= yearNav.clientHeight`, `yearNav.scrollTop === 0`, `overflowY === 'hidden'`, `overflowX === 'auto'`; 100% token (0 hex).
  - **Referensi Pola:** `public/css/components/about-timeline.css` (baris 372–444), `public/js/about-story.js` (`centerActiveChip`, baris 127–134).
  - **Batasan Negatif:** Dilarang menyentuh `public/js/about-story.js`, `views/partials/about/history-timeline.ejs`, `public/css/components/about-story.css`, atau memakai `touch-action: pan-x` tunggal.
  - **Skill (maks 2):** `antislop-layoutmobile`, `modern-web-guidance`.
  - **Verifikasi:** `npm run lint && npm run lint:views` + verifikasi `/about` viewport `320px/375px/390px/768px` (`scrollHeight <= clientHeight`, scroll horizontal & auto-center berjalan, `documentElement.scrollWidth <= innerWidth`).

- [x] **T-501** [DONE] `[Tier: Argon Medium]` — **Registry Ikon Kontak SVG Whitelist & Validasi Backend Settings**
  - **File Terdampak (3 file):** `utils/contactIcons.js` *(baru)*, `services/settingService.js`, `controllers/admin/settingController.js`
  - **Langkah Kerja:**
    1. Buat `utils/contactIcons.js` (meniru `utils/ticketIcons.js`) berisi 8 ikon SVG terkurasi (`viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`): `factory`, `building`, `warehouse`, `briefcase`, `map-pin`, `home`, `truck`, `store`, masing-masing memiliki `{ key, label_id, label_en, svg }`.
    2. Ekspor `CONTACT_ICONS`, `CONTACT_ICON_KEYS`, `DEFAULT_OFFICE_ICON = 'building'`, `DEFAULT_FACTORY_ICON = 'factory'`, `CONTACT_BADGE_MAX_LEN = 60`, `isValidContactIconKey(key)`, `resolveContactIconKey(key, fallbackKey)`, dan `getContactIconSvg(key, className = '', fallbackKey = DEFAULT_OFFICE_ICON)`.
    3. Di `services/settingService.js` (jaga total file `<= 300` baris, fungsi `<= 40` baris), tambah `applyContactCardAppearanceUpdates(updates, body)` dan panggil dari `buildSettingUpdates()`:
       - `office_card_icon` & `factory_card_icon`: kosong/undefined -> default (`'building'`/`'factory'`); nilai non-kosong di luar `isValidContactIconKey()` -> lempar `SettingValidationError` (tolak SVG mentah/key asing).
       - `office_badge_id`, `office_badge_en`, `factory_badge_id`, `factory_badge_en`: sanitasi `stripHtmlTags(val)` dari `settingFooterService.js`; jika panjang `> 60` -> lempar `SettingValidationError`; jika kosong -> simpan `''`.
    4. Di `controllers/admin/settingController.js`, impor dan oper `contactIcons`, `contactIconKeys`, `DEFAULT_OFFICE_ICON`, `DEFAULT_FACTORY_ICON`, `CONTACT_BADGE_MAX_LEN`, `getContactIconSvg` ke `res.render('admin/settings/index', ...)`.
  - **Kontrak Data:** Key `settings`: `office_card_icon`, `office_badge_id`, `office_badge_en`, `factory_card_icon`, `factory_badge_id`, `factory_badge_en`. Whitelist: `['factory','building','warehouse','briefcase','map-pin','home','truck','store']`. Badge maks `60` char; error redirect `/admin/settings?error=...`. Key i18n publik tetap memakai `contact.badge_head_office` & `contact.badge_factory` yang sudah simetris di `locales/id.json` & `locales/en.json`.
  - **Referensi Pola:** `utils/ticketIcons.js`, `services/settingFooterService.js` (`stripHtmlTags`, `SettingValidationError`, `validateFooterDescriptions`), `services/settingService.js` (`applyWhatsAppAndToggleUpdates`).
  - **Batasan Negatif:** Dilarang menerima/menyimpan SVG mentah dari user; dilarang membuat migrasi SQL DDL; dilarang menyentuh view EJS, CSS, `public/js/`, atau mengekspor `users`/`inquiries`.
  - **Skill (maks 2):** `security-and-hardening`, `api-and-interface-design`.
  - **Verifikasi:** `npm run lint && npm run lint:i18n && node --test tests/test-admin-batch2-services.js`.

- [x] **T-502** [DONE] `[Tier: Argon Medium]` — **Form Pemilih Ikon, Pratinjau SVG Langsung & Input Badge di Admin Settings**
  - **File Terdampak (4 file):** `views/admin/settings/partials/location-appearance-fields.ejs` *(baru, `<= 100` baris)*, `views/admin/settings/partials/dual-location-card.ejs` *(jaga `<= 100` baris)*, `public/js/admin-settings.js`, `public/css/admin/page-settings.css`
  - **Langkah Kerja:**
    1. Buat `views/admin/settings/partials/location-appearance-fields.ejs` (`<= 100` baris, nesting `<= 2`, 0 komentar HTML/inline):
       - Kotak pratinjau `.stg-loc-icon-preview.stg-loc-icon-preview--<%= tone %>` (`id="<%= prefix %>_icon_preview"`) merender `<%- getContactIconSvg(activeIcon, 'stg-loc-icon-svg', defaultIcon) %>` + dropdown `<select id="<%= prefix %>_card_icon" name="<%= prefix %>_card_icon" class="form-select eu-dd-native" data-eu-dropdown="outlined" data-stg-icon-preview="<%= prefix %>_icon_preview">`.
       - Baris `.form-row-2` untuk `id="<%= prefix %>_badge_id"` dan `id="<%= prefix %>_badge_en"` (`maxlength="60"`, placeholder fallback default) + `.form-hint` keterangan fallback.
    2. Perbarui `views/admin/settings/partials/dual-location-card.ejs`: sertakan `location-appearance-fields` untuk Lokasi 1 (`office`, `primary`, default `building`) & Lokasi 2 (`factory`, `accent`, default `factory`), serta render sekali `<template id="stg-contact-icon-<%= k %>"><%- getContactIconSvg(k, 'stg-loc-icon-svg') %></template>` untuk semua `contactIconKeys`.
    3. Di `public/js/admin-settings.js` (fungsi `<= 40` baris), tambah `initLocationIconPreviews()` dan panggil di `bootAdminSettings()`: dengarkan `change` pada `select[data-stg-icon-preview]` dan swap isi pratinjau via `previewBox.replaceChildren(template.content.cloneNode(true))` (0 `innerHTML`).
    4. Di `public/css/admin/page-settings.css`, tambah class terisolasi `.stg-loc-appearance`, `.stg-loc-icon-row`, `.stg-loc-icon-preview`, `.stg-loc-icon-preview--primary`, `.stg-loc-icon-preview--accent`, `.stg-loc-icon-svg` memakai 100% token `tokens.css` (0 hex).
  - **Kontrak Data / UI:** Field POST `office_card_icon`, `office_badge_id`, `office_badge_en`, `factory_card_icon`, `factory_badge_id`, `factory_badge_en`; template ID `stg-contact-icon-<key>`; prefix CSS `.stg-loc-*`.
  - **Referensi Pola:** `views/admin/about/partials/tab-nilai-card.ejs` (baris 4–28), `public/js/admin.js` (baris 180–191), `public/css/admin/page-settings.css`.
  - **Batasan Negatif:** Dilarang mengubah `.form-card`, `.form-group`, `.form-row-2`; dilarang menulis hex, `style="..."`, inline script/handler, `innerHTML`, atau komentar HTML; dilarang menyentuh `/admin/contact` atau view publik.
  - **Skill (maks 2):** `antislop-ui`, `antislop-human`.
  - **Verifikasi:** `npm run lint && npm run lint:views`.

- [x] **T-503** [DONE] `[Tier: Hydrogen Medium]` — **Render Ikon & Label Badge Dinamis pada Halaman `/contact` Publik**
  - **File Terdampak (3 file):** `services/publicContactService.js`, `views/partials/contact/locations-map.ejs`, `public/css/components/contact-page.css`
  - **Langkah Kerja:**
    1. Di `services/publicContactService.js`, impor `DEFAULT_OFFICE_ICON`, `DEFAULT_FACTORY_ICON`, `getContactIconSvg` dari `../utils/contactIcons.js` dan tambah `buildLocationCardAppearance(settings = {}, currentLang = 'id', t)` (`<= 30` baris): resolusi `officeIconSvg` (default `building`), `factoryIconSvg` (default `factory`), `officeBadge` (`isEn ? settings.office_badge_en : settings.office_badge_id` trim -> fallback `t('contact.badge_head_office')`), dan `factoryBadge` (`isEn ? settings.factory_badge_en : settings.factory_badge_id` trim -> fallback `t('contact.badge_factory')`).
    2. Sertakan `locationAppearance` dalam return `getContactPageData()` dan `buildContactFallbackPayload()`.
    3. Di `views/partials/contact/locations-map.ejs` (`<= 100` baris, nesting `<= 2`), ganti SVG rumah & *briefcase* hardcoded dengan `<%- appearance.officeIconSvg %>` & `<%- appearance.factoryIconSvg %>`, serta badge statis dengan `<%= appearance.officeBadge %>` & `<%= appearance.factoryBadge %>` (wajib `<%=` escaped, lengkap dengan fallback aman bila `locationAppearance` undefined).
    4. Di `public/css/components/contact-page.css`, tambah `.cf-office-icon-svg { width: 20px; height: 20px; flex-shrink: 0; display: block; }` (0 hex baru).
  - **Kontrak Data:** `locationAppearance: { officeIconSvg, factoryIconSvg, officeBadge, factoryBadge }`; default tanpa nilai DB: Head Office `building` + `t('contact.badge_head_office')`, Factory `factory` + `t('contact.badge_factory')`.
  - **Referensi Pola:** `views/partials/contact/locations-map.ejs` (baris 24–77), `services/publicContactService.js` (`getContactPageData`, `buildContactFallbackPayload`).
  - **Batasan Negatif:** Dilarang menyentuh `views/public/index.ejs`, `views/partials/footer.ejs`, `views/partials/contact/rfq-form.ejs`, `public/js/contact.js`, CSRF, maupun Turnstile.
  - **Skill (maks 2):** `antislop-ui`, `antislop-human`.
  - **Verifikasi:** `npm run lint && npm run lint:views && npm run lint:i18n`.

- [x] **T-504** [DONE] `[Tier: Argon Medium]` — **Unit Test & E2E Playwright Regresi Timeline Mobile + Contact Card CMS**
  - **File Terdampak (2 file):** `tests/test-contact-card-cms.js` *(baru — `node:test`)*, `tests/test-about-timeline-and-contact-qa.js` *(baru — Playwright E2E)*
  - **Langkah Kerja:**
    1. Buat `tests/test-contact-card-cms.js` (`node:test` + `node:assert/strict`) menguji: (a) `utils/contactIcons.js` (8 key valid, tolak key asing/SVG mentah, default `building`/`factory`); (b) `services/settingService.js` (`buildSettingUpdates` simpan key valid + badge `<= 60` strip HTML, lempar `SettingValidationError` untuk key asing/SVG mentah/badge `> 60`); (c) `services/publicContactService.js` (default ikon `factory`/`building`, badge kustom ID/EN, fallback `t('contact.badge_*')`).
    2. Buat `tests/test-about-timeline-and-contact-qa.js` (Playwright `320px/375px/390px/768px/1024px/1440px`):
       - `/about` (ID & EN) `< 1024px`: `.abt-htl-year-nav` `scrollHeight <= clientHeight`, `scrollTop === 0`, scroll horizontal & auto-center chip berjalan, area sentuh `>= 44px`, 0 horizontal overflow halaman, 0 console error.
       - `/admin/settings`: login Superadmin, cek dropdown `eu-dd-native` & pratinjau SVG live berubah saat pilih opsi, simpan ikon & badge kustom (ID/EN), reload persisten, uji penolakan nilai invalid, lalu pulihkan nilai awal di blok `finally`.
       - `/contact` (ID & EN): ikon & badge dinamis tampil tepat, form RFQ (`#rfqForm`) & iframe peta (`.cf-maps-iframe`) tetap utuh, 0 console error, 0 horizontal overflow.
  - **Kontrak Data:** Zero console/page errors; DB lokal wajib dipulihkan ke state awal di `try ... finally`.
  - **Referensi Pola:** `tests/test-about-counter-ticket-qa.js`, `tests/test-admin-batch2-services.js`.
  - **Batasan Negatif:** Dilarang memodifikasi kode produksi pada task ini; dilarang meninggalkan data tes kotor di DB.
  - **Skill (maks 2):** `browser-testing-with-devtools`, `test-driven-development`.
  - **Verifikasi:** `npm run lint && npm run lint:views && npm run lint:i18n && node --test tests/test-contact-card-cms.js && node tests/test-about-timeline-and-contact-qa.js`.
