"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type {
  HealthResponse,
  PlanMode,
  SourceMeta,
  StaffUser,
} from "@/lib/types";
import { MagmaAttributionBar } from "./MagmaAttributionBar";

export type AppNavKey =
  | "dashboard"
  | "inventaris"
  | "verifikasi"
  | "rencana"
  | "peternak";

interface AppShellProps {
  activeNav: AppNavKey;
  title: string;
  subtitle?: string;
  user?: StaffUser | null;
  onLogout?: () => void;
  health?: HealthResponse | null;
  healthError?: boolean;
  source?: SourceMeta | null;
  planMode?: PlanMode;
  actions?: ReactNode;
  children: ReactNode;
}

const NAV_LINKS: Array<{ key: AppNavKey; label: string; href: string }> = [
  { key: "dashboard", label: "1. Dashboard", href: "/dashboard" },
  { key: "inventaris", label: "Inventaris", href: "/inventaris" },
  { key: "verifikasi", label: "2. Verifikasi & Hitung", href: "/verifikasi" },
  { key: "rencana", label: "3. Hasil & Persetujuan", href: "/rencana" },
];

export function AppShell({
  activeNav,
  title,
  subtitle,
  user = null,
  onLogout,
  health = null,
  healthError = false,
  source = null,
  planMode,
  actions,
  children,
}: AppShellProps) {
  const effectiveMode = planMode ?? health?.plan_mode ?? "SIMULATION";
  const isOperational = effectiveMode === "OPERATIONAL";
  const showPeternakPortal = health?.features.peternak_portal ?? false;

  return (
    <div id="top" className="px-scope flex min-h-screen flex-col bg-[#ffffff]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-3 left-3 z-50 rounded-full bg-[#121410] px-4 py-2 text-xs text-[#ffffff]"
      >
        Lewati ke konten utama
      </a>

      <header className="sticky top-0 z-30 border-b border-[#eef0ea] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="font-serif text-2xl tracking-tight text-[#000000] sm:text-3xl"
            >
              TernakSiaga
              <sup className="ml-1 font-sans text-[10px] font-medium tracking-wider text-[#6f6f6f] align-super">
                DSS
              </sup>
            </Link>

            <span
              className={`px-pill ${
                isOperational ? "" : "px-pill-stale"
              }`}
            >
              {isOperational
                ? "OPERASIONAL"
                : "SIMULASI — bukan data resmi MAGMA"}
            </span>
          </div>

          <nav
            aria-label="Navigasi operasional"
            className="flex flex-wrap items-center gap-1.5"
          >
            {NAV_LINKS.map((item) => {
              const active = item.key === activeNav;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#4d6a10] text-[#f3f8e4]"
                      : "text-[#4b5243] hover:bg-[#e7efcf] hover:text-[#121410]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            {showPeternakPortal && (
              <Link
                href="/peternak"
                className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                  activeNav === "peternak"
                    ? "bg-[#4d6a10] text-[#f3f8e4]"
                    : "text-[#4b5243] hover:bg-[#e7efcf] hover:text-[#121410]"
                }`}
              >
                Portal Peternak
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="px-pill px-pill-neutral">
                  {user.username} ({user.role === "coordinator" ? "Koordinator" : "Operator"})
                </span>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="px-btn-secondary min-h-[36px] px-3.5 text-xs"
                  >
                    Keluar
                  </button>
                )}
              </>
            ) : (
              <Link href="/login" className="px-btn-secondary min-h-[36px] text-xs">
                Masuk Petugas
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[#eef0ea] pb-6">
          <div>
            <h1 className="font-serif text-3xl font-normal tracking-tight text-[#121410] sm:text-4xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#4b5243]">
                {subtitle}
              </p>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
        </div>

        {children}
      </main>

      <MagmaAttributionBar
        health={health}
        healthError={healthError}
        source={source}
        planMode={planMode}
      />
    </div>
  );
}
