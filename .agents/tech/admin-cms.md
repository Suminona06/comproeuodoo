Status: ACTIVE | Terakhir diverifikasi: 2026-12-17 | Kode: routes/adminRoutes.js, controllers/admin/, services/, middleware/authMiddleware.js

# Tech Spec: Modul Admin & CMS (Admin CMS & Users)

## 1. Arsitektur & Keamanan Autentikasi
Modul Admin CMS mengamankan akses backoffice melalui sesi stateful MySQL (`express-session` + `express-mysql-session`), validasi peran RBAC langsung terhadap database, pembatasan serangan brute-force, penjaga batas path storage, serta pengelolaan data pengguna, katalog produk admin, dan formulir penawaran (RFQ).

- **Arsitektur Berlapis Controller & Service:** Modul CMS refaktor Batch 1-3 (`about`, `homeContent`, `media`, `auth`, `banner`, `brand`, `inquiry`, `product`, `productCategory`, `post`, `postCategory`, `user`, `setting`, `contactCms`, `pageHeroBanner`) mengikuti `Route -> Controller -> Service -> Model`, masking error terkendali (`utils/adminError.js`), dan blok strict `error` `eslint.config.js` ([tech/conventions.md](conventions.md)). Modul legacy `lead*` diarsipkan ke `archive/deprecated-leads-v1.md`.

---

## 2. Rute & Controller

| Method | Path | Controller / Handler | Middleware | Keterangan |
| :--- | :--- | :--- | :--- | :--- |
| `GET/POST`| `/admin/login` | `authController.loginView` / `login` (`authService`) | `loginLimiter`, `optionalAuth` | Form & autentikasi login |
| `POST` | `/admin/logout` | `authController.logout` | `requireAuth`, `verifyCsrfToken` | Mengakhiri sesi pengguna (`GET /admin/logout` dihapus) |
| `GET/POST`| `/admin/change-password` | `authController.*` (`authService`) | `requireAuth` | Perbarui kata sandi mandiri |
| `GET` | `/admin` / `/admin/dashboard`| `dashboardController.index` | `requireAuth` | Metrik operasional & 10 RFQ terbaru (`LIMIT 10`) |
| `GET/POST`| `/admin/users` | `userController.*` (`userService`) | `requireAuth`, `roleMiddleware(['superadmin'])` | CRUD pengguna (ID positif, whitelist role, email unik, anti self-delete, password setara `authService`) |
| `GET/POST`| `/admin/hero-banners*` | `pageHeroBannerController.*` (`pageHeroBannerService`) | `requireAuth`, `roleMiddleware(['superadmin','admin'])` | Hero banner 4 halaman bertab Growing Underline (persistensi `?tab=`, simpan per tab, URL aman, error generik DB; fitur & kolom `overlay_opacity` dihapus permanen via migrasi `031` -> `archive/removed-hero-overlay-opacity.md`) `[PENDING T-609, T-610, T-613]` |
| `GET/POST`| `/admin/inquiries*` (alias `/admin/leads*`) | `inquiryController.*` (`inquiryService`) | `requireAuth`, `roleMiddleware(['superadmin','admin'])` | Daftar RFQ (SSR+Fetch), detail, status, hapus & CSV ([tech/admin-products-rfq.md](admin-products-rfq.md)) |
| `GET/POST`| `/admin/products*` | `productController.*` (`product*Service`) | `requireAuth`, `roleMiddleware(['superadmin','admin'])` | Produk, Fetch, CSV & `/bulk-delete` ([tech/admin-products-rfq.md](admin-products-rfq.md)) |
| `GET/POST`| `/admin/product-categories*` | `productCategoryController.*` (`productCategoryService`) | `requireAuth`, `roleMiddleware(['superadmin','admin'])` | CRUD Kategori Produk, toggle & `/bulk-delete` |
| `GET/POST`| `/admin/posts*`, `/admin/post-categories*` | `postController.*`, `postCategoryController.*` (`post*Service`) | `requireAuth`, `roleMiddleware` | Artikel, slug 301, Kategori & `/bulk-delete` ([tech/news.md](news.md)) |
| `GET/POST`| `/admin/banners*` | `bannerController.*` (`bannerService`) | `requireAuth`, `roleMiddleware(['superadmin','admin'])` | CRUD Hero Banner & toggle aktif ([tech/public-home.md](public-home.md)) |
| `GET/POST`| `/admin/brands*` | `brandController.*` (`brandService`) | `requireAuth`, `roleMiddleware(['superadmin','admin'])` | CRUD Merek & judul seksi merek ([tech/public-home.md](public-home.md)) |
| `GET/POST`| `/admin/about*` | `aboutController.*` (`aboutService`, `aboutCrudService`) | `requireAuth`, `roleMiddleware(['superadmin','admin'])` | CMS Tentang Kami & sub-item ([tech/public-about.md](public-about.md)) |
| `GET/POST`| `/admin/home-content` | `homeContentController.*` (`homeContentService`) | `requireAuth`, `roleMiddleware(['superadmin','admin'])` | CMS Konten Homepage ([tech/public-home.md](public-home.md)) |
| `GET/POST/DELETE`| `/admin/media*`, `/admin/api/media*` | `mediaController.*` (`mediaService`) | `requireAuth`, `roleMiddleware` | Media Library & Picker API ([tech/media-library.md](media-library.md)) |

---

## 3. Skema Data, Sesi MySQL, RBAC & Batas Storage

- **Skema `users` & `sessions`, `express-session` + `express-mysql-session`, pencabutan sesi instan (logout, ganti password dengan regenerasi browser aktif, ubah role/email/password, hapus akun), brute-force lock, serta penjaga batas `LocalStorageDriver.delete()` & `deleteOrphanUploadFile()`** dirinci lengkap pada sub-modul [tech/admin-auth-security.md](admin-auth-security.md).
- **Proteksi Noindex Total (`FR-35`):** `app.js` memasang header `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` beserta `Cache-Control: no-store, no-cache, must-revalidate, private` di `/admin` sebelum `sessionMiddleware`, `csrfProtection`, `loginLimiter`, `requireAuth`, dan `roleMiddleware`; seluruh view admin & fallback HTML menyertakan `<meta name="robots" content="noindex, nofollow">` ([tech/seo-security.md](seo-security.md)).

---

## 5. Dashboard RFQ, Paginasi & Produk CMS
Tabel RFQ dashboard (`LIMIT 10`), paginasi Fetch (`/admin/inquiries`, `/admin/products`), serta form produk & tabel ukuran lihat [tech/admin-products-rfq.md](admin-products-rfq.md).

---

## 6. Standar UI, Tombol, Paginasi & Validasi Admin
Sistem tombol (`.adm-btn-*`), slug 1 baris (`.adm-slug-text`), validasi form (`public/js/admin-form-validation.js`), SweetAlert2, serta paginasi `.pgn-*` lihat [tech/admin-ui.md](admin-ui.md).
