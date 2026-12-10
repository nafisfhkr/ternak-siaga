"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ErrorBanner } from "@/components/ErrorBanner";
import { PlanDetailPanel } from "@/components/plans/PlanDetailPanel";
import { PlanStatusBadge } from "@/components/StatusBadge";
import { approvePlan, getAssessment, getPlan, listPlans } from "@/lib/api";
import type { Plan, PlanListItem, PlanningAssessmentDetail } from "@/lib/types";
import { useStaffAuth } from "@/lib/useStaffAuth";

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
      setError(err);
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
      setError(err);
    } finally {
      setApproving(false);
    }
  }

  return (
    <AppShell
      activeNav="rencana"
      title="Hasil Rencana & Persetujuan Koordinator"
      subtitle="Tahap 3 dari 3 — Tinjau alokasi kapasitas agregat, alasan sisa kebutuhan, selisih antar versi, dan persetujuan internal."
      user={user}
      onLogout={logout}
      health={health}
      healthError={healthError}
      source={assessment?.snapshot.source ?? null}
      planMode={selectedPlan?.source_modes.plan_mode ?? health?.plan_mode}
      actions={
        token ? (
          <>
            <Link href="/dashboard" className="px-btn-secondary">
              Dashboard
            </Link>
            <Link href="/verifikasi" className="px-btn">
              Verifikasi &amp; Hitung Baru
            </Link>
          </>
        ) : null
      }
    >
      {!ready ? (
        <div className="px-card p-6 text-sm text-[#4b5243]">
          Memeriksa sesi petugas…
        </div>
      ) : !token ? (
        <div className="px-card p-8 text-center">
          <h2 className="text-xl font-semibold text-[#121410]">
            Masuk Diperlukan untuk Melihat Rencana Evakuasi
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#4b5243]">
            Riwayat rencana dan persetujuan koordinator hanya tersedia bagi
            petugas terautentikasi.
          </p>
          <div className="mt-5 flex justify-center">
            <Link href="/login" className="px-btn">
              Masuk sebagai Petugas
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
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
              className="rounded-2xl border border-[#c8d99e] bg-[#f6f9ef] px-4 py-3 text-sm font-medium text-[#2c3a10]"
            >
              {approveNotice}
            </div>
          )}

          {loading && !selectedPlan ? (
            <div className="px-card p-6 text-sm text-[#4b5243]">
              Memuat riwayat dan detail rencana…
            </div>
          ) : planList.length === 0 ? (
            <div className="px-card p-8 text-center">
              <h2 className="text-xl font-semibold text-[#121410]">
                Belum Ada Rencana Tersimpan
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#4b5243]">
                Jalankan verifikasi dan solver di Tahap 2 terlebih dahulu untuk
                menghasilkan rencana alokasi pertama.
              </p>
              <div className="mt-5 flex justify-center">
                <Link href="/verifikasi" className="px-btn">
                  Ke Tahap 2: Verifikasi &amp; Hitung
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Plan History Sidebar */}
              <aside className="lg:col-span-3" aria-label="Riwayat versi rencana">
                <div className="px-card p-4">
                  <div className="flex items-center justify-between gap-2 pb-3">
                    <h2 className="text-sm font-semibold text-[#121410]">
                      Riwayat Rencana ({planList.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => void loadAll()}
                      className="text-xs font-semibold text-[#4d6a10] underline"
                    >
                      Segarkan
                    </button>
                  </div>

                  <ul className="space-y-2">
                    {planList.map((item) => {
                      const active = selectedPlan?.id === item.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => void handleSelectPlan(item.id)}
                            className={`w-full rounded-2xl border p-3 text-left transition-colors ${
                              active
                                ? "border-[#4d6a10] bg-white shadow-xs"
                                : "border-[#eef0ea] bg-white/70 hover:bg-white"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-[#121410] tabular-nums">
                                Rencana #{item.id}
                              </span>
                            </div>
                            <div className="mt-1.5">
                              <PlanStatusBadge status={item.status} />
                            </div>
                            <p className="mt-2 text-xs text-[#4b5243] tabular-nums">
                              Teralokasi {item.summary.total_allocated}/
                              {item.summary.total_livestock_ready} siap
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
        <div className="px-scope mx-auto max-w-7xl p-8 text-sm text-[#4b5243]">
          Memuat halaman hasil rencana…
        </div>
      }
    >
      <PlansContent />
    </Suspense>
  );
}
