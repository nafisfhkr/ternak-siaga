"use client";

import Link from "next/link";
import {
  PlanModeBadge,
  PlanStatusBadge,
  SolverStatusBadge,
} from "@/components/StatusBadge";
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

export function PlanDetailPanel({
  plan,
  assessment,
  userRole,
  approving,
  onApprove,
}: PlanDetailPanelProps) {
  const isCoordinator = userRole === "coordinator";
  const canApprove = isCoordinator && plan.status === "DRAFT";
  const isStale = plan.status === "STALE";

  return (
    <div className="space-y-6">
      {/* Header & Approval Action */}
      <section className="px-card p-6" aria-label="Ringkasan status dan persetujuan rencana">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold text-[#11221E] tabular-nums">
                Rencana #{plan.id}
              </h2>
              <PlanStatusBadge status={plan.status} />
              <SolverStatusBadge overallStatus={plan.solver_meta.overall_status} />
              <PlanModeBadge mode={plan.source_modes.plan_mode} />
            </div>

            <p className="text-xs text-[#7E8B86] tabular-nums">
              Dibuat: {formatDate(plan.created_at)} · Snapshot #{plan.snapshot_id} ·
              Assessment #{plan.assessment_id}
              {plan.approved_at ? ` · Disetujui: ${formatDate(plan.approved_at)}` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/verifikasi?parent_plan_id=${plan.id}`}
              className={isStale ? "px-btn" : "px-btn-secondary"}
            >
              {isStale
                ? "Tinjau Ulang & Hitung Versi Baru"
                : "Re-optimasi dari Rencana Ini"}
            </Link>

            {plan.status === "DRAFT" && (
              <button
                type="button"
                disabled={!canApprove || approving}
                onClick={onApprove}
                className="px-btn"
                title={
                  isCoordinator
                    ? "Setujui rencana logistik internal"
                    : "Hanya Koordinator yang berwenang menyetujui"
                }
              >
                {approving ? "Menyetujui…" : "Setujui Rencana (Koordinator)"}
              </button>
            )}
          </div>
        </div>

        {!isCoordinator && plan.status === "DRAFT" && (
          <p className="mt-3 rounded-xl bg-[#F3F5F0] px-3.5 py-2 text-xs text-[#5C6B66]">
            Anda masuk sebagai <strong>Operator</strong>. Persetujuan final rencana
            hanya dapat dilakukan oleh akun <strong>Koordinator</strong>.
          </p>
        )}

        {isStale && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-[#ECD67A] bg-[#FEFBEB] p-4 text-xs text-[#664C00]"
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

        {/* Mandatory Aggregate Capacity Disclaimer */}
        <div className="mt-4 rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0] p-4 text-xs leading-relaxed text-[#063B36]">
          <strong>Catatan Solver &amp; Batasan Alokasi:</strong>{" "}
          {plan.solver_meta.aggregate_capacity_disclaimer}
        </div>
      </section>

      {/* Solver Meta & Summary Metrics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="px-card p-5">
          <p className="text-xs font-semibold text-[#063B36] uppercase">
            Ternak Teralokasi
          </p>
          <p className="mt-2 text-3xl font-semibold text-[#11221E] tabular-nums">
            {plan.summary.total_allocated}
            <span className="ml-1.5 text-sm font-normal text-[#7E8B86]">
              / {plan.summary.total_livestock_ready} siap
            </span>
          </p>
          <p className="mt-1 text-xs text-[#7E8B86] tabular-nums">
            Total populasi: {plan.summary.total_livestock_all} (belum siap{" "}
            {plan.summary.total_livestock_not_ready})
          </p>
        </div>

        <div className="px-card p-5">
          <p className="text-xs font-semibold text-[#063B36] uppercase">
            Belum Teralokasi
          </p>
          <p className="mt-2 text-3xl font-semibold text-[#11221E] tabular-nums">
            {plan.summary.total_unallocated_ready}
            <span className="ml-1.5 text-sm font-normal text-[#7E8B86]">
              siap
            </span>
          </p>
          <p className="mt-1 text-xs text-[#7E8B86] tabular-nums">
            Layak: {plan.summary.total_ready_eligible} · Dikecualikan:{" "}
            {plan.summary.total_ready_excluded}
          </p>
        </div>

        <div className="px-card p-5">
          <p className="text-xs font-semibold text-[#063B36] uppercase">
            Kapasitas Armada Terpakai
          </p>
          <p className="mt-2 text-3xl font-semibold text-[#11221E] tabular-nums">
            {plan.summary.used_vehicle_capacity}
            <span className="ml-1.5 text-sm font-normal text-[#7E8B86]">
              / {plan.summary.total_vehicle_capacity}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#7E8B86] tabular-nums">
            Selisih kapasitas angkut: {plan.summary.transport_shortfall} ekor
          </p>
        </div>

        <div className="px-card p-5">
          <p className="text-xs font-semibold text-[#063B36] uppercase">
            Kapasitas Shelter Terpakai
          </p>
          <p className="mt-2 text-3xl font-semibold text-[#11221E] tabular-nums">
            {plan.summary.used_shelter_capacity}
            <span className="ml-1.5 text-sm font-normal text-[#7E8B86]">
              / {plan.summary.total_shelter_capacity}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#7E8B86] tabular-nums">
            Selisih kapasitas kandang: {plan.summary.shelter_shortfall} ekor
          </p>
        </div>
      </section>

      {/* Solver Diagnostics + Verified Directive Provenance */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="px-card p-5 text-xs text-[#7E8B86]">
          <h3 className="text-sm font-semibold text-[#11221E]">
            Detail Status Solver (CP-SAT)
          </h3>
          <dl className="mt-3 grid grid-cols-2 gap-3 tabular-nums">
            <div>
              <dt className="font-semibold text-[#11221E]">Tahap 1 (Jumlah Alokasi)</dt>
              <dd>{plan.solver_meta.stage1_allocation_status}</dd>
            </div>
            <div>
              <dt className="font-semibold text-[#11221E]">Tahap 2 (Prioritas)</dt>
              <dd>
                {plan.solver_meta.stage2_priority_status}
                {plan.solver_meta.priority_optimal_for_incumbent
                  ? " (optimum pada incumbent)"
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-[#11221E]">Objective</dt>
              <dd>
                Alokasi {plan.solver_meta.allocation_objective} · Skor prioritas{" "}
                {plan.solver_meta.priority_objective}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-[#11221E]">Waktu Komputasi</dt>
              <dd>
                {plan.solver_meta.solve_time_ms} ms (batas{" "}
                {plan.solver_meta.time_limit_stage1_sec}s +{" "}
                {plan.solver_meta.time_limit_stage2_sec}s)
              </dd>
            </div>
          </dl>
        </div>

        <div className="px-card p-5 text-xs text-[#7E8B86]">
          <h3 className="text-sm font-semibold text-[#11221E]">
            Catatan Arahan &amp; Provenance Bukti
          </h3>
          <p className="mt-2 leading-relaxed text-[#11221E]">
            {plan.directive_note}
          </p>
          {assessment && (
            <p className="mt-2 tabular-nums">
              Masa berlaku verifikasi hingga:{" "}
              <strong>{formatDate(assessment.valid_until)}</strong> · Sumber:{" "}
              {assessment.snapshot.source.attribution ??
                assessment.snapshot.source.source_label}
            </p>
          )}
        </div>
      </section>

      {/* Diff Section if re-optimized */}
      {plan.diff_vs_parent && <PlanDiffSection diff={plan.diff_vs_parent} />}

      {/* Allocations Table */}
      <section className="px-card p-6" aria-label="Rincian alokasi kapasitas">
        <h2 className="text-lg font-semibold text-[#11221E]">
          Alokasi Kapasitas Terhitung ({plan.allocations.length} baris)
        </h2>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-[#EDF0E9] bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EDF0E9] bg-[#F3F5F0] text-xs text-[#063B36] uppercase">
                <th scope="col" className="px-4 py-3 font-semibold">Kelompok Ternak</th>
                <th scope="col" className="px-4 py-3 font-semibold">Armada Angkut</th>
                <th scope="col" className="px-4 py-3 font-semibold">Shelter Tujuan</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right">Jumlah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF0E9] tabular-nums">
              {plan.allocations.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-[#7E8B86]">
                    Tidak ada alokasi yang dapat dijadwalkan pada batasan aktif.
                  </td>
                </tr>
              ) : (
                plan.allocations.map((row, idx) => (
                  <tr key={`${row.group_id}-${row.vehicle_id}-${row.shelter_id}-${idx}`}>
                    <td className="px-4 py-3 font-semibold text-[#11221E]">
                      {row.group_name}
                    </td>
                    <td className="px-4 py-3 text-[#11221E]">{row.vehicle_label}</td>
                    <td className="px-4 py-3 text-[#11221E]">{row.shelter_name}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#063B36]">
                      {row.count} ekor
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Unallocated Groups & Deterministic Reasons */}
      <section className="px-card p-6" aria-label="Kelompok belum teralokasi">
        <h2 className="text-lg font-semibold text-[#11221E]">
          Kebutuhan Belum Teralokasi ({plan.unallocated.length} kelompok)
        </h2>
        <div className="mt-4 space-y-3">
          {plan.unallocated.length === 0 ? (
            <p className="rounded-2xl border border-[#C6DAB9] bg-[#F3F5F0] p-4 text-sm text-[#063B36]">
              Seluruh kelompok ternak siap dan layak telah teralokasi 100%.
            </p>
          ) : (
            plan.unallocated.map((u) => (
              <div
                key={u.group_id}
                className="rounded-2xl border border-[#EDF0E9] bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#11221E]">
                      {u.group_name}{" "}
                      {u.priority !== null && (
                        <span className="ml-1 text-xs font-medium text-[#063B36]">
                          (P{u.priority})
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-[#7E8B86] tabular-nums">
                      Teralokasi {u.allocated_count} / {u.verified_count} ekor ·{" "}
                      <strong className="text-[#8F1D1D]">
                        Sisa belum teralokasi: {u.unallocated_count} ekor
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {!u.is_ready && (
                      <span className="px-pill px-pill-stale">Belum Siap</span>
                    )}
                    {!u.is_eligible && (
                      <span className="px-pill px-pill-danger">Dikecualikan</span>
                    )}
                  </div>
                </div>

                <ul className="mt-3 space-y-1.5">
                  {u.reasons.map((r, rIdx) => (
                    <li
                      key={`${r.code}-${rIdx}`}
                      className="rounded-xl bg-[#F3F5F0] px-3 py-2 text-xs text-[#11221E]"
                    >
                      <span className="mr-2 font-semibold text-[#063B36]">
                        {formatUnallocatedReasonCode(r.code)}:
                      </span>
                      {r.message}
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
