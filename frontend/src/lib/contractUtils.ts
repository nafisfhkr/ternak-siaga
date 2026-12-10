import type { Highlight, SpatialRelation } from "./types";

export interface TextSegment {
  text: string;
  highlight: Highlight | null;
}

/**
 * Slice source text using Python Unicode code-point offsets (zero-based, end-exclusive).
 * Using Array.from ensures surrogate pairs never shift highlight indices.
 */
export function sliceByCodePoints(
  sourceText: string,
  startIdx: number,
  endIdx: number
): string {
  const chars = Array.from(sourceText);
  return chars.slice(Math.max(0, startIdx), Math.max(0, endIdx)).join("");
}

/**
 * Split source text into ordered plain and highlighted segments for side-by-side verification.
 */
export function splitTextWithHighlights(
  sourceText: string,
  highlights: Highlight[]
): TextSegment[] {
  if (!sourceText) return [];
  const chars = Array.from(sourceText);
  const sorted = [...highlights]
    .filter(
      (h) =>
        h.start_idx >= 0 &&
        h.end_idx > h.start_idx &&
        h.end_idx <= chars.length
    )
    .sort((a, b) => a.start_idx - b.start_idx);

  const segments: TextSegment[] = [];
  let cursor = 0;

  for (const h of sorted) {
    if (h.start_idx < cursor) continue;
    if (h.start_idx > cursor) {
      segments.push({
        text: chars.slice(cursor, h.start_idx).join(""),
        highlight: null,
      });
    }
    segments.push({
      text: chars.slice(h.start_idx, h.end_idx).join(""),
      highlight: h,
    });
    cursor = h.end_idx;
  }

  if (cursor < chars.length) {
    segments.push({
      text: chars.slice(cursor).join(""),
      highlight: null,
    });
  }

  return segments;
}

const REVIEW_REASON_LABELS: Record<string, string> = {
  FIRST_REVIEW: "Belum pernah ditinjau sebelumnya",
  MAGMA_CHANGED: "Informasi aktivitas/rekomendasi MAGMA berubah",
  INVENTORY_CHANGED: "Data inventaris berubah",
  LOCATION_CHANGED: "Koordinat atau bukti lokasi berubah",
  LOCATION_UNKNOWN: "Bukti lokasi resmi belum tersedia (perlu cek manual)",
  DECISION_EXPIRED: "Masa berlaku keputusan sebelumnya berakhir",
  DIRECTIVE_CHANGED: "Arahan operasional berubah",
  EXCLUSION_CHANGED: "Aturan pengecualian akses berubah",
};

export function formatReviewReasonCode(code: string): string {
  return REVIEW_REASON_LABELS[code] ?? code;
}

const UNALLOCATED_REASON_LABELS: Record<string, string> = {
  GROUP_NOT_READY: "Kelompok belum siap evakuasi",
  GROUP_NOT_AUTHORIZED: "Belum memperoleh izin operasional (dikecualikan)",
  NO_VERIFIED_SHELTER: "Tidak ada shelter terverifikasi yang dapat digunakan",
  NO_AVAILABLE_VEHICLE: "Tidak ada armada angkut yang tersedia",
  EXCLUDED_BY_RULE: "Dibatasi oleh aturan pengecualian",
  SHELTER_CAPACITY_FULL: "Kapasitas shelter tujuan sudah penuh",
  VEHICLE_CAPACITY_FULL: "Kapasitas total armada sudah penuh",
  LOWER_PRIORITY_PREEMPTED: "Kapasitas didahulukan untuk kelompok prioritas lebih tinggi",
  ALLOCATION_LIMITED_BY_CONSTRAINTS: "Alokasi terbatas oleh kombinasi batasan aktif",
};

export function formatUnallocatedReasonCode(code: string): string {
  return UNALLOCATED_REASON_LABELS[code] ?? code;
}

const SPATIAL_RELATION_LABELS: Record<SpatialRelation, string> = {
  INSIDE: "Di dalam geometri rekomendasi resmi",
  OUTSIDE: "Di luar geometri rekomendasi (bukan jaminan aman)",
  WITHIN_EXTRACTED_RADIUS: "Dalam radius kutipan teks (kandidat tinjauan)",
  UNKNOWN: "Belum diketahui (wajib tinjau manual)",
};

export function formatSpatialRelation(relation: SpatialRelation): string {
  return SPATIAL_RELATION_LABELS[relation];
}

export const INPUT_BOUNDS = {
  MAX_GROUPS: 50,
  MAX_VEHICLES: 10,
  MAX_SHELTERS: 10,
  MAX_EXCLUSIONS: 200,
  MIN_COUNT: 0,
  MAX_COUNT: 100000,
  MIN_TRIPS: 0,
  MAX_TRIPS: 1000,
  MAX_NAME_LEN: 120,
  MAX_GROUP_CODE_LEN: 40,
  MAX_NOTE_LEN: 1000,
} as const;

export function isValidCoordinatePair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
