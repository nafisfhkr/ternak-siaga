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
    <section className="px-card p-6" aria-label="Perbandingan terhadap rencana sebelumnya">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-[#121410]">
            Perbandingan terhadap Rencana #{diff.parent_plan_id}
          </h2>
          <p className="text-xs text-[#4b5243]">
            Selisih kapasitas alokasi dan perubahan keputusan verifikasi dibanding
            versi sebelumnya.
          </p>
        </div>
        <span className="px-pill px-pill-neutral tabular-nums">
          Parent Plan #{diff.parent_plan_id}
        </span>
      </div>

      {/* Summary Delta */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 tabular-nums">
        <div className="rounded-2xl border border-[#eef0ea] bg-white p-4">
          <p className="text-xs text-[#4b5243]">Delta Total Teralokasi</p>
          <p
            className={`mt-1 text-2xl font-semibold ${
              diff.summary_delta.total_allocated_delta > 0
                ? "text-[#4d6a10]"
                : diff.summary_delta.total_allocated_delta < 0
                  ? "text-[#7f1d1d]"
                  : "text-[#121410]"
            }`}
          >
            {formatSigned(diff.summary_delta.total_allocated_delta)} ekor
          </p>
        </div>

        <div className="rounded-2xl border border-[#eef0ea] bg-white p-4">
          <p className="text-xs text-[#4b5243]">Delta Sapi Siap Belum Teralokasi</p>
          <p className="mt-1 text-2xl font-semibold text-[#121410]">
            {formatSigned(diff.summary_delta.total_unallocated_ready_delta)} ekor
          </p>
        </div>

        <div className="rounded-2xl border border-[#eef0ea] bg-white p-4">
          <p className="text-xs text-[#4b5243]">Delta Kekurangan Shelter</p>
          <p className="mt-1 text-2xl font-semibold text-[#121410]">
            {formatSigned(diff.summary_delta.shelter_shortfall_delta)} ekor
          </p>
        </div>
      </div>

      {/* Group Changes */}
      {diff.group_changes.length > 0 && (
        <div className="mt-5 overflow-x-auto rounded-2xl border border-[#eef0ea] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#eef0ea] bg-[#fafcf7] text-xs text-[#4d6a10] uppercase">
                <th scope="col" className="px-4 py-3 font-semibold">Kelompok</th>
                <th scope="col" className="px-4 py-3 font-semibold">Sebelumnya</th>
                <th scope="col" className="px-4 py-3 font-semibold">Sekarang</th>
                <th scope="col" className="px-4 py-3 font-semibold">Selisih</th>
                <th scope="col" className="px-4 py-3 font-semibold">Perubahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef0ea] tabular-nums">
              {diff.group_changes.map((gc) => {
                const badge = CHANGE_BADGE_MAP[gc.change_type];
                return (
                  <tr key={gc.group_id}>
                    <td className="px-4 py-2.5 font-semibold text-[#121410]">
                      {gc.group_name}
                    </td>
                    <td className="px-4 py-2.5">{gc.prev_allocated} ekor</td>
                    <td className="px-4 py-2.5 font-semibold">{gc.next_allocated} ekor</td>
                    <td className="px-4 py-2.5 font-semibold">
                      {formatSigned(gc.delta)}
                    </td>
                    <td className="px-4 py-2.5">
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
        <div className="mt-4 space-y-2">
          <h3 className="text-xs font-semibold tracking-wide text-[#4d6a10] uppercase">
            Perubahan Batasan / Keputusan Terverifikasi
          </h3>
          {diff.constraint_changes.map((cc, idx) => (
            <div
              key={`${cc.item_key}-${idx}`}
              className="rounded-2xl border border-[#eef0ea] bg-white px-4 py-3 text-xs"
            >
              <p className="font-semibold text-[#121410]">
                {cc.item_key}: {cc.previous ?? "—"} → {cc.current ?? "—"}
              </p>
              <p className="mt-0.5 text-[#4b5243]">{cc.reason}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
