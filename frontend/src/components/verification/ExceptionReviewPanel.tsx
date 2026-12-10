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
  onDraftChange: (itemKey: string, next: DecisionDraft) => void;
  onDirectiveConfirmedChange: (checked: boolean) => void;
  onDirectiveNoteChange: (note: string) => void;
}

function getItemLabel(item: ReviewItem, evaluation: EvaluateResponse): string {
  if (item.entity_type === "GROUP") {
    const g = evaluation.inventory.groups.find((x) => x.id === item.entity_id);
    return g ? `${g.group_code} — ${g.name} (${g.verified_count} ekor)` : item.item_key;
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
    return `Aturan Pengecualian Aktif (${evaluation.inventory.exclusions.length} aturan)`;
  }
  return "Arahan Operasional Petugas (DIRECTIVE)";
}

function isEntityBlockedFromInclude(
  item: ReviewItem,
  evaluation: EvaluateResponse
): string | null {
  if (item.entity_type === "GROUP") {
    const g = evaluation.inventory.groups.find((x) => x.id === item.entity_id);
    if (g && !g.is_ready) return "Kelompok belum siap (wajib EXCLUDE)";
  }
  if (item.entity_type === "VEHICLE") {
    const v = evaluation.inventory.vehicles.find((x) => x.id === item.entity_id);
    if (v && (!v.is_available || v.total_effective_capacity <= 0)) {
      return "Armada tidak tersedia atau kapasitas 0 (wajib EXCLUDE)";
    }
  }
  if (item.entity_type === "SHELTER") {
    const s = evaluation.inventory.shelters.find((x) => x.id === item.entity_id);
    if (s && (!s.is_verified || s.remaining_capacity <= 0)) {
      return "Shelter belum terverifikasi atau kapasitas 0 (wajib EXCLUDE)";
    }
  }
  return null;
}

