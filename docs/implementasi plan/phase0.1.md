# MASTER TASK — PHASE 0.1: FOUNDATION STABILIZATION

## 1. Role & Context

Bertindaklah sebagai Senior Software Engineer, Software Quality Engineer, dan Technical Lead untuk repository TernakSiaga.

Saya adalah Nafis, ketua tim sekaligus Backend Core Developer dan Shared Files Gatekeeper.

Repository:

https://github.com/nafisfhkr/ternak-siaga

Project TernakSiaga dikembangkan untuk MAGMA API Hackathon 2026.

Deadline submission: 13 Desember 2026 pukul 23.59 WIB.

Phase 0 telah menghasilkan project skeleton dan telah di-push ke GitHub. Namun, berdasarkan audit repository, foundation belum sepenuhnya teruji dan GitHub Actions masih mengalami kegagalan.

Tugas saat ini adalah memperbaiki dan menstabilkan foundation yang sudah tersedia, bukan membuat ulang project.

## 2. Mandatory Document Reading

Sebelum melakukan perubahan, baca:

- AGENTS.md
- CONTRIBUTING.md
- README.md
- docs/PRD.md
- docs/API_CONTRACT.md
- docs/COMPLIANCE_AND_LICENSES.md
- docs/implementasi plan/phase0.md
- .github/workflows/ci.yml

Periksa seluruh source code foundation yang sudah dibuat.

Periksa branch aktif, git status, existing changes, dependency, struktur file, dan environment lokal.

Jangan menimpa perubahan developer lain.

Seluruh implementasi harus tetap mengikuti PRD V1.1 dan API_CONTRACT V1.1.

## 3. Primary Objective

Selesaikan seluruh perbaikan foundation yang dapat dilakukan secara aman.

Target utama:

- Backend foundation stabil.
- Frontend foundation stabil.
- Database migration reproducible.
- Shared DTO konsisten.
- Contract validation berfungsi.
- Docker dapat digunakan.
- Automated tests lulus.
- CI configuration valid.
- Repository siap dijadikan baseline pengembangan paralel.

Jangan mengimplementasikan fitur bisnis milik anggota tim pada fase ini.

## 4. Explicit Scope Boundary

Supabase telah dipilih sebagai target database development tim dan deployment online.

Namun, integrasi Supabase sengaja ditunda ke Phase 0.2.

Pada Phase 0.1:

- Tetap gunakan PostgreSQL lokal dan PostgreSQL CI.
- Pertahankan DATABASE_URL yang sudah tersedia.
- Jangan membuat project Supabase.
- Jangan meminta Supabase credentials.
- Jangan menghubungkan aplikasi ke Supabase.
- Jangan menjalankan migration terhadap database cloud.
- Jangan memasang Supabase SDK.
- Jangan mengubah arsitektur database.
- Jangan mengubah konfigurasi deployment menjadi Supabase pada fase ini.

Catat Supabase sebagai pekerjaan berikutnya, bukan fitur yang telah selesai.

## 5. Git Workflow & Authorization

Workflow target:

- main: release/submission.
- dev: integration branch.
- feat/foundation-stabilization: perbaikan foundation.
- feat/backend-core: pekerjaan Nafis setelah foundation stabil.
- feat/engine-solver: Engine Lead.
- feat/inventory-ops: Echa.
- feat/frontend-ui: Arifah.

Periksa kondisi branch aktual terlebih dahulu.

Saya mengizinkan pembuatan dan penggunaan branch lokal `feat/foundation-stabilization` dari baseline yang sesuai, selama tidak menimpa pekerjaan yang sudah ada.

Jika terdapat uncommitted changes yang tidak berkaitan, jangan melakukan reset, stash, atau penghapusan otomatis. Laporkan kondisi tersebut.

Jangan melakukan:

- Commit otomatis.
- Push otomatis.
- Merge otomatis.
- Force-push.
- Rebase tanpa izin.
- Pengubahan remote repository.
- Deployment otomatis.

Setelah pekerjaan selesai, berhenti dan berikan laporan hasil untuk review.

## 6. Task A — Fix Backend Ruff & Code Quality

Berdasarkan GitHub Actions pada commit 08f017b, backend mengalami tujuh kesalahan Ruff.

Lokasi yang teridentifikasi:

- backend/alembic/env.py
- backend/alembic/versions/0001_foundation.py
- backend/app/main.py
- backend/app/schemas.py
- backend/app/services/contracts.py
- backend/tests/test_contracts.py
- backend/tests/test_mock_safety.py

Temuan ini merupakan baseline audit sebelumnya. Periksa ulang hasil Ruff aktual karena kondisi repository mungkin sudah berubah.

Jalankan Ruff dan perbaiki seluruh temuan yang relevan.

Ketentuan:

- Perbaiki import ordering.
- Perbaiki penggunaan UTC sesuai versi Python.
- Perbaiki unused imports dan masalah style lainnya jika ditemukan.
- Jangan menggunakan unsafe autofix tanpa memeriksa perubahan.
- Jangan menghapus validasi.
- Jangan menonaktifkan rule hanya agar CI lulus.
- Jangan melakukan refactor business logic yang tidak diperlukan.

Target:

`python -m ruff check .`

dari direktori backend berhasil lulus.

## 7. Task B — Frontend Dependency & Build Stabilization

