# Proposal: Task per File & Efisiensi Workflow Agent

**Status:** MERGED ke `.agents/3-TASKS.md` (`T-629..T-634`) · **Tanggal:** 2026-12-19 · **Task berikutnya:** T-635

## 1. Konteks
`3-TASKS.md` (30 KB) terbaca utuh di setiap sesi Implement, padahal yang dibutuhkan hanya 1 task (~7k token terbuang per sesi). Teks task juga ditulis 3 kali (proposal → 3-TASKS → arsip 314 KB), dan nama tier berbeda-beda antar dokumen.
Tujuan: **1 task = 1 file**, satu sumber status, satu set nama tier, dan prompt yang tidak mengulang isi AGENTS.md.

## 2. Prasyarat (Sebelum T-629)
- **Sudah selesai:** `changes/2026-12-18_security-stability-slug-hardening.md` (T-618..T-628) telah di-Close dan diarsipkan ke `archive/tasks-index-full.md`; `3-TASKS.md` saat ini berisi `0 Task Open` (penomoran lanjut `T-629`).
- Tidak ada append lagi ke `archive/tasks-index-full.md` setelah Close tersebut.

## 3. Delta per Dokumen (Kondisi Lama → Kondisi Baru)

### 3.1 Struktur task
| Aspek | Lama | Baru |
|---|---|---|
| Detail task | Semua di `.agents/3-TASKS.md` | `.agents/tasks/T-xxx.md` (1 file per task) |
| `3-TASKS.md` | Detail lengkap + status | **Hanya daftar**: 1 baris per task + "Task berikutnya: T-xxx" |
| Status task | Di heading task | **Hanya di kolom Status pada daftar** (file task tanpa status) |
| Arsip saat Close | Disalin ke `archive/tasks-index-full.md` (314 KB) | `git mv .agents/tasks/T-*.md .agents/archive/tasks/<YYYY-MM-DD>_<slug>/` |
| Arsip lama | — | `archive/tasks-index-full.md` dibekukan (read-only, tidak ditambah lagi) |
| Folder legacy | `.agents/3-TASKS/` (20 file, ~470 KB), `.agents/_refactor/` | Dipindah ke `.agents/archive/legacy/` |
| Stub `.agents/changes/*.md` | Komentar pengalihan | Dihapus; proposal aktif hanya di **root `changes/`** |

**Format daftar `3-TASKS.md`:**
```md
# TASKS PT Euodoo
Task berikutnya: T-635
| ID | Tier | Judul | Status | Proposal | Bergantung |
|---|---|---|---|---|---|
| T-629 | Helium Medium | … | OPEN | changes/2026-12-19_xxx.md | — |
```

**Format `tasks/T-xxx.md`:**
```md
# T-xxx [Tier: …] <Judul>
- Proposal: changes/<file>.md
- Bergantung pada: T-yyy (kontrak yang dipakai: …) | —
- File Terdampak: (2–4 file)
- Referensi Pola: <file/fungsi>
- Skill: maks 1–2
## Langkah
1. …
## Kontrak Data
## Batasan Negatif
## Verifikasi
## Hasil   ← diisi executor saat selesai (ringkas output verifikasi)
```

### 3.2 Nama tier (satu set, definisi hanya di `WORKFLOW.md`)
| Tier | Lingkup |
|---|---|
| `[Tier: Helium Medium]` | Lokal/mekanikal 1–2 file: CSS mati, key i18n, styling dengan token jelas, boilerplate, unit test fungsi existing |
| `[Tier: Neon Medium]` | Logic bisnis berkontrak jelas 2–4 file, integrasi API/form, refactor terarah, E2E Playwright |
| `[Tier: Carbon High]` | Arsitektur kompleks, audit visual subjektif multi-breakpoint, debugging lintas sistem yang akarnya belum jelas |

Istilah lama `Hydrogen Medium`, `Argon Medium`, typo `Hyrdogen`, dan label tier `High` (tanpa `Carbon`) diganti/diseragamkan ke `Helium Medium`, `Neon Medium`, dan `Carbon High` sesuai model terbaru. Dokumen lain cukup merujuk ke tabel di `WORKFLOW.md`.

