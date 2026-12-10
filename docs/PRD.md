# TernakSiaga — Technical Design Document (PRD)

**Catatan Phase 0:** final patch referensi V1.1, stale handling, sinkronisasi cache-first, boundary planning state, dan nama sementara Engine Lead; keputusan tim belum dianggap disetujui.

- **Author:** Tim TernakSiaga (Nafis, Engine Lead, Echa, Arifah); nama Engine Lead menunggu konfirmasi ketua.
- **Version:** 1.1 — Post-Briefing
- **Status:** Proposed for team review; GO untuk skeleton, conditional GO untuk implementasi live
- **Date:** 2026-12-10
- **Competition:** MAGMA API Hackathon 2026 — Geological Disaster Resilience
- **Deadline:** 13 Desember 2026, 23.59 WIB (technical meeting, 13:15:27–13:15:37)
- **Companion documents:** `docs/API_CONTRACT.md` V1.1, `AGENTS.md` V1.1, `CONTRIBUTING.md` (pedoman kontribusi developer).

> **Prinsip produk:** Prepare Before Disaster • Verify Only What Changes • Optimize in Seconds.
>
> TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis. Keselamatan dan evakuasi manusia selalu diutamakan. Rencana aplikasi tidak mengizinkan warga masuk kembali ke wilayah berbahaya.

---

## Overview

TernakSiaga adalah aplikasi web responsif (Next.js App Router + FastAPI + PostgreSQL) untuk membantu petugas desa/BPBD menyusun rencana logistik evakuasi ternak sapi di kawasan lereng gunung api berdasarkan informasi resmi MAGMA Indonesia (PVMBG). Aplikasi menghubungkan status dan rekomendasi resmi terbaru, konteks lokasi KRB (jika API mendukung), inventaris kelompok ternak, kendaraan angkut, dan kandang pengungsian dengan mesin optimasi OR-Tools CP-SAT.

Petugas mempersiapkan inventaris sebelum keadaan darurat. Saat perencanaan dibutuhkan, sistem menyajikan informasi resmi, menandai perubahan atau data yang memerlukan perhatian, dan menyiapkan assessment. Petugas memvalidasi prioritas dan batasan operasional yang diperlukan; solver menghitung alokasi; koordinator meninjau dan menyetujui rencana. Tidak ada instruksi perpindahan otomatis. Portal peternak (P1) memungkinkan pelaporan kesiapan melalui staging buffer dan melihat status rencana yang disetujui; portal bukan prasyarat alur petugas.

**Nilai utama:** mengurangi hambatan evakuasi manusia yang berkaitan dengan kekhawatiran terhadap ternak, mengurangi beban koordinasi logistik, dan mempercepat penyesuaian rencana ketika data resmi atau kondisi lapangan berubah. Dampak tersebut adalah tujuan produk, bukan hasil efektivitas yang sudah terbukti.

## The Problem

Masyarakat lereng gunung api menggantungkan sebagian penghidupan pada ternak. Kekhawatiran kehilangan ternak dapat menyebabkan penundaan evakuasi atau upaya kembali ke area berbahaya (*return-to-hazard*). Data ternak, kapasitas transportasi dan shelter sering tersebar. Saat rekomendasi MAGMA berubah, petugas membutuhkan cara cepat untuk memeriksa kesiapan, menentukan batasan, dan menghitung ulang alokasi tanpa mengisi seluruh inventaris dari awal.

Kendala yang harus dijawab dalam sprint 10–13 Desember:

1. Format payload resmi MAGMA belum tervalidasi penuh; sistem harus mendukung rekomendasi teks, geometri resmi jika memang tersedia, serta fallback manual yang jujur.
2. Informasi KRB tidak identik dengan cakupan rekomendasi aktivitas saat ini. Sistem tidak boleh menyamakan keduanya atau menciptakan zonasi resmi sendiri.
3. Perubahan inventaris, hasil verifikasi dan snapshot dapat terjadi saat solver berjalan; hasil lama tidak boleh disetujui sebagai rencana aktif.
4. Pengalaman pengguna darurat harus ringkas, dengan verifikasi manusia yang proporsional dan tidak menghambat tindakan keselamatan.
5. Kepatuhan kompetisi, keamanan kredensial dan target infrastruktur kecil (Render Free, asumsi RAM 512 MB) harus dipertimbangkan sejak awal.

## Goals

- **MAGMA-driven decision support:** gunakan rekomendasi asli dan konteks lokasi resmi sebagai bukti yang ditinjau dalam assessment; assessment terverifikasi menjadi input solver yang dapat ditelusuri.
- **Emergency-First UX:** tiga tahapan utama saat data dasar siap: dashboard → verifikasi perubahan & hitung → hasil & persetujuan. Jangan mewajibkan pengisian ulang data yang masih valid.
- **Official Location Assessment:** ambil konteks KRB untuk kelompok ternak dan shelter melalui Location Awareness apabila endpoint/payload terverifikasi. Tampilkan terpisah dari penilaian rekomendasi terkini.
- **Constraint Engine tiga jalur:** `OFFICIAL_GEOMETRY`, `REGEX_EXTRACTION`, `MANUAL_ONLY`; gunakan bukti asli dan geometri yang sah tanpa menyimpulkan lokasi aman.
- **Verified Planning Assessment:** simpan keputusan petugas, referensi bukti, prioritas, batasan, revision dan waktu verifikasi sebelum solver dijalankan.
- **Optimasi logistik:** CP-SAT dua tahap, budget solver 2,5 + 2,5 detik, satu worker; maksimalkan alokasi, lalu pemenuhan prioritas terverifikasi. Kembalikan status optimalitas yang jujur dan alasan yang didukung bukti.
- **Dynamic Re-optimization:** deteksi perubahan, invalidasi otomatis, tinjau perubahan relevan, hitung ulang atas permintaan petugas, tampilkan selisih dan persetujuan baru.
- **Keamanan API:** bearer token terenkripsi Fernet, batas autentikasi MAGMA maksimal sekali per jam termasuk kegagalan, cache, cooldown, atribusi, timestamp dan disclaimer.
- **Portal Peternak (P1):** JWT scoped, PIN, staging dengan persetujuan petugas dan isolasi kelompok. Tidak wajib untuk P0.
- **Portabilitas:** HTTPS untuk demo daring; Dockerfile, Compose, source code, panduan instalasi, dependency audit, dokumentasi lisensi dan AI.

## Non-Goals

- Prediksi erupsi, penetapan atau modifikasi status resmi, perintah evakuasi otomatis, poligon bahaya dari asumsi sendiri, klaim keselamatan lokasi/rute.
- LLM eksternal/proprietary atau LLM lokal dalam runtime; Regex dan logika deterministik cukup untuk MVP.
- VRPTW, penjadwalan trip, navigasi, GPS tracking, IoT, gateway SMS/WhatsApp, manajemen akun peternak kompleks.
- Multi-spesies (pilot hanya sapi), multi-gunung operasional penuh, optimasi ulang pergerakan aktual secara otomatis.
- Shelter Impact Verification lanjutan dan ekspor CSV (P2); tidak boleh menggeser P0.

## Confirmed Technical Meeting Findings & Open Questions

### A. Dikonfirmasi pada technical meeting 10 Desember 2026