CI sebelumnya gagal pada npm ci karena frontend/package-lock.json belum tersedia.

Lakukan:

1. Periksa Node.js dan npm.
2. Periksa frontend/package.json.
3. Install dependency yang kompatibel.
4. Generate frontend/package-lock.json menggunakan npm.
5. Verifikasi konsistensi package.json dengan lockfile.
6. Jalankan npm ci.
7. Jalankan TypeScript typecheck.
8. Jalankan Next.js production build.
9. Perbaiki error foundation yang ditemukan.

Pertahankan:

- Next.js App Router.
- TypeScript.
- Tailwind CSS.
- Leaflet.
- Rencana penggunaan shadcn/ui.

Jangan mengganti framework atau membuat ulang frontend.

Jangan mengimplementasikan dashboard, inventaris, assessment UI, peta operasional, portal peternak, atau fitur frontend lainnya.

Jangan membuat package-lock.json secara manual atau menggunakan lockfile fiktif.

Jangan mengganti npm ci menjadi npm install di CI hanya untuk menyembunyikan masalah lockfile.

Jika npm tidak tersedia, laporkan BLOCKED dan instruksi penyelesaiannya.

## 8. Task C — Alembic Migration Stabilization

Audit file:

`backend/alembic/versions/0001_foundation.py`

Pada audit sebelumnya, migration menggunakan Base.metadata.sorted_tables dan table.create berdasarkan model SQLAlchemy aktif.

Pendekatan tersebut menyebabkan migration historis bergantung pada perubahan model di masa depan.

Perbaiki dengan migration eksplisit menggunakan operasi Alembic yang sesuai, seperti:

- op.create_table
- op.create_index
- op.create_foreign_key
- op.create_check_constraint
- op.create_unique_constraint

Pastikan migration tidak bergantung pada metadata model aktif untuk menentukan schema historis.

Sebelum mengubah revision 0001:

- Pastikan apakah revision tersebut sudah diterapkan pada database yang dipakai bersama atau database persisten.
- Jika belum pernah digunakan di database bersama, initial migration boleh diperbaiki secara terkoordinasi.
- Jika sudah digunakan, jangan menulis ulang migration historis secara sembarangan. Laporkan kebutuhan corrective migration kepada gatekeeper.

Pastikan:

- Upgrade dari PostgreSQL kosong berhasil.
- Foreign key dibuat dalam urutan yang benar.
- Index dan constraint sesuai model.
- PostgreSQL JSONB berfungsi.
- Timezone-aware timestamps tersedia.
- Partial unique index untuk satu APPROVED plan per scope tersedia.
- Tidak ada perubahan schema yang tidak disetujui.

Jalankan migration hanya pada database lokal/test yang terisolasi.

Downgrade atau pengujian destruktif hanya diperbolehkan pada database disposable yang sengaja dibuat untuk pengujian.

Jangan menghapus database atau volume developer lain.

## 9. Task D — Database Model Audit

Audit:

`backend/app/models.py`

Bandingkan seluruh model dengan PRD dan API_CONTRACT V1.1.

Periksa:

- users
- magma_tokens
- magma_snapshots
- location_assessments
- livestock_groups
- vehicles
- shelters
- exclusion_rules
- planning_state
- planning_assessments
- plans
- auth_rate_limits

Fokus pada:

- Primary key dan foreign key.
- Nullable dan non-nullable fields.
- Positive IDs.
- Unique constraints.
- Check constraints.
- PostgreSQL JSONB.
- Scope pilot dan mode.
- Status enum.
- Inventory revision.
- Assessment revision.
- Staging revision.
- Auth version.
- Token attempt timestamp.
- Snapshot provenance.
- Immutable plan dan assessment data.
- Wildcard exclusion.
- Penghapusan inventory tanpa merusak riwayat plan.
- Satu APPROVED plan per pilot dan mode.

Periksa apakah updated_at dapat diperbarui secara konsisten ketika inventory berubah.

Jangan menganggap database schema yang tersedia otomatis telah memenuhi seluruh invariant business logic.

Bedakan constraint database dan validasi yang akan menjadi tanggung jawab service pada fase berikutnya.

Jangan menambahkan business logic inventory, assessment, atau approval milik Echa.

Jika terdapat ketidaksesuaian yang membutuhkan perubahan kontrak, laporkan dan jangan mengubah kontrak secara sepihak.

## 10. Task E — Shared DTO & API Contract Audit

Audit secara menyeluruh:

- backend/app/schemas.py
- backend/app/services/contracts.py
- frontend/src/lib/types.ts
- frontend/src/lib/api.ts
- docs/API_CONTRACT.md

Pastikan shared DTO mengikuti kontrak V1.1.

Periksa:

- Request DTO.
- Response DTO.
- Required fields.
- Optional fields.
- Nullable fields.
- Enum values.
- Positive integer IDs.
- Strict integer dan boolean.
- Input bounds.
- Coordinate validation.
- Unknown request fields.
- UTC timestamps.
- Pagination envelopes.
- Error envelopes.
- Source metadata.
- Assessment fingerprints.
- Solver metadata.
- Plan summary.
- Plan diff.
- Source modes.
- Feature flags.

Perhatikan secara khusus bahwa nilai bool tidak boleh diterima sebagai integer jika kontrak melarangnya.

