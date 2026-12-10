# MASTER TASK — PHASE 0: PROJECT FOUNDATION & SKELETON

## 1. Role & Context

Bertindaklah sebagai Senior Software Engineer dan Technical Lead yang bertugas membangun fondasi repository TernakSiaga untuk kompetisi MAGMA API Hackathon 2026 yang diselenggarakan oleh PVMBG.

Saya adalah Nafis, ketua tim sekaligus Backend Core Developer dan Shared Files Gatekeeper.

Project ini akan dikembangkan secara paralel oleh empat anggota tim menggunakan AI coding agent masing-masing. Fondasi harus konsisten, modular, aman, mudah dipahami, reproducible, serta meminimalkan konflik antaranggota.

- Repository lokal: `ternak-siaga`.
- Deadline kompetisi: 13 Desember 2026 pukul 23.59 WIB.
- Fase saat ini: Phase 0 — Project Foundation & Skeleton.

## 2. Mandatory Document Reading

Sebelum membuat atau mengubah kode, baca secara menyeluruh:

- `AGENTS.md`
- `docs/PRD.md`
- `docs/API_CONTRACT.md`

Ketiga dokumen menggunakan baseline V1.1 Post-Briefing.

Periksa struktur repository, file yang sudah tersedia, status Git, branch aktif, dan environment pengembangan.

Gunakan hierarki berikut:

1. Peraturan resmi kompetisi, NDA, dan ketentuan resmi PVMBG.
2. AGENTS.md untuk keamanan, kepatuhan, ownership, dan aturan kerja agent.
3. PRD.md untuk scope, business logic, dan arsitektur.
4. API_CONTRACT.md untuk kontrak internal, request, response, DTO, dan error handling.
5. CONTRIBUTING.md untuk prosedur kontribusi dan kolaborasi developer setelah dibuat.

Jangan menimpa pekerjaan yang sudah ada. Jika ditemukan konflik yang belum diselesaikan, laporkan dan jangan mengambil keputusan arsitektur atau mengubah kontrak secara sepihak.

## 3. Main Objective

Selesaikan Phase 0 yang mencakup:

- Final patch ketiga dokumen V1.1.
- Inisialisasi struktur monorepo.
- Backend FastAPI skeleton.
- Frontend Next.js skeleton.
- PostgreSQL database foundation.
- Shared models, schemas, dan DTO.
- Initial Alembic migration.
- Mock data foundation.
- Environment configuration.
- Docker dan Docker Compose.
- Basic automated tests.
- README.md.
- CONTRIBUTING.md.
- Dokumentasi kepatuhan kompetisi dan lisensi.

Target akhir adalah repository lokal yang siap direview oleh ketua tim sebelum diunggah ke GitHub dan dibagikan kepada anggota tim.

Phase 0 bukan implementasi penuh aplikasi.

## 4. Step 1 — Final Document Patch

Lakukan perubahan minimal terhadap ketiga dokumen tanpa merombak business logic atau mengurangi value yang sudah disepakati.

### 4.1. Document References

Seragamkan referensi aktif menjadi:

- `AGENTS.md` V1.1.
- `docs/PRD.md` V1.1.
- `docs/API_CONTRACT.md` V1.1.
- `CONTRIBUTING.md` sebagai pedoman kontribusi developer.

Perbaiki metadata yang masih merujuk API_CONTRACT V1.0 atau ternaksiaga.md sebagai dokumen aktif.

Referensi historis boleh dipertahankan sebagai riwayat revisi.

### 4.2. Contract Protection

Selaraskan API_CONTRACT dengan AGENTS.md.

Semua perubahan kontrak, termasuk perubahan additive yang non-breaking, membutuhkan persetujuan gatekeeper dan koordinasi dengan anggota terdampak.

Dilarang mengubah endpoint, HTTP method, request, response, field, tipe, enum, error code, atau semantics secara sepihak.

### 4.3. MAGMA Stale Handling

Perjelas bahwa:

- STALE atau UNAVAILABLE tidak boleh dianggap informasi terkini.
- Konfirmasi assessment dan solve yang membutuhkan bukti aktivitas valid harus ditolak apabila bukti tidak valid.
- Approval rencana yang sudah tidak berlaku harus ditolak.
- Mode LIVE tidak boleh otomatis berpindah menjadi MOCK atau HISTORICAL.
- Simulasi hanya berjalan pada konfigurasi atau lingkungan simulasi terisolasi dan berlabel jelas.

### 4.4. MAGMA Synchronization

Dokumentasikan mekanisme sinkronisasi backend yang terkontrol, cache-first, dan menggunakan shared guard.

Refresh manual tetap tersedia sesuai API_CONTRACT.

