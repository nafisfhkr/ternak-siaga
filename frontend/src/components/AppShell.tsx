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
  SearchIcon,
} from "./AppIcons";
import { CloseIcon } from "./BentoIcons";
import { BrandLogo } from "./BrandLogo";
import { MagmaAttributionBar } from "./MagmaAttributionBar";

export type AppNavKey =
  | "dashboard"
  | "inventaris"
  | "verifikasi"
  | "rencana";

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
  key: "dashboard" | "inventaris" | "rencana";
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
    label: "Inventaris & Laporan",
    href: "/inventaris",
    icon: (c) => <InventoryBoxIcon className={c} />,
  },
  {
    key: "rencana",
    label: "Rencana Evakuasi",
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
    } else {
      router.push("/inventaris");
    }
  }

  function handleLogout() {
    onLogout?.();
    router.replace("/");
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
            const active =
              item.key === activeNav ||
              (item.key === "rencana" && activeNav === "verifikasi");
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
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E8ECE4] bg-[#FFFFFF] px-3.5 py-2.5 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#F3F5F0] text-[#11221E] transition-colors hover:bg-[#E7ECE2]"
            >
              <MenuIcon />
            </button>
            <Link
              href="/"
              aria-label="TernakSiaga Beranda"
              className="inline-flex shrink-0 items-center"
            >
              <BrandLogo className="h-6 w-auto sm:h-7" priority />
            </Link>
          </div>

          {user ? (
            <div className="flex shrink-0 items-center gap-2">
              <div className="hidden text-right leading-tight sm:block">
                <span className="block text-xs font-semibold text-[#11221E]">
                  {user.username}
                </span>
                <span className="block text-[10.5px] font-medium text-[#7E8B86]">
                  {user.role === "coordinator" ? "Koordinator" : "Operator"}
                </span>
              </div>
              <span className="ap-avatar" title={user.username}>
                {getInitials(user.username)}
              </span>
              {onLogout && (
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Keluar dari sesi petugas"
                  title="Keluar"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#F3F5F0] text-[#5C6B66] transition-colors hover:bg-[#E7ECE2] hover:text-[#11221E]"
                >
                  <LogoutIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : null}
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
            <div className="relative z-10 flex w-[272px] max-w-[85vw] flex-col bg-[#F2F4EF] p-4 shadow-2xl">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Tutup menu navigasi"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-white text-[#11221E]"
                >
                  <CloseIcon />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto pl-2">
                {sidebarContent}
              </div>
              {user && (
                <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-[#E2E8DC] bg-white p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="ap-avatar shrink-0" aria-hidden="true">
                      {getInitials(user.username)}
                    </span>
                    <div className="min-w-0 leading-tight">
                      <span className="block truncate text-xs font-semibold text-[#11221E]">
                        {user.username}
                      </span>
                      <span className="block text-[10.5px] font-medium text-[#7E8B86]">
                        {user.role === "coordinator"
                          ? "Koordinator"
                          : "Operator"}
                      </span>
                    </div>
                  </div>
                  {onLogout && (
                    <button
                      type="button"
                      onClick={handleLogout}
                      aria-label="Keluar dari sesi petugas"
                      title="Keluar"
                      className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#7E8B86] transition-colors hover:bg-[#F3F5F0] hover:text-[#11221E]"
                    >
                      <LogoutIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Right Crisp White Inset Rounded Workspace */}
        <div className="ap-workspace">
          {/* Top Utility Bar (Search + Desktop User Profile — zero duplicate mobile avatar) */}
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
                placeholder="Cari inventaris, laporan, atau rencana…"
              />
            </form>

            <div className="hidden items-center gap-2.5 lg:flex">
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
                      onClick={handleLogout}
                      aria-label="Keluar dari sesi petugas"
                      title="Keluar"
                      className="ml-1 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#7E8B86] transition-colors hover:bg-[#F3F5F0] hover:text-[#11221E]"
                    >
                      <LogoutIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          </header>

          {/* Main Workspace Content */}
          <main id="main-content" className="min-w-0 flex-1">
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
              <div className="min-w-0">
                <h1 className="text-xl font-bold tracking-tight text-[#11221E] sm:text-2xl lg:text-[26px]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#7E8B86] sm:text-sm">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && (
                <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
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