| Temuan | Waktu transkrip | Implikasi |
|---|---|---|
| Informasi aktivitas terkini, letusan dan informasi penerbangan tersedia; sebagian endpoint bersifat terbuka | 13:17:53–13:18:23 | Pilih endpoint aktivitas/rekomendasi yang relevan; tidak perlu memakai semuanya. |
| Geohazard Location Awareness berbasis latitude dan longitude, mencakup KRB gunung api dan bahaya geologi lain | 13:18:24–13:19:09 | Tambahkan konteks KRB resmi. |
| Layanan peta spasial dapat diintegrasikan dengan client peta seperti Leaflet; daftar layer menyusul | 13:19:09–13:19:46 | Layer resmi bersifat kondisional. |
| Sebagian endpoint memerlukan login App ID + Secret Key, token digunakan kembali, login 1x/jam; 403 dapat menandakan token bermasalah | 13:19:48–13:22:02 | Token guard persisten; jangan mengulang login sembarangan. |
| Contoh respons dokumentasi dapat digunakan untuk mock/model; skeleton tidak perlu menunggu kredensial | 13:22:19–13:22:51; 13:40:18–13:40:35 | Mulai pengembangan paralel berbasis fixture. |
| NDA ditandatangani masing-masing peserta; kredensial diberikan per tim | 13:23:05–13:24:15 | Ketua koordinasikan NDA; satu instance live. |
| OpenStreetMap diperbolehkan sebagai base layer | 13:25:13–13:25:57 | Gunakan Leaflet + OSM dengan atribusi dan kebijakan tile. |
| Data tambahan yang dapat dipertanggungjawabkan diperbolehkan | 13:28:08–13:28:29 | Inventaris bukan data dari MAGMA. |
| Pengumpulan dapat berupa ZIP/repo dengan source lengkap dan dokumentasi instalasi | 13:30:07–13:30:38 | Siapkan reproducible release. |
| Data pendukung sintetis boleh selama tidak mengubah/mengatasnamakan data MAGMA; penyimpanan snapshot lokal diperbolehkan | 13:31:02–13:33:03 | Pisahkan mode sumber dan beri label simulasi. |
| Data historis/simulasi boleh, tanpa mengubah data atau penafsiran resmi | 13:34:36–13:35:20 | Demo replay terpisah dari live. |
| Jangan mencoba endpoint yang tidak didokumentasikan | 13:36:22–13:36:51 | Adapter hanya menggunakan endpoint terdokumentasi. |
| Visualisasi rekomendasi teks boleh dengan tetap menampilkan teks asli | 13:37:46–13:38:35 | Side-by-side verification; tidak menciptakan zonasi resmi. |

### B. Remaining Technical Questions and Verification Status

Dokumentasi: https://documenter.getpostman.com/view/8106830/2sBY4Mu1rW#intro

Audit PDF resmi pada Pre-Phase 1 memverifikasi dokumentasi endpoint, method, auth boundary, token lifecycle, quota, pagination, Location Awareness, dan WMS. Tidak ada live call yang dilakukan oleh agent. Status berikut harus dibedakan:

- **DOCUMENTATION VERIFIED:** endpoint dan bentuk yang tertulis di PDF, termasuk login stakeholder, token subscription-period/`expired_at`, quota `/api/v2` 60/menit dan 5.000/hari, Location Awareness 60/detik per IP, reference volcano, VAR, dan WMS.
- **LIVE PAYLOAD VERIFIED:** belum dilakukan. Nama field recommendation VAR yang tepat, payload aktual, kode pilot resmi, layer WMS yang diizinkan, dan kesesuaian mapping dengan akses tim masih menunggu controlled smoke test berotorisasi.
- **APPLICATION POLICY:** guard internal satu percobaan login/jam termasuk gagal, cache TTL, cooldown, pacing, retention, dan mode isolation bukan klaim quota upstream.

Pertanyaan tersisa hanya yang memerlukan payload/izin live: identitas dan koordinat pilot, nama field recommendation, metadata publication aktual, remark/advisory retention, geometri machine-readable resmi, layer WMS, serta ketentuan NDA untuk retensi/distribusi. Official pilot code dan actual payload dapat diverifikasi melalui authorized minimal smoke test; keduanya bukan prasyarat mustahil sebelum smoke test pertama.

Gate smoke test: akses resmi/NDA, secret di environment aman, allowlist, request minimum, logging aman, dan review Nafis. Gate operasional LIVE terpisah: mapping payload lulus review, cache/error/attribution/security tests lulus, retention/distribution disetujui, dan deployment yang disetujui siap. Mock-first Phase 1 tidak menunggu gate operasional LIVE.

## Scope & Priority

| Prioritas | Fitur | Kriteria |
|---|---|---|
| P0 | Aktivitas/rekomendasi MAGMA, token guard, cache, freshness, provenance | Data asli dapat dibaca dan ditelusuri. |
| P0 kondisional | Location Awareness | Implementasikan bila endpoint/payload tervalidasi; fallback `UNKNOWN` + review manual jika tidak tersedia. |
| P0 | Login petugas, inventaris sapi/kendaraan/shelter, exclusion rules | Inventaris awal/seed; edit perubahan dan batasan. |
| P0 | Dashboard, peta dasar, exception-based assessment, konfirmasi petugas | Satu layar review, bukti sumber tetap tersedia; peta tidak memblokir alur. |
| P0 | CP-SAT, ringkasan alokasi/kekurangan, alasan dasar | Input terverifikasi; validasi konservasi dan kapasitas. |
| P0 | Approval, stale, re-optimization, basic plan diff | Satu rencana aktif per pilot, versi historis, persetujuan baru. |
| P0 | Keamanan, pengujian, dokumentasi, demo HTTPS jika daring | Gate rilis. |
| P1 | Portal peternak, staging review, UI diff lanjutan | Dikembangkan paralel jika P0 aman; seluruh proteksi wajib jika fitur dipublikasikan. |
| P2 | Shelter Impact Verification lanjutan, ekspor CSV, layer peta lanjutan | Setelah P0 lulus. |

## User Roles & Emergency-First UX

| Role | Tanggung jawab | Bukan tanggung jawab |
|---|---|---|
| `operator` | Memelihara inventaris, meninjau perubahan, verifikasi arahan/prioritas/batasan, menjalankan solver | Menetapkan status gunung atau menyetujui final rencana tanpa role yang tepat. |
| `coordinator` | Akses operator + meninjau hasil dan menyetujui rencana internal | Menggantikan otoritas kebencanaan atau mengabaikan assessment stale. |
| `peternak` (P1) | Lihat data kelompok sendiri, lapor perubahan, lihat status rencana yang berlaku | Mengubah data terverifikasi langsung atau melihat kelompok lain. |
| Sistem | Sinkronisasi/cache, menyiapkan bukti, mendeteksi perubahan, menghitung, menampilkan hasil | Menentukan sendiri prioritas bahaya, izin pergerakan atau kelayakan rute. |

### Fase kesiapsiagaan vs tanggap darurat

- **Kesiapsiagaan:** siapkan inventaris, data kontak internal, kesiapan dan kapasitas, arahan/batasan yang berwenang, serta simulasi. Data dasar dapat diubah sebelum krisis.
- **Tanggap darurat:** tampilkan perubahan, periksa yang perlu tindakan, gunakan ulang verifikasi yang masih berlaku, hitung dan tinjau rencana. Jangan meminta petugas mengulangi pendataan dari awal.

### Alur utama tiga tahap

```mermaid
flowchart TD
    M["MAGMA: rekomendasi asli + konteks KRB"] --> D["1. Dashboard kesiapan & perubahan"]
    I["Inventaris terverifikasi dari fase kesiapsiagaan"] --> D
    P["Portal peternak P1: laporan staging"] -.-> D
    D --> V["2. Verifikasi perubahan & hitung rencana"]
    V --> Q{"Bukti dan keputusan operasional valid?"}
    Q -- Belum --> V
    Q -- Ya --> A["Simpan verified assessment"]
    A --> S["OR-Tools CP-SAT"]
    S --> R["3. Hasil & persetujuan koordinator"]
    R --> H["Rencana disetujui secara internal"]
    H -- Data relevan berubah --> T["STALE: jangan gunakan rencana lama"]
    T --> D
```

### Exception-Based Verification

- Dashboard menunjukkan status sumber MAGMA, timestamp, data terverifikasi, data berubah, dan data belum diketahui. Prioritaskan pengecualian, bukan semua formulir.
- Sistem menyiapkan assessment draft dari inventaris, bukti resmi dan keputusan yang sebelumnya diverifikasi. Tidak otomatis mengesahkan prioritas atau izin.
- Gunakan ulang keputusan hanya bila bukti/koordinat/kondisi dan masa berlaku masih relevan. Bila perubahan rekomendasi belum bisa dipetakan secara andal, minta review seluruh keputusan terkait; jangan menganggap data tidak terdampak.
- Operator dapat memeriksa beberapa item sekaligus dan menekan **Verifikasi & Hitung Rencana** dalam satu layar. Backend tetap menyimpan konfirmasi dan menjalankan validasi terpisah secara logis. Aksi kolektif hanya berlaku untuk item yang sudah diperiksa secara sadar; tidak ada persetujuan default untuk item belum terverifikasi.
- Kelompok/fasilitas yang belum memperoleh izin operasional tidak boleh masuk alokasi. Petugas bisa mengecualikan item yang belum valid agar tidak menahan perencanaan item lain, dengan alasan tercatat.
- Peta, portal peternak, dan layer eksternal tidak boleh menjadi prasyarat untuk membuka dashboard atau menyusun rencana yang datanya sudah valid.
- **Target desain (belum teruji):** tiga tahap utama; waktu dari dashboard hingga persetujuan ≤1 menit untuk skenario sederhana jika operator/koordinator siap dan tidak ada pengecualian kompleks; budget solver 5 detik (di luar I/O, model build dan overhead). Utamakan akurasi daripada target waktu.