PATCH harus membedakan field yang tidak dikirim dengan field yang dikirim sebagai null.

DTO HTTP dan DTO engine harus tetap memiliki boundary yang jelas.

Pure engine DTO tidak boleh mengimpor SQLAlchemy atau FastAPI.

Jangan mengubah API_CONTRACT agar sesuai dengan implementasi yang salah.

Perbaiki implementasi agar mengikuti kontrak yang telah disepakati.

Jika kontrak benar-benar ambigu, dokumentasikan perbedaan tersebut dan minta keputusan gatekeeper.

Jangan menambahkan endpoint, field, enum, atau error code baru tanpa persetujuan.

DTO yang diperlukan tetapi belum tersedia boleh ditambahkan selama merupakan implementasi dari kontrak yang sudah ada, bukan perluasan kontrak.

## 11. Task F — Backend Foundation Security

Audit:

- backend/app/config.py
- backend/app/database.py
- backend/app/main.py
- .env.example
- .gitignore
- backend/.dockerignore

Pastikan:

- Mock mode aktif secara default.
- Live mode masih fail-closed.
- Feature flags belum aktif secara tidak sengaja.
- /health tidak mengakses MAGMA.
- CORS menggunakan allowlist.
- Tidak ada wildcard origin yang tidak diperlukan.
- Error response tidak mengekspos stack trace atau secret.
- Framework validation mengikuti error envelope API_CONTRACT.
- HTTP error handling mempertahankan header protokol yang diperlukan.
- Database connection tidak mengekspos credentials.
- Tidak ada secret hardcoded untuk production.
- Tidak ada secret di frontend.
- Tidak ada endpoint bisnis palsu yang menghasilkan fake success.

Nilai database password lokal khusus development boleh tersedia jika jelas berlabel lokal dan tidak digunakan sebagai credential production.

Perkuat konfigurasi foundation tanpa mengimplementasikan autentikasi, token management, atau authorization lengkap.

Implementasi Backend Core tersebut menjadi pekerjaan Nafis pada fase berikutnya.

## 12. Task G — Mock Fixture Validation

Audit:

- backend/fixtures/magma_mock.json
- backend/fixtures/location_awareness_mock.json
- backend/fixtures/inventory_mock.json
- frontend/src/lib/mock/

Pastikan fixture:

- Valid terhadap DTO.
- Konsisten terhadap API_CONTRACT.
- Berlabel simulasi.
- Tidak diklaim sebagai data resmi PVMBG.
- Tidak mengandung raw payload yang dibatasi NDA.
- Tidak mengandung secret.
- Tidak menggunakan kode upstream MAGMA yang belum tervalidasi sebagai fakta.
- Menggunakan UNKNOWN untuk evidence lokasi yang tidak tersedia.

Lengkapi fixture internal yang diperlukan untuk menguji struktur request/response tanpa membuat fake business logic.

Bedakan fixture response sintetis dan hasil solver yang benar-benar dihitung.

Gunakan test clock yang konsisten untuk pengujian timestamp/freshness.

Untuk contoh JSON parsial pada API_CONTRACT, jangan memaksakan validasi sebagai full response. Lengkapi fixture berdasarkan schema yang sudah didefinisikan dan beri label sesuai tujuannya.

## 13. Task H — Planning State Interface Readiness

Audit:

`backend/app/services/planning_state.py`

Saat ini file merupakan placeholder untuk boundary antara Backend Core dan Inventory Operations.

Dokumentasikan kebutuhan interface bersama yang mencakup:

- Perubahan snapshot yang relevan.
- Perubahan Location Evidence yang relevan.
- Inventory revision.
- Assessment revision.
- Atomic invalidation.
- Transaction ownership.
- Shared planning state lock.

Jangan mengimplementasikan seluruh service karena business logic merupakan tanggung jawab Echa.

Jangan menciptakan mekanisme invalidasi terpisah dalam MAGMA adapter.

Jika interface belum disepakati dengan Echa, berikan proposal yang jelas dan tandai sebagai pending review.

## 14. Task I — Automated Testing

Perkuat automated tests foundation.

Buat pengujian yang benar-benar dapat dijalankan untuk:

### Backend health dan configuration

- /health response sesuai API_CONTRACT.
- Default mock configuration.
- Live mode ditolak pada foundation.
- P1 disabled.
- Location Awareness live disabled.
- Error envelope.

### Contract validation

- Strict integer validation.
- Strict boolean validation.
- Positive IDs.
- Unknown request fields.
- Required versus nullable fields.
- PATCH omitted versus explicit null.
- Enum validation.
- Coordinate bounds.
- Fingerprint validation.
- Fixture validation.
- Solver response schema.
- Plan summary schema.

### Database foundation

- PostgreSQL connection.
- Initial migration.
- Required constraints.
- Foreign key.
- Partial unique index.
- Wildcard exclusion invariant.
- Revision field defaults.

Gunakan database test terisolasi.

### Mock safety

- Tidak ada outbound MAGMA dari /health.
- Tidak ada outbound MAGMA pada mock mode.
- Fixture tidak diklaim sebagai data resmi.
- Feature yang belum diimplementasikan tidak memberikan fake success.

Gunakan network mocking atau test guard yang benar-benar memblokir outbound request ke MAGMA.

Jangan hanya mengandalkan pemeriksaan nama file atau string untuk mengklaim bahwa tidak ada network request.

