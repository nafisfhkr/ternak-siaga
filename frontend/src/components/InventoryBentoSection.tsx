"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  SIMULATION_SCENARIOS,
  type ScenarioId,
} from "@/lib/mock/bentoSimulation";
import {
  ArrowUpRightIcon,
  CloseIcon,
  LivestockIcon,
  MountainShieldIcon,
  ShelterIcon,
  TruckIcon,
} from "./BentoIcons";

type DetailCardKey = "groups" | "vehicles" | "shelters" | "exclusions";

const DETAIL_TITLES: Record<
  DetailCardKey,
  { title: string; caption: string }
> = {
  groups: {
    title: "Daftar Kelompok Ternak",
    caption: "Daftar kelompok ternak sapi yang tercatat dalam simulasi",
  },
  vehicles: {
    title: "Daftar Armada Truk Angkut",
    caption: "Daftar armada angkut sapi beserta kapasitas dan sisa izin trip",
  },
  shelters: {
    title: "Daftar Kandang Pengungsian",
    caption: "Daftar kandang pengungsian beserta kapasitas dan status kelayakan",
  },
  exclusions: {
    title: "Aturan Pengecualian Akses",
    caption: "Daftar pembatasan akses kelompok, armada, atau kandang pengungsian",
  },
};

const STATS_SQUARES = [
  { col: 1, row: 0, dur: "3.1s", del: "0.2s" },
  { col: 4, row: 1, dur: "2.6s", del: "1.1s" },
  { col: 7, row: 0, dur: "3.6s", del: "0.6s" },
  { col: 10, row: 2, dur: "2.9s", del: "1.8s" },
  { col: 13, row: 1, dur: "3.4s", del: "0.4s" },
  { col: 16, row: 0, dur: "2.5s", del: "2.1s" },
  { col: 19, row: 2, dur: "3.2s", del: "0.9s" },
  { col: 22, row: 1, dur: "2.8s", del: "1.4s" },
  { col: 25, row: 0, dur: "3.5s", del: "0.3s" },
  { col: 27, row: 2, dur: "2.7s", del: "1.7s" },
  { col: 2, row: 3, dur: "3.0s", del: "2.3s" },
  { col: 8, row: 3, dur: "2.9s", del: "0.7s" },
  { col: 15, row: 3, dur: "3.3s", del: "1.5s" },
  { col: 21, row: 3, dur: "2.6s", del: "0.5s" },
  { col: 26, row: 3, dur: "3.1s", del: "2.0s" },
  { col: 5, row: 4, dur: "2.8s", del: "1.2s" },
  { col: 12, row: 4, dur: "3.4s", del: "0.8s" },
  { col: 18, row: 4, dur: "2.7s", del: "1.9s" },
];

const CTA_SQUARES = [
  { col: 2, row: 0, dur: "3.0s", del: "0.4s" },
  { col: 6, row: 1, dur: "2.8s", del: "1.2s" },
  { col: 11, row: 0, dur: "3.4s", del: "0.7s" },
  { col: 15, row: 2, dur: "2.6s", del: "1.6s" },
  { col: 20, row: 1, dur: "3.1s", del: "0.3s" },
  { col: 24, row: 0, dur: "2.9s", del: "1.9s" },
  { col: 8, row: 2, dur: "3.3s", del: "0.9s" },
  { col: 18, row: 2, dur: "2.7s", del: "1.4s" },
  { col: 4, row: 3, dur: "3.2s", del: "2.1s" },
  { col: 22, row: 3, dur: "2.8s", del: "0.6s" },
];

interface WorkflowStep {
  num: string;
  barClass: string;
  badgeClass: string;
  title: string;
  body: string;
  href: string;
  actionLabel: string;
}

