# API_CONTRACT.md — Kontrak Antarmuka Backend ↔ Frontend (TernakSiaga)

**Versi:** 1.1 — Post-Briefing (10 Desember 2026; additive `published_date`, 12 Desember 2026)
**Status:** Proposed for team review / siap dijadikan dasar shared DTO setelah disepakati  
**Companion:** `docs/PRD.md` V1.1, `AGENTS.md` V1.1, `CONTRIBUTING.md` (pedoman kontribusi)  
**Base URL Dev:** `http://localhost:8000`  
**Base URL Prod:** `https://<render-service>.onrender.com`  
**Konvensi:** JSON UTF-8, `snake_case`, timestamp ISO-8601 UTC (`2026-12-10T06:00:00Z`), integer ID positif.

**Catatan Phase 0:** referensi V1.1, perlindungan perubahan additive, stale handling, sinkronisasi cache-first, dan boundary planning state diperjelas; freeze tetap menunggu review tim.

> Ini kontrak INTERNAL Next.js ↔ FastAPI, bukan dokumentasi endpoint eksternal MAGMA. Mapping upstream yang telah dibaca dari PDF resmi dicatat di [MAGMA_INTEGRATION_SPEC.md](MAGMA_INTEGRATION_SPEC.md). Jangan mengubah kontrak internal agar menyerupai upstream, jangan mengarang field, dan jangan melakukan live request tanpa gate Nafis. Semua contoh di dokumen ini adalah fixture internal sintetis, bukan keluaran resmi PVMBG. Gunakan hanya data asli yang diizinkan NDA untuk fixture resmi/replay.

## 0. Scope, alur UI, dan mode data

- **P0:** staff auth, MAGMA activity, cache, inventory, verified assessment, CP-SAT, approve, stale, re-optimization, basic diff. Location Awareness P0 kondisional; `UNKNOWN` + manual review bila upstream belum tersedia.
- **P1:** portal peternak dan staging review. Endpoint P1 hanya dipublikasikan bila seluruh kontrol keamanan P1 lulus; jika fitur dimatikan, UI tidak memanggilnya. P0 tidak tergantung P1.
- **P2:** shelter impact verification lanjutan, CSV dan layer lanjutan di luar kontrak ini.
- Pilot tunggal. `DEFAULT_VOLCANO_CODE` berasal dari konfigurasi server (contoh internal `DEMO-MERAPI`, bukan kode upstream yang dikonfirmasi). Read MAGMA gunung lain opsional; tidak mengubah planning state pilot.
- Mode ditentukan konfigurasi server, bukan body/query atau pilihan user biasa. Inventory/planning/auth scope terisolasi per deployment/pilot/mode. MVP boleh menggunakan deployment/DB terpisah untuk operasional dan simulasi. Tidak boleh ada perpindahan rencana antar mode.

| Field | Enum / aturan |
|---|---|
| `magma_source_mode` | `LIVE`, `HISTORICAL`, `MOCK` |
| `inventory_source_mode` | `VERIFIED_FIELD`, `SIMULATION` |
| `plan_mode` | `OPERATIONAL` hanya LIVE + VERIFIED_FIELD; kombinasi lain `SIMULATION` |
| `freshness` | `FRESH`, `STALE`, `UNAVAILABLE`; freshness pengambilan, bukan jaminan keamanan |
| `features.peternak_portal` | boolean server-side; false → endpoint P1 tidak tersedia |
| `features.location_awareness` | boolean; false → evidence UNKNOWN, manual review |

Semua output yang mengandung bukti kebencanaan menampilkan sumber, waktu publikasi bila tersedia, waktu pengambilan, freshness, mode dan disclaimer. Mock diberi `attribution: null` dan label "SIMULASI — bukan data resmi MAGMA"; data live/historis asli menggunakan `attribution: "MAGMA Indonesia, PVMBG"`. Jangan menyajikan mock sebagai data resmi. Persetujuan simulasi adalah internal demo, bukan arahan lapangan. Evakuasi manusia selalu diutamakan.

### Alur utama (tiga tahap pengguna)

```mermaid
sequenceDiagram
    participant U as Operator
    participant F as Next.js
    participant B as FastAPI
    participant C as Koordinator
    U->>F: 1. Buka dashboard
    F->>B: GET /api/magma/latest + GET /api/plans/evaluate
    B-->>F: Bukti, ringkasan, pengecualian, versi
    U->>F: 2. Verifikasi perubahan & Hitung Rencana
    F->>B: POST /api/plans/assessments/confirm
    B-->>F: assessment_id terverifikasi
    F->>B: POST /api/plans/solve
    B-->>F: DRAFT + ringkasan + alasan + diff
    C->>F: 3. Tinjau & setujui
    F->>B: POST /api/plans/{id}/approve
    B-->>F: APPROVED internal
    Note over F,B: Perubahan relevan -> STALE -> evaluate ulang
```

Satu tombol verifikasi/hitung memanggil confirm lalu solve; bukan dua halaman wajib. Jika confirm sukses tetapi solve gagal, pertahankan assessment ID dan retry solve jika masih valid. Jika `REVISION_CONFLICT`/`ASSESSMENT_STALE`/`MAGMA_STALE`, reload preview dan review ulang hanya item terdampak; jangan auto-confirm ulang. Portal peternak bersifat opsional.

## 1. Konvensi Global: Autentikasi, validasi & format error

Semua endpoint selain `/health`, login staff dan login peternak menggunakan `Authorization: Bearer <access_token>` (JWT internal, bukan bearer MAGMA).

| Role | TTL | Akses |
|---|---|---|
| `operator` | 8 jam | MAGMA, inventory CRUD, evaluate, confirm assessment, solve, read plans, staging review P1 |
| `coordinator` | 8 jam | Seluruh operator + approve |
| `peternak` | 30 menit | Hanya status/confirm kelompok dari JWT (P1) |

Backend validasi signature, expiry, role, sub, scope, auth_version bila P1, dan entitas aktif. Jangan mengekspos secret/hash/token MAGMA. HTTPS online, CORS allowlist; token internal tidak di URL/log. Rate limit login persisten 5 kegagalan/15 menit per identitas DAN per IP terpercaya; blok percobaan berikutnya, 429 + `Retry-After`; batas global konfigurabel. Trusted proxy saja untuk forwarded header.

**Konvensi DTO:** field wajib non-null kecuali diberi `?` (opsional pada request), `nullable` (boleh null). PATCH hanya field yang dikirim; null bukan sinonim tidak dikirim. Unknown request fields ditolak (`extra=forbid`), termasuk role/ID/kapasitas turunan dari client. Semua perubahan kontrak setelah freeze, termasuk field response tambahan, memerlukan persetujuan Nafis sebagai gatekeeper dan koordinasi owner terdampak sesuai `AGENTS.md`. Semua list menggunakan `{"items": [...], "total": N}` kecuali envelope khusus yang dinyatakan. Total = jumlah seluruh hasil sebelum pagination. Default `limit=100`, `offset=0`, maksimum 200; list snapshot default 10. Daftar inventory pilot MVP dibatasi agar dapat dimuat dengan satu halaman. GET read-only terhadap data operasional; jangan memanggil upstream per baris. `Cache-Control: no-store` untuk auth, inventory, assessments, plans dan portal.

**Batas internal usulan MVP (bukan kuota MAGMA):** maksimum 50 group, 10 vehicle, 10 shelter, 200 exclusion; jumlah sapi/kapasitas per field 0–100000 (vehicle capacity/trip ≥1), `remaining_permitted_trips` 0–1000; nama 1–120 karakter, alasan/note 1–1000 karakter, group code 1–40 karakter; koordinat lat [-90,90], lng [-180,180], finite, pasangan keduanya atau keduanya null hanya jika diizinkan schema. JSON body maksimum 256 KiB; solver concurrency 1 per instance, tidak ada queue panjang. Validasi juga di server/DB; angka bool tidak diterima sebagai integer.

### Error envelope (seluruh 4xx/5xx, termasuk validation framework)

```json
{
  "error": {
    "code": "REVISION_CONFLICT",
    "message": "Inventaris telah berubah. Muat ulang perubahan sebelum menghitung.",
    "details": {"inventory_revision": 13, "assessment_revision": 2}
  }
}
```