## Critical User Journeys (CUJs)

### CUJ 1: Peternak Mengonfirmasi Kesiapan dan Memantau Rencana (P1)

- **Given:** kelompok terdaftar, PIN acak enam digit di-hash, portal HTTPS.
- **When:** peternak login `group_code` + PIN, melihat data kelompok sendiri, dan mengirim perubahan jumlah/kesiapan ke `/api/peternak/confirm`.
- **Then:** backend memperoleh `group_id` hanya dari JWT, menyimpan `reported_count`, `reported_is_ready`, `reported_ready_at`, catatan, `staging_revision`, `PENDING_REVIEW`; inventaris dan rencana aktif tidak berubah sampai petugas menerima laporan yang sesuai revision. Peternak melihat status laporan. Hanya rencana APPROVED yang masih valid dapat terlihat sebagai rencana berlaku; STALE hanya sebagai pemberitahuan bahwa rencana sedang ditinjau, tanpa rincian instruksi aktif. Rencana DRAFT tidak terlihat.

### CUJ 2: Operator Verifikasi Perubahan & Hitung Rencana (P0)

- **Given:** inventaris dasar dan bukti MAGMA tersedia; draft assessment disiapkan otomatis dari data yang relevan.
- **When:** operator membuka dashboard, memeriksa teks asli dan item yang perlu perhatian, menerima laporan staging bila fitur aktif, memvalidasi prioritas dan izin/batasan operasional, lalu klik **Verifikasi & Hitung Rencana**.
- **Then:** backend menyimpan assessment terverifikasi yang terikat revision dan bukti; solver hanya menerima assessment tersebut. Hasil DRAFT menampilkan alokasi, kekurangan, alasan dan status solver. Jika data tidak valid, tampilkan koreksi spesifik; jangan membuat rencana palsu.

### CUJ 3: Koordinator Meninjau dan Menyetujui (P0)

- **Given:** rencana DRAFT dengan assessment dan snapshot yang masih berlaku.
- **When:** koordinator memeriksa jumlah dialokasikan, kebutuhan belum terpenuhi, batasan, disclaimer alokasi agregat, dan bukti sumber lalu menyetujui.
- **Then:** backend memeriksa role, freshness dan revision dalam transaksi, menetapkan satu APPROVED untuk pilot, menggantikan rencana aktif lama menjadi SUPERSEDED. Persetujuan merupakan rencana internal logistik, bukan izin perjalanan atau instruksi evakuasi dari PVMBG.

### CUJ 4: Perubahan & Re-optimization (P0)

- **Given:** ada rencana DRAFT/APPROVED.
- **When:** rekomendasi/status/geometri resmi yang relevan, bukti lokasi, inventaris atau keputusan operasional berubah; atau bukti wajib tidak lagi valid.
- **Then:** rencana terkait menjadi STALE, alasan dicatat, tidak dapat disetujui/digunakan sebagai rencana aktif. Sistem menyiapkan perubahan untuk review; operator memverifikasi item terdampak dan meminta hitung ulang, bukan auto-execution. Rencana baru berisi `diff_vs_parent` dan perlu persetujuan kembali. Jika pelaksanaan sudah sebagian berjalan, petugas memperbarui ternak tersisa, kapasitas tersisa dan trip yang masih tersedia sebelum hitung ulang; MVP tidak otomatis melacak eksekusi fisik.

### CUJ 5: API MAGMA Tidak Tersedia (P0)

- **Given:** API timeout, 401/403/429, akses dicabut atau cache kedaluwarsa.
- **Then:** tampilkan snapshot terakhir dengan sumber/timestamp/label STALE, atau UNAVAILABLE tanpa data; jangan presentasikan sebagai terkini. Jangan mengganti LIVE diam-diam dengan MOCK/HISTORICAL. Confirm assessment dan solve yang memerlukan bukti aktivitas valid ditolak jika bukti tidak valid; approval plan yang tidak berlaku ditolak. Simulasi hanya pada konfigurasi/lingkungan terisolasi dan berlabel. Petugas tetap mengikuti arahan resmi di luar aplikasi; kegagalan aplikasi tidak boleh menunda keselamatan manusia.

## Technical Plan (Architecture)

### 1. Stack & Deployment

| Layer | Stack | Fungsi |
|---|---|---|
| Frontend | Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Leaflet | Dashboard, inventaris, review, hasil, portal mobile (P1). |
| Backend | FastAPI, REST JSON, Pydantic, JWT, SQLAlchemy/Alembic (usulan ORM/migration sesuai desain awal) | Auth, validasi, API internal, orchestration. |
| MAGMA integration | HTTP client (mis. httpx), Fernet/cryptography, cache PostgreSQL | Adapter aktivitas, rekomendasi, Location Awareness. |
| Assessment | Python, Regex, Haversine, Shapely jika geometri resmi tersedia | Bukti dan konteks lokasi, verifikasi manusia, revision. |
| Optimization | OR-Tools CP-SAT | Alokasi agregat, penjelasan, plan diff. |
| Storage | PostgreSQL | Inventaris, bukti, token, assessment dan versi rencana. |
| DevOps | GitHub, Docker, Docker Compose; Vercel frontend + Render backend; Supabase hosted PostgreSQL | Reproducible deployment; HTTPS online. |

**Catatan Phase 0.2 (keputusan database):** Supabase hosted PostgreSQL dipakai untuk development tim dan deployment online; PostgreSQL lokal tetap alternatif OSS wajib untuk juri, pengujian terisolasi, dan instalasi mandiri. CI tetap memakai PostgreSQL lokal dan tidak mengakses cloud. Keduanya memakai satu codebase, satu engine SQLAlchemy, satu set model, dan satu riwayat Alembic; satu `DATABASE_URL` aktif per environment, tanpa silent fallback. Supabase MCP adalah development tool read-only, bukan dependency runtime. Supabase hanya penyedia PostgreSQL — tidak ada Supabase Auth, Data API, GraphQL, SDK, Edge Functions, atau Realtime dalam runtime. Alembic tetap satu-satunya migration system dan tidak mengelola schema bawaan Supabase. Data terbatas MAGMA tidak boleh disimpan di cloud tanpa izin NDA/retensi/distribusi. Tidak ada perubahan kontrak HTTP atau business logic, sehingga `docs/API_CONTRACT.md` V1.1 tidak diubah.

Pengembangan lokal memakai `.venv`, `requirements.txt` ramping tanpa pandas/torch/spacy/scipy, `pwdlib[argon2]` (memory_cost=19456, time_cost=2, parallelism=1; bcrypt murni alternatif, tanpa passlib). Render `--workers 1`, solver `num_search_workers=1`. Batas RAM 512 MB adalah asumsi desain awal; ukur saat runtime dan sesuaikan deployment jika tidak cukup. Leaflet dimuat pada client (wrapper client + `next/dynamic` dengan `ssr: false`). OSM dengan atribusi dan pemakaian tile sesuai ketentuan; peta punya fallback berupa tabel.

```mermaid
flowchart TB
    U["Operator / Koordinator / Peternak P1"] --> F["Next.js + Leaflet | Vercel"]
    F <-->|HTTPS / REST / JWT| B["FastAPI | Render"]
    subgraph Backend
        B --> M["MAGMA Adapter & token guard"]
        B --> I["Inventory & revision management"]
        M --> E["Recommendation Extractor A/B/C"]
        M --> L["Official Location Assessment"]
        E --> A["Planning Assessment & verification"]
        L --> A
        I --> A
        A --> S["OR-Tools CP-SAT"]
        S --> R["Plans / approval / diff"]
    end
    M <-->|"server-side HTTPS"| P["MAGMA Indonesia, PVMBG"]
    M <--> DB[(PostgreSQL)]
    I <--> DB
    A <--> DB
    R <--> DB
```

