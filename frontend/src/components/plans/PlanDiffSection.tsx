"use client";

import type { PlanDiff } from "@/lib/types";

interface PlanDiffSectionProps {
  diff: PlanDiff;
}

function formatSigned(val: number): string {
  if (val > 0) return `+${val}`;
  return String(val);
}

const CHANGE_BADGE_MAP: Record<
  PlanDiff["group_changes"][number]["change_type"],
  { label: string; cls: string }
> = {
  IMPROVED: { label: "Meningkat", cls: "px-pill" },
  REDUCED: { label: "Menurun", cls: "px-pill px-pill-stale" },
  ADDED: { label: "Kelompok Baru", cls: "px-pill" },
  REMOVED: { label: "Dihapus", cls: "px-pill px-pill-danger" },
  UNCHANGED: { label: "Tetap", cls: "px-pill px-pill-neutral" },
};

export function PlanDiffSection({ diff }: PlanDiffSectionProps) {
  return (
    <div className="space-y-5" aria-label="Perbandingan terhadap rencana sebelumnya">
      {/* Summary Delta */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 tabular-nums">
        <div className="ap-tile p-4">
          <p className="text-xs font-medium text-[#7E8B86]">
            Selisih Total Teralokasi
          </p>
          <p
            className={`mt-1 text-2xl font-bold ${
              diff.summary_delta.total_allocated_delta > 0
                ? "text-[#063B36]"
                : diff.summary_delta.total_allocated_delta < 0
                  ? "text-[#8F1D1D]"
                  : "text-[#11221E]"
            }`}
          >
            {formatSigned(diff.summary_delta.total_allocated_delta)} ekor
          </p>
        </div>

        <div className="ap-tile p-4">
          <p className="text-xs font-medium text-[#7E8B86]">
            Selisih Belum Teralokasi
          </p>
          <p className="mt-1 text-2xl font-bold text-[#11221E]">
            {formatSigned(diff.summary_delta.total_unallocated_ready_delta)} ekor
          </p>
        </div>

        <div className="ap-tile p-4">
          <p className="text-xs font-medium text-[#7E8B86]">
            Selisih Kekurangan Shelter
          </p>
          <p className="mt-1 text-2xl font-bold text-[#11221E]">
            {formatSigned(diff.summary_delta.shelter_shortfall_delta)} ekor
          </p>
        </div>
      </div>

      {/* Group Changes Table */}
      {diff.group_changes.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EDF0E9] text-[11px] font-semibold tracking-wider text-[#7E8B86] uppercase">
                <th scope="col" className="px-3 py-3">
                  Kelompok
                </th>
                <th scope="col" className="px-3 py-3 text-right">
                  Sebelumnya
                </th>
                <th scope="col" className="px-3 py-3 text-right">
                  Sekarang
                </th>
                <th scope="col" className="px-3 py-3 text-right">
                  Selisih
                </th>
                <th scope="col" className="px-3 py-3 text-right">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF0E9] tabular-nums">
              {diff.group_changes.map((gc) => {
                const badge = CHANGE_BADGE_MAP[gc.change_type];
                return (
                  <tr key={gc.group_id}>
                    <td className="px-3 py-3 font-semibold text-[#11221E]">
                      {gc.group_name}
                    </td>
                    <td className="px-3 py-3 text-right text-[#7E8B86]">
                      {gc.prev_allocated} ekor
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-[#11221E]">
                      {gc.next_allocated} ekor
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-[#063B36]">
                      {formatSigned(gc.delta)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <span className={badge.cls}>{badge.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Constraint Changes */}
      {diff.constraint_changes.length > 0 && (
        <div className="border-t border-[#EDF0E9] pt-4">
          <h3 className="text-xs font-semibold text-[#11221E]">
            Perubahan Keputusan Verifikasi
          </h3>
          <div className="mt-2 divide-y divide-[#EDF0E9]">
            {diff.constraint_changes.map((cc, idx) => (
              <div key={`${cc.item_key}-${idx}`} className="py-2.5 text-xs">
                <p className="font-semibold text-[#11221E]">
                  {cc.item_key}: {cc.previous ?? "—"} → {cc.current ?? "—"}
                </p>
                <p className="mt-0.5 text-[#7E8B86]">{cc.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