| HTTP | code | Kondisi |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Payload/query tidak valid, unknown field, FK tidak sesuai scope, wildcard seluruhnya null |
| 400 | `DIRECTIVE_NOT_CONFIRMED` | Konfirmasi arahan tidak diberikan pada confirm assessment |
| 400 | `ASSESSMENT_INCOMPLETE` | Keputusan/bukti/pengecualian wajib belum ditinjau |
| 401 | `UNAUTHORIZED` | JWT invalid/expired/revoked |
| 401 | `INVALID_CREDENTIALS` / `INVALID_PIN` | Login gagal; pesan generik tanpa enumerasi akun |
| 403 | `FORBIDDEN_ROLE` | Role/scope tidak berwenang |
| 404 | `NOT_FOUND` / `FEATURE_DISABLED` | Resource tidak ada dalam scope / P1 dimatikan |
| 409 | `CONFLICT` | Unique conflict atau batas jumlah entitas |
| 409 | `REVISION_CONFLICT` | Preview/fingerprint/expected revision tidak cocok |
| 409 | `STAGING_CONFLICT` | Laporan P1 bukan revision pending yang diperiksa |
| 409 | `ASSESSMENT_STALE` | Assessment tidak lagi berlaku, bukan current, atau expired |
| 409 | `PLAN_STALE` | Plan tidak dapat disetujui (STALE/SUPERSEDED atau versi berubah) |
| 409 | `MAGMA_STALE` | Bukti aktivitas wajib tidak fresh/valid untuk penggunaan yang diminta |
| 409 | `MODE_MISMATCH` | Sumber/plan/parent tidak dalam mode/pilot sama |
| 409 | `SOLVER_INFEASIBLE` | Model tidak menemukan solusi feasible yang terbukti; jangan buat alokasi palsu |
| 413 | `PAYLOAD_TOO_LARGE` | Melebihi batas body |
| 429 | `RATE_LIMITED` | Login rate limited |
| 429 | `MAGMA_REFRESH_COOLDOWN` | Refresh terlalu cepat; `Retry-After` |
| 429 | `SOLVER_BUSY` | Solve sedang berjalan; coba lagi secara sadar, `Retry-After` |
| 500 | `SOLVER_FAILED` / `INTERNAL_ERROR` | Model invalid, invariant gagal, error internal; tanpa stack trace/secret |
| 503 | `MAGMA_UNAVAILABLE` | Tidak ada cache aktivitas yang dapat digunakan |
| 503 | `SOLVER_NO_SOLUTION` | Stage 1 UNKNOWN/tidak menemukan incumbent valid dalam limit |

`details` selalu object, dapat `{}`. Conflict mengembalikan versi terbaru/ID relevan tanpa data sensitif. Tidak ada HTTP 200 dengan error tersembunyi. Location Awareness unavailable adalah status evidence, tidak memblokir seluruh dashboard.

## 2. Health Check (publik)

### GET `/health` → 200
Tidak memanggil MAGMA. Health liveness ringan, bukan jaminan upstream/DB sehat.

```json
{
  "status": "ok",
  "service": "ternaksiaga-api",
  "magma_source_mode": "MOCK",
  "inventory_source_mode": "SIMULATION",
  "plan_mode": "SIMULATION",
  "features": {"peternak_portal": false, "location_awareness": false},
  "timestamp": "2026-12-10T06:00:00Z"
}
```

## 3. Autentikasi Petugas (P0)

### POST `/api/auth/login` → 200
Request:
```json
{"username":"koordinator_merapi","password":"<demo-password>"}
```
Response:
```json
{"access_token":"<staff-jwt>","token_type":"bearer","expires_in_sec":28800,"user":{"id":1,"username":"koordinator_merapi","role":"coordinator"}}
```

### GET `/api/auth/me` → 200
```json
{"id":1,"username":"koordinator_merapi","role":"coordinator"}
```
Provision akun staff via seed/administrasi terkontrol, bukan public signup. Password demo tidak boleh menjadi default produksi. `pwdlib[argon2]` / bcrypt murni sesuai PRD. JWT secret hanya backend.

## 4. Portal Peternak & Staging Buffer (P1)

### POST `/api/peternak/auth` → 200
Request:
```json
{"group_code":"KLP-DEMO-01","pin":"482910"}
```
Response:
```json
{"access_token":"<scoped-peternak-jwt>","token_type":"bearer","expires_in_sec":1800,"group":{"id":10,"group_code":"KLP-DEMO-01","name":"Kelompok Ternak A"}}
```
PIN acak 6 digit (string), hash tidak pernah dikembalikan. JWT `role=peternak`, `group_id`, `auth_version`, `sub`, `iat`, `exp`; reset PIN/delete group mencabut sesi. Client tidak boleh menargetkan group lewat body/query; unknown fields → 400.

### GET `/api/peternak/status` → 200
Response menggunakan `GroupPublic` (field group id/code/name/species/verified_count/is_ready/priority/staging, tanpa koordinat atau informasi kelompok lain), `pickup_plan` (nullable), `plan_notice` (nullable), `magma_summary` (`MagmaSnapshot` nullable, lihat §5), `plan_mode`.

```json
{
  "group":{"id":10,"group_code":"KLP-DEMO-01","name":"Kelompok Ternak A","species":"sapi","verified_count":60,"is_ready":true,"priority":3,"staging":{"status":"PENDING_REVIEW","staging_revision":2,"reported_count":64,"reported_is_ready":true,"reported_notes":"Jumlah diperbarui","reported_lat":-7.58,"reported_lng":110.45,"reported_ready_at":"2026-12-10T05:45:00Z","review_note":null}},
  "pickup_plan":null,
  "plan_notice":{"code":"PLAN_STALE","message":"Rencana sedang ditinjau ulang petugas. Jangan gunakan alokasi lama."},
  "magma_summary":null,
  "plan_mode":"SIMULATION"
}
```

`pickup_plan` hanya jika APPROVED efektif, scope sesuai dan bukti/revision masih valid. Bentuk non-null: `plan_id:int`, `plan_status:"APPROVED"`, `approved_at:datetime`, `allocated_count:int`, `unallocated_count:int` (total kelompok belum dialokasikan), `assignments:[{vehicle_label:string,shelter_name:string,count:int}]`, `notice:string`, `plan_mode`. Tidak menampilkan jadwal trip atau instruksi perjalanan; simulasi jelas berlabel. STALE → `pickup_plan:null`, `plan_notice.code=PLAN_STALE`. DRAFT/SUPERSEDED tidak tampil. Jika belum ada plan, notice `NO_ACTIVE_PLAN`. `magma_summary:null` berarti bukti tidak tersedia, UI tidak mengarang data. Jika ada snapshot lama tampilkan metadata STALE.

### POST `/api/peternak/confirm` → 200
Request:
```json
{"reported_count":64,"reported_is_ready":true,"reported_notes":"Jumlah diperbarui","reported_lat":-7.58,"reported_lng":110.45}
```
`reported_notes` opsional nullable. `reported_lat` dan `reported_lng` opsional nullable, tetapi harus dikirim berpasangan dan berada dalam bounds koordinat; jika tidak ada, lokasi terverifikasi tidak berubah. Koordinat adalah usulan titik kumpul dan hanya diterapkan setelah koordinator menerima staging. Timestamp server. Target dari JWT. New report increments staging_revision secara atomik; tidak mengubah inventory revision, verified_count, koordinat terverifikasi maupun plan aktif. Response:
```json
{"group_id":10,"staging":{"status":"PENDING_REVIEW","staging_revision":2,"reported_count":64,"reported_is_ready":true,"reported_notes":"Jumlah diperbarui","reported_lat":-7.58,"reported_lng":110.45,"reported_ready_at":"2026-12-10T05:45:00Z","review_note":null},"message":"Laporan diterima dan menunggu verifikasi petugas."}
```

## 5. Data MAGMA, cache & Location Awareness (P0 / kondisional)

### A. DTO sumber

`SourceMeta` (embedded object): `magma_source_mode`, `freshness`, `attribution:string|null`, `source_label:string`, `source_ref:string|null` (referensi aman dokumentasi/record, tanpa token/secret), `published_date:date|null` (tanggal sumber tanpa waktu), `published_at:datetime|null`, `fetched_at:datetime|null`, `last_checked_at:datetime|null`, `sync_status:OK|ERROR|NOT_CHECKED`, `disclaimer:string`. Tanggal/waktu publikasi hanya diisi jika sumber menyediakannya; jangan mengarang jam atau mengganti metadata publikasi dengan waktu fetch. MOCK → source_ref fixture internal, bukan URL resmi untuk data palsu.

`MagmaSnapshot`: `id:int`, `volcano_code:string`, `volcano_name:string`, `volcano_lat:number|null`, `volcano_lng:number|null`, `status_level:string|null` (teks asli), `recommendation_text:string|null` (teks asli), `geometry_geojson:object|null` (hanya geometri resmi relevan yang tervalidasi), `content_hash:string` (opaque), `source:SourceMeta`, `inventory_source_mode`, `plan_mode`. Null recommendation bukan izin; jika tidak cukup bukti/arah, review manual dan keluarkan item yang tidak valid. Field source mode/timestamp yang sebelumnya flat kini berada di `source`; FE menggunakan typed DTO baru.

