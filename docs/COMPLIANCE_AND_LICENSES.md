# Kepatuhan dan Lisensi — Phase 0.1

Dokumen ini mencatat **hasil aktual** audit Phase 0.1. Versi di bawah adalah versi yang benar-benar terpasang pada environment lokal saat audit (`uv pip install -r backend/requirements.txt`, `npm ci`). Auditor: OpenCode AI agent atas instruksi Nafis; seluruh hasil wajib direview manusia sebelum submission.

## 1. Dependency backend

Sumber: PyPI/upstream project. Versi terpasang dan lisensi dari metadata paket.

| Komponen | Versi terpasang | Lisensi | Status |
|---|---|---|---|
| fastapi | 0.166.0 | MIT | TERINSTAL |
| uvicorn | 0.56.0 | BSD-3-Clause | TERINSTAL |
| pydantic | 2.14.4 | MIT | TERINSTAL |
| pydantic-settings | 2.16.4 | MIT | TERINSTAL |
| SQLAlchemy | 2.1.10 | MIT | TERINSTAL |
| alembic | 1.20.1 | MIT | TERINSTAL |
| psycopg[binary] | 3.3.10 | LGPL-3.0-only | TERINSTAL |
| httpx | 0.29.0 | BSD-3-Clause | TERINSTAL |
| ortools | 9.15.6755 | Apache-2.0 | TERINSTAL |
| shapely | 2.2.0 | BSD-3-Clause | TERINSTAL |
| cryptography | 46.0.7 | Apache-2.0 OR BSD-3-Clause | TERINSTAL — temuan audit, lihat §4 |
| PyJWT | 2.15.1 | MIT | TERINSTAL |
| pwdlib[argon2] | 0.4.2 | metadata tidak mendeklarasikan lisensi | TERINSTAL — perlu verifikasi manual |
| pytest | 9.2.0 | MIT | TERINSTAL (dev) |
| ruff | 0.17.6 | MIT | TERINSTAL (dev) |
| numpy (transitif ortools) | 2.5.5 | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 | TERINSTAL |
| pandas (transitif ortools) | 3.1.2 | BSD-3-Clause | TERINSTAL — lihat §5 |
| protobuf (transitif ortools) | 6.33.6 | 3-Clause BSD | TERINSTAL |
| starlette (transitif fastapi) | 1.10.0 | BSD-3-Clause | TERINSTAL |

`backend/requirements.txt` memakai rentang versi. Untuk reproducible build, lockfile Python belum dibuat; `pip-audit` dijalankan terhadap versi terpasang dan berkas requirements.

## 2. Dependency frontend

Sumber: npm registry. Versi mengikuti `frontend/package-lock.json` yang dihasilkan `npm install` dan diverifikasi ulang dengan `npm ci`.

| Komponen | Versi terpasang | Lisensi | Status |
|---|---|---|---|
| next | 15.5.29 | MIT | TERINSTAL |
| react | 19.3.1 | MIT | TERINSTAL |
| react-dom | 19.3.1 | MIT | TERINSTAL |
| leaflet | 1.9.4 | BSD-2-Clause | TERINSTAL |
| tailwindcss | 4.3.5 | MIT | TERINSTAL |
| @tailwindcss/postcss | 4.3.5 | MIT | TERINSTAL |
| typescript | 5.9.3 | Apache-2.0 | TERINSTAL (dev) |
| @types/node | 22.20.8 | MIT | TERINSTAL (dev) |
| @types/react | 19.3.3 | MIT | TERINSTAL (dev) |
| @types/react-dom | 19.3.0 | MIT | TERINSTAL (dev) |
| @types/leaflet | 1.9.23 | MIT | TERINSTAL (dev) |

Stack sesuai keputusan tim: Next.js App Router, TypeScript, Tailwind, Leaflet. shadcn/ui belum dipasang (rencana UI feature branch). Tidak ada secret pada variabel `NEXT_PUBLIC_*`; `frontend/.env.example` hanya berisi `NEXT_PUBLIC_API_BASE_URL`.

## 3. Database, aset dan alternatif vendor