Sinkronisasi live di masa mendatang harus mengikuti dokumentasi dan kuota resmi MAGMA.

Jangan mengaktifkan scheduler live pada Phase 0.

Jangan menambahkan Airflow, Celery, Redis, atau infrastruktur tambahan yang tidak dibutuhkan.

### 4.5. Planning State Service

Tetapkan rancangan service:

`backend/app/services/planning_state.py`

Service ini menjadi satu boundary untuk revision management, perubahan planning state, dan invalidasi assessment/plan.

Owner implementasi business logic: Echa.

Nafis dan Echa harus menggunakan interface transaksi yang konsisten agar tidak terdapat duplikasi mekanisme invalidasi.

Pada Phase 0, cukup siapkan interface atau placeholder. Jangan mengimplementasikan seluruh business logic milik Echa.

### 4.6. Directive Validity

Perjelas bahwa keputusan DIRECTIVE dalam ReviewDecision menjadi referensi masa berlaku arahan operasional terverifikasi.

Batas maksimum internal delapan jam bukan masa berlaku resmi arahan PVMBG.

Jangan menambahkan field API baru apabila struktur kontrak sekarang sudah mencukupi.

### 4.7. Team Ownership

Pertahankan pembagian peran:

- Nafis: Backend Core, MAGMA Adapter, Auth, Shared Gatekeeper.
- Engine Lead: Geospatial Engine dan OR-Tools Solver.
- Echa: Inventory, Assessment, Plans, Revision Management, DevOps.
- Arifah: Frontend dan UI/UX.

Terdapat perbedaan nama Firdaus dan Putra pada dokumen sebelumnya. Jangan mengasumsikan keduanya orang yang sama.

Gunakan Engine Lead sebagai referensi sementara sampai dikonfirmasi oleh ketua.

### 4.8. Git Workflow

Gunakan rancangan workflow target:

- `main`: release dan submission.
- `dev`: integration branch.
- `feat/project-foundation`: foundation.
- `feat/backend-core`: Nafis.
- `feat/engine-solver`: Engine Lead.
- `feat/inventory-ops`: Echa.
- `feat/frontend-ui`: Arifah.

Dokumentasikan workflow ini secara konsisten dalam PRD, AGENTS, README, dan CONTRIBUTING.md.

Jangan melakukan commit, push, merge, rebase, force-push, atau membuat remote repository tanpa otorisasi eksplisit.

Jika repository belum diinisialisasi atau branch belum tersedia, laporkan kondisi tersebut beserta rekomendasi perintah Git.

Jangan mengklaim keputusan internal sudah disetujui seluruh tim apabila belum dikonfirmasi.

Pertahankan versi V1.1 dan tambahkan catatan final patch seperlunya.

## 5. Step 2 — Locked Technology Stack

### Backend

- Python 3.11+ dengan versi yang kompatibel terhadap seluruh dependency.
- Virtual environment `.venv`.
- FastAPI.
- Pydantic dan pydantic-settings.
- SQLAlchemy 2.x.
- Alembic.
- PostgreSQL 16.
- HTTPX.
- OR-Tools CP-SAT.
- Shapely.
- Cryptography/Fernet.
- PyJWT.
- pwdlib[argon2].
- PostgreSQL driver yang kompatibel.
- Pytest.
- Ruff.

### Frontend

- Next.js App Router.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Leaflet.

Leaflet wajib mengikuti pola client-only yang kompatibel dengan Next.js App Router.

### Infrastructure

- Docker.
- Docker Compose.
- GitHub sebagai version control.
- Vercel sebagai target deployment frontend.
- Render sebagai target deployment backend dan PostgreSQL.

Deployment aktual tidak termasuk Phase 0.

Gunakan versi dependency yang kompatibel dan reproducible. Jangan mengarang versi atau mengganti stack tanpa persetujuan.

Jangan menambahkan pandas, torch, spacy, scipy, passlib, atau LLM runtime.

## 6. Step 3 — Repository Structure

Bangun struktur monorepo berikut dengan mengacu pada ownership AGENTS.md.