Freshness dihitung saat read/confirm/solve/approve. Snapshot historis yang tidak aktif tidak otomatis memenuhi validitas perencanaan meski metadata menunjukkan fetch baru. TTL aktivitas default 300 detik, `STALE` jika TTL lewat atau kegagalan terakhir membuat cache tidak dapat dianggap fresh; `UNAVAILABLE` jika tidak ada snapshot yang dapat digunakan. Mode HISTORICAL/MOCK memakai clock fetch/replay terpisah dan selalu berlabel; tidak dianggap kondisi terkini. TTL Location Awareness usulan 24 jam, konfigurabel dan divalidasi terhadap docs. Refresh konten identik dapat memperbarui freshness tanpa mengubah decision hash atau membatalkan rencana; plan tetap menyimpan provenance awal. Jangan silent fallback dari LIVE ke MOCK.

`STALE`/`UNAVAILABLE` tidak boleh dipresentasikan sebagai kondisi terkini. Confirm assessment dan solve yang mensyaratkan bukti aktivitas valid harus menolak bukti tidak valid (`MAGMA_STALE` atau `MAGMA_UNAVAILABLE` sesuai kondisi). Approval plan yang efektif tidak berlaku ditolak. LIVE tidak otomatis berpindah ke MOCK/HISTORICAL; simulasi hanya pada konfigurasi atau lingkungan terisolasi dan berlabel.

### GET `/api/magma/volcanoes` → 200
```json
{"default_volcano_code":"DEMO-MERAPI","magma_source_mode":"MOCK","items":[{"volcano_code":"DEMO-MERAPI","volcano_name":"Gunung pilot (simulasi)","province":null,"lat":null,"lng":null,"latest_status_level":null}],"total":1}
```

### GET `/api/magma/latest?volcano_code=DEMO-MERAPI` → 200 `MagmaSnapshot`
Query opsional, default pilot. Cache/DB only; jika tidak ada cache → 503 `MAGMA_UNAVAILABLE`. Pada dashboard, tangani 503 dan tetap tampilkan inventory. Contoh mock:
```json
{
  "id":4,"volcano_code":"DEMO-MERAPI","volcano_name":"Gunung pilot (simulasi)","volcano_lat":null,"volcano_lng":null,
  "status_level":null,"recommendation_text":"Contoh fiktif: tinjau lokasi sektor selatan sejauh 5 km dan sungai A sejauh 7 km.","geometry_geojson":null,"content_hash":"fixture-v1",
  "source":{"magma_source_mode":"MOCK","freshness":"FRESH","attribution":null,"source_label":"SIMULASI — bukan data resmi MAGMA","source_ref":"fixture:activity-v1","published_date":null,"published_at":null,"fetched_at":"2026-12-10T05:55:00Z","last_checked_at":"2026-12-10T05:55:00Z","sync_status":"OK","disclaimer":"TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis."},
  "inventory_source_mode":"SIMULATION","plan_mode":"SIMULATION"
}
```

### POST `/api/magma/refresh?volcano_code=DEMO-MERAPI` → 200
Body kosong. Staff only. Default cooldown 30 detik; gunakan shared guard/coalescing, jangan mengulang login. Refresh aktivitas dan invalidasi jika konten relevan berubah. Upstream gagal dengan cache → 200 snapshot STALE dan invalidasi efektif; tanpa cache → 503. `content_changed` hanya perubahan decision hash; `invalidated_plan_ids` hanya perubahan status yang benar-benar dipersist pada operasi tersebut.
```json
{"snapshot":{"id":4,"volcano_code":"DEMO-MERAPI","volcano_name":"Gunung pilot (simulasi)","volcano_lat":null,"volcano_lng":null,"status_level":null,"recommendation_text":"Contoh fiktif: tinjau lokasi sektor selatan sejauh 5 km dan sungai A sejauh 7 km.","geometry_geojson":null,"content_hash":"fixture-v1","source":{"magma_source_mode":"MOCK","freshness":"FRESH","attribution":null,"source_label":"SIMULASI — bukan data resmi MAGMA","source_ref":"fixture:activity-v1","published_at":null,"fetched_at":"2026-12-10T05:56:00Z","last_checked_at":"2026-12-10T05:56:00Z","sync_status":"OK","disclaimer":"TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis."},"inventory_source_mode":"SIMULATION","plan_mode":"SIMULATION"},"content_changed":false,"invalidated_plan_ids":[]}
```

### GET `/api/magma/snapshots?volcano_code=DEMO-MERAPI&limit=10&offset=0` → 200
`{"items": [MagmaSnapshot, ...], "total": int}` sorted newest first. Historical entries are not automatically active snapshots; only active hash can authorize current planning. Preserve source provenance, respect NDA.

### B. Location Awareness — internal DTO (bukan path upstream)

`LocationEvidence`:

| Field | Type / makna |
|---|---|
| `id` | int nullable; null bila belum ada bukti |
| `entity_type`, `entity_id` | `GROUP` / `SHELTER`, int |
| `lat`, `lng` | number; koordinat yang diperiksa |
| `status` | `AVAILABLE`, `UNKNOWN`; no coverage, ambigu, missing, failure → UNKNOWN |
| `krb_records` | array `{label:string, volcano_code:string|null, layer_ref:string|null}`; label resmi apa adanya, tidak menebak kategori |
| `source` | `SourceMeta` nullable; metadata bukti lokasi terpisah |
| `needs_operator_review` | bool |
| `note` | string; tidak berarti aman/izin |

Contoh evidence kosong dalam fixture:
```json
{"id":null,"entity_type":"GROUP","entity_id":10,"lat":-7.58,"lng":110.45,"status":"UNKNOWN","krb_records":[],"source":null,"needs_operator_review":true,"note":"Bukti lokasi tidak tersedia; tinjau arahan secara manual."}
```

### POST `/api/magma/location-assessments/refresh` → 200 (P0 kondisional)
Body `{ "entities": [{"entity_type":"GROUP","entity_id":10}] }`; 1–10 entitas unik dalam scope (koordinat server-side, bukan arbitrary query proxy). Response `{"items":[LocationEvidence,...],"total":int,"invalidated_plan_ids":[int,...]}`. Cache-first; jika disabled atau bukti tidak tersedia, kembalikan UNKNOWN (bukan 404 kecuali entity tidak ada). Pacing outbound, timeout terbatas, batas global; jangan fetch semua inventory sinkron. Jika beberapa belum diproses dalam budget request, kembalikan UNKNOWN dengan note, bukan mengarang coverage. FE boleh meminta refresh item yang sedang ditinjau; tidak wajib sebelum review manual. Update bukti yang material menginvalidasi assessment/plan terkait; fetch identik tidak. Endpoint ini keputusan desain internal tambahan untuk menyiapkan cache tanpa membuat GET evaluate mutating.

### C. Backend-only integration guard (Nafis)

- `asyncio.Lock` + PostgreSQL lock/state; reservasi `last_login_attempt_at` dan commit **sebelum** login outbound; maksimum 1 attempt/3600s per tim, sukses/gagal/timeout/restart. Simpan encrypted token Fernet, `obtained_at`, expiry jika tersedia. Satu instance live; tidak kirim token ke FE.
- 401/403 sesuai makna dokumentasi; tidak otomatis berarti expiry. 429 patuhi Retry-After. Timeout/5xx tidak memicu reauth. Cache fallback dengan status nyata; no long sleep. Jangan retry sebelum guard mengizinkan.
- Outbound polling ≥3 detik atau lebih ketat sesuai docs; cache TTL, shared pacing dan bounded concurrency termasuk query lokasi. GET frontend dapat membaca cache tanpa akses upstream. Refresh saat cache expired/atas permintaan diatur server, tanpa storm. Tidak ada endpoint probing.
- Sinkronisasi backend menggunakan cache-first dan shared guard yang sama dengan refresh manual. Scheduler live tidak aktif pada Phase 0; aktivasi berikutnya menunggu dokumentasi, kuota resmi, dan gate akses Nafis.
- `source_ref` dan raw payload disimpan/distribusikan hanya sesuai NDA; log tanpa secret. Tidak ada frontend proxy yang mengembalikan response auth upstream.

## 6. Inventaris & Aturan Pengecualian (P0; staging P1)

Semua CRUD staff only, pilot/mode server-side. Create 201, list/get/patch 200, delete 204 tanpa body. POST/PATCH return DTO resource, GET list return `{items,total}`; `GET /api/{resource}/{id}` optional untuk UI detail dan didefinisikan di sini. Semua perubahan material harus menaikkan `inventory_revision` dan invalidasi atomik; cosmetic update, reset PIN, staging report/reject yang tidak memengaruhi solver tidak menaikkan inventory revision. Update substansial memerlukan expected version agar tidak overwrite edit lain: `PATCH` body `expected_updated_at` (timestamp server saat terakhir read); `DELETE` query `expected_updated_at` wajib. Mismatch → 409 `REVISION_CONFLICT`. `updated_at` monotonik per resource (termasuk perubahan staging; konservatif). Cascade exclusion terkait ketika delete; plan snapshot lama tetap utuh.

