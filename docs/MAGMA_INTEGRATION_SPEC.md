# TernakSiaga — MAGMA Integration Specification

**Status:** Pre-Phase 1 documentation alignment
**Date:** 2026-12-11
**Source of truth:** `docs/MAGMA OPEN API V2.pdf` (51 pages) and the official collection URL: <https://documenter.getpostman.com/view/8106830/2sBY4Mu1rW#intro>

This document describes the boundary between the official MAGMA Open API V2, the TernakSiaga backend, and the normalized DTO consumed by the application. It does not replace `docs/API_CONTRACT.md`; that file remains the internal Next.js ↔ FastAPI contract.

## 1. Purpose and scope

TernakSiaga uses MAGMA as evidence for a logistics decision-support workflow. It is not an official PVMBG warning channel and never issues an automatic evacuation order. This phase aligns documentation only. Phase 1 remains mock-first and live access stays gated by Nafis, NDA, official access, quota, and payload verification.

The integration must preserve the original source text and provenance. Normalization happens only inside the backend adapter; frontend and the pure solver do not depend on upstream field names.

## 2. Official documentation boundary

The PDF documents a base URL of `https://vsi.esdm.go.id/data` (p. 2). Hazard-domain `/api/v2/**` endpoints use a Bearer token. The public Geospatial API and CAP endpoints do not require a token (pp. 1, 45–51). The examples in this document are illustrative shapes derived from the field tables, not captured production payloads.

## 3. Endpoint inventory and MVP priority

| Official endpoint | Auth | Shape / relevant fields | Priority | PDF |
|---|---|---|---|---|
| `POST /api/login/stakeholder` | `app_id` + `secret_key` query; returns token metadata | `{token,type,days_remaining,expired_at}`; errors 401/403/429 | P0 gate | 2–3 |
| `GET /api/v2/volcano/list` | Bearer | Plain JSON array; `ga_code`, `ga_nama_gapi`, `ga_lat_gapi`, `ga_lon_gapi`, `ga_status`, administrative/elevation fields, `has_vona`, `url` | P0 | 8 |
| `GET /api/v2/volcano/list/status` | Bearer | `url`, `latest[]` grouped by level with `level`, `status`, `jumlah`, `daftar_gunungapi` | Supporting | 8–9 |
| `GET /api/v2/volcano/list/status-date` | Bearer | Same level grouping; each volcano has `name` and effective `date` | Supporting | 9 |
| `GET /api/v2/volcano/var` | Bearer | Plain array; one latest VAR per volcano | P0 | 12 |
| `GET /api/v2/volcano/var/{code}` | Bearer | Paginated `{data,links,meta}`; newest-first VAR history, optional `page` | P0 | 13 |
| `GET /api/v2/volcano/var/{code}/{noticenumber}` | Bearer | One VAR; 404 if pair not found | P0 | 13–14 |
| `GET /api/v2/volcano/var/filter` | Bearer | Legacy flat pagination beside `data`; `code`, `start_date`, `end_date`, `page` | Conditional | 14 |
| `GET /api/v2/press-release` | Bearer | Paginated metadata; `search`, `page`, `limit`, `volcode`, date range | Supporting | 5–6 |
| `GET /api/v2/press-release/{route}` | Bearer | Detail with HTML `content`; 404 if route missing and view count increments | Out of P0 | 7 |
| `GET /api/v2/geohazard-dashboard/rektek` | Bearer | Plain object with nullable `lapsus`, `gerakan-tanah`, `analisis-geologi` summaries | Supporting only | 42 |
| `GET /api/public/geohazard/my-location` | None | Point-in-polygon; `lat`, `lng`; `data` contains administrative and hazard objects | Conditional P0 | 45–47 |
| `GET /api/public/geohazard/map-layer/wms` | None | WMS operations: `GetMap`/`GetLegendGraphic` return image bytes; `GetFeatureInfo` response format depends on requested `info_format` | Visualization only | 48 |
| `GET /api/public/geohazard/map-layer/layers` | None | Workspaces plus empty public layer list; full names via official channel | Supporting | 49 |

Pagination is not interchangeable: VAR-by-code uses `links`/`meta`, while VAR-filter exposes flat pagination fields. Volcano list has no wrapper or pagination. The adapter must retain these distinctions while converting to internal DTOs.

## 4. Authentication and token lifecycle

The official login uses query parameters `app_id` (UUID) and `secret_key` (p. 2). The returned token follows the app subscription period, not a fixed one-hour token TTL. `expired_at` ends at 00:00 UTC (07:00 WIB) on the following day; disabled/revoked credentials can end validity earlier. A successful login is limited to one per app ID per hour; failed attempts are limited to ten per hour, with `Retry-After` on 429 (p. 3).

