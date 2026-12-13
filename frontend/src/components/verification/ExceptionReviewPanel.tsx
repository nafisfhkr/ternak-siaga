"use client";

import { useState } from "react";
import { SpatialRelationBadge } from "@/components/StatusBadge";
import { formatReviewReasonCode, INPUT_BOUNDS } from "@/lib/contractUtils";
import { getUserMessage } from "@/lib/userMessages";
import type {
  EntityAssessment,
  EvaluateResponse,
  ReviewItem,
} from "@/lib/types";

export interface DecisionDraft {
  action: "INCLUDE" | "EXCLUDE" | "CONFIRM";
  priority: 1 | 2 | 3 | null;
  reason: string;
  validHours: number;
  inspected: boolean;
  overrideReusable: boolean;
}

interface ExceptionReviewPanelProps {
  evaluation: EvaluateResponse;
  drafts: Record<string, DecisionDraft>;
  directiveConfirmed: boolean;
  directiveNote: string;
  submitting: boolean;
  onDraftChange: (itemKey: string, next: DecisionDraft) => void;
  onDirectiveConfirmedChange: (checked: boolean) => void;
  onDirectiveNoteChange: (note: string) => void;
  onSubmit: () => void;
}

function getItemLabel(item: ReviewItem, evaluation: EvaluateResponse): string {
  if (item.entity_type === "GROUP") {
    const g = evaluation.inventory.groups.find((x) => x.id === item.entity_id);
    if (!g) return item.item_key;
    if (g.verified_count === 0 && !g.is_ready) {
      return `${g.name} · Menunggu laporan peternak`;
    }
    return `${g.name} · ${g.verified_count} ekor`;
  }
  if (item.entity_type === "VEHICLE") {
    const v = evaluation.inventory.vehicles.find((x) => x.id === item.entity_id);
    return v
      ? `${v.label} · kapasitas ${v.total_effective_capacity} ekor`
      : item.item_key;
  }
  if (item.entity_type === "SHELTER") {
    const s = evaluation.inventory.shelters.find((x) => x.id === item.entity_id);
    return s ? `${s.name} · sisa ${s.remaining_capacity} ekor` : item.item_key;
  }
  if (item.entity_type === "EXCLUSIONS") {
    return `Aturan Pengecualian (${evaluation.inventory.exclusions.length} aturan)`;
  }
  return "Arahan Operasional Petugas";
}

function getSpatialAssessment(
  item: ReviewItem,
  evaluation: EvaluateResponse
): EntityAssessment | null {
  if (item.entity_type === "GROUP" && item.entity_id !== null) {
    return (
      evaluation.group_assessments.find((a) => a.entity_id === item.entity_id) ??
      null
    );
  }
  if (item.entity_type === "SHELTER" && item.entity_id !== null) {
    return (
      evaluation.shelter_assessments.find(
        (a) => a.entity_id === item.entity_id
      ) ?? null
    );
  }
  return null;
}

function isEntityBlockedFromInclude(
  item: ReviewItem,
  evaluation: EvaluateResponse
): string | null {
  if (item.entity_type === "GROUP") {
    const g = evaluation.inventory.groups.find((x) => x.id === item.entity_id);
    if (g && g.verified_count === 0 && !g.is_ready) {
      return "Belum ada laporan jumlah & titik kumpul dari peternak (otomatis dilewati).";
    }
    if (g && !g.is_ready) {
      return "Belum siap di titik kumpul (otomatis dilewati).";
    }
  }
  if (item.entity_type === "VEHICLE") {
    const v = evaluation.inventory.vehicles.find((x) => x.id === item.entity_id);
    if (v && (!v.is_available || v.total_effective_capacity <= 0)) {
      return "Armada tidak tersedia atau kapasitas 0 (otomatis dilewati).";
    }
  }
  if (item.entity_type === "SHELTER") {
    const s = evaluation.inventory.shelters.find((x) => x.id === item.entity_id);
    if (s && (!s.is_verified || s.remaining_capacity <= 0)) {
      return "Shelter belum terverifikasi atau penuh (otomatis dilewati).";
    }
  }
  return null;
}

