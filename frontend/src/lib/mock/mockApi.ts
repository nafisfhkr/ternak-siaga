import type {
  AcceptStagingRequest,
  Allocation,
  ApprovePlanResponse,
  ConfirmAssessmentRequest,
  EvaluateResponse,
  ExclusionCreate,
  ExclusionRule,
  GroupCreate,
  GroupPatch,
  HealthResponse,
  ListResponse,
  LivestockGroup,
  LocationRefreshRequest,
  LocationRefreshResponse,
  LoginRequest,
  LoginResponse,
  MagmaRefreshResponse,
  MagmaSnapshot,
  PeternakAuthRequest,
  PeternakAuthResponse,
  PeternakConfirmRequest,
  PeternakConfirmResponse,
  PeternakStatusResponse,
  Plan,
  PlanDiff,
  PlanListItem,
  PlanStatus,
  PlanningAssessment,
  PlanningAssessmentDetail,
  RejectStagingRequest,
  ReviewDecision,
  ReviewItem,
  Shelter,
  ShelterCreate,
  ShelterPatch,
  SolveRequest,
  StaffUser,
  Unallocated,
  Vehicle,
  VehicleCreate,
  VehiclePatch,
  VolcanoesResponse,
} from "@/lib/types";
import {
  MOCK_ASSESSMENT,
  MOCK_EVALUATE_RESPONSE,
  MOCK_EXCLUSIONS,
  MOCK_GROUPS,
  MOCK_HEALTH,
  MOCK_MAGMA_SNAPSHOT,
  MOCK_PLAN_DRAFT,
  MOCK_SHELTERS,
  MOCK_UNKNOWN_LOCATION_GROUP_10,
  MOCK_VEHICLES,
  MOCK_VOLCANOES,
} from "./contractFixtures";

export class MockApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;
  readonly retryAfterSec?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, unknown> = {},
    retryAfterSec?: number
  ) {
    super(message);
    this.name = "MockApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSec = retryAfterSec;
  }
}

interface MockAssessmentRecord {
  summary: PlanningAssessment;
  decisions: ReviewDecision[];
}

