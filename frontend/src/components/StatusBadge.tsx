import type {
  Freshness,
  PlanMode,
  PlanStatus,
  SpatialRelation,
  Staging,
} from "@/lib/types";

interface BadgeSpec {
  label: string;
  tone: "olive" | "stale" | "danger" | "neutral";
  symbol: string;
}

function toneClass(tone: BadgeSpec["tone"]): string {
  switch (tone) {
    case "olive":
      return "px-pill";
    case "stale":
      return "px-pill px-pill-stale";
    case "danger":
      return "px-pill px-pill-danger";
    case "neutral":
      return "px-pill px-pill-neutral";
  }
}

function BadgeView({ spec }: { spec: BadgeSpec }) {
  return (
    <span className={toneClass(spec.tone)}>
      <span aria-hidden="true">{spec.symbol}</span>
      <span>{spec.label}</span>
    </span>
  );
}

const PLAN_STATUS_MAP: Record<PlanStatus, BadgeSpec> = {
  DRAFT: { label: "DRAFT — Menunggu Persetujuan", tone: "neutral", symbol: "○" },
  APPROVED: { label: "DISETUJUI (Internal)", tone: "olive", symbol: "✓" },
  STALE: { label: "STALE — Perlu Tinjau Ulang", tone: "stale", symbol: "!" },
  SUPERSEDED: { label: "DIGANTIKAN (Historis)", tone: "neutral", symbol: "↺" },
};

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  return <BadgeView spec={PLAN_STATUS_MAP[status]} />;
}

const FRESHNESS_MAP: Record<Freshness, BadgeSpec> = {
  FRESH: { label: "FRESH", tone: "olive", symbol: "●" },
  STALE: { label: "STALE — Kedaluwarsa", tone: "stale", symbol: "!" },
  UNAVAILABLE: { label: "TIDAK TERSEDIA", tone: "danger", symbol: "×" },
};

export function FreshnessBadge({ freshness }: { freshness: Freshness }) {
  return <BadgeView spec={FRESHNESS_MAP[freshness]} />;
}

export function PlanModeBadge({ mode }: { mode: PlanMode }) {
  return (
    <BadgeView
      spec={
        mode === "OPERATIONAL"
          ? { label: "MODE OPERASIONAL", tone: "olive", symbol: "●" }
          : { label: "SIMULASI — bukan data resmi MAGMA", tone: "stale", symbol: "◆" }
      }
    />
  );
}

const STAGING_MAP: Record<Staging["status"], BadgeSpec> = {
  NONE: { label: "Belum ada laporan baru", tone: "neutral", symbol: "—" },
  PENDING_REVIEW: { label: "Menunggu Verifikasi Petugas", tone: "stale", symbol: "!" },
  ACCEPTED: { label: "Laporan Diterima", tone: "olive", symbol: "✓" },
  REJECTED: { label: "Laporan Ditolak", tone: "danger", symbol: "×" },
};

export function StagingStatusBadge({ status }: { status: Staging["status"] }) {
  return <BadgeView spec={STAGING_MAP[status]} />;
}

const SPATIAL_MAP: Record<SpatialRelation, BadgeSpec> = {
  INSIDE: { label: "Dalam Geometri Resmi", tone: "danger", symbol: "!" },
  WITHIN_EXTRACTED_RADIUS: { label: "Dalam Radius Teks (Review)", tone: "stale", symbol: "?" },
  OUTSIDE: { label: "Di Luar Geometri (Bukan Aman)", tone: "neutral", symbol: "○" },
  UNKNOWN: { label: "UNKNOWN — Tinjau Manual", tone: "stale", symbol: "?" },
};

export function SpatialRelationBadge({ relation }: { relation: SpatialRelation }) {
  return <BadgeView spec={SPATIAL_MAP[relation]} />;
}

export function SolverStatusBadge({
  overallStatus,
}: {
  overallStatus: "OPTIMAL" | "FEASIBLE";
}) {
  return (
    <BadgeView
      spec={
        overallStatus === "OPTIMAL"
          ? { label: "OPTIMAL (Terbukti)", tone: "olive", symbol: "✓" }
          : { label: "FEASIBLE (Solusi Valid)", tone: "stale", symbol: "≈" }
      }
    />
  );
}
