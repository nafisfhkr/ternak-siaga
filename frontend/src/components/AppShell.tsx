"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type {
  HealthResponse,
  PlanMode,
  SourceMeta,
  StaffUser,
} from "@/lib/types";
import {
  GridDashboardIcon,
  InventoryBoxIcon,
  LogoutIcon,
  MenuIcon,
  PlanAnalyticsIcon,
  PortalFarmerIcon,
  SearchIcon,
  VerifyCheckIcon,
} from "./AppIcons";
import { CloseIcon } from "./BentoIcons";
import { BrandLogo } from "./BrandLogo";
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

const NAV_LINKS: Array<{
  key: AppNavKey;
  label: string;
  href: string;
  icon: (cls?: string) => ReactNode;
}> = [
  {
    key: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    icon: (c) => <GridDashboardIcon className={c} />,
  },
  {
    key: "inventaris",
    label: "Inventaris",
    href: "/inventaris",
    icon: (c) => <InventoryBoxIcon className={c} />,
  },
  {
    key: "verifikasi",
    label: "Verifikasi & Hitung",
    href: "/verifikasi",
    icon: (c) => <VerifyCheckIcon className={c} />,
  },
  {
    key: "rencana",
    label: "Hasil Rencana",
    href: "/rencana",
    icon: (c) => <PlanAnalyticsIcon className={c} />,
  },
];

function getInitials(username: string): string {
  const parts = username.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return username.slice(0, 2).toUpperCase();
}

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
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const showPeternakPortal = health?.features.peternak_portal ?? false;

  function handleQuickSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = searchQuery.trim().toLowerCase();
    if (!q) return;
    if (q.includes("verif") || q.includes("hitung") || q.includes("magma")) {
      router.push("/verifikasi");
    } else if (
      q.includes("rencana") ||
      q.includes("plan") ||
      q.includes("setuju")
    ) {
      router.push("/rencana");
    } else if (q.includes("peternak") || q.includes("portal")) {
      router.push("/peternak");
    } else {
      router.push("/inventaris");
    }
  }

  const sidebarContent = (
    <div>
      <Link
        href="/"
        aria-label="TernakSiaga Beranda"
        className="ap-brand"
        onClick={() => setMobileOpen(false)}
      >
        <BrandLogo className="h-8 w-auto" priority />
      </Link>

      <nav aria-label="Navigasi operasional">
        <ul className="ap-nav-list">
          {NAV_LINKS.map((item) => {
            const active = item.key === activeNav;
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`ap-nav-item${active ? " is-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  {item.icon("h-[18px] w-[18px] shrink-0")}
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}

          {showPeternakPortal && (
            <li>
              <Link
                href="/peternak"
                onClick={() => setMobileOpen(false)}
                className={`ap-nav-item${
                  activeNav === "peternak" ? " is-active" : ""
                }`}
                aria-current={activeNav === "peternak" ? "page" : undefined}
              >
                <PortalFarmerIcon className="h-[18px] w-[18px] shrink-0" />
                <span>Portal Peternak</span>
              </Link>
            </li>
          )}
        </ul>
      </nav>
    </div>
  );

  return (
    <div id="top" className="ap-app">
      <a
        href="#main-content"
        className="visually-hidden fixed top-3 left-3 z-50 rounded-xl bg-[#063B36] px-4 py-2 text-xs font-semibold text-white"
      >
        Lewati ke konten utama
      </a>

      <div className="ap-shell">
        {/* Desktop Persistent Left Sidebar */}
        <aside className="ap-sidebar hidden lg:flex">{sidebarContent}</aside>

        {/* Mobile Top Strip */}
        <div className="flex items-center justify-between rounded-2xl bg-[#FFFFFF] px-4 py-3 lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3F5F0] text-[#11221E]"
            >
              <MenuIcon />
            </button>
            <Link
              href="/"
              aria-label="TernakSiaga Beranda"
              className="inline-flex items-center"
            >
              <BrandLogo className="h-6 w-auto sm:h-7" priority />
            </Link>
          </div>
          {user ? (
            <span className="ap-avatar" title={user.username}>
              {getInitials(user.username)}
            </span>
          ) : (
            <Link href="/login" className="ap-btn min-h-[36px] px-3.5 text-xs">
              Masuk
            </Link>
          )}
        </div>

        {/* Mobile Slide-Over Drawer */}
        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
          >
            <div
              className="fixed inset-0 bg-[#063B36]/35 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative z-10 flex w-[264px] max-w-[82vw] flex-col bg-[#F2F4EF] p-4 shadow-2xl">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Tutup menu navigasi"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white text-[#11221E]"
                >
                  <CloseIcon />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto pl-2">
                {sidebarContent}
              </div>
            </div>
          </div>
        )}

        {/* Right Crisp White Inset Rounded Workspace */}
        <div className="ap-workspace">
          {/* Top Utility Bar (Search + User Profile only — zero filler pills) */}
          <header className="ap-topbar">
            <form
              onSubmit={handleQuickSearch}
              className="ap-search-box"
              role="search"
            >
              <SearchIcon className="h-4 w-4 shrink-0" />
              <label htmlFor="ap-quick-search" className="sr-only">
                Cari halaman atau inventaris
              </label>
              <input
                id="ap-quick-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari inventaris, verifikasi, atau rencana…"
              />
            </form>

            <div className="flex items-center gap-2.5">
              {user ? (
                <div className="ap-user-pill">
                  <span className="ap-avatar" aria-hidden="true">
                    {getInitials(user.username)}
                  </span>
                  <div className="leading-tight">
                    <span className="block text-xs font-semibold text-[#11221E]">
                      {user.username}
                    </span>
                    <span className="block text-[10.5px] font-medium text-[#7E8B86]">
                      {user.role === "coordinator" ? "Koordinator" : "Operator"}
                    </span>
                  </div>
                  {onLogout && (
                    <button
                      type="button"
                      onClick={onLogout}
                      aria-label="Keluar dari sesi petugas"
                      title="Keluar"
                      className="ml-1 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#7E8B86] transition-colors hover:bg-[#F3F5F0] hover:text-[#11221E]"
                    >
                      <LogoutIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ) : (
                <Link href="/login" className="ap-btn min-h-[40px] text-xs">
                  Masuk Petugas
                </Link>
              )}
            </div>
          </header>

          {/* Main Workspace Content */}
          <main id="main-content" className="flex-1">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#11221E] sm:text-[26px]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#7E8B86]">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && (
                <div className="flex flex-wrap items-center gap-2.5">
                  {actions}
                </div>
              )}
            </div>

            {children}
          </main>

          {/* Quiet Mandatory Attribution Footer */}
          <div className="mt-8">
            <MagmaAttributionBar
              variant="app"
              health={health}
              healthError={healthError}
              source={source}
              planMode={planMode}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