### A. Kelompok ternak `/api/groups`

| DTO | Fields |
|---|---|
| GroupCreate | `group_code`, `name`, `lat`, `lng`, `verified_count:int≥0`, `is_ready:bool`, `priority:1|2|3`, `species?:"sapi"` default sapi, `pin?:string` (P1 required; P0 tidak wajib) |
| GroupPatch | subset `name`, `lat`, `lng`, `verified_count`, `is_ready`, `priority`, `pin` (reset P1) + `expected_updated_at` wajib |
| LivestockGroup | `id`, `group_code`, `name`, `species`, `lat`, `lng`, `verified_count`, `is_ready`, `priority`, `staging:Staging|null`, `updated_at` |

Koordinat wajib pasangan finite; `verified_count` = sapi yang masih membutuhkan perencanaan, bukan jumlah historis sebelum eksekusi. `is_ready` bukan izin operasional. Priority inventory adalah nilai tersimpan dari keputusan sebelumnya/masukan petugas, bukan final solver tanpa assessment. Group code unique dalam scope, immutable. PIN tidak muncul di response.

Contoh POST:
```json
{"group_code":"KLP-DEMO-01","name":"Kelompok Ternak A","lat":-7.58,"lng":110.45,"verified_count":60,"is_ready":true,"priority":3,"species":"sapi"}
```
Response:
```json
{"id":10,"group_code":"KLP-DEMO-01","name":"Kelompok Ternak A","species":"sapi","lat":-7.58,"lng":110.45,"verified_count":60,"is_ready":true,"priority":3,"staging":null,"updated_at":"2026-12-10T05:00:00Z"}
```

`Staging`: `status:NONE|PENDING_REVIEW|ACCEPTED|REJECTED`, `staging_revision:int≥0`, `reported_count:int|null`, `reported_is_ready:bool|null`, `reported_notes:string|null`, `reported_lat:number|null`, `reported_lng:number|null`, `reported_ready_at:datetime|null`, `review_note:string|null`. `reported_lat/lng` adalah usulan titik kumpul dari peternak, harus keduanya null atau keduanya valid; bukan koordinat terverifikasi dan tidak dipakai solver. P1 enabled: initial NONE/revision 0; P1 disabled: staging null. `POST /api/groups/{id}/accept-staging` dan `/reject-staging` → 200 LivestockGroup. Request `{ "expected_staging_revision":2,"review_note":"Dicek petugas" }`; note opsional untuk accept, wajib untuk reject. Hanya PENDING_REVIEW revision cocok; accept menyalin count/readiness dan, bila ada, koordinat usulan ke lokasi terverifikasi, set ACCEPTED, increment staging_revision; inventory revision naik jika perubahan material. Reject set REJECTED, increment staging_revision tanpa mengubah verified fields atau lokasi terverifikasi. Review concurrent harus atomik.

### B. Kendaraan `/api/vehicles`

| DTO | Fields |
|---|---|
| VehicleCreate | `label`, `compatible_species?:"sapi"` default sapi, `capacity_per_trip:int≥1`, `remaining_permitted_trips:int≥0`, `is_available:bool` |
| VehiclePatch | subset field create + `expected_updated_at` |
| Vehicle | create fields + `id`, `total_effective_capacity:int` (computed), `updated_at` |

`remaining_permitted_trips` mengganti `max_trips` lama; hanya trip tersisa yang diperbolehkan, bukan jadwal. Availability bukan izin operasional. Server compute product; tidak menerima dari client. 
```json
{"id":1,"label":"Truk 01 (simulasi)","compatible_species":"sapi","capacity_per_trip":6,"remaining_permitted_trips":4,"is_available":true,"total_effective_capacity":24,"updated_at":"2026-12-10T05:00:00Z"}
```

### C. Shelter `/api/shelters`

| DTO | Fields |
|---|---|
| ShelterCreate | `name`, `compatible_species?:"sapi"` default sapi, `lat`, `lng`, `remaining_capacity:int≥0`, `is_verified:bool` |
| ShelterPatch | subset field create + `expected_updated_at` |
| Shelter | create fields + `id`, `updated_at` |

`is_verified` berarti inventaris/kelayakan awal telah diperiksa, bukan jaminan aman. Assessment tetap menentukan izin penggunaan berdasarkan bukti dan arahan.
```json
{"id":1,"name":"Shelter A (simulasi)","compatible_species":"sapi","lat":-7.66,"lng":110.42,"remaining_capacity":60,"is_verified":true,"updated_at":"2026-12-10T05:00:00Z"}
```

### D. Exclusion rules `/api/exclusions`

GET list/detail, POST create, DELETE (PATCH tidak tersedia; perubahan lewat delete/create, review ulang; UI jangan menyetujui rencana di tengah edit). `ExclusionCreate`: `group_id:int|null`, `vehicle_id:int|null`, `shelter_id:int|null` (semuanya wajib eksplisit, tidak boleh semua null), `reason:string`. `ExclusionRule`: create fields + `id`, `updated_at`. Null = wildcard. Semua ID yang non-null wajib ada dan satu scope; rules menolak kombinasi cocok, bukan mengizinkan kombinasi lain otomatis.
```json
{"group_id":10,"vehicle_id":null,"shelter_id":2,"reason":"Contoh simulasi: akses menuju shelter B belum diizinkan."}
```

## 7. Planning Assessment, Exception-Based Verification & Solver (P0)

### A. Shared DTO dan state

`Fingerprint`: `{snapshot_content_hash:string, inventory_revision:int≥0, assessment_revision:int≥0}`. `planning_state` per pilot+mode, lock konsisten untuk mutation/approve. `snapshot_id` immutable record ref; identical-content fetch tidak mengubah fingerprint. Current decision hash merepresentasikan konten yang relevan. Bukti lokasi material/kehilangan validitas dan perubahan arahan meningkatkan revision atau membuat assessment efektif STALE; waktu expiry tetap diperiksa walau tidak ada write. `plan_mode`/pilot wajib cocok.

`ReviewItem`: `item_key:string` stabil pada preview (mis. `GROUP:10`, `VEHICLE:1`, `SHELTER:1`, `EXCLUSIONS`, `DIRECTIVE`), `entity_type:GROUP|VEHICLE|SHELTER|EXCLUSIONS|DIRECTIVE`, `entity_id:int|null`, `status:NEEDS_REVIEW|REUSABLE`, `reason_codes:[string]`, `previous_decision_ref:string|null`, `previous_decision:ReviewDecision|null`. Server menghitung `NEEDS_REVIEW` berdasarkan perubahan, bukti, koordinat, validitas, scope dan freshness; default pertama kali semua relevan perlu review. Bila dampak rekomendasi ambigu, review semua keputusan terkait. No default approve. `REUSABLE` hanya bila masih valid; jika tidak, kembali NEEDS_REVIEW.

`ReviewDecision` untuk GROUP/VEHICLE/SHELTER: `item_key`, `action:INCLUDE|EXCLUDE`, `priority:int|null` (GROUP INCLUDE 1–3, selain itu null), `reason:string`, `evidence_refs:[string]` (referensi bukti pada preview, boleh kosong hanya ketika alasan manual dan referensi arahan tercatat), `valid_until:datetime` (batas keputusan yang dikonfirmasi petugas; untuk EXCLUDE boleh ditentukan sebagai masa review internal, bukan izin). `EXCLUSIONS`/`DIRECTIVE`: `action:CONFIRM`, priority null, reason, evidence_refs dan valid_until. INCLUDE adalah izin operasional yang dikonfirmasi petugas berdasar kondisi/arahan, bukan kalkulasi KRB. GROUP belum siap, vehicle unavailable/zero capacity, shelter unverified/zero capacity tidak boleh INCLUDE; gunakan EXCLUDE dengan alasan. Exclusion rules tetap berlaku meski entitas INCLUDE. Tidak ada otomatisasi izin.

### GET `/api/plans/evaluate?snapshot_id=4` → 200
Staff. Default active pilot snapshot. Read-only, ambil inventory dan cache konsisten, tidak menulis assessment atau memanggil upstream. Snapshot noncurrent untuk operasional → 409; jika tidak ada snapshot, preview masih dapat merangkum inventory dan memberi blocker (`snapshot_id:null`, `snapshot:null`, `fingerprint.snapshot_content_hash` tidak tersedia; pada response preview saja fingerprint hash nullable). Jangan confirm tanpa bukti aktivitas valid. `can_confirm` hanya readiness teknis (bukti, mode, snapshot), bukan tanda item sudah disetujui.