### Frontend

- TypeScript typecheck.
- Production build.
- API client foundation.
- Konsistensi DTO.

Jangan membuat fake tests atau menghapus assertion agar hasil PASS.

Tidak perlu mengimplementasikan full solver, approval, authentication atau inventory business logic untuk meluluskan foundation tests.

## 15. Task J — Docker & PostgreSQL Local Verification

Pertahankan docker-compose.yml sebagai jalur instalasi mandiri.

Verifikasi:

- docker compose config
- docker compose build
- PostgreSQL service health
- Backend startup
- Backend database connectivity
- Alembic migration pada database test
- Backend /health

PostgreSQL lokal tetap merupakan jalur penting agar juri dapat menjalankan source code submission tanpa akun cloud.

Jangan menghapus service PostgreSQL lokal.

Jangan melakukan deployment.

Jangan menggunakan docker compose down -v terhadap volume yang sudah berisi data.

Jika Docker atau database lokal tidak tersedia, laporkan BLOCKED secara transparan.

## 16. Task K — GitHub Actions Stabilization

Audit:

`.github/workflows/ci.yml`

Pertahankan pemeriksaan:

Backend:

- Dependency installation.
- Ruff.
- PostgreSQL migration.
- Pytest.

Frontend:

- npm ci.
- TypeScript typecheck.
- Next.js build.

CI harus:

- Menggunakan PostgreSQL test lokal.
- Menggunakan mock mode.
- Tidak membutuhkan MAGMA credentials.
- Tidak mengakses Supabase.
- Tidak mengakses API MAGMA.
- Tidak menjalankan deployment.
- Tidak menggunakan database production.

Perbaiki workflow hanya jika memang ditemukan konfigurasi yang salah.

Jangan menghapus quality gate untuk mendapatkan status hijau.

Jangan menggunakan continue-on-error untuk menyembunyikan kegagalan.

Karena push otomatis tidak diizinkan, bedakan hasil pengujian lokal dengan hasil GitHub Actions remote.

Jangan mengklaim GitHub Actions sudah hijau sebelum commit perbaikan benar-benar di-push dan workflow terbaru berhasil dijalankan.

## 17. Task L — Dependency & License Audit

Periksa dependency backend dan frontend.

Lakukan:

- Review versi dependency yang digunakan.
- Periksa dependency compatibility.
- Jalankan pip-audit jika tersedia.
- Jalankan npm audit --omit=dev.
- Identifikasi vulnerability yang relevan.
- Periksa lisensi dependency.
- Dokumentasikan hasil aktual.

Jangan melakukan npm audit fix --force atau upgrade mayor secara otomatis.

Perbaiki dependency secara minimal dan kompatibel jika diperlukan.

Jika membutuhkan perubahan dependency besar, laporkan terlebih dahulu.

Jangan memasang library yang tidak diperlukan.

Perbarui docs/COMPLIANCE_AND_LICENSES.md berdasarkan hasil nyata.

Jangan mengarang hasil audit, lisensi, atau status pengujian.

## 18. Task M — Documentation Synchronization

Periksa dan perbarui seperlunya:

- README.md
- CONTRIBUTING.md
- AGENTS.md
- docs/COMPLIANCE_AND_LICENSES.md

Pastikan:

- Panduan instalasi sesuai struktur aktual.
- Instruksi Windows PowerShell benar.
- Instruksi POSIX benar.
- Virtual environment path konsisten.
- Docker dan migration commands benar.
- Setelah lockfile tersedia, README menggunakan npm ci untuk instalasi reproducible.
- Status pengujian sesuai hasil aktual.
- Status Phase 0 diperbarui.
- Phase 0.1 dijelaskan dengan benar.
- Ownership tetap konsisten.
- Branching workflow tidak bertentangan.
- Tidak ada klaim bahwa seluruh fitur bisnis telah selesai.

Pertahankan PRD dan API_CONTRACT V1.1.

Jangan melakukan revisi besar terhadap dokumen desain.

Catat bahwa Supabase akan menjadi target development dan deployment pada Phase 0.2, tetapi integrasinya belum dikerjakan.

Buat laporan hasil perbaikan dalam:

`docs/implementasi plan/phase0.1.md`

Gunakan laporan tersebut untuk mencatat implementasi, hasil pengujian, blocker, dan keputusan yang masih memerlukan review.

## 19. Competition Compliance — NON-NEGOTIABLE

Patuhi seluruh aturan AGENTS.md dan ketentuan MAGMA API Hackathon 2026.

DILARANG:

- Mengakses API MAGMA live.
- Menggunakan kredensial MAGMA asli.
- Menebak endpoint upstream.
- Mengakses endpoint yang tidak terdokumentasi.
- Melakukan scanning, fuzzing, scraping, penetration testing, brute force, load testing, exploit, atau aktivitas yang mengganggu sistem PVMBG.
- Menguji sistem peserta lain.
- Mengubah informasi resmi kebencanaan.
- Memalsukan data resmi MAGMA.
- Menyatakan lokasi/rute aman dari asumsi sendiri.
- Membagikan data yang dibatasi NDA.
- Mengekspos credential dalam source code, log, Git history, fixture atau AI prompt.
- Mengubah kontrak API secara sepihak.
- Menurunkan standar keamanan agar pengujian lulus.