```text
ternak-siaga/
├── AGENTS.md
├── README.md
├── CONTRIBUTING.md
├── .gitignore
├── .env.example
├── docker-compose.yml
│
├── docs/
│   ├── PRD.md
│   ├── API_CONTRACT.md
│   └── COMPLIANCE_AND_LICENSES.md
│
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   │
│   │   ├── routers/
│   │   │   ├── __init__.py
│   │   │   ├── auth.py
│   │   │   ├── magma.py
│   │   │   ├── inventory.py
│   │   │   ├── plans.py
│   │   │   └── peternak.py
│   │   │
│   │   └── services/
│   │       ├── __init__.py
│   │       ├── contracts.py
│   │       ├── magma_adapter.py
│   │       ├── location_awareness.py
│   │       ├── location_evidence.py
│   │       ├── extractor.py
│   │       ├── solver.py
│   │       ├── assessment.py
│   │       └── planning_state.py
│   │
│   ├── alembic/
│   │   ├── versions/
│   │   └── env.py
│   ├── fixtures/
│   │   ├── magma_mock.json
│   │   ├── location_awareness_mock.json
│   │   └── inventory_mock.json
│   ├── tests/
│   │   ├── conftest.py
│   │   ├── test_health.py
│   │   ├── test_config.py
│   │   ├── test_contracts.py
│   │   └── test_mock_safety.py
│   ├── alembic.ini
│   ├── requirements.txt
│   ├── Dockerfile
│   └── .dockerignore
│
└── frontend/
    ├── src/
    │   ├── app/
    │   ├── components/
    │   └── lib/
    │       ├── api.ts
    │       ├── types.ts
    │       └── mock/
    ├── public/
    ├── package.json
    ├── package-lock.json
    ├── .env.example
    └── configuration files
```

Struktur tersebut merupakan target foundation, bukan perintah mengisi seluruh modul dengan business logic lengkap.

Modul milik anggota lain cukup berupa placeholder minimal yang jelas tanggung jawabnya.

Pengerjaan bootstrap frontend, Docker, README, dan file milik anggota lain dibatasi pada scaffolding Phase 0 yang diperlukan. Laporkan perubahan tersebut untuk review owner sebelum integrasi.

Jangan mengambil alih implementasi fitur anggota lain.

Jangan melakukan overengineering atau membuat abstraksi yang belum diperlukan.

## 7. Step 4 — Backend Foundation

Inisialisasi FastAPI yang dapat dijalankan.

Implementasikan:

- Application entry point.
- Environment configuration menggunakan pydantic-settings.
- Database connection dan session management.
- CORS allowlist.
- Global exception handling.
- Shared error envelope sesuai API_CONTRACT.
- Health check.
- Struktur router dan service.
- Test configuration.

Endpoint wajib berfungsi pada Phase 0:

`GET /health`

Response harus mengikuti API_CONTRACT V1.1, termasuk:

- status
- service
- magma_source_mode
- inventory_source_mode
- plan_mode
- features
- timestamp

Health check tidak boleh mengakses MAGMA API.

Endpoint bisnis yang belum diimplementasikan tidak boleh menghasilkan fake success, token palsu, atau data seolah fitur sudah selesai.

Biarkan router tersebut belum diregistrasikan atau gunakan placeholder yang tidak dapat disalahartikan sebagai implementasi aktif.

## 8. Step 5 — Shared Database Models & Migration

Siapkan SQLAlchemy models dan initial Alembic migration sesuai PRD dan API_CONTRACT V1.1.

Model utama:

1. users
2. magma_tokens
3. magma_snapshots
4. location_assessments
5. livestock_groups
6. vehicles
7. shelters
8. exclusion_rules
9. planning_state
10. planning_assessments
11. plans
12. auth_rate_limits

Schema harus mendukung:

- Integer ID dan foreign key konsisten.
- UTC timezone-aware timestamps.
- Encrypted token storage dan persistent login attempt tracking.
- Source metadata dan mode data.
- Inventory revision dan assessment revision.
- Planning fingerprint.
- Immutable input/output snapshot.
- Staging revision dan auth_version P1.
- Wildcard exclusion rules.
- Plan lifecycle.
- Maksimal satu APPROVED plan per pilot dan mode.
- Isolasi simulasi dan operasional.

Gunakan JSONB untuk struktur fleksibel yang dirancang demikian dalam PRD.

Tambahkan unique constraint, check constraint, foreign key, dan index sesuai invariant kontrak.

Jangan menambah tabel atau mekanisme kompleks yang tidak dibutuhkan.

Migration harus dapat dijalankan pada database PostgreSQL kosong khusus pengembangan/test.

Jangan menjalankan migration terhadap database produksi atau menghapus database yang sudah ada.

## 9. Step 6 — Shared Schemas & DTO

Gunakan:

- `backend/app/schemas.py` untuk DTO HTTP.
- `backend/app/services/contracts.py` untuk DTO murni lintas engine/service.

Shared DTO harus mencakup struktur yang telah didefinisikan kontrak, termasuk:

- SourceMeta.
- MagmaSnapshot.
- LocationEvidence.
- LivestockGroup.
- Vehicle.
- Shelter.
- ExclusionRule.
- Fingerprint.
- Highlight.
- EntityAssessment.
- ReviewItem.
- ReviewDecision.
- PlanningAssessment.
- SolverInput.
- SolverResult.
- Plan.
- PlanSummary.
- SolverMeta.
- PlanDiff.
- ErrorEnvelope.
- Enum role, mode, freshness, assessment, plan dan solver status.

