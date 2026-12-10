"use client";

import Link from "next/link";
import { useState } from "react";
import { formatUnallocatedReasonCode } from "@/lib/contractUtils";
import type { Plan, PlanningAssessmentDetail, StaffRole } from "@/lib/types";
import { PlanDiffSection } from "./PlanDiffSection";

interface PlanDetailPanelProps {
  plan: Plan;
  assessment: PlanningAssessmentDetail | null;
  userRole: StaffRole | null;
  approving: boolean;
  onApprove: () => void;
}

type DetailTab = "allocations" | "unallocated" | "diff";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    d.toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    }) + " WIB"
  );
}

function statusPillOnDark(status: Plan["status"]): {
  label: string;
  cls: string;
} {
  switch (status) {
    case "APPROVED":
      return { label: "Disetujui", cls: "bg-[#5B8731] text-white" };
    case "STALE":
      return {
        label: "Stale — Tinjau Ulang",
        cls: "bg-[#F7DF6B] text-[#11221E]",
      };
    case "SUPERSEDED":
      return { label: "Digantikan", cls: "bg-white/15 text-white/85" };
    default:
      return { label: "Menunggu Persetujuan", cls: "bg-white/15 text-white" };
  }
}

export function PlanDetailPanel({
  plan,
  assessment,
  userRole,
  approving,
  onApprove,
}: PlanDetailPanelProps) {
  const [tab, setTab] = useState<DetailTab>("allocations");

  const isCoordinator = userRole === "coordinator";
  const canApprove = isCoordinator && plan.status === "DRAFT";
  const isStale = plan.status === "STALE";
  const hasDiff = Boolean(plan.diff_vs_parent);
  const activeTab: DetailTab = tab === "diff" && !hasDiff ? "allocations" : tab;
  const statusPill = statusPillOnDark(plan.status);

  return (
    <div className="space-y-5">
      {/* Unified Dark Forest-Teal Aurora Hero Card */}
      <section
        className="ap-aurora-card p-6"
        aria-label="Ringkasan status dan kapasitas rencana"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold tracking-tight text-white tabular-nums">
                Rencana #{plan.id}
              </h2>
              <span
                className={`inline-flex rounded-full px-3 py-1 text-[11px] font-bold ${statusPill.cls}`}
              >
                {statusPill.label}
              </span>
              <span className="inline-flex rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-medium text-white/85">
                {plan.solver_meta.overall_status === "OPTIMAL"
                  ? "Optimal"
                  : "Solusi Valid"}
              </span>
            </div>

            <p className="mt-1.5 text-xs text-white/70 tabular-nums">
              Dibuat {formatDate(plan.created_at)}
              {plan.approved_at
                ? ` · Disetujui ${formatDate(plan.approved_at)}`
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canApprove && (
              <button
                type="button"
                disabled={approving}
                onClick={onApprove}
                className="inline-flex h-10 cursor-pointer items-center rounded-xl bg-[#F7DF6B] px-5 text-xs font-bold text-[#11221E] transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {approving ? "Menyetujui…" : "Setujui Rencana"}
              </button>
            )}

            <Link
              href={`/verifikasi?parent_plan_id=${plan.id}`}
              className={`inline-flex h-10 items-center rounded-xl px-4 text-xs font-semibold transition-colors ${
                isStale
                  ? "bg-[#F7DF6B] font-bold text-[#11221E] hover:bg-[#f2d655]"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {isStale ? "Tinjau & Hitung Versi Baru" : "Hitung Ulang"}
            </Link>
          </div>
        </div>

        {/* 3 Spacious Translucent KPI Metrics */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3 tabular-nums">
          <div className="rounded-2xl border border-white/12 bg-white/8 p-4">
            <p className="text-[11px] font-medium text-white/70">
              Ternak Teralokasi
            </p>
            <p className="mt-1.5 text-2xl font-bold text-white">
              {plan.summary.total_allocated}
              <span className="ml-1.5 text-xs font-normal text-white/70">
                / {plan.summary.total_livestock_ready} siap
              </span>
            </p>
            <p className="mt-1 text-[11px] text-white/70">
              {plan.summary.total_unallocated_ready > 0
                ? `${plan.summary.total_unallocated_ready} ekor siap belum tertampung`
                : "Seluruh sapi siap teralokasi"}
            </p>
          </div>

          <div className="rounded-2xl border border-white/12 bg-white/8 p-4">
            <p className="text-[11px] font-medium text-white/70">
              Armada Terpakai
            </p>
            <p className="mt-1.5 text-2xl font-bold text-white">
              {plan.summary.used_vehicle_capacity}
              <span className="ml-1.5 text-xs font-normal text-white/70">
                / {plan.summary.total_vehicle_capacity}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-white/70">
              {plan.summary.transport_shortfall > 0
                ? `Kurang kapasitas angkut ${plan.summary.transport_shortfall} ekor`
                : "Kapasitas armada mencukupi"}
            </p>
          </div>

          <div className="rounded-2xl border border-white/12 bg-white/8 p-4">
            <p className="text-[11px] font-medium text-white/70">
              Shelter Terpakai
            </p>
            <p className="mt-1.5 text-2xl font-bold text-white">
              {plan.summary.used_shelter_capacity}
              <span className="ml-1.5 text-xs font-normal text-white/70">
                / {plan.summary.total_shelter_capacity}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-white/70">
              {plan.summary.shelter_shortfall > 0
                ? `Kurang kapasitas kandang ${plan.summary.shelter_shortfall} ekor`
                : "Kapasitas shelter mencukupi"}
            </p>
          </div>
        </div>

        {/* Directive, Mandatory Aggregate Disclaimer & Collapsible Technical Details */}
        <div className="mt-4 space-y-2 border-t border-white/12 pt-3.5 text-xs text-white/75">
          {plan.directive_note && (
            <p className="leading-relaxed text-white/90">
              <strong className="font-semibold text-white">Arahan:</strong>{" "}
              {plan.directive_note}
            </p>
          )}
          <p className="leading-relaxed text-white/70">
            {plan.solver_meta.aggregate_capacity_disclaimer}
          </p>

          <details className="pt-1">
            <summary className="cursor-pointer font-semibold text-white/80 hover:text-white">
              Detail teknis perhitungan
            </summary>
            <dl className="mt-2.5 grid grid-cols-2 gap-3 rounded-xl bg-black/20 p-3 text-[11.5px] text-white/80 sm:grid-cols-4 tabular-nums">
              <div>
                <dt className="text-white/60">Tahap 1 (Alokasi)</dt>
                <dd className="mt-0.5 font-semibold text-white">
                  {plan.solver_meta.stage1_allocation_status}
                </dd>
              </div>
              <div>
                <dt className="text-white/60">Tahap 2 (Prioritas)</dt>
                <dd className="mt-0.5 font-semibold text-white">
                  {plan.solver_meta.stage2_priority_status}
                </dd>
              </div>
              <div>
                <dt className="text-white/60">Waktu Komputasi</dt>
                <dd className="mt-0.5 font-semibold text-white">
                  {plan.solver_meta.solve_time_ms} ms
                </dd>
              </div>
              <div>
                <dt className="text-white/60">Berlaku Hingga</dt>
                <dd className="mt-0.5 font-semibold text-white">
                  {assessment ? formatDate(assessment.valid_until) : "—"}
                </dd>
              </div>
            </dl>
          </details>
        </div>
      </section>

      {/* Conditional Operator Notice */}
      {!isCoordinator && plan.status === "DRAFT" && (
        <div className="rounded-2xl border border-[#E5E9E0] bg-[#F3F5F0] px-4 py-3 text-xs text-[#4F5D58]">
          Anda masuk sebagai <strong>Operator</strong>. Persetujuan final rencana
          dilakukan oleh <strong>Koordinator</strong>.
        </div>
      )}

      {/* Conditional STALE Safety Alert */}
      {isStale && (
        <div
          role="alert"
          className="rounded-2xl border border-[#ECD67A] bg-[#FEFBEB] p-4 text-xs text-[#664C00]"
        >
          <p className="font-semibold">
            Rencana ini berstatus STALE dan tidak dapat disetujui atau dipakai
            sebagai rencana aktif.
          </p>
          {plan.stale_reasons.length > 0 && (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
              {plan.stale_reasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Unified Tabbed Details Card */}
      <section className="ap-card p-6" aria-label="Rincian hasil rencana">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0E9] pb-4">
          <div
            className="inline-flex flex-wrap rounded-xl bg-[#F3F5F0] p-1"
            role="tablist"
            aria-label="Bagian detail rencana"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "allocations"}
              onClick={() => setTab("allocations")}
              className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                activeTab === "allocations"
                  ? "bg-[#063B36] text-white"
                  : "text-[#7E8B86] hover:text-[#11221E]"
              }`}
            >
              Alokasi ({plan.allocations.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "unallocated"}
              onClick={() => setTab("unallocated")}
              className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                activeTab === "unallocated"
                  ? "bg-[#063B36] text-white"
                  : "text-[#7E8B86] hover:text-[#11221E]"
              }`}
            >
              Belum Teralokasi ({plan.unallocated.length})
            </button>

            {plan.diff_vs_parent && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "diff"}
                onClick={() => setTab("diff")}
                className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                  activeTab === "diff"
                    ? "bg-[#063B36] text-white"
                    : "text-[#7E8B86] hover:text-[#11221E]"
                }`}
              >
                Perbandingan (#{plan.diff_vs_parent.parent_plan_id})
              </button>
            )}
          </div>
        </div>

        <div className="mt-4">
          {activeTab === "allocations" && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EDF0E9] text-[11px] font-semibold tracking-wider text-[#7E8B86] uppercase">
                    <th scope="col" className="px-3 py-3">
                      Kelompok Ternak
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Armada Angkut
                    </th>
                    <th scope="col" className="px-3 py-3">
                      Shelter Tujuan
                    </th>
                    <th scope="col" className="px-3 py-3 text-right">
                      Jumlah
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF0E9] tabular-nums">
                  {plan.allocations.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-8 text-center text-sm text-[#7E8B86]"
                      >
                        Tidak ada alokasi yang dapat dijadwalkan pada batasan
                        aktif.
                      </td>
                    </tr>
                  ) : (
                    plan.allocations.map((row, idx) => (
                      <tr
                        key={`${row.group_id}-${row.vehicle_id}-${row.shelter_id}-${idx}`}
                        className="transition-colors hover:bg-[#F3F5F0]/60"
                      >
                        <td className="px-3 py-3.5 font-semibold text-[#11221E]">
                          {row.group_name}
                        </td>
                        <td className="px-3 py-3.5 text-[#4F5D58]">
                          {row.vehicle_label}
                        </td>
                        <td className="px-3 py-3.5 text-[#4F5D58]">
                          {row.shelter_name}
                        </td>
                        <td className="px-3 py-3.5 text-right font-bold text-[#063B36]">
                          {row.count} ekor
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "unallocated" && (
            <div>
              {plan.unallocated.length === 0 ? (
                <p className="rounded-2xl bg-[#F3F5F0] p-5 text-sm text-[#063B36]">
                  Seluruh kelompok ternak siap dan layak telah teralokasi 100%.
                </p>
              ) : (
                <div className="divide-y divide-[#EDF0E9]">
                  {plan.unallocated.map((u) => (
                    <div
                      key={u.group_id}
                      className="py-4 first:pt-1 last:pb-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[#11221E]">
                            {u.group_name}
                            {u.priority !== null && (
                              <span className="ml-1.5 text-xs font-medium text-[#7E8B86]">
                                P{u.priority}
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 text-xs text-[#7E8B86] tabular-nums">
                            Teralokasi {u.allocated_count} / {u.verified_count}{" "}
                            ekor ·{" "}
                            <strong className="text-[#8F1D1D]">
                              Sisa {u.unallocated_count} ekor
                            </strong>
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {!u.is_ready && (
                            <span className="px-pill px-pill-stale">
                              Belum Siap
                            </span>
                          )}
                          {!u.is_eligible && (
                            <span className="px-pill px-pill-danger">
                              Dikecualikan
                            </span>
                          )}
                        </div>
                      </div>

                      {u.reasons.length > 0 && (
                        <ul className="mt-2.5 space-y-1 text-xs text-[#4F5D58]">
                          {u.reasons.map((r, rIdx) => (
                            <li key={`${r.code}-${rIdx}`}>
                              <strong className="text-[#11221E]">
                                {formatUnallocatedReasonCode(r.code)}:
                              </strong>{" "}
                              {r.message}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "diff" && plan.diff_vs_parent && (
            <PlanDiffSection diff={plan.diff_vs_parent} />
          )}
        </div>
      </section>
    </div>
  );
}
