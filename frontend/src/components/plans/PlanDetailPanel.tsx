"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatUnallocatedReasonCode } from "@/lib/contractUtils";
import type {
  Plan,
  PlanningAssessmentDetail,
  Shelter,
  StaffRole,
  Vehicle,
} from "@/lib/types";
import { PlanDiffSection } from "./PlanDiffSection";

interface PlanDetailPanelProps {
  plan: Plan;
  assessment: PlanningAssessmentDetail | null;
  vehicles?: Vehicle[];
  shelters?: Shelter[];
  userRole: StaffRole | null;
  approving: boolean;
  onApprove: () => void;
}

type DetailTab = "groups" | "resources" | "unallocated" | "diff";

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
      return { label: "Disetujui (Aktif)", cls: "bg-[#5B8731] text-white" };
    case "STALE":
      return {
        label: "Perlu Diselaraskan (Stale)",
        cls: "bg-[#F7DF6B] text-[#11221E]",
      };
    case "SUPERSEDED":
      return { label: "Digantikan", cls: "bg-white/15 text-white/85" };
    default:
      return {
        label: "Draft — Menunggu Persetujuan",
        cls: "bg-[#F7DF6B] text-[#11221E]",
      };
  }
}

export function PlanDetailPanel({
  plan,
  assessment,
  vehicles = [],
  shelters = [],
  userRole,
  approving,
  onApprove,
}: PlanDetailPanelProps) {
  const [tab, setTab] = useState<DetailTab>("groups");

  const isCoordinator = userRole === "coordinator";
  const canApprove = isCoordinator && plan.status === "DRAFT";
  const isStale = plan.status === "STALE";
  const hasDiff = Boolean(plan.diff_vs_parent);
  const activeTab: DetailTab = tab === "diff" && !hasDiff ? "groups" : tab;
  const statusPill = statusPillOnDark(plan.status);

  const volcanoTitle =
    assessment?.snapshot.volcano_name ?? plan.volcano_code;

  // Group allocations by livestock group for crystal-clear pickup view
  const groupedPickups = useMemo(() => {
    const unallocByGroup = new Map(
      plan.unallocated.map((u) => [u.group_id, u])
    );
    const map = new Map<
      number,
      {
        group_id: number;
        group_name: string;
        totalAllocated: number;
        unallocatedCount: number;
        priority: number | null;
        rows: Array<{
          vehicle_id: number;
          vehicle_label: string;
          shelter_id: number;
          shelter_name: string;
          count: number;
        }>;
      }
    >();

    for (const row of plan.allocations) {
      const existing = map.get(row.group_id);
      if (existing) {
        existing.totalAllocated += row.count;
        existing.rows.push(row);
      } else {
        const u = unallocByGroup.get(row.group_id);
        map.set(row.group_id, {
          group_id: row.group_id,
          group_name: row.group_name,
          totalAllocated: row.count,
          unallocatedCount: u?.unallocated_count ?? 0,
          priority: u?.priority ?? null,
          rows: [row],
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.totalAllocated - a.totalAllocated
    );
  }, [plan.allocations, plan.unallocated]);

  // Aggregate allocations by Vehicle (Armada)
  const vehicleLoads = useMemo(() => {
    const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
    const map = new Map<
      number,
      {
        vehicle_id: number;
        vehicle_label: string;
        totalAssigned: number;
        maxCapacity: number | null;
        assignments: Array<{
          group_name: string;
          shelter_name: string;
          count: number;
        }>;
      }
    >();

    for (const row of plan.allocations) {
      const ref = vehicleById.get(row.vehicle_id);
      const existing = map.get(row.vehicle_id);
      if (existing) {
        existing.totalAssigned += row.count;
        existing.assignments.push({
          group_name: row.group_name,
          shelter_name: row.shelter_name,
          count: row.count,
        });
      } else {
        map.set(row.vehicle_id, {
          vehicle_id: row.vehicle_id,
          vehicle_label: row.vehicle_label,
          totalAssigned: row.count,
          maxCapacity: ref ? ref.total_effective_capacity : null,
          assignments: [
            {
              group_name: row.group_name,
              shelter_name: row.shelter_name,
              count: row.count,
            },
          ],
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.totalAssigned - a.totalAssigned
    );
  }, [plan.allocations, vehicles]);

  // Aggregate allocations by Shelter
  const shelterLoads = useMemo(() => {
    const shelterById = new Map(shelters.map((s) => [s.id, s]));
    const map = new Map<
      number,
      {
        shelter_id: number;
        shelter_name: string;
        totalIncoming: number;
        maxCapacity: number | null;
        byGroup: Map<string, number>;
      }
    >();

    for (const row of plan.allocations) {
      const ref = shelterById.get(row.shelter_id);
      let existing = map.get(row.shelter_id);
      if (!existing) {
        existing = {
          shelter_id: row.shelter_id,
          shelter_name: row.shelter_name,
          totalIncoming: 0,
          maxCapacity: ref ? ref.remaining_capacity : null,
          byGroup: new Map<string, number>(),
        };
        map.set(row.shelter_id, existing);
      }
      existing.totalIncoming += row.count;
      existing.byGroup.set(
        row.group_name,
        (existing.byGroup.get(row.group_name) ?? 0) + row.count
      );
    }

    return Array.from(map.values())
      .map((s) => ({
        ...s,
        groups: Array.from(s.byGroup.entries()).map(([name, count]) => ({
          name,
          count,
        })),
      }))
      .sort((a, b) => b.totalIncoming - a.totalIncoming);
  }, [plan.allocations, shelters]);

  const unallocatedReadyGroups = plan.unallocated.filter(
    (u) => u.is_ready && u.unallocated_count > 0
  );

  // Deterministic 1-sentence command summary of the joint evacuation plan
  const totalInvolvedGroups = new Set([
    ...groupedPickups.map((g) => g.group_id),
    ...unallocatedReadyGroups.map((u) => u.group_id),
  ]).size;

  const bottleneckSummary =
    plan.summary.shelter_shortfall > 0 && plan.summary.transport_shortfall > 0
      ? `kapasitas shelter kurang ${plan.summary.shelter_shortfall} ekor dan armada kurang ${plan.summary.transport_shortfall} ekor`
      : plan.summary.shelter_shortfall > 0
        ? `daya tampung shelter penuh (kurang ${plan.summary.shelter_shortfall} ekor)`
        : plan.summary.transport_shortfall > 0
          ? `kapasitas armada angkut kurang ${plan.summary.transport_shortfall} ekor`
          : "batasan pengecualian / status kelayakan aktif";

  const executiveSummary =
    plan.summary.total_allocated === 0
      ? "Belum ada alokasi penjemputan yang dapat dijadwalkan pada kapasitas dan batasan saat ini."
      : plan.summary.total_unallocated_ready === 0
        ? `Seluruh ${plan.summary.total_allocated} ekor sapi siap di ${totalInvolvedGroups} kelompok dialokasikan memakai ${vehicleLoads.length} truk menuju ${shelterLoads.length} shelter.`
        : `Dari ${plan.summary.total_livestock_ready} sapi siap di ${totalInvolvedGroups} kelompok, ${plan.summary.total_allocated} ekor dialokasikan memakai ${vehicleLoads.length} truk ke ${shelterLoads.length} shelter — ${plan.summary.total_unallocated_ready} ekor (${unallocatedReadyGroups.map((u) => u.group_name).join(", ")}) belum tertampung karena ${bottleneckSummary}.`;

  return (
    <div className="space-y-5">
      {/* Unified Dark Forest-Teal Aurora Hero Card */}
      <section
        className="ap-aurora-card p-5 sm:p-6"
        aria-label="Ringkasan rencana alokasi evakuasi ternak"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold tracking-wider text-[#F7DF6B] uppercase">
              Rencana Alokasi Evakuasi Ternak · {volcanoTitle}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight text-white tabular-nums sm:text-2xl">
                Rencana #{plan.id}
              </h2>
              <span
                className={`inline-flex whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-bold ${statusPill.cls}`}
              >
                {statusPill.label}
              </span>
              <span className="inline-flex whitespace-nowrap rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-medium text-white/85">
                {plan.solver_meta.overall_status === "OPTIMAL"
                  ? "Optimal"
                  : "Solusi Valid"}
              </span>
            </div>

            <p className="mt-2.5 max-w-3xl rounded-xl border border-white/12 bg-white/8 px-3.5 py-2.5 text-xs leading-relaxed text-white/95 tabular-nums">
              {executiveSummary}
            </p>

            <p className="mt-2 text-[11.5px] text-white/65 tabular-nums">
              Dihitung {formatDate(plan.created_at)}
              {plan.approved_at
                ? ` · Disetujui ${formatDate(plan.approved_at)}`
                : ""}
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-wrap items-center gap-2.5 md:w-auto">
            {canApprove && (
              <button
                type="button"
                disabled={approving}
                onClick={onApprove}
                className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl bg-[#F7DF6B] px-5 text-xs font-bold text-[#11221E] transition-transform hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-50 md:flex-none"
              >
                {approving ? "Mengesahkan…" : "Sahkan Rencana"}
              </button>
            )}

            <Link
              href={`/verifikasi?parent_plan_id=${plan.id}`}
              className={`inline-flex h-10 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition-colors md:flex-none ${
                isStale
                  ? "bg-[#F7DF6B] font-bold text-[#11221E] hover:bg-[#f2d655]"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {isStale
                ? "Selaraskan & Hitung Versi Baru"
                : "Selaraskan & Hitung Ulang"}
            </Link>
          </div>
        </div>

        {/* 3 Spacious Translucent KPI Metrics */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3 tabular-nums">
          <div className="rounded-2xl border border-white/12 bg-white/8 p-4">
            <p className="text-[11px] font-medium text-white/70">
              Sapi Berhasil Dialokasikan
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
                : "Seluruh sapi siap tertangani"}
            </p>
          </div>

          <div className="rounded-2xl border border-white/12 bg-white/8 p-4">
            <p className="text-[11px] font-medium text-white/70">
              Kapasitas Armada Terpakai
            </p>
            <p className="mt-1.5 text-2xl font-bold text-white">
              {plan.summary.used_vehicle_capacity}
              <span className="ml-1.5 text-xs font-normal text-white/70">
                / {plan.summary.total_vehicle_capacity} ekor
              </span>
            </p>
            <p className="mt-1 text-[11px] text-white/70">
              {vehicleLoads.length} truk ditugaskan
              {plan.summary.transport_shortfall > 0
                ? ` · kurang ${plan.summary.transport_shortfall} ekor`
                : ""}
            </p>
          </div>

          <div className="rounded-2xl border border-white/12 bg-white/8 p-4">
            <p className="text-[11px] font-medium text-white/70">
              Daya Tampung Shelter Terpakai
            </p>
            <p className="mt-1.5 text-2xl font-bold text-white">
              {plan.summary.used_shelter_capacity}
              <span className="ml-1.5 text-xs font-normal text-white/70">
                / {plan.summary.total_shelter_capacity} ekor
              </span>
            </p>
            <p className="mt-1 text-[11px] text-white/70">
              {shelterLoads.length} shelter digunakan
              {plan.summary.shelter_shortfall > 0
                ? ` · kurang ${plan.summary.shelter_shortfall} ekor`
                : ""}
            </p>
          </div>
        </div>

        {/* Directive, Mandatory Aggregate Disclaimer & Collapsible Technical Details */}
        <div className="mt-4 space-y-2 border-t border-white/12 pt-3.5 text-xs text-white/75">
          {plan.directive_note && (
            <p className="leading-relaxed text-white/90">
              <strong className="font-semibold text-white">
                Arahan Petugas:
              </strong>{" "}
              {plan.directive_note}
            </p>
          )}
          <p className="leading-relaxed text-white/70">
            {plan.solver_meta.aggregate_capacity_disclaimer}
          </p>

          <details className="pt-1">
            <summary className="cursor-pointer font-semibold text-white/80 hover:text-white">
              Detail teknis perhitungan (CP-SAT)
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

      {/* Immediate Actionable Gap Callout (never hidden inside tab 2!) */}
      {unallocatedReadyGroups.length > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ECD67A] bg-[#FEFBEB] px-5 py-3.5 text-xs text-[#664C00]"
        >
          <div className="space-y-0.5">
            <p className="font-bold">
              {plan.summary.total_unallocated_ready} ekor sapi siap belum
              mendapat alokasi (
              {unallocatedReadyGroups.map((u) => u.group_name).join(", ")})
            </p>
            <p>
              {plan.summary.shelter_shortfall > 0 &&
              plan.summary.transport_shortfall > 0
                ? `Daya tampung shelter kurang ${plan.summary.shelter_shortfall} ekor dan armada kurang ${plan.summary.transport_shortfall} ekor.`
                : plan.summary.shelter_shortfall > 0
                  ? `Kendala utama: daya tampung kandang pengungsian (shelter) penuh — butuh tambahan kapasitas ${plan.summary.shelter_shortfall} ekor.`
                  : plan.summary.transport_shortfall > 0
                    ? `Kendala utama: kapasitas armada angkut kurang ${plan.summary.transport_shortfall} ekor.`
                    : "Sebagian kelompok dibatasi aturan pengecualian atau belum disertakan dalam verifikasi."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTab("unallocated")}
            className="cursor-pointer font-bold text-[#063B36] hover:underline"
          >
            Lihat alasan lengkap →
          </button>
        </div>
      )}

      {/* Conditional Operator Notice */}
      {!isCoordinator && plan.status === "DRAFT" && (
        <div className="rounded-2xl border border-[#E5E9E0] bg-[#F3F5F0] px-4 py-3 text-xs text-[#4F5D58]">
          Anda masuk sebagai <strong>Operator</strong>. Pengesahan final rencana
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
            Data inventaris atau rekomendasi MAGMA telah berubah — rencana ini
            tidak berlaku sebagai rencana aktif dan perlu diselaraskan ulang.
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

      {/* Unified Tabbed Operational Detail Card */}
      <section
        className="ap-card p-4 sm:p-6"
        aria-label="Rincian penugasan rencana evakuasi"
      >
        <div className="border-b border-[#EDF0E9] pb-4">
          <div
            className="grid w-full grid-cols-2 gap-1 rounded-xl bg-[#F3F5F0] p-1 sm:inline-flex sm:w-auto sm:flex-wrap"
            role="tablist"
            aria-label="Sudut pandang rencana evakuasi"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "groups"}
              onClick={() => setTab("groups")}
              className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors tabular-nums sm:px-3.5 sm:py-1.5 ${
                activeTab === "groups"
                  ? "bg-[#063B36] text-white"
                  : "text-[#5C6B66] hover:text-[#11221E]"
              }`}
            >
              Per Kelompok ({groupedPickups.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "resources"}
              onClick={() => setTab("resources")}
              className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors tabular-nums sm:px-3.5 sm:py-1.5 ${
                activeTab === "resources"
                  ? "bg-[#063B36] text-white"
                  : "text-[#5C6B66] hover:text-[#11221E]"
              }`}
            >
              Armada &amp; Shelter ({vehicleLoads.length}/{shelterLoads.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "unallocated"}
              onClick={() => setTab("unallocated")}
              className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors tabular-nums sm:px-3.5 sm:py-1.5 ${
                activeTab === "unallocated"
                  ? "bg-[#063B36] text-white"
                  : "text-[#5C6B66] hover:text-[#11221E]"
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
                className={`cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors tabular-nums sm:px-3.5 sm:py-1.5 ${
                  activeTab === "diff"
                    ? "bg-[#063B36] text-white"
                    : "text-[#5C6B66] hover:text-[#11221E]"
                }`}
              >
                Perbandingan (#{plan.diff_vs_parent.parent_plan_id})
              </button>
            )}
          </div>
        </div>

        <div className="mt-4">
          {/* TAB 1: Operational Pickup View Grouped by Livestock Group */}
          {activeTab === "groups" && (
            <div className="space-y-3.5">
              {groupedPickups.length === 0 ? (
                <p className="rounded-2xl bg-[#F3F5F0] p-5 text-sm text-[#7E8B86]">
                  Tidak ada alokasi penjemputan pada batasan saat ini. Periksa
                  tab <strong>Belum Teralokasi</strong> untuk melihat penyebabnya.
                </p>
              ) : (
                groupedPickups.map((grp) => (
                  <div
                    key={grp.group_id}
                    className="rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0]/55 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-[#11221E]">
                          {grp.group_name}
                        </h3>
                        {grp.priority !== null && (
                          <span className="px-pill px-pill-neutral">
                            P{grp.priority}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        <span className="font-bold text-[#063B36]">
                          {grp.totalAllocated} ekor dijemput
                        </span>
                        {grp.unallocatedCount > 0 && (
                          <span className="px-pill px-pill-stale">
                            Sisa {grp.unallocatedCount} ekor
                          </span>
                        )}
                      </div>
                    </div>

                    <ul className="divide-y divide-[#EDF0E9] rounded-xl border border-[#EDF0E9] bg-white">
                      {grp.rows.map((r, idx) => (
                        <li
                          key={`${r.vehicle_id}-${r.shelter_id}-${idx}`}
                          className="flex items-start justify-between gap-3 px-3.5 py-3 text-xs sm:items-center sm:px-4 sm:text-sm"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2 sm:space-y-0">
                            <span className="block font-semibold text-[#11221E] sm:inline">
                              {r.vehicle_label}
                            </span>
                            <span
                              className="hidden text-[#7E8B86] sm:inline"
                              aria-hidden="true"
                            >
                              →
                            </span>
                            <span className="block text-[#4F5D58] sm:inline">
                              Tujuan:{" "}
                              <strong className="font-semibold text-[#11221E]">
                                {r.shelter_name}
                              </strong>
                            </span>
                          </div>
                          <span className="shrink-0 whitespace-nowrap font-bold text-[#063B36] tabular-nums">
                            {r.count} ekor
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 2: Fleet (Armada) & Shelter Load Breakdown */}
          {activeTab === "resources" && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Armada Column */}
              <div>
                <h3 className="ap-section-kicker mb-3">
                  Penugasan per Armada ({vehicleLoads.length})
                </h3>
                {vehicleLoads.length === 0 ? (
                  <p className="rounded-2xl bg-[#F3F5F0] p-4 text-xs text-[#7E8B86]">
                    Belum ada armada yang ditugaskan.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {vehicleLoads.map((v) => {
                      const pct =
                        v.maxCapacity && v.maxCapacity > 0
                          ? Math.min(
                              100,
                              Math.round((v.totalAssigned / v.maxCapacity) * 100)
                            )
                          : null;
                      return (
                        <div
                          key={v.vehicle_id}
                          className="rounded-2xl border border-[#EDF0E9] bg-white p-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-[#11221E]">
                              {v.vehicle_label}
                            </p>
                            <span className="text-xs font-bold text-[#063B36] tabular-nums">
                              {v.totalAssigned}
                              {v.maxCapacity !== null
                                ? ` / ${v.maxCapacity} ekor`
                                : " ekor"}
                            </span>
                          </div>
                          {pct !== null && (
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EDF0E9]">
                              <div
                                className="h-full rounded-full bg-[#063B36]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                          <ul className="mt-3 space-y-2 text-xs text-[#5C6B66]">
                            {v.assignments.map((a, idx) => (
                              <li
                                key={idx}
                                className="flex items-start justify-between gap-3"
                              >
                                <span className="min-w-0 leading-snug">
                                  <strong className="font-medium text-[#11221E]">
                                    {a.group_name}
                                  </strong>{" "}
                                  → {a.shelter_name}
                                </span>
                                <span className="shrink-0 whitespace-nowrap font-semibold text-[#11221E] tabular-nums">
                                  {a.count} ekor
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Shelter Column */}
              <div>
                <h3 className="ap-section-kicker mb-3">
                  Keterisian per Shelter ({shelterLoads.length})
                </h3>
                {shelterLoads.length === 0 ? (
                  <p className="rounded-2xl bg-[#F3F5F0] p-4 text-xs text-[#7E8B86]">
                    Belum ada shelter yang menerima alokasi.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {shelterLoads.map((s) => {
                      const pct =
                        s.maxCapacity && s.maxCapacity > 0
                          ? Math.min(
                              100,
                              Math.round((s.totalIncoming / s.maxCapacity) * 100)
                            )
                          : null;
                      return (
                        <div
                          key={s.shelter_id}
                          className="rounded-2xl border border-[#EDF0E9] bg-white p-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-[#11221E]">
                              {s.shelter_name}
                            </p>
                            <span className="text-xs font-bold text-[#063B36] tabular-nums">
                              {s.totalIncoming}
                              {s.maxCapacity !== null
                                ? ` / ${s.maxCapacity} ekor`
                                : " ekor"}
                            </span>
                          </div>
                          {pct !== null && (
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EDF0E9]">
                              <div
                                className={`h-full rounded-full ${
                                  pct >= 100 ? "bg-[#5B8731]" : "bg-[#063B36]"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                          <ul className="mt-3 space-y-2 text-xs text-[#5C6B66]">
                            {s.groups.map((g) => (
                              <li
                                key={g.name}
                                className="flex items-start justify-between gap-3"
                              >
                                <span className="min-w-0 leading-snug">
                                  Dari {g.name}
                                </span>
                                <span className="shrink-0 whitespace-nowrap font-semibold text-[#11221E] tabular-nums">
                                  {g.count} ekor
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Unallocated Groups & Reasons */}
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
                              Dilewati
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

          {/* TAB 4: Plan Version Diff */}
          {activeTab === "diff" && plan.diff_vs_parent && (
            <PlanDiffSection diff={plan.diff_vs_parent} />
          )}
        </div>
      </section>
    </div>
  );
}