Nama class internal boleh disesuaikan secara konsisten, tetapi bentuk kontrak HTTP tidak boleh berubah.

Pisahkan DTO HTTP dari DTO internal solver apabila diperlukan tanpa membuat definisi yang bertentangan.

DTO engine tidak boleh bergantung pada ORM atau FastAPI.

Terapkan validasi sesuai kontrak, termasuk required/nullable, unknown request fields, batas angka, koordinat, dan enum.

Sinkronkan TypeScript types dengan API_CONTRACT.

Jangan mengarang field payload upstream MAGMA.

Jika definisi ambigu, dokumentasikan blocker dan jangan membuat keputusan breaking secara sepihak.

## 10. Step 7 — Mock-First Development

Phase 0 wajib menggunakan mock mode.

Default konfigurasi lokal:

- `USE_MAGMA_MOCK=true`.
- MAGMA source mode: MOCK.
- Inventory source mode: SIMULATION.
- Plan mode: SIMULATION.
- Portal peternak: disabled.
- Location Awareness live: disabled.

Gunakan kode gunung internal simulasi, misalnya DEMO-MERAPI, sesuai API_CONTRACT.

Buat fixture JSON berdasarkan contoh internal API_CONTRACT V1.1.

Fixture harus:

- Valid terhadap DTO.
- Konsisten secara struktur dan tipe.
- Menggunakan data sintetis.
- Memiliki label simulasi.
- Tidak mengandung kredensial asli.
- Tidak diklaim sebagai respons resmi PVMBG.
- Tidak memuat status atau rekomendasi fiktif seolah merupakan kondisi terkini MAGMA.

Gunakan UNKNOWN apabila bukti lokasi tidak tersedia.

Jangan membuat fake upstream response lalu menganggapnya dokumentasi resmi.

Pastikan test dan mock mode tidak dapat melakukan outbound request ke MAGMA.

Gunakan waktu fixture atau test clock yang konsisten agar pengujian freshness tidak gagal hanya karena timestamp contoh sudah berlalu.

## 11. Step 8 — Frontend Foundation

Inisialisasi Next.js App Router dengan TypeScript dan Tailwind CSS.

Siapkan:

- Root layout.
- Basic global styles.
- Folder components.
- Folder lib.
- Typed API client foundation.
- TypeScript DTO.
- Mock fixture interface.
- Environment configuration.
- Halaman awal sederhana.

Halaman awal cukup menampilkan nama TernakSiaga, status foundation/mock mode, dan koneksi backend health endpoint apabila tersedia.

Jangan membuat dashboard final, inventaris lengkap, peta operasional, assessment UI, portal peternak, atau solver result UI.

Fitur tersebut merupakan tanggung jawab Arifah pada feature branch.

Jangan memanggil endpoint MAGMA langsung dari browser.

## 12. Step 9 — Environment & Security Foundation

Buat `.env.example` dengan placeholder atau nilai lokal nonrahasia yang jelas.

Minimal mendukung:

- DATABASE_URL
- MAGMA_APP_ID
- MAGMA_SECRET_KEY
- TOKEN_ENCRYPTION_KEY
- JWT_SECRET
- DEFAULT_VOLCANO_CODE
- USE_MAGMA_MOCK
- CORS_ORIGINS
- Feature flags dan source modes sesuai kontrak.

Frontend hanya boleh menerima public backend base URL dan konfigurasi nonrahasia yang diperlukan.

Dilarang memasukkan secret ke `NEXT_PUBLIC_*`.

Pastikan `.gitignore` mencakup:

- File environment rahasia dan varian lokal.
- `.venv/`.
- Python cache.
- Node modules.
- Next.js build output.
- Local logs.
- Database dumps.
- Credential files.
- `_design_ref/`.
- File IDE atau OS yang tidak diperlukan.

Pastikan `.env.example` tetap dapat masuk version control.

Jika menemukan kredensial asli, jangan menampilkan, menyalin, mengunggah, atau mengirimkannya ke layanan eksternal. Laporkan risiko tanpa membocorkan nilai.

Gunakan fail-closed configuration: mode live belum boleh aktif apabila gate live belum terpenuhi.

## 13. Step 10 — Docker & Local Development

Siapkan Dockerfile backend dan Docker Compose untuk local development.

Minimal menyediakan:

- PostgreSQL.
- FastAPI backend.
- Volume PostgreSQL.
- Health check yang sesuai.
- Environment configuration.
- Startup dependency yang benar.

