<!-- antislop:start -->

## antislop

For UI, copy, people, mobile layout, or code comments work, read these installed skill files directly (use these paths even if a same-named global skill exists):

- Core filter, always on: `antislop`: `.agents/skills/antislop/SKILL.md`
- UI / visual: `antislop-ui`: `.agents/skills/antislop-ui/SKILL.md`
- Copy & text: `antislop-copywriting`: `.agents/skills/antislop-copywriting/SKILL.md`
- People: `antislop-human`: `.agents/skills/antislop-human/SKILL.md`
- Mobile / responsive: `antislop-layoutmobile`: `.agents/skills/antislop-layoutmobile/SKILL.md`
- Code comments: `antislop-code`: `.agents/skills/antislop-code/SKILL.md`
Before starting, follow the core's "Two Usage Modes" section in strict order: explicit session instruction first, then global preference, then ask. A session instruction always wins. For a resolved mode, say `antislop active: <mode> (session override).` or `antislop active: <mode> (global preference).` once before presenting findings or making edits, using the actual mode and source. Acknowledging the user's request without naming the source does not replace this notice.
Only an explicit choice of antislop during or after selects a session mode. A request to review, audit, or avoid file edits does not select a mode; read the global preference in that case. Another skill's mode does not select antislop's mode.
If the mode is unresolved, ask during/after and end the response; wait for the answer before any UI review, planning, or concept. For read-only tasks, put the active-mode notice only at the start of the final answer, never in progress messages. For editing tasks, announce before the first edit and omit it from the final answer.
To update antislop later: `npx antislop-ai --update`, or run `npx antislop-ai` and pick Overwrite them.
<!-- antislop:end -->

## Preferensi Antislop (Tanpa Audit)

- **Mode default:** Gunakan `antislop` langsung **selama** pengerjaan (`during`), **jangan** menjalankan mode audit (`after`) atau membuat berkas `anti-slop/audit-*.md` kecuali diminta eksplisit oleh pengguna.
- Baca hanya file skill `antislop-*` yang relevan dengan task agar hemat token; tetap terapkan aturan aksesibilitas/kualitasnya langsung saat menulis kode tanpa membuat daftar temuan terpisah.

## Prioritas Impeccable (Perubahan Visual & Penyesuaian UI)

- **Prioritas Utama:** Untuk setiap task perubahan visual, layout responsif, atau penyesuaian UI (`.ejs`, `.css`, dan komponen interaktif frontend), prioritaskan skill `.agents/skills/impeccable/SKILL.md` sebelum mulai mengedit: jalankan `impeccable context --target '<path>'`, muat `reference/<playbook>.md` yang relevan (mis. `adapt.md`, `polish.md`, `layout.md`), dan baca `reference/craft-floor.md`.
- **Eksekusi di Luar Sandbox:** Jalankan perintah CLI `.agents/skills/impeccable/scripts/impeccable` (`engine-probe`, `context`, `detect`, dll.) di luar sandbox (`BypassSandbox: true`) karena engine `impeccable` tersimpan di `/home/itpc/.impeccable/bin/` dan gagal di dalam sandbox (exit `127`). Perintah lain (edit, lint, test) tetap mengikuti aturan sandbox default.
- **Verifikasi:** Setelah edit UI selesai, jalankan `impeccable detect` pada berkas terdampak (atau ke `http://localhost:PORT` bila dev server aktif) sebelum menandai task `DONE`, serta laporkan jujur bila pemeriksaan berbasis halaman ter-render belum dijalankan.

## Aturan Spesifikasi & Dokumentasi (.agents)

- **Baca `.agents/INDEX.md` dulu**, lalu **hanya** baca modul `prd/<modul>.md` dan `tech/<modul>.md` yang relevan dengan tugas. Dilarang membaca seluruh PRD/Tech Spec secara bersamaan.
- **Dilarang membaca direktori `.agents/archive/`** (termasuk `.agents/archive/tasks/` dan `.agents/archive/legacy/`) kecuali diminta secara eksplisit oleh pengguna.
- **`.agents/3-TASKS.md` hanya daftar:** detail task ada di `.agents/tasks/T-xxx.md`; dilarang membaca file task lain selain target.
- **Wajib mengikuti alur kerja pada `.agents/WORKFLOW.md`** untuk setiap revisi perilaku, perubahan spek, bug fix, atau penambahan fitur baru.
- **Dilarang menambah bagian "Revisi vN"** atau menyimpan narasi riwayat di dalam dokumen modul spek. Seluruh perubahan wajib menimpa kondisi lama di tempat (_current state only_).
- **Batas Ukuran:** Setiap berkas modul maksimal ~8KB, `.agents/INDEX.md` maksimal 60 baris. Jika melebihi batas, wajib dipecah menjadi sub-modul yang lebih spesifik.
- **Wajib baca `.agents/tech/conventions.md`** hanya saat tahap Implement/refaktor kode (view EJS, CSS, JS).
- **Gerbang Kualitas Lint:** `npm run lint`, `npm run lint:views`, dan `npm run lint:i18n` wajib hijau tanpa error pada berkas terkait sebelum menandai task `[DONE]` dan sebelum Close.