TernakSiaga deliberately remains stricter: reserve and persist at most one login attempt per hour, including failure, timeout, restart, and concurrency. Persist `last_login_attempt_at` before network I/O, reuse encrypted tokens, and never retry login in a loop. A timeout or 5xx is not evidence that a token expired. Interpret 401, 403, and 429 according to the documented context; do not collapse them into one expiry path.

The MAGMA bearer token is never the internal application JWT. Credentials and tokens stay server-side, are not placed in URLs beyond the upstream login boundary, and are excluded from logs, fixtures, client responses, and AI prompts.

## 5. Rate limits and request budget

All `/api/v2` requests are counted per app ID: 60 requests/minute and 5,000 requests/day, with daily reset at 00:00 UTC (07:00 WIB). Exceeding either limit returns 429 and `Retry-After`; the request is not served or counted (p. 4). The public Location Awareness endpoint has a separate limit of 60 requests/second per caller IP (p. 47).

Internal policy remains more conservative: cache-first reads, controlled refresh, shared pacing of at least three seconds where polling is involved, bounded concurrency, request timeout, and no retry storm. Exact cache TTL is an application policy, not an upstream reporting cadence. VAR cadence is 24 hours for Level I/II and six hours for Level III/IV (p. 11); this must not be mistaken for the internal freshness TTL.

## 6. Volcano reference and VAR mapping

The reference adapter obtains the official code from `/api/v2/volcano/list`; it must not infer a code from a name or use `DEMO-MERAPI` outside synthetic fixtures. The documented reference fields map as follows:

| Official field | Normalized destination | Rule |
|---|---|---|
| `ga_code` | `MagmaSnapshot.volcano_code` | Preserve exact official code; fixture code is synthetic only. |
| `ga_nama_gapi` | `volcano_name` | Preserve source text. |
| `ga_lat_gapi`, `ga_lon_gapi` | `volcano_lat`, `volcano_lng` | Validate finite coordinates and keep lon/lat semantics explicit. |
| `ga_status` | `status_level` | Map integer 1–4 to the existing DTO string without changing official meaning: `1 → Level I (Normal)`, `2 → Level II (Waspada)`, `3 → Level III (Siaga)`, `4 → Level IV (Awas)`. Preserve the source integer in adapter provenance if needed; do not reinterpret or reorder levels. |
| `ga_prov_gapi`, `ga_kab_gapi`, `ga_elev_gapi`, `url` | source/provenance extension or adapter metadata | Do not add shared DTO fields in this phase. |
| `gunung_api.code`, `.nama`, `.status`, `.koordinat.*` | same normalized identity/location | Used by VAR responses. |
| `laporan_terakhir.noticenumber`, `.tanggal` | latest report metadata | Preserve the date in `SourceMeta.published_date`; do not invent publication time. |

The VAR report describes monitoring and a recommendation, but the PDF field table for the latest-report shape does not explicitly name the recommendation field (pp. 11–14). Therefore `recommendation_text` remains nullable and its exact upstream field is **PENDING LIVE PAYLOAD VERIFICATION**. No `recommendation`, `rekomendasi`, geometry field, or publication timestamp may be invented. A verified `laporan_terakhir.tanggal` is date-only; the internal DTO carries it as `published_date` and leaves `published_at` null unless the source later provides a timestamp.

## 7. Location Awareness

`GET /api/public/geohazard/my-location?lat=...&lng=...` is a public point-in-polygon lookup. Latitude must be within `-11.5..6.5`, longitude within `94.5..141.5`; missing or out-of-range values return 400 (p. 45). The documented result includes `data.provinsi`, `data.kab_kota`, `volcano`, `volcano_advisory`, `ground_movement`, `earthquake`, and `tsunami`.

For `volcano`, preserve `namobj`, `indga`, and `remark`, then match `namobj` against the verified volcano reference by explicit normalized identity. A missing or ambiguous identity cannot be linked to the pilot and becomes `UNKNOWN`. Only `indga` 1–3 is a KRB level. `volcano_advisory` is a modelled/predicted overlay, may have `indga=0`, and is not a KRB level; preserve its remark/disclaimer instead of relabelling it. Feature IDs are pass-through map identifiers, not official volcano codes. `volcano=null` is no mapped feature, not proof of safety.