| Komponen | Versi/sumber | Lisensi | Status |
|---|---|---|---|
| PostgreSQL (target CI/Compose) | image `postgres:16` | PostgreSQL License | Konfigurasi tervalidasi; build BLOCKED (Docker daemon tidak aktif) |
| PostgreSQL (uji migrasi lokal) | 17.10, binary lokal | PostgreSQL License | PASS pada cluster disposable terisolasi; DB existing tidak disentuh |
| OpenStreetMap tiles | belum dipakai | ODbL / kebijakan tile OSM | Atribusi wajib sebelum peta aktif |
| Aset gambar/dataset pihak ketiga | tidak ada | — | Fixture seluruhnya sintetis dan berlabel SIMULASI |

Alternatif OSS untuk hosting: Docker Compose + PostgreSQL standar. Vercel/Render hanya target deployment, bukan kewajiban dan belum dipakai.

## 4. Hasil audit dependency

| Pemeriksaan | Status | Hasil aktual |
|---|---|---|
| `pip-audit -r backend/requirements.txt` | **FAIL** | 7 entri (duplikat laporan) pada `cryptography==46.0.7`: PYSEC-2026-3552/3553/3554 dan GHSA-537c-gmf6-5ccf. Fix tersedia pada 48.0.1/49.0.0/50.0.0. Tidak di-upgrade otomatis: melebihi batas `>=44,<47` dan mencakup perubahan versi mayor yang perlu keputusan gatekeeper. |
| `npm audit --omit=dev` | **FAIL** | 2 vulnerabilities (1 high, 1 moderate): `postcss@8.4.31` bersarang di `next@15.5.29` (GHSA-qx2v-qp2m-jg93, GHSA-6g55-p6wh-862q, GHSA-fxqj-rqcc-2cmp, GHSA-r28c-9q8g-f849). `npm audit` menyarankan `next@16.5.1` (breaking). Tidak dijalankan `audit fix --force`; keputusan upgrade mayor diserahkan ke tim. |
| `npm ls postcss` | INFO | `@tailwindcss/postcss` memakai `postcss@8.5.34` (aman); hanya salinan bersarang Next yang vulnerable. |
| Perbaikan dependency otomatis | TIDAK DILAKUKAN | Sesuai larangan plan: tanpa `audit fix --force`, tanpa upgrade mayor, tanpa library baru. |

Rekomendasi (belum disetujui): koordinasikan upgrade `cryptography` ke versi tetap dan evaluasi `next@16`/override postcss dalam PR terpisah dengan pengujian ulang penuh. Jangan diterapkan sebelum keputusan ketua.

## 5. Catatan pandas

AGENTS.md menetapkan pandas tidak dipakai. Pemeriksaan metadata menunjukkan `ortools` **mensyaratkan** `pandas>=2.0.0` secara langsung pada versi 9.11.4210, 9.12.4544, 9.14.6206, dan 9.15.6755 (seluruh rentang `>=9.11,<10` yang diizinkan). Dengan demikian pandas hadir sebagai dependency transitif yang tidak dapat dihindari tanpa mengganti OR-Tools (di luar scope dan stack terkunci). Kode tim tidak mengimpor pandas. Temuan ini dilaporkan untuk dicatat sebagai pengecualian transitif, bukan pelanggaran penggunaan langsung.

## 6. Keamanan, secret dan kepatuhan kompetisi

