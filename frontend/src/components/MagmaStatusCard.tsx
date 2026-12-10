"use client";

import type { MagmaSnapshot } from "@/lib/types";
import { FreshnessBadge, PlanModeBadge } from "./StatusBadge";

interface MagmaStatusCardProps {
  snapshot: MagmaSnapshot | null;
  onRefresh?: () => void;
  refreshing?: boolean;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "Tidak tersedia dari sumber";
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

export function MagmaStatusCard({
  snapshot,
  onRefresh,
  refreshing = false,
}: MagmaStatusCardProps) {
  if (!snapshot) {
    return (
      <section className="px-card p-6" aria-label="Status informasi MAGMA">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-[#121410]">
                Informasi Aktivitas MAGMA
              </h2>
              <FreshnessBadge freshness="UNAVAILABLE" />
            </div>
            <p className="text-sm text-[#4b5243]">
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
              className="px-btn"
            >
              {refreshing ? "Menyegarkan…" : "Muat Ulang MAGMA"}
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
      className={`px-card p-6 ${isStale ? "border-[#e6c667] bg-[#fffdf5]" : ""}`}
      aria-label="Status informasi MAGMA"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold tracking-wide text-[#4d6a10] uppercase">
              {snapshot.volcano_code}
            </span>
            <h2 className="text-xl font-semibold tracking-tight text-[#121410]">
              {snapshot.volcano_name}
            </h2>
            <FreshnessBadge freshness={snapshot.source.freshness} />
            <PlanModeBadge mode={snapshot.plan_mode} />
          </div>

          <p className="text-sm font-medium text-[#121410]">
            Tingkat Aktivitas:{" "}
            <span className="font-semibold">
              {snapshot.status_level ?? "Belum tercantum pada sumber"}
            </span>
          </p>
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="px-btn-secondary"
          >
            {refreshing ? "Menyegarkan…" : "Segarkan Snapshot"}
          </button>
        )}
      </div>

      <div className="mt-4 rounded-2xl border border-[#e4ead9] bg-white p-4">
        <p className="text-xs font-semibold tracking-wide text-[#4d6a10] uppercase">
          Teks Rekomendasi Asli ({isMock ? "Contoh Simulasi" : "MAGMA Indonesia, PVMBG"})
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-[#121410]">
          {snapshot.recommendation_text ??
            "Teks rekomendasi belum tersedia; diperlukan tinjauan manual oleh petugas."}
        </p>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 text-xs text-[#4b5243] sm:grid-cols-3">
        <div>
          <dt className="font-semibold text-[#121410]">Sumber</dt>
          <dd className="mt-0.5">
            {snapshot.source.attribution ?? snapshot.source.source_label}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[#121410]">Waktu Publikasi Sumber</dt>
          <dd className="mt-0.5 tabular-nums">
            {formatDate(snapshot.source.published_at)}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[#121410]">Terakhir Diambil</dt>
          <dd className="mt-0.5 tabular-nums">
            {formatDate(snapshot.source.fetched_at)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