Semua pengujian dilakukan terhadap aplikasi sendiri, fixture, mock, dan database lokal/test yang diizinkan.

## 20. Out of Scope

Jangan mengerjakan:

- Supabase integration.
- Live MAGMA integration.
- Staff authentication lengkap.
- JWT business logic lengkap.
- MAGMA token manager lengkap.
- Location Awareness live integration.
- Geospatial extractor.
- OR-Tools solver.
- Inventory CRUD lengkap.
- Verified assessment business logic.
- Plan approval.
- Revision management business logic lengkap.
- Portal peternak.
- Final frontend dashboard.
- Production deployment.

Fokus hanya pada stabilisasi fondasi dan kesiapan pengembangan paralel.

## 21. Verification Commands

Jalankan command sesuai working directory dan environment.

Backend:

- python -m ruff check .
- python -m pytest -v
- alembic upgrade head
- alembic current

Frontend:

- npm ci
- npm run typecheck
- npm run build
- npm audit --omit=dev

Docker:

- docker compose config
- docker compose build

Dependency audit:

- pip-audit

Tambahkan verifikasi lain yang memang diperlukan.

Jangan menjalankan migration atau pengujian database sebelum memastikan target database merupakan database lokal/test yang aman.

Gunakan status:

- PASS
- FAIL
- BLOCKED
- NOT RUN

Jangan mengklaim command berhasil apabila tidak benar-benar dijalankan.

## 22. Definition of Done

Phase 0.1 dinyatakan READY FOR REVIEW apabila:

- Ruff lulus.
- Frontend lockfile tersedia dan valid.
- npm ci berhasil.
- TypeScript typecheck berhasil.
- Next.js build berhasil.
- Shared DTO sesuai API_CONTRACT.
- Mock fixtures valid.
- PostgreSQL migration reproducible.
- Foundation tests lulus.
- Docker configuration valid.
- Tidak ada perubahan kontrak sepihak.
- Tidak ada business logic anggota lain yang diambil alih.
- Tidak ada outbound request MAGMA.
- Tidak ada Supabase integration.
- Tidak ada secret yang masuk repository.
- Dokumentasi sesuai hasil aktual.
- Laporan Phase 0.1 tersedia.
- Seluruh blocker tersisa terdokumentasi.

Jika masih terdapat blocker kritis, gunakan status CONDITIONAL READY atau NOT READY.

## 23. Mandatory Final Report

Berikan laporan akhir dalam Bahasa Indonesia.

### A. Executive Summary

Jelaskan kondisi foundation sebelum dan sesudah perbaikan.

### B. Repository & Branch Status

Laporkan branch aktif, baseline commit, dan status Git.

### C. Findings & Fixes

Buat tabel:

- Temuan.
- File terkait.
- Perbaikan.
- Status.

### D. Migration & Database

Jelaskan perubahan migration, database model, constraint dan hasil pengujian PostgreSQL.

### E. API Contract Consistency

Jelaskan hasil perbandingan DTO Python, TypeScript, fixture dan API_CONTRACT.

Laporkan seluruh ketidaksesuaian yang ditemukan.

### F. Testing Results

Buat tabel:

- Command.
- Status.
- Hasil aktual.
- Blocker.

### G. Security & Competition Compliance

Laporkan keamanan konfigurasi, mock mode, secret handling, dependency audit dan kepatuhan MAGMA.

### H. Changed Files

Daftar seluruh file yang berubah beserta alasan perubahan.

### I. Remaining Issues

Pisahkan:

- Blocker kritis.
- Pekerjaan yang dapat ditunda.
- Keputusan tim yang belum disepakati.
- Pekerjaan feature branches.

### J. GitHub Actions Status

Bedakan hasil workflow remote sebelumnya dan hasil pengujian lokal setelah perbaikan.

Jangan menyatakan CI remote lulus jika belum ada workflow terbaru.

### K. Readiness Decision

Pilih:

- READY FOR REVIEW
- CONDITIONAL READY
- NOT READY

Berikan alasan berdasarkan bukti pengujian.

### L. Next Phase

Tuliskan bahwa tahap berikutnya adalah:

Phase 0.2 — Supabase Integration & Database Portability.

Belum boleh dikerjakan sampai Nafis memberikan instruksi selanjutnya.

## 24. Execution Instruction

Mulai dengan membaca dokumen dan mengaudit repository lokal.

Buat rencana singkat, kemudian langsung lakukan seluruh perbaikan Phase 0.1 yang tidak terblokir.

Jangan berhenti hanya pada analisis atau rekomendasi.

Lakukan perubahan aktual, jalankan pengujian, perbaiki kegagalan yang relevan, dan dokumentasikan hasilnya.

Pertahankan business logic, technology stack, kontrak API, kepemilikan file, dan aturan kompetisi yang sudah disepakati.

Jangan melakukan commit, push, merge, deployment, integrasi Supabase, atau request live MAGMA.

STOP setelah Phase 0.1 selesai dan laporan akhir diberikan.

---

# LAPORAN HASIL PHASE 0.1 — FOUNDATION STABILIZATION

Tanggal eksekusi: 10 Desember 2026. Eksekutor: OpenCode AI agent atas instruksi Nafis. Seluruh hasil masih memerlukan human review.

## A. Executive Summary

