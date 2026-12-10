"use client";

import {
  FreshnessBadge,
  PlanModeBadge,
  SpatialRelationBadge,
} from "@/components/StatusBadge";
import { splitTextWithHighlights } from "@/lib/contractUtils";
import type { EvaluateResponse, Highlight } from "@/lib/types";

interface MagmaEvidencePanelProps {
  evaluation: EvaluateResponse;
  locationAwarenessEnabled: boolean;
  refreshingLocations: boolean;
  onRefreshLocations: () => void;
}

const EXTRACTION_MODE_LABELS: Record<EvaluateResponse["extraction_mode"], string> = {
  OFFICIAL_GEOMETRY: "Jalur A — Geometri Resmi",
  REGEX_EXTRACTION: "Jalur B — Ekstraksi Pola Teks",
  MANUAL_ONLY: "Jalur C — Tinjauan Manual Penuh",
};

function highlightStyle(type: Highlight["entity_type"]): string {
  switch (type) {
    case "RADIUS_KM":
      return "rounded bg-[#FDF4CF] px-1 font-semibold text-[#664C00]";
    case "SECTOR":
      return "rounded bg-[#e7efcf] px-1 font-semibold text-[#063B36]";
    case "RIVER_AREA":
      return "rounded bg-[#dbeafe] px-1 font-semibold text-[#1e3a8a]";
  }
}

