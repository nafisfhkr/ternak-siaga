import type {
  ExclusionRule,
  LivestockGroup,
  PlanStatus,
  Shelter,
  Vehicle,
} from "@/lib/types";

export type ScenarioId = "NORMAL" | "STALE_SHELTER";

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
  shelterShortfall: number;
  slopeHeadline: string;
  slopeDetail: string;
  groups: LivestockGroup[];
  vehicles: Vehicle[];
  shelters: Shelter[];
  exclusions: ExclusionRule[];
}

const BASE_GROUPS: LivestockGroup[] = [
  {
    id: 10,
    group_code: "KLP-01",
    name: "Kelompok Ternak Kaliurang Utara",
    species: "sapi",
    lat: -7.5812,
    lng: 110.4486,
    verified_count: 60,
    is_ready: true,
    priority: 3,
    staging: null,
    updated_at: "2026-12-10T05:00:00Z",
  },
  {
    id: 11,
    group_code: "KLP-02",
    name: "Kelompok Ternak Turgo Lereng",
    species: "sapi",
    lat: -7.5924,
    lng: 110.4271,
    verified_count: 40,
    is_ready: true,
    priority: 3,
    staging: null,
    updated_at: "2026-12-10T05:05:00Z",
  },
  {
    id: 12,
    group_code: "KLP-03",
    name: "Kelompok Ternak Kinahrejo Bawah",
    species: "sapi",
    lat: -7.6048,
    lng: 110.4562,
    verified_count: 20,
    is_ready: true,
    priority: 2,
    staging: null,
    updated_at: "2026-12-10T05:10:00Z",
  },
];

const BASE_VEHICLES: Vehicle[] = [
  {
    id: 1,
    label: "Truk Angkut 01 · BPBD",
    compatible_species: "sapi",
    capacity_per_trip: 6,
    remaining_permitted_trips: 8,
    is_available: true,
    total_effective_capacity: 48,
    updated_at: "2026-12-10T05:00:00Z",
  },
  {
    id: 2,
    label: "Truk Angkut 02 · Koperasi Susu",
    compatible_species: "sapi",
    capacity_per_trip: 6,
    remaining_permitted_trips: 6,
    is_available: true,
    total_effective_capacity: 36,
    updated_at: "2026-12-10T05:00:00Z",
  },
  {
    id: 3,
    label: "Truk Angkut 03 · Desa Mitra",
    compatible_species: "sapi",
    capacity_per_trip: 6,
    remaining_permitted_trips: 6,
    is_available: true,
    total_effective_capacity: 36,
    updated_at: "2026-12-10T05:00:00Z",
  },
];

const BASE_SHELTERS: Shelter[] = [
  {
    id: 1,
    name: "Shelter A — Kandang Komunal Pakem",
    compatible_species: "sapi",
    lat: -7.6615,
    lng: 110.4214,
    remaining_capacity: 60,
    is_verified: true,
    updated_at: "2026-12-10T05:00:00Z",
  },
  {
    id: 2,
    name: "Shelter B — Kandang Cangkringan",
    compatible_species: "sapi",
    lat: -7.6482,
    lng: 110.4648,
    remaining_capacity: 40,
    is_verified: true,
    updated_at: "2026-12-10T05:00:00Z",
  },
];

export const SIMULATION_SCENARIOS: Record<ScenarioId, SimulationScenario> = {
  NORMAL: {
    id: "NORMAL",
    label: "Kondisi Siaga",
    shortLabel: "Kondisi Siaga",
    volcanoCode: "DEMO-MERAPI",
    volcanoLabel: "Lereng Gunung Api",
    sourceLabel: "SIMULASI — bukan data resmi MAGMA",
    planStatus: "APPROVED",
    planStatusNote: "Rencana aktif dan seluruh kapasitas terverifikasi",
    inventoryRevision: 4,
    assessmentRevision: 2,
    allocatedEstimate: 100,
    allocationDelta: null,
    shelterShortfall: 20,
    slopeHeadline: "Armada mencukupi, batas utama ada pada kapasitas kandang.",
    slopeDetail:
      "Dari 120 ekor sapi yang siap dievakuasi, 100 ekor dapat tertampung di dua shelter aktif dan 20 ekor dicatat sebagai kekurangan kapasitas.",
    groups: BASE_GROUPS,
    vehicles: BASE_VEHICLES,
    shelters: BASE_SHELTERS,
    exclusions: [],
  },
  STALE_SHELTER: {
    id: "STALE_SHELTER",
    label: "Shelter Terhambat",
    shortLabel: "Shelter Terhambat",
    volcanoCode: "DEMO-MERAPI",
    volcanoLabel: "Lereng Gunung Api",
    sourceLabel: "SIMULASI — bukan data resmi MAGMA",
    planStatus: "STALE",
    planStatusNote: "Rencana lama perlu ditinjau dan dihitung ulang",
    inventoryRevision: 5,
    assessmentRevision: 3,
    allocatedEstimate: 60,
    allocationDelta: -40,
    shelterShortfall: 60,
    slopeHeadline: "Akses Shelter B ditutup, rencana lama ditandai tidak berlaku.",
    slopeDetail:
      "Saat kelayakan Shelter B dicabut karena hambatan jalur lereng, kapasitas efektif turun menjadi 60 ekor dan petugas perlu memverifikasi ulang alokasi.",
    groups: BASE_GROUPS,
    vehicles: BASE_VEHICLES,
    shelters: [
      BASE_SHELTERS[0],
      {
        ...BASE_SHELTERS[1],
        is_verified: false,
        updated_at: "2026-12-10T06:15:00Z",
      },
    ],
    exclusions: [
      {
        id: 101,
        group_id: null,
        vehicle_id: null,
        shelter_id: 2,
        reason:
          "Akses jalur lereng menuju Shelter B terhambat; penggunaan shelter ditangguhkan sementara oleh petugas.",
        updated_at: "2026-12-10T06:15:00Z",
      },
    ],
  },
};