Frontend dapat dijalankan secara lokal melalui npm. Container frontend hanya ditambahkan jika diperlukan untuk reproducibility tanpa memperumit foundation.

Backend menggunakan satu worker sesuai rancangan awal.

Docker Compose harus menggunakan kredensial database lokal nonproduksi dan mock mode.

Jangan menggunakan kredensial MAGMA asli.

Jangan melakukan deployment ke Vercel, Render, atau layanan cloud lainnya.

Jangan menjalankan perintah destruktif seperti `docker compose down -v` terhadap volume yang sudah berisi data tanpa izin.

## 14. Step 11 — README.md

Buat README.md dalam Bahasa Indonesia yang ringkas, profesional, dan mudah digunakan anggota tim.

Minimal memuat:

1. Deskripsi singkat TernakSiaga.
2. Tujuan dan batasan aplikasi.
3. Technology stack.
4. Struktur repository.
5. Prasyarat instalasi.
6. Setup virtual environment.
7. Instalasi dependency backend.
8. Setup environment variable.
9. Setup PostgreSQL.
10. Menjalankan Alembic migration.
11. Menjalankan backend.
12. Menjalankan frontend.
13. Menggunakan Docker Compose.
14. Menjalankan tests.
15. Mock mode.
16. Pembagian tanggung jawab tim.
17. Link relatif ke PRD, API_CONTRACT, AGENTS, CONTRIBUTING dan COMPLIANCE_AND_LICENSES.

Gunakan contoh command yang benar-benar sesuai struktur repository.

Sertakan instruksi Windows PowerShell dan POSIX apabila diperlukan.

Jangan mengklaim fitur telah selesai apabila masih berupa skeleton.

## 15. Step 12 — CONTRIBUTING.md (MANDATORY)

Buat file `CONTRIBUTING.md` pada root repository dalam Bahasa Indonesia.

Dokumen ini ditujukan untuk seluruh developer TernakSiaga dan menjadi panduan kolaborasi tim.

Jangan hanya membuat template CONTRIBUTING.md generik. Sesuaikan seluruh isinya dengan workflow dan batasan project ini.

### 15.1. Getting Started

Jelaskan:

- Prasyarat kontribusi.
- Cara clone repository setelah remote tersedia.
- Cara mengikuti setup README.
- Kewajiban membaca PRD, API_CONTRACT, dan AGENTS.md.
- Penggunaan mock mode untuk local development.

### 15.2. Branching Strategy

Dokumentasikan:

| Branch | Fungsi |
|---|---|
| main | Release dan submission |
| dev | Integration branch |
| feat/project-foundation | Shared foundation |
| feat/backend-core | Backend Core |
| feat/engine-solver | Geospatial dan Solver |
| feat/inventory-ops | Inventory dan Plans |
| feat/frontend-ui | Frontend |

Setelah foundation disetujui dan masuk dev, seluruh anggota membuat feature branch dari baseline dev yang sama.

Berikan contoh command Git yang aman, seperti:

```bash
git clone <repository-url>
cd ternak-siaga
git fetch origin
git switch dev
git pull --ff-only origin dev
git switch -c feat/nama-fitur
```

Tandai command sebagai contoh untuk developer, bukan perintah yang harus dijalankan agent pada task Phase 0.

Dilarang direct push ke main atau dev. Integrasi dilakukan melalui pull request sesuai workflow yang disetujui.

### 15.3. File Ownership

Dokumentasikan pembagian peran:

- Nafis: Backend Core dan Shared Gatekeeper.
- Engine Lead: Geospatial Engine dan Solver.
- Echa: Inventory, Assessment, Plans, DevOps.
- Arifah: Frontend.

Rujuk detail kepemilikan file ke AGENTS.md agar tidak ada dua aturan ownership yang saling bertentangan.

Perubahan file lintas ownership membutuhkan persetujuan owner dan gatekeeper.

CONTRIBUTING.md termasuk shared gatekeeper file dan perubahan dilakukan melalui review terkoordinasi.

### 15.4. Commit Message Convention

Gunakan Conventional Commits.

Format:

```text
type(scope): short description
```

Contoh:

```text
feat(magma): add snapshot cache
feat(solver): implement capacity constraints
feat(frontend): add dashboard layout
fix(plans): reject stale assessment
test(solver): cover shelter capacity limits
docs(contributing): update branch workflow
chore(deps): pin backend dependencies
refactor(inventory): simplify validation
```

Jelaskan penggunaan:

- feat
- fix
- docs
- test
- refactor
- chore
- ci

Commit sebaiknya kecil, fokus pada satu perubahan, dan tidak mencampurkan pekerjaan anggota lain.

