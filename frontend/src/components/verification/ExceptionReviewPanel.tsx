"use client";

import { useState } from "react";
import { formatReviewReasonCode, INPUT_BOUNDS } from "@/lib/contractUtils";
import type { EvaluateResponse, ReviewItem } from "@/lib/types";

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
    return g ? `${g.name} (${g.verified_count} ekor)` : item.item_key;
  }
  if (item.entity_type === "VEHICLE") {
    const v = evaluation.inventory.vehicles.find((x) => x.id === item.entity_id);
    return v
      ? `${v.label} (kapasitas ${v.total_effective_capacity} ekor)`
      : item.item_key;
  }
  if (item.entity_type === "SHELTER") {
    const s = evaluation.inventory.shelters.find((x) => x.id === item.entity_id);
    return s ? `${s.name} (sisa ${s.remaining_capacity} ekor)` : item.item_key;
  }
  if (item.entity_type === "EXCLUSIONS") {
    return `Aturan Pengecualian (${evaluation.inventory.exclusions.length} aturan)`;
  }
  return "Arahan Operasional Petugas";
}

function isEntityBlockedFromInclude(
  item: ReviewItem,
  evaluation: EvaluateResponse
): string | null {
  if (item.entity_type === "GROUP") {
    const g = evaluation.inventory.groups.find((x) => x.id === item.entity_id);
    if (g && !g.is_ready) return "Kelompok belum siap — wajib dikecualikan.";
  }
  if (item.entity_type === "VEHICLE") {
    const v = evaluation.inventory.vehicles.find((x) => x.id === item.entity_id);
    if (v && (!v.is_available || v.total_effective_capacity <= 0)) {
      return "Armada tidak tersedia atau kapasitas 0 — wajib dikecualikan.";
    }
  }
  if (item.entity_type === "SHELTER") {
    const s = evaluation.inventory.shelters.find((x) => x.id === item.entity_id);
    if (s && (!s.is_verified || s.remaining_capacity <= 0)) {
      return "Shelter belum terverifikasi atau kapasitas 0 — wajib dikecualikan.";
    }
  }
  return null;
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

  function renderDecisionEditor(item: ReviewItem, forceExpanded: boolean) {
    const draft = drafts[item.item_key];
    if (!draft) return null;

    const label = getItemLabel(item, evaluation);
    const forcedExcludeReason = isEntityBlockedFromInclude(item, evaluation);
    const isMetaDirective =
      item.entity_type === "EXCLUSIONS" || item.entity_type === "DIRECTIVE";
    const showPriority =
      item.entity_type === "GROUP" &&
      !forcedExcludeReason &&
      draft.action === "INCLUDE";

    return (
      <div
        key={item.item_key}
        className={`rounded-[18px] border p-4 transition-colors ${
          draft.inspected
            ? "border-[#D2DFC8] bg-white"
            : "border-[#E6EAE1] bg-[#F3F5F0]"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#11221E]">{label}</p>
            <p className="mt-0.5 text-xs text-[#7E8B86]">
              {item.reason_codes.length > 0
                ? item.reason_codes.map(formatReviewReasonCode).join(" · ")
                : item.status === "REUSABLE"
                  ? "Mengubah keputusan sebelumnya"
                  : "Perlu verifikasi petugas"}
            </p>
          </div>

          {!forceExpanded ? (
            <button
              type="button"
              onClick={() =>
                onDraftChange(item.item_key, {
                  ...draft,
                  overrideReusable: false,
                })
              }
              className="cursor-pointer text-xs font-semibold text-[#063B36] hover:underline"
            >
              Batalkan Ubah
            </button>
          ) : (
            <span
              className={`px-pill ${
                draft.inspected ? "" : "px-pill-stale"
              }`}
            >
              {draft.inspected ? "Terperiksa" : "Perlu dicek"}
            </span>
          )}
        </div>

        {forcedExcludeReason && (
          <p className="mt-2.5 rounded-xl bg-[#FDF4CF] px-3 py-1.5 text-xs font-medium text-[#6D5100]">
            {forcedExcludeReason}
          </p>
        )}

        <div
          className={`mt-3.5 grid grid-cols-1 gap-3 ${
            showPriority ? "sm:grid-cols-3" : "sm:grid-cols-2"
          }`}
        >
          <div>
            <label className="block text-[11px] font-semibold text-[#4F5D58]">
              Keputusan
            </label>
            {isMetaDirective ? (
              <select
                value={draft.action}
                onChange={(e) =>
                  onDraftChange(item.item_key, {
                    ...draft,
                    action: e.target.value as "CONFIRM",
                  })
                }
                className="mt-1 h-9 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-xs text-[#11221E]"
              >
                <option value="CONFIRM">Konfirmasi</option>
              </select>
            ) : (
              <select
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
                className="mt-1 h-9 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-xs text-[#11221E] disabled:opacity-60"
              >
                <option value="INCLUDE">Sertakan dalam rencana</option>
                <option value="EXCLUDE">Kecualikan</option>
              </select>
            )}
          </div>

          {showPriority && (
            <div>
              <label className="block text-[11px] font-semibold text-[#4F5D58]">
                Prioritas
              </label>
              <select
                value={draft.priority ?? 2}
                onChange={(e) =>
                  onDraftChange(item.item_key, {
                    ...draft,
                    priority: Number(e.target.value) as 1 | 2 | 3,
                  })
                }
                className="mt-1 h-9 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-xs text-[#11221E]"
              >
                <option value={3}>Tinggi (P3)</option>
                <option value={2}>Sedang (P2)</option>
                <option value={1}>Normal (P1)</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-[#4F5D58]">
              Masa Berlaku
            </label>
            <select
              value={draft.validHours}
              onChange={(e) =>
                onDraftChange(item.item_key, {
                  ...draft,
                  validHours: Number(e.target.value),
                })
              }
              className="mt-1 h-9 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-xs text-[#11221E] tabular-nums"
            >
              <option value={2}>2 jam</option>
              <option value={4}>4 jam</option>
              <option value={8}>8 jam</option>
            </select>
          </div>
        </div>

        <div className="mt-3">
          <label className="block text-[11px] font-semibold text-[#4F5D58]">
            Catatan Verifikasi
          </label>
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
            placeholder="Catat dasar kondisi lapangan atau arahan berwenang"
            className="mt-1 h-9 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 text-xs text-[#11221E]"
          />
        </div>

        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#11221E]">
          <input
            type="checkbox"
            checked={draft.inspected}
            onChange={(e) =>
              onDraftChange(item.item_key, {
                ...draft,
                inspected: e.target.checked,
              })
            }
            className="h-4 w-4 rounded accent-[#063B36]"
          />
          <span>Saya sudah memeriksa bukti item ini</span>
        </label>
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
      aria-label="Daftar verifikasi item dan arahan petugas"
    >
      {/* Card 1: Review Items + Collapsible Reusable Section */}
      <div className="ap-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="ap-section-kicker">Item Perlu Verifikasi</h2>
            <p className="mt-1 text-xs text-[#7E8B86]">
              Periksa tiap item terdampak berdasarkan rekomendasi di sisi kiri.
            </p>
          </div>
          {needsReviewItems.length > 0 && (
            <span
              className={`px-pill tabular-nums ${
                allInspected ? "" : "px-pill-neutral"
              }`}
            >
              {inspectedCount}/{needsReviewItems.length} diperiksa
            </span>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {needsReviewItems.length === 0 ? (
            <div className="rounded-2xl bg-[#F3F5F0] p-4 text-xs text-[#4F5D58]">
              Semua item saat ini masih memakai keputusan sebelumnya yang
              berlaku. Anda tetap dapat mengubahnya di bagian bawah jika ada
              pembaruan lapangan.
            </div>
          ) : (
            needsReviewItems.map((item) => renderDecisionEditor(item, true))
          )}
        </div>

        {overriddenReusable.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-[#EDF0E9] pt-4">
            <p className="text-xs font-semibold text-[#11221E]">
              Perubahan Keputusan Sebelumnya
            </p>
            {overriddenReusable.map((item) => renderDecisionEditor(item, false))}
          </div>
        )}

        {reusableItems.length > 0 && (
          <div className="mt-5 border-t border-[#EDF0E9] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#7E8B86]">
                <strong className="font-semibold text-[#11221E]">
                  {untouchedReusable.length} keputusan sebelumnya
                </strong>{" "}
                masih berlaku dan dipakai otomatis.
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
                  return (
                    <div
                      key={item.item_key}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#11221E]">
                          {getItemLabel(item, evaluation)}
                        </p>
                        <p className="mt-0.5 truncate text-[#7E8B86]">
                          {prev?.action === "EXCLUDE"
                            ? "Dikecualikan"
                            : prev?.action === "CONFIRM"
                              ? "Dikonfirmasi"
                              : `Disertakan${prev?.priority ? ` (P${prev.priority})` : ""}`}{" "}
                          — {prev?.reason ?? "Masih berlaku"}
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

      {/* Card 2: Unified Directive Confirmation & Run Solver Action */}
      <div className="ap-card p-6">
        <h3 className="ap-section-kicker">Arahan Operasional &amp; Hitung</h3>
        <p className="mt-1 text-xs text-[#7E8B86]">
          Catat dasar arahan petugas sebelum menjalankan perhitungan alokasi.
        </p>

        <div className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="directive-note"
              className="block text-xs font-semibold text-[#11221E]"
            >
              Catatan Arahan
            </label>
            <textarea
              id="directive-note"
              rows={2}
              required
              maxLength={INPUT_BOUNDS.MAX_NOTE_LEN}
              value={directiveNote}
              onChange={(e) => onDirectiveNoteChange(e.target.value)}
              placeholder="mis. Koordinasi BPBD setempat atau catatan latihan simulasi"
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
              Saya menyatakan seluruh item terdampak dan arahan operasional di
              atas sudah diperiksa.
            </span>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EDF0E9] pt-4">
          <p className="text-xs text-[#7E8B86]">
            Menyimpan verifikasi lalu menghitung alokasi armada &amp; shelter.
          </p>
          <button
            type="button"
            disabled={submitting || !evaluation.can_confirm}
            onClick={onSubmit}
            className="ap-btn h-11 px-6"
          >
            {submitting
              ? "Menyimpan & Menghitung…"
              : "Verifikasi & Hitung Rencana"}
          </button>
        </div>
      </div>
    </section>
  );
}
