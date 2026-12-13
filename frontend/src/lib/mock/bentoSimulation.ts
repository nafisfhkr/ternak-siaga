import type {
  ExclusionRule,
  LivestockGroup,
  PlanStatus,
  Shelter,
  Vehicle,
} from "@/lib/types";

export type ScenarioId = "BASELINE" | "REOPTIMIZED" | "STALE_SHELTER";

export interface SimulationScenario {
  id: ScenarioId;
  label: string;
  shortLabel: string;
  volcanoCode: string;
  volcanoLabel: string;
  sourceLabel: string;
  planStatus: PlanStatus;
  planStatusNote: string;
  inventoryRevision: number;
  assessmentRevision: number;
  allocatedEstimate: number;
  allocationDelta: number | null;
  unallocatedCount: number;
  bottleneckLabel: string;
  slopeHeadline: string;
  slopeDetail: string;
  groups: LivestockGroup[];
  vehicles: Vehicle[];
  shelters: Shelter[];
  exclusions: ExclusionRule[];
}

const BASE_GROUPS: LivestockGroup[] = [
  {
    id: 1,
    group_code: "KLP-RAU-01",
    name: "Kelompok Ternak Sapi Perah Sumberjambe (Simulasi)",
    species: "sapi",
    lat: -8.052,
    lng: 113.952,
    verified_count: 45,
    is_ready: true,
    priority: 3,
    staging: null,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 2,
    group_code: "KLP-RAU-02",
    name: "Kelompok Ternak Sapi Songgon Timur (Simulasi)",
    species: "sapi",
    lat: -8.178,
    lng: 114.148,
    verified_count: 35,
    is_ready: true,
    priority: 3,
    staging: null,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 3,
    group_code: "KLP-RAU-03",
    name: "Kelompok Ternak Sapi Kalibaru Kulon (Simulasi)",
    species: "sapi",
    lat: -8.268,
    lng: 114.018,
    verified_count: 30,
    is_ready: true,
    priority: 2,
    staging: null,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 4,
    group_code: "KLP-RAU-04",
    name: "Kelompok Ternak Sapi Sempu Selatan (Simulasi)",
    species: "sapi",
    lat: -8.285,
    lng: 114.132,
    verified_count: 25,
    is_ready: true,
    priority: 1,
    staging: null,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 5,
    group_code: "KLP-RAU-05",
    name: "Kelompok Ternak Sapi Glenmore Utara (Simulasi)",
    species: "sapi",
    lat: -8.272,
    lng: 114.088,
    verified_count: 15,
    is_ready: true,
    priority: 2,
    staging: {
      status: "PENDING_REVIEW",
      staging_revision: 1,
      reported_count: 22,
      reported_is_ready: true,
      reported_notes:
        "7 ekor tambahan dari kandang atas sudah dikumpulkan di titik kumpul balai dusun; akses jalan desa dapat dilalui truk engkel.",
      reported_lat: -8.2745,
      reported_lng: 114.091,
      reported_ready_at: "2026-12-13T03:20:00Z",
      review_note: null,
    },
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 6,
    group_code: "KLP-RAU-06",
    name: "Kelompok Ternak Sapi Tlogosari (Simulasi)",
    species: "sapi",
    lat: -8.018,
    lng: 113.982,
    verified_count: 0,
    is_ready: false,
    priority: 2,
    staging: null,
    updated_at: "2026-12-13T03:30:00Z",
  },
];

