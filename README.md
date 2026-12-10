# TernakSiaga

TernakSiaga adalah fondasi DSS untuk perencanaan **alokasi agregat** logistik evakuasi sapi pada satu pilot. Aplikasi ini bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis. Keselamatan manusia didahulukan. Phase 0/0.1 baru menyediakan `/health`, model/DTO, migration eksplisit, fixture simulasi, dan halaman frontend awal; endpoint bisnis belum aktif.

**Status Phase 0.1:** stabilisasi foundation (Ruff, lockfile frontend, migration eksplisit, konsistensi DTO, tes otomatis, CI). Perbaikan dilakukan pada branch lokal `feat/foundation-stabilization`; belum ada commit/push otomatis. Supabase menjadi target Phase 0.2 dan **belum** diintegrasikan pada fase ini.

## Stack dan struktur

- Backend: Python 3.11+, FastAPI, Pydantic, SQLAlchemy/Alembic, PostgreSQL 16. Dependency engine dan integrasi tersedia untuk fase berikutnya.
- Frontend: Next.js App Router, TypeScript, Tailwind CSS. shadcn/ui dan Leaflet dipakai saat UI fitur dibangun; peta kelak client-only dengan fallback tabel.
- `backend/app`: API, konfigurasi, model, DTO, placeholder router/service.
- `backend/alembic`: migration awal; `backend/fixtures`: data sintetis; `backend/tests`: tes foundation.
- `frontend/src`: shell dan typed API client; `docs`: PRD, kontrak, dan kepatuhan.

## Prasyarat dan setup lokal

Siapkan Python 3.11+, Node.js 20+, npm, dan Docker Compose atau PostgreSQL 16 lokal. Jangan menggunakan kredensial MAGMA asli pada Phase 0.

PowerShell dari root:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
Copy-Item .env.example backend\.env
docker compose up -d db
Set-Location backend
alembic upgrade head
uvicorn app.main:app --reload
```

POSIX dari root:

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example backend/.env
docker compose up -d db
cd backend
alembic upgrade head
uvicorn app.main:app --reload
```

`backend/.env` memakai `localhost:5432`. Backend hidup di `http://localhost:8000/health`; `/health` hanya liveness, bukan bukti DB atau MAGMA sehat. Bila menjalankan seluruh backend via Compose, gunakan `docker compose up --build -d` lalu `docker compose exec backend alembic upgrade head`.

Frontend (terminal lain dari root):

```sh
cd frontend
npm ci
cp .env.example .env.local
npm run dev
```

`npm ci` memakai `frontend/package-lock.json` yang sudah dibuat dan direview; gunakan `npm install` hanya saat memperbarui dependency secara sengaja. Pada PowerShell, ganti `cp` dengan `Copy-Item`. Buka `http://localhost:3000`. Frontend hanya memakai public base URL backend; tidak ada secret pada `NEXT_PUBLIC_*`.

## Verifikasi

```sh
cd backend
python -m pytest -v
python -m ruff check .
alembic upgrade head
alembic current
cd ../frontend
npm ci
npm run typecheck
npm run build
```

Tes database berjalan hanya bila `TEST_DATABASE_URL` disetel ke PostgreSQL test yang terisolasi (lihat `backend/tests/test_database.py`); tanpa itu tes database ditandai **BLOCKED**, bukan lulus. Migration hanya dijalankan pada database lokal/test. Dari root: `docker compose config` dan `docker compose build` (membutuhkan Docker daemon aktif). Tes lokal wajib mock (`USE_MAGMA_MOCK=true`) dan tidak menghubungi MAGMA. Lihat [AGENTS.md](AGENTS.md), [PRD](docs/PRD.md), [API_CONTRACT](docs/API_CONTRACT.md), [CONTRIBUTING](CONTRIBUTING.md), serta [kepatuhan dan lisensi](docs/COMPLIANCE_AND_LICENSES.md).

GitHub Actions pada [.github/workflows/ci.yml](.github/workflows/ci.yml) menjalankan Ruff, migration PostgreSQL 16, pytest (termasuk tes DB melalui `TEST_DATABASE_URL`), typecheck, dan build pada PR serta push ke `main`/`dev`. CI memakai mode MOCK tanpa credential MAGMA, tidak mengakses Supabase maupun API MAGMA. Job frontend menggunakan `npm ci` dengan lockfile yang sudah disertakan. Status workflow remote belum diverifikasi pada Phase 0.1 karena tidak ada push; bukti lokal tercatat di [laporan Phase 0.1](docs/implementasi%20plan/phase0.1.md). Template deskripsi PR ada di [.github/pull_request_template.md](.github/pull_request_template.md).

## Kolaborasi

Workflow target yang **menunggu persetujuan tim**: `main` untuk release, `dev` untuk integrasi, `feat/project-foundation` untuk foundation, lalu `feat/backend-core` (Backend Core dan shared gatekeeper), `feat/engine-solver` (geospatial engine dan solver), `feat/inventory-ops` (inventory, assessment, plans, dan DevOps), serta `feat/frontend-ui` (frontend dan UI/UX). Untuk Phase 0.1, branch lokal sementara `feat/foundation-stabilization` dipakai untuk perbaikan foundation sesuai otorisasi ketua; ini bukan perubahan workflow permanen. Setelah foundation disetujui dan masuk `dev`, anggota membuat branch dari baseline `dev` yang sama. Detail ownership dan prosedur PR ada di CONTRIBUTING/AGENTS.