### 2. Backend Core, Keamanan & MAGMA Adapter — Nafis

#### MAGMA token management

- Kredensial live hanya pada satu instance staging/produksi; lokal `USE_MAGMA_MOCK=true` dengan fixture; `.env.example` tanpa secret nyata. Jangan memasukkan data/kredensial yang dibatasi NDA ke repo, log atau prompt AI.
- `get_valid_token()` memakai `asyncio.Lock` di dalam satu proses dan row lock/advisory lock PostgreSQL untuk koordinasi persisten lintas proses. Simpan token terenkripsi Fernet dengan `TOKEN_ENCRYPTION_KEY` di env server.
- Simpan `obtained_at`, `last_login_attempt_at`, dan expiry jika didukung sumber. Reservasi percobaan login secara atomik dan commit `last_login_attempt_at` **sebelum** request jaringan. Bila gagal/timeout/crash, timestamp tetap berlaku; jangan rollback sehingga login langsung terulang. Gunakan token yang masih valid, tunggu cooldown bila ada percobaan dalam 1 jam, tanpa sleep panjang dalam request user.
- 401/403: tangani sesuai dokumentasi, jangan otomatis mengasumsikan semua 403 sebagai expiry; re-auth hanya jika diperlukan dan batas 1 jam terpenuhi. 429: patuhi `Retry-After` bila diberikan dan batas internal, fallback cache. Timeout/5xx bukan alasan login ulang. Jangan log header token atau response auth.
- Outbound request timeout terbatas; refresh terserialisasi/coalesced. Minimum interval outbound polling sesuai ketentuan ≥3 detik dan kuota resmi jika lebih ketat. Refresh cooldown internal default 30 detik, TTL aktivitas default 5 menit; cache Location Awareness per koordinat/layer dengan TTL konfigurabel (usulan awal 24 jam, validasi terhadap dokumentasi). Tidak ada loop query satu per entitas tanpa pacing; deduplikasi lokasi dan utamakan cache.
- Sinkronisasi backend cache-first dan refresh manual memakai shared guard yang sama. Scheduler live tidak aktif pada Phase 0; aktivasi kemudian menunggu gate akses, dokumentasi, dan kuota resmi MAGMA.

#### Data source, cache & provenance

- Simpan raw response yang diizinkan NDA, normalisasi typed DTO tanpa mengubah teks/status resmi. `published_at` (waktu sumber), `fetched_at` (waktu ambil sukses), `last_checked_at`/status sync terpisah. Jangan mengisi timestamp publikasi yang tidak tersedia dengan timestamp buatan.
- `content_hash` dibentuk dari field bermakna untuk keputusan (identitas, status, rekomendasi, geometri resmi relevan, metadata perubahan sumber yang diperlukan), bukan `fetched_at` semata. Simpan riwayat dan referensi snapshot; update freshness tanpa invalidasi hanya bila konten relevan sama.
- `FRESH`: pengambilan/verifikasi berhasil dalam TTL dan tidak ada kegagalan terakhir yang membuat bukti meragukan. `STALE`: cache ada tetapi TTL lewat atau sync gagal; `UNAVAILABLE`: tidak ada cache yang dapat dipakai. Hitung freshness saat read, solve dan approve, bukan boolean permanen. Freshness berarti kesegaran pengambilan, bukan jaminan kondisi lapangan aman. Lokasi punya freshness/status terpisah.
- Pisahkan `magma_source_mode` (LIVE / HISTORICAL / MOCK), `inventory_source_mode` (VERIFIED_FIELD / SIMULATION), dan freshness. Mode historis/mock atau inventaris sintetis mengaktifkan mode simulasi rencana, terisolasi dari rencana operasional. Label simulasi selalu terlihat termasuk saat approve demo. Jangan mengklaim data mock adalah data resmi. Data asli historis tidak dimodifikasi; skenario hipotetis diberi label terpisah.
- `GET /health` ringan, tidak memanggil MAGMA. Warm-up sebelum demo. Error envelope konsisten `{"error":{"code":"...","message":"...","details":{}}}`; jangan bocorkan error internal/secret.

#### Auth dan portal peternak (P1)

- Staff JWT `operator`/`coordinator` TTL 8 jam sesuai kontrak awal, role dicek server-side. Peternak TTL 30 menit, scope `group_id`, signature/expiry/role/scope divalidasi. PIN random enam digit, hash Argon2/bcrypt, tidak pernah dikembalikan. Tolak field target kelompok tidak sah; hanya klaim JWT menentukan akses.
- Rate limit login staff dan peternak: maks 5 gagal/15 menit per identitas dan IP (gunakan keduanya, normalisasi identitas, batas global yang wajar); persist counter PostgreSQL agar tidak hilang saat restart, atau jangan publikasikan endpoint yang belum terlindungi. `X-Forwarded-For` hanya dipercaya dari proxy yang dikonfigurasi; jangan menerima IP klaim klien secara bebas. Reset PIN/penghapusan grup mencabut JWT lama melalui `auth_version`/cek status grup.
- HTTPS, CORS origin allowlist lokal/produksi; token sesi tidak disimpan di URL/log. Staff/portal data sensitif tidak publik. Batas ukuran payload, jumlah entitas, dan request solve simultan wajib ada.

### 3. Geospatial Engine & Solver — Engine Lead

#### Official Location Assessment Service (tambahan pasca-TM)

Nafis menangani komunikasi HTTP dan cache; Engine Lead menangani interpretasi struktural DTO yang sudah dinormalisasi (bukan penafsiran bahaya baru). Untuk koordinat kelompok ternak/shelter, simpan hasil KRB sesuai respons resmi, metadata/layer, koordinat query, timestamp dan referensi sumber. Hasil kosong/no coverage, error atau ambigu → `UNKNOWN`/perlu review; tidak berarti aman. Jangan mengaitkan KRB dari gunung lain ke pilot tanpa identitas terverifikasi. KRB bukan rekomendasi dinamis, bukan izin transfer, dan bukan hard constraint otomatis. Endpoint/layer hanya diaktifkan setelah dokumentasi tervalidasi. Jika tidak tersedia, review manual tetap wajib untuk keputusan yang diperlukan.

#### Recommendation Extractor tiga jalur (`extractor.py`)

Pure functions memakai DTO `services/contracts.py` tanpa ORM/FastAPI. Pertahankan teks asli berdampingan dengan hasil ekstraksi.

- **A — `OFFICIAL_GEOMETRY`:** hanya jika sumber menyediakan geometri/radius resmi yang relevan dengan rekomendasi terkini. Validasi CRS, urutan lon/lat, bentuk geometri; `covers` untuk mencakup batas poligon secara eksplisit (atau klasifikasi boundary terpisah). Point+radius memakai Haversine (km; pendekatan jarak permukaan), bukan `.distance()`/`.buffer()` derajat EPSG:4326. Geometri tidak valid → UNKNOWN dan review. Outside geometri bukan jaminan aman.
- **B — `REGEX_EXTRACTION`:** ekstrak radius, sektor, nama sungai/wilayah dan kutipan `re.Match.span()` (zero-based, end-exclusive, indeks code point Python; FE konversi bila berbeda UTF-16). Pertahankan konteks hubungan antar kutipan atau tandai ambigu. Radius maksimum hanya penanda untuk review (`WITHIN_EXTRACTED_RADIUS` sebagai kandidat pemeriksaan), tidak membentuk zona bahaya resmi, tidak mengatur prioritas 3 otomatis, dan tidak menghasilkan status aman untuk luar radius. Jika tidak cukup bukti → UNKNOWN. Prioritas dan batasan dikonfirmasi petugas.
- **C — `MANUAL_ONLY`:** fallback bila geometri/pola tidak tersedia atau tidak dapat diandalkan. Haversine jika koordinat resmi tersedia hanya konteks jarak; petugas meninjau rekomendasi asli dan mencatat arahan serta batasan. Tanpa bukti/izin memadai, kelompok atau fasilitas terkait tidak dapat digunakan.