Response schema:
- `snapshot_id:int|null`, `snapshot:MagmaSnapshot|null`, `fingerprint:Fingerprint` (hash nullable bila tidak tersedia), `plan_mode`, `extraction_mode:OFFICIAL_GEOMETRY|REGEX_EXTRACTION|MANUAL_ONLY`, `source_text:string|null` (asli), `highlights:[Highlight]`, `max_extracted_radius_km:number|null`, `group_assessments:[EntityAssessment]`, `shelter_assessments:[EntityAssessment]`, `inventory:{groups:[LivestockGroup],vehicles:[Vehicle],shelters:[Shelter],exclusions:[ExclusionRule]}`, `review_items:[ReviewItem]`, `review_summary:{needs_review:int,reusable:int}`, `can_confirm:bool`, `blockers:[{code:string,message:string}]`, `disclaimer:string`.
- `Highlight`: `entity_type:RADIUS_KM|SECTOR|RIVER_AREA`, `text:string`, `start_idx:int`, `end_idx:int`, `normalized:string|array|null` untuk sektor/wilayah, `normalized_km:number|null` (radius only; lainnya null). Offset code point Python zero-based end-exclusive, FE gunakan `Array.from(source_text)` lalu slice/join agar aman terhadap surrogate pair; hasil wajib sama dengan `text`.
- `EntityAssessment`: `entity_id`, `distance_to_volcano_km:number|null`, `bearing_from_volcano:string|null`, `spatial_relation:INSIDE|OUTSIDE|WITHIN_EXTRACTED_RADIUS|UNKNOWN`, `location_evidence:LocationEvidence|null`, `suggested_priority:int|null` (MVP default null, tidak dihitung dari radius/KRB), `needs_operator_review:bool`, `note:string`.
- INSIDE/OUTSIDE hanya terhadap geometri rekomendasi resmi yang valid (boundary termasuk via covers); OUTSIDE bukan aman. Regex radius maks hanya kandidat review, tidak membentuk zona bahaya; luar radius tetap UNKNOWN. MANUAL_ONLY bila bukti tidak cukup. KRB konteks terpisah. Tidak ada otomatis hard constraint dari hasil ekstraksi.

Contoh potongan response (bukan full fixture; inventory dan review_items harus lengkap di implementasi; contoh ini hanya menunjukkan GROUP:10 yang memerlukan review, item lain reusable pada skenario berikutnya):
```json
{
  "snapshot_id":4,
  "fingerprint":{"snapshot_content_hash":"fixture-v1","inventory_revision":12,"assessment_revision":2},
  "plan_mode":"SIMULATION",
  "extraction_mode":"REGEX_EXTRACTION",
  "source_text":"Contoh fiktif: tinjau lokasi sektor selatan sejauh 5 km dan sungai A sejauh 7 km.",
  "highlights":[
    {"entity_type":"SECTOR","text":"selatan","start_idx":36,"end_idx":43,"normalized":["S"],"normalized_km":null},
    {"entity_type":"RADIUS_KM","text":"5 km","start_idx":51,"end_idx":55,"normalized":null,"normalized_km":5.0},
    {"entity_type":"RIVER_AREA","text":"sungai A","start_idx":60,"end_idx":68,"normalized":"sungai A","normalized_km":null},
    {"entity_type":"RADIUS_KM","text":"7 km","start_idx":76,"end_idx":80,"normalized":null,"normalized_km":7.0}
  ],
  "max_extracted_radius_km":7.0,
  "group_assessments":[{"entity_id":10,"distance_to_volcano_km":null,"bearing_from_volcano":null,"spatial_relation":"UNKNOWN","location_evidence":null,"suggested_priority":null,"needs_operator_review":true,"note":"Koordinat gunung/bukti lokasi tidak tersedia. Tinjau secara manual."}],
  "review_items":[{"item_key":"GROUP:10","entity_type":"GROUP","entity_id":10,"status":"NEEDS_REVIEW","reason_codes":["FIRST_REVIEW"],"previous_decision_ref":null,"previous_decision":null}],
  "can_confirm":true,"blockers":[],
  "disclaimer":"Ekstraksi merupakan alat bantu review, bukan penafsiran resmi baru atau jaminan keamanan. SIMULASI."
}
```

`reason_codes` untuk review: `FIRST_REVIEW`, `MAGMA_CHANGED`, `INVENTORY_CHANGED`, `LOCATION_CHANGED`, `LOCATION_UNKNOWN`, `DECISION_EXPIRED`, `DIRECTIVE_CHANGED`, `EXCLUSION_CHANGED`. UI gunakan label bahasa manusia, bukan kode mentah. Reusable dihitung per keputusan, bukan seluruh inventory otomatis gugur hanya karena satu item berubah. Namun bila tidak dapat memastikan dampak, review konservatif. Review item yang lokasinya UNKNOWN dapat diselesaikan secara manual apabila ada referensi arahan/kondisi lapangan memadai; bila tidak ada, EXCLUDE.

### POST `/api/plans/assessments/confirm` → 201 (atau 200 untuk reuse identik)

Operator/coordinator. Request body (contoh satu keputusan yang ditinjau, keputusan lain memang masih valid):
```json
{
  "snapshot_id":4,
  "expected_fingerprint":{"snapshot_content_hash":"fixture-v1","inventory_revision":12,"assessment_revision":2},
  "directive_confirmed":true,
  "directive_note":"SIMULASI: petugas menyatakan izin operasional berdasarkan skenario latihan; tidak ada instruksi lapangan nyata.",
  "decisions":[{"item_key":"GROUP:10","action":"INCLUDE","priority":3,"reason":"Kesiapan dan izin telah diperiksa dalam skenario latihan.","evidence_refs":["snapshot:4"],"valid_until":"2026-12-10T10:00:00Z"}],
  "reuse_decision_refs":["assessment:6:GROUP:11","assessment:6:GROUP:12","assessment:6:VEHICLE:1","assessment:6:VEHICLE:2","assessment:6:VEHICLE:3","assessment:6:VEHICLE:4","assessment:6:VEHICLE:5","assessment:6:SHELTER:1","assessment:6:SHELTER:2","assessment:6:EXCLUSIONS","assessment:6:DIRECTIVE"]
}
```

Kontrak body: seluruh field wajib. `decisions` array ReviewDecision; `reuse_decision_refs` array string (boleh kosong). Backend membangun ulang preview saat lock state; cek active hash, inventory_revision, assessment_revision dan snapshot ref (snapshot boleh merupakan fetch lama dengan konten identik dan bukti terbaru masih sah). Semua item yang membutuhkan review harus memiliki keputusan eksplisit; item reusable boleh diubah eksplisit atau dirujuk kembali; tepat satu keputusan per item, tidak boleh duplicate/conflicting/missing/unknown. `previous_decision_ref` hanya diterima dari server untuk preview saat ini; refs lama/expired ditolak. Evidence refs berbentuk `snapshot:<id>`, `location:<id>`, dan ref internal yang diberikan preview (bukan URL bebas dari client); tidak boleh menyertakan bukti lain scope. Manual tanpa bukti lokasi dicatat pada reason + directive_note; keputusan tidak sah tetap EXCLUDE. EXCLUSIONS confirm memverifikasi seluruh exclusion rules yang sedang aktif, tidak menambah aturan dari body. DIRECTIVE confirm dan `directive_confirmed=true` keduanya diperlukan. Ubah exclusion via CRUD lalu evaluate ulang. Jika directive note berubah secara material, keputusan terdampak harus ditinjau ulang, bukan reuse tanpa review.

Backend menyimpan immutable assessment (termasuk snapshot inventaris, bukti, daftar include/exclude, priority final, exclusion rules, audit). Server menghitung `valid_until` sebagai minimum dari `valid_until` setiap keputusan (termasuk reuse), batas arahan berwenang yang dikonfirmasi, dan maksimum kebijakan internal usulan 8 jam sejak review baru; dengan expiry/freshness bukti aktivitas/lokasi tetap diperiksa secara dinamis. Bukti lokasi yang UNKNOWN harus memiliki fallback review manual terdokumentasi. Jika validitas arahan tidak diketahui atau bukti wajib tidak cukup, EXCLUDE atau blokir confirm; jangan gunakan default 8 jam untuk memperpanjang arahan. Reuse tidak memperpanjang expiry keputusan lama tanpa review. UI tidak mengisi ulang seluruh data.

Keputusan `DIRECTIVE` dalam `ReviewDecision` menjadi referensi masa berlaku arahan operasional yang diverifikasi petugas. Batas maksimum internal delapan jam adalah batas assessment, bukan masa berlaku resmi arahan PVMBG.

`assessment_revision` bertambah jika keputusan operasional material berubah, assessment lama diganti setelah expired, atau scope bukti baru mengharuskan assessment baru; confirmation identik dengan assessment current yang masih berlaku boleh mengembalikan assessment yang sama (200). Assessment baru yang berbeda → current assessment baru, revision increment, invalidasi plan yang bergantung pada versi lama. Simpan state dan invalidasi dalam transaksi sama. Jangan menahan lock saat solver berjalan. Assessment yang tidak berlaku tidak boleh dihidupkan kembali; perlu confirm baru. Approval/solve cek current assessment ID dan fingerprint.