Gunakan contoh commit message berbahasa Inggris secara konsisten.

### 15.5. Pull Request Workflow

Dokumentasikan alur:

1. Pastikan branch berasal dari baseline dev yang benar.
2. Kerjakan fitur sesuai ownership.
3. Jalankan pengujian terkait.
4. Periksa git status dan git diff.
5. Pastikan tidak ada secret atau file di luar scope.
6. Commit perubahan pada feature branch.
7. Push feature branch.
8. Buat pull request menuju dev.
9. Minta review dari ketua dan anggota terdampak.
10. Perbaiki temuan review.
11. Merge setelah persetujuan dan pengujian.

AI coding agent tidak boleh melakukan tindakan Git tersebut secara otomatis tanpa otorisasi user.

### 15.6. Pull Request Template

Sertakan format deskripsi PR berikut di CONTRIBUTING.md:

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

Tidak perlu membuat konfigurasi GitHub tambahan atau otomatisasi CI kompleks hanya untuk menyediakan template ini.

### 15.7. Code Standards

Dokumentasikan standar:

- Python mengikuti PEP 8 dan Ruff.
- TypeScript dengan type safety yang sesuai.
- Gunakan nama fungsi dan variabel deskriptif.
- Pertahankan snake_case pada JSON API.
- Jangan hardcode secret.
- Jangan hardcode payload upstream yang belum tervalidasi.
- Hindari duplikasi logic dan abstraction berlebihan.
- Pure solver/geospatial engine tidak mengimpor ORM atau FastAPI.
- Gunakan shared DTO sesuai kontrak.
- Jangan mengubah test untuk menyembunyikan bug.

### 15.8. Contract Change Procedure

Setiap perubahan terhadap:

- Endpoint.
- HTTP method.
- Request/response.
- DTO.
- Enum.
- Error code.
- Authentication/authorization.
- Database schema.
- Shared dependency.

Harus diajukan kepada Nafis sebagai gatekeeper dan dikoordinasikan dengan owner terdampak.

Setelah disetujui, perubahan harus sinkron pada dokumen, implementation, DTO, TypeScript types, fixture, migration dan tests yang relevan.

Dilarang melakukan perubahan kontrak sepihak, termasuk penambahan field non-breaking.

### 15.9. Conflict Resolution

Jelaskan:

- Sinkronisasi rutin dari integration branch.
- Pull request kecil setiap milestone.
- Integrasi berkala, target setiap 4–6 jam jika memungkinkan.
- Jangan menimpa perubahan anggota lain.
- Konflik shared files diselesaikan bersama gatekeeper.
- Rebase hanya pada branch pribadi yang diizinkan.
- Jangan force-push branch bersama.
- Jangan menggunakan reset atau clean destruktif tanpa izin.

### 15.10. AI Coding Agent Policy

Setiap anggota yang menggunakan AI coding agent wajib:

- Memastikan agent membaca AGENTS.md.
- Memberikan scope pekerjaan yang jelas.
- Membatasi agent pada area ownership.
- Tidak memberikan secret atau restricted payload.
- Tidak membiarkan agent melakukan perubahan kontrak sepihak.
- Tidak membiarkan agent mengakses sistem PVMBG tanpa otorisasi yang sesuai.
- Melakukan human review terhadap kode yang dihasilkan.
- Mendokumentasikan penggunaan AI sesuai ketentuan lomba.
- Memeriksa laporan pengujian aktual.

AGENTS.md menjadi acuan detail aturan agent.

### 15.11. Competition Compliance

Tegaskan bahwa seluruh developer wajib mematuhi ketentuan MAGMA API Hackathon 2026, termasuk:

- Perlindungan kredensial.
- NDA.
- Penggunaan endpoint terdokumentasi.
- Batas autentikasi dan request.
- Larangan security testing terhadap PVMBG.
- Integritas informasi kebencanaan.
- Atribusi dan disclaimer.
- Lisensi dependency.
- Dokumentasi penggunaan AI.

Rujuk AGENTS.md dan dokumen resmi panitia sebagai sumber utama.

Jangan menambahkan aturan yang bertentangan dengan peraturan kompetisi.

### 15.12. Definition of Done for Contributors

Setiap kontribusi harus:

- Sesuai scope dan ownership.
- Mengikuti API_CONTRACT.
- Memiliki pengujian yang relevan.
- Tidak menurunkan keamanan.
- Tidak mengandung secret.
- Tidak melanggar ketentuan kompetisi.
- Memiliki dokumentasi apabila diperlukan.
- Siap direview melalui pull request.

CONTRIBUTING.md wajib selesai pada Phase 0 sebelum repository dibagikan.

## 16. Step 13 — Compliance & Licenses Documentation