| Pemeriksaan | Status | Keterangan |
|---|---|---|
| Secret scan file workspace (pola assignment secret non-kosong) | PASS | `.env.example` hanya placeholder; tidak ada App ID/Secret Key/token nyata di source, fixture, atau test. |
| Secret scan Git history | NOT RUN | Tidak dilakukan pushing/commit oleh agent; riwayat hanya dua commit baseline. Perlu dijalankan sebelum submission. |
| Mock mode default | PASS | `USE_MAGMA_MOCK=true`, `MAGMA_SOURCE_MODE=MOCK`, `INVENTORY_SOURCE_MODE=SIMULATION`, `plan_mode=SIMULATION`. |
| Live mode fail-closed | PASS | `Settings` menolak `use_magma_mock=False`, mode LIVE/HISTORICAL, `VERIFIED_FIELD`, P1, dan Location Awareness pada Phase 0.1. |
| `/health` tanpa MAGMA | PASS | Diuji dengan guard jaringan yang memblokir koneksi non-loopback; tidak ada outbound. |
| CORS | PASS | Allowlist `http://localhost:3000`; tidak ada wildcard. |
| Error envelope & header protokol | PASS | `VALIDATION_ERROR`/`RATE_LIMITED` sesuai kontrak; `Retry-After` dipertahankan; tanpa stack trace/secret. |
| Request live MAGMA | TIDAK DILAKUKAN | Sesuai aturan kompetisi; tidak ada kredensial, probing, scanning, fuzzing, atau security testing ke PVMBG/peserta lain. |
| NDA, dokumentasi upstream, kuota, kode gunung resmi | NOT VERIFIED | Gate live tetap tertutup; tidak ada tebakan endpoint/payload. |
| Penggunaan AI | TERCATAT | OpenCode AI agent untuk eksekusi stabilisasi Phase 0.1; semua perubahan masih memerlukan human review. Tidak ada LLM runtime pada aplikasi. |
| Lisensi karya keseluruhan | BELUM DIPUTUSKAN | Tidak dibuat LICENSE sepihak; mengikuti ketentuan pengalihan hak ke PVMBG. Hak pihak ketiga tetap berlaku. |
| Docker Compose config | PASS | `docker compose config --quiet` berhasil. |
| Docker Compose build | **BLOCKED** | Docker daemon tidak aktif pada environment ini (`npipe:////./pipe/dockerDesktopLinuxEngine` tidak tersedia). |
| GitHub Actions remote | NOT RUN | Tidak ada push; hasil lokal tidak diklaim sebagai hasil CI remote. |

## 7. Phase 0.2 — Supabase, lisensi, dan alat AI

| Item | Keterangan |
|---|---|
| Supabase | Penyedia **hosted PostgreSQL**, bukan aplikasi runtime. Tidak memakai Supabase Auth, Data API/REST, GraphQL, SDK, Edge Functions, atau Realtime. FastAPI tetap satu-satunya application API. |
| PostgreSQL lokal | Image `postgres:16` pada Compose/CI dan binary 17.10 untuk uji disposable; PostgreSQL License. Tetap jalur instalasi OSS untuk juri. |
| Lisensi tambahan | Tidak ada dependency baru pada Phase 0.2. `psycopg[binary]` (LGPL-3.0-only) sudah tercatat di §1. |
| Alembic | Satu-satunya migration system; `0001_foundation` tidak diubah. Migration tidak mengelola atau menghapus schema bawaan Supabase (`auth`, `storage`, `realtime`, `vault`, `extensions`). |
| OpenCode AI agent | Dipakai untuk development, review dokumen/kode, konfigurasi, dan regression test lokal pada Phase 0.1 dan 0.2. Tim bertanggung jawab penuh atas kode dan orisinalitas; bukan LLM runtime aplikasi. |
| Supabase MCP | Development tool read-only untuk inspeksi metadata, versi PostgreSQL, dan security advisors pada project tim. Tidak dipakai untuk DDL/DML, migrasi cloud, atau membaca data sensitif. Bukan pengganti verifikasi koneksi SQLAlchemy. |
| Konfigurasi MCP | Tersimpan di config global OpenCode pengguna (`~/.config/opencode/opencode.jsonc`), bukan di repository. OAuth ditangani pengguna; tidak ada API key/token Supabase di source, log, atau prompt. |
| Data terbatas | Tidak ada token MAGMA, password hash, credential, vault secret, atau payload NDA yang dibaca/ditulis melalui MCP. Data pengujian tetap sintetis dan berlabel SIMULASI. |
| Temuan keamanan | Temuan `cryptography` PYSEC-2026-3552/3553/3554 + GHSA-537c-gmf6-5ccf dan `postcss` bersarang di Next tetap **belum dimitigasi**; tidak dinyatakan selesai pada Phase 0.2. |
| Izin cloud | Perubahan permission Supabase/Data API dan eksekusi migration cloud hanya oleh Nafis setelah otorisasi eksplisit. |
| Hardening database (`0002_database_security`) | RLS diaktifkan pada 12 tabel aplikasi + `alembic_version`, tanpa `FORCE ROW LEVEL SECURITY` dan tanpa policy publik. Grant `anon`/`authenticated`/`service_role`/`PUBLIC` dicabut dari tabel dan sequence aplikasi. Role Supabase hanya disentuh bila ada; PostgreSQL lokal/CI tidak terpengaruh. Downgrade tidak memulihkan grant publik. |
| Data API | Wajib tetap dinonaktifkan atau diamankan. Tidak ada akses publik ke tabel aplikasi melalui PostgREST. |
| Role koneksi | `postgres.<PROJECT_REF>` adalah owner **sementara untuk development** dan bukan desain production. Dedicated least-privilege runtime role untuk backend dan pemisahan migration role/runtime role adalah **production release gate**. |
| Pencegahan regresi grant | Setiap migration baru yang menambah tabel wajib mengaktifkan RLS dan mencabut grant publik/role Supabase. Regression test memeriksa `0002_database_security` sebagai head, RLS aktif, tidak ada grant publik, owner tetap berakses, dan non-owner tidak berakses. |
| Advisor RLS | `RLS Enabled No Policy` INFO pada 13 tabel adalah kondisi yang disengaja untuk arsitektur backend-only; tidak dinonaktifkan atau disembunyikan. |
| Temuan dependency outstanding | `cryptography` PYSEC-2026-3552/3553/3554 + GHSA-537c-gmf6-5ccf dan `postcss` bersarang di Next belum dimitigasi; tidak dinyatakan selesai. |

