"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { VerifyCheckIcon } from "@/components/AppIcons";
import { BrandLogo } from "@/components/BrandLogo";
import { ErrorBanner } from "@/components/ErrorBanner";
import { MagmaAttributionBar } from "@/components/MagmaAttributionBar";
import {
  getHealth,
  isMockApiMode,
  loginPeternak,
  loginStaff,
} from "@/lib/api";
import { savePeternakSession, saveStaffSession } from "@/lib/session";
import type { HealthResponse } from "@/lib/types";

export type LoginRoleTab = "peternak" | "koordinator";

interface UnifiedLoginViewProps {
  initialRole?: LoginRoleTab;
}

export function UnifiedLoginView({
  initialRole = "peternak",
}: UnifiedLoginViewProps) {
  const router = useRouter();
  const [roleTab, setRoleTab] = useState<LoginRoleTab>(initialRole);

  // Coordinator fields
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // Peternak fields
  const [groupCode, setGroupCode] = useState("");
  const [pin, setPin] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);

  const mockMode = isMockApiMode();
  const portalDisabled =
    health !== null && !health.features.peternak_portal;

  useEffect(() => {
    let active = true;
    getHealth()
      .then((res) => {
        if (!active) return;
        setHealth(res);
        if (!res.features.peternak_portal && initialRole === "peternak") {
          setRoleTab("koordinator");
        }
      })
      .catch(() => {
        if (active) setHealthError(true);
      });
    return () => {
      active = false;
    };
  }, [initialRole]);

  function handleRoleChange(next: LoginRoleTab) {
    setRoleTab(next);
    setError(null);
  }

  async function handleCoordinatorSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginStaff({ username: username.trim(), password });
      if (res.user.role !== "coordinator") {
        throw new Error("Akun ini bukan akun koordinator.");
      }
      saveStaffSession(res.access_token, res.user);
      router.push("/dashboard");
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePeternakSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginPeternak({
        group_code: groupCode.trim(),
        pin: pin.trim(),
      });
      savePeternakSession(res.access_token, res.group);
      setPin("");
      router.push("/peternak");
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  const isKoordinator = roleTab === "koordinator";

  return (
    <div id="top" className="ap-app flex min-h-screen flex-col p-3.5 sm:p-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between py-2">
        <Link
          href="/"
          aria-label="TernakSiaga Beranda"
          className="inline-flex items-center"
        >
          <BrandLogo className="h-8 w-auto" priority />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center py-6">
        <div className="grid grid-cols-1 overflow-hidden rounded-[28px] border border-[#E8ECE4] bg-white p-3 shadow-[0_14px_44px_rgba(17,34,30,0.04)] md:grid-cols-12">
          {/* Left Deep Forest-Teal Aurora Panel — compact on mobile so login form stays above the fold */}
          <div className="ap-aurora-card flex flex-col justify-between p-5 sm:p-7 md:col-span-5 md:p-9">
            <div>
              <span className="inline-flex rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold text-[#F7DF6B]">
                {isKoordinator ? "Akses Koordinator" : "Portal Kelompok Ternak"}
              </span>

              <h1 className="mt-3 text-xl font-bold tracking-tight text-white sm:mt-5 sm:text-2xl md:text-3xl">
                {isKoordinator
                  ? "Koordinasi Evakuasi Ternak Terverifikasi"
                  : "Laporkan Kesiapan & Titik Kumpul Ternak"}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-white/75 sm:mt-3 sm:text-sm">
                {isKoordinator
                  ? "Verifikasi laporan jumlah sapi dan titik kumpul dari peternak, cocokkan dengan rekomendasi MAGMA, lalu sahkan rencana penugasan armada & shelter."
                  : "Masukkan kode kelompok dan PIN 6 digit dari koordinator untuk melaporkan jumlah sapi, menandai titik kumpul di peta, serta memantau rencana penjemputan."}
              </p>
            </div>

            <div className="mt-8 hidden space-y-3 border-t border-white/12 pt-5 text-xs text-white/80 md:block">
              {isKoordinator ? (
                <>
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#5B8731] text-[11px] font-bold text-white">
                      1
                    </span>
                    <span>Daftarkan kelompok &amp; verifikasi laporan peternak</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F7DF6B] text-[11px] font-bold text-[#11221E]">
                      2
                    </span>
                    <span>Selaraskan data lapangan dengan bukti MAGMA</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/20 text-[11px] font-bold text-white">
                      3
                    </span>
                    <span>Hitung &amp; sahkan alokasi armada ke shelter</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#5B8731] text-[11px] font-bold text-white">
                      1
                    </span>
                    <span>Masuk dengan kode kelompok &amp; PIN 6 digit</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F7DF6B] text-[11px] font-bold text-[#11221E]">
                      2
                    </span>
                    <span>Laporkan jumlah sapi &amp; pilih titik kumpul di peta</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/20 text-[11px] font-bold text-white">
                      3
                    </span>
                    <span>Pantau penugasan truk &amp; shelter setelah disetujui</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Clean White Login Form with Role Selector */}
          <div className="flex flex-col justify-center p-5 sm:p-8 md:col-span-7 md:p-10">
            <div className="flex items-center gap-3">
              <span className="ap-icon-box">
                <VerifyCheckIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[#11221E]">
                  Masuk ke TernakSiaga
                </h2>
                <p className="text-xs text-[#7E8B86]">
                  Pilih peran Anda sebelum mengisi kredensial
                </p>
              </div>
            </div>

            {/* Segmented Role Switcher */}
            <div
              className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F3F5F0] p-1.5"
              role="tablist"
              aria-label="Pilih peran masuk"
            >
              <button
                type="button"
                role="tab"
                aria-selected={roleTab === "peternak"}
                onClick={() => handleRoleChange("peternak")}
                className={`h-10 cursor-pointer rounded-xl text-xs font-semibold transition-colors ${
                  roleTab === "peternak"
                    ? "bg-[#063B36] text-white shadow-xs"
                    : "text-[#5C6B66] hover:text-[#11221E]"
                }`}
              >
                Peternak
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={roleTab === "koordinator"}
                onClick={() => handleRoleChange("koordinator")}
                className={`h-10 cursor-pointer rounded-xl text-xs font-semibold transition-colors ${
                  roleTab === "koordinator"
                    ? "bg-[#063B36] text-white shadow-xs"
                    : "text-[#5C6B66] hover:text-[#11221E]"
                }`}
              >
                Koordinator
              </button>
            </div>

            {Boolean(error) && (
              <div className="mt-4">
                <ErrorBanner
                  error={error}
                  title="Gagal masuk"
                  onDismiss={() => setError(null)}
                />
              </div>
            )}

            {isKoordinator ? (
              <>
                {mockMode && (
                  <div className="mt-4 rounded-2xl border border-[#DCE6D4] bg-[#F3F5F0] p-3.5 text-xs leading-relaxed text-[#5C6B66]">
                    Gunakan username{" "}
                    <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#063B36]">
                      koordinator
                    </code>{" "}
                    dengan kata sandi bebas untuk mencoba akun pratinjau.
                  </div>
                )}

                <form
                  onSubmit={handleCoordinatorSubmit}
                  className="mt-5 space-y-4"
                >
                  <div>
                    <label
                      htmlFor="staff-username"
                      className="block text-xs font-semibold text-[#11221E]"
                    >
                      Username Koordinator
                    </label>
                    <input
                      id="staff-username"
                      name="username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="mis. putra"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3.5 text-sm text-[#11221E] placeholder:text-[#7E8B86] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="staff-password"
                      className="block text-xs font-semibold text-[#11221E]"
                    >
                      Kata Sandi
                    </label>
                    <input
                      id="staff-password"
                      name="password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3.5 text-sm text-[#11221E] focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="ap-btn mt-2 h-11 w-full justify-center"
                  >
                    {submitting
                      ? "Memeriksa kredensial…"
                      : "Masuk sebagai Koordinator"}
                  </button>
                </form>
              </>
            ) : portalDisabled ? (
              <div className="mt-5 rounded-2xl border border-[#EDF0E9] bg-[#F3F5F0] p-5 text-sm text-[#5C6B66]">
                <p className="font-semibold text-[#11221E]">
                  Portal Peternak Belum Diaktifkan
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  Server saat ini menonaktifkan fitur portal peternak. Gunakan
                  tab <strong>Koordinator</strong> untuk masuk ke dashboard
                  operasional.
                </p>
              </div>
            ) : (
              <>
                {mockMode && (
                  <div className="mt-4 rounded-2xl border border-[#DCE6D4] bg-[#F3F5F0] p-3.5 text-xs text-[#5C6B66]">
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

                <form onSubmit={handlePeternakSubmit} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="login-group-code"
                      className="block text-xs font-semibold text-[#11221E]"
                    >
                      Kode Kelompok
                    </label>
                    <input
                      id="login-group-code"
                      name="group_code"
                      type="text"
                      required
                      value={groupCode}
                      onChange={(e) => setGroupCode(e.target.value)}
                      placeholder="mis. KLP-RAU-01"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3.5 text-sm text-[#11221E] placeholder:text-[#7E8B86] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-group-pin"
                      className="block text-xs font-semibold text-[#11221E]"
                    >
                      PIN (6 Digit)
                    </label>
                    <input
                      id="login-group-pin"
                      name="pin"
                      type="password"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="6 digit angka dari koordinator"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#DCE2D8] bg-[#F3F5F0] px-3.5 text-sm text-[#11221E] tabular-nums placeholder:text-[#7E8B86] focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="ap-btn mt-2 h-11 w-full justify-center"
                  >
                    {submitting
                      ? "Memeriksa PIN…"
                      : "Masuk sebagai Peternak"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </main>

      <div className="mx-auto w-full max-w-5xl pt-2">
        <MagmaAttributionBar
          variant="app"
          health={health}
          healthError={healthError}
        />
      </div>
    </div>
  );
}
