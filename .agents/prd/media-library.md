Status: ACTIVE | Terakhir diverifikasi: 2026-12-18 | Kode: controllers/admin/mediaController.js, views/admin/media/, views/partials/media-picker-modal.ejs

# PRD: Modul Media Library (Media & Storage)

## 1. Ringkasan & Ruang Lingkup

Modul Media Library mengelola penyimpanan, optimasi, dan penggunaan aset visual (gambar WebP, video lokal, integrasi YouTube) yang digunakan di seluruh modul CMS.

---

## 2. Functional Requirements

### FR-19: Kelola Media Terpusat

- Sistem menyediakan antarmuka galeri berkas di `/admin/media` dengan fungsi:
  1. Pengunggahan berkas gambar (JPEG, PNG, WebP, GIF, SVG) dan video (MP4, WebM) dengan batas ukuran maksimal 30 MB.
  2. Penambahan media video YouTube melalui input URL atau video ID.
  3. Pencarian berkas berdasarkan nama dan filter tipe berkas (semua, gambar, video, dokumen, youtube) secara asinkron tanpa reload halaman (`FR-59`) [PENDING T-665, T-667, T-668].
  4. Penyalinan tautan publik URL berkas dalam satu klik.
  5. Penghapusan berkas media tunggal maupun massal (`FR-60`, khusus Superadmin dan Admin) [PENDING T-665, T-668].

### Pipa Pemrosesan Gambar Otomatis (Sharp WebP Pipeline)

- Setiap gambar raster yang diunggah secara otomatis dikonversi ke format WebP berkualitas tinggi dengan kompresi teroptimasi.
- Pembuatan thumbnail otomatis (`thumbnail_url`) untuk pratinjau cepat di dashboard admin guna menghemat konsumsi bandwidth.

### Universal Media Picker Modal (`views/partials/media-picker-modal.ejs`)

- Komponen antarmuka yang dapat dipanggil dari formulir modul lain (Banner Hero, Produk, Artikel, Tentang Kami, Pengaturan Situs).
- Memungkinkan admin memilih gambar dari pustaka media yang sudah ada atau mengunggah berkas baru langsung dari modal tanpa meninggalkan halaman yang sedang disunting.
- Hint format pada tab Upload diselaraskan dengan aturan server: gambar (JPG, PNG, WebP, GIF), video (MP4, WebM), atau PDF maksimal 30 MB per berkas; berkas SVG dan ICO diblokir.

### Audit Penggunaan Media (`check-usage`)

- Sebelum berkas media dihapus permanen, sistem memeriksa apakah berkas tersebut sedang ditautkan pada produk (`products.main_image` dan `products.gallery_images` baik format ID media maupun URL), banner, artikel, galeri tentang kami, kapabilitas, atau logo/pengaturan perusahaan.
- Jika berkas masih digunakan, sistem menampilkan peringatan lokasi penggunaan untuk mencegah rusaknya tampilan visual publik.

### Fleksibilitas Storage Driver

- Mendukung penyimpanan berkas lokal (`public/uploads/`) untuk lingkungan pengembangan dan penyimpanan awan (Amazon S3 / kompatibel S3) melalui konfigurasi environment `STORAGE_DRIVER`.
- Aset media baseline (gambar, video MP4, favicon) yang digunakan oleh konten awal disimpan terpisah di `database/seed-assets/uploads/` (terlacak Git) dan disalin otomatis ke `public/uploads/` tanpa menimpa unggahan CMS produksi.

### FR-27: Dukungan Mode Multi-Select pada Universal Media Picker

- Universal Media Picker Modal (`views/partials/media-picker-modal.ejs`) mendukung mode seleksi ganda (_multi-select_).
- Form pemanggil dapat mengaktifkan mode ini melalui konfigurasi opsi: `{ multiple: true }`.
- Fitur interaksi mode multi-select:
  1. Klik kartu media menambah/menghapus item dari daftar pilihan aktif tanpa menutup modal secara instan.
  2. Kartu terpilih ditandai dengan border hijau brand `var(--color-primary)` dan badge indikator centang atau nomor urut pilihan.
  3. Bagian footer menampilkan ringkasan jumlah ("N media dipilih") dan tombol konfirmasi mengembalikan seluruh array item yang dipilih ke callback form pemanggil.
  4. Kompatibilitas mundur penuh (_backward compatible_): mode default tanpa flag `multiple` tetap berfungsi sebagai single-select untuk Banner, Merek, dan Tentang Kami.

