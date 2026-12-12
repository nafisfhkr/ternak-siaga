import type {
  AcceptStagingRequest,
  ApprovePlanResponse,
  ConfirmAssessmentRequest,
  ErrorEnvelope,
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
  PlanListItem,
  PlanStatus,
  PlanningAssessment,
  PlanningAssessmentDetail,
  RejectStagingRequest,
  Shelter,
  ShelterCreate,
  ShelterPatch,
  SolveRequest,
  StaffUser,
  Vehicle,
  VehicleCreate,
  VehiclePatch,
  VolcanoesResponse,
} from "./types";
import { MockApiError, mockApi } from "./mock/mockApi";

const baseUrl = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000"
).replace(/\/+$/, "");

export function isMockApiMode(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCK_API === "true";
}

export class ApiClientError extends Error {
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
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSec = retryAfterSec;
  }
}

export function isEndpointNotImplementedError(err: unknown): boolean {
  return (
    err instanceof ApiClientError &&
    err.status === 404 &&
    err.code === "NOT_FOUND" &&
    err.message === "Not Found"
  );
}

export function formatPendingBackendError(
  err: unknown,
  moduleLabel: string
): unknown {
  if (isEndpointNotImplementedError(err)) {
    return new ApiClientError(
      404,
      "ENDPOINT_PENDING",
      `Endpoint ${moduleLabel} belum terdaftar pada backend aktif (menunggu integrasi router inventaris & rencana).`
    );
  }
  return err;
}

function wrapMockError(err: unknown): never {
  if (err instanceof MockApiError) {
    throw new ApiClientError(
      err.status,
      err.code,
      err.message,
      err.details,
      err.retryAfterSec
    );
  }
  throw err;
}

function compactPatch<T extends object>(patch: T): Partial<T> {
  const result: Partial<T> = {};
  for (const [key, val] of Object.entries(patch)) {
    if (val !== undefined) {
      (result as Record<string, unknown>)[key] = val;
    }
  }
  return result;
}

