"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { HealthResponse, PlanMode, SourceMeta } from "@/lib/types";

interface MagmaAttributionBarProps {
  variant?: "landing" | "app";
  health?: HealthResponse | null;
  healthError?: boolean;
  source?: SourceMeta | null;
  planMode?: PlanMode;
}

const DEFAULT_DISCLAIMER =
  "TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis. Keselamatan manusia selalu didahulukan.";

function formatTimestamp(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return (
    parsed.toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    }) + " WIB"
  );
}

export function MagmaAttributionBar({
  variant = "landing",
  health = null,
  healthError = false,
  source = null,
  planMode,
}: MagmaAttributionBarProps) {
  const footerRef = useRef<HTMLElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    if (variant !== "landing") return;
    const el = footerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [variant]);

  const effectiveMode = planMode ?? health?.plan_mode ?? "SIMULATION";
  const isMock = source
    ? source.magma_source_mode === "MOCK"
    : health?.magma_source_mode !== "LIVE" &&
      health?.magma_source_mode !== "HISTORICAL";
  const attributionLabel =
    source?.attribution ?? (isMock ? null : "MAGMA Indonesia, PVMBG");
  const sourceBadge =
    source?.source_label ??
    (isMock ? "SIMULASI — bukan data resmi MAGMA" : "MAGMA Indonesia, PVMBG");
  const freshnessLabel = source?.freshness ?? null;
  const publishedText = formatTimestamp(source?.published_at);
  const fetchedText = formatTimestamp(source?.fetched_at);
  const disclaimerText = source?.disclaimer ?? DEFAULT_DISCLAIMER;

  if (variant === "app") {
    return (
      <footer
        id="kepatuhan"
        aria-label="Atribusi data dan kepatuhan PVMBG"
        className="rounded-[20px] border border-[#EDF0E9] bg-[#F3F5F0] px-5 py-4 text-xs text-[#7E8B86]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#063B36] px-3 py-1 text-[11px] font-semibold text-white">
              {effectiveMode === "OPERATIONAL" ? "OPERASIONAL" : "SIMULASI"}
            </span>
            <span className="font-semibold text-[#11221E]">
              {attributionLabel ?? sourceBadge}
              {source && attributionLabel ? ` · ${sourceBadge}` : ""}
            </span>
            {freshnessLabel && (
              <span
                className={`px-pill ${
                  freshnessLabel === "STALE"
                    ? "px-pill-stale"
                    : freshnessLabel === "UNAVAILABLE"
                      ? "px-pill-danger"
                      : ""
                }`}
              >
                {freshnessLabel}
              </span>
            )}
          </div>

          <div
            className="inline-flex items-center gap-2 rounded-full border border-[#E5E9E0] bg-white px-3 py-1 text-[11px] font-semibold text-[#11221E] tabular-nums"
            aria-live="polite"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health
                  ? "bg-[#5B8731]"
                  : healthError
                    ? "bg-[#D9A726]"
                    : "bg-[#9AA7A2]"
              }`}
              aria-hidden="true"
            />
            {health
              ? "Server terhubung"
              : healthError
                ? "Mode pratinjau lokal"
                : "Memeriksa koneksi…"}
          </div>
        </div>

        {(publishedText || fetchedText) && (
          <p className="mt-2 text-[11px] text-[#5C6B66] tabular-nums">
            {publishedText ? `Publikasi sumber: ${publishedText}` : ""}
            {publishedText && fetchedText ? " · " : ""}
            {fetchedText ? `Diambil: ${fetchedText}` : ""}
          </p>
        )}

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E8DF] pt-2.5">
          <p className="max-w-4xl leading-relaxed text-[#5C6B66]">
            {disclaimerText}
          </p>
          <Link
            href="/"
            className="font-semibold text-[#063B36] transition-colors hover:underline"
          >
            ← Beranda
          </Link>
        </div>
      </footer>
    );
  }

  return (
    <footer
      id="kepatuhan"
      ref={footerRef}
      className={`px-scope px-footer${inView ? " in-view" : ""}`}
      aria-label="Atribusi data dan kepatuhan PVMBG"
    >
      <div className="px-footer-grid">
        {/* Left: Brand circular emblem */}
        <a
          href="#top"
          aria-label="TernakSiaga kembali ke atas"
          className="inline-flex items-center gap-3 justify-self-start"
        >
          <svg
            width="56"
            height="56"
            viewBox="0 0 80 80"
            className="overflow-visible"
            aria-hidden="true"
          >
            <circle
              cx="40"
              cy="40"
              r="37"
              fill="none"
              stroke="#111111"
              strokeWidth="2.4"
              transform="rotate(-90 40 40)"
              className="px-f-ring"
            />
            <circle cx="26" cy="51" r="5" fill="#111111" />
            <path
              d="M33 53 44 30 57 53"
              fill="none"
              stroke="#111111"
              strokeWidth="9.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="px-f-mark"
            />
          </svg>
          <span className="text-lg font-semibold tracking-tight text-[#121410]">
            TernakSiaga
          </span>
        </a>

        {/* Center: Clean navigation links */}
        <nav className="px-f-links" aria-label="Footer">
          <Link href="/">Beranda</Link>
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/inventaris">Inventaris</Link>
          <Link href="/verifikasi">Verifikasi</Link>
          <Link href="/rencana">Rencana</Link>
        </nav>

        {/* Right: Mode, freshness & backend /health indicator */}
        <div
          className="flex flex-wrap items-center justify-center gap-2 md:justify-self-end"
          aria-live="polite"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#121410]/10 px-3 py-1.5 text-xs font-semibold text-[#121410]">
            Mode: {effectiveMode === "OPERATIONAL" ? "OPERASIONAL" : "SIMULASI"}
          </span>

          {freshnessLabel && (
            <span
              className={`px-pill ${
                freshnessLabel === "STALE"
                  ? "px-pill-stale"
                  : freshnessLabel === "UNAVAILABLE"
                    ? "px-pill-danger"
                    : ""
              }`}
            >
              Status data: {freshnessLabel}
            </span>
          )}

          <div className="inline-flex items-center gap-2 rounded-full bg-[#121410]/10 px-3.5 py-1.5 text-xs font-medium text-[#121410] tabular-nums">
            <span
              className={`h-2 w-2 rounded-full ${
                health
                  ? "bg-[#234d0a]"
                  : healthError
                    ? "bg-[#7a3e00]"
                    : "bg-[#4a5436]"
              }`}
              aria-hidden="true"
            />
            {health ? (
              <span>Server terhubung</span>
            ) : healthError ? (
              <span>Mode pratinjau lokal</span>
            ) : (
              <span>Memeriksa koneksi…</span>
            )}
          </div>
        </div>

        {/* Full-width mandatory PVMBG attribution, timestamps & disclaimer */}
        <div className="col-span-full border-t border-[#121410]/15 pt-5 text-center">
          <p className="mx-auto max-w-4xl text-xs font-medium leading-relaxed text-[#1d240c]">
            Sumber: {attributionLabel ?? sourceBadge}
            {source && attributionLabel ? ` · ${sourceBadge}` : ""}
            {publishedText ? ` · Publikasi: ${publishedText}` : ""}
            {fetchedText ? ` · Diambil: ${fetchedText}` : ""}
          </p>
          <p className="mx-auto mt-1.5 max-w-3xl text-xs leading-relaxed text-[#222b0c]">
            {disclaimerText}
          </p>
          <p className="mt-2 text-[11px] text-[#2a330f]">
            © 2026 Tim TernakSiaga
          </p>
        </div>
      </div>
    </footer>
  );
}
