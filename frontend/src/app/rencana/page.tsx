"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { RefreshIcon } from "@/components/AppIcons";
import { AppShell } from "@/components/AppShell";
import { ErrorBanner } from "@/components/ErrorBanner";
import { PlanDetailPanel } from "@/components/plans/PlanDetailPanel";
import {
  approvePlan,
  formatPendingBackendError,
  getAssessment,
  getPlan,
  listPlans,
  listShelters,
  listVehicles,
} from "@/lib/api";
import type {
  Plan,
  PlanListItem,
  PlanStatus,
  PlanningAssessmentDetail,
  Shelter,
  Vehicle,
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
      return "Perlu Diselaraskan";
    case "SUPERSEDED":
      return "Digantikan";
    default:
      return isCoordinator ? "Perlu Disahkan" : "Draft";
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
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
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
      const [listRes, vRes, sRes] = await Promise.all([
        listPlans(token, { limit: 50 }),
        listVehicles(token).catch(() => null),
        listShelters(token).catch(() => null),
      ]);
      if (vRes) setVehicles(vRes.items);
      if (sRes) setShelters(sRes.items);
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
        `Rencana #${res.id} disahkan sebagai rencana aktif.` +
          (res.superseded_plan_id
            ? ` Rencana #${res.superseded_plan_id} sebelumnya ditandai digantikan.`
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
      title="Rencana Evakuasi"
      subtitle={
        isCoordinator
          ? "Penugasan truk angkut dan daya tampung shelter untuk evakuasi ternak — selaraskan saat data berubah, lalu sahkan."
          : "Penugasan truk angkut dan daya tampung shelter hasil perhitungan; pengesahan final dilakukan Koordinator."
      }
      user={user}
      onLogout={logout}
      health={health}
      healthError={healthError}
      source={assessment?.snapshot.source ?? null}
      planMode={selectedPlan?.source_modes.plan_mode ?? health?.plan_mode}
      actions={
        token && planList.length > 0 ? (
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
            <label htmlFor="plan-version-select" className="sr-only">
              Pilih versi riwayat rencana
            </label>
            <select
              id="plan-version-select"
              value={selectedPlan?.id ?? planList[0].id}
              onChange={(e) => void handleSelectPlan(Number(e.target.value))}
              className="h-10 min-w-0 flex-1 cursor-pointer truncate rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3 text-xs font-semibold text-[#11221E] tabular-nums focus:bg-white sm:flex-none sm:px-3.5"
            >
              {planList.map((item) => (
                <option key={item.id} value={item.id}>
                  Rencana #{item.id} —{" "}
                  {formatShortStatus(item.status, isCoordinator)} (
                  {item.summary.total_allocated}/
                  {item.summary.total_livestock_ready} ekor)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              title="Segarkan riwayat rencana"
              aria-label="Segarkan riwayat rencana"
              className="ap-btn-secondary h-10 w-10 shrink-0 px-0"
            >
              <RefreshIcon
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        ) : null
      }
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
              Memuat detail rencana evakuasi…
            </div>
          ) : planList.length === 0 ? (
            <div className="ap-card p-8 text-center">
              <h2 className="text-lg font-bold text-[#11221E]">
                Belum Ada Rencana Evakuasi Tersimpan
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#7E8B86]">
                Selaraskan data kelompok ternak, armada, dan shelter terhadap
                rekomendasi MAGMA terbaru untuk menyusun rencana penugasan
                pertama.
              </p>
              <div className="mt-5 flex justify-center">
                <Link href="/verifikasi" className="ap-btn">
                  Selaraskan &amp; Hitung Rencana
                </Link>
              </div>
            </div>
          ) : (
            selectedPlan && (
              <PlanDetailPanel
                key={selectedPlan.id}
                plan={selectedPlan}
                assessment={assessment}
                vehicles={vehicles}
                shelters={shelters}
                userRole={user?.role ?? null}
                approving={approving}
                onApprove={() => void handleApprove()}
              />
            )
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
          Memuat halaman rencana evakuasi…
        </div>
      }
    >
      <PlansContent />
    </Suspense>
  );
}