### 3.3 `WORKFLOW.md`
- Tahap 1: rencana task memakai format §3.1; wajib field `Bergantung pada` dan urutan task sesuai ketergantungan.
- Tahap 3 (Merge): digabung ke sesi **A2** setelah persetujuan final Azis (hemat 1 sesi; berhenti di `STOP_GATE` sesudah Merge). Membuat `tasks/T-xxx.md` + baris daftar; bagian rencana task di proposal diganti tautan ke file task (hindari duplikasi). Penanda `[PENDING T-xxx]` di modul spek tetap dipertahankan.
- Tahap 4 (Implement): baca **hanya** `tasks/T-xxx.md` + file yang dirujuknya; `conventions.md` hanya bila task menyentuh EJS/CSS/JS. Selesai → isi `## Hasil` dan ubah Status di daftar menjadi `DONE`. Boleh batch maksimal **2 task `Helium Medium`** dari proposal yang sama dalam 1 sesi bila total ≤4 file.
- Tahap 5 (Close): QA penuh **hanya di sini** (proposal tidak lagi membuat task "QA pra-close" terpisah); hapus penanda `[PENDING T-xxx]`; arsip task lewat `git mv`; dilarang membaca isi arsip.
- Path ditulis eksplisit: `changes/` (root repo), `.agents/tasks/`, `.agents/archive/`.
- Target: ≤50 baris, ≤5 KB.

### 3.4 `AGENTS.md`
- Aturan "Baca `3-TASKS.md` secara selektif" diganti: "`3-TASKS.md` hanya daftar; detail task di `.agents/tasks/T-xxx.md`; dilarang membaca file task lain selain target."
- Larangan membaca `.agents/archive/` mencakup juga `archive/tasks/` dan `archive/legacy/`.

### 3.5 Skill `task-euodoo`
- `templates.md`: A1/A2/B1/B2/B3/C1/C2 disesuaikan dengan §3.1–3.3. Prompt **tidak mengulang** aturan yang sudah ada di AGENTS.md (cukup "Ikuti AGENTS.md dan WORKFLOW.md"). Baris `Antislop: …` hanya untuk task UI/copy.
- `SKILL.md`: dipangkas ke ±4 KB (hapus §6 yang duplikat dengan templates/AGENTS); `description` ≤250 karakter; tabel model memakai nama tier §3.2.
- `project-context.md`: hapus ringkasan alur kerja dan peta modul (ganti "baca `.agents/INDEX.md`"); perbaiki nama skill `create-issues`.
- `checklists.md`: nama tier diseragamkan; instruksi "baca hanya heading yang relevan".

### 3.6 Skill pendukung & INDEX
- `implement-task/SKILL.md`: baca `tasks/T-xxx.md`, update Status di daftar.
- `create-issues/SKILL.md`: simpan ke `tasks/T-xxx.md` + baris daftar; hapus opsi `.agents/3-TASKS/<slug>.md`.
- `INDEX.md`: hapus angka jumlah task (cukup di 3-TASKS), perbaiki keterangan WORKFLOW, tambahkan `tasks/` dan `archive/tasks/`.

## 4. Keputusan Azis (Final)
1. **Nama tier final:** **Helium Medium / Neon Medium / Carbon High** (disesuaikan dengan model terbaru).
2. **Merge (B1) digabung ke sesi A2 setelah approve final?** **a)** Ya, satu sesi High (`STOP_GATE` sesudah Merge).
3. **Batching task `Helium Medium`:** **a)** Boleh **maksimal 2 task** `Helium Medium` dari proposal yang sama dalam 1 sesi bila total ≤4 file.
4. **Penanda `[PENDING T-xxx]` di modul spek:** **a)** Dipertahankan (alur sekarang).
5. **Perampingan `INDEX.md` (11,8 KB → ≤6 KB, pindahkan kolom path kode ke modul `tech/`):** **a)** Proposal terpisah (di luar cakupan proposal ini).

