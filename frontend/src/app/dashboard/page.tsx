"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ErrorBanner } from "@/components/ErrorBanner";
import { EvacuationMap } from "@/components/EvacuationMap";
import { MagmaStatusCard } from "@/components/MagmaStatusCard";
import { PlanStatusBadge } from "@/components/StatusBadge";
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

export default function DashboardPage() {
  const { ready, token, user, health, healthError, logout } = useStaffAuth();
  const [snapshot, setSnapshot] = useState<MagmaSnapshot | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluateResponse | null>(null);
  const [plans, setPlans] = useState<PlanListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshingMagma, setRefreshingMagma] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [magmaNotice, setMagmaNotice] = useState<unknown>(null);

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

  return (
    <AppShell
      activeNav="dashboard"
      title="Dashboard Kesiapsiagaan & Perubahan"
      subtitle="Tahap 1 dari 3 — Pantau aktivitas MAGMA, ringkasan inventaris siap, serta pengecualian yang perlu ditinjau sebelum optimasi."
      user={user}
      onLogout={logout}
      health={health}
      healthError={healthError}
      source={snapshot?.source ?? null}
      planMode={evaluation?.plan_mode ?? health?.plan_mode}
      actions={
        token ? (
          <>
            <Link href="/inventaris" className="px-btn-secondary">
              Kelola Inventaris
            </Link>
            <Link href="/verifikasi" className="px-btn">
              Verifikasi &amp; Hitung Rencana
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
            Masuk Diperlukan untuk Mengakses Dashboard
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#4b5243]">
            Dashboard memuat snapshot MAGMA dan inventaris operasional yang
            terproteksi autentikasi petugas.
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

          {/* MAGMA Activity Status Card */}
          <MagmaStatusCard
            snapshot={snapshot}
            onRefresh={() => void handleRefreshMagma()}
            refreshing={refreshingMagma}
          />

          {/* 4 KPI Summary Cards */}
          <section
            aria-label="Ringkasan kapasitas dan kesiapan"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="px-card p-5">
              <p className="text-xs font-semibold text-[#4d6a10] uppercase">
                Sapi Siap Evakuasi
              </p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#121410] tabular-nums">
                {loading && !evaluation ? "—" : readyCattle}
                <span className="ml-1.5 text-sm font-normal text-[#4b5243]">
                  / {totalCattle} ekor
                </span>
              </p>
              <p className="mt-1 text-xs text-[#4b5243] tabular-nums">
                {readyGroupsCount} dari {groups.length} kelompok siap
              </p>
            </div>

            <div className="px-card p-5">
              <p className="text-xs font-semibold text-[#4d6a10] uppercase">
                Kapasitas Armada
              </p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#121410] tabular-nums">
                {loading && !evaluation ? "—" : totalVehicleCap}
                <span className="ml-1.5 text-sm font-normal text-[#4b5243]">
                  ekor
                </span>
              </p>
              <p className="mt-1 text-xs text-[#4b5243] tabular-nums">
                {availableVehicles.length} armada tersedia · {totalTrips} trip
              </p>
            </div>

            <div className="px-card p-5">
              <p className="text-xs font-semibold text-[#4d6a10] uppercase">
                Shelter Terverifikasi
              </p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#121410] tabular-nums">
                {loading && !evaluation ? "—" : totalShelterCap}
                <span className="ml-1.5 text-sm font-normal text-[#4b5243]">
                  ekor
                </span>
              </p>
              <p className="mt-1 text-xs text-[#4b5243] tabular-nums">
                {verifiedShelters.length} dari {shelters.length} shelter aktif
              </p>
            </div>

            <div
              className={`px-card p-5 ${
                needsReviewItems.length > 0
                  ? "border-[#e6c667] bg-[#fffdf5]"
                  : ""
              }`}
            >
              <p className="text-xs font-semibold text-[#4d6a10] uppercase">
                Perlu Verifikasi
              </p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-[#121410] tabular-nums">
                {loading && !evaluation
                  ? "—"
                  : (evaluation?.review_summary.needs_review ?? 0)}
                <span className="ml-1.5 text-sm font-normal text-[#4b5243]">
                  item
                </span>
              </p>
              <p className="mt-1 text-xs text-[#4b5243] tabular-nums">
                {evaluation?.review_summary.reusable ?? 0} keputusan lama masih
                berlaku
              </p>
            </div>
          </section>

          {/* Exception-Based Review Summary + Latest Plan */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section
              className="px-card p-6 lg:col-span-2"
              aria-label="Daftar item yang membutuhkan perhatian"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-[#121410]">
                    Pengecualian &amp; Perubahan Perlu Tinjauan
                  </h2>
                  <p className="text-xs text-[#4b5243]">
                    Item yang tidak berubah diringkas otomatis; Anda cukup
                    memeriksa item yang terdampak di bawah ini.
                  </p>
                </div>
                <Link href="/verifikasi" className="px-btn text-xs">
                  Buka Layar Verifikasi
                </Link>
              </div>

              {(evaluation?.blockers ?? []).length > 0 && (
                <div className="mt-4 space-y-2">
                  {evaluation?.blockers.map((b) => (
                    <div
                      key={b.code}
                      className="rounded-xl border border-[#f5b7b7] bg-[#fef2f2] px-4 py-2.5 text-xs text-[#7f1d1d]"
                    >
                      <strong className="mr-2">{b.code}:</strong>
                      {b.message}
                    </div>
                  ))}
                </div>
              )}

              {pendingStagingGroups.length > 0 && (
                <div className="mt-4 rounded-2xl border border-[#e6c667] bg-[#fffbeb] p-4 text-xs text-[#5c3500]">
                  <p className="font-semibold">
                    {pendingStagingGroups.length} Laporan Peternak Menunggu
                    Verifikasi (Staging P1)
                  </p>
                  <p className="mt-1">
                    Laporan baru tidak mengubah angka terverifikasi sebelum Anda
                    menerimanya di halaman{" "}
                    <Link href="/inventaris" className="font-semibold underline">
                      Inventaris
                    </Link>
                    .
                  </p>
                </div>
              )}

              <div className="mt-4 space-y-2.5">
                {loading && !evaluation ? (
                  <p className="text-sm text-[#4b5243]">
                    Memuat evaluasi perubahan…
                  </p>
                ) : needsReviewItems.length === 0 ? (
                  <div className="rounded-2xl border border-[#e4ead9] bg-white p-4 text-sm text-[#2c3a10]">
                    Seluruh item evaluasi berstatus <strong>REUSABLE</strong>.
                    Anda dapat langsung mengonfirmasi dan menghitung rencana di
                    Tahap 2.
                  </div>
                ) : (
                  needsReviewItems.map((item) => (
                    <div
                      key={item.item_key}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e4ead9] bg-white px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#121410]">
                          {item.item_key}
                        </p>
                        <p className="mt-0.5 text-xs text-[#4b5243]">
                          {item.reason_codes.length > 0
                            ? item.reason_codes
                                .map(formatReviewReasonCode)
                                .join(" · ")
                            : "Memerlukan verifikasi petugas"}
                        </p>
                      </div>
                      <span className="px-pill px-pill-stale">
                        Perlu Tinjauan
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Latest Plan Status Card */}
            <section
              className="px-card flex flex-col justify-between p-6"
              aria-label="Status rencana terbaru"
            >
              <div>
                <h2 className="text-lg font-semibold text-[#121410]">
                  Rencana Terakhir
                </h2>
                {latestPlan ? (
                  <div className="mt-3 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#121410] tabular-nums">
                        Rencana #{latestPlan.id}
                      </span>
                      <PlanStatusBadge status={latestPlan.status} />
                    </div>
                    <p className="text-xs text-[#4b5243] tabular-nums">
                      Teralokasi{" "}
                      <strong>{latestPlan.summary.total_allocated}</strong> dari{" "}
                      {latestPlan.summary.total_livestock_ready} sapi siap
                      (kurang shelter {latestPlan.summary.shelter_shortfall}).
                    </p>
                    {latestPlan.stale_reasons.length > 0 && (
                      <div className="rounded-xl border border-[#e6c667] bg-[#fffbeb] p-3 text-xs text-[#5c3500]">
                        {latestPlan.stale_reasons[0]}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-[#4b5243]">
                    Belum ada rencana tersimpan. Lanjutkan ke Tahap 2 untuk
                    memverifikasi dan menghitung rencana pertama.
                  </p>
                )}
              </div>

              <div className="mt-6 flex flex-col gap-2 border-t border-[#eef0ea] pt-4">
                <Link href="/verifikasi" className="px-btn w-full justify-center">
                  Verifikasi &amp; Hitung Rencana
                </Link>
                {latestPlan && (
                  <Link
                    href={`/rencana?id=${latestPlan.id}`}
                    className="px-btn-secondary w-full justify-center"
                  >
                    Lihat Hasil Rencana #{latestPlan.id}
                  </Link>
                )}
              </div>
            </section>
          </div>

          {/* Client-only Leaflet Map + Table Fallback */}
          <EvacuationMap
            volcanoName={snapshot?.volcano_name ?? "Gunung Pilot"}
            volcanoLat={snapshot?.volcano_lat ?? null}
            volcanoLng={snapshot?.volcano_lng ?? null}
            geometryGeojson={snapshot?.geometry_geojson ?? null}
            groups={groups}
            shelters={shelters}
          />
        </div>
      )}
    </AppShell>
  );
}
