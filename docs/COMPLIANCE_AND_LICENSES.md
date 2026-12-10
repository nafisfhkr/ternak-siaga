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

## 7. Checklist sebelum submission

- [ ] Putuskan dan terapkan mitigasi `cryptography` / `postcss` di atas.
- [ ] Jalankan secret scan Git history tanpa mempublikasikan hasil sensitif.
- [ ] Verifikasi Docker Compose build pada environment dengan daemon aktif.
- [ ] Pastikan workflow GitHub Actions terbaru hijau setelah commit/push yang diotorisasi.
- [ ] Lengkapi NDA, dokumentasi resmi MAGMA, kuota, dan izin retensi/distribusi sebelum live.
- [ ] Review lisensi `pwdlib[argon2]` secara manual (metadata tidak mendeklarasikan).
- [ ] Ukur RAM dan E2E saat feature branch selesai.
