"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { ErrorBanner } from "@/components/ErrorBanner";
import { getUserMessage } from "@/lib/userMessages";
import { MagmaAttributionBar } from "@/components/MagmaAttributionBar";
import { LocationPicker } from "@/components/LocationPicker";
import {
  FreshnessBadge,
  StagingStatusBadge,
} from "@/components/StatusBadge";
import {
  confirmPeternakStatus,
  getHealth,
  getPeternakStatus,
  isMockApiMode,
  loginPeternak,
} from "@/lib/api";
import { INPUT_BOUNDS, isValidCoordinatePair } from "@/lib/contractUtils";
import {
  clearPeternakSession,
  getPeternakToken,
  getStaffUser,
  savePeternakSession,
} from "@/lib/session";
import type {
  HealthResponse,
  PeternakStatusResponse,
  StaffUser,
} from "@/lib/types";

export default function PeternakPortalPage() {
  const router = useRouter();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [activeStaffUser, setActiveStaffUser] = useState<StaffUser | null>(null);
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
  const [reportedLocation, setReportedLocation] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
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
      setReportedLocation(
        typeof res.group.staging?.reported_lat === "number" &&
          typeof res.group.staging?.reported_lng === "number"
          ? {
              lat: res.group.staging.reported_lat,
              lng: res.group.staging.reported_lng,
            }
          : null
      );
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
    setActiveStaffUser(getStaffUser());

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
      setActiveStaffUser(null);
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
    if (
      reportedLocation &&
      !isValidCoordinatePair(reportedLocation.lat, reportedLocation.lng)
    ) {
      setError(new Error("Titik kumpul yang dipilih tidak valid."));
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
        reported_lat: reportedLocation?.lat ?? null,
        reported_lng: reportedLocation?.lng ?? null,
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
    router.replace("/");
  }

  const portalDisabled = health !== null && !health.features.peternak_portal;

  return (
    <div id="top" className="ap-app flex min-h-screen flex-col p-3 sm:p-5">
      <header className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 py-2">
        <Link
          href="/"
          aria-label="TernakSiaga Beranda"
          className="inline-flex items-center"
        >
          <BrandLogo className="h-7 w-auto" priority />
        </Link>

        {token && (
          <button
            type="button"
            onClick={handleLogout}
            className="ap-btn-secondary min-h-[38px] px-3 text-xs"
          >
            Keluar
          </button>
        )}
      </header>

      <main className="mx-auto my-2 w-full max-w-xl flex-1 space-y-4 rounded-[26px] border border-[#E8ECE4] bg-white p-4 shadow-[0_12px_36px_rgba(17,34,30,0.035)] sm:p-6">
        {Boolean(error) && (
          <ErrorBanner error={error} onDismiss={() => setError(null)} />
        )}

        {portalDisabled ? (
          <section className="ap-card p-6">
            <span className="px-pill px-pill-neutral">FITUR P1 NONAKTIF</span>
            <h1 className="mt-3 text-xl font-bold text-[#11221E]">
              Portal Peternak Belum Diaktifkan
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#7E8B86]">
              Server saat ini menonaktifkan fitur portal peternak. Alur utama
              petugas tetap berjalan normal melalui dashboard petugas.
            </p>
            <div className="mt-4">
              <Link href="/dashboard" className="ap-btn-secondary">
                Ke Dashboard Petugas
              </Link>
            </div>
          </section>
        ) : loading ? (
          <section className="ap-card p-6 text-sm text-[#7E8B86]">
            Memuat portal peternak…
          </section>
        ) : !token || !statusData ? (
          <section className="space-y-5">
            <div className="ap-aurora-card p-6">
              <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-[#F7DF6B]">
                Portal Kelompok Ternak (P1)
              </span>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">
                Konfirmasi Kesiapan Ternak
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-white/80">
                Masuk dengan kode kelompok dan PIN 6 digit dari petugas desa
                untuk melaporkan perubahan jumlah sapi atau melihat rencana
                penjemputan yang sudah disetujui.
              </p>
            </div>

            {activeStaffUser && (
              <div className="rounded-2xl border border-[#ECD67A] bg-[#FEFBEB] p-3.5 text-xs leading-relaxed text-[#664C00]">
                Anda sedang masuk sebagai{" "}
                <strong>
                  {activeStaffUser.role === "coordinator"
                    ? "Koordinator"
                    : "Operator"}
                </strong>{" "}
                ({activeStaffUser.username}). Masuk dengan PIN peternak di sini
                akan otomatis mengakhiri sesi petugas.{" "}
                <Link
                  href="/dashboard"
                  className="font-semibold text-[#063B36] underline"
                >
                  Kembali ke Dashboard
                </Link>
              </div>
            )}

            {mockMode && (
              <div className="rounded-2xl bg-[#F3F5F0] p-3.5 text-xs text-[#5C6B66]">
                Contoh akses:{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#063B36]">
                  KLP-DEMO-01
                </code>{" "}
                · PIN{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#063B36]">
                  482910
                </code>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="peternak-code"
                  className="block text-xs font-semibold text-[#11221E]"
                >
                  Kode Kelompok
                </label>
                <input
                  id="peternak-code"
                  type="text"
                  required
                  value={groupCode}
                  onChange={(e) => setGroupCode(e.target.value)}
                  placeholder="mis. KLP-RAU-01"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3.5 text-sm text-[#11221E] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="peternak-pin"
                  className="block text-xs font-semibold text-[#11221E]"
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
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3.5 text-sm text-[#11221E] tabular-nums focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="ap-btn min-h-[44px] w-full justify-center"
              >
                {authSubmitting ? "Memeriksa PIN…" : "Masuk ke Kelompok"}
              </button>
            </form>

            <p className="border-t border-[#EDF0E9] pt-4 text-center text-xs text-[#7E8B86]">
              Petugas atau Koordinator?{" "}
              <Link
                href="/login/koordinator"
                className="font-semibold text-[#063B36] hover:underline"
              >
                Masuk sebagai Koordinator
              </Link>
            </p>
          </section>
        ) : (
          <>
            {/* Own Group Hero Aurora Summary */}
            <section
              className="ap-aurora-card p-5"
              aria-label="Ringkasan kelompok ternak"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-wider text-[#F7DF6B] uppercase">
                  {statusData.group.group_code}
                </span>
                {statusData.group.staging && (
                  <StagingStatusBadge status={statusData.group.staging.status} />
                )}
              </div>
              <h1 className="mt-2 text-xl font-bold text-white">
                {statusData.group.name}
              </h1>

              <dl className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-white/10 p-3.5 text-sm tabular-nums sm:p-4">
                <div className="min-w-0">
                  <dt className="text-[11px] text-white/75">
                    Jumlah Terverifikasi
                  </dt>
                  <dd className="mt-0.5 whitespace-nowrap text-xl font-bold text-white sm:text-2xl">
                    {statusData.group.verified_count} ekor
                  </dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-[11px] text-white/75">Status Kesiapan</dt>
                  <dd className="mt-0.5 text-sm font-bold text-[#F7DF6B] sm:text-base">
                    {statusData.group.is_ready ? "Siap Evakuasi" : "Belum Siap"}
                  </dd>
                </div>
              </dl>

              {statusData.group.staging?.review_note && (
                <p className="mt-3 rounded-xl bg-white/10 px-3.5 py-2 text-xs text-white/90">
                  Catatan petugas: {statusData.group.staging.review_note}
                </p>
              )}
            </section>

            {/* Onboarding Banner when newly registered by coordinator and awaiting first report */}
            {statusData.group.verified_count === 0 &&
              !statusData.group.is_ready &&
              statusData.group.staging?.status === "NONE" && (
                <div
                  role="status"
                  className="rounded-2xl border border-[#DCE6D4] bg-[#F3F5F0] p-4 text-xs leading-relaxed text-[#11221E]"
                >
                  <p className="font-semibold text-[#063B36]">
                    Akun kelompok Anda sudah terdaftar
                  </p>
                  <p className="mt-1 text-[#5C6B66]">
                    Lengkapi <strong>jumlah sapi saat ini</strong>, tandai{" "}
                    <strong>kesiapan</strong>, dan pilih{" "}
                    <strong>titik kumpul di peta</strong> pada formulir di bawah
                    agar Koordinator dapat memverifikasi dan mengalokasikan
                    armada.
                  </p>
                </div>
              )}

            {/* Pickup Plan or STALE Notice */}
            <section className="ap-card p-5" aria-label="Status penjemputan">
              <h2 className="ap-section-kicker">Status Penjemputan</h2>

              {statusData.pickup_plan ? (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-pill">Rencana Disetujui</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#7E8B86]">
                    {statusData.pickup_plan.notice}
                  </p>
                  <p className="text-sm font-medium text-[#11221E] tabular-nums">
                    Dialokasikan:{" "}
                    <strong>{statusData.pickup_plan.allocated_count}</strong>{" "}
                    ekor · Belum teralokasi:{" "}
                    <strong>{statusData.pickup_plan.unallocated_count}</strong>{" "}
                    ekor
                  </p>
                  <ul className="space-y-2">
                    {statusData.pickup_plan.assignments.map((a, idx) => (
                      <li
                        key={`${a.vehicle_label}-${idx}`}
                        className="flex items-start justify-between gap-3 rounded-xl bg-[#F3F5F0] px-3.5 py-2.5 text-sm sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#11221E]">
                            {a.vehicle_label}
                          </p>
                          <p className="text-xs text-[#7E8B86]">
                            Tujuan: {a.shelter_name}
                          </p>
                        </div>
                        <span className="shrink-0 whitespace-nowrap font-bold text-[#063B36] tabular-nums">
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
                      ? "border-[#ECD67A] bg-[#FEFBEB] text-[#664C00]"
                      : "border-[#EDF0E9] bg-[#F3F5F0] text-[#7E8B86]"
                  }`}
                >
                  {(statusData.plan_notice
                    ? getUserMessage(statusData.plan_notice.code)
                    : null) ??
                    "Belum ada rencana penjemputan aktif."}
                </div>
              )}
            </section>

            {/* Report Update (Staging Buffer) */}
            <section
              className="ap-card p-5"
              aria-label="Kirim pembaruan kesiapan"
            >
              <h2 className="ap-section-kicker">Laporkan Pembaruan Kesiapan</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#7E8B86]">
                Laporan masuk ke antrean verifikasi petugas terlebih dahulu
                sebelum mengubah angka rencana aktif.
              </p>

              {confirmMessage && (
                <div
                  role="status"
                  className="mt-3 rounded-xl border border-[#C6DAB9] bg-[#EEF5EA] px-4 py-2.5 text-xs font-medium text-[#1C4A21]"
                >
                  {confirmMessage}
                </div>
              )}

              <form onSubmit={handleConfirmSubmit} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="reported-count"
                    className="block text-xs font-semibold text-[#11221E]"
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
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3.5 text-sm text-[#11221E] tabular-nums focus:bg-white"
                  />
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl bg-[#F3F5F0] px-3.5 py-2 text-sm text-[#11221E]">
                  <input
                    type="checkbox"
                    checked={reportedReady}
                    onChange={(e) => setReportedReady(e.target.checked)}
                    className="h-4 w-4 accent-[#063B36]"
                  />
                  <span>Ternak sudah siap di titik kumpul untuk diangkut</span>
                </label>

                <div>
                  <p className="block text-xs font-semibold text-[#11221E]">
                    Pilih Usulan Titik Kumpul (opsional)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#7E8B86]">
                    Geser dan perbesar peta ke area yang tepat, lalu ketuk lokasi tempat ternak akan berkumpul. Koordinator meninjau usulan ini sebelum dipakai dalam perencanaan.
                  </p>
                  <div className="mt-3">
                    <LocationPicker
                      value={reportedLocation}
                      onChange={setReportedLocation}
                    />
                  </div>
                  <p className="mt-2 text-xs font-medium text-[#063B36]" aria-live="polite">
                    {reportedLocation
                      ? "Titik sudah dipilih dan akan dikirim sebagai usulan untuk ditinjau koordinator."
                      : "Belum ada titik dipilih. Ketuk peta untuk menandai lokasi."}
                  </p>
                  {reportedLocation && (
                    <button
                      type="button"
                      onClick={() => setReportedLocation(null)}
                      className="mt-2 text-xs font-semibold text-[#8F1D1D] underline"
                    >
                      Hapus titik usulan
                    </button>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reported-notes"
                    className="block text-xs font-semibold text-[#11221E]"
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
                    className="mt-1.5 w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] p-3 text-sm text-[#11221E] focus:bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={confirmSubmitting}
                  className="ap-btn min-h-[44px] w-full justify-center"
                >
                  {confirmSubmitting
                    ? "Mengirim laporan…"
                    : "Kirim Laporan Kesiapan"}
                </button>
              </form>
            </section>

            {/* MAGMA Summary */}
            <section
              className="ap-card p-5"
              aria-label="Ringkasan aktivitas MAGMA"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="ap-section-kicker">Ringkasan Aktivitas MAGMA</h2>
                {statusData.magma_summary &&
                statusData.magma_summary.source.freshness !== "FRESH" ? (
                  <FreshnessBadge
                    freshness={statusData.magma_summary.source.freshness}
                  />
                ) : !statusData.magma_summary ? (
                  <FreshnessBadge freshness="UNAVAILABLE" />
                ) : null}
              </div>

              {statusData.magma_summary ? (
                <div className="mt-3 space-y-2 text-xs leading-relaxed text-[#7E8B86]">
                  <p className="font-semibold text-[#11221E]">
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
                <p className="mt-2 text-xs text-[#7E8B86]">
                  Ringkasan aktivitas resmi belum tersedia. Tetap ikuti arahan
                  petugas dan kanal resmi PVMBG.
                </p>
              )}
            </section>
          </>
        )}

        <div className="pt-2">
          <MagmaAttributionBar
            variant="app"
            health={health}
            healthError={healthError}
            source={statusData?.magma_summary?.source ?? null}
            planMode={statusData?.plan_mode ?? health?.plan_mode}
          />
        </div>
      </main>
    </div>
  );
}