Location Awareness adalah sumber bukti paralel yang dapat dipakai bersama A/B/C, bukan pengganti rekomendasi resmi dan bukan jalur keempat yang eksklusif. Tidak perlu implementasi polygon kompleks sebelum ada payload resmi yang sesuai.

#### Formulasi OR-Tools CP-SAT (`solver.py`)

Input: snapshot assessment terverifikasi (kelompok, kendaraan, shelter, izin/batasan dan prioritas), bukan data mutable atau prioritas dari frontend langsung. Kelompok sapi siap dan memperoleh izin operasional; kendaraan tersedia/kompatibel; shelter terverifikasi/kompatibel. `exclusion_rules` nullable wildcard pada group/vehicle/shelter; semua null ditolak. Ketidakpastian yang belum terselesaikan tidak diubah menjadi izin otomatis.

Untuk kelompok `i`, kendaraan `v`, shelter `s`:

- `x[i,v,s]` = jumlah sapi dialokasikan (integer ≥ 0); hanya kombinasi yang diperbolehkan.
- `n[i]` = jumlah sapi siap yang masih membutuhkan alokasi; `u[i]` = jumlah belum teralokasi.
- Konservasi: `sum(v,s,x[i,v,s]) + u[i] = n[i]` untuk kelompok siap; kelompok tidak siap atau belum diizinkan mendapat alokasi nol dan jumlahnya dilaporkan terpisah (jangan hilangkan kebutuhan).
- Kapasitas kendaraan: `sum(i,s,x[i,v,s]) <= capacity_per_trip[v] * remaining_permitted_trips[v]`.
- Kapasitas shelter: `sum(i,v,x[i,v,s]) <= remaining_capacity[s]`.
- Aturan kompatibilitas, kesiapan, izin dan exclusion berlaku sebagai hard constraints; kombinasi terlarang = 0. Prioritas tidak pernah melanggar hard constraints.
- Tahap 1 (2,5 s): minimalkan `sum(u[i])` pada kelompok siap dan diizinkan, ekuivalen memaksimalkan jumlah alokasi. Tahap 2 (2,5 s): kunci jumlah alokasi incumbent tahap 1 dan maksimalkan `sum(p[i] * x[i,v,s])`, prioritas 3/2/1 ditetapkan petugas. Tujuan pertama throughput, prioritas kedua; bukan triage manusia dan bukan urutan perjalanan. Jika prioritas wajib dipenuhi sebelum throughput, itu perubahan kebijakan yang perlu disepakati, bukan asumsi engine.

Gunakan satu worker, seed 42, input terurut berdasarkan ID, sparse variables untuk kombinasi valid, batas ukuran input dan concurrency. Pengaturan ini membantu reproduksibilitas, tetapi time limit tidak menjamin solusi identik. Hitung kapasitas agregat, bukan jadwal trip, jarak tempuh optimum atau rute aman. Petugas memvalidasi perjalanan nyata; jumlah trip masih perkiraan yang disetujui. Bila alokasi agregat tidak dapat diwujudkan sebagai perjalanan lapangan, sesuaikan batasan dan hitung ulang.

| Status | Penanganan |
|---|---|
| OPTIMAL | Tahap terbukti optimal; overall OPTIMAL hanya jika kedua tahap terbukti optimal. |
| FEASIBLE | Solusi valid, optimalitas belum terbukti; tahap 2 dapat memperbaiki prioritas pada jumlah incumbent, overall tetap FEASIBLE bila tahap 1 belum optimal. |
| UNKNOWN | Bila tahap 1 tidak memiliki solusi valid, jangan membuat rencana palsu. Bila tahap 2 tidak menghasilkan solusi valid, gunakan incumbent tahap 1 yang telah divalidasi, label overall FEASIBLE/priority not optimized. |
| INFEASIBLE / MODEL_INVALID | Laporkan kegagalan yang sebenarnya. Tahap 2 infeasible setelah mengunci incumbent valid menunjukkan inkonsistensi model/bug; catat dan jangan klaim optimal. MODEL_INVALID adalah error. |

Periksa kembali konservasi, kapasitas dan constraint sebelum menyimpan hasil. `solver_meta` mencakup status kedua tahap, objective, runtime, limit, dan disclaimer. Total waktu request berbeda dengan waktu solver. Untuk MVP tidak diperlukan objective jarak/biaya tambahan.

#### Explainable Decision Engine

- Source evidence: kutipan rekomendasi asli, snapshot, konteks KRB dan status freshness bila tersedia.
- Verified decision: prioritas/izin/batasan dengan alasan dan identitas petugas.
- Optimization evidence: jumlah siap/teralokasi/sisa, kapasitas terpakai, kombinasi dikecualikan. Alasan `GROUP_NOT_READY`, `NO_VERIFIED_SHELTER`, `NO_AVAILABLE_VEHICLE`, `EXCLUDED_BY_RULE`, `SHELTER_CAPACITY_FULL`, `VEHICLE_CAPACITY_FULL` hanya jika didukung pemeriksaan data yang relevan. `LOWER_PRIORITY_PREEMPTED` jangan diklaim sebagai sebab pasti tanpa pembuktian; bila hanya observasi, gunakan bahasa indikatif atau `ALLOCATION_LIMITED_BY_CONSTRAINTS`. Kekurangan agregat dihitung terpisah dari diagnosis per kelompok.

### 4. Inventory, Assessment, Plans Orchestration & Compliance — Echa

#### Inventaris dan staging

CRUD kelompok, kendaraan, shelter dan exclusions mengikuti DTO bersama; validasi koordinat, jumlah, kapasitas, tipe sapi, FK, batas input. Inventaris terikat satu gunung pilot `DEFAULT_VOLCANO_CODE` (kode resmi belum tervalidasi). Bedakan data kapasitas yang sudah diverifikasi, jumlah tersisa dan izin penggunaan. Staging P1 tidak mengubah inventaris operasional sebelum diterima; `accept/reject` wajib mencocokkan `staging_revision` yang diperiksa operator. Report baru menaikkan revision; mismatch → 409 dan review ulang. Penerimaan perubahan substantif menaikkan inventory revision; reject/catatan yang tidak memengaruhi solver tidak perlu menginvalidasi rencana. Petugas dapat menandai laporan penting untuk review segera.

#### Verified Planning Assessment

`GET /api/plans/evaluate` tetap read-only terhadap data operasional; membaca bukti cache dan menyiapkan preview assessment, bukan mengesahkan. Endpoint `POST /api/plans/assessments/confirm` pada kontrak internal V1.1 menyimpan keputusan dengan bukti/versi terkini; freeze tim masih menunggu review. UI boleh menggabungkan konfirmasi dan solve dalam satu klik, tetapi backend memvalidasi keduanya.

Isi minimal `planning_assessments` (JSONB untuk detail immutable, tidak perlu banyak tabel anak pada MVP):

| Field | Tujuan |
|---|---|
| `id`, `volcano_code`, `snapshot_id`, `snapshot_content_hash` | Identitas pilot dan sumber resmi |
| `inventory_revision`, `assessment_revision`, `location_evidence_refs` | Versi data dan referensi bukti lokasi/fallback |
| `verified_priorities`, `verified_constraints`, `eligible_group_ids`, `eligible_vehicle_ids`, `eligible_shelter_ids` | Input solver; kelompok/fasilitas yang tidak valid dikeluarkan dengan alasan |
| `confirmed_by`, `confirmed_at`, `valid_until`, `directive_note` | Petugas, waktu, validitas dan referensi arahan |
| `reviewed_items`, `reused_decision_refs`, `exclusion_reasons` | Audit exception-based verification |
| `source_modes`, `status` | Mode operasional/simulasi, VERIFIED atau STALE |

Backend memvalidasi bukti, peran, scope, referensi ID dan revision. Tidak cukup hanya `directive_confirmed: true`. `POST /api/plans/solve` wajib membawa `assessment_id`; backend memuat assessment server-side dan membentuk DTO immutable, tanpa menerima prioritas arbitrer dari body solve. Jika keputusan lama masih berlaku, salin referensinya ke assessment baru. Tidak perlu memasukkan ulang semua data. Bila terjadi perubahan yang berdampak pada semua keputusan (atau dampaknya tidak dapat dipastikan), review ulang keputusan terkait.

