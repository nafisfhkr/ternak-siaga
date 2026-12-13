"use client";

import type { MagmaSnapshot } from "@/lib/types";
import { RefreshIcon } from "./AppIcons";
import { FreshnessBadge, PlanModeBadge } from "./StatusBadge";

interface MagmaStatusCardProps {
  snapshot: MagmaSnapshot | null;
  onRefresh?: () => void;
  refreshing?: boolean;
}

function formatTimestamp(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    d.toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    }) + " WIB"
  );
}

function formatPublishedDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "UTC" });
}

export function MagmaStatusCard({
  snapshot,
  onRefresh,
  refreshing = false,
}: MagmaStatusCardProps) {
  if (!snapshot) {
    return (
      <section className="ap-card p-6" aria-label="Status informasi MAGMA">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#11221E]">
                Informasi Aktivitas MAGMA
              </h2>
              <FreshnessBadge freshness="UNAVAILABLE" />
            </div>
            <p className="text-sm text-[#7E8B86]">
              Snapshot aktivitas belum tersedia di cache server. Inventaris
              tetap dapat diperiksa, namun verifikasi dan optimasi memerlukan
              bukti aktivitas yang sah.
            </p>
          </div>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="ap-btn"
            >
              <RefreshIcon className="h-4 w-4" />
              <span>{refreshing ? "Menyegarkan…" : "Muat Ulang MAGMA"}</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  const isMock = snapshot.source.magma_source_mode === "MOCK";
  const isStale = snapshot.source.freshness !== "FRESH";

  return (
    <section
      className={`ap-card p-6 ${isStale ? "border-[#ECD67A] bg-[#FFFDF5]" : ""}`}
      aria-label="Status informasi MAGMA"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold tracking-wider text-[#063B36] uppercase">
              {snapshot.volcano_code}
            </span>
            <h2 className="text-lg font-bold tracking-tight text-[#11221E]">
              {snapshot.volcano_name}
            </h2>
            <FreshnessBadge freshness={snapshot.source.freshness} />
            <PlanModeBadge mode={snapshot.plan_mode} />
          </div>

          <p className="text-sm font-medium text-[#11221E]">
            Tingkat Aktivitas:{" "}
            <span className="font-bold text-[#063B36]">
              {snapshot.status_level ?? "Belum tercantum pada sumber"}
            </span>
          </p>
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="ap-btn-secondary"
          >
            <RefreshIcon className="h-4 w-4" />
            <span>{refreshing ? "Menyegarkan…" : "Segarkan Snapshot"}</span>
          </button>
        )}
      </div>

      <div className="mt-4 rounded-2xl bg-[#F3F5F0] p-4">
        <p className="text-[11px] font-bold tracking-wider text-[#063B36] uppercase">
          Teks Rekomendasi Asli (
          {isMock ? "Contoh Simulasi" : "MAGMA Indonesia, PVMBG"})
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-[#11221E]">
          {snapshot.recommendation_text ??
            "Teks rekomendasi belum tersedia; diperlukan tinjauan manual oleh petugas."}
        </p>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 text-xs text-[#7E8B86] sm:grid-cols-3">
        <div>
          <dt className="font-semibold text-[#11221E]">Sumber</dt>
          <dd className="mt-0.5">
            {snapshot.source.attribution ?? snapshot.source.source_label}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[#11221E]">
            Waktu Publikasi Sumber
          </dt>
          <dd className="mt-0.5 tabular-nums">
            {formatPublishedDate(snapshot.source.published_date) ??
              formatTimestamp(snapshot.source.published_at) ??
              "Tidak tersedia dari sumber"}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[#11221E]">Terakhir Diambil</dt>
          <dd className="mt-0.5 tabular-nums">
            {formatTimestamp(snapshot.source.fetched_at) ??
              "Tidak tersedia dari sumber"}
          </dd>
        </div>
      </dl>
    </section>
  );
}