## 5. Rencana Task (Medium-Ready)

### T-629 `[Tier: Helium Medium]` Struktur folder `tasks/` & daftar `3-TASKS.md`
- File Terdampak: `.agents/3-TASKS.md`, `.agents/tasks/.gitkeep`, `.agents/archive/tasks/.gitkeep`, operasi `git mv`/`git rm`.
- Referensi Pola: format daftar & file task di §3.1.
- Langkah:
  1. Pastikan Prasyarat §2 sudah selesai (3-TASKS tanpa task aktif). Jika belum, BERHENTI.
  2. Tulis ulang `3-TASKS.md` sesuai format daftar §3.1 dengan `Task berikutnya: T-635` (atau nomor sesudah task terakhir proposal ini).
  3. Daftarkan T-629..T-634 di tabel; buat `.agents/tasks/T-630.md`..`T-634.md` dari §5 proposal ini.
  4. `git mv .agents/3-TASKS .agents/archive/legacy/3-TASKS` dan `git mv .agents/_refactor .agents/archive/legacy/_refactor`.
  5. `git rm` stub `.agents/changes/2026-11-*.md` (pertahankan `.gitkeep` hanya jika folder masih dipakai; jika tidak, hapus folder).
- Batasan Negatif: jangan buka/edit `archive/tasks-index-full.md`; jangan sentuh kode aplikasi atau modul `prd/`/`tech/`.
- Verifikasi: `ls .agents/tasks .agents/archive/legacy`; `wc -c .agents/3-TASKS.md` (< 3 KB); `npm run lint`.

### T-630 `[Tier: Neon Medium]` Tulis ulang `WORKFLOW.md` & aturan task di `AGENTS.md`
- Bergantung pada: T-629 (format §3.1).
- File Terdampak: `.agents/WORKFLOW.md`, `AGENTS.md`.
- Referensi Pola: struktur 5 tahap di `WORKFLOW.md` saat ini.
- Skill: ponytail.
- Langkah: terapkan §3.2, §3.3, §3.4 sesuai Keputusan Azis #1–#4 (tier `Helium Medium` / `Neon Medium` / `Carbon High`, Merge digabung ke A2, batch maks 2 task `Helium Medium`/sesi bila ≤4 file, pertahankan `[PENDING T-xxx]`).
- Batasan Negatif: jangan ubah blok `<!-- antislop:start/end -->` dan bagian Stack/Perintah di `AGENTS.md`.
- Verifikasi: `wc -l -c .agents/WORKFLOW.md` (≤50 baris, ≤5 KB); `grep -nE "Hydrogen|Argon|Hyrdogen|tasks-index-full" .agents/WORKFLOW.md AGENTS.md` → hanya muncul pada keterangan arsip beku.

