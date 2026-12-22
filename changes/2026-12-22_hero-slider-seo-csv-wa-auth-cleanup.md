# Proposal: Perbaikan Sinkronisasi Hero Slider, Optimasi Query SEO & Streaming CSV, Perbaikan Toggle WhatsApp, Whitelist Error Login, dan Pembersihan JWT Legacy

Status: MERGED TO SPEC (Tahap 3 Selesai — Siap Tahap 4 Implementasi `T-645`..`T-657`)
Tanggal: 2026-12-22
Slug: `2026-12-22_hero-slider-seo-csv-wa-auth-cleanup`
Keputusan Terkunci: `1a, 2a, 3a, 4a, 5a, 6b`

---

## 1. Konteks
Proposal ini memperbaiki bug desinkronisasi trackbar dan macetnya autoplay Hero Banner Slider setelah interaksi manual (desktop & mobile), mengoptimalkan query *SEO Cannibalization Guard* serta ekspor CSV produk/inquiry agar berbasis streaming berbatas, mengaktifkan penuh pengaturan `whatsapp_floating_enabled`, membatasi parameter `?error=` di `/admin/login` dengan whitelist anti-spoofing, serta menghapus sisa dependensi dan kode JWT legacy setelah migrasi penuh ke `express-session` + MySQL `sessions`.
Homepage hanya menyentuh section Hero Banner Slider (`hero-slider.ejs`, `home-hero.css`, `home-hero-slider.js`); 7 section beranda lainnya tetap dibekukan.

---

## 2. Delta Spesifikasi (Telah Di-Merge ke `prd/` & `tech/` dengan `[PENDING T-xxx]`)
- **Public Home Hero (`1a`):** `.agents/prd/public-home.md` (`FR-55`) & `.agents/tech/public-home-hero.md` (`[PENDING T-645]`).
- **SEO Cannibalization (`2a`):** `.agents/prd/seo-analyzer.md` (`FR-48`) & `.agents/tech/seo-analyzer.md` (`[PENDING T-646]`).
- **Streaming CSV Berbatas (`3a`):** `.agents/prd/admin-products-rfq.md` (`FR-56`), `.agents/prd/admin-cms.md` (`FR-16`), & `.agents/tech/admin-products-rfq.md` (`[PENDING T-647, T-648, T-649]`).
- **Toggle WhatsApp Melayang (`4a`):** `.agents/prd/settings.md` (`FR-22`), `.agents/tech/settings.md`, `.agents/prd/contact-footer.md` (`FR-15`), & `.agents/tech/contact-footer.md` (`[PENDING T-650]`).
- **Whitelist `?error=` Login (`5a`) & Penghapusan JWT Legacy (`6b`):** `.agents/prd/admin-cms.md` (`FR-01`), `.agents/tech/admin-auth-security.md` (`[PENDING T-651, T-656, T-657]`), & arsip fitur dihapus `.agents/archive/removed-jwt-legacy-auth.md`.

---

## 3. Keputusan Terkunci (Disetujui 2026-12-22)

| # | Topik | Pilihan | Ringkasan Keputusan |
| :---: | :--- | :---: | :--- |
| **1** | Pause Autoplay Hero | **1a** | Pause HANYA saat drag sentuh, tab tidak aktif (`visibilitychange`), atau navigasi keyboard (`:focus-visible`); hover kursor desktop & klik pointer tidak menghentikan autoplay. |
| **2** | Cakupan SEO Cannibalization (`FR-48`) | **2a** | Periksa hanya produk aktif/published (`status = 'published' AND is_active = 1`) dan artikel `published` dengan filter kecocokan langsung di SQL (`WHERE` + `LIMIT 50`). |
| **3** | Streaming & Batas CSV (`FR-56`) | **3a** | Streaming per batch (*keyset pagination*, `200` baris/batch + `res.write` langsung) dengan batas pengaman maksimum `10.000` baris per ekspor (produk: 1 pass ringan label kolom `size_table` lalu stream baris). |
| **4** | Pengaturan `whatsapp_floating_enabled` | **4a** | Aktifkan penuh: toggle switch *"Tampilkan Tombol WhatsApp Melayang"* (default `'1'`) di `whatsapp-service-card.ejs`, normalisasi `'1'`/`'0'` di `settingService.js`, dan guard di `whatsapp-btn.ejs`. |
| **5** | Whitelist `?error=` `/admin/login` | **5a** | Whitelist `session_expired` & `auth_required` di `authController.loginView`, dan `authMiddleware.requireAuth` mengirim `?error=session_expired` saat sesi/cookie lama tidak valid/hilang (redirect polos jika belum pernah punya sesi). |
| **6** | 22 Skrip QA Historis `test-t244`..`test-t293` | **6b** | Hapus 22 skrip QA historis one-off yang tidak terdaftar di `package.json` & sebagian merujuk modul terhapus (`capabilities`/`leads`); migrasikan 13 berkas test aktif ke `express-session`. |