## Aturan Eksekusi Multi-Sesi (Hemat Konteks & Ramah Model Medium)

- **1 Sesi = 1 Task Target (atau maks 2 `Helium Medium`):** Saat menjalankan tahap Implement, kerjakan **1 `T-xxx`** (atau maksimal 2 task `Helium Medium` dari proposal yang sama bila total ≤4 file). Setelah `## Hasil` diisi dan status di `.agents/3-TASKS.md` menjadi `DONE`, **BERHENTI** — dilarang otomatis melanjutkan ke task berikutnya atau menjalankan tahap Close.
- **Konteks Minimal:** Baca hanya file di daftar _File Terdampak_, _Referensi Pola_, dan maksimal 1–2 file skill yang relevan dengan task tersebut (jangan memuat seluruh daftar skill jika tidak terpakai pada task).
- **Batas Retry Verifikasi:** Jika linter/test gagal, perbaiki maksimal **2 iterasi**. Jika masih gagal, **BERHENTI** dan tampilkan error mentah tanpa memodifikasi file di luar scope task.
- **Jangan Tunggu Perintah Macet (Anti-Stuck):** Jika `run_command` berpindah ke background (`task-*`) karena melewati `WaitMsBeforeAsync` dan log menunjukkan output sudah berhenti/macet (mis. event loop Node terbuka atau subprocess timeout), **segera batalkan (`kill`)** lewat `manage_task` — dilarang mengakhiri giliran hanya untuk menunggu task yang menggantung. Diagnosa penyebabnya lalu jalankan ulang secara terarah (mis. `NODE_ENV=test`, `--test-name-pattern` untuk kasus terkait, atau skrip verifikasi singkat dengan penutupan pool/store eksplisit), sambil tetap melaporkan cakupan dan kegagalan pra-ada secara jujur.
- **Stop pada Ambiguitas:** Jika ditemukan konflik dengan spek atau kontrak data tidak jelas, berhenti dan tanyakan ke Azis — jangan berasumsi.
- **MCP Tool Rules:**
- Selalu gunakan tools dari server MCP `agy-fast` secara otomatis sebelum melakukan pencarian manual, membaca file atau eksekusi tugas terkait.
- Jangan Gunakan mode sandbox karena error langsung perintah terminal saja, gunakan live terminal.

## Konteks Stack, Perintah & Batasan Aset (Context Engineering)

- **Stack:** Node.js >=20 (v24), Express 4.19 ESM, EJS SSR, MySQL2 (`utf8mb4`), Sharp WebP, Vanilla CSS tokens (`public/css/tokens.css`).
- **Perintah Utama:**
  - `npm run migrate`: Eksekusi migrasi SQL (`database/migrations/`) + sinkronisasi aset baseline non-destruktif (`database/seed-assets/uploads/` -> `public/uploads/`).
  - `npm run seed`: Menjalankan `database/seeds/v2_seed.js` dari `database/seeds/snapshot.json` + akun default env.
  - `npm run seed:export`: Ekspor ulang snapshot DB lokal ke `snapshot.json` & `database/seed-assets/uploads/` (`--write-migration <path>` opsional).
  - `npm run lint`, `npm run lint:views`, `npm run lint:i18n`, `npm run test:seed`: Gerbang kualitas CI (`.github/workflows/ci.yml`); jalankan `npm test` di lokal saat menguji DB/SSR.
- **Batasan Penting:**
  - `public/uploads/*` tetap di-gitignore; aset gambar/video/favicon aktif disimpan di `database/seed-assets/uploads/`.
  - Dilarang mengekspor `users` (password hash) atau `inquiries` ke `snapshot.json` maupun file migrasi, serta dilarang men-commit `.env` atau rahasia produksi.