const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    num: "01",
    barClass: "px-step-bar-1",
    badgeClass: "px-step-badge-1",
    title: "Data ternak & bukti MAGMA siap",
    body: "Inventaris kelompok sapi, armada angkut, dan shelter disiapkan sebelum bencana, berdampingan dengan teks rekomendasi MAGMA dan konteks KRB.",
    href: "/dashboard",
    actionLabel: "Buka Dashboard",
  },
  {
    num: "02",
    barClass: "px-step-bar-2",
    badgeClass: "px-step-badge-2",
    title: "Verifikasi perubahan & hitung alokasi",
    body: "Petugas cukup meninjau data yang berubah, menetapkan prioritas serta pembatasan akses lereng, lalu menjalankan optimasi alokasi CP-SAT.",
    href: "/verifikasi",
    actionLabel: "Buka Verifikasi & Hitung",
  },
  {
    num: "03",
    barClass: "px-step-bar-3",
    badgeClass: "px-step-badge-3",
    title: "Tinjau hasil & persetujuan koordinator",
    body: "Koordinator memeriksa hasil alokasi dan sisa kapasitas sebelum menyetujui. Jika kondisi lereng atau shelter berubah, rencana lama otomatis tidak berlaku.",
    href: "/rencana",
    actionLabel: "Lihat Hasil Rencana",
  },
];

interface InventoryBentoSectionProps {
  isLoggedIn?: boolean;
  showPeternakPortal?: boolean;
}