const BASE_VEHICLES: Vehicle[] = [
  {
    id: 1,
    label: "Truk Engkel BPBD 01 (Simulasi)",
    compatible_species: "sapi",
    capacity_per_trip: 6,
    remaining_permitted_trips: 4,
    is_available: true,
    total_effective_capacity: 24,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 2,
    label: "Truk Engkel BPBD 02 (Simulasi)",
    compatible_species: "sapi",
    capacity_per_trip: 6,
    remaining_permitted_trips: 4,
    is_available: true,
    total_effective_capacity: 24,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 3,
    label: "Truk Dinas Peternakan 03 (Simulasi)",
    compatible_species: "sapi",
    capacity_per_trip: 8,
    remaining_permitted_trips: 4,
    is_available: true,
    total_effective_capacity: 32,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 4,
    label: "Truk Dinas Peternakan 04 (Simulasi)",
    compatible_species: "sapi",
    capacity_per_trip: 8,
    remaining_permitted_trips: 4,
    is_available: true,
    total_effective_capacity: 32,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 5,
    label: "Truk Relawan Banyuwangi 05 (Simulasi)",
    compatible_species: "sapi",
    capacity_per_trip: 6,
    remaining_permitted_trips: 4,
    is_available: true,
    total_effective_capacity: 24,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 6,
    label: "Truk Cadangan Jember 06 (Simulasi)",
    compatible_species: "sapi",
    capacity_per_trip: 6,
    remaining_permitted_trips: 3,
    is_available: false,
    total_effective_capacity: 18,
    updated_at: "2026-12-13T03:30:00Z",
  },
];

const BASE_SHELTERS: Shelter[] = [
  {
    id: 1,
    name: "Kandang Komunal Rogojampi (Simulasi)",
    compatible_species: "sapi",
    lat: -8.308,
    lng: 114.294,
    remaining_capacity: 60,
    is_verified: true,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 2,
    name: "Kandang Pengungsian Genteng (Simulasi)",
    compatible_species: "sapi",
    lat: -8.362,
    lng: 114.152,
    remaining_capacity: 50,
    is_verified: true,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 3,
    name: "Posko Ternak Kalisat Jember (Simulasi)",
    compatible_species: "sapi",
    lat: -8.128,
    lng: 113.816,
    remaining_capacity: 30,
    is_verified: true,
    updated_at: "2026-12-13T03:30:00Z",
  },
  {
    id: 4,
    name: "Lapangan Cadangan Silo Jember (Simulasi)",
    compatible_species: "sapi",
    lat: -8.215,
    lng: 113.882,
    remaining_capacity: 40,
    is_verified: false,
    updated_at: "2026-12-13T03:30:00Z",
  },
];

const BASE_EXCLUSION: ExclusionRule = {
  id: 1,
  group_id: null,
  vehicle_id: 5,
  shelter_id: 3,
  reason:
    "Jalur lintas barat via Gumitir dialihkan; Truk Relawan Banyuwangi difokuskan ke shelter wilayah timur (Rogojampi/Genteng).",
  updated_at: "2026-12-13T03:30:00Z",
};

export const SCENARIO_ORDER: ScenarioId[] = [
  "BASELINE",
  "REOPTIMIZED",
  "STALE_SHELTER",
];

