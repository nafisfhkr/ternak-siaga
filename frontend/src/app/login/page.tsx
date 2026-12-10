"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { SparkStarIcon, VerifyCheckIcon } from "@/components/AppIcons";
import { ErrorBanner } from "@/components/ErrorBanner";
import { MagmaAttributionBar } from "@/components/MagmaAttributionBar";
import { PlanModeBadge } from "@/components/StatusBadge";
import { getHealth, isMockApiMode, loginStaff } from "@/lib/api";
import { saveStaffSession } from "@/lib/session";
import type { HealthResponse } from "@/lib/types";

export default function StaffLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);

  const mockMode = isMockApiMode();

  useEffect(() => {
    let active = true;
    getHealth()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealthError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await loginStaff({ username: username.trim(), password });
      saveStaffSession(res.access_token, res.user);
      router.push("/dashboard");
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div id="top" className="ap-app flex min-h-screen flex-col p-3.5 sm:p-6">
      {/* Top compact bar on #F2F4EF */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between py-2">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-[#11221E]"
        >
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#063B36] text-xs font-bold text-[#F7DF6B]"
            aria-hidden="true"
          >
            TS
          </span>
          <span>TernakSiaga</span>
        </Link>

        <div className="flex items-center gap-2.5">
          <PlanModeBadge mode={health?.plan_mode ?? "SIMULATION"} />
          <Link href="/dashboard" className="ap-btn-secondary min-h-[38px] text-xs">
            Ke Dashboard
          </Link>
        </div>
      </header>

      {/* Main Split Card inside Crisp White Container */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center py-6">
        <div className="grid grid-cols-1 overflow-hidden rounded-[28px] border border-[#E8ECE4] bg-white p-3 shadow-[0_14px_44px_rgba(17,34,30,0.04)] md:grid-cols-12">
          {/* Left Deep Forest-Teal Aurora Panel */}
          <div className="ap-aurora-card flex flex-col justify-between p-7 sm:p-9 md:col-span-5">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold text-[#F7DF6B]">
                <SparkStarIcon className="h-3.5 w-3.5" />
                <span>Akses Petugas Lapangan</span>
              </div>

              <h1 className="mt-5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Perencanaan Evakuasi Ternak Terverifikasi
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-white/75">
                Masuk sebagai Operator atau Koordinator untuk memantau bukti
                MAGMA, memelihara inventaris, serta menyusun rencana alokasi
                berbasis OR-Tools CP-SAT.
              </p>
            </div>

            <div className="mt-8 space-y-3 border-t border-white/12 pt-5 text-xs text-white/80">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#5B8731] text-[11px] font-bold text-white">
                  1
                </span>
                <span>Pantau status MAGMA &amp; kesiapan ternak</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#F7DF6B] text-[11px] font-bold text-[#11221E]">
                  2
                </span>
                <span>Verifikasi perubahan &amp; hitung CP-SAT</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/20 text-[11px] font-bold text-white">
                  3
                </span>
                <span>Tinjau alokasi &amp; persetujuan koordinator</span>
              </div>
            </div>
          </div>

          {/* Right Clean White Login Form */}
          <div className="flex flex-col justify-center p-6 sm:p-10 md:col-span-7">
            <div className="flex items-center gap-3">
              <span className="ap-icon-box">
                <VerifyCheckIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[#11221E]">
                  Masuk ke Sistem
                </h2>
                <p className="text-xs text-[#7E8B86]">
                  Sesi petugas terproteksi JWT · maks 5 percobaan/15 menit
                </p>
              </div>
            </div>

            {mockMode && (
              <div className="mt-5 rounded-2xl border border-[#DCE6D4] bg-[#F3F5F0] p-4 text-xs leading-relaxed text-[#11221E]">
                <p className="font-bold text-[#063B36]">
                  Mode Simulasi Frontend Aktif
                </p>
                <p className="mt-1 text-[#5C6B66]">
                  Masukkan username mengandung{" "}
                  <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#063B36]">
                    koordinator
                  </code>{" "}
                  untuk peran Koordinator, atau{" "}
                  <code className="rounded bg-white px-1.5 py-0.5 font-semibold text-[#063B36]">
                    operator
                  </code>{" "}
                  untuk peran Operator dengan kata sandi simulasi apa saja.
                </p>
              </div>
            )}

            {Boolean(error) && (
              <div className="mt-4">
                <ErrorBanner
                  error={error}
                  title="Gagal masuk"
                  onDismiss={() => setError(null)}
                />
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="staff-username"
                  className="block text-xs font-semibold text-[#11221E]"
                >
                  Username Petugas
                </label>
                <input
                  id="staff-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="mis. koordinator_merapi"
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
                {submitting ? "Memeriksa kredensial…" : "Masuk"}
              </button>
            </form>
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
