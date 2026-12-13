"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ErrorBanner } from "@/components/ErrorBanner";
import { PlanDetailPanel } from "@/components/plans/PlanDetailPanel";
import {
  approvePlan,
  formatPendingBackendError,
  getAssessment,
  getPlan,
  listPlans,
} from "@/lib/api";
import type {
  Plan,
  PlanListItem,
  PlanStatus,
  PlanningAssessmentDetail,
} from "@/lib/types";
import { useStaffAuth } from "@/lib/useStaffAuth";

function formatShortStatus(
  status: PlanStatus,
  isCoordinator: boolean
): string {
  switch (status) {
    case "APPROVED":
      return "Disetujui";
    case "STALE":
      return "Stale";
    case "SUPERSEDED":
      return "Digantikan";
    default:
      return isCoordinator ? "Perlu Setujui" : "Draft";
  }
}

function PlansContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryIdRaw = searchParams.get("id");
  const queryPlanId =
    queryIdRaw && Number(queryIdRaw) > 0 ? Number(queryIdRaw) : null;

  const { ready, token, user, health, healthError, logout } = useStaffAuth();
  const [planList, setPlanList] = useState<PlanListItem[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [assessment, setAssessment] =
    useState<PlanningAssessmentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approveNotice, setApproveNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const loadPlanDetail = useCallback(
    async (planId: number) => {
      if (!token) return;
      setError(null);
      try {
        const plan = await getPlan(token, planId);
        setSelectedPlan(plan);
        const assessRes = await Promise.allSettled([
          getAssessment(token, plan.assessment_id),
        ]);
        if (assessRes[0].status === "fulfilled") {
          setAssessment(assessRes[0].value);
        } else {
          setAssessment(null);
        }
      } catch (err) {
        setError(err);
      }
    },
    [token]
  );

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const listRes = await listPlans(token, { limit: 50 });
      setPlanList(listRes.items);
      const targetId =
        queryPlanId && listRes.items.some((p) => p.id === queryPlanId)
          ? queryPlanId
          : (listRes.items[0]?.id ?? null);

      if (targetId !== null) {
        await loadPlanDetail(targetId);
      } else {
        setSelectedPlan(null);
        setAssessment(null);
      }
    } catch (err) {
      setError(formatPendingBackendError(err, "daftar rencana (/api/plans)"));
    } finally {
      setLoading(false);
    }
  }, [token, queryPlanId, loadPlanDetail]);

  useEffect(() => {
    if (ready && token) {
      void loadAll();
    }
  }, [ready, token, loadAll]);

  async function handleSelectPlan(planId: number) {
    setApproveNotice(null);
    router.replace(`/rencana?id=${planId}`);
    await loadPlanDetail(planId);
  }

  async function handleApprove() {
    if (!token || !selectedPlan) return;
    setError(null);
    setApproveNotice(null);
    setApproving(true);
    try {
      const res = await approvePlan(token, selectedPlan.id);
      setApproveNotice(
        `Rencana #${res.id} disetujui secara internal (${res.plan_mode}).` +
          (res.superseded_plan_id
            ? ` Rencana #${res.superseded_plan_id} sebelumnya ditandai SUPERSEDED.`
            : "")
      );
      await loadAll();
    } catch (err) {
      setError(formatPendingBackendError(err, "daftar rencana (/api/plans)"));
    } finally {
      setApproving(false);
    }
  }

  const isCoordinator = user?.role === "coordinator";

  return (
    <AppShell
      activeNav="rencana"
      title="Hasil Rencana"
      subtitle={
        isCoordinator
          ? "Tinjau hasil alokasi kapasitas dan sahkan rencana draft menjadi rencana aktif."
          : "Tinjau hasil perhitungan alokasi dan bandingkan perubahan versi; persetujuan final dilakukan Koordinator."
      }
      user={user}
      onLogout={logout}
      health={health}
      healthError={healthError}
      source={assessment?.snapshot.source ?? null}
      planMode={selectedPlan?.source_modes.plan_mode ?? health?.plan_mode}
    >
      {!ready ? (
        <div className="ap-card p-6 text-sm text-[#7E8B86]">
          Memeriksa sesi petugas…
        </div>
      ) : !token ? (
        <div className="ap-card p-8 text-center">
          <h2 className="text-lg font-bold text-[#11221E]">
            Masuk Diperlukan untuk Melihat Rencana Evakuasi
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#7E8B86]">
            Riwayat rencana dan persetujuan koordinator hanya tersedia bagi
            petugas terautentikasi.
          </p>
          <div className="mt-5 flex justify-center">
            <Link href="/login/koordinator" className="ap-btn">
              Masuk sebagai Koordinator
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {Boolean(error) && (
            <ErrorBanner
              error={error}
              title="Operasi rencana gagal"
              onRetry={() => void loadAll()}
              onDismiss={() => setError(null)}
            />
          )}

          {approveNotice && (
            <div
              role="status"
              className="rounded-2xl border border-[#C6DAB9] bg-[#EEF5EA] px-4 py-3 text-sm font-medium text-[#1C4A21]"
            >
              {approveNotice}
            </div>
          )}

          {loading && !selectedPlan ? (
            <div className="ap-card p-6 text-sm text-[#7E8B86]">
              Memuat riwayat dan detail rencana…
            </div>
          ) : planList.length === 0 ? (
            <div className="ap-card p-8 text-center">
              <h2 className="text-lg font-bold text-[#11221E]">
                Belum Ada Rencana Tersimpan
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#7E8B86]">
                Jalankan verifikasi dan solver di Tahap 2 terlebih dahulu untuk
                menghasilkan rencana alokasi pertama.
              </p>
              <div className="mt-5 flex justify-center">
                <Link href="/verifikasi" className="ap-btn">
                  Ke Tahap 2: Verifikasi &amp; Hitung
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              {/* Plan History Sidebar */}
              <aside
                className="lg:sticky lg:top-6 lg:col-span-3"
                aria-label="Riwayat versi rencana"
              >
                <div className="ap-card p-4">
                  <div className="flex items-center justify-between gap-2 pb-3">
                    <h2 className="ap-section-kicker">
                      Riwayat ({planList.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => void loadAll()}
                      className="cursor-pointer text-xs font-semibold text-[#063B36] hover:underline"
                    >
                      Segarkan
                    </button>
                  </div>

                  <ul className="space-y-2">
                    {planList.map((item) => {
                      const active = selectedPlan?.id === item.id;
                      const statusLabel = formatShortStatus(
                        item.status,
                        isCoordinator
                      );
                      const needsCoordSignoff =
                        isCoordinator && item.status === "DRAFT";
                      const statusCls = active
                        ? item.status === "STALE" || needsCoordSignoff
                          ? "bg-[#F7DF6B] text-[#11221E]"
                          : item.status === "APPROVED"
                            ? "bg-[#5B8731] text-white"
                            : "bg-white/15 text-white"
                        : item.status === "STALE" || needsCoordSignoff
                          ? "bg-[#FDF4CF] text-[#6D5100]"
                          : item.status === "APPROVED"
                            ? "bg-[#E7F0E2] text-[#1C4A21]"
                            : "bg-white text-[#5C6B66]";

                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => void handleSelectPlan(item.id)}
                            className={`w-full cursor-pointer rounded-2xl border p-3.5 text-left transition-all ${
                              active
                                ? "border-[#063B36] bg-[#063B36] text-white shadow-sm"
                                : "border-[#EDF0E9] bg-[#F3F5F0] text-[#11221E] hover:bg-white"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold tabular-nums">
                                Rencana #{item.id}
                              </span>
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${statusCls}`}
                              >
                                {statusLabel}
                              </span>
                            </div>
                            <p
                              className={`mt-2 text-xs tabular-nums ${
                                active ? "text-white/80" : "text-[#7E8B86]"
                              }`}
                            >
                              {item.summary.total_allocated} /{" "}
                              {item.summary.total_livestock_ready} ekor
                              teralokasi
                            </p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </aside>

              {/* Selected Plan Detail */}
              <div className="lg:col-span-9">
                {selectedPlan && (
                  <PlanDetailPanel
                    key={selectedPlan.id}
                    plan={selectedPlan}
                    assessment={assessment}
                    userRole={user?.role ?? null}
                    approving={approving}
                    onApprove={() => void handleApprove()}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

export default function PlansPage() {
  return (
    <Suspense
      fallback={
        <div className="ap-app mx-auto max-w-7xl p-8 text-sm text-[#7E8B86]">
          Memuat halaman hasil rencana…
        </div>
      }
    >
      <PlansContent />
    </Suspense>
  );
}