async function requestJson<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    token?: string;
    body?: unknown;
    query?: Record<string, string | number | undefined>;
  } = {}
): Promise<T> {
  const url = new URL(`${baseUrl}${path}`);
  if (options.query) {
    for (const [key, val] of Object.entries(options.query)) {
      if (val !== undefined) {
        url.searchParams.set(key, String(val));
      }
    }
  }

  const headers: Record<string, string> = {};
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiClientError(
      0,
      "BACKEND_UNREACHABLE",
      `Tidak dapat terhubung ke server API (${baseUrl}). Pastikan backend FastAPI berjalan.`
    );
  }

  if (!response.ok) {
    const retryAfterHeader = response.headers.get("Retry-After");
    const parsedRetry = retryAfterHeader ? Number(retryAfterHeader) : NaN;
    const retryAfterSec = Number.isFinite(parsedRetry) ? parsedRetry : undefined;

    let envelope: ErrorEnvelope | null = null;
    try {
      envelope = (await response.json()) as ErrorEnvelope;
    } catch {
      envelope = null;
    }

    if (envelope?.error) {
      throw new ApiClientError(
        response.status,
        envelope.error.code,
        envelope.error.message,
        envelope.error.details ?? {},
        retryAfterSec
      );
    }

    throw new ApiClientError(
      response.status,
      `HTTP_${response.status}`,
      `Permintaan gagal dengan status ${response.status}.`,
      {},
      retryAfterSec
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

// ============================================================================
// Health & Auth
// ============================================================================

export async function getHealth(): Promise<HealthResponse> {
  if (isMockApiMode()) return mockApi.getHealth().catch(wrapMockError);
  return requestJson<HealthResponse>("/health");
}

export async function loginStaff(body: LoginRequest): Promise<LoginResponse> {
  if (isMockApiMode()) return mockApi.loginStaff(body).catch(wrapMockError);
  return requestJson<LoginResponse>("/api/auth/login", {
    method: "POST",
    body,
  });
}

export async function getStaffMe(token: string): Promise<StaffUser> {
  if (isMockApiMode()) return mockApi.getStaffMe(token).catch(wrapMockError);
  return requestJson<StaffUser>("/api/auth/me", { token });
}

// ============================================================================
// MAGMA & Location Awareness
// ============================================================================

export async function getVolcanoes(token: string): Promise<VolcanoesResponse> {
  if (isMockApiMode()) return mockApi.getVolcanoes().catch(wrapMockError);
  return requestJson<VolcanoesResponse>("/api/magma/volcanoes", { token });
}

export async function getLatestMagma(
  token: string,
  volcanoCode?: string
): Promise<MagmaSnapshot> {
  if (isMockApiMode()) return mockApi.getLatestMagma().catch(wrapMockError);
  return requestJson<MagmaSnapshot>("/api/magma/latest", {
    token,
    query: { volcano_code: volcanoCode },
  });
}

export async function refreshMagma(
  token: string,
  volcanoCode?: string
): Promise<MagmaRefreshResponse> {
  if (isMockApiMode()) return mockApi.refreshMagma().catch(wrapMockError);
  return requestJson<MagmaRefreshResponse>("/api/magma/refresh", {
    method: "POST",
    token,
    query: { volcano_code: volcanoCode },
  });
}

export async function getMagmaSnapshots(
  token: string,
  options: { volcanoCode?: string; limit?: number; offset?: number } = {}
): Promise<ListResponse<MagmaSnapshot>> {
  if (isMockApiMode()) {
    return mockApi
      .getMagmaSnapshots(options.limit, options.offset)
      .catch(wrapMockError);
  }
  return requestJson<ListResponse<MagmaSnapshot>>("/api/magma/snapshots", {
    token,
    query: {
      volcano_code: options.volcanoCode,
      limit: options.limit,
      offset: options.offset,
    },
  });
}

export async function refreshLocationAssessments(
  token: string,
  body: LocationRefreshRequest
): Promise<LocationRefreshResponse> {
  if (isMockApiMode()) {
    return mockApi.refreshLocationAssessments(body).catch(wrapMockError);
  }
  return requestJson<LocationRefreshResponse>(
    "/api/magma/location-assessments/refresh",
    {
      method: "POST",
      token,
      body,
    }
  );
}

// ============================================================================
// Inventory & Staging (Staff)
// ============================================================================

export async function listGroups(
  token: string,
  limit = 100,
  offset = 0
): Promise<ListResponse<LivestockGroup>> {
  if (isMockApiMode()) return mockApi.listGroups(limit, offset).catch(wrapMockError);
  return requestJson<ListResponse<LivestockGroup>>("/api/groups", {
    token,
    query: { limit, offset },
  });
}

export async function getGroup(
  token: string,
  id: number
): Promise<LivestockGroup> {
  if (isMockApiMode()) return mockApi.getGroup(id).catch(wrapMockError);
  return requestJson<LivestockGroup>(`/api/groups/${id}`, { token });
}

export async function createGroup(
  token: string,
  body: GroupCreate
): Promise<LivestockGroup> {
  if (isMockApiMode()) return mockApi.createGroup(body).catch(wrapMockError);
  return requestJson<LivestockGroup>("/api/groups", {
    method: "POST",
    token,
    body,
  });
}

export async function patchGroup(
  token: string,
  id: number,
  body: GroupPatch
): Promise<LivestockGroup> {
  const payload = compactPatch(body);
  if (isMockApiMode()) {
    return mockApi.patchGroup(id, payload as GroupPatch).catch(wrapMockError);
  }
  return requestJson<LivestockGroup>(`/api/groups/${id}`, {
    method: "PATCH",
    token,
    body: payload,
  });
}

export async function deleteGroup(
  token: string,
  id: number,
  expectedUpdatedAt: string
): Promise<void> {
  if (isMockApiMode()) {
    return mockApi.deleteGroup(id, expectedUpdatedAt).catch(wrapMockError);
  }
  return requestJson<void>(`/api/groups/${id}`, {
    method: "DELETE",
    token,
    query: { expected_updated_at: expectedUpdatedAt },
  });
}

export async function acceptGroupStaging(
  token: string,
  id: number,
  body: AcceptStagingRequest
): Promise<LivestockGroup> {
  if (isMockApiMode()) {
    return mockApi.acceptGroupStaging(id, body).catch(wrapMockError);
  }
  return requestJson<LivestockGroup>(`/api/groups/${id}/accept-staging`, {
    method: "POST",
    token,
    body,
  });
}

export async function rejectGroupStaging(
  token: string,
  id: number,
  body: RejectStagingRequest
): Promise<LivestockGroup> {
  if (isMockApiMode()) {
    return mockApi.rejectGroupStaging(id, body).catch(wrapMockError);
  }
  return requestJson<LivestockGroup>(`/api/groups/${id}/reject-staging`, {
    method: "POST",
    token,
    body,
  });
}

export async function listVehicles(
  token: string,
  limit = 100,
  offset = 0
): Promise<ListResponse<Vehicle>> {
  if (isMockApiMode()) return mockApi.listVehicles(limit, offset).catch(wrapMockError);
  return requestJson<ListResponse<Vehicle>>("/api/vehicles", {
    token,
    query: { limit, offset },
  });
}

export async function createVehicle(
  token: string,
  body: VehicleCreate
): Promise<Vehicle> {
  if (isMockApiMode()) return mockApi.createVehicle(body).catch(wrapMockError);
  return requestJson<Vehicle>("/api/vehicles", {
    method: "POST",
    token,
    body,
  });
}

export async function patchVehicle(
  token: string,
  id: number,
  body: VehiclePatch
): Promise<Vehicle> {
  const payload = compactPatch(body);
  if (isMockApiMode()) {
    return mockApi.patchVehicle(id, payload as VehiclePatch).catch(wrapMockError);
  }
  return requestJson<Vehicle>(`/api/vehicles/${id}`, {
    method: "PATCH",
    token,
    body: payload,
  });
}

export async function deleteVehicle(
  token: string,
  id: number,
  expectedUpdatedAt: string
): Promise<void> {
  if (isMockApiMode()) {
    return mockApi.deleteVehicle(id, expectedUpdatedAt).catch(wrapMockError);
  }
  return requestJson<void>(`/api/vehicles/${id}`, {
    method: "DELETE",
    token,
    query: { expected_updated_at: expectedUpdatedAt },
  });
}

export async function listShelters(
  token: string,
  limit = 100,
  offset = 0
): Promise<ListResponse<Shelter>> {
  if (isMockApiMode()) return mockApi.listShelters(limit, offset).catch(wrapMockError);
  return requestJson<ListResponse<Shelter>>("/api/shelters", {
    token,
    query: { limit, offset },
  });
}

export async function createShelter(
  token: string,
  body: ShelterCreate
): Promise<Shelter> {
  if (isMockApiMode()) return mockApi.createShelter(body).catch(wrapMockError);
  return requestJson<Shelter>("/api/shelters", {
    method: "POST",
    token,
    body,
  });
}

export async function patchShelter(
  token: string,
  id: number,
  body: ShelterPatch
): Promise<Shelter> {
  const payload = compactPatch(body);
  if (isMockApiMode()) {
    return mockApi.patchShelter(id, payload as ShelterPatch).catch(wrapMockError);
  }
  return requestJson<Shelter>(`/api/shelters/${id}`, {
    method: "PATCH",
    token,
    body: payload,
  });
}

export async function deleteShelter(
  token: string,
  id: number,
  expectedUpdatedAt: string
): Promise<void> {
  if (isMockApiMode()) {
    return mockApi.deleteShelter(id, expectedUpdatedAt).catch(wrapMockError);
  }
  return requestJson<void>(`/api/shelters/${id}`, {
    method: "DELETE",
    token,
    query: { expected_updated_at: expectedUpdatedAt },
  });
}

export async function listExclusions(
  token: string,
  limit = 100,
  offset = 0
): Promise<ListResponse<ExclusionRule>> {
  if (isMockApiMode()) {
    return mockApi.listExclusions(limit, offset).catch(wrapMockError);
  }
  return requestJson<ListResponse<ExclusionRule>>("/api/exclusions", {
    token,
    query: { limit, offset },
  });
}

export async function createExclusion(
  token: string,
  body: ExclusionCreate
): Promise<ExclusionRule> {
  if (isMockApiMode()) return mockApi.createExclusion(body).catch(wrapMockError);
  return requestJson<ExclusionRule>("/api/exclusions", {
    method: "POST",
    token,
    body,
  });
}

export async function deleteExclusion(
  token: string,
  id: number,
  expectedUpdatedAt: string
): Promise<void> {
  if (isMockApiMode()) {
    return mockApi.deleteExclusion(id, expectedUpdatedAt).catch(wrapMockError);
  }
  return requestJson<void>(`/api/exclusions/${id}`, {
    method: "DELETE",
    token,
    query: { expected_updated_at: expectedUpdatedAt },
  });
}

// ============================================================================
// Plans, Assessment & Solver
// ============================================================================

export async function evaluatePlan(
  token: string,
  snapshotId?: number
): Promise<EvaluateResponse> {
  if (isMockApiMode()) return mockApi.evaluatePlan().catch(wrapMockError);
  return requestJson<EvaluateResponse>("/api/plans/evaluate", {
    token,
    query: { snapshot_id: snapshotId },
  });
}

export async function confirmAssessment(
  token: string,
  body: ConfirmAssessmentRequest
): Promise<PlanningAssessment> {
  if (isMockApiMode()) return mockApi.confirmAssessment(body).catch(wrapMockError);
  return requestJson<PlanningAssessment>("/api/plans/assessments/confirm", {
    method: "POST",
    token,
    body,
  });
}

export async function getAssessment(
  token: string,
  assessmentId: number
): Promise<PlanningAssessmentDetail> {
  if (isMockApiMode()) return mockApi.getAssessment(assessmentId).catch(wrapMockError);
  return requestJson<PlanningAssessmentDetail>(
    `/api/plans/assessments/${assessmentId}`,
    { token }
  );
}

export async function solvePlan(
  token: string,
  body: SolveRequest
): Promise<Plan> {
  if (isMockApiMode()) return mockApi.solvePlan(body).catch(wrapMockError);
  return requestJson<Plan>("/api/plans/solve", {
    method: "POST",
    token,
    body,
  });
}

export async function listPlans(
  token: string,
  options: { limit?: number; offset?: number; status?: PlanStatus } = {}
): Promise<ListResponse<PlanListItem>> {
  if (isMockApiMode()) {
    return mockApi
      .listPlans(options.limit, options.offset, options.status)
      .catch(wrapMockError);
  }
  return requestJson<ListResponse<PlanListItem>>("/api/plans", {
    token,
    query: {
      limit: options.limit,
      offset: options.offset,
      status: options.status,
    },
  });
}

export async function getPlan(token: string, id: number): Promise<Plan> {
  if (isMockApiMode()) return mockApi.getPlan(id).catch(wrapMockError);
  return requestJson<Plan>(`/api/plans/${id}`, { token });
}

export async function approvePlan(
  token: string,
  id: number
): Promise<ApprovePlanResponse> {
  if (isMockApiMode()) return mockApi.approvePlan(id, token).catch(wrapMockError);
  return requestJson<ApprovePlanResponse>(`/api/plans/${id}/approve`, {
    method: "POST",
    token,
  });
}

// ============================================================================
// Portal Peternak (P1)
// ============================================================================

export async function loginPeternak(
  body: PeternakAuthRequest
): Promise<PeternakAuthResponse> {
  if (isMockApiMode()) return mockApi.loginPeternak(body).catch(wrapMockError);
  return requestJson<PeternakAuthResponse>("/api/peternak/auth", {
    method: "POST",
    body,
  });
}

export async function getPeternakStatus(
  token: string
): Promise<PeternakStatusResponse> {
  if (isMockApiMode()) return mockApi.getPeternakStatus().catch(wrapMockError);
  return requestJson<PeternakStatusResponse>("/api/peternak/status", { token });
}

export async function confirmPeternakStatus(
  token: string,
  body: PeternakConfirmRequest
): Promise<PeternakConfirmResponse> {
  if (isMockApiMode()) {
    return mockApi.confirmPeternakStatus(body).catch(wrapMockError);
  }
  return requestJson<PeternakConfirmResponse>("/api/peternak/confirm", {
    method: "POST",
    token,
    body,
  });
}