interface MockStore {
  snapshot: MagmaSnapshot;
  snapshots: MagmaSnapshot[];
  groups: LivestockGroup[];
  vehicles: Vehicle[];
  shelters: Shelter[];
  exclusions: ExclusionRule[];
  inventoryRevision: number;
  assessmentRevision: number;
  dirtyItemKeys: Set<string>;
  assessments: Map<number, MockAssessmentRecord>;
  currentAssessmentId: number | null;
  plans: Plan[];
  nextId: number;
  lastRefreshMs: number;
  currentStaff: StaffUser;
  currentPeternakGroupId: number;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function nowIso(): string {
  return new Date().toISOString();
}

function createInitialStore(): MockStore {
  const initialAssessment = clone(MOCK_ASSESSMENT);
  const initialDecisions: ReviewDecision[] = MOCK_EVALUATE_RESPONSE.review_items.map(
    (item) =>
      item.previous_decision ?? {
        item_key: item.item_key,
        action: "INCLUDE",
        priority: item.entity_type === "GROUP" ? 3 : null,
        reason: "Verifikasi awal skenario simulasi.",
        evidence_refs: ["snapshot:4"],
        valid_until: "2026-12-10T14:00:00Z",
      }
  );
  const assessments = new Map<number, MockAssessmentRecord>();
  assessments.set(initialAssessment.id, {
    summary: initialAssessment,
    decisions: initialDecisions,
  });

  return {
    snapshot: clone(MOCK_MAGMA_SNAPSHOT),
    snapshots: [clone(MOCK_MAGMA_SNAPSHOT)],
    groups: clone(MOCK_GROUPS),
    vehicles: clone(MOCK_VEHICLES),
    shelters: clone(MOCK_SHELTERS),
    exclusions: clone(MOCK_EXCLUSIONS),
    inventoryRevision: 12,
    assessmentRevision: 2,
    dirtyItemKeys: new Set(["GROUP:10"]),
    assessments,
    currentAssessmentId: null,
    plans: [clone(MOCK_PLAN_DRAFT)],
    nextId: 100,
    lastRefreshMs: 0,
    currentStaff: { id: 1, username: "koordinator_merapi", role: "coordinator" },
    currentPeternakGroupId: 10,
  };
}

let store: MockStore = createInitialStore();

export function resetMockStore(): void {
  store = createInitialStore();
}

function markPlansStale(reason: string): number[] {
  const invalidated: number[] = [];
  for (const plan of store.plans) {
    if (plan.status === "DRAFT" || plan.status === "APPROVED") {
      plan.status = "STALE";
      plan.stale_reasons = [...plan.stale_reasons, reason];
      invalidated.push(plan.id);
    }
  }
  if (store.currentAssessmentId !== null) {
    const rec = store.assessments.get(store.currentAssessmentId);
    if (rec && rec.summary.status === "VERIFIED") {
      rec.summary.status = "STALE";
    }
  }
  return invalidated;
}

function bumpInventoryRevision(reason: string, itemKey?: string): void {
  store.inventoryRevision += 1;
  if (itemKey) store.dirtyItemKeys.add(itemKey);
  markPlansStale(reason);
}

function decodeMockRoleFromToken(token?: string): StaffUser {
  if (token?.includes("operator")) {
    return { id: 2, username: "operator_merapi", role: "operator" };
  }
  if (token?.includes("coordinator")) {
    return { id: 1, username: "koordinator_merapi", role: "coordinator" };
  }
  return store.currentStaff;
}

function paginate<T>(items: T[], limit = 100, offset = 0): ListResponse<T> {
  return {
    items: clone(items.slice(offset, offset + limit)),
    total: items.length,
  };
}

function ruleMatches(
  rule: ExclusionRule,
  groupId: number,
  vehicleId: number,
  shelterId: number
): boolean {
  return (
    (rule.group_id === null || rule.group_id === groupId) &&
    (rule.vehicle_id === null || rule.vehicle_id === vehicleId) &&
    (rule.shelter_id === null || rule.shelter_id === shelterId)
  );
}

function buildPlanDiff(
  parentPlan: Plan,
  nextPlan: Plan,
  nextAssessment: MockAssessmentRecord,
  parentAssessment: MockAssessmentRecord | undefined
): PlanDiff {
  const prevByGroup = new Map<number, { name: string; count: number }>();
  for (const a of parentPlan.allocations) {
    const cur = prevByGroup.get(a.group_id) ?? { name: a.group_name, count: 0 };
    cur.count += a.count;
    prevByGroup.set(a.group_id, cur);
  }
  for (const u of parentPlan.unallocated) {
    if (!prevByGroup.has(u.group_id)) {
      prevByGroup.set(u.group_id, { name: u.group_name, count: u.allocated_count });
    }
  }

  const nextByGroup = new Map<number, { name: string; count: number }>();
  for (const a of nextPlan.allocations) {
    const cur = nextByGroup.get(a.group_id) ?? { name: a.group_name, count: 0 };
    cur.count += a.count;
    nextByGroup.set(a.group_id, cur);
  }
  for (const u of nextPlan.unallocated) {
    if (!nextByGroup.has(u.group_id)) {
      nextByGroup.set(u.group_id, { name: u.group_name, count: u.allocated_count });
    }
  }

  const allIds = new Set([...prevByGroup.keys(), ...nextByGroup.keys()]);
  const group_changes: PlanDiff["group_changes"] = [];
  for (const gid of [...allIds].sort((a, b) => a - b)) {
    const prev = prevByGroup.get(gid);
    const next = nextByGroup.get(gid);
    const prevCount = prev?.count ?? 0;
    const nextCount = next?.count ?? 0;
    const delta = nextCount - prevCount;
    if (delta === 0 && prev && next) continue;
    const change_type = !prev
      ? "ADDED"
      : !next
        ? "REMOVED"
        : delta > 0
          ? "IMPROVED"
          : delta < 0
            ? "REDUCED"
            : "UNCHANGED";
    group_changes.push({
      group_id: gid,
      group_name: next?.name ?? prev?.name ?? `Kelompok #${gid}`,
      prev_allocated: prevCount,
      next_allocated: nextCount,
      delta,
      change_type,
    });
  }

  const constraint_changes: PlanDiff["constraint_changes"] = [];
  if (parentAssessment) {
    const prevDecisions = new Map(
      parentAssessment.decisions.map((d) => [d.item_key, d])
    );
    for (const d of nextAssessment.decisions) {
      const prev = prevDecisions.get(d.item_key);
      if (!prev || prev.action !== d.action || prev.priority !== d.priority) {
        constraint_changes.push({
          item_key: d.item_key,
          previous: prev
            ? `${prev.action}${prev.priority ? ` (P${prev.priority})` : ""}`
            : null,
          current: `${d.action}${d.priority ? ` (P${d.priority})` : ""}`,
          reason: d.reason,
        });
      }
    }
  }

  return {
    parent_plan_id: parentPlan.id,
    summary_delta: {
      total_allocated_delta:
        nextPlan.summary.total_allocated - parentPlan.summary.total_allocated,
      total_unallocated_ready_delta:
        nextPlan.summary.total_unallocated_ready -
        parentPlan.summary.total_unallocated_ready,
      shelter_shortfall_delta:
        nextPlan.summary.shelter_shortfall - parentPlan.summary.shelter_shortfall,
    },
    group_changes,
    constraint_changes,
  };
}

export const mockApi = {
  async getHealth(): Promise<HealthResponse> {
    return clone({ ...MOCK_HEALTH, timestamp: nowIso() });
  },

  async loginStaff(body: LoginRequest): Promise<LoginResponse> {
    if (!body.username.trim() || !body.password) {
      throw new MockApiError(401, "INVALID_CREDENTIALS", "Username atau password tidak valid.");
    }
    const role = body.username.toLowerCase().includes("operator")
      ? "operator"
      : "coordinator";
    const user: StaffUser = {
      id: role === "coordinator" ? 1 : 2,
      username: body.username.trim(),
      role,
    };
    store.currentStaff = user;
    return {
      access_token: `mock-staff-${role}-jwt`,
      token_type: "bearer",
      expires_in_sec: 28800,
      user,
    };
  },

  async getStaffMe(token?: string): Promise<StaffUser> {
    return clone(decodeMockRoleFromToken(token));
  },

  async getVolcanoes(): Promise<VolcanoesResponse> {
    return clone(MOCK_VOLCANOES);
  },

  async getLatestMagma(): Promise<MagmaSnapshot> {
    return clone(store.snapshot);
  },

  async refreshMagma(): Promise<MagmaRefreshResponse> {
    const now = Date.now();
    if (store.lastRefreshMs > 0 && now - store.lastRefreshMs < 15000) {
      throw new MockApiError(
        429,
        "MAGMA_REFRESH_COOLDOWN",
        "Refresh MAGMA terlalu cepat. Tunggu jeda cooldown simulasi.",
        {},
        15
      );
    }
    store.lastRefreshMs = now;
    store.snapshot = {
      ...store.snapshot,
      source: {
        ...store.snapshot.source,
        fetched_at: nowIso(),
        last_checked_at: nowIso(),
      },
    };
    return {
      snapshot: clone(store.snapshot),
      content_changed: false,
      invalidated_plan_ids: [],
    };
  },

  async getMagmaSnapshots(limit = 10, offset = 0): Promise<ListResponse<MagmaSnapshot>> {
    return paginate(store.snapshots, limit, offset);
  },

  async refreshLocationAssessments(
    body: LocationRefreshRequest
  ): Promise<LocationRefreshResponse> {
    const items = body.entities.map((e) => ({
      ...MOCK_UNKNOWN_LOCATION_GROUP_10,
      entity_type: e.entity_type,
      entity_id: e.entity_id,
    }));
    return { items, total: items.length, invalidated_plan_ids: [] };
  },

  async listGroups(limit = 100, offset = 0): Promise<ListResponse<LivestockGroup>> {
    return paginate(store.groups, limit, offset);
  },

  async getGroup(id: number): Promise<LivestockGroup> {
    const found = store.groups.find((g) => g.id === id);
    if (!found) throw new MockApiError(404, "NOT_FOUND", "Kelompok ternak tidak ditemukan.");
    return clone(found);
  },

  async createGroup(body: GroupCreate): Promise<LivestockGroup> {
    if (store.groups.some((g) => g.group_code === body.group_code)) {
      throw new MockApiError(409, "CONFLICT", "Kode kelompok sudah digunakan.");
    }
    const created: LivestockGroup = {
      id: ++store.nextId,
      group_code: body.group_code,
      name: body.name,
      species: body.species ?? "sapi",
      lat: body.lat,
      lng: body.lng,
      verified_count: body.verified_count,
      is_ready: body.is_ready,
      priority: body.priority,
      staging: MOCK_HEALTH.features.peternak_portal
        ? {
            status: "NONE",
            staging_revision: 0,
            reported_count: null,
            reported_is_ready: null,
            reported_notes: null,
            reported_lat: null,
            reported_lng: null,
            reported_ready_at: null,
            review_note: null,
          }
        : null,
      updated_at: nowIso(),
    };
    store.groups.push(created);
    bumpInventoryRevision(
      `INVENTORY_UPDATED: Kelompok ${created.name} ditambahkan`,
      `GROUP:${created.id}`
    );
    return clone(created);
  },

  async patchGroup(id: number, body: GroupPatch): Promise<LivestockGroup> {
    const idx = store.groups.findIndex((g) => g.id === id);
    if (idx === -1) throw new MockApiError(404, "NOT_FOUND", "Kelompok ternak tidak ditemukan.");
    const current = store.groups[idx];
    if (current.updated_at !== body.expected_updated_at) {
      throw new MockApiError(409, "REVISION_CONFLICT", "Data kelompok telah berubah. Muat ulang terlebih dahulu.", {
        inventory_revision: store.inventoryRevision,
      });
    }
    const updated: LivestockGroup = {
      ...current,
      name: body.name ?? current.name,
      lat: body.lat ?? current.lat,
      lng: body.lng ?? current.lng,
      verified_count: body.verified_count ?? current.verified_count,
      is_ready: body.is_ready ?? current.is_ready,
      priority: body.priority ?? current.priority,
      updated_at: nowIso(),
    };
    store.groups[idx] = updated;
    bumpInventoryRevision(
      `INVENTORY_UPDATED: Kelompok ${updated.name} diperbarui`,
      `GROUP:${updated.id}`
    );
    return clone(updated);
  },

  async deleteGroup(id: number, expectedUpdatedAt: string): Promise<void> {
    const idx = store.groups.findIndex((g) => g.id === id);
    if (idx === -1) throw new MockApiError(404, "NOT_FOUND", "Kelompok ternak tidak ditemukan.");
    if (store.groups[idx].updated_at !== expectedUpdatedAt) {
      throw new MockApiError(409, "REVISION_CONFLICT", "Data kelompok telah berubah. Muat ulang terlebih dahulu.");
    }
    const removed = store.groups.splice(idx, 1)[0];
    store.exclusions = store.exclusions.filter((e) => e.group_id !== id);
    bumpInventoryRevision(`INVENTORY_UPDATED: Kelompok ${removed.name} dihapus`);
  },

  async acceptGroupStaging(
    id: number,
    body: AcceptStagingRequest
  ): Promise<LivestockGroup> {
    const idx = store.groups.findIndex((g) => g.id === id);
    if (idx === -1) throw new MockApiError(404, "NOT_FOUND", "Kelompok ternak tidak ditemukan.");
    const g = store.groups[idx];
    if (!g.staging || g.staging.status !== "PENDING_REVIEW") {
      throw new MockApiError(409, "STAGING_CONFLICT", "Tidak ada laporan staging menunggu review.");
    }
    if (g.staging.staging_revision !== body.expected_staging_revision) {
      throw new MockApiError(409, "STAGING_CONFLICT", "Revisi staging telah berubah. Muat ulang data.");
    }
    const updated: LivestockGroup = {
      ...g,
      verified_count: g.staging.reported_count ?? g.verified_count,
      is_ready: g.staging.reported_is_ready ?? g.is_ready,
      lat: g.staging.reported_lat ?? g.lat,
      lng: g.staging.reported_lng ?? g.lng,
      staging: {
        ...g.staging,
        status: "ACCEPTED",
        staging_revision: g.staging.staging_revision + 1,
        review_note: body.review_note ?? "Diterima petugas",
      },
      updated_at: nowIso(),
    };
    store.groups[idx] = updated;
    bumpInventoryRevision(
      `INVENTORY_UPDATED: Staging ${updated.name} diterima`,
      `GROUP:${updated.id}`
    );
    return clone(updated);
  },

  async rejectGroupStaging(
    id: number,
    body: RejectStagingRequest
  ): Promise<LivestockGroup> {
    const idx = store.groups.findIndex((g) => g.id === id);
    if (idx === -1) throw new MockApiError(404, "NOT_FOUND", "Kelompok ternak tidak ditemukan.");
    const g = store.groups[idx];
    if (!g.staging || g.staging.status !== "PENDING_REVIEW") {
      throw new MockApiError(409, "STAGING_CONFLICT", "Tidak ada laporan staging menunggu review.");
    }
    if (g.staging.staging_revision !== body.expected_staging_revision) {
      throw new MockApiError(409, "STAGING_CONFLICT", "Revisi staging telah berubah. Muat ulang data.");
    }
    const updated: LivestockGroup = {
      ...g,
      staging: {
        ...g.staging,
        status: "REJECTED",
        staging_revision: g.staging.staging_revision + 1,
        review_note: body.review_note,
      },
      updated_at: nowIso(),
    };
    store.groups[idx] = updated;
    return clone(updated);
  },

  async listVehicles(limit = 100, offset = 0): Promise<ListResponse<Vehicle>> {
    return paginate(store.vehicles, limit, offset);
  },

  async createVehicle(body: VehicleCreate): Promise<Vehicle> {
    const created: Vehicle = {
      id: ++store.nextId,
      label: body.label,
      compatible_species: body.compatible_species ?? "sapi",
      capacity_per_trip: body.capacity_per_trip,
      remaining_permitted_trips: body.remaining_permitted_trips,
      is_available: body.is_available,
      total_effective_capacity: body.capacity_per_trip * body.remaining_permitted_trips,
      updated_at: nowIso(),
    };
    store.vehicles.push(created);
    bumpInventoryRevision(
      `INVENTORY_UPDATED: Armada ${created.label} ditambahkan`,
      `VEHICLE:${created.id}`
    );
    return clone(created);
  },

  async patchVehicle(id: number, body: VehiclePatch): Promise<Vehicle> {
    const idx = store.vehicles.findIndex((v) => v.id === id);
    if (idx === -1) throw new MockApiError(404, "NOT_FOUND", "Armada tidak ditemukan.");
    const cur = store.vehicles[idx];
    if (cur.updated_at !== body.expected_updated_at) {
      throw new MockApiError(409, "REVISION_CONFLICT", "Data armada telah berubah. Muat ulang.");
    }
    const cap = body.capacity_per_trip ?? cur.capacity_per_trip;
    const trips = body.remaining_permitted_trips ?? cur.remaining_permitted_trips;
    const updated: Vehicle = {
      ...cur,
      label: body.label ?? cur.label,
      compatible_species: body.compatible_species ?? cur.compatible_species,
      capacity_per_trip: cap,
      remaining_permitted_trips: trips,
      is_available: body.is_available ?? cur.is_available,
      total_effective_capacity: cap * trips,
      updated_at: nowIso(),
    };
    store.vehicles[idx] = updated;
    bumpInventoryRevision(
      `INVENTORY_UPDATED: Armada ${updated.label} diperbarui`,
      `VEHICLE:${updated.id}`
    );
    return clone(updated);
  },

  async deleteVehicle(id: number, expectedUpdatedAt: string): Promise<void> {
    const idx = store.vehicles.findIndex((v) => v.id === id);
    if (idx === -1) throw new MockApiError(404, "NOT_FOUND", "Armada tidak ditemukan.");
    if (store.vehicles[idx].updated_at !== expectedUpdatedAt) {
      throw new MockApiError(409, "REVISION_CONFLICT", "Data armada telah berubah. Muat ulang.");
    }
    const removed = store.vehicles.splice(idx, 1)[0];
    store.exclusions = store.exclusions.filter((e) => e.vehicle_id !== id);
    bumpInventoryRevision(`INVENTORY_UPDATED: Armada ${removed.label} dihapus`);
  },

  async listShelters(limit = 100, offset = 0): Promise<ListResponse<Shelter>> {
    return paginate(store.shelters, limit, offset);
  },

  async createShelter(body: ShelterCreate): Promise<Shelter> {
    const created: Shelter = {
      id: ++store.nextId,
      name: body.name,
      compatible_species: body.compatible_species ?? "sapi",
      lat: body.lat,
      lng: body.lng,
      remaining_capacity: body.remaining_capacity,
      is_verified: body.is_verified,
      updated_at: nowIso(),
    };
    store.shelters.push(created);
    bumpInventoryRevision(
      `INVENTORY_UPDATED: Shelter ${created.name} ditambahkan`,
      `SHELTER:${created.id}`
    );
    return clone(created);
  },

  async patchShelter(id: number, body: ShelterPatch): Promise<Shelter> {
    const idx = store.shelters.findIndex((s) => s.id === id);
    if (idx === -1) throw new MockApiError(404, "NOT_FOUND", "Shelter tidak ditemukan.");
    const cur = store.shelters[idx];
    if (cur.updated_at !== body.expected_updated_at) {
      throw new MockApiError(409, "REVISION_CONFLICT", "Data shelter telah berubah. Muat ulang.");
    }
    const updated: Shelter = {
      ...cur,
      name: body.name ?? cur.name,
      compatible_species: body.compatible_species ?? cur.compatible_species,
      lat: body.lat ?? cur.lat,
      lng: body.lng ?? cur.lng,
      remaining_capacity: body.remaining_capacity ?? cur.remaining_capacity,
      is_verified: body.is_verified ?? cur.is_verified,
      updated_at: nowIso(),
    };
    store.shelters[idx] = updated;
    bumpInventoryRevision(
      `INVENTORY_UPDATED: Shelter ${updated.name} diperbarui`,
      `SHELTER:${updated.id}`
    );
    return clone(updated);
  },

  async deleteShelter(id: number, expectedUpdatedAt: string): Promise<void> {
    const idx = store.shelters.findIndex((s) => s.id === id);
    if (idx === -1) throw new MockApiError(404, "NOT_FOUND", "Shelter tidak ditemukan.");
    if (store.shelters[idx].updated_at !== expectedUpdatedAt) {
      throw new MockApiError(409, "REVISION_CONFLICT", "Data shelter telah berubah. Muat ulang.");
    }
    const removed = store.shelters.splice(idx, 1)[0];
    store.exclusions = store.exclusions.filter((e) => e.shelter_id !== id);
    bumpInventoryRevision(`INVENTORY_UPDATED: Shelter ${removed.name} dihapus`);
  },

  async listExclusions(limit = 100, offset = 0): Promise<ListResponse<ExclusionRule>> {
    return paginate(store.exclusions, limit, offset);
  },

  async createExclusion(body: ExclusionCreate): Promise<ExclusionRule> {
    if (body.group_id === null && body.vehicle_id === null && body.shelter_id === null) {
      throw new MockApiError(
        400,
        "VALIDATION_ERROR",
        "Minimal satu dimensi (group_id, vehicle_id, atau shelter_id) harus diisi."
      );
    }
    const created: ExclusionRule = {
      id: ++store.nextId,
      group_id: body.group_id,
      vehicle_id: body.vehicle_id,
      shelter_id: body.shelter_id,
      reason: body.reason,
      updated_at: nowIso(),
    };
    store.exclusions.push(created);
    bumpInventoryRevision("INVENTORY_UPDATED: Aturan pengecualian ditambahkan", "EXCLUSIONS");
    return clone(created);
  },

  async deleteExclusion(id: number, expectedUpdatedAt: string): Promise<void> {
    const idx = store.exclusions.findIndex((e) => e.id === id);
    if (idx === -1) throw new MockApiError(404, "NOT_FOUND", "Aturan pengecualian tidak ditemukan.");
    if (store.exclusions[idx].updated_at !== expectedUpdatedAt) {
      throw new MockApiError(409, "REVISION_CONFLICT", "Aturan telah berubah. Muat ulang.");
    }
    store.exclusions.splice(idx, 1);
    bumpInventoryRevision("INVENTORY_UPDATED: Aturan pengecualian dihapus", "EXCLUSIONS");
  },

  async evaluatePlan(): Promise<EvaluateResponse> {
    const baseReviewMap = new Map<string, ReviewItem>(
      MOCK_EVALUATE_RESPONSE.review_items.map((r) => [r.item_key, clone(r)])
    );
    const items: ReviewItem[] = [];

    for (const g of store.groups) {
      const key = `GROUP:${g.id}`;
      const existing = baseReviewMap.get(key);
      const dirty = store.dirtyItemKeys.has(key);
      items.push(
        existing && !dirty
          ? existing
          : {
              item_key: key,
              entity_type: "GROUP",
              entity_id: g.id,
              status: dirty || !existing ? "NEEDS_REVIEW" : "REUSABLE",
              reason_codes: dirty ? ["INVENTORY_CHANGED"] : ["FIRST_REVIEW"],
              previous_decision_ref: existing?.previous_decision_ref ?? null,
              previous_decision: existing?.previous_decision ?? null,
            }
      );
    }

    for (const v of store.vehicles) {
      const key = `VEHICLE:${v.id}`;
      const existing = baseReviewMap.get(key);
      const dirty = store.dirtyItemKeys.has(key);
      items.push(
        existing && !dirty
          ? existing
          : {
              item_key: key,
              entity_type: "VEHICLE",
              entity_id: v.id,
              status: dirty || !existing ? "NEEDS_REVIEW" : "REUSABLE",
              reason_codes: dirty ? ["INVENTORY_CHANGED"] : ["FIRST_REVIEW"],
              previous_decision_ref: existing?.previous_decision_ref ?? null,
              previous_decision: existing?.previous_decision ?? null,
            }
      );
    }

    for (const s of store.shelters) {
      const key = `SHELTER:${s.id}`;
      const existing = baseReviewMap.get(key);
      const dirty = store.dirtyItemKeys.has(key);
      items.push(
        existing && !dirty
          ? existing
          : {
              item_key: key,
              entity_type: "SHELTER",
              entity_id: s.id,
              status: dirty || !existing ? "NEEDS_REVIEW" : "REUSABLE",
              reason_codes: dirty ? ["INVENTORY_CHANGED"] : ["FIRST_REVIEW"],
              previous_decision_ref: existing?.previous_decision_ref ?? null,
              previous_decision: existing?.previous_decision ?? null,
            }
      );
    }

    for (const fixedKey of ["EXCLUSIONS", "DIRECTIVE"] as const) {
      const existing = baseReviewMap.get(fixedKey)!;
      const dirty = store.dirtyItemKeys.has(fixedKey);
      items.push(
        !dirty
          ? existing
          : {
              ...existing,
              status: "NEEDS_REVIEW",
              reason_codes: [
                fixedKey === "EXCLUSIONS" ? "EXCLUSION_CHANGED" : "DIRECTIVE_CHANGED",
              ],
            }
      );
    }

    const needsReviewCount = items.filter((i) => i.status === "NEEDS_REVIEW").length;

    return clone({
      ...MOCK_EVALUATE_RESPONSE,
      snapshot: store.snapshot,
      snapshot_id: store.snapshot.id,
      fingerprint: {
        snapshot_content_hash: store.snapshot.content_hash,
        inventory_revision: store.inventoryRevision,
        assessment_revision: store.assessmentRevision,
      },
      inventory: {
        groups: store.groups,
        vehicles: store.vehicles,
        shelters: store.shelters,
        exclusions: store.exclusions,
      },
      review_items: items,
      review_summary: {
        needs_review: needsReviewCount,
        reusable: items.length - needsReviewCount,
      },
    });
  },

  async confirmAssessment(
    body: ConfirmAssessmentRequest
  ): Promise<PlanningAssessment> {
    if (!body.directive_confirmed) {
      throw new MockApiError(
        400,
        "DIRECTIVE_NOT_CONFIRMED",
        "Konfirmasi arahan operasional wajib dicentang sebelum menyimpan verifikasi."
      );
    }
    if (
      body.expected_fingerprint.inventory_revision !== store.inventoryRevision ||
      body.expected_fingerprint.assessment_revision !== store.assessmentRevision ||
      body.expected_fingerprint.snapshot_content_hash !== store.snapshot.content_hash
    ) {
      throw new MockApiError(
        409,
        "REVISION_CONFLICT",
        "Data inventaris atau bukti telah berubah. Muat ulang pratinjau sebelum verifikasi.",
        {
          inventory_revision: store.inventoryRevision,
          assessment_revision: store.assessmentRevision,
        }
      );
    }

    const preview = await this.evaluatePlan();
    const previewByKey = new Map(preview.review_items.map((r) => [r.item_key, r]));
    const decisionByKey = new Map<string, ReviewDecision>();

    for (const d of body.decisions) {
      decisionByKey.set(d.item_key, d);
    }
    for (const ref of body.reuse_decision_refs) {
      const parts = ref.split(":");
      const itemKey = parts.slice(2).join(":");
      const item = previewByKey.get(itemKey);
      if (!item || item.status !== "REUSABLE" || !item.previous_decision) {
        throw new MockApiError(
          409,
          "REVISION_CONFLICT",
          `Referensi keputusan ${ref} tidak lagi berlaku dan perlu ditinjau ulang.`
        );
      }
      if (!decisionByKey.has(itemKey)) {
        decisionByKey.set(itemKey, item.previous_decision);
      }
    }

    for (const item of preview.review_items) {
      if (!decisionByKey.has(item.item_key)) {
        throw new MockApiError(
          400,
          "ASSESSMENT_INCOMPLETE",
          `Item ${item.item_key} belum memiliki keputusan verifikasi.`
        );
      }
    }

    const allDecisions = [...decisionByKey.values()];
    const eligible_group_ids: number[] = [];
    const eligible_vehicle_ids: number[] = [];
    const eligible_shelter_ids: number[] = [];
    const verified_priorities: PlanningAssessment["verified_priorities"] = [];
    const exclusion_reasons: PlanningAssessment["exclusion_reasons"] = [];

    for (const d of allDecisions) {
      if (d.item_key.startsWith("GROUP:")) {
        const gid = Number(d.item_key.split(":")[1]);
        if (d.action === "INCLUDE") {
          eligible_group_ids.push(gid);
          verified_priorities.push({ group_id: gid, priority: d.priority ?? 2 });
        } else {
          exclusion_reasons.push({ item_key: d.item_key, reason: d.reason });
        }
      } else if (d.item_key.startsWith("VEHICLE:")) {
        const vid = Number(d.item_key.split(":")[1]);
        if (d.action === "INCLUDE") eligible_vehicle_ids.push(vid);
        else exclusion_reasons.push({ item_key: d.item_key, reason: d.reason });
      } else if (d.item_key.startsWith("SHELTER:")) {
        const sid = Number(d.item_key.split(":")[1]);
        if (d.action === "INCLUDE") eligible_shelter_ids.push(sid);
        else exclusion_reasons.push({ item_key: d.item_key, reason: d.reason });
      }
    }

    store.assessmentRevision += 1;
    store.dirtyItemKeys.clear();
    const invalidated_plan_ids = markPlansStale(
      "ASSESSMENT_CHANGED: Assessment baru diverifikasi"
    );

    const newId = ++store.nextId;
    const assessment: PlanningAssessment = {
      id: newId,
      volcano_code: store.snapshot.volcano_code,
      snapshot_id: body.snapshot_id,
      fingerprint: {
        snapshot_content_hash: store.snapshot.content_hash,
        inventory_revision: store.inventoryRevision,
        assessment_revision: store.assessmentRevision,
      },
      source_modes: {
        magma_source_mode: store.snapshot.source.magma_source_mode,
        inventory_source_mode: store.snapshot.inventory_source_mode,
        plan_mode: store.snapshot.plan_mode,
      },
      status: "VERIFIED",
      eligible_group_ids,
      eligible_vehicle_ids,
      eligible_shelter_ids,
      verified_priorities,
      verified_constraints: {
        exclusion_rule_ids: store.exclusions.map((e) => e.id),
        directive_confirmed: true,
      },
      location_evidence_refs: [],
      exclusion_reasons,
      reviewed_items: body.decisions.map((d) => d.item_key),
      reused_decision_refs: body.reuse_decision_refs,
      directive_note: body.directive_note,
      confirmed_by: store.currentStaff.id,
      confirmed_at: nowIso(),
      valid_until: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
      invalidated_plan_ids,
    };

    store.assessments.set(newId, { summary: assessment, decisions: allDecisions });
    store.currentAssessmentId = newId;
    return clone(assessment);
  },

  async getAssessment(id: number): Promise<PlanningAssessmentDetail> {
    const rec = store.assessments.get(id);
    if (!rec) throw new MockApiError(404, "NOT_FOUND", "Assessment tidak ditemukan.");
    return clone({
      ...rec.summary,
      decisions: rec.decisions,
      snapshot: store.snapshot,
      stale_reasons: rec.summary.status === "STALE" ? ["ASSESSMENT_SUPERSEDED"] : [],
    });
  },

  async solvePlan(body: SolveRequest): Promise<Plan> {
    const rec = store.assessments.get(body.assessment_id);
    if (!rec) throw new MockApiError(404, "NOT_FOUND", "Assessment tidak ditemukan.");
    if (rec.summary.status !== "VERIFIED") {
      throw new MockApiError(
        409,
        "ASSESSMENT_STALE",
        "Assessment tidak lagi berlaku. Lakukan verifikasi ulang terlebih dahulu."
      );
    }

    const assessment = rec.summary;
    const priorityMap = new Map(
      assessment.verified_priorities.map((p) => [p.group_id, p.priority])
    );

    const eligibleGroups = new Set(assessment.eligible_group_ids);
    const eligibleVehicles = new Set(assessment.eligible_vehicle_ids);
    const eligibleShelters = new Set(assessment.eligible_shelter_ids);

    const activeVehicles = store.vehicles
      .filter((v) => v.is_available && eligibleVehicles.has(v.id))
      .map((v) => ({ ...v, rem: v.total_effective_capacity }));
    const activeShelters = store.shelters
      .filter((s) => s.is_verified && eligibleShelters.has(s.id))
      .map((s) => ({ ...s, rem: s.remaining_capacity }));

    const sortedGroups = [...store.groups].sort((a, b) => {
      const pa = priorityMap.get(a.id) ?? a.priority;
      const pb = priorityMap.get(b.id) ?? b.priority;
      if (pb !== pa) return pb - pa;
      return a.id - b.id;
    });

    const allocations: Allocation[] = [];
    const unallocated: Unallocated[] = [];

    let totalReadyEligible = 0;
    let totalReadyExcluded = 0;
    let totalNotReady = 0;

    for (const g of sortedGroups) {
      const isEligible = eligibleGroups.has(g.id);
      const priority = isEligible ? (priorityMap.get(g.id) ?? g.priority) : null;

      if (!g.is_ready) {
        totalNotReady += g.verified_count;
        if (g.verified_count > 0) {
          unallocated.push({
            group_id: g.id,
            group_name: g.name,
            priority,
            verified_count: g.verified_count,
            allocated_count: 0,
            unallocated_count: g.verified_count,
            is_ready: false,
            is_eligible: isEligible,
            reasons: [
              {
                code: "GROUP_NOT_READY",
                message: "Kelompok ditandai belum siap evakuasi.",
              },
            ],
          });
        }
        continue;
      }

      if (!isEligible) {
        totalReadyExcluded += g.verified_count;
        if (g.verified_count > 0) {
          unallocated.push({
            group_id: g.id,
            group_name: g.name,
            priority: null,
            verified_count: g.verified_count,
            allocated_count: 0,
            unallocated_count: g.verified_count,
            is_ready: true,
            is_eligible: false,
            reasons: [
              {
                code: "GROUP_NOT_AUTHORIZED",
                message: "Kelompok dikecualikan pada tahap verifikasi.",
              },
            ],
          });
        }
        continue;
      }

      totalReadyEligible += g.verified_count;
      let need = g.verified_count;
      let allocatedForGroup = 0;
      let hadRuleBlock = false;

      for (const s of activeShelters) {
        if (need <= 0) break;
        if (s.rem <= 0) continue;
        for (const v of activeVehicles) {
          if (need <= 0 || s.rem <= 0) break;
          if (v.rem <= 0) continue;
          if (store.exclusions.some((r) => ruleMatches(r, g.id, v.id, s.id))) {
            hadRuleBlock = true;
            continue;
          }
          const take = Math.min(need, v.rem, s.rem);
          if (take > 0) {
            allocations.push({
              group_id: g.id,
              group_name: g.name,
              vehicle_id: v.id,
              vehicle_label: v.label,
              shelter_id: s.id,
              shelter_name: s.name,
              count: take,
            });
            v.rem -= take;
            s.rem -= take;
            need -= take;
            allocatedForGroup += take;
          }
        }
      }

      if (need > 0) {
        const reasons: Unallocated["reasons"] = [];
        if (activeShelters.length === 0) {
          reasons.push({
            code: "NO_VERIFIED_SHELTER",
            message: "Tidak ada shelter terverifikasi yang dapat digunakan.",
          });
        } else if (activeVehicles.length === 0) {
          reasons.push({
            code: "NO_AVAILABLE_VEHICLE",
            message: "Tidak ada armada angkut tersedia.",
          });
        } else {
          if (hadRuleBlock) {
            reasons.push({
              code: "EXCLUDED_BY_RULE",
              message: "Sebagian kombinasi dibatasi aturan pengecualian.",
            });
          }
          const shelterLeft = activeShelters.reduce((sum, s) => sum + s.rem, 0);
          const vehicleLeft = activeVehicles.reduce((sum, v) => sum + v.rem, 0);
          if (shelterLeft === 0) {
            reasons.push({
              code: "SHELTER_CAPACITY_FULL",
              message: "Kapasitas seluruh shelter yang diizinkan telah penuh.",
            });
          }
          if (vehicleLeft === 0) {
            reasons.push({
              code: "VEHICLE_CAPACITY_FULL",
              message: "Kapasitas armada angkut yang diizinkan telah habis.",
            });
          }
          if (reasons.length === 0) {
            reasons.push({
              code: "ALLOCATION_LIMITED_BY_CONSTRAINTS",
              message: "Alokasi dibatasi oleh kombinasi kapasitas dan pengecualian.",
            });
          }
        }
        unallocated.push({
          group_id: g.id,
          group_name: g.name,
          priority,
          verified_count: g.verified_count,
          allocated_count: allocatedForGroup,
          unallocated_count: need,
          is_ready: true,
          is_eligible: true,
          reasons,
        });
      }
    }

    const totalAllocated = allocations.reduce((sum, a) => sum + a.count, 0);
    const totalVehicleCapacity = activeVehicles.reduce(
      (sum, v) => sum + v.total_effective_capacity,
      0
    );
    const totalShelterCapacity = activeShelters.reduce(
      (sum, s) => sum + s.remaining_capacity,
      0
    );
    const totalAll = totalReadyEligible + totalReadyExcluded + totalNotReady;
    const totalReady = totalReadyEligible + totalReadyExcluded;
    const priorityObjective = allocations.reduce(
      (sum, a) => sum + (priorityMap.get(a.group_id) ?? 1) * a.count,
      0
    );

    const newPlanId = ++store.nextId;
    const newPlan: Plan = {
      id: newPlanId,
      parent_plan_id: body.parent_plan_id ?? null,
      snapshot_id: assessment.snapshot_id,
      assessment_id: assessment.id,
      volcano_code: assessment.volcano_code,
      fingerprint: clone(assessment.fingerprint),
      source_modes: clone(assessment.source_modes),
      status: "DRAFT",
      stale_reasons: [],
      directive_confirmed: true,
      directive_note: assessment.directive_note,
      solver_meta: {
        overall_status: "OPTIMAL",
        stage1_allocation_status: "OPTIMAL",
        stage2_priority_status: "OPTIMAL",
        allocation_optimal: true,
        priority_optimal_for_incumbent: true,
        allocation_objective: totalAllocated,
        priority_objective: priorityObjective,
        solve_time_ms: 36,
        time_limit_stage1_sec: 2.5,
        time_limit_stage2_sec: 2.5,
        aggregate_capacity_disclaimer:
          "Hasil ini adalah alokasi kapasitas agregat, bukan jadwal urutan trip maupun jaminan rute aman. SIMULASI.",
      },
      summary: {
        total_livestock_all: totalAll,
        total_livestock_ready: totalReady,
        total_livestock_not_ready: totalNotReady,
        total_ready_eligible: totalReadyEligible,
        total_ready_excluded: totalReadyExcluded,
        total_allocated: totalAllocated,
        total_unallocated_ready: totalReady - totalAllocated,
        total_unallocated_all: totalAll - totalAllocated,
        total_vehicle_capacity: totalVehicleCapacity,
        used_vehicle_capacity: totalAllocated,
        total_shelter_capacity: totalShelterCapacity,
        used_shelter_capacity: totalAllocated,
        transport_shortfall: Math.max(0, totalReadyEligible - totalVehicleCapacity),
        shelter_shortfall: Math.max(0, totalReadyEligible - totalShelterCapacity),
      },
      allocations,
      unallocated,
      diff_vs_parent: null,
      created_by: store.currentStaff.id,
      created_at: nowIso(),
      approved_by: null,
      approved_at: null,
    };

    if (body.parent_plan_id) {
      const parent = store.plans.find((p) => p.id === body.parent_plan_id);
      if (parent) {
        newPlan.diff_vs_parent = buildPlanDiff(
          parent,
          newPlan,
          rec,
          store.assessments.get(parent.assessment_id)
        );
      }
    }

    store.plans.unshift(newPlan);
    return clone(newPlan);
  },

  async listPlans(
    limit = 100,
    offset = 0,
    status?: PlanStatus
  ): Promise<ListResponse<PlanListItem>> {
    const filtered = status
      ? store.plans.filter((p) => p.status === status)
      : store.plans;
    const mapped: PlanListItem[] = filtered.map((p) => ({
      id: p.id,
      parent_plan_id: p.parent_plan_id,
      snapshot_id: p.snapshot_id,
      assessment_id: p.assessment_id,
      volcano_code: p.volcano_code,
      status: p.status,
      stale_reasons: p.stale_reasons,
      source_modes: p.source_modes,
      summary: p.summary,
      created_at: p.created_at,
      approved_at: p.approved_at,
    }));
    return paginate(mapped, limit, offset);
  },

  async getPlan(id: number): Promise<Plan> {
    const found = store.plans.find((p) => p.id === id);
    if (!found) throw new MockApiError(404, "NOT_FOUND", "Rencana tidak ditemukan.");
    return clone(found);
  },

  async approvePlan(id: number, token?: string): Promise<ApprovePlanResponse> {
    const user = decodeMockRoleFromToken(token);
    if (user.role !== "coordinator") {
      throw new MockApiError(
        403,
        "FORBIDDEN_ROLE",
        "Hanya koordinator yang berwenang menyetujui rencana."
      );
    }
    const target = store.plans.find((p) => p.id === id);
    if (!target) throw new MockApiError(404, "NOT_FOUND", "Rencana tidak ditemukan.");
    if (target.status === "APPROVED") {
      return {
        id: target.id,
        status: "APPROVED",
        plan_mode: target.source_modes.plan_mode,
        superseded_plan_id: null,
        approved_by: target.approved_by ?? user.id,
        approved_at: target.approved_at ?? nowIso(),
      };
    }
    if (target.status !== "DRAFT") {
      throw new MockApiError(
        409,
        "PLAN_STALE",
        "Rencana berstatus STALE atau SUPERSEDED tidak dapat disetujui."
      );
    }

    let supersededId: number | null = null;
    for (const p of store.plans) {
      if (p.id !== target.id && (p.status === "APPROVED" || p.id === target.parent_plan_id)) {
        if (p.status === "APPROVED") supersededId = p.id;
        if (p.status === "APPROVED" || p.status === "STALE") {
          p.status = "SUPERSEDED";
        }
      }
    }

    target.status = "APPROVED";
    target.approved_by = user.id;
    target.approved_at = nowIso();

    return {
      id: target.id,
      status: "APPROVED",
      plan_mode: target.source_modes.plan_mode,
      superseded_plan_id: supersededId,
      approved_by: target.approved_by,
      approved_at: target.approved_at,
    };
  },

  async loginPeternak(body: PeternakAuthRequest): Promise<PeternakAuthResponse> {
    const group = store.groups.find(
      (g) => g.group_code.toUpperCase() === body.group_code.trim().toUpperCase()
    );
    if (!group || !/^\d{6}$/.test(body.pin.trim())) {
      throw new MockApiError(
        401,
        "INVALID_PIN",
        "Kode kelompok atau PIN 6 digit tidak sesuai."
      );
    }
    store.currentPeternakGroupId = group.id;
    return {
      access_token: `mock-peternak-${group.id}-jwt`,
      token_type: "bearer",
      expires_in_sec: 1800,
      group: { id: group.id, group_code: group.group_code, name: group.name },
    };
  },

  async getPeternakStatus(): Promise<PeternakStatusResponse> {
    const group =
      store.groups.find((g) => g.id === store.currentPeternakGroupId) ??
      store.groups[0];
    const approved = store.plans.find((p) => p.status === "APPROVED");
    const stale = !approved
      ? store.plans.find((p) => p.status === "STALE")
      : undefined;

    if (approved) {
      const groupAllocs = approved.allocations.filter((a) => a.group_id === group.id);
      const allocatedCount = groupAllocs.reduce((sum, a) => sum + a.count, 0);
      return clone({
        group: {
          id: group.id,
          group_code: group.group_code,
          name: group.name,
          species: group.species,
          verified_count: group.verified_count,
          is_ready: group.is_ready,
          priority: group.priority,
          staging: group.staging,
        },
        pickup_plan: {
          plan_id: approved.id,
          plan_status: "APPROVED",
          approved_at: approved.approved_at ?? nowIso(),
          allocated_count: allocatedCount,
          unallocated_count: Math.max(0, group.verified_count - allocatedCount),
          assignments: groupAllocs.map((a) => ({
            vehicle_label: a.vehicle_label,
            shelter_name: a.shelter_name,
            count: a.count,
          })),
          notice:
            "SIMULASI: mengikuti arahan petugas lapangan; bukan jadwal perjalanan otomatis.",
          plan_mode: approved.source_modes.plan_mode,
        },
        plan_notice: null,
        magma_summary: store.snapshot,
        plan_mode: store.snapshot.plan_mode,
      });
    }

    return clone({
      group: {
        id: group.id,
        group_code: group.group_code,
        name: group.name,
        species: group.species,
        verified_count: group.verified_count,
        is_ready: group.is_ready,
        priority: group.priority,
        staging: group.staging,
      },
      pickup_plan: null,
      plan_notice: stale
        ? {
            code: "PLAN_STALE",
            message:
              "Rencana sedang ditinjau ulang petugas. Jangan gunakan alokasi lama.",
          }
        : {
            code: "NO_ACTIVE_PLAN",
            message: "Belum ada rencana yang disetujui untuk kelompok Anda.",
          },
      magma_summary: store.snapshot,
      plan_mode: store.snapshot.plan_mode,
    });
  },

  async confirmPeternakStatus(
    body: PeternakConfirmRequest
  ): Promise<PeternakConfirmResponse> {
    const idx = store.groups.findIndex(
      (g) => g.id === store.currentPeternakGroupId
    );
    const group = idx >= 0 ? store.groups[idx] : store.groups[0];
    const nextStaging = {
      status: "PENDING_REVIEW" as const,
      staging_revision: (group.staging?.staging_revision ?? 0) + 1,
      reported_count: body.reported_count,
      reported_is_ready: body.reported_is_ready,
      reported_notes: body.reported_notes ?? null,
      reported_lat: body.reported_lat ?? null,
      reported_lng: body.reported_lng ?? null,
      reported_ready_at: nowIso(),
      review_note: null,
    };
    group.staging = nextStaging;
    return clone({
      group_id: group.id,
      staging: nextStaging,
      message: "Laporan diterima dan menunggu verifikasi petugas.",
    });
  },
};
