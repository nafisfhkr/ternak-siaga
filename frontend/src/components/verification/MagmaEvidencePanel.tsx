"use client";

import { useState } from "react";
import { SpatialRelationBadge } from "@/components/StatusBadge";
import { splitTextWithHighlights } from "@/lib/contractUtils";
import type { EvaluateResponse, Highlight } from "@/lib/types";

interface MagmaEvidencePanelProps {
  evaluation: EvaluateResponse;
  locationAwarenessEnabled: boolean;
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
  refreshingLocations,
  onRefreshLocations,
}: MagmaEvidencePanelProps) {
  const [locTab, setLocTab] = useState<"groups" | "shelters">("groups");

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
    Boolean(liveAttribution) || evaluation.max_extracted_radius_km !== null;

  const activeList =
    locTab === "groups"
      ? evaluation.group_assessments.map((ga) => ({
          key: `ga-${ga.entity_id}`,
          name: groupMap.get(ga.entity_id) ?? `Kelompok #${ga.entity_id}`,
          relation: ga.spatial_relation,
          distanceKm: ga.distance_to_volcano_km,
          bearing: ga.bearing_from_volcano,
          note: ga.note,
          krb: ga.location_evidence,
        }))
      : evaluation.shelter_assessments.map((sa) => ({
          key: `sa-${sa.entity_id}`,
          name: shelterMap.get(sa.entity_id) ?? `Shelter #${sa.entity_id}`,
          relation: sa.spatial_relation,
          distanceKm: sa.distance_to_volcano_km,
          bearing: sa.bearing_from_volcano,
          note: sa.note,
          krb: sa.location_evidence,
        }));

  return (
    <section
      className="space-y-5 lg:sticky lg:top-6"
      aria-label="Bukti MAGMA dan konteks lokasi lereng"
    >
      {/* Card 1: Dark Forest-Teal Aurora Card — Official MAGMA Recommendation */}
      <div className="ap-aurora-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-white/70 uppercase">
              Rekomendasi MAGMA
            </p>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-white">
              {snapshot?.volcano_name ?? "Aktivitas Gunung Api"}
            </h2>
          </div>

          {snapshot?.status_level && (
            <span className="inline-flex rounded-full bg-[#F7DF6B] px-3 py-1 text-[11px] font-bold text-[#11221E]">
              {snapshot.status_level}
            </span>
          )}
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
            {liveAttribution && <span>{liveAttribution}</span>}
            {evaluation.max_extracted_radius_km !== null && (
              <span className="font-semibold text-[#F7DF6B]">
                Radius kutipan maks {evaluation.max_extracted_radius_km} km
              </span>
            )}
          </div>
        )}
      </div>

      {/* Card 2: Compact Hairline Distance & KRB Context */}
      <div className="ap-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="ap-section-kicker">Jarak &amp; Zona Lereng</h3>
          {locationAwarenessEnabled && (
            <button
              type="button"
              onClick={onRefreshLocations}
              disabled={refreshingLocations}
              className="cursor-pointer text-xs font-semibold text-[#063B36] hover:underline disabled:opacity-50"
            >
              {refreshingLocations ? "Memuat KRB…" : "Segarkan KRB"}
            </button>
          )}
        </div>

        <div
          className="mt-3 inline-flex rounded-xl bg-[#F3F5F0] p-1"
          role="tablist"
          aria-label="Filter konteks lokasi"
        >
          <button
            type="button"
            role="tab"
            aria-selected={locTab === "groups"}
            onClick={() => setLocTab("groups")}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
              locTab === "groups"
                ? "bg-[#063B36] text-white"
                : "text-[#7E8B86] hover:text-[#11221E]"
            }`}
          >
            Kelompok ({evaluation.group_assessments.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={locTab === "shelters"}
            onClick={() => setLocTab("shelters")}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
              locTab === "shelters"
                ? "bg-[#063B36] text-white"
                : "text-[#7E8B86] hover:text-[#11221E]"
            }`}
          >
            Shelter ({evaluation.shelter_assessments.length})
          </button>
        </div>

        <div className="mt-3 divide-y divide-[#EDF0E9]">
          {activeList.length === 0 ? (
            <p className="py-5 text-xs text-[#7E8B86]">
              Belum ada data koordinat pada kategori ini.
            </p>
          ) : (
            activeList.map((row) => {
              const krbSummary = row.krb
                ? row.krb.krb_records.length > 0
                  ? row.krb.krb_records.map((r) => r.label).join(", ")
                  : row.krb.note
                : null;

              return (
                <div key={row.key} className="py-3.5 first:pt-2 last:pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#11221E]">
                      {row.name}
                    </span>
                    <SpatialRelationBadge relation={row.relation} />
                  </div>

                  <p className="mt-1 text-xs text-[#7E8B86] tabular-nums">
                    {row.distanceKm !== null
                      ? `${row.distanceKm.toFixed(2)} km dari puncak`
                      : "Jarak belum tersedia"}
                    {row.bearing ? ` · Arah ${row.bearing}` : ""}
                  </p>

                  {krbSummary && (
                    <p className="mt-1 text-[11.5px] text-[#4F5D58]">
                      KRB: {krbSummary}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
