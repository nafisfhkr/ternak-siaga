"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  SCENARIO_ORDER,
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
    title: "Daftar Kelompok Ternak — Pilot Gunung Raung",
    caption: "Daftar kelompok ternak sapi yang tercatat dalam simulasi Gunung Raung",
  },
  vehicles: {
    title: "Daftar Armada Truk Angkut",
    caption: "Daftar armada angkut sapi beserta kapasitas per trip dan ketersediaan",
  },
  shelters: {
    title: "Daftar Kandang Pengungsian (Shelter)",
    caption: "Daftar kandang pengungsian di sekitar Gunung Raung beserta kapasitas",
  },
  exclusions: {
    title: "Aturan Pengecualian Akses Jalur",
    caption: "Daftar pembatasan akses kelompok, armada, atau shelter dalam simulasi",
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

const URGENCY_PROBLEMS = [
  {
    num: "01",
    title: "Risiko kembali ke zona bahaya",
    body: "Bagi warga lereng gunung api, sapi adalah aset penghidupan utama. Kekhawatiran kehilangan ternak sering membuat warga menunda evakuasi atau kembali ke area berbahaya (return-to-hazard).",
  },
  {
    num: "02",
    title: "Data ternak, armada & shelter tersebar",
    body: "Saat status aktivitas meningkat, petugas kesulitan mencocokkan jumlah sapi siap, kapasitas truk per trip, dan sisa daya tampung kandang pengungsian yang masih terpisah-pisah.",
  },
  {
    num: "03",
    title: "Kondisi lereng berubah lebih cepat dari hitung manual",
    body: "Ketika rekomendasi MAGMA bergeser atau satu akses shelter terhambat, pembagian manual lambat diperbarui dan rencana lama berisiko tetap dipakai meski sudah tidak sesuai.",
  },
] as const;

const SOLUTION_PILLARS = [
  {
    key: "magma",
    title: "Berbasis Bukti Resmi MAGMA Indonesia (PVMBG)",
    body: "Status dan teks rekomendasi resmi MAGMA ditampilkan apa adanya berdampingan dengan jarak setiap lokasi ke puncak serta konteks KRB — tanpa menulis ulang atau menciptakan zonasi sendiri.",
    icon: "mountain" as const,
  },
  {
    key: "solver",
    title: "Optimasi Alokasi Dua Tahap (OR-Tools CP-SAT)",
    body: "Tahap pertama memaksimalkan total sapi siap yang terangkut; tahap kedua mengutamakan kelompok prioritas tertinggi (P3 → P2 → P1) beserta alasan transparan jika ada ternak belum tertampung.",
    icon: "truck" as const,
  },
  {
    key: "hitl",
    title: "Kendali Penuh Petugas & Proteksi STALE",
    body: "Tidak ada perintah evakuasi otomatis. Petugas memverifikasi perubahan, koordinator mengesahkan rencana final, dan sistem otomatis menandai rencana STALE begitu data atau MAGMA berubah.",
    icon: "shelter" as const,
  },
  {
    key: "portal",
    title: "Portal Peternak PIN 6 Digit & Staging Review",
    body: "Perwakilan kelompok cukup masuk memakai kode kelompok dan PIN 6 digit untuk melaporkan jumlah sapi serta titik kumpul di peta; laporan ditinjau koordinator sebelum mengubah inventaris resmi.",
    icon: "livestock" as const,
  },
] as const;

const PHASE_PRE_DISASTER = [
  {
    step: "1",
    title: "Daftarkan akun kelompok, armada & shelter",
    body: "Koordinator mencatat kode kelompok beserta PIN 6 digit, kapasitas truk per trip, daya tampung kandang pengungsian, serta aturan pembatasan akses jalur.",
  },
  {
    step: "2",
    title: "Peternak melapor mandiri lewat Portal Peternak",
    body: "Perwakilan kelompok masuk menggunakan kode dan PIN, mengisi jumlah sapi saat ini, kesiapan angkut, serta menandai titik kumpul di peta.",
  },
  {
    step: "3",
    title: "Cek kelayakan & verifikasi ke inventaris resmi",
    body: "Koordinator meninjau kecukupan armada, jarak dari puncak dan shelter terdekat, lalu menyetujui laporan agar data lapangan siap dipakai sewaktu-waktu.",
  },
] as const;

const PHASE_EMERGENCY = [
  {
    step: "1",
    title: "Pantau status MAGMA & kesiapan di Dashboard",
    body: "Tinjau tingkat aktivitas dan rekomendasi resmi MAGMA Indonesia terbaru bersama ringkasan sapi siap, kapasitas armada, dan daya tampung shelter.",
  },
  {
    step: "2",
    title: "Selaraskan perubahan & hitung alokasi CP-SAT",
    body: "Petugas cukup memeriksa item yang berubah terhadap acuan MAGMA, menetapkan prioritas (P3 → P2 → P1) serta batasan jalur, lalu menjalankan optimasi.",
  },
  {
    step: "3",
    title: "Sahkan rencana & respon perubahan dinamis",
    body: "Koordinator mengesahkan rencana agar penugasan truk tampil di Portal Peternak. Jika armada bertambah atau shelter terhambat, rencana otomatis STALE untuk dihitung ulang.",
  },
] as const;

const ROLE_SUMMARIES = [
  {
    role: "Koordinator / Petugas",
    summary:
      "Mengelola inventaris, memverifikasi laporan peternak, menyelaraskan prioritas terhadap MAGMA, dan mengesahkan rencana final.",
  },
  {
    role: "Kelompok Peternak",
    summary:
      "Masuk dengan kode & PIN 6 digit untuk melaporkan jumlah sapi, mengusulkan titik kumpul di peta, dan melihat truk penjemput yang disetujui.",
  },
  {
    role: "Mesin Optimasi CP-SAT",
    summary:
      "Menghitung pembagian kapasitas truk dan shelter secara deterministik dalam hitungan detik tanpa mengambil alih kewenangan petugas.",
  },
] as const;

interface InventoryBentoSectionProps {
  isLoggedIn?: boolean;
}

export function InventoryBentoSection({
  isLoggedIn = false,
}: InventoryBentoSectionProps) {
  const [scenarioId, setScenarioId] = useState<ScenarioId>("BASELINE");
  const [activeDetail, setActiveDetail] = useState<DetailCardKey | null>(null);
  const [countProgress, setCountProgress] = useState<number>(0);

  const statsRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const scenario = SIMULATION_SCENARIOS[scenarioId];
  const isStale = scenario.planStatus === "STALE";

  const readyGroups = scenario.groups.filter((g) => g.is_ready);
  const totalCattleReady = readyGroups.reduce(
    (sum, g) => sum + g.verified_count,
    0
  );
  const availableVehicles = scenario.vehicles.filter((v) => v.is_available);
  const totalVehicleCap = availableVehicles.reduce(
    (sum, v) => sum + v.total_effective_capacity,
    0
  );
  const totalTrips = availableVehicles.reduce(
    (sum, v) => sum + v.remaining_permitted_trips,
    0
  );
  const verifiedShelters = scenario.shelters.filter((s) => s.is_verified);
  const totalVerifiedShelterCap = verifiedShelters.reduce(
    (sum, s) => sum + s.remaining_capacity,
    0
  );

  const groupMap = new Map(scenario.groups.map((g) => [g.id, g.name]));
  const vehicleMap = new Map(scenario.vehicles.map((v) => [v.id, v.label]));
  const shelterMap = new Map(scenario.shelters.map((s) => [s.id, s.name]));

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
          const duration = 1100;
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
      { threshold: 0.15 }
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

  function renderPillarIcon(kind: (typeof SOLUTION_PILLARS)[number]["icon"]) {
    const cls = "h-5 w-5 text-[#4d6a10]";
    switch (kind) {
      case "mountain":
        return <MountainShieldIcon className={cls} />;
      case "truck":
        return <TruckIcon className={cls} />;
      case "shelter":
        return <ShelterIcon className={cls} />;
      case "livestock":
        return <LivestockIcon className={cls} />;
    }
  }

  return (
    <div className="px-scope">
      {/* ====================================================================
          SECTION 1: URGENSI MASALAH & 4 PILAR SOLUSI (#tentang)
         ==================================================================== */}
      <section
        id="tentang"
        className="px-section"
        aria-labelledby="urgency-heading"
      >
        <div className="px-container">
          <div className="mx-auto max-w-2xl text-center">
            <span className="px-eyebrow">Urgensi &amp; Solusi</span>
            <h2 id="urgency-heading" className="px-h2 mt-4">
              Evakuasi warga sering tertunda saat{" "}
              <em>ternak belum terkelola.</em>
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#4b5243] sm:text-[15px]">
              TernakSiaga dirancang sebagai sistem dukungan keputusan logistik
              evakuasi ternak sapi di kawasan lereng gunung api — mengurangi
              beban koordinasi petugas ketika aktivitas gunung meningkat.
            </p>
          </div>

          {/* 3 Concrete Field Problems */}
          <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
            {URGENCY_PROBLEMS.map((item) => (
              <article key={item.num} className="px-editorial-card">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#e7efcf] text-xs font-bold text-[#2c3a10] tabular-nums">
                  {item.num}
                </span>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-[#121410]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4b5243]">
                  {item.body}
                </p>
              </article>
            ))}
          </div>

          {/* 4 Solution Pillars */}
          <div className="mt-14">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wider text-[#4d6a10] uppercase">
                  Kapabilitas Utama TernakSiaga
                </p>
                <h3 className="mt-1 text-2xl font-medium tracking-tight text-[#121410] sm:text-3xl">
                  Empat pilar untuk keputusan evakuasi yang terukur
                </h3>
              </div>
              <a
                href="#inventaris"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4d6a10] hover:underline"
              >
                <span>Coba simulasi Gunung Raung</span>
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {SOLUTION_PILLARS.map((pillar) => (
                <article
                  key={pillar.key}
                  className="px-editorial-card flex items-start gap-4"
                >
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f2f7e4] border border-[#dfe9c5]">
                    {renderPillarIcon(pillar.icon)}
                  </span>
                  <div className="min-w-0">
                    <h4 className="text-base font-semibold tracking-tight text-[#121410]">
                      {pillar.title}
                    </h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#4b5243]">
                      {pillar.body}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            {/* Quiet Factual System Boundary Strip */}
            <p className="mt-6 rounded-2xl border border-[#e4ead9] bg-[#fafcf7] px-5 py-3.5 text-center text-xs leading-relaxed text-[#4b5243]">
              <strong className="font-semibold text-[#121410]">
                Batas operasional yang transparan:
              </strong>{" "}
              Keselamatan manusia selalu diutamakan. TernakSiaga menghasilkan
              rencana alokasi kapasitas agregat — bukan jadwal perjalanan, bukan
              jaminan rute aman, dan bukan kanal peringatan resmi PVMBG.
            </p>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 2: ALUR PENGGUNAAN 2 FASE — PRA-BENCANA VS SAAT DARURAT (#alur)
         ==================================================================== */}
      <section
        id="alur"
        className="px-section px-section-tint"
        aria-labelledby="workflow-heading"
      >
        <div className="px-container">
          <div className="mx-auto max-w-2xl text-center">
            <span className="px-eyebrow">Cara Kerja Aplikasi</span>
            <h2 id="workflow-heading" className="px-h2 mt-4">
              Disiapkan sebelum krisis, <em>dijalankan dalam detik</em> saat
              darurat.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#4b5243] sm:text-[15px]">
              Prinsip <strong>Prepare Before Disaster</strong> memisahkan
              pendataan awal dari pengambilan keputusan darurat — agar petugas
              tidak perlu mengulang pendataan dari nol saat gunung meningkat
              aktivitasnya.
            </p>
          </div>

          {/* Side-by-Side 2-Phase Cards (Always visible without clicking) */}
          <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Phase 1: Pre-Disaster */}
            <div className="px-phase-card">
              <div
                className="px-step-bar px-step-bar-1"
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-pill">Fase 1 · Pra-Bencana</span>
                <span className="text-xs font-medium text-[#4b5243]">
                  Kesiapsiagaan Reguler
                </span>
              </div>
              <h3 className="mt-3 text-xl font-semibold tracking-tight text-[#121410] sm:text-2xl">
                Siapkan inventaris &amp; verifikasi titik kumpul
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4b5243]">
                Dilakukan sebelum kondisi darurat agar data kelompok ternak,
                armada, dan shelter sudah terverifikasi.
              </p>

              <ol className="mt-6 space-y-4">
                {PHASE_PRE_DISASTER.map((item) => (
                  <li key={item.step} className="flex items-start gap-3.5">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#4d6a10] text-xs font-bold text-[#f3f8e4] tabular-nums">
                      {item.step}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#121410]">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#4b5243]">
                        {item.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="mt-6 border-t border-[#eef0ea] pt-4">
                <Link href="/inventaris" className="px-step-action">
                  <span>Buka Inventaris &amp; Laporan Peternak</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            {/* Phase 2: Emergency Response */}
            <div className="px-phase-card is-emergency">
              <div
                className="px-step-bar px-step-bar-3"
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-pill px-pill-stale">
                  Fase 2 · Saat Darurat
                </span>
                <span className="text-xs font-medium text-[#4b5243]">
                  Aktivitas Gunung Meningkat
                </span>
              </div>
              <h3 className="mt-3 text-xl font-semibold tracking-tight text-[#121410] sm:text-2xl">
                Verifikasi perubahan, optimalkan &amp; sahkan rencana
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4b5243]">
                Saat rekomendasi MAGMA atau kondisi jalur berubah, petugas cukup
                meninjau bagian yang terdampak dan menghitung ulang.
              </p>

              <ol className="mt-6 space-y-4">
                {PHASE_EMERGENCY.map((item) => (
                  <li key={item.step} className="flex items-start gap-3.5">
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#b4cd52] text-xs font-bold text-[#151a08] tabular-nums">
                      {item.step}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#121410]">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#4b5243]">
                        {item.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="mt-6 border-t border-[#eef0ea] pt-4">
                <Link href="/rencana" className="px-step-action">
                  <span>Lihat Rencana &amp; Penyelarasan MAGMA</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Compact Role Division Strip */}
          <div className="mt-6 grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {ROLE_SUMMARIES.map((item) => (
              <div
                key={item.role}
                className="rounded-2xl border border-[#e4ead9] bg-white px-5 py-4"
              >
                <p className="text-xs font-bold tracking-wide text-[#4d6a10] uppercase">
                  {item.role}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#4b5243]">
                  {item.summary}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 3: SIMULASI INTERAKTIF GUNUNG RAUNG — 3 SKENARIO (#inventaris)
         ==================================================================== */}
      <section
        id="inventaris"
        ref={statsRef}
        className="px-stats border-t border-[#eef0ea]"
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
          <span className="px-eyebrow">{scenario.volcanoLabel}</span>

          <h2 id="bento-heading" className="px-h2">
            {totalCattleReady} ekor sapi siap
            <br />
            terkelola <em>dalam hitungan detik.</em>
          </h2>

          <p className="max-w-xl text-center text-xs leading-relaxed text-[#4b5243] sm:text-sm">
            Coba ganti skenario di bawah atau klik salah satu kartu untuk
            melihat rincian kelompok, armada, shelter, dan aturan pembatasan
            jalur pada pilot simulasi <strong>Gunung Raung (RAU)</strong>.
          </p>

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
                  {readyGroups.length} siap · {scenario.groups.length} kelompok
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
                  {availableVehicles.length}/{scenario.vehicles.length} truk ·{" "}
                  {totalTrips} trip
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
                    <span
                      className={`ml-1.5 text-sm font-semibold ${
                        scenario.allocationDelta > 0
                          ? "text-[#2c5209]"
                          : "text-[#6b3c00]"
                      }`}
                    >
                      ({scenario.allocationDelta > 0 ? "+" : ""}
                      {scenario.allocationDelta})
                    </span>
                  )}
                </span>
                <span className="px-ticket-sub block">
                  {scenario.bottleneckLabel}
                </span>
              </span>
            </button>
          </div>

          <div className="px-cards-shadow" aria-hidden="true" />

          <div id="skenario" className="px-scenario-bar">
            <div className="max-w-md text-left">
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
              aria-label="Pilih skenario simulasi Gunung Raung"
            >
              {SCENARIO_ORDER.map((id) => {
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
              <span className="px-logo-item light">OR-Tools CP-SAT</span>
              <span className="px-logo-item">Pemetaan KRB</span>
              <span className="px-logo-item light">BPBD &amp; Desa</span>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 4: FROSTED CLOSING CARD OVER LUMINOUS VOLCANIC GRADIENT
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

        <div className="px-cta-backdrop" aria-hidden="true">
          <svg
            className="px-cta-ridges"
            viewBox="0 0 1440 360"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M0 360 L0 235 C220 155 410 108 660 175 C890 236 1120 112 1440 168 L1440 360 Z"
              fill="rgba(6, 59, 54, 0.28)"
            />
            <path
              d="M0 360 L0 278 C290 218 540 245 810 198 C1050 156 1240 202 1440 240 L1440 360 Z"
              fill="rgba(180, 205, 82, 0.24)"
            />
          </svg>
        </div>

        <div className="px-cta-card">
          <span className="px-eyebrow">Kesiapsiagaan Lereng Gunung Api</span>
          <h2
            id="cta-heading"
            className="px-h2 mt-4"
            style={{
              marginBottom: "14px",
              fontSize: "clamp(26px, 3vw, 42px)",
            }}
          >
            Siapkan data sebelum bencana,
            <br />
            lindungi <em>warga dan ternak.</em>
          </h2>
          <p className="mx-auto max-w-lg text-sm leading-relaxed text-[#2c3a2f]">
            Saat seluruh kelompok ternak, kapasitas armada angkut, dan kandang
            pengungsian sudah terdata lebih awal, petugas dapat menyelaraskan
            evakuasi dengan rekomendasi MAGMA Indonesia secara cepat dan terukur.
          </p>
        </div>
      </section>

      {/* ====================================================================
          NATIVE ACCESSIBLE <dialog> DETAIL INSPECTOR (Desktop Table + Mobile Cards)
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
          <div className="p-5 sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-[#eef0ea] pb-4 sm:pb-5">
              <div className="min-w-0">
                <h2
                  id="bento-dialog-title"
                  className="text-xl font-medium tracking-tight text-[#121410] sm:text-2xl"
                >
                  {detailMeta.title}
                </h2>
                <p className="mt-1 text-xs text-[#4b5243]">
                  Skenario aktif: <strong>{scenario.label}</strong> ·{" "}
                  {scenario.planStatusNote}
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

            <div className="mt-5">
              {/* GROUPS */}
              {activeDetail === "groups" && (
                <>
                  <div className="space-y-2.5 sm:hidden">
                    {scenario.groups.map((g) => {
                      const awaiting = g.verified_count === 0 && !g.is_ready;
                      return (
                        <div
                          key={`mg-${g.id}`}
                          className="rounded-2xl border border-[#eef0ea] bg-[#fafcf7] p-3.5 text-xs tabular-nums"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="whitespace-nowrap font-mono font-semibold text-[#4d6a10]">
                              {g.group_code} · P{g.priority}
                            </span>
                            <span
                              className={`px-pill ${
                                awaiting ? "px-pill-neutral" : ""
                              }`}
                            >
                              {awaiting ? "Menunggu Laporan" : `${g.verified_count} ekor`}
                            </span>
                          </div>
                          <p className="mt-1.5 font-semibold text-[#121410]">
                            {g.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#4b5243]">
                            {g.lat.toFixed(4)}, {g.lng.toFixed(4)}
                          </p>
                          {g.staging?.status === "PENDING_REVIEW" && (
                            <p className="mt-1.5 font-medium text-[#6b3c00]">
                              Laporan masuk: {g.staging.reported_count} ekor menunggu verifikasi
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-label={detailMeta.caption}
                    className="hidden overflow-x-auto sm:block"
                  >
                    <table className="w-full border-collapse text-left text-sm">
                      <caption className="sr-only">{detailMeta.caption}</caption>
                      <thead>
                        <tr className="border-b border-[#eef0ea] text-xs text-[#4d6a10] uppercase">
                          <th scope="col" className="whitespace-nowrap py-2.5 pr-3 font-semibold">
                            Kode
                          </th>
                          <th scope="col" className="py-2.5 pr-3 font-semibold">
                            Kelompok &amp; Lokasi
                          </th>
                          <th scope="col" className="whitespace-nowrap py-2.5 pr-3 text-right font-semibold">
                            Jumlah
                          </th>
                          <th scope="col" className="whitespace-nowrap py-2.5 pr-3 text-center font-semibold">
                            Prioritas
                          </th>
                          <th scope="col" className="whitespace-nowrap py-2.5 font-semibold">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef0ea] tabular-nums">
                        {scenario.groups.map((g) => {
                          const awaiting = g.verified_count === 0 && !g.is_ready;
                          return (
                            <tr key={g.id}>
                              <td className="whitespace-nowrap py-3 pr-3 font-mono text-xs font-semibold text-[#121410]">
                                {g.group_code}
                              </td>
                              <td className="min-w-[180px] py-3 pr-3">
                                <p className="font-medium text-[#121410]">{g.name}</p>
                                <p className="text-[11px] text-[#4b5243]">
                                  {g.lat.toFixed(4)}, {g.lng.toFixed(4)}
                                </p>
                                {g.staging?.status === "PENDING_REVIEW" && (
                                  <p className="text-[11px] font-medium text-[#6b3c00]">
                                    Laporan masuk: {g.staging.reported_count} ekor menunggu verifikasi
                                  </p>
                                )}
                              </td>
                              <td className="whitespace-nowrap py-3 pr-3 text-right font-semibold text-[#121410]">
                                {awaiting ? "—" : `${g.verified_count} ekor`}
                              </td>
                              <td className="whitespace-nowrap py-3 pr-3 text-center font-medium text-[#4d6a10]">
                                P{g.priority}
                              </td>
                              <td className="whitespace-nowrap py-3">
                                <span
                                  className={`px-pill ${
                                    awaiting ? "px-pill-neutral" : ""
                                  }`}
                                >
                                  {awaiting ? "Menunggu Laporan" : "Siap"}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* VEHICLES */}
              {activeDetail === "vehicles" && (
                <>
                  <div className="space-y-2.5 sm:hidden">
                    {scenario.vehicles.map((v) => (
                      <div
                        key={`mv-${v.id}`}
                        className="rounded-2xl border border-[#eef0ea] bg-[#fafcf7] p-3.5 text-xs tabular-nums"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-[#121410]">{v.label}</p>
                          <span
                            className={`px-pill${
                              v.is_available ? "" : " px-pill-stale"
                            }`}
                          >
                            {v.is_available ? "Aktif" : "Cadangan"}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[#4b5243]">
                          {v.capacity_per_trip} ekor/trip ·{" "}
                          {v.remaining_permitted_trips} trip ·{" "}
                          <strong className="text-[#4d6a10]">
                            Total {v.total_effective_capacity} ekor
                          </strong>
                        </p>
                      </div>
                    ))}
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-label={detailMeta.caption}
                    className="hidden overflow-x-auto sm:block"
                  >
                    <table className="w-full border-collapse text-left text-sm">
                      <caption className="sr-only">{detailMeta.caption}</caption>
                      <thead>
                        <tr className="border-b border-[#eef0ea] text-xs text-[#4d6a10] uppercase">
                          <th scope="col" className="py-2.5 pr-3 font-semibold">
                            Armada
                          </th>
                          <th scope="col" className="whitespace-nowrap py-2.5 pr-3 text-right font-semibold">
                            Kap / Trip
                          </th>
                          <th scope="col" className="whitespace-nowrap py-2.5 pr-3 text-right font-semibold">
                            Sisa Trip
                          </th>
                          <th scope="col" className="whitespace-nowrap py-2.5 pr-3 text-right font-semibold">
                            Total
                          </th>
                          <th scope="col" className="whitespace-nowrap py-2.5 font-semibold">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef0ea] tabular-nums">
                        {scenario.vehicles.map((v) => (
                          <tr key={v.id}>
                            <td className="min-w-[160px] py-3 pr-3 font-semibold text-[#121410]">
                              {v.label}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-3 text-right text-[#121410]">
                              {v.capacity_per_trip} ekor
                            </td>
                            <td className="whitespace-nowrap py-3 pr-3 text-right text-[#121410]">
                              {v.remaining_permitted_trips} trip
                            </td>
                            <td className="whitespace-nowrap py-3 pr-3 text-right font-semibold text-[#4d6a10]">
                              {v.total_effective_capacity} ekor
                            </td>
                            <td className="whitespace-nowrap py-3">
                              <span
                                className={`px-pill${
                                  v.is_available ? "" : " px-pill-stale"
                                }`}
                              >
                                {v.is_available ? "Aktif" : "Cadangan"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* SHELTERS */}
              {activeDetail === "shelters" && (
                <>
                  <div className="space-y-2.5 sm:hidden">
                    {scenario.shelters.map((s) => (
                      <div
                        key={`ms-${s.id}`}
                        className="rounded-2xl border border-[#eef0ea] bg-[#fafcf7] p-3.5 text-xs tabular-nums"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-[#121410]">{s.name}</p>
                          <span
                            className={`px-pill${
                              s.is_verified ? "" : " px-pill-stale"
                            }`}
                          >
                            {s.is_verified ? "Aktif" : "Nonaktif"}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[#4b5243]">
                          <strong className="text-[#4d6a10]">
                            {s.remaining_capacity} ekor
                          </strong>{" "}
                          · {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-label={detailMeta.caption}
                    className="hidden overflow-x-auto sm:block"
                  >
                    <table className="w-full border-collapse text-left text-sm">
                      <caption className="sr-only">{detailMeta.caption}</caption>
                      <thead>
                        <tr className="border-b border-[#eef0ea] text-xs text-[#4d6a10] uppercase">
                          <th scope="col" className="py-2.5 pr-3 font-semibold">
                            Kandang &amp; Koordinat
                          </th>
                          <th scope="col" className="whitespace-nowrap py-2.5 pr-3 text-right font-semibold">
                            Kapasitas
                          </th>
                          <th scope="col" className="whitespace-nowrap py-2.5 font-semibold">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eef0ea] tabular-nums">
                        {scenario.shelters.map((s) => (
                          <tr key={s.id}>
                            <td className="min-w-[180px] py-3 pr-3">
                              <p className="font-semibold text-[#121410]">{s.name}</p>
                              <p className="text-[11px] text-[#4b5243]">
                                {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                              </p>
                            </td>
                            <td className="whitespace-nowrap py-3 pr-3 text-right font-semibold text-[#121410]">
                              {s.remaining_capacity} ekor
                            </td>
                            <td className="whitespace-nowrap py-3">
                              <span
                                className={`px-pill${
                                  s.is_verified ? "" : " px-pill-stale"
                                }`}
                              >
                                {s.is_verified ? "Terverifikasi" : "Belum / Ditangguhkan"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* EXCLUSIONS */}
              {activeDetail === "exclusions" && (
                <div className="space-y-3">
                  {scenario.exclusions.map((r) => {
                    const parts: string[] = [];
                    if (r.group_id) {
                      parts.push(groupMap.get(r.group_id) ?? `Kelompok #${r.group_id}`);
                    }
                    if (r.vehicle_id) {
                      parts.push(vehicleMap.get(r.vehicle_id) ?? `Armada #${r.vehicle_id}`);
                    }
                    if (r.shelter_id) {
                      parts.push(shelterMap.get(r.shelter_id) ?? `Shelter #${r.shelter_id}`);
                    }
                    return (
                      <div
                        key={r.id}
                        className="rounded-2xl border border-[#eef0ea] bg-[#fafcf7] p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#4d6a10] tabular-nums">
                            Aturan #{r.id}
                          </span>
                          <span className="px-pill px-pill-stale">
                            Pembatasan Jalur
                          </span>
                        </div>
                        <p className="mt-2 font-semibold text-[#121410]">
                          {parts.join(" × ")}
                        </p>
                        <p className="mt-1 leading-relaxed text-[#4b5243]">
                          {r.reason}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#eef0ea] pt-4 text-xs text-[#4b5243]">
              <span>Data simulasi Gunung Raung — bukan keluaran resmi MAGMA Indonesia.</span>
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