Buat `docs/COMPLIANCE_AND_LICENSES.md`.

Minimal memuat:

- Daftar dependency yang benar-benar digunakan.
- Nama, versi, sumber, dan lisensi.
- Komponen atau aset pihak ketiga.
- Atribusi yang diperlukan.
- Alternatif open-source jika relevan.
- AI tools disclosure dan fungsi penggunaannya.
- Status dependency audit.
- Status secret scanning.
- Status pengujian keamanan.
- Unresolved upstream access gate.
- Checklist kepatuhan kompetisi.

Jangan mengarang lisensi, hasil audit, atau pengujian.

Gunakan PENDING, NOT RUN, atau NOT VERIFIED jika belum diperiksa.

Jangan membuat LICENSE untuk keseluruhan karya tim secara sepihak mengingat ketentuan pengalihan hak ekonomi karya kepada PVMBG.

## 17. Step 14 — Testing & Verification

Buat dan jalankan pengujian relevan dengan Phase 0.

### Backend

- FastAPI dapat diimpor dan dijalankan.
- GET /health sesuai kontrak.
- Environment configuration valid.
- Error envelope sesuai kontrak.
- Shared DTO dapat divalidasi.
- Mock fixtures valid.
- Unknown request fields ditolak pada DTO terkait.
- Mock mode tidak melakukan request MAGMA.
- P1 tidak aktif secara default.
- Tidak ada fake business logic success.

### Database

- PostgreSQL dapat terhubung.
- Initial Alembic migration berhasil dari database kosong khusus pengembangan/test.
- Schema dan constraint dasar sesuai rancangan.
- Jangan menggunakan SQLite sebagai bukti fitur khusus PostgreSQL bekerja.

### Frontend

- Dependency installation berhasil.
- Next.js build berhasil.
- TypeScript type checking berhasil.
- Typed DTO sesuai API_CONTRACT.
- Tidak ada credential MAGMA pada frontend.
- Halaman foundation dapat dijalankan.

### Documentation

- Path dan referensi dokumen konsisten.
- README sesuai command aktual.
- CONTRIBUTING selaras dengan AGENTS.
- Ownership dan Git workflow konsisten.
- Tidak ada kontrak API alternatif yang bertentangan.
- Tidak ada klaim fitur atau pengujian yang belum dilakukan.

### Verification Commands

Jalankan command yang sesuai environment:

```bash
python -m pytest -v
ruff check backend/
alembic upgrade head
npm run build
npx tsc --noEmit
docker compose config
docker compose build
```

Gunakan working directory dan virtual environment yang sesuai.

Jika terdapat keterbatasan Docker, Python, Node.js, database, atau koneksi dependency registry, laporkan sebagai BLOCKED atau NOT RUN.

Jangan mengklaim pengujian berhasil apabila belum dijalankan.

Jangan menghapus test atau melemahkan validasi agar memperoleh hasil PASS.

Full E2E dan business logic tests tetap menjadi pekerjaan fase berikutnya.

## 18. Competition Compliance — STRICT NON-NEGOTIABLE

Pada Phase 0:

- Dilarang melakukan request live ke MAGMA.
- Dilarang menggunakan App ID atau Secret Key asli.
- Dilarang menebak endpoint, method, payload, atau kuota upstream.
- Dilarang mencari endpoint yang tidak terdokumentasi.
- Dilarang melakukan scraping, scanning, fuzzing, penetration testing, brute force, load testing atau eksploitasi terhadap MAGMA/PVMBG.
- Dilarang menguji sistem peserta lain.
- Dilarang melewati rate limit dan autentikasi.
- Dilarang memalsukan informasi resmi kebencanaan.
- Dilarang membuat status gunung api atau poligon bahaya resmi dari asumsi sendiri.
- Dilarang memberikan klaim lokasi atau rute pasti aman.
- Dilarang membagikan credential dan data yang dibatasi NDA.
- Dilarang mengirim credential atau restricted payload ke AI tools.
- Dilarang menambahkan dependency dengan lisensi tidak jelas.
- Dilarang mengubah lisensi atau hak ekonomi karya tim secara sepihak.

Dokumentasi resmi MAGMA:

https://documenter.getpostman.com/view/8106830/2sBY4Mu1rW#intro

Detail upstream yang belum diketahui tetap menjadi unresolved gate, bukan diisi dengan asumsi.

Jangan melakukan pengujian jaringan terhadap server PVMBG dalam task ini.

Seluruh pengujian keamanan hanya menggunakan aplikasi tim, mock, atau database lokal yang diizinkan.

## 19. Scope Boundary — DO NOT IMPLEMENT

Jangan mengimplementasikan fitur berikut pada Phase 0:

