# TernakSiaga

TernakSiaga adalah fondasi DSS untuk perencanaan **alokasi agregat** logistik evakuasi sapi pada satu pilot. Aplikasi ini bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis. Keselamatan manusia didahulukan. Phase 0 baru menyediakan `/health`, model/DTO, migration, fixture simulasi, dan halaman frontend awal; endpoint bisnis belum aktif.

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
npm install
cp .env.example .env.local
npm run dev
```

Pada PowerShell, ganti `cp` dengan `Copy-Item`. Buka `http://localhost:3000`. Frontend hanya memakai public base URL backend; tidak ada secret pada `NEXT_PUBLIC_*`.

`package-lock.json` belum dapat dibuat pada environment Phase 0 ini karena npm tidak dapat dijalankan. Jalankan `npm install`, review dependency/lisensi, lalu sertakan lockfile sebelum fondasi dipakai sebagai baseline fitur. Setelah lockfile tersedia, gunakan `npm ci` pada instalasi berikutnya.

## Verifikasi

```sh
cd backend
python -m pytest -v
ruff check .
alembic current
cd ../frontend
npm run build
npx tsc --noEmit
```

Dari root: `docker compose config` dan `docker compose build`. Tes lokal wajib mock (`USE_MAGMA_MOCK=true`) dan tidak menghubungi MAGMA. Lihat [AGENTS.md](AGENTS.md), [PRD](docs/PRD.md), [API_CONTRACT](docs/API_CONTRACT.md), [CONTRIBUTING](CONTRIBUTING.md), serta [kepatuhan dan lisensi](docs/COMPLIANCE_AND_LICENSES.md).

GitHub Actions pada [.github/workflows/ci.yml](.github/workflows/ci.yml) menjalankan Ruff, migration PostgreSQL 16, pytest, typecheck, dan build pada PR serta push ke `main`/`dev`. CI memakai mode MOCK tanpa credential MAGMA. Job frontend menggunakan `npm ci`, sehingga `frontend/package-lock.json` harus dibuat dan direview sebelum CI dapat lulus. Template deskripsi PR ada di [.github/pull_request_template.md](.github/pull_request_template.md).

## Kolaborasi

Workflow target yang **menunggu persetujuan tim**: `main` untuk release, `dev` untuk integrasi, `feat/project-foundation` untuk foundation, lalu `feat/backend-core` (Backend Core dan shared gatekeeper), `feat/engine-solver` (geospatial engine dan solver), `feat/inventory-ops` (inventory, assessment, plans, dan DevOps), serta `feat/frontend-ui` (frontend dan UI/UX). Setelah foundation disetujui dan masuk `dev`, anggota membuat branch dari baseline `dev` yang sama. Detail ownership dan prosedur PR ada di CONTRIBUTING/AGENTS.