Keputusan `DIRECTIVE` dalam `ReviewDecision` adalah referensi masa berlaku arahan operasional yang diverifikasi. Maksimum internal delapan jam membatasi assessment, bukan masa berlaku resmi arahan PVMBG.

#### Revision management dan transaksi

`backend/app/services/planning_state.py` menjadi boundary transaksi tunggal untuk revision, planning state, dan invalidasi assessment/plan. Echa mengimplementasikan business logic; Nafis dan Echa menyepakati interface transaksi yang sama agar adapter tidak menduplikasi invalidasi. Phase 0 hanya menyiapkan interface.

- Satu state row per pilot dan mode menyimpan `inventory_revision`, `assessment_revision`, referensi snapshot terkini dan `snapshot_content_hash`. Perubahan relevan + increment revision + invalidasi rencana dalam satu transaksi dengan lock yang konsisten. Pencabutan verifikasi, perubahan koordinat/bukti lokasi yang berdampak, dan perubahan izin termasuk perubahan relevan. Refresh gunung lain tidak membatalkan pilot.
- Saat solve, ambil snapshot input yang konsisten beserta fingerprint `(snapshot_content_hash, inventory_revision, assessment_revision)` dan assessment ID/evidence refs; lepas lock sebelum komputasi. Saat penyimpanan, lock state dan periksa kembali versi, freshness, masa berlaku dan mode. Bila berubah, hasil valid dapat disimpan STALE untuk audit tetapi tidak berlaku. Hindari long DB transaction selama solver berjalan; batasi concurrent solver.
- Saat approve, lock state yang sama, validasi role coordinator, rencana DRAFT, assessment valid, bukti/freshness terkini, revision dan mode; hanya satu APPROVED per pilot+mode (transaction + partial unique index atau invariant setara). Reject 409 `PLAN_STALE`, `MAGMA_STALE` atau kode assessment conflict yang disepakati.
- Jangan menggunakan `max(updated_at)` sebagai satu-satunya fingerprint. Deletion dan concurrent writes harus terdeteksi. Snapshot identik yang baru di-fetch tidak otomatis menaikkan revision; perubahan konten keputusan yang relevan harus menaikkan/invalidasi.

#### Plan lifecycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> APPROVED: coordinator + evidence valid
    DRAFT --> STALE: input berubah / tidak valid
    APPROVED --> STALE: input berubah / tidak valid
    APPROVED --> SUPERSEDED: versi baru disetujui
    STALE --> SUPERSEDED: versi pengganti disetujui
```

`STALE` tidak bisa diaktifkan kembali. Re-optimization membuat DRAFT baru dengan `parent_plan_id`, `diff_vs_parent`, `stale_reasons[]` dan snapshot immutable. Riwayat yang sudah digantikan tetap tersedia untuk audit; timestamp dan status sebelumnya dipertahankan. Saat data expired tanpa write, endpoint read dan approve tetap menghitung invaliditas efektif; tidak boleh menyajikan rencana expired sebagai aktif. Operasional vs simulasi tidak saling menggantikan. Plan diff minimal: delta total allocated, unallocated, perubahan per kelompok, perubahan constraint yang relevan.

### 5. Frontend Next.js — Arifah

- **Dashboard:** status MAGMA dengan teks asli, sumber, timestamp, freshness, mode, ringkasan inventaris, daftar perubahan yang membutuhkan perhatian, tombol utama **Verifikasi & Hitung Rencana**. Peta dasar Leaflet menampilkan pin dan layer resmi bila ada; tabel tetap tersedia ketika peta gagal.
- **Inventaris:** kelompok, kendaraan, shelter, exclusions; dipakai terutama saat kesiapsiagaan. Staging review P1, bukan langkah wajib.
- **Review:** side-by-side bukti resmi dan hasil ekstraksi; KRB sebagai konteks terpisah. Data valid yang tidak berubah diringkas; item terdampak ditonjolkan. Operator dapat menyesuaikan prioritas, mengesahkan atau mengecualikan item dan mencatat arahan. Simpan konfirmasi dan panggil solver melalui satu aksi UI dengan error spesifik jika gagal.
- **Hasil:** jumlah alokasi/sisa, kapasitas, alasan, status solver, disclaimer agregat, diff dasar, tombol persetujuan role coordinator; jika STALE, tombol hitung ulang lewat review perubahan. Tidak menampilkan status bahaya hasil inferensi sendiri.
- **Portal mobile P1:** login kode/PIN, data kelompok sendiri, laporan kesiapan, status review dan rencana yang masih berlaku. Rencana lama bukan instruksi penjemputan; gunakan arahan petugas.
- `<MagmaAttributionBar />` wajib di setiap tampilan informasi kebencanaan; tampilkan teks asli, waktu sumber/pengambilan, freshness, mode dan disclaimer. Gunakan label teks selain warna, `tabular-nums`, target sentuh yang nyaman, status loading/error, tombol yang tidak ambigu. Tidak ada peta yang menghalangi proses bila gagal load.
- Fixture frontend harus sesuai internal contract dan terpisah dari live; `_design_ref/` masuk `.gitignore`, hapus sebelum submission.

### 6. Model Data & Internal API (baseline V1.1; freeze menunggu review tim)

Pertahankan tabel asli `users`, `magma_tokens`, `magma_snapshots`, `livestock_groups`, `vehicles`, `shelters`, `exclusion_rules`, `plans`. Tambahkan secara minimal:

| Model | Perubahan |
|---|---|
| `magma_tokens` | `last_login_attempt_at`, `obtained_at`, expiry bila tersedia, encrypted token; lock persisten. |
| `magma_snapshots` | Provenance, source mode, timestamps, hash bermakna; raw payload hanya sesuai NDA. |
| `location_assessments` | Cache hasil query koordinat/layer, data asli/normalized, referensi sumber, freshness/status. Bisa JSONB. |
| `planning_state` | Revision counter dan snapshot aktif per pilot+mode. |
| `planning_assessments` | Immutable verified decision, referensi bukti, revision, audit. |
| `plans` | Assessment ID, fingerprint, immutable input/output, status, audit/diff, mode. |
| `livestock_groups` | Jika P1: staging_revision, auth_version; status/field laporan. |
| `auth_rate_limits` | Counter persisten untuk login; skema ringan. |

Perubahan kontrak yang wajib disepakati berikutnya (ini desain internal, bukan endpoint eksternal MAGMA):

| Endpoint / bagian | Delta terhadap v1.0 |
|---|---|
| `/api/magma/latest`, `/refresh`, `/snapshots` | Mode, freshness, provenance, metadata update; invalidasi pilot sesuai konten. |
| Location Awareness | Internal DTO + akses melalui evaluate/refresh atau endpoint khusus jika diperlukan; final di kontrak. |
| `GET /api/plans/evaluate` | Preview bukti, revision, pengecualian, data lokasi dan status review; read-only. |
| `POST /api/plans/assessments/confirm` (usulan) | Simpan assessment berdasarkan preview/revision dan keputusan petugas. |
| `POST /api/plans/solve` | Wajib assessment_id, parent opsional; status solver jujur; tidak cukup boolean. |
| `POST /api/plans/{id}/approve` | Atomic approval, periksa bukti/revision/freshness/mode. |
| `/api/groups/{id}/accept-staging`, `/reject-staging` (P1) | Expected staging_revision, conflict saat berubah. |
| `/api/peternak/status` (P1) | Hanya rencana valid; STALE pemberitahuan, bukan instruksi aktif. |
| CRUD & errors | Lengkapi schema request/response, validasi, conflict code, mode dan reason codes. |

Nama field/endpoint di atas mengikuti `docs/API_CONTRACT.md` V1.1 dan perlu di-freeze bersama sebelum implementasi paralel yang bergantung padanya. Adapter eksternal dapat berubah tanpa memecah kontrak internal yang sudah disepakati.

## Alternatives Considered

- **LLM runtime vs Regex:** Regex deterministik + manual fallback dipilih untuk keterjelasan, batas memori, risiko halusinasi dan kesesuaian lisensi. AI coding agent boleh membantu development sesuai ketentuan, bukan layanan runtime wajib.
- **Portal akun penuh vs scoped portal:** portal sederhana kode/PIN + staging dipilih; P1 untuk menjaga sprint. Jangan mengurangi keamanan jika fitur diaktifkan.
- **Matriks allowed_transfer penuh vs wildcard exclusion:** wildcard mengurangi pengisian berulang (50×10×5 = 2.500 kombinasi), dengan positive gate kelayakan/izin yang disetujui dan default mengecualikan entitas tidak valid; bukan asumsi rute aman.
- **SvelteKit vs Next.js:** pertahankan Next.js karena keputusan dan familiaritas tim pada desain awal.
- **Auto-approval vs human-in-the-loop:** reject auto-approval; gunakan exception-based review dan satu aksi UI verifikasi/hitung agar keselamatan serta kecepatan terjaga.

## Non-Functional Requirements

- **Security:** env-only secrets (`MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, `TOKEN_ENCRYPTION_KEY`, `JWT_SECRET`, `DATABASE_URL`), token terenkripsi, autentikasi/role/scope server-side, rate limiting, input validation, CORS allowlist, HTTPS online, secret scanning, no sensitive logs, dependency audit.
- **Performance:** solver 2,5+2,5 s target; satu worker, input bounds, batasi concurrency, jalankan komputasi di worker thread/process yang terkontrol agar event loop tidak terblokir; DB lock tidak ditahan selama komputasi. Pacing MAGMA, cache dan network timeout. Ukur cold start/RAM, jangan klaim 512 MB pasti cukup sebelum test.
- **Usability:** tiga tahap utama bila data siap; target ≤1 menit skenario sederhana; mobile-friendly, perubahan ditonjolkan, label aksesibel, loading/error, data valid tidak diinput ulang. Aplikasi tidak boleh menghambat evakuasi manusia.
- **Reliability:** fallback cache/stale/unavailable, mode terisolasi, revision/atomic approval, satu rencana aktif, riwayat immutable, tidak ada silent mock fallback.
- **Portability:** Dockerfile + Compose standar, pinned dependencies dan migration, konfigurasi deployment tanpa vendor lock-in. Host publik merupakan strategi demo, bukan klaim kewajiban URL publik.