export const SIMULATION_SCENARIOS: Record<ScenarioId, SimulationScenario> = {
  BASELINE: {
    id: "BASELINE",
    label: "Kondisi Awal",
    shortLabel: "Kondisi Awal",
    volcanoCode: "RAU",
    volcanoLabel: "Simulasi Pilot Gunung Raung (Banyuwangi · Jember · Bondowoso)",
    sourceLabel: "SIMULASI — bukan data resmi MAGMA",
    planStatus: "APPROVED",
    planStatusNote: "Alokasi optimal Rencana #1 (seluruh P3 & P2 terpenuhi)",
    inventoryRevision: 10,
    assessmentRevision: 1,
    allocatedEstimate: 136,
    allocationDelta: null,
    unallocatedCount: 14,
    bottleneckLabel: "14 ekor belum tertampung (armada penuh)",
    slopeHeadline:
      "Seluruh kelompok prioritas P3 & P2 teralokasi 100%, batas utama ada pada armada.",
    slopeDetail:
      "Dari 150 ekor sapi siap di 5 kelompok aktif Gunung Raung, solver CP-SAT mengalokasikan 136 ekor memakai 5 truk aktif ke 3 shelter terverifikasi. Sisa 14 ekor pada P1 Sempu Selatan dicatat transparan karena armada penuh.",
    groups: BASE_GROUPS,
    vehicles: BASE_VEHICLES,
    shelters: BASE_SHELTERS,
    exclusions: [BASE_EXCLUSION],
  },
  REOPTIMIZED: {
    id: "REOPTIMIZED",
    label: "Armada & Laporan Baru",
    shortLabel: "Armada Ditambah",
    volcanoCode: "RAU",
    volcanoLabel: "Simulasi Pilot Gunung Raung (Banyuwangi · Jember · Bondowoso)",
    sourceLabel: "SIMULASI — bukan data resmi MAGMA",
    planStatus: "APPROVED",
    planStatusNote: "Rencana #2 pasca verifikasi laporan & aktivasi cadangan",
    inventoryRevision: 13,
    assessmentRevision: 2,
    allocatedEstimate: 154,
    allocationDelta: 18,
    unallocatedCount: 3,
    bottleneckLabel: "3 ekor tersisa (naik +18 ekor)",
    slopeHeadline:
      "Laporan peternak diterima dan truk cadangan aktif — alokasi naik +18 ekor.",
    slopeDetail:
      "Setelah koordinator menerima laporan Glenmore Utara (+7 ekor → 157 siap), mengaktifkan Truk Cadangan Jember 06 (+18 ekor), dan memverifikasi Lapangan Silo (+40 ekor), Rencana #2 menyalurkan 154 dari 157 sapi siap.",
    groups: BASE_GROUPS.map((g) =>
      g.id === 5
        ? {
            ...g,
            lat: -8.2745,
            lng: 114.091,
            verified_count: 22,
            staging: g.staging
              ? {
                  ...g.staging,
                  status: "ACCEPTED",
                  review_note:
                    "Jumlah 22 ekor dan titik kumpul balai dusun diverifikasi koordinator.",
                }
              : null,
            updated_at: "2026-12-13T04:05:00Z",
          }
        : g
    ),
    vehicles: BASE_VEHICLES.map((v) =>
      v.id === 6
        ? { ...v, is_available: true, updated_at: "2026-12-13T04:05:00Z" }
        : v
    ),
    shelters: BASE_SHELTERS.map((s) =>
      s.id === 4
        ? { ...s, is_verified: true, updated_at: "2026-12-13T04:05:00Z" }
        : s
    ),
    exclusions: [BASE_EXCLUSION],
  },
  STALE_SHELTER: {
    id: "STALE_SHELTER",
    label: "Shelter Terhambat",
    shortLabel: "Shelter Terhambat",
    volcanoCode: "RAU",
    volcanoLabel: "Simulasi Pilot Gunung Raung (Banyuwangi · Jember · Bondowoso)",
    sourceLabel: "SIMULASI — bukan data resmi MAGMA",
    planStatus: "STALE",
    planStatusNote: "Rencana lama ditandai STALE dan perlu dihitung ulang",
    inventoryRevision: 11,
    assessmentRevision: 2,
    allocatedEstimate: 110,
    allocationDelta: -26,
    unallocatedCount: 40,
    bottleneckLabel: "40 ekor belum tertampung (STALE)",
    slopeHeadline:
      "Akses Posko Kalisat Jember terhambat — rencana lama otomatis ditandai STALE.",
    slopeDetail:
      "Saat kelayakan Posko Ternak Kalisat Jember (30 ekor) dicabut karena hambatan jalur, daya tampung shelter turun ke 110 ekor. Sistem melarang penggunaan rencana lama hingga petugas menyelaraskan dan mengesahkan versi baru.",
    groups: BASE_GROUPS,
    vehicles: BASE_VEHICLES,
    shelters: BASE_SHELTERS.map((s) =>
      s.id === 3
        ? { ...s, is_verified: false, updated_at: "2026-12-13T04:20:00Z" }
        : s
    ),
    exclusions: [
      BASE_EXCLUSION,
      {
        id: 2,
        group_id: null,
        vehicle_id: null,
        shelter_id: 3,
        reason:
          "Akses jalur menuju Posko Ternak Kalisat Jember terhambat; penggunaan shelter ditangguhkan sementara oleh petugas.",
        updated_at: "2026-12-13T04:20:00Z",
      },
    ],
  },
};