export function ExceptionReviewPanel({
  evaluation,
  drafts,
  directiveConfirmed,
  directiveNote,
  onDraftChange,
  onDirectiveConfirmedChange,
  onDirectiveNoteChange,
}: ExceptionReviewPanelProps) {
  const [showReusable, setShowReusable] = useState(false);

  const needsReviewItems = evaluation.review_items.filter(
    (item) => item.status === "NEEDS_REVIEW"
  );
  const reusableItems = evaluation.review_items.filter(
    (item) => item.status === "REUSABLE"
  );

  function renderDecisionEditor(item: ReviewItem, forceExpanded: boolean) {
    const draft = drafts[item.item_key];
    if (!draft) return null;

    const label = getItemLabel(item, evaluation);
    const forcedExcludeReason = isEntityBlockedFromInclude(item, evaluation);
    const isMetaDirective =
      item.entity_type === "EXCLUSIONS" || item.entity_type === "DIRECTIVE";

    return (
      <div
        key={item.item_key}
        className={`rounded-2xl border p-4 ${
          draft.inspected
            ? "border-[#C6DAB9] bg-white"
            : "border-[#ECD67A] bg-[#FEFBEB]"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-[#11221E]">{label}</p>
            <p className="mt-0.5 text-xs text-[#7E8B86]">
              {item.reason_codes.length > 0
                ? item.reason_codes.map(formatReviewReasonCode).join(" · ")
                : item.status === "REUSABLE"
                  ? "Keputusan lama masih berlaku (sedang diubah manual)"
                  : "Perlu verifikasi"}
            </p>
          </div>
          {!forceExpanded && (
            <button
              type="button"
              onClick={() =>
                onDraftChange(item.item_key, {
                  ...draft,
                  overrideReusable: false,
                })
              }
              className="text-xs font-semibold text-[#063B36] underline"
            >
              Gunakan Keputusan Lama Saja
            </button>
          )}
        </div>

        {forcedExcludeReason && (
          <p className="mt-2 rounded-xl bg-[#FDF4CF] px-3 py-1.5 text-xs font-medium text-[#664C00]">
            {forcedExcludeReason}
          </p>
        )}

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-[11px] font-semibold text-[#11221E]">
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
                className="mt-1 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 py-2 text-xs"
              >
                <option value="CONFIRM">CONFIRM (Konfirmasi)</option>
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
                className="mt-1 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 py-2 text-xs disabled:bg-[#F3F5F0]"
              >
                <option value="INCLUDE">INCLUDE — Izinkan ke Solver</option>
                <option value="EXCLUDE">EXCLUDE — Kecualikan</option>
              </select>
            )}
          </div>

          {item.entity_type === "GROUP" &&
            !forcedExcludeReason &&
            draft.action === "INCLUDE" && (
              <div>
                <label className="block text-[11px] font-semibold text-[#11221E]">
                  Prioritas Terverifikasi
                </label>
                <select
                  value={draft.priority ?? 2}
                  onChange={(e) =>
                    onDraftChange(item.item_key, {
                      ...draft,
                      priority: Number(e.target.value) as 1 | 2 | 3,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 py-2 text-xs"
                >
                  <option value={3}>P3 — Tinggi / Darurat</option>
                  <option value={2}>P2 — Sedang</option>
                  <option value={1}>P1 — Normal</option>
                </select>
              </div>
            )}

          <div>
            <label className="block text-[11px] font-semibold text-[#11221E]">
              Masa Berlaku Keputusan
            </label>
            <select
              value={draft.validHours}
              onChange={(e) =>
                onDraftChange(item.item_key, {
                  ...draft,
                  validHours: Number(e.target.value),
                })
              }
              className="mt-1 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 py-2 text-xs tabular-nums"
            >
              <option value={2}>2 jam dari sekarang</option>
              <option value={4}>4 jam dari sekarang</option>
              <option value={8}>8 jam (maks internal)</option>
            </select>
          </div>
        </div>

        <div className="mt-3">
          <label className="block text-[11px] font-semibold text-[#11221E]">
            Alasan / Dasar Verifikasi (Wajib)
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
            className="mt-1 w-full rounded-xl border border-[#DCE2D8] bg-white px-3 py-2 text-xs"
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
            className="h-4 w-4 accent-[#063B36]"
          />
          <span>Saya sudah memeriksa bukti item ini secara langsung</span>
        </label>
      </div>
    );
  }

  return (
    <section className="space-y-5" aria-label="Verifikasi item dan arahan petugas">
      {/* Items Requiring Review */}
      <div className="px-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#11221E]">
              Item Memerlukan Verifikasi ({needsReviewItems.length})
            </h2>
            <p className="text-xs text-[#7E8B86]">
              Tidak ada persetujuan otomatis — centang pemeriksaan setelah
              meninjau bukti di panel kiri.
            </p>
          </div>
          <span className="px-pill px-pill-stale tabular-nums">
            {needsReviewItems.filter((i) => drafts[i.item_key]?.inspected).length}
            /{needsReviewItems.length} diperiksa
          </span>
        </div>

        <div className="mt-4 space-y-3">
          {needsReviewItems.length === 0 ? (
            <div className="rounded-2xl border border-[#C6DAB9] bg-[#F3F5F0] p-4 text-xs text-[#063B36]">
              Tidak ada item baru yang wajib ditinjau ulang. Anda dapat memakai
              keputusan sebelumnya atau mengubah item tertentu di bawah.
            </div>
          ) : (
            needsReviewItems.map((item) => renderDecisionEditor(item, true))
          )}
        </div>
      </div>

      {/* Reusable Decisions Summary */}
      <div className="px-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#11221E]">
              Keputusan Sebelumnya yang Masih Berlaku ({reusableItems.length})
            </h3>
            <p className="text-xs text-[#7E8B86]">
              Otomatis dirujuk kembali tanpa mengisi ulang, kecuali Anda klik{" "}
              <strong>Ubah</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowReusable((v) => !v)}
            className="px-btn-secondary min-h-[36px] px-3.5 text-xs"
          >
            {showReusable ? "Sembunyikan Daftar" : "Tampilkan & Ubah Jika Perlu"}
          </button>
        </div>

        {/* Always show any reusable items currently overridden */}
        {reusableItems.some((i) => drafts[i.item_key]?.overrideReusable) && (
          <div className="mt-4 space-y-3">
            {reusableItems
              .filter((i) => drafts[i.item_key]?.overrideReusable)
              .map((item) => renderDecisionEditor(item, false))}
          </div>
        )}

        {showReusable && (
          <div className="mt-4 space-y-2">
            {reusableItems
              .filter((i) => !drafts[i.item_key]?.overrideReusable)
              .map((item) => {
                const prev = item.previous_decision;
                return (
                  <div
                    key={item.item_key}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EDF0E9] bg-white px-4 py-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#11221E]">
                        {getItemLabel(item, evaluation)}
                      </p>
                      <p className="mt-0.5 text-[#7E8B86]">
                        Keputusan sebelumnya:{" "}
                        <strong>
                          {prev?.action ?? "REUSE"}
                          {prev?.priority ? ` (P${prev.priority})` : ""}
                        </strong>{" "}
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
                      className="px-btn-secondary min-h-[34px] px-3 text-xs"
                    >
                      Ubah Keputusan
                    </button>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Directive Confirmation */}
      <div className="px-card p-5">
        <h3 className="text-base font-semibold text-[#11221E]">
          Konfirmasi Arahan Operasional
        </h3>
        <p className="mt-1 text-xs text-[#7E8B86]">
          Wajib diisi untuk menyimpan verifikasi sebelum optimasi solver
          dijalankan.
        </p>

        <div className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="directive-note"
              className="block text-xs font-semibold text-[#11221E]"
            >
              Catatan / Referensi Arahan Berwenang
            </label>
            <textarea
              id="directive-note"
              rows={2}
              required
              maxLength={INPUT_BOUNDS.MAX_NOTE_LEN}
              value={directiveNote}
              onChange={(e) => onDirectiveNoteChange(e.target.value)}
              placeholder="mis. Koordinasi BPBD setempat atau catatan latihan simulasi"
              className="mt-1 w-full rounded-xl border border-[#DCE2D8] bg-white p-3 text-sm text-[#11221E]"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#EDF0E9] bg-white p-3.5 text-xs leading-relaxed text-[#11221E]">
            <input
              type="checkbox"
              checked={directiveConfirmed}
              onChange={(e) => onDirectiveConfirmedChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#063B36]"
            />
            <span>
              Saya menyatakan seluruh item terdampak, aturan pengecualian, dan
              arahan operasional di atas sudah diperiksa.
            </span>
          </label>
        </div>
      </div>
    </section>
  );
}