Foundation sebelum perbaikan: skeleton sudah ada dan 9 tes dasar lulus, tetapi Ruff gagal dengan 7 temuan, `frontend/package-lock.json` belum ada sehingga CI frontend tidak dapat menjalankan `npm ci`, migration `0001_foundation` masih membangun schema dari metadata model aktif (`Base.metadata.sorted_tables` + `table.create`), dan belum ada pengujian database maupun guard jaringan nyata.

Sesudah perbaikan: Ruff bersih, lockfile frontend dibuat dengan npm dan diverifikasi `npm ci`, migration ditulis ulang secara eksplisit dengan operasi Alembic, model dan DTO diselaraskan dengan kontrak V1.1 (positive ID, server default, `updated_at` onupdate, header protokol error), fixture response ditambahkan, dan tes foundation diperluas menjadi 31 tes (termasuk 8 tes DB terisolasi). Semua pengujian lokal yang dapat dijalankan berstatus PASS. Tiga hal tetap terbuka: Docker build (daemon tidak aktif), dua temuan audit dependency yang membutuhkan keputusan upgrade mayor, dan status GitHub Actions remote yang tidak diverifikasi karena tidak ada push.

## B. Repository & Branch Status

- Branch aktif: `feat/foundation-stabilization`, dibuat dari baseline `main` commit `08f017b` sesuai otorisasi pada plan.
- Tidak ada branch `dev` secara lokal maupun remote pada saat audit; workflow target tetap menunggu persetujuan tim.
- File plan `docs/implementasi plan/phase0.1.md` adalah untracked work user; isinya tidak ditimpa, laporan ini ditambahkan di akhir berkas.
- Tidak ada commit, push, merge, rebase, force-push, remote change, atau deployment yang dilakukan.
- Tidak ada reset/stash/penghapusan perubahan developer lain.

## C. Findings & Fixes

| Temuan | File terkait | Perbaikan | Status |
|---|---|---|---|
| 7 error Ruff (I001, UP017, RUF022, C408) | `backend/alembic/env.py`, `app/main.py`, `app/schemas.py`, `app/services/contracts.py`, `tests/test_contracts.py`, `tests/test_mock_safety.py` | Import ordering; `datetime.UTC`; `__all__` diurutkan; `dict()` → literal. Autofix unsafe tidak dipakai; C408 diperbaiki manual. | PASS |
| Frontend lockfile tidak ada | `frontend/package-lock.json` | Dibuat dengan `npm install` (bukan manual), diverifikasi `npm ci`. | PASS |
| Migration bergantung pada model aktif | `backend/alembic/versions/0001_foundation.py` | Ditulis ulang dengan `op.create_table`, `create_index`, `create_unique_constraint`, `create_check_constraint`, `postgresql_where`; tidak mengimpor `app.models`. | PASS |
| `users.active` gagal insert langsung (hanya Python default) | `backend/app/models.py`, migration | Ditambahkan `server_default=true` pada model dan migration. | PASS |
| `updated_at` tidak otomatis berubah saat row inventaris di-update | `backend/app/models.py` | Helper `updated_now()` dengan `onupdate=func.now()` hanya untuk 4 tabel inventaris; `created_at`/`confirmed_at` tetap immutable. | PASS |
| ID hanya strict, belum positif sesuai kontrak | `backend/app/schemas.py`, `app/services/contracts.py` | 40 field ID diberi `Field(gt=0)` / `Field(default=None, gt=0)`. | PASS |
| Error HTTP kehilangan header protokol dan kode 405/413/429 salah | `backend/app/main.py` | `headers=exc.headers` dipertahankan; pemetaan kode diperluas; handler dibuat sync. | PASS |
| Fixture belum mencakup response assessment/solver/plan | `backend/fixtures/` | 3 fixture sintetis schema-lengkap ditambahkan; semuanya berlabel SIMULASI. | PASS |
| `planning_state.py` hanya docstring | `backend/app/services/planning_state.py` | Interface `PlanningStateBoundary` + DTO change didokumentasikan; business logic tidak diambil alih. | PENDING REVIEW (Echa) |
| Tes tidak menguji DB dan tidak memblokir jaringan | `backend/tests/` | `test_database.py` + guard jaringan nyata + perluasan tes kontrak/health/config. | PASS |
| CI belum menjalankan tes DB | `.github/workflows/ci.yml` | `TEST_DATABASE_URL` ditambahkan pada job backend. | PASS (konfigurasi) |
| Build artifact `tsconfig.tsbuildinfo` | `.gitignore` | Dimasukkan ke ignore list. | PASS |
| `next-env.d.ts` berubah saat build | `frontend/next-env.d.ts` | Perubahan otomatis Next 15.5 (referensi `.next/types/routes.d.ts`); dipertahankan. | INFO |

Tidak ada endpoint, field, enum, error code, auth/role/scope, atau status HTTP baru yang ditambahkan. Tidak ada validasi yang dinonaktifkan dan tidak ada tes yang dihapus/dilemahkan.

## D. Migration & Database

Migration `0001_foundation` sekarang eksplisit dan tidak lagi membaca metadata model. Urutan pembuatan mengikuti foreign key: `users` → `magma_tokens` → `magma_snapshots` → `location_assessments` → `livestock_groups` → `vehicles` → `shelters` → `exclusion_rules` → `planning_assessments` → `planning_state` → `plans` → `auth_rate_limits`.