## Competition Compliance Requirements

| Ketentuan | Acceptance criterion |
|---|---|
| MAGMA sebagai komponen utama | Bukti resmi dapat ditelusuri ke assessment dan input solver. |
| Akurasi | Status/teks asli dipertahankan; visualisasi tidak diklaim sebagai penafsiran resmi baru. |
| Atribusi | Setiap tampilan informasi kebencanaan mencantumkan `MAGMA Indonesia, PVMBG`, timestamp publikasi/pembaruan jika tersedia, disclaimer bukan kanal peringatan resmi PVMBG. Mock diberi label jelas dan tidak diklaim sebagai keluaran resmi. |
| Kredensial | Server-side, satu set per tim, login ≤1/jam termasuk gagal, token reuse, `.env.example`, no secret di repo. |
| API | Hanya endpoint terdokumentasi, cache dan polling sesuai batas, data stale ditandai; validasi NDA dan aturan retensi/distribusi sebelum release. |
| Data eksternal | Sumber dapat dipertanggungjawabkan; data sintetis berlabel dan dipisah dari MAGMA asli. |
| Keamanan | HTTPS bila online, auth/role, input validation, dependency audit dan mitigasi temuan, no unauthenticated admin/upload. |
| Open source & portabilitas | Inventaris versi, sumber, lisensi dependency/runtime; layanan eksternal proprietary hanya jika memenuhi pengecualian/izin panitia. OSM sesuai kebijakan tile dan atribusi. |
| AI | Catat AI tools dan peran penggunaannya; tim bertanggung jawab atas kode dan orisinalitas. |
| Administrasi | NDA setiap anggota sebelum akses live; siapkan dokumen pengalihan hak ekonomi karya sesuai ketentuan/petunjuk panitia. |
| Submission | Source lengkap, runnable demo, dokumentasi singkat/instalasi, video demo, daftar dependency dan lisensi; ikuti format final panitia. |

## Detailed Implementation Plan

### 1. Shared skeleton & ownership

Usulan workflow: `main` sebagai release, `dev` sebagai integration branch, skeleton melalui `feat/project-foundation` → PR ke `dev`, lalu feature branch dibuat dari `dev` yang sama. Ini perubahan terhadap rancangan awal yang menempatkan shared files langsung di main; tim perlu menyepakatinya.

| Owner / branch | Target files dan tanggung jawab |
|---|---|
| Nafis — foundation | `.gitignore`, `.env.example`, `AGENTS.md`, `CONTRIBUTING.md`, `docs/API_CONTRACT.md`, `backend/requirements.txt`, `backend/app/models.py`, `backend/alembic/`, `backend/app/schemas.py`, `backend/app/services/contracts.py`, `backend/app/main.py`, config awal, shared fixture dan health check. Freeze shared DTO/migration bersama tim. |
| Nafis — `feat/backend-core` | `config.py`, `database.py`, `services/magma_adapter.py`, `services/location_awareness.py` (HTTP/cache), `routers/auth.py`, `routers/magma.py`, `routers/peternak.py` (P1), fixture dan token/security tests. |
| Engine Lead — `feat/engine-solver` | `services/extractor.py`, `services/location_evidence.py` (pure DTO normalization/assessment), `services/solver.py`, `compute_plan_diff`, `seed.py`, `tests/test_extractor.py`, `tests/test_solver.py`. Tidak mengambil data live langsung. |
| Echa — `feat/inventory-ops` | `routers/inventory.py`, `routers/plans.py`, `services/assessment.py`, `services/planning_state.py`, revision/transaction/approval, `tests/test_api_compliance.py`, `Dockerfile`, `docker-compose.yml`, `README.md`, `docs/COMPLIANCE_AND_LICENSES.md`. |
| Arifah — `feat/frontend-ui` | `frontend/`, `src/app/`, `src/components/`, `src/lib/api.ts`, types/fixtures; dashboard, inventory, review, result, Leaflet, attribution, mobile portal P1. |

Skeleton minimal: project runnable (health endpoint, FE shell, DB migration, env example, mock fixture, test scaffold), belum perlu seluruh business logic. DTO dan kontrak internal yang baru perlu disepakati sebelum feature branch memakai schema yang sama. Hindari perubahan shared files tanpa koordinasi. Fixture yang meniru contoh dokumentasi harus berdasarkan contoh yang benar-benar diperoleh; sebelum itu tandai fixture internal sebagai sintetis, bukan sample resmi.

### 2. Sprint roadmap (10–13 Desember)

| Tanggal | Deliverable utama |
|---|---|
| 10 Des | Review PRD, revisi API_CONTRACT v1.1/AGENTS, NDA, skeleton + DTO/migration, branch, mock; mulai kerja paralel. |
| 11 Des | Integrasi aktivitas MAGMA dan Location Awareness jika akses siap, inventory/assessment, solver + unit tests, UI review/result; integrasi awal. |
| 12 Des | E2E P0 (MAGMA → assessment → solve → approve → stale → re-solve), uji kegagalan/security, deployment awal, ukur RAM. Portal P1 hanya bila core aman. |
| 13 Des | Freeze P0, bug fix, audit dependency/secret/license, reproducibility, video demo dan submission sebelum 23.59 WIB. |

Fallback bila waktu menipis: pertahankan P0 dan manual review yang valid, tabel jika layer peta gagal, nonaktifkan portal P1 bila tidak aman, jangan mengklaim live integration bila belum berhasil. Jangan menghapus token guard, attribution, revision, approval atau validasi untuk mengejar deadline.

## Verification Plan & Definition of Done

### A. Build dan audit

- `cd frontend && npm run build`, `npx tsc --noEmit`, `docker compose build`/`docker compose up`, migration dari DB kosong berhasil.
- `cd backend && .venv\\Scripts\\python -m pytest -v` (Windows; atau `.venv/bin/python -m pytest -v` POSIX), `ruff check backend/` lulus. Target semua test wajib lulus, bukan klaim telah berjalan.
- `pip-audit`, `npm audit --omit=dev`, secret scan termasuk history, review lisensi dan env; mitigasi temuan sesuai peraturan, tidak ada temuan kritis terbuka. Hasil audit tercatat.
- `/health` tanpa request MAGMA, cold start dan RAM diukur; HTTPS online; instalasi ulang dari README/Compose tanpa secret nyata.