### FR-28: Unggah Banyak Berkas Sekaligus (`Multi-Upload`) dengan Progres & Ringkasan

- Tab **Upload** Universal Media Picker dan modal unggah `/admin/media` mendukung pemilihan banyak berkas sekaligus (`multiple` / *drag & drop*) tanpa batas jumlah per sesi, dikirim berurutan melalui `uploadAndCreateMedia` (batas 30 MB/berkas, blokir SVG, transformasi Sharp WebP).
- Menampilkan progres per berkas (`"x dari N"`, `aria-live="polite"`) dan status sukses/gagal tiap item; kegagalan 1 berkas tidak membatalkan berkas lain dan diakhiri ringkasan berhasil/gagal.
- Seleksi pasca-unggah di Picker: **Single-Select** otomatis memilih berkas sukses terakhir di footer (tetap menunggu klik konfirmasi); **Multi-Select** otomatis menambahkan seluruh berkas baru ke `selectedMediaList`. Seluruh kontrol mematuhi token desain, WCAG AA, `:focus-visible`, target sentuh `>= 44px`, dan dwibahasa ID/EN.

### FR-59: Tab, Pencarian & Paginasi Asinkron Media Library (Default 25) [PENDING T-665, T-667, T-668]

- Perpindahan 5 tab (`Semua`, `Gambar`, `Video`, `Dokumen`, `YouTube`), pencarian, `per_page`, dan navigasi halaman di `/admin/media` berjalan asinkron tanpa reload memakai `views/partials/pagination.ejs` (opsi `10/25/50/100`, default `25`) + `window.EuPagination`.
- Tersinkron penuh ke URL (`?type=...&search=...&page=...&per_page=25`) via `history.pushState`/`popstate`, fallback tautan SSR tetap bekerja tanpa JS, counter tab (`countsByType`) selalu tersinkron pasca-aksi, dan halaman mundur otomatis bila halaman ujung kosong.

### FR-60: Bulk Delete Media Library & Pre-Check Penggunaan Batch [PENDING T-665..T-669]

- Berlaku seragam di seluruh 5 tab `/admin/media` (RBAC `superadmin`/`admin`): centang manual per kartu + pilih cepat di toolbar (`Pilih 5`, `Pilih 10`, `Pilih Semua di Halaman`), otomatis reset saat tab/pencarian/halaman berubah.
- *Pre-check* batch (`POST /admin/api/media/check-usage-batch`) sebelum `POST /admin/media/bulk-delete`: bila ada media aktif dipakai, dialog konfirmasi menampilkan ringkasan berkas & lokasinya beserta pilihan **Hapus yang Tidak Terpakai Saja** (*skip* item aktif) atau **Paksa Hapus Semua** (`force=true`).
- Berkas fisik non-YouTube dibersihkan dari storage aktif; seluruh label dwibahasa ID/EN dengan target sentuh `>= 44px`.

---

## 3. Keputusan Desain & Fungsional Terkunci

| Keputusan                                             | Alasan 1 Kalimat                                                                                             | Tanggal    |
| :---------------------------------------------------- | :----------------------------------------------------------------------------------------------------------- | :--------- |
| **Paginasi 25 + Pilih Cepat 5/10/Semua di Semua Tab (1a, 3a, 5a)** | Menjaga konsistensi `pagination.ejs` & pola async `/admin/products` dengan sinkronisasi URL penuh tanpa memecah logika per tab. | 2026-12-26 |
| **Pre-Check Batch Usage dengan Opsi Skip vs Force (2a)** | Melindungi publik dari broken image sambil tetap praktis membersihkan banyak aset media sekaligus. | 2026-12-26 |
| **Mode Multi-Select Universal Picker**                | Mengizinkan kurasi galeri multi-foto produk yang efisien dalam satu dialog tanpa perulangan buka modal.      | 2026-10-23 |
| **Kompresi Otomatis ke Format WebP**                  | Menghasilkan ukuran berkas gambar 30-50% lebih ringan tanpa mengorbankan ketajaman detail produk manufaktur. | 2026-10-05 |
| **Universal Media Picker Modal**                      | Mengurangi duplikasi upload berkas yang sama dan mempermudah alur kerja editor konten.                       | 2026-10-09 |
| **Pencegahan Penghapusan Berkas Aktif (Check Usage)** | Mencegah terjadinya gambar rusak (broken image) di halaman publik akibat ketidaksengajaan admin.             | 2026-10-09 |
