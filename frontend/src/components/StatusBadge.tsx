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
  return <span className={toneClass(spec.tone)}>{spec.label}</span>;
}

const PLAN_STATUS_MAP: Record<PlanStatus, BadgeSpec> = {
  DRAFT: { label: "Menunggu Persetujuan", tone: "neutral" },
  APPROVED: { label: "Disetujui", tone: "olive" },
  STALE: { label: "Stale — Tinjau Ulang", tone: "stale" },
  SUPERSEDED: { label: "Digantikan", tone: "neutral" },
};

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  return <BadgeView spec={PLAN_STATUS_MAP[status]} />;
}

const FRESHNESS_MAP: Record<Freshness, BadgeSpec> = {
  FRESH: { label: "Data Terbaru", tone: "olive" },
  STALE: { label: "Kedaluwarsa", tone: "stale" },
  UNAVAILABLE: { label: "Tidak Tersedia", tone: "danger" },
};

export function FreshnessBadge({ freshness }: { freshness: Freshness }) {
  return <BadgeView spec={FRESHNESS_MAP[freshness]} />;
}

export function PlanModeBadge({ mode }: { mode: PlanMode }) {
  return (
    <BadgeView
      spec={
        mode === "OPERATIONAL"
          ? { label: "Mode Operasional", tone: "olive" }
          : { label: "SIMULASI — bukan data resmi MAGMA", tone: "stale" }
      }
    />
  );
}

const STAGING_MAP: Record<Staging["status"], BadgeSpec> = {
  NONE: { label: "Belum ada laporan", tone: "neutral" },
  PENDING_REVIEW: { label: "Menunggu Verifikasi", tone: "stale" },
  ACCEPTED: { label: "Diterima", tone: "olive" },
  REJECTED: { label: "Ditolak", tone: "danger" },
};

export function StagingStatusBadge({ status }: { status: Staging["status"] }) {
  return <BadgeView spec={STAGING_MAP[status]} />;
}

const SPATIAL_MAP: Record<SpatialRelation, BadgeSpec> = {
  INSIDE: { label: "Dalam Zona Resmi", tone: "danger" },
  WITHIN_EXTRACTED_RADIUS: { label: "Dalam Radius Kutipan", tone: "stale" },
  OUTSIDE: { label: "Di Luar Geometri (Bukan Aman)", tone: "neutral" },
  UNKNOWN: { label: "Tinjau Manual", tone: "stale" },
};

export function SpatialRelationBadge({
  relation,
}: {
  relation: SpatialRelation;
}) {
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
          ? { label: "Optimal", tone: "olive" }
          : { label: "Solusi Valid", tone: "stale" }
      }
    />
  );
}