## 8. Checklist sebelum submission

- [ ] Putuskan dan terapkan mitigasi `cryptography` / `postcss` di atas.
- [ ] Jalankan secret scan Git history tanpa mempublikasikan hasil sensitif.
- [ ] Verifikasi Docker Compose build pada environment dengan daemon aktif.
- [ ] Pastikan workflow GitHub Actions terbaru hijau setelah commit/push yang diotorisasi.
- [ ] Lengkapi NDA, dokumentasi resmi MAGMA, kuota, dan izin retensi/distribusi sebelum live.
- [ ] Review lisensi `pwdlib[argon2]` secara manual (metadata tidak mendeklarasikan).
- [ ] Ukur RAM dan E2E saat feature branch selesai.

## 9. MAGMA Open API V2 alignment

Dokumentasi resmi lokal `docs/MAGMA OPEN API V2.pdf` telah dibaca untuk Pre-Phase 1 dan diringkas di [MAGMA_INTEGRATION_SPEC.md](MAGMA_INTEGRATION_SPEC.md). Hanya endpoint yang terdokumentasi yang boleh digunakan. Hazard API memakai Bearer token; Geospatial API/WMS tidak memerlukan bearer. Credentials, token, query login, dan payload terbatas tetap server-side dan tidak boleh masuk source, log, fixture, screenshot, cloud storage, atau prompt AI tanpa izin NDA.

Status terbaru: endpoint, auth boundary, token subscription-period/`expired_at`, quota, pagination, Location Awareness, dan WMS adalah **DOCUMENTATION VERIFIED**. Payload aktual, exact VAR recommendation key, official pilot code, authorized layer, machine-readable geometry, dan NDA retention/distribution tetap **LIVE PAYLOAD VERIFIED: PENDING**. Catatan audit historis yang sebelumnya menyebut dokumentasi upstream belum diverifikasi tidak dihapus; status ini menjadi koreksi terbarunya. Controlled authorized smoke test dan operational LIVE enablement adalah dua gate berbeda.

Quota resmi `/api/v2` adalah 60 request/menit dan 5.000 request/hari per app ID, reset harian 00:00 UTC/07:00 WIB, dengan `Retry-After`; Location Awareness memiliki limit 60 request/detik per caller IP. Aplikasi tetap menggunakan guard login internal satu percobaan/jam termasuk gagal, cache-first, pacing, bounded concurrency, dan tanpa retry loop. Quota resmi tidak menghapus batas kompetisi atau kebutuhan otorisasi live.

Attribution live/historical wajib `MAGMA Indonesia, PVMBG` beserta waktu sumber bila tersedia, `fetched_at`, freshness, dan disclaimer non-resmi TernakSiaga. Mock wajib berlabel simulasi. Public API tidak otomatis berarti penyimpanan, retensi, redistribusi, atau cloud hosting data MAGMA diizinkan; NDA dan instruksi panitia tetap menjadi gate.
