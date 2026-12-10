"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ErrorBanner } from "@/components/ErrorBanner";
import { MagmaAttributionBar } from "@/components/MagmaAttributionBar";
import {
  FreshnessBadge,
  PlanModeBadge,
  StagingStatusBadge,
} from "@/components/StatusBadge";
import {
  confirmPeternakStatus,
  getHealth,
  getPeternakStatus,
  isMockApiMode,
  loginPeternak,
} from "@/lib/api";
import { INPUT_BOUNDS } from "@/lib/contractUtils";
import {
  clearPeternakSession,
  getPeternakToken,
  savePeternakSession,
} from "@/lib/session";
import type { HealthResponse, PeternakStatusResponse } from "@/lib/types";

export default function PeternakPortalPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [statusData, setStatusData] = useState<PeternakStatusResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  // Login form
  const [groupCode, setGroupCode] = useState("");
  const [pin, setPin] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Confirm readiness form
  const [reportedCount, setReportedCount] = useState("0");
  const [reportedReady, setReportedReady] = useState(true);
  const [reportedNotes, setReportedNotes] = useState("");
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);

  const mockMode = isMockApiMode();

  const loadStatus = useCallback(async (activeToken: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getPeternakStatus(activeToken);
      setStatusData(res);
      const initialCount =
        res.group.staging?.reported_count ?? res.group.verified_count;
      setReportedCount(String(initialCount));
      setReportedReady(
        res.group.staging?.reported_is_ready ?? res.group.is_ready
      );
      setReportedNotes(res.group.staging?.reported_notes ?? "");
    } catch (err) {
      setError(err);
      clearPeternakSession();
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const saved = getPeternakToken();
    if (saved) setToken(saved);

    getHealth()
      .then((res) => {
        if (!active) return;
        setHealth(res);
        if (res.features.peternak_portal && saved) {
          void loadStatus(saved);
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        if (!active) return;
        setHealthError(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadStatus]);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setAuthSubmitting(true);
    try {
      const res = await loginPeternak({
        group_code: groupCode.trim(),
        pin: pin.trim(),
      });
      savePeternakSession(res.access_token, res.group);
      setToken(res.access_token);
      setPin("");
      await loadStatus(res.access_token);
    } catch (err) {
      setError(err);
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleConfirmSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token) return;
    const parsedCount = Number(reportedCount);
    if (
      !Number.isInteger(parsedCount) ||
      parsedCount < INPUT_BOUNDS.MIN_COUNT ||
      parsedCount > INPUT_BOUNDS.MAX_COUNT
    ) {
      setError(new Error("Jumlah sapi harus berupa bilangan bulat 0–100000."));
      return;
    }

    setError(null);
    setConfirmMessage(null);
    setConfirmSubmitting(true);
    try {
      const res = await confirmPeternakStatus(token, {
        reported_count: parsedCount,
        reported_is_ready: reportedReady,
        reported_notes: reportedNotes.trim() ? reportedNotes.trim() : null,
      });
      setConfirmMessage(res.message);
      await loadStatus(token);
    } catch (err) {
      setError(err);
    } finally {
      setConfirmSubmitting(false);
    }
  }

  function handleLogout() {
    clearPeternakSession();
    setToken(null);
    setStatusData(null);
    setConfirmMessage(null);
  }

  const portalDisabled = health !== null && !health.features.peternak_portal;

  return (
    <div id="top" className="px-scope flex min-h-screen flex-col bg-[#ffffff]">
      <header className="border-b border-[#eef0ea] bg-white">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-4">
          <Link
            href="/"
            className="font-serif text-2xl tracking-tight text-[#000000]"
          >
            TernakSiaga
            <sup className="ml-1 font-sans text-[10px] font-medium tracking-wider text-[#6f6f6f] align-super">
              PETERNAK
            </sup>
          </Link>

          <div className="flex items-center gap-2">
            <PlanModeBadge
              mode={statusData?.plan_mode ?? health?.plan_mode ?? "SIMULATION"}
            />
            {token && (
              <button
                type="button"
                onClick={handleLogout}
                className="px-btn-secondary min-h-[38px] px-3 text-xs"
              >
                Keluar
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 space-y-5 px-4 py-6">
        {Boolean(error) && (
          <ErrorBanner error={error} onDismiss={() => setError(null)} />
        )}

        {portalDisabled ? (
          <section className="px-card p-6">
            <span className="px-pill px-pill-neutral">FITUR P1 NONAKTIF</span>
            <h1 className="mt-3 font-serif text-2xl text-[#121410]">
              Portal Peternak Belum Diaktifkan
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4b5243]">
              Server saat ini menonaktifkan fitur portal peternak. Alur utama
              petugas tetap berjalan normal melalui dashboard petugas.
            </p>
            <div className="mt-4">
              <Link href="/dashboard" className="px-btn-secondary">
                Ke Dashboard Petugas
              </Link>
            </div>
          </section>
        ) : loading ? (
          <section className="px-card p-6 text-sm text-[#4b5243]">
            Memuat portal peternak…
          </section>
        ) : !token || !statusData ? (
          <section className="px-card p-6">
            <span className="px-pill">Portal Kelompok Ternak (P1)</span>
            <h1 className="mt-3 font-serif text-3xl text-[#121410]">
              Konfirmasi Kesiapan Ternak
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4b5243]">
              Masuk dengan kode kelompok dan PIN 6 digit dari petugas desa
              untuk melaporkan perubahan jumlah sapi atau melihat jadwal
              penjemputan yang sudah disetujui.
            </p>

            {mockMode && (
              <div className="mt-4 rounded-2xl border border-[#dfe5d5] bg-[#f6f9ef] p-3.5 text-xs text-[#2c3a10]">
                <strong>Simulasi Lokal:</strong> gunakan kode kelompok{" "}
                <code>KLP-DEMO-01</code> dan PIN 6 digit (mis.{" "}
                <code>482910</code>).
              </div>
            )}

            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="peternak-code"
                  className="block text-xs font-semibold text-[#121410]"
                >
                  Kode Kelompok
                </label>
                <input
                  id="peternak-code"
                  type="text"
                  required
                  value={groupCode}
                  onChange={(e) => setGroupCode(e.target.value)}
                  placeholder="mis. KLP-DEMO-01"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d4dec2] bg-white px-3.5 text-sm text-[#121410]"
                />
              </div>

              <div>
                <label
                  htmlFor="peternak-pin"
                  className="block text-xs font-semibold text-[#121410]"
                >
                  PIN (6 Digit)
                </label>
                <input
                  id="peternak-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="6 digit angka"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d4dec2] bg-white px-3.5 text-sm text-[#121410] tabular-nums"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="px-btn min-h-[44px] w-full justify-center"
              >
                {authSubmitting ? "Memeriksa PIN…" : "Masuk ke Kelompok"}
              </button>
            </form>
          </section>
        ) : (
          <>
            {/* Own Group Summary */}
            <section className="px-card p-5" aria-label="Ringkasan kelompok ternak">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#4d6a10] uppercase">
                  {statusData.group.group_code}
                </span>
                {statusData.group.staging && (
                  <StagingStatusBadge status={statusData.group.staging.status} />
                )}
              </div>
              <h1 className="mt-2 font-serif text-2xl text-[#121410]">
                {statusData.group.name}
              </h1>

              <dl className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-[#eef0ea] bg-white p-4 text-sm tabular-nums">
                <div>
                  <dt className="text-xs text-[#4b5243]">Jumlah Terverifikasi</dt>
                  <dd className="mt-0.5 text-xl font-semibold text-[#121410]">
                    {statusData.group.verified_count} ekor
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#4b5243]">Status Kesiapan</dt>
                  <dd className="mt-0.5 text-base font-semibold text-[#121410]">
                    {statusData.group.is_ready ? "Siap Evakuasi" : "Belum Siap"}
                  </dd>
                </div>
              </dl>

              {statusData.group.staging?.review_note && (
                <p className="mt-3 rounded-xl bg-[#f1f3ee] px-3.5 py-2 text-xs text-[#3d4436]">
                  Catatan petugas: {statusData.group.staging.review_note}
                </p>
              )}
            </section>

            {/* Pickup Plan or STALE Notice */}
            <section className="px-card p-5" aria-label="Status penjemputan">
              <h2 className="text-base font-semibold text-[#121410]">
                Status Penjemputan
              </h2>

              {statusData.pickup_plan ? (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-pill">RENCANA DISETUJUI</span>
                    <PlanModeBadge mode={statusData.pickup_plan.plan_mode} />
                  </div>
                  <p className="text-xs leading-relaxed text-[#4b5243]">
                    {statusData.pickup_plan.notice}
                  </p>
                  <p className="text-sm font-medium text-[#121410] tabular-nums">
                    Dialokasikan:{" "}
                    <strong>{statusData.pickup_plan.allocated_count}</strong> ekor
                    · Belum teralokasi:{" "}
                    <strong>{statusData.pickup_plan.unallocated_count}</strong>{" "}
                    ekor
                  </p>
                  <ul className="space-y-2">
                    {statusData.pickup_plan.assignments.map((a, idx) => (
                      <li
                        key={`${a.vehicle_label}-${idx}`}
                        className="flex items-center justify-between rounded-xl border border-[#eef0ea] bg-white px-3.5 py-2.5 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-[#121410]">
                            {a.vehicle_label}
                          </p>
                          <p className="text-xs text-[#4b5243]">
                            Tujuan: {a.shelter_name}
                          </p>
                        </div>
                        <span className="font-semibold text-[#4d6a10] tabular-nums">
                          {a.count} ekor
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div
                  role="status"
                  className={`mt-3 rounded-2xl border p-4 text-sm ${
                    statusData.plan_notice?.code === "PLAN_STALE"
                      ? "border-[#e6c667] bg-[#fffbeb] text-[#5c3500]"
                      : "border-[#eef0ea] bg-white text-[#4b5243]"
                  }`}
                >
                  {statusData.plan_notice?.message ??
                    "Belum ada rencana penjemputan aktif."}
                </div>
              )}
            </section>

            {/* Report Update (Staging Buffer) */}
            <section className="px-card p-5" aria-label="Kirim pembaruan kesiapan">
              <h2 className="text-base font-semibold text-[#121410]">
                Laporkan Pembaruan Kesiapan
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#4b5243]">
                Laporan masuk ke antrean verifikasi petugas terlebih dahulu
                sebelum mengubah angka rencana aktif.
              </p>

              {confirmMessage && (
                <div
                  role="status"
                  className="mt-3 rounded-xl border border-[#c8d99e] bg-[#f6f9ef] px-4 py-2.5 text-xs font-medium text-[#2c3a10]"
                >
                  {confirmMessage}
                </div>
              )}

              <form onSubmit={handleConfirmSubmit} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="reported-count"
                    className="block text-xs font-semibold text-[#121410]"
                  >
                    Jumlah Sapi Saat Ini (ekor)
                  </label>
                  <input
                    id="reported-count"
                    type="number"
                    min={INPUT_BOUNDS.MIN_COUNT}
                    max={INPUT_BOUNDS.MAX_COUNT}
                    required
                    value={reportedCount}
                    onChange={(e) => setReportedCount(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d4dec2] bg-white px-3.5 text-sm text-[#121410] tabular-nums"
                  />
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[#eef0ea] bg-white px-3.5 py-2 text-sm text-[#121410]">
                  <input
                    type="checkbox"
                    checked={reportedReady}
                    onChange={(e) => setReportedReady(e.target.checked)}
                    className="h-4 w-4 accent-[#4d6a10]"
                  />
                  <span>Ternak sudah siap di titik kumpul untuk diangkut</span>
                </label>

                <div>
                  <label
                    htmlFor="reported-notes"
                    className="block text-xs font-semibold text-[#121410]"
                  >
                    Catatan Lapangan (opsional)
                  </label>
                  <textarea
                    id="reported-notes"
                    rows={3}
                    maxLength={INPUT_BOUNDS.MAX_NOTE_LEN}
                    value={reportedNotes}
                    onChange={(e) => setReportedNotes(e.target.value)}
                    placeholder="mis. 4 ekor tambahan sudah di kandang komunal barat"
                    className="mt-1.5 w-full rounded-xl border border-[#d4dec2] bg-white p-3 text-sm text-[#121410]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={confirmSubmitting}
                  className="px-btn min-h-[44px] w-full justify-center"
                >
                  {confirmSubmitting ? "Mengirim laporan…" : "Kirim Laporan Kesiapan"}
                </button>
              </form>
            </section>

            {/* MAGMA Summary */}
            <section className="px-card p-5" aria-label="Ringkasan aktivitas MAGMA">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#121410]">
                  Ringkasan Aktivitas MAGMA
                </h2>
                {statusData.magma_summary ? (
                  <FreshnessBadge
                    freshness={statusData.magma_summary.source.freshness}
                  />
                ) : (
                  <FreshnessBadge freshness="UNAVAILABLE" />
                )}
              </div>

              {statusData.magma_summary ? (
                <div className="mt-3 space-y-2 text-xs leading-relaxed text-[#4b5243]">
                  <p className="font-semibold text-[#121410]">
                    {statusData.magma_summary.volcano_name} ·{" "}
                    {statusData.magma_summary.status_level ??
                      "Tingkat aktivitas belum tercantum"}
                  </p>
                  <p>
                    {statusData.magma_summary.recommendation_text ??
                      "Ikuti arahan resmi petugas BPBD/PVMBG di lapangan."}
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#4b5243]">
                  Ringkasan aktivitas resmi belum tersedia. Tetap ikuti arahan
                  petugas dan kanal resmi PVMBG.
                </p>
              )}
            </section>
          </>
        )}
      </main>

      <MagmaAttributionBar
        health={health}
        healthError={healthError}
        source={statusData?.magma_summary?.source ?? null}
        planMode={statusData?.plan_mode ?? health?.plan_mode}
      />
    </div>
  );
}
