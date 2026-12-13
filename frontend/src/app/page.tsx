"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getHealth } from "@/lib/api";
import { getPeternakToken, getStaffUser } from "@/lib/session";
import type { HealthResponse, StaffUser } from "@/lib/types";
import { BrandLogo } from "@/components/BrandLogo";
import { InventoryBentoSection } from "@/components/InventoryBentoSection";
import { MagmaAttributionBar } from "@/components/MagmaAttributionBar";

const VIDEO_URL =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260328_083109_283f3553-e28f-428b-a723-d639c617eb2b.mp4";

const FADE_DURATION = 0.5;

const PUBLIC_NAV_ITEMS = [
  { label: "Beranda", href: "#beranda", isRoute: false },
  { label: "Urgensi & Solusi", href: "#tentang", isRoute: false },
  { label: "Alur Kerja", href: "#alur", isRoute: false },
  { label: "Simulasi", href: "#inventaris", isRoute: false },
] as const;

const COORDINATOR_NAV_ITEMS = [
  { label: "Beranda", href: "#beranda", isRoute: false },
  { label: "Alur Kerja", href: "#alur", isRoute: false },
  { label: "Dashboard", href: "/dashboard", isRoute: true },
  { label: "Inventaris", href: "/inventaris", isRoute: true },
  { label: "Rencana Evakuasi", href: "/rencana", isRoute: true },
] as const;

const PETERNAK_NAV_ITEMS = [
  { label: "Beranda", href: "#beranda", isRoute: false },
  { label: "Alur Kerja", href: "#alur", isRoute: false },
  { label: "Simulasi", href: "#inventaris", isRoute: false },
  { label: "Portal Peternak", href: "/peternak", isRoute: true },
] as const;

