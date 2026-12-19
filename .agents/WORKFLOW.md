# ALUR KERJA PERUBAHAN SPESIFIKASI PT EUODOO

Ikuti 5 tahap berurutan. Path aktif: proposal di `changes/` (root repo), task di `.agents/tasks/T-xxx.md`, daftar di `.agents/3-TASKS.md`, arsip di `.agents/archive/`.

### Definisi Tier Task (Sumber Tunggal)
| Tier | Lingkup |
|---|---|
| `[Tier: Helium Medium]` | Lokal/mekanikal 1–2 file: CSS mati, key i18n, styling token jelas, boilerplate, unit test fungsi existing |
| `[Tier: Neon Medium]` | Logic bisnis berkontrak jelas 2–4 file, integrasi API/form, refactor terarah, E2E Playwright |
| `[Tier: Carbon High]` | Arsitektur kompleks, audit visual subjektif multi-breakpoint, debugging lintas sistem yang akarnya belum jelas |

### 5 Tahap Alur Kerja

1. **PROPOSE (`Carbon High` — Read-Only Kode & Spek):** Buat `changes/<YYYY-MM-DD>_<slug>.md` berisi:
   - Konteks singkat (≤3 baris), delta spek per modul (tanpa hex — rujuk token), dan keputusan terbuka untuk Azis (opsi + rekomendasi).
   - Rencana task atomik (lanjutkan `Task berikutnya` dari `.agents/3-TASKS.md`, urut sesuai ketergantungan): maks **2–4 file/task**, tag tier dari tabel di atas, wajib field `Bergantung pada`, langkah bernomor, Kontrak Data Eksplisit, Referensi Pola, Batasan Negatif, maks 1–2 skill, dan Verifikasi Deterministik.
   - _Modul `prd/`, `tech/`, `.agents/3-TASKS.md`, `.agents/tasks/`, dan kode BELUM boleh diedit._

2. **APPROVE:** Tunggu jawaban Azis atas keputusan terbuka. Perbarui proposal di tempat lalu tunggu persetujuan final sebelum Merge.

3. **MERGE KE SPEC (Digabung di sesi A2 setelah approve final — Tanpa Edit Kode):**
   - Edit modul `prd/` & `tech/` terkait **di tempat** (timpa kondisi lama, tanpa narasi riwayat) dan tandai bagian baru dengan `[PENDING T-xxx]`.
   - Buat `.agents/tasks/T-xxx.md` (tanpa status di dalam file), tambahkan baris ke tabel `.agents/3-TASKS.md` + perbarui `Task berikutnya`, lalu ganti rencana task di proposal dengan tautan ke file task.
   - **BERHENTI di `<STOP_GATE>`** sesudah Merge; jangan langsung mengerjakan kode.

4. **IMPLEMENT (Sesi Baru = 1 Task, atau maks 2 `Helium Medium`):**
   - Baca **hanya** `.agents/tasks/T-xxx.md` + file yang dirujuknya; baca `.agents/tech/conventions.md` hanya bila task menyentuh EJS/CSS/JS.
   - Boleh batch maksimal **2 task `Helium Medium`** dari proposal yang sama dalam 1 sesi bila total ≤4 file.
   - Jalankan verifikasi task (`npm run lint`, `npm run lint:views`, `npm run lint:i18n`, test terkait). **Batas retry:** maks 2 iterasi; jika masih gagal, **BERHENTI** dan laporkan error mentah.
   - Lulus 100% → isi `## Hasil` di `.agents/tasks/T-xxx.md`, ubah kolom `Status` di `.agents/3-TASKS.md` menjadi `DONE`, lalu **BERHENTI**.

5. **QA REGRESI & CLOSE (Sesi Terpisah — Setelah Seluruh Task `DONE`):**
   - Jalankan gerbang kualitas penuh **hanya di tahap ini** (jangan buat task "QA pra-close" terpisah): lint penuh + unit/Playwright terkait.
   - Hapus `[PENDING T-xxx]` di modul `prd/` & `tech/`, perbarui tanggal verifikasi modul & `.agents/INDEX.md`.
   - Pindahkan proposal `changes/<file>.md` → `.agents/archive/` dan arsipkan task lewat `git mv .agents/tasks/T-*.md .agents/archive/tasks/<YYYY-MM-DD>_<slug>/` (dilarang membaca isi arsip; `archive/tasks-index-full.md` dibekukan read-only).
   - Hapus baris task selesai dari `.agents/3-TASKS.md` dan tambah 1 baris di `.agents/CHANGELOG.md` (`tanggal | ringkas | T-xxx`).

### Aturan Berdasarkan Jenis Perubahan
- **Bug Fix (tanpa ubah spek):** Tahap 1 (read-only) investigasi + draf task (tunggu persetujuan Azis). Tahap 2 (sesi baru) buat `.agents/tasks/T-xxx.md` + baris di `.agents/3-TASKS.md`, perbaiki, verifikasi (maks 2 retry), lalu Close (`git mv` ke `.agents/archive/tasks/` & `CHANGELOG.md`). Jika spek berubah → alur Propose.
- **Ubah Perilaku / Fitur Baru:** Propose → Approve → Merge → Implement → Close (fitur baru tambah seksi/modul + update `.agents/INDEX.md`).
- **Fitur Dihapus:** Pindahkan seksi spek terkait ke `.agents/archive/` (bukan menandai deprecated).
- **Batas Ukuran:** File modul maksimal ~8 KB, `.agents/INDEX.md` maksimal 60 baris.