Pengujian memakai cluster PostgreSQL 17.10 **disposable** yang dibuat khusus pada port 55432 di direktori temp, bukan database existing. Tidak ada database, volume, atau service developer yang dihapus/disentuh.

Hasil: `alembic upgrade head` PASS dari database kosong; `alembic current` = `0001_foundation`; `alembic check` = "No new upgrade operations detected" (schema migration identik dengan model); siklus `downgrade base` → `upgrade head` PASS; 12 tabel fondasi + `alembic_version` terbentuk; JSONB dan `timestamp with time zone` terkonfirmasi; partial unique index `uq_one_approved_plan_per_scope` menolak APPROVED kedua; check constraint `ck_exclusion_dimension` menolak wildcard semua-null; FK di-enforce; revision default 0. Cluster dihentikan dan direktori temp dihapus setelah pengujian.

Catatan gatekeeper: belum ada bukti revision `0001` pernah diterapkan pada database bersama/persisten; audit Phase 0 mencatat migrasi lokal sebagai PENDING/BLOCKED. Karena itu initial migration diperbaiki secara terkoordinasi. Jika ternyata revision ini sudah dipakai di database bersama, diperlukan corrective migration terpisah — laporkan ke ketua sebelum integrasi.

Target resmi tetap PostgreSQL 16 (CI/Compose); lokal memakai 17.10 hanya sebagai sarana uji.

## E. API Contract Consistency

Perbandingan `backend/app/services/contracts.py`, `backend/app/schemas.py`, `frontend/src/lib/types.ts`, fixture, dan `docs/API_CONTRACT.md` V1.1 menunjukkan struktur field, enum, required/nullable, dan nested `SourceMeta` sudah selaras. Tidak ada kontrak alternatif.

Perbaikan yang dilakukan: positive integer ID sesuai konvensi global; bool ditolak sebagai integer (`StrictInt`/`StrictBool`) dan diuji; PATCH membedakan field tidak dikirim versus explicit null melalui `model_fields_set`; unknown field ditolak (`extra="forbid"`); fingerprint dan batas koordinat divalidasi; response solver/plan/assessment divalidasi terhadap fixture schema-lengkap. DTO engine tetap murni (tanpa SQLAlchemy/FastAPI/network).

Ketidaksesuaian yang **tidak** diubah karena bukan masalah implementasi: contoh potongan JSON di API_CONTRACT secara eksplisit bukan full response, sehingga tidak dipaksakan menjadi fixture utuh. Masih terbuka untuk review tim: TTL/expiry, bounds final, dan freeze kontrak V1.1 (sesuai gate §7 AGENTS.md).

## F. Testing Results

| Command | Status | Hasil aktual | Blocker |
|---|---|---|---|
| `python -m ruff check .` (backend) | PASS | All checks passed | — |
| `python -m pytest -v` dengan `TEST_DATABASE_URL` (DB disposable) | PASS | 31 passed | — |
| `python -m pytest -q` tanpa `TEST_DATABASE_URL` | PASS | 23 passed, 8 skipped (alasan eksplisit: DB test belum disetel) | DB test tidak dijalankan, bukan diklaim lulus |
| `alembic upgrade head` / `current` / `check` pada DB disposable | PASS | Head `0001_foundation`, tanpa drift | — |
| `downgrade base` → `upgrade head` pada DB disposable | PASS | Berhasil | — |
| `npm ci --no-audit --no-fund` | PASS | 49 packages | — |
| `npm run typecheck` | PASS | `tsc --noEmit` bersih | — |
| `npm run build` | PASS | Next.js 15.5.29, build produksi berhasil | — |
| `npm audit --omit=dev` | FAIL | 2 vulnerabilities (1 high, 1 moderate) pada postcss bersarang di Next | Fix disarankan `next@16` (breaking) — butuh keputusan |
| `pip-audit -r backend/requirements.txt` | FAIL | 7 entri pada `cryptography==46.0.7` | Fix 48.0.1+ di luar rentang — butuh keputusan |
| `docker compose config --quiet` | PASS | Konfigurasi valid | — |
| `docker compose build` | BLOCKED | Docker daemon tidak aktif (`npipe:////./pipe/dockerDesktopLinuxEngine`) | Environment |
| Secret scan workspace (pola assignment secret) | PASS | Tidak ada assignment secret non-kosong | Bukan audit komprehensif |
| Secret scan Git history | NOT RUN | Tidak dijalankan agent sebelum submission | Perlu dijalankan tim |
| GitHub Actions remote | NOT RUN | Tidak ada push yang diizinkan | Otorisasi Git publik |

Satu deprecation warning dari `starlette.testclient` (httpx) tercatat; bukan kegagalan.

## G. Security & Competition Compliance

Mode default mock dan fail-closed terverifikasi: live MAGMA, HISTORICAL, VERIFIED_FIELD, portal P1, dan Location Awareness live ditolak oleh konfigurasi pada Phase 0.1. `/health` diuji dengan guard yang memblokir semua koneksi non-loopback — tidak ada outbound. CORS allowlist tanpa wildcard. Error envelope sesuai kontrak, `Retry-After` dipertahankan, tanpa stack trace/secret. Tidak ada kredensial di source, fixture, tes, env example, atau prompt. Tidak ada akses live MAGMA, probing endpoint, scanning, fuzzing, penetration testing, load testing, atau pengujian sistem pihak lain. NDA dan dokumentasi upstream tetap NOT VERIFIED; gate live tidak dibuka. AI agent digunakan untuk development dan diungkapkan; tidak ada LLM runtime pada aplikasi. Lisensi dependency dicatat pada `docs/COMPLIANCE_AND_LICENSES.md`; pwdlib perlu verifikasi manual.