### B. Skenario penerimaan

| ID | Skenario | Expected |
|---|---|---|
| TC01 | Login sukses/gagal/timeout diikuti retry | Tidak ada autentikasi kedua sebelum 1 jam, token reuse. |
| TC02 | Concurrent login / restart | Persisted guard tetap berlaku, tidak ada double login. |
| TC03 | Location Awareness valid / kosong / ambigu | Bukti resmi tampil terpisah; UNKNOWN bila tidak jelas. |
| TC04 | Location endpoint gagal/stale | Review manual, bukan otomatis aman/izin. |
| TC05 | Regex dengan radius berbeda dan sektor/sungai | Kutipan tepat, tidak membuat poligon bahaya/prioritas otomatis. |
| TC06 | Geometry resmi valid/titik batas/invalid | Klasifikasi eksplisit, invalid → UNKNOWN. |
| TC07 | Solve tanpa assessment valid / body manipulatif | Ditolak; solver hanya menerima assessment server-side. |
| TC08 | Inventory berubah atau dihapus saat solve | Fingerprint mismatch → STALE/ditolak. |
| TC09 | Dua approve bersamaan | Hanya satu APPROVED per pilot+mode, tidak ada approval stale. |
| TC10 | Stage1 FEASIBLE / stage2 timeout | Incumbent valid, status jujur; tidak mengklaim optimal. |
| TC11 | Wildcard exclusion, kesiapan, kapasitas nol/terbatas | Tidak melanggar izin/constraint, konservasi jumlah benar. |
| TC12 | API unavailable/401/403/429 atau kredensial dicabut | Cache STALE/UNAVAILABLE, tidak silent mock, tidak approve operasional stale. |
| TC13 | Data live + inventaris sintetis / historical replay | Label terpisah, mode simulasi tidak mengubah rencana operasional. |
| TC14 | Perubahan konten resmi yang relevan | Assessment/rencana stale; keputusan baru yang terverifikasi dapat mengubah input dan output solver. |
| TC15 | Fetch ulang konten identik / gunung lain | Tidak membatalkan pilot tanpa alasan. |
| TC16 | P1: staging berubah selama review, JWT lintas group, PIN brute force/reset | Conflict/forbidden/rate limit, sesi lama dicabut; data valid tidak berubah diam-diam. |
| TC17 | P1: rencana stale / draft | Tidak ditampilkan sebagai instruksi aktif kepada peternak. |
| TC18 | Dashboard inventaris siap, 1–3 perubahan | Tiga tahap utama, data valid tidak diinput ulang; ukur waktu dan usability. |
| TC19 | Peta atau portal P1 gagal | Alur P0 tetap bisa digunakan jika bukti wajib valid. |
| TC20 | Build, deploy, dependency/secret audit, RAM | Hasil pengujian nyata dicatat; tidak ada klaim tanpa hasil. |

### C. Demo end-to-end & pembuktian integrasi

Skenario ilustratif dengan inventaris sintetis: 120 sapi siap, kapasitas agregat kendaraan 120 dan shelter 100. Setelah petugas memvalidasi scope/izin/prioritas, solver mengalokasikan paling banyak 100 ekor jika kombinasi memang memungkinkan dan melaporkan 20 kebutuhan belum terpenuhi. Jika bukti MAGMA baru menyebabkan petugas mencabut kelayakan shelter berkapasitas 40 dalam assessment (contoh perubahan keputusan fiktif, bukan penafsiran otomatis MAGMA), kapasitas yang tersedia menjadi 60. Rencana lama STALE; setelah review, solver menghitung ulang paling banyak 60 ekor dengan kekurangan minimal 60. Koordinator meninjau hasil dan selisih, tanpa klaim rute aman. Gunakan fixture hipotetis berlabel atau rekaman resmi yang tidak dimodifikasi untuk menunjukkan alur; jangan membuat seolah-olah PVMBG menerbitkan rekomendasi simulasi.

Demo P0: health → dashboard → bukti MAGMA asli / fixture berlabel → review perubahan → verified assessment → solver → approval internal → perubahan relevan → stale → review & hitung ulang → diff → persetujuan baru. Portal P1 dapat didemonstrasikan terpisah apabila lulus tes keamanan.

**Definition of Done P0:** core runnable dari awal hingga akhir, semua tes wajib lulus, tidak ada pelanggaran batasan/izin, tidak ada approval stale, sumber asli dan simulasi jelas, dapat diinstal ulang, dokumen dan video siap. Klaim integrasi live hanya setelah gate live lulus. Scope yang belum selesai dinonaktifkan atau didokumentasikan secara jujur.

## Revision Log — V1.1 Post-Briefing

| No. | Revisi yang disepakati | Bagian |
|---|---|---|
| 1 | Official Location Assessment | Goals, Technical Plan 3 |
| 2 | Open Questions pasca-TM | Confirmed Findings & Open Questions |
| 3 | Verified Planning Assessment | CUJ2, Technical Plan 4/6 |
| 4 | Geospatial Engine tiga jalur konservatif | Technical Plan 3 |
| 5 | Token attempt tracking & database lock | Technical Plan 2 |
| 6 | Cache, freshness, mode data dan provenance | Technical Plan 2/6 |
| 7 | Revision management dan atomic approval | Technical Plan 4 |
| 8 | Formulasi dan status CP-SAT | Technical Plan 3 |
| 9 | Explainability berbasis bukti | Technical Plan 3 |
| 10 | Portal peternak dan staging yang aman (P1) | CUJ1, Technical Plan 2/4/5 |
| 11 | Scope MVP P0/P1/P2 | Scope & Priority |
| 12 | Arsitektur dan pembagian file | Technical Plan, Implementation Plan |
| 13 | Competition compliance | Compliance Requirements |
| 14 | Verification Plan / Definition of Done | Verification Plan |
| 15 | Emergency-First UX / Exception-Based Verification | User Roles & Emergency-First UX |

## Sources & Implementation Gates

- `ternaksiaga.md` versi awal tanggal 10 Desember 2026 — dasar rancangan, stack, peran dan constraints.
- `docs/API_CONTRACT.md` V1.1 — kontrak internal aktif; v1.0 adalah riwayat pra-briefing.
- `Klinik MAGMA Api Hackathon 2026 - PVMBG(1).txt` — transkrip TM 10 Desember; timestamp dicantumkan pada tabel temuan. Transkrip otomatis mungkin mengandung kesalahan pengenalan suara; konfirmasi ketentuan yang belum jelas melalui dokumen/panitia.
- `Peraturan_MAGMA_API_Hack_2026.pdf` — ketentuan kompetisi yang telah dibahas; ikuti versi final panitia dan NDA.
- Dokumentasi resmi MAGMA Open API V2: https://documenter.getpostman.com/view/8106830/2sBY4Mu1rW#intro — endpoint dan aturan yang tertulis di PDF sudah DOCUMENTATION VERIFIED; payload aktual tetap LIVE PAYLOAD VERIFIED: PENDING.

### Pre-Phase 1 MAGMA documentation alignment

`docs/MAGMA_INTEGRATION_SPEC.md` menjadi rujukan mapping upstream berdasarkan `docs/MAGMA OPEN API V2.pdf`. PDF memverifikasi login stakeholder, token subscription-period, quota `/api/v2` 60/menit dan 5.000/hari, reference volcano, VAR, Location Awareness, dan WMS. Field recommendation pada VAR belum memiliki nama eksplisit pada tabel response sehingga tetap nullable dan menunggu live payload verification. Location Awareness hanya konteks KRB/advisory; `volcano_advisory` bukan KRB level dan `volcano=null` bukan jaminan aman. WMS menghasilkan image, bukan machine-readable polygon. Kontrak internal, solver objectives, product value proposition, dan acceptance criteria tidak berubah.

**Keputusan yang masih perlu persetujuan tim:** prioritas P1 portal peternak, branch `dev`, TTL Location Awareness, endpoint/field assessment baru, dan target UX. Semuanya adalah usulan revisi internal, bukan ketentuan tambahan panitia. Foundation skeleton, shared DTO, migration, dan mock sudah tersedia pada baseline; perubahan kontrak tetap memerlukan gatekeeper. Nama Engine Lead (Firdaus/Putra) menunggu konfirmasi ketua.
