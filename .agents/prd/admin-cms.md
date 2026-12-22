Status: ACTIVE | Terakhir diverifikasi: 2026-12-17 | Kode: routes/adminRoutes.js, controllers/admin/, services/, views/admin/

# PRD: Modul Admin & CMS (Admin CMS & Users)

## 1. Ringkasan & Ruang Lingkup

Modul Admin CMS mengelola panel kendali konten, manajemen pengguna, kontrol akses berbasis peran (RBAC), tinjauan metrik ringkasan pada dashboard, serta pengelolaan prospek masuk (inquiries/RFQ). Spesifikasi formulir produk admin dan paginasi dinamis (`FR-26` s/d `FR-28`, `FR-31`, `FR-32`) dipisahkan ke sub-modul [prd/admin-products-rfq.md](admin-products-rfq.md), dan standar komponen UI lintas modul didokumentasikan pada [prd/admin-ui.md](admin-ui.md).

---

## 2. Functional Requirements

### FR-01: Autentikasi Login Admin

- Akses melalui antarmuka khusus di `/admin/login`.
- Input kredensial: Email dan Password.
- Mekanisme sesi stateful server-side berbasis `express-session` + `express-mysql-session` (tanpa JWT legacy `[PENDING T-656, T-657]`) dengan cookie HttpOnly aman, regenerasi ID sesi saat login (`req.session.regenerate`), serta verifikasi eksistensi dan peran akun langsung dari database pada setiap permintaan admin.
- Parameter `?error=` pada `GET /admin/login` hanya menerima kode whitelist server-side (`session_expired`, `auth_required`) yang dipetakan ke pesan statis; teks bebas diabaikan. Middleware autentikasi mengarahkan sesi/cookie kedaluwarsa ke `/admin/login?error=session_expired` (redirect polos bila belum pernah memiliki cookie sesi) (`[PENDING T-651]`).
- Proteksi brute-force & anti-enumerasi: batas 5 gagal/15 mnt dengan inkremen SQL atomik (`locked_until`), dummy `bcrypt.compare` bila email tidak terdaftar, serta respons seragam HTTP `401` + pesan generik untuk seluruh kegagalan kredensial/lock; counter reset otomatis setelah `locked_until` kedaluwarsa.

### FR-02: Logout Admin

- Mengakhiri sesi hanya melalui `POST /admin/logout` berproteksi token CSRF (`<form>` POST pada UI admin; rute `GET /admin/logout` dihapus).
- Menghancurkan baris sesi di MySQL (`req.session.destroy`), menghapus cookie `euodoo_session` dengan atribut identik (`path`, `httpOnly`, `sameSite`, `secure`), dan mengarahkan ke `/admin/login` sehingga cookie lama langsung ditolak.

### FR-03: Ganti Password Pengguna

- Pengguna yang telah diautentikasi dapat memperbarui kata sandi mandiri di `/admin/change-password`.
- Validasi kata sandi saat ini, panjang sandi baru minimal 8 karakter & maksimal 72 byte UTF-8 (mencegah *silent truncation* bcrypt, tanpa memangkas spasi valid), hash bcrypt cost `12`, serta tolak sandi baru yang sama dengan sandi lama.
- Setelah hash diperbarui, sistem meregenerasi sesi baru untuk browser aktif (pesan sukses tampil mulus) dan menghapus seluruh baris sesi lain milik `user_id` terkait di MySQL agar semua perangkat lain langsung terputus.

### FR-04: Role-Based Access Control (RBAC)

- Tiga tingkatan peran pengguna:
  1. **Superadmin:** Hak akses penuh ke seluruh menu sistem, termasuk Pengaturan Situs, Manajemen Pengguna, dan Penghapusan Data Media.
  2. **Admin:** Hak akses operasional mengelola Banner, Merek, Produk, Kategori, Berita, Kapabilitas, Konten Beranda, Tentang Kami, Kontak, dan Inquiries. Tidak dapat mengelola Pengguna atau Pengaturan Global.
  3. **Editor:** Hak akses terbatas hanya untuk mengelola Artikel Berita, Kategori Berita, dan mengunggah ke Media Library.

### Dashboard CMS Terpadu (`/admin/dashboard`)

