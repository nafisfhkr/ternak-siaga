# TernakSiaga

TernakSiaga adalah fondasi DSS untuk perencanaan **alokasi agregat** logistik evakuasi sapi pada satu pilot. Aplikasi ini bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis. Keselamatan manusia didahulukan. Fase 0/0.1 menyediakan `/health`, model/DTO, migration eksplisit, fixture simulasi, dan shell frontend; endpoint bisnis belum aktif.

Rujukan integrasi upstream MAGMA ada di [`docs/MAGMA_INTEGRATION_SPEC.md`](docs/MAGMA_INTEGRATION_SPEC.md), berdasarkan PDF resmi lokal [`docs/MAGMA OPEN API V2.pdf`](docs/MAGMA%20OPEN%20API%20V2.pdf) dan [dokumentasi resmi Postman](https://documenter.getpostman.com/view/8106830/2sBY4Mu1rW#intro). Dokumen tersebut memisahkan API upstream dari kontrak internal FastAPI dan menandai field yang masih menunggu verifikasi payload live.

**Status Phase 0.2:** dukungan Supabase sebagai hosted PostgreSQL ditambahkan **tanpa** menghilangkan PostgreSQL lokal. Keduanya memakai satu codebase, satu engine SQLAlchemy, satu set model, satu riwayat Alembic, dan satu `DATABASE_URL` aktif per environment. Koneksi SQLAlchemy dan migration ke Supabase belum diverifikasi — menunggu eksekusi manual oleh Nafis (lihat checklist di bawah). Supabase MCP adalah alat development read-only, **bukan** dependency runtime.

## Stack dan struktur

- Backend: Python 3.11+, FastAPI, Pydantic, SQLAlchemy/Alembic, PostgreSQL 16/17 (lokal), Supabase hosted PostgreSQL (development/deployment). Dependency engine dan integrasi tersedia untuk fase berikutnya.
- Frontend: Next.js App Router, TypeScript, Tailwind CSS. shadcn/ui dan Leaflet dipakai saat UI fitur dibangun; peta kelak client-only dengan fallback tabel.
- `backend/app`: API, konfigurasi, model, DTO, placeholder router/service.
- `backend/alembic`: migration awal; `backend/fixtures`: data sintetis; `backend/tests`: tes foundation.
- `frontend/src`: shell dan typed API client; `docs`: PRD, kontrak, kepatuhan, dan laporan fase.

Supabase hanya menyediakan hosting PostgreSQL. Aplikasi **tidak** memakai Supabase Auth, Data API/REST, GraphQL, SDK, Edge Functions, atau Realtime sebagai runtime. FastAPI tetap satu-satunya application API.

## Keamanan database (Phase 0.2 hardening)

Revision `0002_database_security` mengaktifkan RLS pada 12 tabel aplikasi dan `alembic_version` tanpa `FORCE ROW LEVEL SECURITY` dan tanpa policy publik, lalu mencabut privilege `anon`, `authenticated`, `service_role`, dan `PUBLIC` pada tabel serta sequence aplikasi. Role Supabase hanya disentuh bila benar-benar ada, sehingga migration tetap berjalan pada PostgreSQL lokal/CI yang tidak memiliki role tersebut. Downgrade hanya menonaktifkan RLS dan **tidak** memulihkan grant publik — akses harus diberikan ulang secara eksplisit.

Ketentuan operasional:

- **Data API harus tetap dinonaktifkan** atau aksesnya tetap diamankan. Akses database langsung hanya lewat backend FastAPI.
- Koneksi `postgres.<PROJECT_REF>` yang dipakai sekarang adalah **owner sementara untuk development**. Role ini bypass RLS karena ownership, bukan karena policy publik.
- **Production release gate:** buat dedicated least-privilege runtime role untuk backend (CRUD hanya pada 12 tabel aplikasi + USAGE sequence) dan pisahkan dari role migration/admin. Migration role dan runtime role wajib dipisah sebelum production.
- Setiap migration baru yang membuat tabel harus segera mencabut grant publik/role Supabase dan mengaktifkan RLS; jangan mengandalkan default Supabase.
- Advisor `RLS Enabled No Policy` pada 13 tabel adalah kondisi yang **disengaja** untuk desain backend-only: tidak ada akses publik, owner backend tetap berfungsi. Jangan menonaktifkan advisor untuk menyembunyikannya.

Temuan dependency `cryptography` dan `postcss` dari Phase 0.1 masih **outstanding** dan belum dimitigasi.

## Mode MAGMA untuk deployment

Backend sudah mendukung `LIVE`; tidak perlu migrasi kode untuk mengganti mode ketika deploy. Gunakan `.env.example` sebagai dokumentasi nama variabel. Di hosting, masukkan konfigurasi dan secret melalui environment-variable manager platform—jangan unggah file `.env`.

`MAGMA_SOURCE_MODE=LIVE` harus dipasangkan dengan `USE_MAGMA_MOCK=false`, kredensial resmi, token-encryption key, dan pacing minimal 3 detik. LIVE hanya boleh digunakan setelah NDA/akses resmi, mapping payload, retensi data, dan controlled smoke test disetujui Nafis. `INVENTORY_SOURCE_MODE` adalah mode terpisah: gunakan `VERIFIED_FIELD` hanya setelah inventaris nyata diverifikasi. Perubahan mode dilakukan lewat konfigurasi deployment, bukan perubahan kode atau migrasi database.

## Prasyarat

- Python 3.11+, Node.js 20+, npm.
- **Opsi A:** akun Supabase dan akses ke project tim (credential dimasukkan manual oleh Nafis).
- **Opsi B:** Docker Compose **atau** PostgreSQL 16/17 native.

Jangan menggunakan kredensial MAGMA asli pada Phase 0; lokal/CI wajib mode MOCK.

---

## Opsi A — Supabase PostgreSQL

Direkomendasikan untuk development tim dan deployment online.

1. **Buat/akses project Supabase** milik tim. Jangan memakai project atau kredensial pihak lain.
2. Buka menu **Connect** pada dashboard project.
3. Pilih **Session pooler** (port `5432`). Direct connection hanya bila jaringan mendukung IPv6; untuk Render dan development tim, prioritaskan session pooler.
4. Salin connection string. Ganti driver menjadi `postgresql+psycopg`.
5. Tambahkan `?sslmode=require` sebagai minimum enkripsi transport. Untuk verifikasi identitas server yang lebih kuat, gunakan `sslmode=verify-full` dengan CA certificate. Jangan memaksakan SSL pada PostgreSQL lokal yang tidak dikonfigurasi TLS.
6. Perhatikan URL encoding password: `@` → `%40`, `:` → `%3A`, `/` → `%2F`, `#` → `%23`, `?` → `%3F`, `&` → `%26`, spasi → `%20`. Password alfanumerik lebih aman untuk development.
7. Salin `.env.example` menjadi `.env` di root repo dan isi **satu** `DATABASE_URL` Supabase. Backend membaca file root ini meski dijalankan dari folder `backend`. Jangan pernah commit `.env`.

   ```powershell
   Copy-Item .env.example .env
   # lalu edit .env di root dengan editor teks
   ```

   ```sh
   cp .env.example .env
   ```

8. **Nonaktifkan Supabase Data API** bila tidak dipakai, atau pastikan tabel aplikasi tidak dapat diakses oleh role `anon`/`authenticated` melalui public API. Perubahan permission cloud hanya oleh Nafis.
9. Jalankan migrasi (hanya setelah `DATABASE_URL` mengarah ke project development yang benar):

   ```powershell
   Set-Location backend
   .venv\Scripts\python.exe -m pip install -r requirements.txt
   alembic upgrade head
   alembic current
   ```

   ```sh
   cd backend
   .venv/bin/python -m pip install -r requirements.txt
   alembic upgrade head
   alembic current
   ```

10. Verifikasi koneksi dan schema: `alembic current` harus `0001_foundation`. Cek keberadaan 12 tabel aplikasi hanya melalui metadata (`information_schema`), bukan dengan membaca data sensitif. Koneksi MCP yang berhasil **tidak** membuktikan koneksi SQLAlchemy berhasil; keduanya diverifikasi terpisah.
11. Jalankan backend: `uvicorn app.main:app --reload` lalu buka `http://localhost:8000/health`. `/health` hanya liveness — tidak melakukan request MAGMA maupun koneksi cloud.
12. Jalankan frontend di terminal lain:

    ```powershell
    Set-Location frontend
    npm ci
    .\node_modules\.bin\next dev
    ```

    ```sh
    cd frontend
    npm ci
    npm run dev
    ```

Tidak ada silent fallback dari Supabase ke PostgreSQL lokal. Jika koneksi Supabase gagal, perbaiki `DATABASE_URL`/jaringan; jangan mengganti ke database lain tanpa keputusan eksplisit.

---

## Opsi B — PostgreSQL lokal

Direkomendasikan untuk juri, pengujian terisolasi, dan instalasi mandiri. **Juri tidak perlu akun Supabase, Render, Vercel, OpenCode, MCP, atau kredensial MAGMA.**

1. Prasyarat: Docker Compose **atau** PostgreSQL 16/17 native.

   ```powershell
   docker compose up -d db
   ```

   ```sh
   docker compose up -d db
   ```

2. `.env.example` sudah memuat `DATABASE_URL` lokal yang aktif. Salin ke `.env` di root repo:

   ```powershell
   Copy-Item .env.example .env
   ```

   ```sh
   cp .env.example .env
   ```

   Backend yang dijalankan **langsung** di komputer memakai `localhost:5432`. Backend di dalam Docker Compose memakai hostname `db:5432` (sudah diatur di `docker-compose.yml`). Keduanya memakai database yang sama, bukan dua engine berbeda.

3. Buat virtual environment dan instal dependency:

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r backend\requirements.txt
   ```

   ```sh
   python3 -m venv .venv
   . .venv/bin/activate
   python -m pip install -r backend/requirements.txt
   ```

4. Jalankan migrasi:

   ```powershell
   Set-Location backend
   alembic upgrade head
   alembic current
   uvicorn app.main:app --reload
   ```

   ```sh
   cd backend
   alembic upgrade head
   alembic current
   uvicorn app.main:app --reload
   ```

5. Frontend (terminal lain):

   ```powershell
   Set-Location frontend
   npm ci
   npm run dev
   ```

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

6. Pengujian:

   ```sh
   cd backend
   python -m ruff check .
   python -m pytest -v
   ```

   Tes database hanya berjalan bila `TEST_DATABASE_URL` di-set ke PostgreSQL **test terisolasi**; tanpa itu tes ditandai **BLOCKED** (skipped dengan alasan), bukan lulus. Jangan mengarahkan tes ke database development Supabase.

7. Seluruh stack lewat Compose:

   ```sh
   docker compose up --build -d
   docker compose exec backend alembic upgrade head
   ```

   Build memerlukan Docker daemon aktif; bila tidak tersedia, laporkan BLOCKED.

---

## Verifikasi

Dari root (sesuaikan path virtual environment):

```sh
cd backend
python -m ruff check .
python -m pytest -v
alembic upgrade head
alembic current
cd ../frontend
npm ci
npm run typecheck
npm run build
cd ..
docker compose config
```

`npm ci` memakai `frontend/package-lock.json` yang sudah direview; gunakan `npm install` hanya saat memperbarui dependency secara sengaja. Tidak ada secret pada `NEXT_PUBLIC_*`.

GitHub Actions pada [.github/workflows/ci.yml](.github/workflows/ci.yml) menjalankan Ruff, migrasi PostgreSQL 16, pytest (termasuk tes DB terisolasi lewat `TEST_DATABASE_URL`), typecheck, dan build. CI **tidak** memakai akun/credential Supabase, tidak mengakses database cloud, dan tidak menghubungi MAGMA. Status workflow remote belum diverifikasi bila tidak ada push yang diizinkan.

## Kolaborasi

Workflow target yang **menunggu persetujuan tim**: `main` release, `dev` integrasi, `feat/project-foundation` foundation, lalu `feat/backend-core`, `feat/engine-solver`, `feat/inventory-ops`, `feat/frontend-ui`. Untuk Phase 0.2, branch lokal `feat/supabase-integration` dipakai untuk integrasi database sesuai instruksi ketua; ini bukan perubahan workflow permanen. Detail ownership dan prosedur PR ada di [AGENTS.md](AGENTS.md) dan [CONTRIBUTING.md](CONTRIBUTING.md).

Perubahan file milik Echa (`README.md`, `docs/COMPLIANCE_AND_LICENSES.md`) dan shared files dilakukan dalam scope Phase 0.2 atas instruksi ketua dan perlu review owner saat integrasi.
