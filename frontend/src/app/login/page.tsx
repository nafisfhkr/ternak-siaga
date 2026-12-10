"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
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
    <div id="top" className="px-scope flex min-h-screen flex-col bg-[#ffffff]">
      <header className="border-b border-[#eef0ea] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-8">
          <Link
            href="/"
            className="font-serif text-2xl tracking-tight text-[#000000] sm:text-3xl"
          >
            TernakSiaga
            <sup className="ml-1 font-sans text-[10px] font-medium tracking-wider text-[#6f6f6f] align-super">
              DSS
            </sup>
          </Link>

          <div className="flex items-center gap-2">
            <PlanModeBadge mode={health?.plan_mode ?? "SIMULATION"} />
            <Link href="/dashboard" className="px-btn-secondary min-h-[36px] text-xs">
              Ke Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <div className="px-card p-6 sm:p-8">
          <span className="px-pill">Akses Petugas Lapangan</span>
          <h1 className="mt-4 font-serif text-3xl font-normal tracking-tight text-[#121410]">
            Masuk ke Sistem Perencanaan
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#4b5243]">
            Gunakan akun petugas (Operator atau Koordinator) untuk mengelola
            inventaris, memverifikasi bukti MAGMA, dan menyusun rencana evakuasi
            ternak.
          </p>

          {mockMode && (
            <div className="mt-4 rounded-2xl border border-[#dfe5d5] bg-[#f6f9ef] p-3.5 text-xs leading-relaxed text-[#2c3a10]">
              <p className="font-semibold">Mode Simulasi Frontend Aktif</p>
              <p className="mt-1">
                Masukkan username mengandung <code>koordinator</code> untuk
                peran Koordinator, atau <code>operator</code> untuk peran
                Operator dengan kata sandi simulasi apa saja.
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
                className="block text-xs font-semibold text-[#121410]"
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
                className="mt-1.5 w-full rounded-xl border border-[#d4dec2] bg-white px-3.5 py-2.5 text-sm text-[#121410] placeholder:text-[#8b9282]"
              />
            </div>

            <div>
              <label
                htmlFor="staff-password"
                className="block text-xs font-semibold text-[#121410]"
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
                className="mt-1.5 w-full rounded-xl border border-[#d4dec2] bg-white px-3.5 py-2.5 text-sm text-[#121410]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-btn w-full justify-center"
            >
              {submitting ? "Memeriksa kredensial…" : "Masuk"}
            </button>
          </form>

          <div className="mt-5 border-t border-[#eef0ea] pt-4 text-xs text-[#4b5243]">
            Batas keamanan login: maksimal 5 percobaan gagal per 15 menit.
          </div>
        </div>
      </main>

      <MagmaAttributionBar health={health} healthError={healthError} />
    </div>
  );
}