- Ringkasan metrik operasional: Inquiry Baru belum dibaca, Total Produk Aktif, dan Jumlah Artikel Berita terpublikasi.
- **Tabel Inquiry RFQ Terbaru:** Tepat **10 data terbaru** (`ORDER BY created_at DESC, id DESC LIMIT 10` di query DB), tanpa paginasi. Desktop (`> 768px`) tanpa wrapper scroll (`overflow: visible`); mobile (`<= 768px`) tetap `overflow-x: auto`. Menyertakan pintasan **"Lihat Seluruh Inquiry"** (`/admin/inquiries`) dan state kosong rapi.

### FR-16: Pengelolaan Inquiries / Permintaan Penawaran RFQ

- Tinjauan formulir masuk di `/admin/inquiries` (alias `/admin/leads`), filter status whitelist (`all`, `baru`, `dibaca`, `ditindaklanjuti`, `ditolak`), pencarian kata kunci, modal pratinjau `#inquiryQuickModal`, halaman detail `/admin/inquiries/:id`, catatan internal `admin_notes`, paginasi dinamis `.pgn-*` (`FR-31`), dan ekspor `.csv` `/admin/inquiries/export` secara *streaming* berbatas (`FR-56`, `200` baris/batch, maks `10.000` baris) (`[PENDING T-647]`).

### FR-23: Manajemen Pengguna (Superadmin Only)

- Pembuatan akun baru (`/admin/users/create`), daftar pengguna (`/admin/users`), pengeditan peran, dan penghapusan akun; validasi skema terpusat termasuk sandi `8` char s/d `72` byte UTF-8 & hash bcrypt cost `12` (`FR-52`).
- Pencegahan penghapusan akun diri sendiri yang sedang login.
- Perubahan peran, perubahan kata sandi, perubahan email oleh Superadmin, maupun penghapusan akun wajib langsung menghapus baris sesi milik `user_id` target di MySQL.

### FR-35: Proteksi Noindex Total Portal & Login Admin

- Seluruh halaman login (`/admin/login`), dashboard, modul CMS, halaman 401/403/429/404/500, penolakan CSRF `/admin/*`, JSON API, dan ekspor CSV wajib tidak dapat diindeks (`X-Robots-Tag`, `<meta name="robots">`, `Disallow: /admin*` di [prd/seo-security.md](seo-security.md)). Validasi skema & masking error admin mengikuti `FR-52`.

### Formulir Produk, Paginasi Dinamis & Bulk Delete Admin
- Persyaratan `FR-26` (Formulir Produk Terpadu), `FR-27` (Validasi Server-Side), `FR-28` (Tombol CTA Produk), `FR-31` (Paginasi RFQ), dan `FR-32` (Paginasi Produk Admin) dirinci pada sub-modul [prd/admin-products-rfq.md](admin-products-rfq.md).
- Persyaratan `FR-41` (Revamp Tabs Admin Growing Underline) dan `FR-42` (Bulk Delete Produk, Kategori Produk, Berita `/admin/posts`, & Kategori Berita `/admin/post-categories`) dirinci pada [prd/admin-ui-tabs-bulk.md](admin-ui-tabs-bulk.md).

---

## 3. Keputusan Desain & Fungsional Terkunci

| Keputusan                                                   | Alasan 1 Kalimat                                                                                                                                       | Tanggal    |
| :---------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- | :--------- |
| **Tabel RFQ Dashboard `LIMIT 10` & Scroll Mobile Only**     | Membatasi dashboard hanya 10 inquiry terbaru tanpa paginasi, menghapus scroll di desktop, dan mempertahankan scroll horizontal di mobile agar ringkas. | 2026-11-09 |
| **Pemisahan Peran 3 Tingkat (Superadmin/Admin/Editor)**     | Mencegah staf konten mengubah pengaturan sensitif dan memastikan privasi data kontak prospek terjaga.                                                  | 2026-10-05 |
| **Tabel Resmi Tunggal `inquiries`**                         | Memusatkan pencatatan seluruh saluran formulir RFQ ke satu tabel database terstruktur.                                                                 | 2026-10-06 |
| **Sesi MySQL Stateful (`express-session`) & Pencabutan Instan** | Mencabut sesi secara seketika saat logout, ganti password, ubah role/email/password, atau hapus akun tanpa menunggu cookie kedaluwarsa. | 2026-12-14 |
| **Proteksi Noindex Total Rute `/admin*` (`FR-35`)** | Menjamin tidak ada halaman login, endpoint CMS, API JSON, ekspor CSV, maupun halaman error admin yang dapat terindeks mesin pencari.                  | 2026-11-17 |
