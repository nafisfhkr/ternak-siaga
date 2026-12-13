"use client";

import { RefreshIcon } from "@/components/AppIcons";
import { SpatialRelationBadge } from "@/components/StatusBadge";
import { splitTextWithHighlights } from "@/lib/contractUtils";
import type { EvaluateResponse, Highlight } from "@/lib/types";

interface MagmaEvidencePanelProps {
  evaluation: EvaluateResponse;
  locationAwarenessEnabled: boolean;
  refreshingMagma?: boolean;
  onRefreshMagma?: () => void;
  refreshingLocations: boolean;
  onRefreshLocations: () => void;
}

function highlightClassOnDark(type: Highlight["entity_type"]): string {
  switch (type) {
    case "RADIUS_KM":
      return "rounded bg-[#F7DF6B]/25 px-1 font-semibold text-[#F7DF6B]";
    case "SECTOR":
      return "rounded bg-[#B4CD52]/25 px-1 font-semibold text-[#E8F6B8]";
    case "RIVER_AREA":
      return "rounded bg-white/20 px-1 font-semibold text-white";
  }
}

export function MagmaEvidencePanel({
  evaluation,
  locationAwarenessEnabled,
  refreshingMagma = false,
  onRefreshMagma,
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

  const liveAttribution = snapshot?.source.attribution ?? null;
  const showFooterMeta =
    Boolean(liveAttribution) ||
    evaluation.max_extracted_radius_km !== null ||
    locationAwarenessEnabled;

  const allLocations = [
    ...evaluation.group_assessments.map((ga) => ({
      key: `ga-${ga.entity_id}`,
      name: groupMap.get(ga.entity_id) ?? `Kelompok #${ga.entity_id}`,
      relation: ga.spatial_relation,
      distanceKm: ga.distance_to_volcano_km,
      bearing: ga.bearing_from_volcano,
    })),
    ...evaluation.shelter_assessments.map((sa) => ({
      key: `sa-${sa.entity_id}`,
      name: shelterMap.get(sa.entity_id) ?? `Shelter #${sa.entity_id}`,
      relation: sa.spatial_relation,
      distanceKm: sa.distance_to_volcano_km,
      bearing: sa.bearing_from_volcano,
    })),
  ];

  return (
    <section
      className="space-y-4 lg:sticky lg:top-6"
      aria-label="Rekomendasi MAGMA sebagai acuan penyelarasan"
    >
      {/* Official MAGMA Recommendation Card */}
      <div className="ap-aurora-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-white/70 uppercase">
              Acuan Rekomendasi MAGMA
            </p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-white">
              {snapshot?.volcano_name ?? "Aktivitas Gunung Api"}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {snapshot?.status_level && (
              <span className="inline-flex rounded-full bg-[#F7DF6B] px-3 py-1 text-[11px] font-bold text-[#11221E]">
                {snapshot.status_level}
              </span>
            )}
            {onRefreshMagma && (
              <button
                type="button"
                onClick={onRefreshMagma}
                disabled={refreshingMagma}
                title="Segarkan snapshot MAGMA"
                aria-label="Segarkan snapshot MAGMA"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white/12 text-white transition-colors hover:bg-white/22 disabled:opacity-50"
              >
                <RefreshIcon
                  className={`h-4 w-4 ${refreshingMagma ? "animate-spin" : ""}`}
                />
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-white/12 bg-white/8 p-4">
          {sourceText ? (
            <p className="text-[13.5px] leading-relaxed text-white/95">
              {segments.map((seg, idx) =>
                seg.highlight ? (
                  <mark
                    key={idx}
                    className={highlightClassOnDark(seg.highlight.entity_type)}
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
            <p className="text-sm leading-relaxed text-[#F7DF6B]">
              Teks rekomendasi tidak tersedia. Tinjau secara manual dari kanal
              resmi PVMBG/BPBD.
            </p>
          )}
        </div>

        {showFooterMeta && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-3 text-[11.5px] text-white/75 tabular-nums">
            <div className="flex flex-wrap items-center gap-2">
              {liveAttribution && <span>{liveAttribution}</span>}
              {evaluation.max_extracted_radius_km !== null && (
                <span className="font-semibold text-[#F7DF6B]">
                  Radius kutipan maks {evaluation.max_extracted_radius_km} km
                </span>
              )}
            </div>
            {locationAwarenessEnabled && (
              <button
                type="button"
                onClick={onRefreshLocations}
                disabled={refreshingLocations}
                className="cursor-pointer font-semibold text-[#F7DF6B] hover:underline disabled:opacity-50"
              >
                {refreshingLocations ? "Memuat KRB…" : "Segarkan KRB"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Clear Human-in-the-Loop Guidance + Collapsible Full Distance Table */}
      <div className="ap-card p-5 text-xs leading-relaxed text-[#5C6B66]">
        <p className="font-semibold text-[#11221E]">
          Pembagian Peran Koordinator &amp; Solver
        </p>
        <p className="mt-1.5">
          Anda menentukan kelompok mana yang boleh dijemput beserta
          prioritasnya (<strong>P3 → P2 → P1</strong>) sesuai kondisi lapangan
          dan rekomendasi MAGMA. Setelah itu, solver <strong>CP-SAT</strong>{" "}
          otomatis menghitung pembagian truk, shelter, serta sisa yang belum
          tertampung.
        </p>

        {allLocations.length > 0 && (
          <details className="mt-3 border-t border-[#EDF0E9] pt-3">
            <summary className="cursor-pointer font-semibold text-[#063B36] hover:underline">
              Lihat ringkasan jarak semua lokasi ({allLocations.length})
            </summary>
            <div className="mt-2.5 divide-y divide-[#EDF0E9]">
              {allLocations.map((row) => (
                <div
                  key={row.key}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#11221E]">
                      {row.name}
                    </p>
                    <p className="text-[11px] text-[#7E8B86] tabular-nums">
                      {row.distanceKm !== null
                        ? `${row.distanceKm.toFixed(1)} km`
                        : "Jarak belum tersedia"}
                      {row.bearing ? ` · ${row.bearing}` : ""}
                    </p>
                  </div>
                  <SpatialRelationBadge relation={row.relation} />
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </section>
  );
}
