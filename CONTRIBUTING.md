# Kontribusi TernakSiaga

Panduan ini berlaku bagi seluruh developer dan AI coding agent. Sebelum coding, baca [AGENTS.md](AGENTS.md), [PRD](docs/PRD.md), [API_CONTRACT](docs/API_CONTRACT.md), dan [README](README.md). Lokal/CI wajib mode MOCK; jangan memasukkan credential atau payload terbatas ke repo, log, atau AI. Repository publik tersedia di `https://github.com/nafisfhkr/ternak-siaga`; fondasi saat ini dibuka untuk review, belum menjadi baseline fitur yang disetujui tim.

## Mulai bekerja dan branch

Siapkan Python 3.11+, Node.js 20+, npm, PostgreSQL 16/Docker Compose. Setelah remote tersedia, clone dan ikuti README. Workflow berikut **usulan sampai disetujui tim**:

| Branch | Fungsi |
|---|---|
| `main` | Release dan submission |
| `dev` | Integrasi |
| `feat/project-foundation` | Shared foundation |
| `feat/backend-core` | Backend Core — Nafis |
| `feat/engine-solver` | Geospatial dan Solver — Engine Lead |
| `feat/inventory-ops` | Inventory dan Plans — Echa |
| `feat/frontend-ui` | Frontend — Arifah |

Catatan Phase 0.1: branch lokal sementara `feat/foundation-stabilization` digunakan oleh Nafis untuk stabilisasi foundation atas otorisasi ketua. Branch ini bukan bagian dari workflow permanen dan belum di-push.

Catatan Phase 0.2: branch lokal sementara `feat/supabase-integration` digunakan untuk integrasi Supabase hosted PostgreSQL atas otorisasi ketua. Branch ini juga bukan workflow permanen. Supabase adalah opsi development/deployment; PostgreSQL lokal tetap jalur juri dan CI. Satu `DATABASE_URL` aktif per environment, satu engine SQLAlchemy, satu riwayat Alembic. Supabase MCP hanya alat development read-only. Lihat [README](README.md) untuk dua panduan instalasi dan [laporan Phase 0.2](docs/implementasi%20plan/phase0.2.md) untuk status verifikasi.

Contoh untuk developer **setelah** foundation disetujui dan masuk `dev` (bukan perintah agent Phase 0):

```sh
git clone <repository-url>
cd ternak-siaga
git fetch origin
git switch dev
git pull --ff-only origin dev
git switch -c feat/nama-fitur
```

Jangan direct push ke `main`/`dev`. Integrasi melalui pull request (PR). Nafis memegang Backend Core dan shared gatekeeper files termasuk CONTRIBUTING; Engine Lead memegang geospatial/solver; Echa memegang inventory, assessment, plans, revision management, dan DevOps; Arifah memegang frontend. Rincian path resmi ada di AGENTS.md. Perubahan lintas ownership perlu persetujuan owner dan gatekeeper.

## Commit dan PR

Gunakan Conventional Commits `type(scope): short description` dengan pesan bahasa Inggris. `feat` untuk fitur, `fix` untuk bug, `docs` untuk dokumen, `test` untuk tes, `refactor` untuk struktur tanpa perubahan perilaku, `chore` untuk pemeliharaan/dependency, dan `ci` untuk pipeline. Contoh: `feat(magma): add snapshot cache`, `feat(solver): implement capacity constraints`, `feat(frontend): add dashboard layout`, `fix(plans): reject stale assessment`, `test(solver): cover shelter capacity limits`, `docs(contributing): update branch workflow`, `chore(deps): pin backend dependencies`, `refactor(inventory): simplify validation`. Buat commit kecil dan fokus; jangan campur pekerjaan anggota lain.

Alur PR: pastikan branch dari baseline `dev` yang sama, kerjakan scope milik sendiri, jalankan tes terkait, periksa `git status`/`git diff` dan secret, commit/push feature branch, buka PR ke `dev`, minta review ketua dan owner terdampak, perbaiki temuan, lalu merge setelah persetujuan dan tes. AI coding agent tidak melakukan commit, push, merge, rebase, force-push, atau deploy tanpa otorisasi eksplisit user. Integrasi kecil tiap milestone; target sinkronisasi 4–6 jam bila memungkinkan. Rebase hanya branch pribadi yang diizinkan; jangan overwrite pekerjaan tim, force-push branch bersama, atau reset/clean destruktif. Konflik shared file diselesaikan dengan gatekeeper.

GitHub akan menampilkan [template body PR](.github/pull_request_template.md) secara otomatis. Format ringkasnya:

```markdown
## Summary
Jelaskan perubahan utama.

## Scope
Sebutkan modul dan ownership terkait.

## Changes
- Perubahan pertama
- Perubahan kedua

## API Contract Impact
- [ ] Tidak mengubah kontrak API.
- [ ] Perubahan kontrak telah disetujui gatekeeper.

## Testing
Tuliskan command, status dan hasil pengujian aktual.

## Security & Competition Compliance
- [ ] Tidak ada secret atau credential.
- [ ] Tidak ada request MAGMA tanpa izin.
- [ ] Tidak mengakses endpoint yang tidak terdokumentasi.
- [ ] Tidak mengubah informasi resmi PVMBG.
- [ ] Perubahan mengikuti AGENTS.md.

## Dependencies
Daftar dependency baru beserta alasan dan lisensi jika ada.

## Remaining Issues
Tuliskan blocker atau keterbatasan.

## Reviewer
Sebutkan reviewer yang relevan.
```

## Standar kode dan kontrak

Python mengikuti PEP 8 dan Ruff; TypeScript memakai type safety. Gunakan nama deskriptif, JSON API `snake_case`, shared DTO, dan hindari duplikasi/abstraksi yang belum perlu. Pure engine tidak mengimpor ORM/FastAPI. Jangan hardcode secret atau payload upstream yang belum tervalidasi. Tes harus memeriksa perilaku, bukan diubah untuk menyembunyikan bug.

Perubahan endpoint, method, request/response, DTO, enum, error code, auth/role/scope, schema DB, atau shared dependency, **termasuk tambahan non-breaking**, harus diajukan ke Nafis dan dikoordinasikan dengan owner terdampak. Setelah disetujui, sinkronkan PRD/kontrak, implementasi, Pydantic DTO, TS types, fixture, migration, dan contract tests. Jangan membuat kontrak alternatif pada branch fitur.

## Kebijakan agent dan kompetisi

Setiap anggota memberi scope agent yang jelas, memastikan AGENTS dibaca, membatasi file sesuai ownership, melakukan human review, dan memeriksa laporan tes aktual. Dokumentasikan penggunaan AI untuk submission. Patuhi NDA, perlindungan kredensial, endpoint/kuota resmi, larangan security testing PVMBG/peserta lain, integritas informasi kebencanaan, atribusi/disclaimer, dan lisensi. Aturan resmi panitia dan AGENTS menjadi acuan utama; live MAGMA hanya melalui gate Nafis setelah akses sah.

Kontribusi selesai bila scope/ownership tepat, kontrak terjaga, tes relevan dijalankan dan dilaporkan, keamanan tidak turun, tak ada secret, ketentuan kompetisi dipatuhi, dokumentasi diperbarui bila perlu, dan PR siap direview.