export default function Home() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [staffUser, setStaffUser] = useState<StaffUser | null>(null);
  const [peternakLoggedIn, setPeternakLoggedIn] = useState(false);

  // Check existing staff session & fetch backend /health (never contacts MAGMA from browser)
  useEffect(() => {
    setStaffUser(getStaffUser());
    setPeternakLoggedIn(Boolean(getPeternakToken()));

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

  // Custom requestAnimationFrame fade-in / fade-out manual video loop
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let rafId = 0;
    let restartTimer: number | null = null;
    let isRestarting = false;

    const updateOpacity = () => {
      if (!isRestarting && video.duration && Number.isFinite(video.duration)) {
        const { currentTime, duration } = video;
        let opacity = 1;

        if (currentTime < FADE_DURATION) {
          opacity = Math.max(0, Math.min(1, currentTime / FADE_DURATION));
        } else if (duration - currentTime < FADE_DURATION) {
          opacity = Math.max(
            0,
            Math.min(1, (duration - currentTime) / FADE_DURATION)
          );
        }

        video.style.opacity = opacity.toFixed(3);
      }

      rafId = window.requestAnimationFrame(updateOpacity);
    };

    const handleEnded = () => {
      isRestarting = true;
      video.style.opacity = "0";
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
      }
      restartTimer = window.setTimeout(() => {
        video.currentTime = 0;
        isRestarting = false;
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {});
        }
      }, 100);
    };

    video.addEventListener("ended", handleEnded);
    const initialPlay = video.play();
    if (initialPlay && typeof initialPlay.catch === "function") {
      initialPlay.catch(() => {});
    }
    rafId = window.requestAnimationFrame(updateOpacity);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (restartTimer !== null) {
        window.clearTimeout(restartTimer);
      }
      video.removeEventListener("ended", handleEnded);
    };
  }, []);

  const isCoordinator = staffUser?.role === "coordinator";
  const navItems = isCoordinator
    ? COORDINATOR_NAV_ITEMS
    : peternakLoggedIn
      ? PETERNAK_NAV_ITEMS
      : PUBLIC_NAV_ITEMS;
  const appEntryHref = isCoordinator
    ? "/dashboard"
    : peternakLoggedIn
      ? "/peternak"
      : "/login";

  return (
    <div id="top" className="relative min-h-screen w-full bg-[#FFFFFF]">
      <a
        href="#beranda"
        className="visually-hidden fixed top-3 left-3 z-50 rounded-full bg-[#000000] px-4 py-2 text-xs text-[#FFFFFF]"
      >
        Lewati ke konten utama
      </a>

      {/* Navigation Bar (z-20 over hero top) */}
      <header className="absolute inset-x-0 top-0 z-20 w-full">
        <nav
          aria-label="Utama"
          className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 sm:px-8"
        >
          <Link
            href="/"
            aria-label="TernakSiaga Beranda"
            className="inline-flex items-center"
          >
            <BrandLogo className="h-8 w-auto sm:h-9" priority />
          </Link>

          <ul className="hidden items-center gap-8 md:flex">
            {navItems.map((item) => (
              <li key={item.label}>
                {item.isRoute ? (
                  <Link
                    href={item.href}
                    className="text-sm text-[#6F6F6F] transition-colors hover:text-[#000000]"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <a
                    href={item.href}
                    className="text-sm text-[#6F6F6F] transition-colors hover:text-[#000000]"
                  >
                    {item.label}
                  </a>
                )}
              </li>
            ))}
          </ul>

          <Link
            href={appEntryHref}
            className="inline-flex items-center justify-center rounded-full bg-[#000000] px-5 py-2 text-xs font-medium text-[#FFFFFF] transition-transform duration-200 hover:scale-[1.03] sm:px-6 sm:py-2.5 sm:text-sm"
          >
            {isCoordinator
              ? "Dashboard"
              : peternakLoggedIn
                ? "Portal Peternak"
                : "Masuk"}
          </Link>
        </nav>
      </header>

      <main id="beranda">
        {/* Fullscreen Editorial Video Hero Section */}
        <section
          aria-labelledby="hero-heading"
          className="relative min-h-screen w-full overflow-hidden bg-[#FFFFFF] pt-[84px]"
        >
          {/* Background Video Layer (z-0) */}
          <div
            className="pointer-events-none absolute z-0"
            style={{ inset: "auto 0 0 0", top: "300px" }}
            aria-hidden="true"
          >
            <video
              ref={videoRef}
              src={VIDEO_URL}
              autoPlay
              muted
              playsInline
              preload="auto"
              className="h-full w-full object-cover"
              style={{ opacity: 0 }}
            />
            <div className="absolute inset-0 bg-gradient-to-b from-background via-transparent to-background" />
          </div>

          {/* Hero Copy (z-10) */}
          <div
            className="relative z-10 flex flex-col items-center justify-center px-6 pb-40 text-center"
            style={{ paddingTop: "calc(8rem - 75px)" }}
          >
            <h1
              id="hero-heading"
              className="animate-fade-rise max-w-7xl font-serif text-5xl font-normal text-[#000000] sm:text-7xl md:text-8xl"
              style={{ lineHeight: 0.95, letterSpacing: "-2.46px" }}
            >
              Saat gunung <em className="italic text-[#6F6F6F]">berbicara,</em>{" "}
              logistik ternak{" "}
              <em className="italic text-[#6F6F6F]">telah siap.</em>
            </h1>

            <p className="animate-fade-rise-delay mt-8 max-w-2xl text-base leading-relaxed text-[#6F6F6F] sm:text-lg">
              Sistem dukungan keputusan alokasi evakuasi ternak lereng gunung
              api berbasis bukti MAGMA Indonesia dan optimasi OR-Tools CP-SAT —
              agar keselamatan warga tak tertunda oleh kekhawatiran terhadap
              ternak.
            </p>

            <Link
              href={appEntryHref}
              className="animate-fade-rise-delay-2 mt-12 inline-flex items-center justify-center rounded-full bg-[#000000] px-14 py-5 text-base text-[#FFFFFF] transition-transform duration-200 hover:scale-[1.03]"
            >
              {isCoordinator
                ? "Buka Dashboard"
                : peternakLoggedIn
                  ? "Buka Pengajuan"
                  : "Masuk ke Aplikasi"}
            </Link>
          </div>
        </section>

        {/* Bento Grid: Inventaris Ternak, Armada, Shelter & Pengecualian Lereng */}
        <InventoryBentoSection
          isLoggedIn={isCoordinator}
        />
      </main>

      {/* Mandatory Compliance & Live /health Attribution Footer */}
      <MagmaAttributionBar health={health} healthError={healthError} />
    </div>
  );
}