export function MagmaEvidencePanel({
  evaluation,
  locationAwarenessEnabled,
  refreshingLocations,
  onRefreshLocations,
}: MagmaEvidencePanelProps) {
  const snapshot = evaluation.snapshot;
  const sourceText = evaluation.source_text ?? snapshot?.recommendation_text ?? "";
  const segments = splitTextWithHighlights(sourceText, evaluation.highlights);

  const groupMap = new Map(
    evaluation.inventory.groups.map((g) => [g.id, g.name])
  );
  const shelterMap = new Map(
    evaluation.inventory.shelters.map((s) => [s.id, s.name])
  );

  return (
    <section className="space-y-5" aria-label="Bukti resmi MAGMA dan konteks lokasi">
      {/* Official MAGMA Text + Highlights */}
      <div className="px-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#11221E]">
            Bukti Sumber MAGMA &amp; Ekstraksi Teks
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {snapshot ? (
              <FreshnessBadge freshness={snapshot.source.freshness} />
            ) : (
              <FreshnessBadge freshness="UNAVAILABLE" />
            )}
            <PlanModeBadge mode={evaluation.plan_mode} />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#7E8B86]">
          <span className="px-pill px-pill-neutral">
            {EXTRACTION_MODE_LABELS[evaluation.extraction_mode]}
          </span>
          {evaluation.max_extracted_radius_km !== null && (
            <span className="px-pill px-pill-stale tabular-nums">
              Radius kutipan maks: {evaluation.max_extracted_radius_km} km
              (kandidat review)
            </span>
          )}
        </div>

        <div className="mt-4 rounded-2xl border border-[#EDF0E9] bg-white p-4">
          <p className="text-xs font-semibold tracking-wide text-[#063B36] uppercase">
            Teks Rekomendasi Asli ({snapshot?.source.attribution ?? snapshot?.source.source_label ?? "Tidak tersedia"})
          </p>
          {sourceText ? (
            <p className="mt-2 text-sm leading-relaxed text-[#11221E]">
              {segments.map((seg, idx) =>
                seg.highlight ? (
                  <mark
                    key={idx}
                    className={highlightStyle(seg.highlight.entity_type)}
                    title={seg.highlight.entity_type}
                  >
                    {seg.text}
                  </mark>
                ) : (
                  <span key={idx}>{seg.text}</span>
                )
              )}
            </p>
          ) : (
            <p className="mt-2 text-sm text-[#664C00]">
              Teks rekomendasi tidak tersedia. Tinjau secara manual dari kanal
              resmi PVMBG/BPBD.
            </p>
          )}

          {evaluation.highlights.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-[#EDF0E9] pt-3 text-[11px] text-[#7E8B86]">
              <span className="rounded bg-[#e7efcf] px-2 py-0.5 font-medium text-[#063B36]">
                Sektor arah
              </span>
              <span className="rounded bg-[#FDF4CF] px-2 py-0.5 font-medium text-[#664C00]">
                Radius jarak (km)
              </span>
              <span className="rounded bg-[#dbeafe] px-2 py-0.5 font-medium text-[#1e3a8a]">
                Sungai / wilayah
              </span>
            </div>
          )}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#7E8B86]">
          {evaluation.disclaimer}
        </p>
      </div>

      {/* Distance & Location Awareness (KRB) Context */}
      <div className="px-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#11221E]">
              Konteks Lokasi &amp; KRB (Terpisah dari Izin Operasional)
            </h3>
            <p className="text-xs text-[#7E8B86]">
              Jarak Haversine ke titik referensi gunung dan bukti KRB hanya
              sebagai bahan pertimbangan petugas. Status <code>OUTSIDE</code>{" "}
              bukan jaminan aman.
            </p>
          </div>
          {locationAwarenessEnabled && (
            <button
              type="button"
              onClick={onRefreshLocations}
              disabled={refreshingLocations}
              className="px-btn-secondary min-h-[36px] px-3.5 text-xs"
            >
              {refreshingLocations ? "Memuat KRB…" : "Segarkan Bukti KRB"}
            </button>
          )}
        </div>

        <div className="mt-4 space-y-2.5">
          {evaluation.group_assessments.map((ga) => {
            const name = groupMap.get(ga.entity_id) ?? `Kelompok #${ga.entity_id}`;
            const krb = ga.location_evidence;
            return (
              <div
                key={`ga-${ga.entity_id}`}
                className="rounded-2xl border border-[#EDF0E9] bg-white p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#11221E]">
                    {name}
                  </span>
                  <SpatialRelationBadge relation={ga.spatial_relation} />
                </div>

                <p className="mt-1 text-[#7E8B86] tabular-nums">
                  Jarak:{" "}
                  <strong>
                    {ga.distance_to_volcano_km !== null
                      ? `${ga.distance_to_volcano_km.toFixed(2)} km`
                      : "Tidak tersedia"}
                  </strong>
                  {ga.bearing_from_volcano
                    ? ` · Arah ${ga.bearing_from_volcano}`
                    : ""}
                </p>
                <p className="mt-1 text-[#11221E]">{ga.note}</p>

                {krb ? (
                  <div className="mt-2 rounded-xl bg-[#F3F5F0] px-3 py-2 text-[11px] text-[#5C6B66]">
                    <strong>Bukti KRB ({krb.status}):</strong>{" "}
                    {krb.krb_records.length > 0
                      ? krb.krb_records.map((r) => r.label).join(", ")
                      : krb.note}
                  </div>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[#664C00]">
                    Bukti lokasi KRB belum dimuat (UNKNOWN — tinjau manual).
                  </p>
                )}
              </div>
            );
          })}

          {evaluation.shelter_assessments.map((sa) => {
            const name =
              shelterMap.get(sa.entity_id) ?? `Shelter #${sa.entity_id}`;
            return (
              <div
                key={`sa-${sa.entity_id}`}
                className="rounded-2xl border border-[#EDF0E9] bg-white p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#11221E]">
                    {name}
                  </span>
                  <SpatialRelationBadge relation={sa.spatial_relation} />
                </div>
                <p className="mt-1 text-[#7E8B86] tabular-nums">
                  Jarak:{" "}
                  <strong>
                    {sa.distance_to_volcano_km !== null
                      ? `${sa.distance_to_volcano_km.toFixed(2)} km`
                      : "Tidak tersedia"}
                  </strong>
                  {sa.bearing_from_volcano
                    ? ` · Arah ${sa.bearing_from_volcano}`
                    : ""}
                </p>
                <p className="mt-1 text-[#11221E]">{sa.note}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
