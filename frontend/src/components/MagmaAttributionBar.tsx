"use client";

import Link from "next/link";
import type { HealthResponse, PlanMode, SourceMeta } from "@/lib/types";
import { BrandLogo } from "./BrandLogo";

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

function formatFreshnessText(
  freshness: SourceMeta["freshness"] | null
): string | null {
  if (!freshness) return null;
  if (freshness === "FRESH") return "Data terbaru";
  if (freshness === "STALE") return "Data kedaluwarsa";
  return "Sumber tidak tersedia";
}

export function MagmaAttributionBar({
  variant = "landing",
  health = null,
  source = null,
  planMode,
}: MagmaAttributionBarProps) {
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
  const freshnessText = formatFreshnessText(source?.freshness ?? null);
  const publishedText = formatTimestamp(source?.published_at);
  const fetchedText = formatTimestamp(source?.fetched_at);
  const disclaimerText = source?.disclaimer ?? DEFAULT_DISCLAIMER;

  const sourceLineParts: string[] = [];
  if (attributionLabel) {
    sourceLineParts.push(
      source && sourceBadge !== attributionLabel
        ? `Sumber: ${attributionLabel} (${sourceBadge})`
        : `Sumber: ${attributionLabel}`
    );
  } else {
    sourceLineParts.push(sourceBadge);
  }
  if (freshnessText) sourceLineParts.push(freshnessText);
  if (publishedText) sourceLineParts.push(`Publikasi ${publishedText}`);
  if (fetchedText) sourceLineParts.push(`Diambil ${fetchedText}`);

  if (variant === "app") {
    return (
      <footer
        id="kepatuhan"
        aria-label="Atribusi data dan kepatuhan PVMBG"
        className="border-t border-[#EDF0E9] pt-4 text-[11.5px] leading-relaxed text-[#7E8B86]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium text-[#5C6B66] tabular-nums">
            {sourceLineParts.join(" · ")}
          </p>
          <Link
            href="/"
            className="shrink-0 font-semibold text-[#063B36] hover:underline"
          >
            Beranda
          </Link>
        </div>
        <p className="mt-1 text-[#7E8B86]">{disclaimerText}</p>
      </footer>
    );
  }

  return (
    <footer
      id="kepatuhan"
      className="px-scope px-footer"
      aria-label="Atribusi data dan kepatuhan PVMBG"
    >
      <div className="px-footer-grid">
        <a
          href="#top"
          aria-label="TernakSiaga kembali ke atas"
          className="inline-flex items-center justify-self-start"
        >
          <BrandLogo className="h-7 w-auto" />
        </a>

        <nav className="px-f-links" aria-label="Footer">
          <Link href="/">Beranda</Link>
          <Link href="/dashboard">Dashboard</Link>
          <Link href="/inventaris">Inventaris</Link>
          <Link href="/verifikasi">Verifikasi</Link>
          <Link href="/rencana">Rencana</Link>
        </nav>

        <p className="text-xs font-medium text-[#1d240c] md:justify-self-end">
          {effectiveMode === "OPERATIONAL"
            ? "Mode Operasional"
            : "Mode Simulasi"}
        </p>

        <div className="col-span-full border-t border-[#121410]/15 pt-5 text-center">
          <p className="mx-auto max-w-4xl text-xs font-medium leading-relaxed text-[#1d240c] tabular-nums">
            {sourceLineParts.join(" · ")}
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