export function InventoryBentoSection({
  isLoggedIn = false,
  showPeternakPortal = false,
}: InventoryBentoSectionProps) {
  const [scenarioId, setScenarioId] = useState<ScenarioId>("NORMAL");
  const [activeDetail, setActiveDetail] = useState<DetailCardKey | null>(null);
  const [countProgress, setCountProgress] = useState<number>(0);

  const statsRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const scenario = SIMULATION_SCENARIOS[scenarioId];
  const isStale = scenario.planStatus === "STALE";

  const totalCattleReady = scenario.groups
    .filter((g) => g.is_ready)
    .reduce((sum, g) => sum + g.verified_count, 0);
  const totalVehicleCap = scenario.vehicles
    .filter((v) => v.is_available)
    .reduce((sum, v) => sum + v.total_effective_capacity, 0);
  const totalTrips = scenario.vehicles
    .filter((v) => v.is_available)
    .reduce((sum, v) => sum + v.remaining_permitted_trips, 0);
  const verifiedShelters = scenario.shelters.filter((s) => s.is_verified);
  const totalVerifiedShelterCap = verifiedShelters.reduce(
    (sum, s) => sum + s.remaining_capacity,
    0
  );

  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) {
      setCountProgress(1);
      return;
    }

    let animated = false;
    let rafId = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        if (animated) return;
        const entry = entries[0];
        if (entry && entry.isIntersecting) {
          animated = true;
          const start = performance.now();
          const duration = 1200;
          const step = (now: number) => {
            const t = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            setCountProgress(eased);
            if (t < 1) {
              rafId = window.requestAnimationFrame(step);
            }
          };
          rafId = window.requestAnimationFrame(step);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (activeDetail) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [activeDetail]);

  const animatedVal = (target: number) => Math.round(target * countProgress);
  const detailMeta = activeDetail ? DETAIL_TITLES[activeDetail] : null;

  return (
    <div className="px-scope">
      {/* ====================================================================
          SECTION 1: LIME TICKET CARDS (#inventaris)
         ==================================================================== */}
      <section
        id="inventaris"
        ref={statsRef}
        className="px-stats"
        aria-labelledby="bento-heading"
      >
        <div className="px-sq-field" aria-hidden="true">
          {STATS_SQUARES.map((sq, idx) => (
            <span
              key={idx}
              className="px-grid-sq"
              style={
                {
                  left: `${sq.col * 48 - 10}px`,
                  top: `${sq.row * 48 + 8}px`,
                  "--dur": sq.dur,
                  "--del": sq.del,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        <svg
          className="px-hill-backdrop"
          viewBox="0 0 800 320"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="pxHillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#b4cd52" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#6f9a0c" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 320 C140 245 265 110 400 72 C535 110 660 245 800 320 Z"
            fill="url(#pxHillGrad)"
          />
          <path
            d="M80 320 C210 250 315 162 420 132 C535 164 645 258 760 320 Z"
            fill="#e7efcf"
            opacity="0.65"
          />
        </svg>

        <div className="px-stats-inner">
          <h2 id="bento-heading" className="px-h2">
            {totalCattleReady} ekor sapi siap
            <br />
            terkelola <em>dalam hitungan detik.</em>
          </h2>

          <div className="px-cards">
            <button
              type="button"
              onClick={() => setActiveDetail("groups")}
              className="px-ticket"
            >
              <span className="px-ticket-top">
                <span className="px-ticket-label">Kelompok Ternak</span>
                <LivestockIcon className="h-4 w-4 text-[#2a3410]" />
              </span>
              <span className="block">
                <span className="px-ticket-val block">
                  {animatedVal(totalCattleReady)}
                </span>
                <span className="px-ticket-sub block">
                  {scenario.groups.length} kelompok sapi siap
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveDetail("vehicles")}
              className="px-ticket"
            >
              <span className="px-ticket-top">
                <span className="px-ticket-label">Armada Angkut</span>
                <TruckIcon className="h-4 w-4 text-[#2a3410]" />
              </span>
              <span className="block">
                <span className="px-ticket-val block">
                  {animatedVal(totalVehicleCap)}
                </span>
                <span className="px-ticket-sub block">
                  {scenario.vehicles.length} truk · {totalTrips} trip tersisa
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveDetail("shelters")}
              className={`px-ticket${isStale ? " is-stale" : ""}`}
            >
              <span className="px-ticket-top">
                <span className="px-ticket-label">Kandang Pengungsian</span>
                <ShelterIcon className="h-4 w-4 text-[#2a3410]" />
              </span>
              <span className="block">
                <span className="px-ticket-val block">
                  {animatedVal(totalVerifiedShelterCap)}
                </span>
                <span className="px-ticket-sub block">
                  {verifiedShelters.length} dari {scenario.shelters.length}{" "}
                  shelter aktif
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveDetail("exclusions")}
              className={`px-ticket${isStale ? " is-stale" : ""}`}
            >
              <span className="px-ticket-top">
                <span className="px-ticket-label">Estimasi Teralokasi</span>
                <MountainShieldIcon className="h-4 w-4 text-[#2a3410]" />
              </span>
              <span className="block">
                <span className="px-ticket-val block">
                  {animatedVal(scenario.allocatedEstimate)}
                  {scenario.allocationDelta !== null && (
                    <span className="ml-1.5 text-sm font-semibold text-[#6b3c00]">
                      ({scenario.allocationDelta})
                    </span>
                  )}
                </span>
                <span className="px-ticket-sub block">
                  {scenario.shelterShortfall} belum tertampung
                </span>
              </span>
            </button>
          </div>

          <div className="px-cards-shadow" aria-hidden="true" />

          <div id="skenario" className="px-scenario-bar">
            <div className="max-w-lg text-left">
              <p className="text-sm font-semibold text-[#121410]">
                {scenario.slopeHeadline}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#4b5243]">
                {scenario.slopeDetail}
              </p>
            </div>

            <div
              className="px-toggle shrink-0"
              role="group"
              aria-label="Pilih skenario kondisi lereng"
            >
              {(["NORMAL", "STALE_SHELTER"] as const).map((id) => {
                const item = SIMULATION_SCENARIOS[id];
                const selected = scenarioId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setScenarioId(id)}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-logos-wrap" aria-label="Pilar sistem">
            <div className="px-band" aria-hidden="true" />
            <div className="px-logos">
              <span className="px-logo-item">MAGMA Indonesia</span>
              <span className="px-logo-item light">OR-Tools</span>
              <span className="px-logo-item">Pemetaan KRB</span>
              <span className="px-logo-item light">BPBD &amp; Desa</span>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 2: 3-STEP ALWAYS-VISIBLE WORKFLOW CARDS (#logistik)
         ==================================================================== */}
      <section
        id="logistik"
        className="px-steps"
        aria-labelledby="loop-heading"
      >
        <div className="px-steps-inner">
          <h2 id="loop-heading" className="px-h2">
            Petugas mengambil kendali di
            <br />
            setiap <em>keputusan krusial.</em>
          </h2>
          <p className="px-steps-sub">
            Alur kerja disusun menjadi tiga tahap yang berurutan agar proses
            evakuasi ternak tetap cepat, terukur, dan terverifikasi.
          </p>

          <ol className="px-step-grid">
            {WORKFLOW_STEPS.map((step) => (
              <li key={step.num} className="px-step-card">
                <span
                  className={`px-step-bar ${step.barClass}`}
                  aria-hidden="true"
                />

                <div>
                  <div className="px-step-top">
                    <span className={`px-step-badge ${step.badgeClass}`}>
                      {step.num}
                    </span>
                  </div>

                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>

                <div className="px-step-foot">
                  <Link href={step.href} className="px-step-action">
                    <span>{step.actionLabel}</span>
                    <ArrowUpRightIcon className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ====================================================================
          SECTION 3: FROSTED CTA CARD OVER TWILIGHT VOLCANIC HORIZON
         ==================================================================== */}
      <section className="px-cta" aria-labelledby="cta-heading">
        <div className="px-sq-field" aria-hidden="true">
          {CTA_SQUARES.map((sq, idx) => (
            <span
              key={idx}
              className="px-grid-sq"
              style={
                {
                  left: `${sq.col * 48 - 10}px`,
                  top: `${sq.row * 48 + 8}px`,
                  "--dur": sq.dur,
                  "--del": sq.del,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        <div className="px-cta-backdrop" aria-hidden="true" />

        <div className="px-cta-card">
          <h2
            id="cta-heading"
            className="px-h2"
            style={{
              marginBottom: "14px",
              fontSize: "clamp(26px, 3vw, 42px)",
            }}
          >
            Siapkan data sebelum bencana,
            <br />
            lindungi <em>warga dan ternak.</em>
          </h2>
          <p className="mx-auto mb-6 max-w-md text-sm leading-relaxed text-[#1d2230]">
            Periksa rincian kelompok ternak, kapasitas armada angkut, dan
            kandang pengungsian yang tercatat pada skenario saat ini.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href={isLoggedIn ? "/dashboard" : "/login"}
              className="px-btn"
            >
              <span>{isLoggedIn ? "Buka Dashboard" : "Masuk ke Aplikasi"}</span>
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/inventaris"
              className="inline-flex h-[40px] items-center rounded-full border border-[#121410]/20 bg-white/80 px-5 text-xs font-semibold text-[#121410] transition-colors hover:bg-white"
            >
              Kelola Inventaris
            </Link>
            {showPeternakPortal && (
              <Link
                href="/peternak"
                className="inline-flex h-[40px] items-center rounded-full border border-[#121410]/20 bg-white/80 px-5 text-xs font-semibold text-[#121410] transition-colors hover:bg-white"
              >
                Portal Peternak
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* ====================================================================
          NATIVE ACCESSIBLE <dialog> DETAIL INSPECTOR
         ==================================================================== */}
      <dialog
        ref={dialogRef}
        className="bento-dialog"
        aria-labelledby="bento-dialog-title"
        onClose={() => setActiveDetail(null)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setActiveDetail(null);
        }}
      >
        {activeDetail && detailMeta && (
          <div className="p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-[#eef0ea] pb-5">
              <div>
                <h2
                  id="bento-dialog-title"
                  className="text-2xl font-medium tracking-tight text-[#121410] sm:text-3xl"
                >
                  {detailMeta.title}
                </h2>
                <p className="mt-1 text-xs text-[#4b5243]">
                  Skenario aktif: {scenario.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDetail(null)}
                aria-label="Tutup dialog rincian"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#dfe5d5] text-[#121410] transition-colors hover:bg-[#e7efcf]"
              >
                <CloseIcon />
              </button>
            </div>

            <div className="mt-5 overflow-x-auto">
              {activeDetail === "groups" && (
                <table className="w-full border-collapse text-left text-sm">
                  <caption className="sr-only">{detailMeta.caption}</caption>
                  <thead>
                    <tr className="border-b border-[#eef0ea] text-xs text-[#4d6a10] uppercase">
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Kode
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Kelompok
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Jenis
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Jumlah
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Prioritas
                      </th>
                      <th scope="col" className="py-2.5 font-semibold">
                        Koordinat
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef0ea] tabular-nums">
                    {scenario.groups.map((g) => (
                      <tr key={g.id}>
                        <td className="py-3 pr-4 font-semibold text-[#121410]">
                          {g.group_code}
                        </td>
                        <td className="py-3 pr-4 text-[#121410]">{g.name}</td>
                        <td className="py-3 pr-4 capitalize text-[#4b5243]">
                          {g.species}
                        </td>
                        <td className="py-3 pr-4 font-semibold text-[#121410]">
                          {g.verified_count} ekor
                        </td>
                        <td className="py-3 pr-4 font-medium text-[#4d6a10]">
                          P{g.priority}
                        </td>
                        <td className="py-3 text-xs text-[#4b5243]">
                          {g.lat.toFixed(4)}, {g.lng.toFixed(4)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeDetail === "vehicles" && (
                <table className="w-full border-collapse text-left text-sm">
                  <caption className="sr-only">{detailMeta.caption}</caption>
                  <thead>
                    <tr className="border-b border-[#eef0ea] text-xs text-[#4d6a10] uppercase">
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Armada
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Jenis
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Kap/Trip
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Sisa Trip
                      </th>
                      <th scope="col" className="py-2.5 font-semibold">
                        Total Kapasitas
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef0ea] tabular-nums">
                    {scenario.vehicles.map((v) => (
                      <tr key={v.id}>
                        <td className="py-3 pr-4 font-semibold text-[#121410]">
                          {v.label}
                        </td>
                        <td className="py-3 pr-4 capitalize text-[#4b5243]">
                          {v.compatible_species}
                        </td>
                        <td className="py-3 pr-4 text-[#121410]">
                          {v.capacity_per_trip} ekor
                        </td>
                        <td className="py-3 pr-4 text-[#121410]">
                          {v.remaining_permitted_trips}
                        </td>
                        <td className="py-3 font-semibold text-[#4d6a10]">
                          {v.total_effective_capacity} ekor
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeDetail === "shelters" && (
                <table className="w-full border-collapse text-left text-sm">
                  <caption className="sr-only">{detailMeta.caption}</caption>
                  <thead>
                    <tr className="border-b border-[#eef0ea] text-xs text-[#4d6a10] uppercase">
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Kandang
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Kapasitas
                      </th>
                      <th scope="col" className="py-2.5 pr-4 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="py-2.5 font-semibold">
                        Koordinat
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef0ea] tabular-nums">
                    {scenario.shelters.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 pr-4 font-semibold text-[#121410]">
                          {s.name}
                        </td>
                        <td className="py-3 pr-4 text-[#121410]">
                          {s.remaining_capacity} ekor
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`px-pill${
                              s.is_verified ? "" : " px-pill-stale"
                            }`}
                          >
                            {s.is_verified ? "Aktif" : "Ditangguhkan"}
                          </span>
                        </td>
                        <td className="py-3 text-xs text-[#4b5243]">
                          {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeDetail === "exclusions" && (
                <>
                  {scenario.exclusions.length === 0 ? (
                    <p className="rounded-2xl bg-[#f6f9ef] p-4 text-sm text-[#2c3a10]">
                      Tidak ada pembatasan akses aktif pada skenario{" "}
                      <strong>Kondisi Siaga</strong>. Pilih skenario{" "}
                      <strong>Shelter Terhambat</strong> untuk melihat contoh
                      pengecualian shelter.
                    </p>
                  ) : (
                    <table className="w-full border-collapse text-left text-sm">
                      <caption className="sr-only">
                        {detailMeta.caption}
                      </caption>
                      <thead>
                        <tr className="border-b border-[#eef0ea] text-xs text-[#4d6a10] uppercase">
                          <th scope="col" className="py-2.5 pr-4 font-semibold">
                            ID
                          </th>
                          <th scope="col" className="py-2.5 pr-4 font-semibold">
                            Cakupan
                          </th>
                          <th scope="col" className="py-2.5 font-semibold">
                            Alasan
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef0ea]">
                        {scenario.exclusions.map((r) => (
                          <tr key={r.id}>
                            <td className="py-3 pr-4 font-semibold text-[#121410] tabular-nums">
                              #{r.id}
                            </td>
                            <td className="py-3 pr-4 text-xs text-[#4b5243]">
                              Shelter #{r.shelter_id} (semua kelompok &amp;
                              armada)
                            </td>
                            <td className="py-3 text-[#121410]">{r.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#eef0ea] pt-4 text-xs text-[#4b5243]">
              <span>Data simulasi — bukan keluaran resmi MAGMA Indonesia.</span>
              <div className="flex items-center gap-2.5">
                <Link
                  href="/inventaris"
                  className="px-btn-secondary"
                  onClick={() => setActiveDetail(null)}
                >
                  <span>Kelola di Inventaris</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => setActiveDetail(null)}
                  className="px-btn"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