Response `PlanningAssessment` (contoh konsisten dengan skenario 120 sapi, 5 truk x 24, 2 shelter total 100):
```json
{
  "id":7,"volcano_code":"DEMO-MERAPI","snapshot_id":4,
  "fingerprint":{"snapshot_content_hash":"fixture-v1","inventory_revision":12,"assessment_revision":3},
  "source_modes":{"magma_source_mode":"MOCK","inventory_source_mode":"SIMULATION","plan_mode":"SIMULATION"},
  "status":"VERIFIED",
  "eligible_group_ids":[10,11,12],"eligible_vehicle_ids":[1,2,3,4,5],"eligible_shelter_ids":[1,2],
  "verified_priorities":[{"group_id":10,"priority":3},{"group_id":11,"priority":2},{"group_id":12,"priority":1}],
  "verified_constraints":{"exclusion_rule_ids":[],"directive_confirmed":true},
  "location_evidence_refs":[],"exclusion_reasons":[],"reviewed_items":["GROUP:10"],
  "reused_decision_refs":["assessment:6:GROUP:11","assessment:6:GROUP:12","assessment:6:VEHICLE:1","assessment:6:VEHICLE:2","assessment:6:VEHICLE:3","assessment:6:VEHICLE:4","assessment:6:VEHICLE:5","assessment:6:SHELTER:1","assessment:6:SHELTER:2","assessment:6:EXCLUSIONS","assessment:6:DIRECTIVE"],
  "directive_note":"SIMULASI: petugas menyatakan izin operasional berdasarkan skenario latihan; tidak ada instruksi lapangan nyata.",
  "confirmed_by":1,"confirmed_at":"2026-12-10T05:57:00Z","valid_until":"2026-12-10T10:00:00Z",
  "invalidated_plan_ids":[]
}
```

Fields tambahan tipe: `status:VERIFIED|STALE`, `source_modes` object tiga enum §0, `verified_priorities` list unique per eligible group, `verified_constraints.exclusion_rule_ids:int[]` (semua rules aktif termasuk wildcard), `location_evidence_refs:string[]`, `exclusion_reasons:[{item_key:string,reason:string}]`, `reviewed_items:string[]`, `reused_decision_refs:string[]`, `confirmed_by:int`, timestamps UTC. Snapshot input immutable internal (termasuk count, trips, capacity, species, alasan, keputusan dan evidence refs) tidak perlu dipulangkan penuh untuk response confirm. Endpoint GET detail di bawah mengembalikan keputusan lengkap; gunakan server-side DTO, bukan reconstruct dari response FE.

### GET `/api/plans/assessments/{id}` → 200
`PlanningAssessment` + `decisions:ReviewDecision[]` (semua final, termasuk reusable) + `snapshot:MagmaSnapshot` (provenance saat konfirmasi; effective freshness ditentukan ulang) + `stale_reasons:string[]`. Staff only; scope sama. Read effective status; expiry tidak perlu menunggu mutation. Register static `/assessments/confirm` dan `/assessments/{id}` sebelum dynamic plan routes.

### POST `/api/plans/solve` → 201

Request (tidak menerima priority/constraint dari FE):
```json
{"assessment_id":7,"parent_plan_id":null}
```
`assessment_id` wajib; `parent_plan_id` opsional nullable, harus plan existing dalam scope, dipakai untuk diff dan audit (bukan untuk membenarkan assessment lama). `snapshot_id`, `directive_confirmed`, `directive_note` versi lama **dihapus dari solve**, kini berada di confirm. `ASSESSMENT_STALE`/`MAGMA_STALE`/`REVISION_CONFLICT` bila tidak valid. Mode OPERATIONAL memerlukan aktivitas live fresh dan inventaris VERIFIED_FIELD. Mode SIMULATION tetap membutuhkan bukti fixture/replay yang valid dalam konteks latihan; stale LIVE tidak diam-diam dijadikan mock. Untuk replay terpisah gunakan konfigurasi HISTORICAL atau MOCK berlabel; tidak dapat approve operasional.

Server mengambil immutable assessment dan fingerprint secara konsisten, release transaction, menjalankan solver di bounded worker (tidak blok event loop), lalu lock state dan validasi ulang. Jika berubah selama solve, boleh simpan hasil valid berstatus STALE (201 dengan stale_reasons, bukan DRAFT; UI tampilkan review/hitung ulang, tombol approve disabled); jika tidak ada hasil valid, error. Tidak ada alokasi otomatis dari data tidak terverifikasi. Request bersamaan → 429 SOLVER_BUSY. FE disable tombol saat request berjalan; jika timeout tidak pasti, cek list plan sebelum resubmit.

#### Solver contract (shared pure DTO; Engine Lead)

Input immutable: groups dengan verified_count, readiness, eligibility dan final priority; vehicles dengan capacity_per_trip, remaining_permitted_trips, availability/species/eligibility; shelters dengan remaining_capacity, verification/species/eligibility; wildcard exclusions; snapshot/assessment references. Solver tidak import ORM/FastAPI, tidak akses network. Noneligible combination zero. Conservation per group; jumlah sapi noneligible/tidak siap tetap dilaporkan. Stage 1 minimize unallocated pada ready+eligible, stage 2 lock incumbent count lalu maximize sum(priority × allocated). One worker, seed 42, 2.5s+2.5s target solver budget, bukan SLA HTTP. Validate counts, hard constraints dan returned allocations sebelum persist.

| Stage 1 | Stage 2 | Overall / tindakan |
|---|---|---|
| OPTIMAL | OPTIMAL | OPTIMAL (kedua objective terbukti) |
| OPTIMAL / FEASIBLE | FEASIBLE | FEASIBLE |
| FEASIBLE | OPTIMAL | FEASIBLE, optimum hanya untuk incumbent count |
| OPTIMAL / FEASIBLE | UNKNOWN / NOT_RUN | FEASIBLE, gunakan incumbent stage1 yang valid; priority_optimal_for_incumbent=false |
| UNKNOWN | NOT_RUN | 503 SOLVER_NO_SOLUTION; tidak membuat plan |
| INFEASIBLE | NOT_RUN | 409 SOLVER_INFEASIBLE; tidak membuat plan |
| MODEL_INVALID / internal error | apa pun | 500 SOLVER_FAILED; tidak membuat plan |
| OPTIMAL / FEASIBLE | INFEASIBLE / MODEL_INVALID | 500 SOLVER_FAILED; model inkonsisten; jangan klaim optimum |

`solver_meta`: stage status enum `OPTIMAL|FEASIBLE|UNKNOWN|INFEASIBLE|MODEL_INVALID|NOT_RUN` (NOT_RUN hanya stage2), `overall_status:OPTIMAL|FEASIBLE` untuk persisted plan, `allocation_optimal:bool` (stage1 OPTIMAL), `priority_optimal_for_incumbent:bool` (stage2 OPTIMAL), `allocation_objective:int` total allocated, `priority_objective:int` sum(priority × allocated) aktual termasuk fallback, `solve_time_ms:int`, `time_limit_stage1_sec:number`, `time_limit_stage2_sec:number`, `aggregate_capacity_disclaimer:string`. `priority_optimal_for_incumbent` tidak berarti optimum global jika stage1 FEASIBLE. Input siap dan diizinkan saja masuk objective, bukan seluruh ternak.

#### Response `Plan` (full example)