---

## 4. Daftar Task Ter-Merge (`T-645` s/d `T-657`)
- [T-645](.agents/tasks/T-645.md) `[Neon Medium]` Perbaikan Sinkronisasi Trackbar, Autoplay & Touch Swipe Hero Banner Slider *(Bergantung: -)*
- [T-646](.agents/tasks/T-646.md) `[Neon Medium]` Optimasi Query SQL SEO Cannibalization Guard (`FR-48`) *(Bergantung: -)*
- [T-647](.agents/tasks/T-647.md) `[Neon Medium]` Mesin Streaming CSV & Optimasi Ekspor CSV Inquiry/RFQ (`FR-56`) *(Bergantung: -)*
- [T-648](.agents/tasks/T-648.md) `[Neon Medium]` Optimasi Streaming Ekspor CSV Produk Berbatas (`FR-56`) *(Bergantung: T-647)*
- [T-649](.agents/tasks/T-649.md) `[Helium Medium]` Unit Test Streaming CSV Produk & Inquiry + Sinkronisasi Test Eksisting *(Bergantung: T-647, T-648)*
- [T-650](.agents/tasks/T-650.md) `[Neon Medium]` Aktivasi Penuh Toggle `whatsapp_floating_enabled` di Settings & Floating WA *(Bergantung: -)*
- [T-651](.agents/tasks/T-651.md) `[Neon Medium]` Whitelist Kode `?error=` Halaman `/admin/login` & Redirect `session_expired` *(Bergantung: -)*
- [T-652](.agents/tasks/T-652.md) `[Neon Medium]` Helper Sesi Admin untuk Test & Migrasi Test Bulk Delete + SEO API dari JWT *(Bergantung: -)*
- [T-653](.agents/tasks/T-653.md) `[Helium Medium]` Migrasi Test SEO Meta & Visual CSS QA dari JWT ke Sesi MySQL (Batch 1) *(Bergantung: T-652)*
- [T-654](.agents/tasks/T-654.md) `[Helium Medium]` Migrasi Test Regresi, Playwright Audit & Modul 10 dari JWT ke Sesi MySQL (Batch 2) *(Bergantung: T-652)*
- [T-655](.agents/tasks/T-655.md) `[Helium Medium]` Hapus 22 Skrip QA Historis One-Off (`test-t244`..`test-t293`) *(Bergantung: -)*
- [T-656](.agents/tasks/T-656.md) `[Neon Medium]` Hapus Kode JWT Legacy di `authService.js`, `secrets.js`, & Sinkronisasi Unit/Security Tests *(Bergantung: T-652..T-655)*
- [T-657](.agents/tasks/T-657.md) `[Helium Medium]` Hapus Dependensi `jsonwebtoken` & Bersihkan Referensi JWT di `.env.example` dan `README.md` *(Bergantung: T-656)*

---

## 5. Rencana CLOSE
1. **Gerbang Kualitas Penuh (Tahap 5):** Jalankan `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`, `npm run test:unit`, `npm test`, serta verifikasi Playwright untuk Hero Slider (desktop & mobile, klik manual + touch swipe + reduced motion), Settings WhatsApp toggle (`4a`), dan `/admin/login?error=...` (`5a`).
2. **Pembaruan Tanggal Verifikasi Modul & `.agents/INDEX.md`:** Hapus `[PENDING T-xxx]` dan perbarui `Terakhir diverifikasi` pada 12 modul (`prd/` & `tech/`: `public-home`, `public-home-hero`, `seo-analyzer`, `admin-products-rfq`, `settings`, `contact-footer`, `admin-cms`, `admin-auth-security`) serta `.agents/INDEX.md` (tetap `<= 60` baris).
3. **Pengarsipan:** Pindahkan proposal ini ke `.agents/archive/`, arsipkan task `git mv .agents/tasks/T-645.md ... .agents/tasks/T-657.md .agents/archive/tasks/2026-12-22_hero-slider-seo-csv-wa-auth-cleanup/`, hapus baris task selesai dari `.agents/3-TASKS.md`.
4. **Draf 1 Baris `.agents/CHANGELOG.md`:**
   - `2026-12-22 | Sinkronisasi autoplay & trackbar hero slider, optimasi query SQL SEO cannibalization & streaming CSV berbatas (FR-56), aktivasi toggle whatsapp_floating_enabled, whitelist ?error= login admin, dan penghapusan total JWT legacy | T-645..T-657`