The server queries using stored entity coordinates. The normalized evidence must retain verified volcano identity matching, KRB level, official `remark`, advisory object/disclaimer, and source metadata. Missing, stale, invalid, failed, or ambiguous identity/evidence becomes `UNKNOWN` and requires manual review. Location Awareness is parallel context, not current-activity recommendation, eligibility, priority, evacuation authorization, or a hard solver constraint. Existing `LocationEvidence`, `KrbRecord`, `extractor.py`, and `planning_state.py` remain compatible; remark/advisory retention is a minimal DTO gap proposal for later team approval, not a Phase 0 implementation change.

## 8. WMS and geometry limitations

The WMS proxy supports version 1.1.1, `GetMap`, `GetFeatureInfo`, and `GetLegendGraphic`. `GetMap` and `GetLegendGraphic` return image bytes. `GetFeatureInfo` is a query operation whose response depends on the requested `info_format`; do not assume it is an image or GeoJSON without verifying that format. The service requires `srs`, `tiled=true`, and a grid-aligned `bbox` for map requests (p. 48). `GetCapabilities` is disabled by default, and the public layers endpoint returns workspaces while full layer names are supplied through an official channel (p. 49).

Consequently, WMS cannot by itself populate `geometry_geojson`. Keep `geometry_geojson` nullable until an official, authorized, machine-readable geometry source is verified. Preserve the existing extractor paths: official geometry only with verified geometry evidence; regex extraction from original recommendation text; otherwise manual-only. Never synthesize a polygon and label it official.

## 9. Internal DTO and cache compatibility

No internal endpoint, request/response schema, status, error envelope, auth role, or solver contract changes in this phase. `MagmaSnapshot.recommendation_text` and `geometry_geojson` remain nullable. `SourceMeta` carries mode, attribution, source reference, fetched time, publication time only when supplied, and freshness. GET endpoints read cache/database; upstream calls occur only through controlled refresh.

`LIVE`, `HISTORICAL`, and `MOCK` source modes remain isolated from `VERIFIED_FIELD`/`SIMULATION` inventory modes. `OPERATIONAL` is allowed only for live official evidence plus verified field data. No live-to-mock silent fallback exists. Relevant content changes invalidate planning state atomically through the existing planning boundary; identical fetches and unrelated volcanoes do not stale the pilot.

## 10. Error handling and attribution

Preserve original status and recommendation text. Handle 401, 403, 404, 429, timeout, and 5xx without leaking credentials or upstream internals. 429 honors `Retry-After`; timeout/5xx uses cache or `UNAVAILABLE` and does not trigger automatic login. Public geospatial 400 is input/country-range validation, not authentication.

Live/historical screens show `MAGMA Indonesia, PVMBG`, source publication/update time when available, `fetched_at`, freshness, and the disclaimer: `TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis.` Mock data shows `SIMULASI — bukan data resmi MAGMA` and no PVMBG attribution.

## 11. Testing and controlled live verification

Local and CI tests use mock transport and synthetic fixtures only. Cover login reservation/concurrency/restart, token reuse, 401/403/429, both pagination shapes, nullable recommendation, Location Awareness UNKNOWN cases, KRB/advisory distinction, WMS non-GeoJSON handling, source modes, freshness, and planning invalidation. No test may contact PVMBG.

Before any live request, Nafis must verify official access/NDA, secret handling, quota, allowlist, and minimum request scope. A controlled authorized smoke test may then verify the official pilot code and actual payload mapping with the smallest permitted request; these items are outputs of that gate, not impossible prerequisites to the first request. The smoke-test gate is separate from the operational LIVE gate, which additionally requires reviewed mappings, tests, attribution/freshness behavior, retention/distribution permission, and an approved deployment. Do not probe, scrape, scan, fuzz, load-test, or discover undocumented endpoints.

## 12. Roadmap and unresolved items

**Phase 1 — Backend Core & MAGMA Integration:** mock-first auth/token guard, encrypted token persistence, reference adapter, VAR adapter, snapshot/cache/freshness, six mandatory new internal endpoints — two authentication endpoints and four MAGMA Core endpoints — and contract tests. Start coordination with Echa for atomic material snapshot invalidation at this phase.

**Phase 2 — Location Awareness & System Integration:** extend the already-coordinated planning invalidation with Location Evidence integration, KRB/advisory normalization, frontend integration, E2E, and optional P1 portal. Phase 2 does not defer the Phase 1 invalidation boundary.

Unresolved: exact live VAR recommendation key, pilot's official code, permitted storage/retention of restricted payloads, authorized WMS layer names, and any DTO extension for advisory/remark. These are controlled verification or team-approval items, not assumptions.
