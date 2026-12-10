"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  PlanAnalyticsIcon,
  PlusIcon,
  RefreshIcon,
  VerifyCheckIcon,
} from "@/components/AppIcons";
import { AppShell } from "@/components/AppShell";
import {
  CapacityBarChart,
  KpiDonutCard,
  type CapacityBarDatum,
} from "@/components/DashboardCharts";
import { ErrorBanner } from "@/components/ErrorBanner";
import { EvacuationMap } from "@/components/EvacuationMap";
import { FreshnessBadge, PlanStatusBadge } from "@/components/StatusBadge";
import {
  ApiClientError,
  evaluatePlan,
  getLatestMagma,
  listPlans,
  refreshMagma,
} from "@/lib/api";
import { formatReviewReasonCode } from "@/lib/contractUtils";
import type { EvaluateResponse, MagmaSnapshot, PlanListItem } from "@/lib/types";
import { useStaffAuth } from "@/lib/useStaffAuth";

function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return "Tidak tersedia";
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

export default function DashboardPage() {
  const { ready, token, user, health, healthError, logout } = useStaffAuth();
  const [snapshot, setSnapshot] = useState<MagmaSnapshot | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluateResponse | null>(null);
  const [plans, setPlans] = useState<PlanListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshingMagma, setRefreshingMagma] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [magmaNotice, setMagmaNotice] = useState<unknown>(null);
  const [visualTab, setVisualTab] = useState<"chart" | "map">("chart");

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    setMagmaNotice(null);

    const [magmaRes, evalRes, plansRes] = await Promise.allSettled([
      getLatestMagma(token),
      evaluatePlan(token),
      listPlans(token, { limit: 5 }),
    ]);

    if (magmaRes.status === "fulfilled") {
      setSnapshot(magmaRes.value);
    } else {
      const err = magmaRes.reason;
      if (err instanceof ApiClientError && err.code === "MAGMA_UNAVAILABLE") {
        setSnapshot(null);
        setMagmaNotice(err);
      } else {
        setError(err);
      }
    }

    if (evalRes.status === "fulfilled") {
      setEvaluation(evalRes.value);
      if (!snapshot && evalRes.value.snapshot) {
        setSnapshot(evalRes.value.snapshot);
      }
    } else {
      setError((prev: unknown) => prev ?? evalRes.reason);
    }

    if (plansRes.status === "fulfilled") {
      setPlans(plansRes.value.items);
    }

    setLoading(false);
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (ready && token) {
      void loadDashboard();
    }
  }, [ready, token, loadDashboard]);

  async function handleRefreshMagma() {
    if (!token) return;
    setRefreshingMagma(true);
    setMagmaNotice(null);
    try {
      const res = await refreshMagma(token, snapshot?.volcano_code);
      setSnapshot(res.snapshot);
      if (res.content_changed || res.invalidated_plan_ids.length > 0) {
        await loadDashboard();
      }
    } catch (err) {
      setMagmaNotice(err);
    } finally {
      setRefreshingMagma(false);
    }
  }

  const groups = evaluation?.inventory.groups ?? [];
  const vehicles = evaluation?.inventory.vehicles ?? [];
  const shelters = evaluation?.inventory.shelters ?? [];

  const totalCattle = groups.reduce((s, g) => s + g.verified_count, 0);
  const readyCattle = groups
    .filter((g) => g.is_ready)
    .reduce((s, g) => s + g.verified_count, 0);
  const readyGroupsCount = groups.filter((g) => g.is_ready).length;

  const availableVehicles = vehicles.filter((v) => v.is_available);
  const totalVehicleCap = availableVehicles.reduce(
    (s, v) => s + v.total_effective_capacity,
    0
  );
  const totalTrips = availableVehicles.reduce(
    (s, v) => s + v.remaining_permitted_trips,
    0
  );

  const verifiedShelters = shelters.filter((s) => s.is_verified);
  const totalShelterCap = verifiedShelters.reduce(
    (s, sh) => s + sh.remaining_capacity,
    0
  );

  const needsReviewItems = (evaluation?.review_items ?? []).filter(
    (r) => r.status === "NEEDS_REVIEW"
  );
  const pendingStagingGroups = groups.filter(
    (g) => g.staging?.status === "PENDING_REVIEW"
  );
  const latestPlan = plans[0] ?? null;

  // Percentage calculations for Air Pay SVG Donut Gauges
  const shelterCoveragePct =
    readyCattle > 0 ? Math.min(100, (totalShelterCap / readyCattle) * 100) : 0;
  const vehicleCoveragePct =
    readyCattle > 0 ? Math.min(100, (totalVehicleCap / readyCattle) * 100) : 0;

  // Dual vertical bar chart data (Kebutuhan Sapi vs Kapasitas / Estimasi)
  const barData: CapacityBarDatum[] = [
    ...groups.slice(0, 4).map((g) => {
      const capShare =
        readyCattle > 0 && g.is_ready
          ? Math.min(
              g.verified_count,
              Math.round((g.verified_count / readyCattle) * totalShelterCap)
            )
          : 0;
      return {
        key: `grp-${g.id}`,
        label: g.group_code,
        primaryValue: g.verified_count,
        secondaryValue: capShare,
        tooltipText: `${g.group_code}: ${capShare}/${g.verified_count} ekor`,
      };
    }),
    {
      key: "armada",
      label: "Armada",
      primaryValue: readyCattle,
      secondaryValue: totalVehicleCap,
      tooltipText: `Armada: ${totalVehicleCap} ekor`,
    },
    {
      key: "shelter",
      label: "Shelter",
      primaryValue: readyCattle,
      secondaryValue: totalShelterCap,
      tooltipText: `Shelter: ${totalShelterCap} ekor`,
    },
  ];

  const isMock = snapshot?.source.magma_source_mode === "MOCK";

  return (
    <AppShell
      activeNav="dashboard"
      title="Dashboard Kesiapsiagaan"
      subtitle="Tahap 1 dari 3 — Pantau aktivitas MAGMA, kapasitas armada & shelter, serta item yang memerlukan verifikasi."
      user={user}
      onLogout={logout}
      health={health}
      healthError={healthError}
      source={snapshot?.source ?? null}
      planMode={evaluation?.plan_mode ?? health?.plan_mode}
      actions={
        token ? (
          <>
            <Link href="/inventaris" className="ap-btn-secondary">
              Kelola Inventaris
            </Link>
            <Link href="/verifikasi" className="ap-btn">
              Verifikasi &amp; Hitung
            </Link>
          </>
        ) : null
      }
    >
      {!ready ? (
        <div className="ap-card p-6 text-sm text-[#7E8B86]">
          Memeriksa sesi petugas…
        </div>
      ) : !token ? (
        <div className="ap-card p-10 text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F5F0] text-[#063B36]">
            <VerifyCheckIcon className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#11221E]">
            Masuk Diperlukan untuk Mengakses Dashboard
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#7E8B86]">
            Dashboard memuat snapshot MAGMA dan inventaris operasional yang
            terproteksi autentikasi petugas.
          </p>
          <div className="mt-6 flex justify-center">
            <Link href="/login" className="ap-btn">
              Masuk sebagai Petugas
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {Boolean(error) && (
            <ErrorBanner
              error={error}
              title="Sebagian data dashboard gagal dimuat"
              onRetry={() => void loadDashboard()}
            />
          )}

          {Boolean(magmaNotice) && (
            <ErrorBanner
              error={magmaNotice}
              title="Pemberitahuan sinkronisasi MAGMA"
              onDismiss={() => setMagmaNotice(null)}
            />
          )}

          {/* AIR PAY 2-COLUMN ASYMMETRIC DASHBOARD GRID */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN (5 cols): Hero Forest-Teal Card + Review & Plan History */}
            <div className="flex flex-col gap-5 lg:col-span-5">
              {/* Dark Forest-Teal Aurora Hero Card (Air Pay 'Balance details' equivalent) */}
              <section
                className="ap-aurora-card p-6"
                aria-label="Status MAGMA dan kesiapan ternak"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-white/75">
                      {snapshot
                        ? `${snapshot.volcano_code} · ${snapshot.volcano_name}`
                        : "Status Aktivitas MAGMA"}
                    </p>
                    <p className="mt-2 text-3xl font-bold tracking-tight text-white tabular-nums sm:text-[34px]">
                      {loading && !evaluation ? "—" : `${readyCattle} ekor`}
                    </p>
                    <p className="mt-1 text-xs text-white/75 tabular-nums">
                      Dari {totalCattle} total sapi · {readyGroupsCount}/
                      {groups.length} kelompok siap evakuasi
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRefreshMagma()}
                    disabled={refreshingMagma}
                    title="Segarkan snapshot MAGMA"
                    aria-label="Segarkan snapshot MAGMA"
                    className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-white/12 text-white transition-colors hover:bg-white/22 disabled:opacity-50"
                  >
                    <RefreshIcon
                      className={`h-4 w-4 ${refreshingMagma ? "animate-spin" : ""}`}
                    />
                  </button>
                </div>

                {/* Activity Level & Freshness Pill Strip */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-[#F7DF6B] px-2.5 py-0.5 text-[11px] font-bold text-[#11221E]">
                    {snapshot?.status_level ?? "Aktivitas belum tersedia"}
                  </span>
                  <FreshnessBadge
                    freshness={snapshot?.source.freshness ?? "UNAVAILABLE"}
                  />
                </div>

                {/* Original MAGMA Recommendation Text (mandatory verbatim display) */}
                <div className="mt-4 rounded-2xl border border-white/12 bg-white/8 p-3.5 backdrop-blur-xs">
                  <p className="text-[10.5px] font-semibold tracking-wider text-[#F7DF6B] uppercase">
                    Rekomendasi Asli (
                    {isMock ? "Contoh Simulasi" : "MAGMA Indonesia, PVMBG"})
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-white/90">
                    {snapshot?.recommendation_text ??
                      "Snapshot aktivitas belum tersedia di cache server; tinjauan manual diperlukan."}
                  </p>
                </div>

                {/* Bottom Fingerprint & Timestamp Row (Air Pay 'Account number' equivalent) */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-3.5 text-[11px] text-white/70 tabular-nums">
                  <span>
                    Diambil: {formatShortTime(snapshot?.source.fetched_at)}
                  </span>
                  {evaluation && (
                    <span className="font-mono text-white/85">
                      INV #{evaluation.fingerprint.inventory_revision} · ASM #
                      {evaluation.fingerprint.assessment_revision}
                    </span>
                  )}
                </div>
              </section>

              {/* Activity & Review History Card (Air Pay 'TRANSACTIONS HISTORY' equivalent) */}
              <section
                className="ap-card flex flex-1 flex-col justify-between p-5"
                aria-label="Daftar pengecualian dan rencana terakhir"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="ap-section-kicker">
                      Perlu Tinjauan &amp; Riwayat
                    </h2>
                    <Link
                      href="/verifikasi"
                      className="text-xs font-semibold text-[#063B36] hover:underline"
                    >
                      Lihat semua ▾
                    </Link>
                  </div>

                  {(evaluation?.blockers ?? []).length > 0 && (
                    <div className="mt-3 space-y-2">
                      {evaluation?.blockers.map((b) => (
                        <div
                          key={b.code}
                          className="rounded-xl border border-[#F3C0C0] bg-[#FDF2F2] px-3.5 py-2.5 text-xs text-[#8F1D1D]"
                        >
                          <strong className="mr-1.5">{b.code}:</strong>
                          {b.message}
                        </div>
                      ))}
                    </div>
                  )}

                  {pendingStagingGroups.length > 0 && (
                    <div className="mt-3 rounded-xl border border-[#ECD67A] bg-[#FEFBEB] px-3.5 py-2.5 text-xs text-[#664C00]">
                      <strong>
                        {pendingStagingGroups.length} laporan peternak (P1)
                      </strong>{" "}
                      menunggu review di{" "}
                      <Link
                        href="/inventaris"
                        className="font-semibold underline"
                      >
                        Inventaris
                      </Link>
                      .
                    </div>
                  )}

                  <div className="mt-4 divide-y divide-[#EDF0E9]">
                    {/* Latest Plan Row */}
                    {latestPlan && (
                      <Link
                        href={`/rencana?id=${latestPlan.id}`}
                        className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-[#F3F5F0]/60"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="ap-icon-box">
                            <PlanAnalyticsIcon className="h-[18px] w-[18px]" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#11221E]">
                              Rencana #{latestPlan.id}
                            </p>
                            <div className="mt-0.5">
                              <PlanStatusBadge status={latestPlan.status} />
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <p className="text-sm font-bold text-[#11221E]">
                            {latestPlan.summary.total_allocated} ekor
                          </p>
                          <p className="text-[11px] text-[#7E8B86]">
                            kurang {latestPlan.summary.shelter_shortfall}
                          </p>
                        </div>
                      </Link>
                    )}

                    {/* Needs-review Exception Items */}
                    {loading && !evaluation ? (
                      <p className="py-4 text-xs text-[#7E8B86]">
                        Memuat evaluasi perubahan…
                      </p>
                    ) : needsReviewItems.length === 0 ? (
                      <div className="py-4 text-xs text-[#5B8731]">
                        Seluruh item evaluasi berstatus{" "}
                        <strong>REUSABLE</strong> — siap dihitung di Tahap 2.
                      </div>
                    ) : (
                      needsReviewItems.slice(0, 4).map((item) => (
                        <Link
                          key={item.item_key}
                          href="/verifikasi"
                          className="flex items-center justify-between gap-3 py-3 transition-colors hover:bg-[#F3F5F0]/60"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="ap-icon-box">
                              <VerifyCheckIcon className="h-[18px] w-[18px]" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#11221E]">
                                {item.item_key}
                              </p>
                              <p className="truncate text-[11.5px] text-[#7E8B86]">
                                {item.reason_codes.length > 0
                                  ? item.reason_codes
                                      .map(formatReviewReasonCode)
                                      .join(" · ")
                                  : "Memerlukan verifikasi petugas"}
                              </p>
                            </div>
                          </div>
                          <span className="px-pill px-pill-stale shrink-0">
                            Tinjau
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-[#EDF0E9] pt-4">
                  <Link href="/verifikasi" className="ap-btn flex-1">
                    Verifikasi &amp; Hitung
                  </Link>
                  {latestPlan && (
                    <Link
                      href={`/rencana?id=${latestPlan.id}`}
                      className="ap-btn-secondary"
                    >
                      Rencana #{latestPlan.id}
                    </Link>
                  )}
                </div>
              </section>
            </div>

            {/* RIGHT COLUMN (7 cols): KPI Donut Rings + Dual-Bar Chart / Leaflet Map */}
            <div className="flex flex-col gap-5 lg:col-span-7">
              {/* Top KPI Donut Ring Card (Air Pay 'SPENDING STATISTICS' equivalent) */}
              <section
                className="ap-card p-5"
                aria-label="Statistik kapasitas dan kesiapan"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="ap-section-kicker">
                    Statistik Kapasitas &amp; Kesiapan
                  </h2>
                  <span className="rounded-xl bg-[#F3F5F0] px-3 py-1.5 text-xs font-semibold text-[#11221E] tabular-nums">
                    {needsReviewItems.length} perlu tinjauan ·{" "}
                    {evaluation?.review_summary.reusable ?? 0} reusable
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-[1fr_1fr_92px]">
                  <KpiDonutCard
                    label="Kapasitas Shelter"
                    valueText={loading && !evaluation ? "—" : `${totalShelterCap}`}
                    sublabel={`${verifiedShelters.length}/${shelters.length} shelter terverifikasi`}
                    percent={shelterCoveragePct}
                    accent="green"
                  />

                  <KpiDonutCard
                    label="Kapasitas Armada"
                    valueText={loading && !evaluation ? "—" : `${totalVehicleCap}`}
                    sublabel={`${availableVehicles.length} armada · ${totalTrips} trip`}
                    percent={vehicleCoveragePct}
                    accent="yellow"
                  />

                  <Link
                    href="/verifikasi"
                    className="ap-dashed-tile min-h-[92px] p-3 text-center"
                  >
                    <PlusIcon className="h-5 w-5" />
                    <span>Hitung</span>
                  </Link>
                </div>
              </section>

              {/* Bottom Visual Panel (Air Pay 'EXPENSES CLASSIFICATION' + Evacuation Map Toggle) */}
              <section
                className="ap-card flex-1 p-5"
                aria-label="Distribusi kapasitas dan peta evakuasi"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="ap-section-kicker">
                    {visualTab === "chart"
                      ? "Klasifikasi Kapasitas Evakuasi"
                      : "Peta & Tabel Koordinat Lereng"}
                  </h2>

                  <div
                    className="inline-flex rounded-xl bg-[#F3F5F0] p-1"
                    role="tablist"
                    aria-label="Pilih tampilan visual"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={visualTab === "chart"}
                      onClick={() => setVisualTab("chart")}
                      className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        visualTab === "chart"
                          ? "bg-[#063B36] text-white"
                          : "text-[#7E8B86] hover:text-[#11221E]"
                      }`}
                    >
                      Grafik Kapasitas
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={visualTab === "map"}
                      onClick={() => setVisualTab("map")}
                      className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        visualTab === "map"
                          ? "bg-[#063B36] text-white"
                          : "text-[#7E8B86] hover:text-[#11221E]"
                      }`}
                    >
                      Peta &amp; Tabel
                    </button>
                  </div>
                </div>

                <div className="mt-4">
                  {visualTab === "chart" ? (
                    <CapacityBarChart
                      data={barData}
                      primaryLegend="Sapi Siap / Kebutuhan"
                      secondaryLegend="Kapasitas / Estimasi Terjangkau"
                    />
                  ) : (
                    <EvacuationMap
                      volcanoName={snapshot?.volcano_name ?? "Gunung Pilot"}
                      volcanoLat={snapshot?.volcano_lat ?? null}
                      volcanoLng={snapshot?.volcano_lng ?? null}
                      geometryGeojson={snapshot?.geometry_geojson ?? null}
                      groups={groups}
                      shelters={shelters}
                    />
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