Fixture ini mengasumsikan kelompok A=60, B=40, C=20 semuanya siap/eligible, kendaraan 1–5 masing-masing 24, shelter A=60 dan B=40, semua kombinasi diizinkan. Tidak ada lokasi/izin operasional nyata. Contoh alokasi terdiri dari enam row; total detail sesuai summary. Waktu respons hanya angka ilustrasi, bukan hasil benchmark.
```json
{
  "id":5,"parent_plan_id":null,"snapshot_id":4,"assessment_id":7,"volcano_code":"DEMO-MERAPI",
  "fingerprint":{"snapshot_content_hash":"fixture-v1","inventory_revision":12,"assessment_revision":3},
  "source_modes":{"magma_source_mode":"MOCK","inventory_source_mode":"SIMULATION","plan_mode":"SIMULATION"},
  "status":"DRAFT","stale_reasons":[],"directive_confirmed":true,
  "directive_note":"SIMULASI: petugas menyatakan izin operasional berdasarkan skenario latihan; tidak ada instruksi lapangan nyata.",
  "solver_meta":{"overall_status":"OPTIMAL","stage1_allocation_status":"OPTIMAL","stage2_priority_status":"OPTIMAL","allocation_optimal":true,"priority_optimal_for_incumbent":true,"allocation_objective":100,"priority_objective":260,"solve_time_ms":42,"time_limit_stage1_sec":2.5,"time_limit_stage2_sec":2.5,"aggregate_capacity_disclaimer":"Alokasi kapasitas agregat, bukan jadwal trip atau jaminan rute aman."},
  "summary":{"total_livestock_all":120,"total_livestock_ready":120,"total_livestock_not_ready":0,"total_ready_eligible":120,"total_ready_excluded":0,"total_allocated":100,"total_unallocated_ready":20,"total_unallocated_all":20,"total_vehicle_capacity":120,"used_vehicle_capacity":100,"total_shelter_capacity":100,"used_shelter_capacity":100,"transport_shortfall":0,"shelter_shortfall":20},
  "allocations":[
    {"group_id":10,"group_name":"Kelompok A","vehicle_id":1,"vehicle_label":"Truk 01","shelter_id":1,"shelter_name":"Shelter A","count":24},
    {"group_id":10,"group_name":"Kelompok A","vehicle_id":2,"vehicle_label":"Truk 02","shelter_id":1,"shelter_name":"Shelter A","count":24},
    {"group_id":10,"group_name":"Kelompok A","vehicle_id":3,"vehicle_label":"Truk 03","shelter_id":1,"shelter_name":"Shelter A","count":12},
    {"group_id":11,"group_name":"Kelompok B","vehicle_id":3,"vehicle_label":"Truk 03","shelter_id":2,"shelter_name":"Shelter B","count":12},
    {"group_id":11,"group_name":"Kelompok B","vehicle_id":4,"vehicle_label":"Truk 04","shelter_id":2,"shelter_name":"Shelter B","count":24},
    {"group_id":11,"group_name":"Kelompok B","vehicle_id":5,"vehicle_label":"Truk 05","shelter_id":2,"shelter_name":"Shelter B","count":4}
  ],
  "unallocated":[{"group_id":12,"group_name":"Kelompok C","priority":1,"verified_count":20,"allocated_count":0,"unallocated_count":20,"is_ready":true,"is_eligible":true,"reasons":[{"code":"SHELTER_CAPACITY_FULL","message":"Kedua shelter yang diperbolehkan untuk kelompok ini telah terisi penuh pada hasil alokasi (100/100 ekor)."},{"code":"ALLOCATION_LIMITED_BY_CONSTRAINTS","message":"Hasil memenuhi objective prioritas pada jumlah alokasi maksimum; 20 ekor belum teralokasi."}]}],
  "diff_vs_parent":null,"created_by":1,"created_at":"2026-12-10T05:57:10Z","approved_by":null,"approved_at":null
}
```

Response fields: IDs integer, `status:DRAFT|APPROVED|STALE|SUPERSEDED`, `stale_reasons:string[]`, `created_by:int`, `approved_by:int|null`, timestamps UTC (approved nullable), `parent_plan_id:int|null`. Snapshot/assessment source data tersedia dari endpoint detail; UI wajib render sumber asli dan status efektif via assessment + MAGMA detail. Semua angka summary integer ≥0, allocations counts >0, unik per tuple group/vehicle/shelter. `unallocated` hanya group dengan sisa >0; priority nullable jika tidak memperoleh final priority (contoh EXCLUDE/not ready). `is_eligible` berasal assessment. All group counts merujuk inventory tersisa saat solve, bukan nilai live yang telah berubah.

**Invariants summary:**
- `total_livestock_all = total_livestock_ready + total_livestock_not_ready`.
- `total_livestock_ready = total_ready_eligible + total_ready_excluded`.
- `total_allocated = sum(allocations.count) = used_vehicle_capacity = used_shelter_capacity`.
- `total_unallocated_ready = total_livestock_ready - total_allocated`; `total_unallocated_all = total_livestock_all - total_allocated = sum(unallocated.unallocated_count)`.
- `total_vehicle_capacity`/`total_shelter_capacity` = total capacity eligible assets (terverifikasi, tersedia, kompatibel sapi); bukan jaminan kapasitas dapat dipasangkan. `transport_shortfall=max(0,total_ready_eligible-total_vehicle_capacity)`; `shelter_shortfall=max(0,total_ready_eligible-total_shelter_capacity)`. Gap agregat bukan diagnosis lengkap; exclusions dapat menyebabkan gap lebih besar; jangan menjumlahkan kedua shortfall sebagai total unmet.
- Setiap group `allocated+unallocated=verified_count`; semua batasan/hard constraints berlaku; capacity setiap vehicle/shelter tidak boleh dilampaui.

**Reason codes:** `GROUP_NOT_READY`, `GROUP_NOT_AUTHORIZED` (belum memperoleh izin/EXCLUDE), `NO_VERIFIED_SHELTER`, `NO_AVAILABLE_VEHICLE`, `EXCLUDED_BY_RULE`, `SHELTER_CAPACITY_FULL`, `VEHICLE_CAPACITY_FULL`, `LOWER_PRIORITY_PREEMPTED`, `ALLOCATION_LIMITED_BY_CONSTRAINTS`. Reasons harus didukung pemeriksaan kombinasi dan data input. Jangan menyatakan prioritas lebih rendah sebagai penyebab pasti kecuali benar-benar terbukti; gunakan kode generik terakhir jika tidak bisa membuktikan sebab. Keterangan operasional bersumber keputusan operator, bukan interpretasi resmi PVMBG.

#### `diff_vs_parent` (nullable)
Jika parent ada, bandingkan immutable output dan constraints (bukan current inventory). Schema:
- `parent_plan_id:int`
- `summary_delta:{total_allocated_delta:int,total_unallocated_ready_delta:int,shelter_shortfall_delta:int}`; signed next − prev.
- `group_changes:[{group_id:int,group_name:string,prev_allocated:int,next_allocated:int,delta:int,change_type:IMPROVED|REDUCED|ADDED|REMOVED|UNCHANGED}]` (union IDs, missing side zero; ADDED/REMOVED berdasarkan presence group pada input bukan allocated).
- `constraint_changes:[{item_key:string,previous:string|null,current:string|null,reason:string}]` (actual verified decision/constraint differences, no fabricated explanation).

Contoh jika shelter B dikeluarkan oleh petugas setelah review bukti baru dalam simulasi dan shelter A tetap 60; alokasi turun dari 100 menjadi 60. Ringkasan delta signed, kelompok A/C tetap, B berkurang 40:
```json
{"parent_plan_id":5,"summary_delta":{"total_allocated_delta":-40,"total_unallocated_ready_delta":40,"shelter_shortfall_delta":40},"group_changes":[{"group_id":11,"group_name":"Kelompok B","prev_allocated":40,"next_allocated":0,"delta":-40,"change_type":"REDUCED"}],"constraint_changes":[{"item_key":"SHELTER:2","previous":"INCLUDE","current":"EXCLUDE","reason":"Petugas mencabut izin penggunaan dalam skenario latihan setelah meninjau bukti baru."}]}
```
`group_changes` hanya item yang berubah (UNCHANGED tidak dikirim pada MVP); UI tampilkan perubahan yang relevan. Jangan mengartikan diff sebagai pelaksanaan fisik. Bila sebagian ternak sudah dipindahkan, petugas update remaining counts, trips, capacity sebelum re-solve.

### GET `/api/plans?limit=100&offset=0` → 200
`{"items":[PlanListItem,...],"total":int}`, newest first. `PlanListItem`: `id,parent_plan_id,snapshot_id,assessment_id,volcano_code,status,stale_reasons,source_modes,summary,created_at,approved_at` sama dengan Plan. Effective status dihitung saat read. Tidak ada approve untuk plan expired. Query optional `status` enum (filter effective status). 

### GET `/api/plans/{id}` → 200 `Plan`
Detail immutable output, effective `status` dan stale_reasons dari state saat ini; referensi sumber untuk display audit. Tidak boleh menampilkan old APPROVED sebagai instruksi aktif. `/api/plans/assessments/{id}` untuk bukti dan keputusan terverifikasi.

### POST `/api/plans/{id}/approve` → 200
Coordinator only; body kosong. Dalam transaksi dengan lock planning_state yang sama, cek plan DRAFT, current assessment ID, fingerprint, mode, freshness aktivitas dan bukti wajib, validity keputusan. Approval internal saja. Jika target sudah APPROVED efektif dan request diulang, return current approval 200 (idempotent); jika expired/stale, 409. Bila ada plan aktif lama pada pilot+mode yang sama, tandai SUPERSEDED; STALE parent yang secara eksplisit digantikan dapat menjadi SUPERSEDED, simpan prior status/audit. Satu APPROVED per pilot+mode melalui partial unique index/invariant atomik. Plan simulasi tidak menggantikan operasional.

