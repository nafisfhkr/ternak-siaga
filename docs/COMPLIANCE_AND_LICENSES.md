# Kepatuhan dan Lisensi — Phase 0

Dokumen ini mencatat status faktual fondasi. Validasi lisensi, versi terpasang, dan audit lengkap **PENDING** sampai instalasi dan pemeriksaan selesai. Belum ada lisensi untuk keseluruhan karya tim yang diputuskan.

| Komponen | Versi yang diminta | Sumber | Lisensi | Status |
|---|---|---|---|---|
| Python packages | Rentang di `backend/requirements.txt` | PyPI / upstream project | NOT VERIFIED | Instalasi BLOCKED: koneksi PyPI ditolak |
| Next.js, React, Tailwind, Leaflet, TypeScript | Rentang di `frontend/package.json` | npm / upstream project | NOT VERIFIED | Lock/audit BLOCKED: Node/npm tidak dapat diakses |
| PostgreSQL | 16 | PostgreSQL official image | NOT VERIFIED | Local test PENDING |
| shadcn/ui | Belum diinstal pada Phase 0 | Upstream project | NOT VERIFIED | UI komponen fase berikutnya |
| OpenStreetMap tiles | Belum digunakan | OpenStreetMap | NOT VERIFIED | Atribusi/policy wajib sebelum peta aktif |

Tidak ada aset gambar, dataset pihak ketiga, atau payload resmi MAGMA dalam fixture Phase 0. Fixture adalah sintetis dan berlabel `SIMULASI — bukan data resmi MAGMA`. Alternatif OSS untuk vendor hosting adalah Docker Compose + PostgreSQL standar; Vercel/Render hanya target deployment. AI coding assistant dipakai untuk dokumentasi dan scaffolding Phase 0; semua output perlu human review. Runtime tidak memakai LLM.

| Pemeriksaan | Status |
|---|---|
| `pip-audit` | NOT RUN |
| `npm audit --omit=dev` | NOT RUN |
| Secret scan sederhana pada file workspace | PASS: tidak ada assignment secret nonkosong pada pola yang diperiksa; bukan audit komprehensif |
| Secret scan Git history | NOT RUN: branch belum memiliki commit |
| Security tests aplikasi lokal/mock | Basic foundation tests BLOCKED oleh dependency; audit lanjutan NOT RUN |
| Sintaks Python dan fixture JSON | PASS: `compileall` dan parser JSON lokal |
| Docker Compose config | PASS; build BLOCKED oleh Docker/Buildx pada environment ini |
| GitHub Actions CI backend/frontend | Workflow tersedia; hasil run pertama menunggu push. Frontend memerlukan `package-lock.json` untuk lulus |
| NDA dan izin retensi/distribusi MAGMA | NOT VERIFIED |
| Path, auth, quota, payload, pilot code upstream | NOT VERIFIED; live disabled |
| Lisensi final dependency/aset/notice | PENDING |

Checklist sebelum live/release: review aturan resmi dan NDA, verifikasi dokumentasi MAGMA dan quota, pastikan credential hanya di server, audit lisensi/dependency/secret, jalankan tes lokal/mock, tampilkan sumber asli/atribusi/disclaimer, ukur deployment dan RAM, dan review bersama ketua. Tidak ada request live atau security testing terhadap PVMBG pada Phase 0.