### T-631 `[Tier: Neon Medium]` Perbarui `templates.md`
- Bergantung pada: T-630.
- File Terdampak: `.agents/skills/task-euodoo/references/templates.md`.
- Referensi Pola: template A1 & B2 saat ini (pertahankan `<STOP_GATE>`).
- Skill: ponytail.
- Langkah:
  1. A1: rencana task memakai format `tasks/T-xxx.md` (§3.1) dan tier §3.2 (`Helium Medium` / `Neon Medium` / `Carbon High`).
  2. A2: tambahkan blok "Setelah approve final: jalankan Merge" dengan `STOP_GATE` sesudah Merge (Keputusan #2a).
  3. B1: buat file task + baris daftar; ganti rencana task di proposal dengan tautan.
  4. B2: baca hanya `tasks/T-xxx.md` (atau maks 2 task `Helium Medium` bila total ≤4 file); isi `## Hasil`; ubah Status di daftar.
  5. B3/C2: arsip lewat `git mv`; QA penuh hanya di B3.
  6. Hapus aturan yang sudah ada di AGENTS.md; baris Antislop hanya di template untuk task UI/copy.
- Batasan Negatif: jangan hapus bagian `PERTANYAAN WAJIB UNTUK SAYA` dan `<STOP_GATE>`.
- Verifikasi: `grep -nE "Hydrogen|Argon|Hyrdogen|tasks-index-full|3-TASKS\.md\` dengan detail" .agents/skills/task-euodoo/references/templates.md` → kosong; `wc -c` ≤ 10 KB.

### T-632 `[Tier: Neon Medium]` Pangkas `SKILL.md`, `project-context.md`, `checklists.md`
- Bergantung pada: T-631.
- File Terdampak: `.agents/skills/task-euodoo/SKILL.md`, `references/project-context.md`, `references/checklists.md`.
- Referensi Pola: `SKILL.md` §1, §2, dan "Pemeriksaan Sebelum Mengirim" (dipertahankan).
- Skill: ponytail.
- Langkah: terapkan §3.5 (SKILL ±4 KB, description ≤250 karakter, project-context tanpa peta modul & alur, checklists tier diseragamkan ke `Helium Medium` / `Neon Medium` / `Carbon High`).
- Batasan Negatif: isi jebakan di `checklists.md` jangan dihapus; hanya nama tier dan instruksi baca.
- Verifikasi: `wc -c` (SKILL ≤4,5 KB; project-context ≤2,5 KB); `grep -rnE "Hydrogen|Argon|Hyrdogen" .agents/skills/task-euodoo/` → kosong.

### T-633 `[Tier: Helium Medium]` Selaraskan `implement-task`, `create-issues`, dan `INDEX.md`
- Bergantung pada: T-630.
- File Terdampak: `.agents/skills/implement-task/SKILL.md`, `.agents/skills/create-issues/SKILL.md`, `.agents/INDEX.md`.
- Referensi Pola: format §3.1.
- Langkah: terapkan §3.6.
- Batasan Negatif: jangan ubah tabel modul di `INDEX.md` selain baris dokumen utama dan baris `archive/` (perampingan = proposal terpisah, Keputusan #5a).
- Verifikasi: `grep -rn "3-TASKS/" .agents/skills .agents/INDEX.md` → kosong; `wc -l .agents/INDEX.md` ≤60.

### T-634 `[Tier: Helium Medium]` Uji coba alur dengan 1 task dummy (dry-run)
- Bergantung pada: T-629..T-633.
- File Terdampak: `.agents/tasks/T-dummy.md` (dibuat lalu dihapus), `.agents/3-TASKS.md`.
- Langkah:
  1. Buat prompt B2 dari template baru untuk task dummy "no-op".
  2. Pastikan sesi hanya membaca file task + daftar (cek ukuran konteks yang dibaca).
  3. Hapus dummy dan barisnya.
- Verifikasi: laporan daftar file yang dibaca sesi B2 (harus ≤ 3 file dokumen).

## 6. Dampak Ukuran Dokumen
| Dokumen | Sekarang | Target |
|---|---|---|
| `3-TASKS.md` | 30 KB | < 3 KB |
| `WORKFLOW.md` | 4,1 KB / 46 baris | ≤ 5 KB / ≤ 50 baris |
| Skill `task-euodoo` (total) | ~32 KB | ~18 KB |
| Baca per sesi Implement | ~30 KB task | ~3 KB task |

## 7. Rencana Close
- QA: `npm run lint`, `npm run lint:views`, `npm run lint:i18n`; `grep -rnE "Hydrogen|Argon|Hyrdogen"` kosong di seluruh `.agents/` (kecuali `archive/`) dan `AGENTS.md`.
- Pindahkan proposal ini ke `.agents/archive/` dan task T-629..T-634 ke `.agents/archive/tasks/2026-12-19_task-per-file-workflow-efficiency/` (alur baru).
- Tidak ada modul `prd/`/`tech/` yang berubah → tanggal verifikasi modul tidak diubah; perbarui tanggal di baris WORKFLOW pada `INDEX.md`.
- `CHANGELOG.md`: `2026-12-19 | Task per file (.agents/tasks/), daftar 3-TASKS ringkas, tier diseragamkan, skill task-euodoo dipangkas | T-629..T-634`