- Live MAGMA authentication.
- Live MAGMA data fetching.
- Full token management business logic.
- Full Location Awareness integration.
- Full authentication dan authorization endpoints.
- Geospatial extractor lengkap.
- OR-Tools optimization algorithm lengkap.
- Inventory CRUD lengkap.
- Assessment confirmation logic lengkap.
- Approval dan revision management lengkap.
- Portal peternak lengkap.
- Dashboard final.
- Shelter Impact Verification.
- Export CSV.
- Production deployment.

Siapkan kontrak, models, schema, struktur folder dan interface yang diperlukan.

Implementasi aktual diserahkan kepada masing-masing pemilik feature branch.

## 20. Definition of Done — Phase 0

Phase 0 dianggap READY FOR TEAM REVIEW apabila:

- Final patch dokumen selesai atau blocker tersisa terdokumentasi.
- Struktur repository tersedia.
- Backend dapat dijalankan.
- GET /health sesuai kontrak.
- Frontend dapat dijalankan dan dibuild.
- PostgreSQL dapat terhubung.
- Initial Alembic migration tersedia dan berhasil diuji.
- Shared models, schemas, dan DTO tersedia.
- TypeScript types konsisten dengan kontrak.
- Mock fixtures valid.
- Default environment aman dan menggunakan mock.
- Docker Compose tersedia.
- Basic automated tests berhasil.
- README.md tersedia.
- CONTRIBUTING.md tersedia dan sesuai AGENTS.md.
- COMPLIANCE_AND_LICENSES.md tersedia.
- Tidak ada perubahan kontrak sepihak.
- Tidak ada request live MAGMA.
- Tidak ada secret di repository.
- Tidak ada implementasi fitur di luar scope foundation.
- Tidak ada commit, push, merge, atau deployment otomatis.

Jika ada persyaratan yang gagal atau belum diuji, jangan menyatakan seluruh Phase 0 selesai.

## 21. Mandatory Final Report

Setelah pekerjaan dilakukan, berikan laporan dalam Bahasa Indonesia.

### A. Executive Summary

Jelaskan hasil akhir Phase 0 dan kesiapan repository.

### B. Document Changes

Tampilkan perubahan PRD, API_CONTRACT, AGENTS, README, CONTRIBUTING dan dokumen kepatuhan beserta alasannya.

### C. Repository Structure

Tampilkan struktur repository yang benar-benar berhasil dibuat.

### D. Shared Foundation

Jelaskan backend, frontend, database, migration, DTO, fixture, environment dan Docker.

### E. Collaboration Readiness

Jelaskan:

- Branching strategy.
- Ownership.
- Shared gatekeeper files.
- Commit convention.
- Pull request workflow.
- Kesiapan CONTRIBUTING.md.
- Prosedur anggota tim memulai feature branch.

### F. Test Results

Buat tabel:

- Command.
- Status PASS / FAIL / NOT RUN / BLOCKED.
- Ringkasan hasil aktual.
- Kendala.

### G. Compliance Review

Jelaskan bagaimana aturan MAGMA, credential, mock mode, contract protection, ownership dan ketentuan lomba dipatuhi.

### H. Remaining Issues

Laporkan blocker, keputusan yang belum disetujui, dan fitur yang belum diimplementasikan.

### I. Git Status

Laporkan branch aktif, file baru/berubah, dan rekomendasi langkah Git selanjutnya.

Jangan melakukan commit atau push.

### J. Team Readiness

Berikan salah satu keputusan:

- READY FOR TEAM REVIEW
- CONDITIONAL READY
- NOT READY

Sertakan alasan berdasarkan implementasi dan hasil pengujian aktual.

Jangan mengklaim repository siap dibagikan jika masih ada blocker kritis.

## 22. Execution Instruction

Mulai dengan membaca ketiga dokumen dan memeriksa repository lokal.

Buat rencana implementasi singkat, kemudian langsung kerjakan seluruh pekerjaan Phase 0 yang tidak terblokir.

Jangan berhenti hanya dengan memberikan rekomendasi, contoh kode, atau rencana.

Lakukan perubahan nyata pada repository lokal, jalankan pengujian yang tersedia, dan berikan laporan akhir berdasarkan hasil aktual.

Prioritaskan:

1. Competition compliance.
2. Security.
3. Contract consistency.
4. Simplicity.
5. Reproducibility.
6. Team collaboration.
7. Emergency-First UX sebagai pedoman pengembangan berikutnya.

Jangan melakukan commit, push, merge, deployment atau request live MAGMA.

STOP setelah Phase 0 selesai dan laporan akhir diberikan. Tunggu instruksi ketua tim sebelum melanjutkan ke feature implementation.