Temuan khusus: `pandas` hadir sebagai dependency **transitif wajib** ortools pada seluruh versi yang diizinkan (`>=9.11,<10`). Kode tim tidak mengimpornya; ini dilaporkan sebagai pengecualian transitif terhadap preferensi "tanpa pandas", bukan pelanggaran penggunaan langsung.

## H. Changed Files

Modified: `.gitignore`, `.github/workflows/ci.yml`, `AGENTS.md`, `CONTRIBUTING.md`, `README.md`, `backend/alembic/env.py`, `backend/alembic/versions/0001_foundation.py`, `backend/app/main.py`, `backend/app/models.py`, `backend/app/schemas.py`, `backend/app/services/contracts.py`, `backend/app/services/planning_state.py`, `backend/tests/test_config.py`, `backend/tests/test_contracts.py`, `backend/tests/test_health.py`, `backend/tests/test_mock_safety.py`, `docs/COMPLIANCE_AND_LICENSES.md`, `frontend/next-env.d.ts` (auto-generated oleh build).

Added: `backend/fixtures/plan_mock.json`, `backend/fixtures/planning_assessment_mock.json`, `backend/fixtures/solver_result_mock.json`, `backend/tests/test_database.py`, `frontend/package-lock.json`.

Laporan ini ditambahkan ke `docs/implementasi plan/phase0.1.md` tanpa menimpa isi plan.

Alasan perubahan mengikuti tabel Findings & Fixes di atas. Perubahan pada README dan `COMPLIANCE_AND_LICENSES.md` (area ownership Echa) dilakukan atas instruksi eksplisit ketua dalam Task M dan perlu dilaporkan ke Echa saat review.

## I. Remaining Issues

**Blocker kritis:**
- Belum ada (semua tes foundation yang dapat dijalankan lulus).

**Pekerjaan dapat ditunda:**
- Docker Compose build tidak terverifikasi karena daemon tidak aktif.
- Secret scan Git history sebelum submission.
- Konfirmasi apakah `0001_foundation` pernah dipakai di database bersama; bila ya, corrective migration.
- Verifikasi manual lisensi `pwdlib[argon2]`.

**Keputusan tim belum disepakati:**
- Mitigasi `cryptography` (butuh perubahan batas versi/upgrade mayor).
- Mitigasi `postcss` bersarang di Next (upgrade `next@16` atau override; breaking).
- Status final TTL/expiry, bounds, refresh, feature flags, dan freeze kontrak V1.1.
- Konfirmasi nama Engine Lead (Firdaus/Putra) dan workflow `dev`/`main`.
- Interface `planning_state` perlu disetujui bersama Echa (PENDING REVIEW).

**Pekerjaan feature branches (di luar scope Phase 0.1):**
- Backend Core/MAGMA adapter, auth JWT, token guard, Location Awareness live.
- Geospatial extractor, OR-Tools solver, seed.
- Inventory CRUD, assessment, planning state implementasi, approval, revision management.
- Frontend dashboard, peta, portal P1, dan integrasi live.

## J. GitHub Actions Status

Workflow remote sebelumnya (commit `08f017b`) dilaporkan gagal pada Ruff dan `npm ci` karena lockfile belum ada. Perbaikan untuk kedua penyebab tersebut sudah diterapkan secara lokal. **Tidak ada klaim CI remote hijau**: perbaikan belum di-commit/di-push dan workflow terbaru belum dijalankan GitHub. Bukti yang ada hanya hasil pengujian lokal pada bagian F.

## K. Readiness Decision

**CONDITIONAL READY.**

Alasan: seluruh target teknis lokal Phase 0.1 tercapai — Ruff PASS, lockfile valid dengan `npm ci` PASS, typecheck/build PASS, migration reproducible dengan `alembic check` tanpa drift, 31 tes PASS pada DB terisolasi, DTO/fixture selaras kontrak, tidak ada perubahan kontrak sepihak, tidak ada business logic anggota lain yang diambil alih, tidak ada outbound MAGMA, tidak ada Supabase integration, dan tidak ada secret masuk repository. Dokumentasi sudah diselaraskan.

Kondisi yang menghalangi status READY penuh: Docker build belum terverifikasi (daemon tidak aktif), dua temuan audit dependency belum dimitigasi karena memerlukan keputusan upgrade mayor, dan GitHub Actions remote belum dijalankan karena push tidak diizinkan. Ketiganya sudah terdokumentasi dan tidak disembunyikan dengan continue-on-error, penghapusan tes, atau pelonggaran aturan.

## L. Next Phase

Tahap berikutnya adalah **Phase 0.2 — Supabase Integration & Database Portability**. Belum boleh dikerjakan sampai Nafis memberikan instruksi selanjutnya. Phase 0.2 juga wajib menunggu keputusan atas mitigasi dependency dan konfirmasi interface `planning_state` dengan Echa.