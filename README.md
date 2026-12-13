# TernakSiaga

TernakSiaga adalah aplikasi pendukung keputusan untuk **alokasi agregat** logistik evakuasi sapi pada satu pilot. Petugas dapat melihat aktivitas gunung api, mengelola inventaris, memverifikasi bukti, menghitung rencana, dan memberi persetujuan. Portal peternak tersedia jika diaktifkan pada backend.

**TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis. Keselamatan manusia selalu didahulukan.** Rencana berlabel `SIMULATION` bukan arahan lapangan.

## Kondisi proyek

- Backend FastAPI memiliki autentikasi staff, cache dan refresh MAGMA, inventaris, assessment, solver, rencana, dan portal peternak kondisional. Frontend Next.js memiliki dashboard, inventaris, verifikasi, rencana, dan portal peternak.
- Deployment yang diperiksa pada 13 Desember 2026: [frontend Vercel](https://ternak-siaga.vercel.app/), [backend Railway](https://ternak-siaga-production.up.railway.app/health), dan PostgreSQL Supabase. Endpoint `/health` Railway mengembalikan `status: ok`, `magma_source_mode: LIVE`, `inventory_source_mode: SIMULATION`, dan `plan_mode: SIMULATION`. Liveness ini tidak membuktikan koneksi database atau MAGMA.
- Preflight CORS Railway telah menerima origin `https://ternak-siaga.vercel.app`. Frontend tetap memerlukan `NEXT_PUBLIC_API_BASE_URL` yang benar pada build Vercel.
- `GET /api/magma/latest` membaca snapshot yang tersimpan. `POST /api/magma/refresh` melakukan refresh upstream secara terproteksi. Snapshot menjadi `STALE` setelah 300 detik menurut konfigurasi default; ini adalah umur cache aplikasi, bukan perubahan status resmi gunung api.
- Adapter LIVE saat ini mengisi `recommendation_text: null` karena field rekomendasi pada payload upstream belum terverifikasi. UI menampilkan teks pengganti ketika field kosong. Teks pengganti itu bukan rekomendasi PVMBG.

Status kode lokal dan deployment dapat berbeda. README ini tidak mengklaim seluruh alur live atau rencana operasional sudah teruji end-to-end.

## Arsitektur dan stack

| Bagian | Teknologi | Peran |
|---|---|---|
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS, Leaflet | Antarmuka dan API client |
| Backend | Python 3.11+, FastAPI, Pydantic, SQLAlchemy, Alembic | API internal, autentikasi, cache, assessment, rencana |
| Engine | OR-Tools, Shapely | Alokasi agregat dan pengolahan bukti geospasial |
| Database | PostgreSQL 16 pada Compose/CI; Supabase PostgreSQL pada deployment | Penyimpanan melalui satu `DATABASE_URL` aktif |
| Hosting saat ini | Vercel, Railway, Supabase | Frontend, backend, database |

FastAPI adalah satu-satunya application API. Aplikasi tidak memakai Supabase Auth, Data API, SDK, Edge Functions, atau Realtime sebagai runtime. PostgreSQL lokal melalui Docker Compose tetap didukung untuk instalasi mandiri. Riwayat Alembic saat ini berakhir pada `0003_raw_magma_responses`.

## Menjalankan secara lokal

Pengembangan dan CI memakai data MAGMA sintetis: `USE_MAGMA_MOCK=true`, `MAGMA_SOURCE_MODE=MOCK`, dan `INVENTORY_SOURCE_MODE=SIMULATION`. Jangan memakai kredensial MAGMA live untuk tes lokal.

Prasyarat: Python 3.11+, Node.js 20+, npm, serta Docker Compose atau PostgreSQL lokal. Salin `.env.example` ke `.env` di root proyek. Jangan commit `.env`.

```powershell
Copy-Item .env.example .env
docker compose up -d db
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Set-Location backend
..\.venv\Scripts\alembic.exe upgrade head
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Pada macOS/Linux gunakan `.venv/bin/python` dan `.venv/bin/alembic`. Jalankan frontend di terminal kedua:

```sh
cd frontend
npm ci
npm run dev
```

Frontend lokal memakai `http://localhost:8000` bila `NEXT_PUBLIC_API_BASE_URL` tidak diatur. `/health` hanya menguji liveness backend.

Jika memakai Supabase untuk development, isi satu `DATABASE_URL` dengan URL PostgreSQL ber-driver `postgresql+psycopg`, misalnya session pooler dengan `sslmode=require`. Pastikan URL mengarah ke database yang benar sebelum menjalankan migrasi. Jangan menyalin password atau connection string asli ke source, log, atau chat.

### Docker Compose dan data simulasi

`docker-compose.yml` menjalankan PostgreSQL 16 dan backend dalam mode MOCK. Frontend dijalankan terpisah.

```sh
docker compose up --build -d
docker compose exec backend alembic upgrade head
```

Seeder `backend/app/seed.py` hanya menerima mode `MOCK` + `SIMULATION`. Seeder tidak boleh dijalankan pada deployment LIVE. Akun staff seed membutuhkan `SEED_OPERATOR_PASSWORD` dan `SEED_COORDINATOR_PASSWORD` yang diisi sendiri pada lingkungan lokal.

## Konfigurasi deployment

### Backend Railway

Backend dijalankan dari `backend/Dockerfile` sebagai satu worker FastAPI. Simpan nilai di **Variables** Railway, bukan di Git:

| Variabel | Aturan |
|---|---|
| `DATABASE_URL` | PostgreSQL Supabase dengan driver `postgresql+psycopg`; rahasia server |
| `JWT_SECRET` | Rahasia JWT internal |
| `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, `TOKEN_ENCRYPTION_KEY` | Rahasia server untuk mode LIVE |
| `MAGMA_SOURCE_MODE`, `USE_MAGMA_MOCK` | `LIVE` dan `false` hanya ketika gate akses resmi terpenuhi |
| `INVENTORY_SOURCE_MODE` | `SIMULATION` sampai inventaris lapangan terverifikasi |
| `DEFAULT_VOLCANO_CODE` | Kode pilot terverifikasi; deployment saat pemeriksaan memakai `RAU` |
| `CORS_ORIGINS` | JSON array origin frontend, misalnya `["https://ternak-siaga.vercel.app"]` |
| `ENABLE_PETERNAK_PORTAL`, `ENABLE_LOCATION_AWARENESS` | Aktifkan hanya bila kontrol fitur dan sumber data siap |

Simpan perubahan Variables dan pastikan deployment terbaru sukses. Jangan taruh secret pada `NEXT_PUBLIC_*`, screenshot, issue, fixture, atau prompt agent. Konfigurasi LIVE membutuhkan pacing MAGMA minimal tiga detik. Akses MAGMA live hanya melalui gate yang berlaku.

### Frontend Vercel

Set `NEXT_PUBLIC_API_BASE_URL=https://ternak-siaga-production.up.railway.app` dan `NEXT_PUBLIC_USE_MOCK_API=false` pada environment Vercel yang digunakan. Nilai `NEXT_PUBLIC_*` masuk ke bundle saat **build**; perubahan memerlukan redeploy frontend. URL API publik boleh berada pada frontend, sedangkan kredensial MAGMA, JWT secret, dan URL database tidak boleh.

Jika domain Vercel berubah atau preview deployment digunakan, tambahkan origin tepatnya ke `CORS_ORIGINS` Railway. CORS memakai daftar eksplisit tanpa wildcard.

## Pengujian

Jalankan tes backend dari `backend/` dalam mode MOCK. Tes database memerlukan `TEST_DATABASE_URL` ke PostgreSQL tes yang terisolasi; tanpa itu tes tersebut dilewati. Jangan mengarahkannya ke database Supabase development atau production.

```sh
cd backend
python -m ruff check .
python -m pytest -v
```

```sh
cd frontend
npm ci
npm run typecheck
npm run build
```

[GitHub Actions](.github/workflows/ci.yml) menjalankan lint, migrasi dan tes backend pada PostgreSQL 16, serta typecheck dan build frontend. CI memakai mode MOCK dan tidak menghubungi MAGMA.

## Keamanan dan keterbatasan

- Mode `LIVE` bersama inventaris `SIMULATION` tetap menghasilkan `plan_mode: SIMULATION`, bukan rencana operasional.
- Data aktivitas `STALE` tidak boleh ditampilkan sebagai kondisi terkini atau dipakai untuk persetujuan yang membutuhkan bukti segar. Tombol refresh dashboard memanggil endpoint terproteksi dengan cooldown; membuka halaman tidak memanggil upstream.
- Field rekomendasi asli, geometri resmi, dan beberapa metadata payload live masih menunggu verifikasi sesuai [spesifikasi integrasi MAGMA](docs/MAGMA_INTEGRATION_SPEC.md). Jangan membuat rekomendasi atau zona bahaya sendiri.
- [Catatan kepatuhan dan lisensi](docs/COMPLIANCE_AND_LICENSES.md) merekam audit fase sebelumnya. Temuan keamanan dan gate database di sana perlu ditinjau ulang sebelum menyatakan kesiapan produksi penuh.

## Dokumentasi dan penggunaan AI

[PRD](docs/PRD.md) menjelaskan scope, [kontrak API](docs/API_CONTRACT.md) menjelaskan DTO internal, dan [AGENTS.md](AGENTS.md) serta [CONTRIBUTING.md](CONTRIBUTING.md) menjelaskan kontribusi proyek.

Pengembangan proyek dibantu AI agent **Codex, OpenCode, Antigravity, dan Clean** untuk analisis, implementasi, debugging, dan dokumentasi. Hasil kerja agent ditinjau dan menjadi tanggung jawab tim. Tidak ada LLM yang dijalankan sebagai bagian dari runtime aplikasi.
'