type ReviewCategory = "GROUP" | "VEHICLE" | "SHELTER" | "OTHER";

const CATEGORY_TABS: Array<{ key: ReviewCategory; label: string }> = [
  { key: "GROUP", label: "Kelompok" },
  { key: "VEHICLE", label: "Armada" },
  { key: "SHELTER", label: "Shelter" },
  { key: "OTHER", label: "Aturan" },
];

function getItemCategory(item: ReviewItem): ReviewCategory {
  if (item.entity_type === "GROUP") return "GROUP";
  if (item.entity_type === "VEHICLE") return "VEHICLE";
  if (item.entity_type === "SHELTER") return "SHELTER";
  return "OTHER";
}

export function ExceptionReviewPanel({
  evaluation,
  drafts,
  directiveConfirmed,
  directiveNote,
  submitting,
  onDraftChange,
  onDirectiveConfirmedChange,
  onDirectiveNoteChange,
  onSubmit,
}: ExceptionReviewPanelProps) {
  const [showReusable, setShowReusable] = useState(false);
  const [activeCategory, setActiveCategory] = useState<ReviewCategory>("GROUP");
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>(
    {}
  );

  const needsReviewItems = evaluation.review_items.filter(
    (item) => item.status === "NEEDS_REVIEW"
  );
  const reusableItems = evaluation.review_items.filter(
    (item) => item.status === "REUSABLE"
  );
  const inspectedCount = needsReviewItems.filter(
    (i) => drafts[i.item_key]?.inspected
  ).length;
  const allInspected =
    needsReviewItems.length > 0 && inspectedCount === needsReviewItems.length;

  const availableTabs = CATEGORY_TABS.map((t) => {
    const items = needsReviewItems.filter((i) => getItemCategory(i) === t.key);
    const done = items.filter((i) => drafts[i.item_key]?.inspected).length;
    return { ...t, items, done, total: items.length };
  }).filter((t) => t.total > 0);

  const currentTab =
    availableTabs.find((t) => t.key === activeCategory) ??
    availableTabs[0] ??
    null;

  const nextIncompleteTab = currentTab
    ? (availableTabs.find(
        (t) => t.key !== currentTab.key && t.done < t.total
      ) ?? null)
    : null;

  function renderChecklistRow(item: ReviewItem, forceExpanded: boolean) {
    const draft = drafts[item.item_key];
    if (!draft) return null;

    const label = getItemLabel(item, evaluation);
    const spatial = getSpatialAssessment(item, evaluation);
    const forcedExcludeReason = isEntityBlockedFromInclude(item, evaluation);
    const isMetaDirective =
      item.entity_type === "EXCLUSIONS" || item.entity_type === "DIRECTIVE";
    const showPriority =
      item.entity_type === "GROUP" &&
      !forcedExcludeReason &&
      draft.action === "INCLUDE";
    const noteOpen =
      Boolean(expandedNotes[item.item_key]) || !draft.reason.trim();

    const krbLabel =
      spatial?.location_evidence &&
      spatial.location_evidence.krb_records.length > 0
        ? spatial.location_evidence.krb_records.map((r) => r.label).join(", ")
        : null;

    return (
      <div
        key={item.item_key}
        className={`py-3.5 transition-colors first:pt-1 last:pb-1 ${
          !draft.inspected && forceExpanded ? "bg-[#FEFBEB]/45 -mx-2 rounded-xl px-2" : ""
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          {/* Left: Checkbox + Name + Inline MAGMA Distance & Spatial Badge */}
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <input
              type="checkbox"
              aria-label={`Tandai ${label} sudah diperiksa`}
              checked={draft.inspected}
              onChange={(e) =>
                onDraftChange(item.item_key, {
                  ...draft,
                  inspected: e.target.checked,
                })
              }
              className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded accent-[#063B36]"
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-[#11221E]">{label}</p>
                {spatial && (
                  <SpatialRelationBadge relation={spatial.spatial_relation} />
                )}
              </div>

              {/* Inline Distance, Bearing & KRB right under the entity name */}
              {spatial && (
                <p className="mt-1 text-xs text-[#4F5D58] tabular-nums">
                  {spatial.distance_to_volcano_km !== null
                    ? `${spatial.distance_to_volcano_km.toFixed(1)} km dari puncak`
                    : "Jarak puncak belum tersedia"}
                  {spatial.bearing_from_volcano
                    ? ` · Arah ${spatial.bearing_from_volcano}`
                    : ""}
                  {krbLabel ? ` · KRB: ${krbLabel}` : ""}
                </p>
              )}

              <p className="mt-0.5 text-[11.5px] text-[#7E8B86]">
                {forcedExcludeReason ??
                  (item.reason_codes.length > 0
                    ? item.reason_codes.map(formatReviewReasonCode).join(" · ")
                    : item.status === "REUSABLE"
                      ? "Mengubah keputusan sebelumnya"
                      : "Cocokkan terhadap rekomendasi MAGMA")}
              </p>
            </div>
          </div>

          {/* Right: Compact inline Decision + Priority + Note toggle */}
          <div className="flex flex-wrap items-center gap-2 pl-7 sm:shrink-0 sm:pl-0">
            {isMetaDirective ? (
              <span className="rounded-xl bg-[#F3F5F0] px-3 py-1.5 text-xs font-semibold text-[#11221E]">
                Konfirmasi
              </span>
            ) : (
              <select
                aria-label={`Keputusan untuk ${label}`}
                value={forcedExcludeReason ? "EXCLUDE" : draft.action}
                disabled={Boolean(forcedExcludeReason)}
                onChange={(e) => {
                  const nextAction = e.target.value as "INCLUDE" | "EXCLUDE";
                  onDraftChange(item.item_key, {
                    ...draft,
                    action: nextAction,
                    priority:
                      item.entity_type === "GROUP" && nextAction === "INCLUDE"
                        ? (draft.priority ?? 2)
                        : null,
                  });
                }}
                className="h-9 rounded-xl border border-[#DCE2D8] bg-white px-2.5 text-xs font-semibold text-[#11221E] disabled:opacity-55"
              >
                <option value="INCLUDE">Sertakan</option>
                <option value="EXCLUDE">Lewati</option>
              </select>
            )}

            {showPriority && (
              <select
                aria-label={`Prioritas untuk ${label}`}
                value={draft.priority ?? 2}
                onChange={(e) =>
                  onDraftChange(item.item_key, {
                    ...draft,
                    priority: Number(e.target.value) as 1 | 2 | 3,
                  })
                }
                className="h-9 rounded-xl border border-[#DCE2D8] bg-white px-2.5 text-xs font-semibold text-[#063B36]"
              >
                <option value={3}>P3 Mendesak</option>
                <option value={2}>P2 Sedang</option>
                <option value={1}>P1 Normal</option>
              </select>
            )}

            <button
              type="button"
              onClick={() =>
                setExpandedNotes((prev) => ({
                  ...prev,
                  [item.item_key]: !noteOpen,
                }))
              }
              className="cursor-pointer px-1.5 text-[11.5px] font-semibold text-[#5C6B66] hover:text-[#063B36]"
            >
              {noteOpen ? "Tutup" : "Catatan"}
            </button>

            {!forceExpanded && (
              <button
                type="button"
                onClick={() =>
                  onDraftChange(item.item_key, {
                    ...draft,
                    overrideReusable: false,
                  })
                }
                className="cursor-pointer text-[11.5px] font-semibold text-[#8F1D1D] hover:underline"
              >
                Batal
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Note & Expiry */}
        {noteOpen && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 pl-7 sm:grid-cols-[1fr_120px]">
            <input
              type="text"
              required
              maxLength={INPUT_BOUNDS.MAX_NOTE_LEN}
              value={draft.reason}
              onChange={(e) =>
                onDraftChange(item.item_key, {
                  ...draft,
                  reason: e.target.value,
                })
              }
              placeholder="Catatan dasar keputusan lapangan"
              className="h-9 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-xs text-[#11221E]"
            />
            <select
              aria-label="Masa berlaku keputusan"
              value={draft.validHours}
              onChange={(e) =>
                onDraftChange(item.item_key, {
                  ...draft,
                  validHours: Number(e.target.value),
                })
              }
              className="h-9 w-full rounded-xl border border-[#DCE2D8] bg-white px-2.5 text-xs text-[#11221E] tabular-nums"
            >
              <option value={2}>Berlaku 2 jam</option>
              <option value={4}>Berlaku 4 jam</option>
              <option value={8}>Berlaku 8 jam</option>
            </select>
          </div>
        )}
      </div>
    );
  }

  const overriddenReusable = reusableItems.filter(
    (i) => drafts[i.item_key]?.overrideReusable
  );
  const untouchedReusable = reusableItems.filter(
    (i) => !drafts[i.item_key]?.overrideReusable
  );

  return (
    <section
      className="space-y-5"
      aria-label="Checklist komando penyelarasan rencana"
    >
      {/* Card 1: Compact Command Checklist */}
      <div className="ap-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="ap-section-kicker">
              Checklist Penyelarasan (Ikutkan &amp; Prioritas)
            </h2>
            <p className="mt-1 text-xs text-[#7E8B86]">
              Centang tiap item setelah memeriksa jarak terhadap rekomendasi
              MAGMA di kiri, lalu tentukan apakah disertakan dan prioritasnya.
            </p>
          </div>
          {needsReviewItems.length > 0 && (
            <span
              className={`px-pill tabular-nums ${
                allInspected ? "" : "px-pill-stale"
              }`}
            >
              {inspectedCount}/{needsReviewItems.length} dicek
            </span>
          )}
        </div>

        {/* Category Tabs so long checklists stay compact alongside sticky MAGMA panel */}
        {availableTabs.length > 1 && currentTab && (
          <div
            className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F3F5F0] p-1.5 sm:inline-flex sm:w-auto sm:flex-wrap"
            role="tablist"
            aria-label="Kategori checklist verifikasi"
          >
            {availableTabs.map((tab) => {
              const selected = tab.key === currentTab.key;
              const tabDone = tab.done === tab.total;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveCategory(tab.key)}
                  className={`inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                    selected
                      ? "bg-[#063B36] text-white shadow-xs"
                      : "text-[#5C6B66] hover:text-[#11221E]"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      selected
                        ? tabDone
                          ? "bg-[#5B8731] text-white"
                          : "bg-white/20 text-white"
                        : tabDone
                          ? "bg-[#E7F0E2] text-[#1C4A21]"
                          : "bg-[#E6EAE1] text-[#4F5D58]"
                    }`}
                  >
                    {tab.done}/{tab.total}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-4 divide-y divide-[#EDF0E9] lg:max-h-[520px] lg:overflow-y-auto lg:pr-1">
          {needsReviewItems.length === 0 ? (
            <div className="rounded-2xl bg-[#F3F5F0] p-4 text-xs text-[#063B36]">
              Seluruh data kelompok, armada, dan shelter sudah selaras dengan
              rekomendasi MAGMA — tinggal konfirmasi arahan di bawah lalu hitung
              rencana.
            </div>
          ) : (
            (currentTab ? currentTab.items : needsReviewItems).map((item) =>
              renderChecklistRow(item, true)
            )
          )}
        </div>

        {/* Quick next-category jump when current tab is 100% checked */}
        {currentTab &&
          currentTab.done === currentTab.total &&
          nextIncompleteTab && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#EEF5EA] px-3.5 py-2.5 text-xs text-[#1C4A21]">
              <span>
                Semua item <strong>{currentTab.label}</strong> sudah diperiksa.
              </span>
              <button
                type="button"
                onClick={() => setActiveCategory(nextIncompleteTab.key)}
                className="cursor-pointer whitespace-nowrap font-bold text-[#063B36] hover:underline"
              >
                Lanjut ke {nextIncompleteTab.label} ({nextIncompleteTab.done}/
                {nextIncompleteTab.total}) →
              </button>
            </div>
          )}

        {overriddenReusable.length > 0 && (
          <div className="mt-4 divide-y divide-[#EDF0E9] border-t border-[#EDF0E9] pt-4">
            <p className="pb-2 text-xs font-semibold text-[#11221E]">
              Perubahan Keputusan Sebelumnya
            </p>
            {overriddenReusable.map((item) => renderChecklistRow(item, false))}
          </div>
        )}

        {reusableItems.length > 0 && (
          <div className="mt-4 border-t border-[#EDF0E9] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#7E8B86]">
                <strong className="font-semibold text-[#11221E]">
                  {untouchedReusable.length} item lainnya
                </strong>{" "}
                sudah selaras dan dipakai otomatis.
              </p>
              <button
                type="button"
                onClick={() => setShowReusable((v) => !v)}
                className="cursor-pointer text-xs font-semibold text-[#063B36] hover:underline"
              >
                {showReusable ? "Sembunyikan" : "Lihat & Ubah"}
              </button>
            </div>

            {showReusable && untouchedReusable.length > 0 && (
              <div className="mt-3 divide-y divide-[#EDF0E9] rounded-2xl border border-[#EDF0E9] px-4">
                {untouchedReusable.map((item) => {
                  const prev = item.previous_decision;
                  const spatial = getSpatialAssessment(item, evaluation);
                  return (
                    <div
                      key={item.item_key}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#11221E]">
                          {getItemLabel(item, evaluation)}
                        </p>
                        <p className="mt-0.5 truncate text-[#7E8B86] tabular-nums">
                          {prev?.action === "EXCLUDE"
                            ? "Dilewati"
                            : prev?.action === "CONFIRM"
                              ? "Dikonfirmasi"
                              : `Disertakan${prev?.priority ? ` (P${prev.priority})` : ""}`}
                          {spatial?.distance_to_volcano_km != null
                            ? ` · ${spatial.distance_to_volcano_km.toFixed(1)} km`
                            : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const existing = drafts[item.item_key];
                          if (existing) {
                            onDraftChange(item.item_key, {
                              ...existing,
                              overrideReusable: true,
                              inspected: true,
                            });
                          }
                        }}
                        className="cursor-pointer font-semibold text-[#063B36] hover:underline"
                      >
                        Ubah
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Card 2: Directive Confirmation & Run Optimization */}
      <div className="ap-card p-4 sm:p-6">
        <h3 className="ap-section-kicker">Konfirmasi Arahan &amp; Hitung</h3>
        <div className="mt-3.5 space-y-3.5">
          <div>
            <label
              htmlFor="directive-note"
              className="block text-xs font-semibold text-[#11221E]"
            >
              Catatan Arahan Koordinator
            </label>
            <textarea
              id="directive-note"
              rows={2}
              required
              maxLength={INPUT_BOUNDS.MAX_NOTE_LEN}
              value={directiveNote}
              onChange={(e) => onDirectiveNoteChange(e.target.value)}
              placeholder="mis. Koordinasi BPBD setempat atau penyesuaian pasca laporan kelompok baru"
              className="mt-1.5 w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] p-3 text-sm text-[#11221E] focus:bg-white"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#11221E]">
            <input
              type="checkbox"
              checked={directiveConfirmed}
              onChange={(e) => onDirectiveConfirmedChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#063B36]"
            />
            <span>
              Saya sudah meninjau rekomendasi MAGMA dan menetapkan keputusan di
              atas; jalankan optimasi alokasi armada &amp; shelter.
            </span>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EDF0E9] pt-4">
          {!evaluation.can_confirm ? (
            <p className="text-xs font-medium text-[#8F1D1D]">
              Tombol terkunci:{" "}
              {evaluation.blockers[0]
                ? getUserMessage(evaluation.blockers[0].code)
                : "bukti MAGMA belum memenuhi syarat."}
            </p>
          ) : (
            <p className="text-xs text-[#7E8B86]">
              Solver CP-SAT otomatis memaksimalkan sapi terselamatkan sesuai
              prioritas P3 → P2 → P1.
            </p>
          )}
          <button
            type="button"
            disabled={submitting || !evaluation.can_confirm}
            onClick={onSubmit}
            className="ap-btn h-11 w-full px-6 sm:w-auto"
          >
            {submitting ? "Menghitung Alokasi…" : "Hitung Rencana Evakuasi"}
          </button>
        </div>
      </div>
    </section>
  );
}