```json
{"id":5,"status":"APPROVED","plan_mode":"SIMULATION","superseded_plan_id":null,"approved_by":1,"approved_at":"2026-12-10T05:58:00Z"}
```
`superseded_plan_id:int|null` = plan aktif sebelumnya yang digantikan (jika ada; parent STALE historical transition dicatat terpisah). `FORBIDDEN_ROLE`, `PLAN_STALE`, `ASSESSMENT_STALE`, `MAGMA_STALE`, `MODE_MISMATCH` sesuai kondisi. Tidak ada auto-approval.

### Plan lifecycle & invalidation

- DRAFT → APPROVED (koordinator) / STALE (input/validity berubah); APPROVED → STALE / SUPERSEDED; STALE → SUPERSEDED saat versi pengganti approved; tidak pernah STALE → APPROVED.
- `stale_reasons` string code ringkas (opsional suffix `: detail` aman), contoh `MAGMA_CONTENT_CHANGED`, `MAGMA_STALE`, `INVENTORY_UPDATED`, `LOCATION_EVIDENCE_CHANGED`, `ASSESSMENT_CHANGED`, `ASSESSMENT_EXPIRED`. Preserve timestamp audit & prior approval.
- Relevant mutation menaikkan revision dan invalidasi dalam transaksi; state row lock + unique invariant. Identical fetch tidak membatalkan plan; gunung lain tidak mengubah pilot. Expiry dihitung efektif ketika read/confirm/solve/approve/portal. Jangan menghidupkan kembali plan yang telah STALE hanya karena refresh berhasil. Sebelum memperbarui freshness pada refresh, periksa expiry efektif berdasarkan metadata lama dan invalidasi assessment/plan yang sempat kehilangan validitas dalam transaksi; jangan menghapus gap kedaluwarsa hanya dengan fetch baru. Reads menghitung status efektif tanpa menulis; mutation berikutnya mempersist invalidasi sebelum mengganti metadata/state.
- Re-optimization selalu melalui evaluate → confirm → solve dengan parent ID → approve, bukan background auto-execution. UI menonjolkan perbedaan dan memakai reusable decisions yang masih valid. Plan lama tidak bisa dipakai sebagai instruksi aktif.

## 8. Shared database/DTO & ownership

`backend/app/services/planning_state.py` adalah boundary transaksi untuk revision management, perubahan planning state, dan invalidasi assessment/plan. Echa memiliki business logic-nya; adapter Nafis menggunakan interface transaksi yang disepakati bersama agar invalidasi tidak terduplikasi. Phase 0 hanya menyiapkan interface, tanpa implementasi lifecycle.

| Entity | Minimal fields / invariant |
|---|---|
| users | id, username unique, password_hash, role, active |
| magma_tokens | credential scope singleton, encrypted_token, last_login_attempt_at, obtained_at, expires_at nullable; attempt committed before network |
| magma_snapshots | id, volcano_code, content_hash, normalized payload + SourceMeta, raw only as permitted; provenance history |
| location_assessments | id, entity/coordinate/layer ref, normalized evidence, source metadata, raw only as permitted |
| livestock_groups | inventory DTO, pin_hash nullable, auth_version, staging fields/revision P1 |
| vehicles / shelters | inventory DTO (remaining capacities/trips) |
| exclusion_rules | nullable FK wildcard, reason, timestamps; at least one dimension non-null |
| planning_state | pilot+mode unique, active snapshot/hash, inventory_revision, assessment_revision, current_assessment_id; row lock |
| planning_assessments | id, scope, immutable decisions and input JSONB, fingerprint, evidence refs, verifier/validity/status |
| plans | id, scope, assessment_id, parent, fingerprint, immutable input/output JSONB, status, stale_reasons, created/approved audit; one APPROVED per scope |
| auth_rate_limits | identity/IP key + window/counter, persistent; no credential plaintext |

Nafis freeze shared `backend/app/schemas.py`, `services/contracts.py`, models/migration and fixture with Engine Lead/Echa/Arifah before dependent feature branches. Backend-only normalized MAGMA DTO in adapter; do not couple FE with upstream schema. Engine Lead handles pure extractor/solver DTO, Nafis auth/adapter/location cache, Echa inventory/assessment/plans/transactions, Arifah FE types/mock/UI. Generate or synchronize TS types from Pydantic/OpenAPI after skeleton; examples here are design contract, not running OpenAPI. No duplicate schema definition drifting between modules. Nama Engine Lead (Firdaus/Putra) menunggu konfirmasi ketua.

## 9. Acceptance / contract test checklist

| Test | Expected |
|---|---|
| Auth role/scope, expired JWT, unknown body | Standard error, no cross-role/group access |
| P1 disabled | P0 end-to-end works; P1 returns FEATURE_DISABLED |
| Login MAGMA success/failure/timeout/restart/concurrent | ≤1 attempt/hour, token reuse, no secret exposure |
| Upstream 401/403/429, no cache, stale cache | Guard respected; 503 if no snapshot; STALE labeled; no silent mock |
| Location no coverage/invalid/disabled | UNKNOWN, manual review; never automatically safe |
| Text highlight fixture, unicode codepoints, invalid geometry | Original spans exact; no unofficial hazard/automatic priority |
| CRUD invalid input/expected version/deletion | Standard error, material revision increment, immutable plan history |
| Confirm no review/invalid reuse/revision mismatch/unknown refs | Reject, no verified assessment |
| Solve without valid assessment/body injection | Reject, only immutable server-side input |
| Solver capacity/wildcards/not ready/noneligible | Conservation and hard constraints validated |
| Stage1 FEASIBLE/stage2 UNKNOWN | Incumbent valid with honest FEASIBLE status |
| Stage1 UNKNOWN or invalid model | Error, no fake plan |
| Inventory/evidence changes during solve | STALE or rejection, no approval |
| Expired evidence without writes | Effective STALE on reads and approval rejection |
| Concurrent approval | One APPROVED per scope |
| Identical refresh/other volcano | No irrelevant invalidation |
| Simulation approval | Remains simulation; no cross-mode parent or replacement |
| P1 report revision conflict/PIN reset/STALE plan | No silent acceptance/revoked JWT/no active pickup |
| UI verify & calculate | One user action, confirm then solve; review exceptions only |
| E2E P0 | Dashboard → verified assessment → solve → approve → stale → re-solve with diff |
| Deployment | HTTPS, CORS, dependency/secret audit, reproducible install; actual measured performance |

## 10. Migration notes v1.0 → v1.1 / remaining gates

| Change | Compatibility / action |
|---|---|
| MAGMA response metadata | `source` nested object; replace old flat timestamps/freshness/attribution; `magma_source_mode`/`inventory_source_mode`/`plan_mode` explicit |
| `/health` | old `data_source_mode` removed; mode fields + features |
| Code pilot | `MER` not verified upstream; internal example `DEMO-MERAPI`, mapping only adapter |
| `/api/plans/evaluate` | fingerprint, inventory, review_items, evidence and blocker fields; no automatic priority |
| `/api/plans/assessments/confirm` | new gate; persists verified input before solve |
| `/api/plans/solve` | request now assessment_id + parent; old boolean no longer enough |
| Inventory | explicit create/patch schema, expected_updated_at, `remaining_permitted_trips` replaces max_trips; 0 trips valid |
| Portal | P1, six-digit random PIN, strict scoped JWT, revision-aware staging, STALE notice only |
| Summary / solver | ready eligible/excluded, actual objective status, validated aggregate math, reasons and diff |
| List and errors | consistent envelope, extra field rejection, conflict handling, pagination |

**Internal decisions to freeze with team:** nested SourceMeta DTO; separate deployment/config scope for modes; location cache refresh endpoint; explicit review decision/reuse payload; default 8h maximum decision validity subject to documented authority, 24h location cache TTL subject to API; input bounds/concurrency; inventory optimistic `expected_updated_at`; P1 feature flag. These are proposed contract decisions, not panitia requirements. Keep UX three stages; no new mandatory user page.

**Upstream status:** endpoint paths/methods, authentication boundary, token subscription-period/`expired_at`, documented quotas, pagination shapes, Location Awareness bounds/fields, and WMS operations are **DOCUMENTATION VERIFIED** in [MAGMA_INTEGRATION_SPEC.md](MAGMA_INTEGRATION_SPEC.md). **LIVE PAYLOAD VERIFIED** is still pending for the exact VAR recommendation key, official pilot code/coordinates, actual payload mapping, authorized WMS layer names, machine-readable geometry availability, and NDA retention/distribution. Use only documented endpoints; never invent fields or place real credentials/restricted payloads in repo, AI prompt, or fixtures. A controlled authorized smoke test may verify the remaining live items; it is separate from the operational LIVE gate.

**Next:** begin mock-first Phase 1 implementation from the existing foundation, shared DTO, migration, and fixtures; coordinate Nafis/Echa atomic material snapshot invalidation from the first adapter milestone; then run local contract tests. Phase 2 extends Location Evidence integration and E2E. Source v1.0 remains historical. All JSON examples are illustrative internal data, not live results; live operational enablement remains separately gated.
