"""Pure DTO two-stage OR-Tools CP-SAT solver, invariant verifier, dan plan diff.

Tidak mengimpor ORM, FastAPI, maupun jaringan. Input wajib berupa immutable
``SolverInput`` yang dibangun server dari ``PlanningAssessment`` terverifikasi.

Formulasi 2 tahap (``num_search_workers=1``, ``random_seed=42``):
- Tahap 1 (default 2.5s): maksimalkan jumlah sapi ``ready + eligible`` teralokasi.
- Tahap 2 (default 2.5s): kunci jumlah alokasi incumbent tahap 1, lalu maksimalkan
  ``sum(priority[i] * x[i, v, s])``.
- Hasil adalah alokasi kapasitas agregat, bukan jadwal trip atau jaminan rute aman.
"""

from __future__ import annotations

import math
import time
from collections import defaultdict
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal

from ortools.sat.python import cp_model

from app.services.contracts import (
    Allocation,
    ConstraintChange,
    ExclusionRule,
    GroupChange,
    PlanDiff,
    PlanMode,
    PlanSummary,
    ReviewDecision,
    SolverGroup,
    SolverInput,
    SolverMeta,
    SolverResult,
    SolverShelter,
    SolverStageStatus,
    SolverVehicle,
    SummaryDelta,
    Unallocated,
    UnallocatedReason,
)

MAX_GROUPS = 50
MAX_VEHICLES = 10
MAX_SHELTERS = 10
MAX_EXCLUSIONS = 200
DEFAULT_STAGE1_LIMIT_SEC = 2.5
DEFAULT_STAGE2_LIMIT_SEC = 2.5
SOLVER_RANDOM_SEED = 42
SOLVER_NUM_WORKERS = 1

_DISCLAIMER_BASE = "Alokasi kapasitas agregat, bukan jadwal trip atau jaminan rute aman."

TupleKey = tuple[int, int, int]


class SolverError(Exception):
    """Base exception untuk kegagalan solver agar router mudah memetakan ke error envelope."""

    code: str = "SOLVER_FAILED"

    def __init__(self, message: str, *, details: dict[str, Any] | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details: dict[str, Any] = details or {}


class SolverInputError(SolverError):
    """Input DTO tidak konsisten atau melewati batas MVP."""

    code = "VALIDATION_ERROR"


class SolverInfeasibleError(SolverError):
    """Stage 1 INFEASIBLE -> dipetakan ke HTTP 409 SOLVER_INFEASIBLE."""

    code = "SOLVER_INFEASIBLE"


class SolverNoSolutionError(SolverError):
    """Stage 1 UNKNOWN tanpa incumbent valid -> dipetakan ke HTTP 503 SOLVER_NO_SOLUTION."""

    code = "SOLVER_NO_SOLUTION"


class SolverFailedError(SolverError):
    """MODEL_INVALID, inkonsistensi Stage 2, atau kegagalan post-solve invariant -> HTTP 500."""

    code = "SOLVER_FAILED"


@dataclass(frozen=True)
class _StageOutcome:
    status: SolverStageStatus
    values: dict[TupleKey, int] | None


def _map_cp_status(cp_status: int) -> SolverStageStatus:
    mapping = {
        cp_model.OPTIMAL: SolverStageStatus.OPTIMAL,
        cp_model.FEASIBLE: SolverStageStatus.FEASIBLE,
        cp_model.UNKNOWN: SolverStageStatus.UNKNOWN,
        cp_model.INFEASIBLE: SolverStageStatus.INFEASIBLE,
        cp_model.MODEL_INVALID: SolverStageStatus.MODEL_INVALID,
    }
    return mapping.get(cp_status, SolverStageStatus.MODEL_INVALID)


def _run_cpsat_stage(
    model: cp_model.CpModel,
    time_limit_sec: float,
    x_vars: Mapping[TupleKey, cp_model.IntVar],
) -> _StageOutcome:
    """Jalankan satu tahap CP-SAT dengan 1 worker dan seed deterministik."""
    solver = cp_model.CpSolver()
    solver.parameters.num_search_workers = SOLVER_NUM_WORKERS
    solver.parameters.random_seed = SOLVER_RANDOM_SEED
    solver.parameters.max_time_in_seconds = float(time_limit_sec)

    raw_status = solver.Solve(model)
    stage_status = _map_cp_status(raw_status)
    if stage_status in {SolverStageStatus.OPTIMAL, SolverStageStatus.FEASIBLE}:
        values = {key: int(solver.Value(var)) for key, var in x_vars.items()}
        return _StageOutcome(status=stage_status, values=values)
    return _StageOutcome(status=stage_status, values=None)


def _validate_time_limit(name: str, value: float) -> float:
    if isinstance(value, bool):
        raise SolverInputError(f"{name} tidak boleh bertipe boolean.")
    val = float(value)
    if not math.isfinite(val) or val <= 0.0:
        raise SolverInputError(f"{name} harus bernilai positif dan finite.")
    return val


def _validate_unique_ids(items: Sequence[Any], label: str) -> None:
    seen: set[int] = set()
    for item in items:
        if item.id in seen:
            raise SolverInputError(
                f"Ditemukan ID duplikat pada {label}: {item.id}.",
                details={"entity": label, "duplicate_id": item.id},
            )
        seen.add(item.id)


def _validate_solver_input(solver_input: SolverInput) -> None:
    if len(solver_input.groups) > MAX_GROUPS:
        raise SolverInputError(
            f"Jumlah kelompok melebihi batas MVP ({MAX_GROUPS}).",
            details={"max_groups": MAX_GROUPS, "received": len(solver_input.groups)},
        )
    if len(solver_input.vehicles) > MAX_VEHICLES:
        raise SolverInputError(
            f"Jumlah kendaraan melebihi batas MVP ({MAX_VEHICLES}).",
            details={"max_vehicles": MAX_VEHICLES, "received": len(solver_input.vehicles)},
        )
    if len(solver_input.shelters) > MAX_SHELTERS:
        raise SolverInputError(
            f"Jumlah shelter melebihi batas MVP ({MAX_SHELTERS}).",
            details={"max_shelters": MAX_SHELTERS, "received": len(solver_input.shelters)},
        )
    if len(solver_input.exclusions) > MAX_EXCLUSIONS:
        raise SolverInputError(
            f"Jumlah aturan pengecualian melebihi batas MVP ({MAX_EXCLUSIONS}).",
            details={
                "max_exclusions": MAX_EXCLUSIONS,
                "received": len(solver_input.exclusions),
            },
        )

    _validate_unique_ids(solver_input.groups, "groups")
    _validate_unique_ids(solver_input.vehicles, "vehicles")
    _validate_unique_ids(solver_input.shelters, "shelters")
    _validate_unique_ids(solver_input.exclusions, "exclusions")

    for group in solver_input.groups:
        if group.is_ready and group.is_eligible and group.priority is None:
            raise SolverInputError(
                f"Kelompok {group.id} berstatus ready dan eligible tetapi tidak memiliki prioritas terverifikasi.",
                details={"group_id": group.id},
            )

    for rule in solver_input.exclusions:
        if rule.group_id is None and rule.vehicle_id is None and rule.shelter_id is None:
            raise SolverInputError(
                "Aturan pengecualian dengan seluruh dimensi null tidak diperbolehkan.",
                details={"exclusion_id": rule.id},
            )


def _is_vehicle_eligible(vehicle: SolverVehicle) -> bool:
    return (
        vehicle.is_available
        and vehicle.is_eligible
        and vehicle.compatible_species == "sapi"
    )


def _vehicle_effective_capacity(vehicle: SolverVehicle) -> int:
    return vehicle.capacity_per_trip * vehicle.remaining_permitted_trips


def _is_shelter_eligible(shelter: SolverShelter) -> bool:
    return (
        shelter.is_verified
        and shelter.is_eligible
        and shelter.compatible_species == "sapi"
    )


def _is_tuple_excluded(
    group_id: int,
    vehicle_id: int,
    shelter_id: int,
    exclusions: Sequence[ExclusionRule],
) -> bool:
    return any(
        (rule.group_id is None or rule.group_id == group_id)
        and (rule.vehicle_id is None or rule.vehicle_id == vehicle_id)
        and (rule.shelter_id is None or rule.shelter_id == shelter_id)
        for rule in exclusions
    )


def _disclaimer_for_mode(plan_mode: PlanMode) -> str:
    if plan_mode == PlanMode.SIMULATION:
        return f"{_DISCLAIMER_BASE} SIMULASI."
    return _DISCLAIMER_BASE


def _build_unallocated_entries(
    *,
    groups: Sequence[SolverGroup],
    active_vehicles: Mapping[int, SolverVehicle],
    active_shelters: Mapping[int, SolverShelter],
    vehicle_caps: Mapping[int, int],
    allowed_pairs_by_group: Mapping[int, list[tuple[int, int]]],
    alloc_by_group: Mapping[int, int],
    used_vehicle: Mapping[int, int],
    used_shelter: Mapping[int, int],
    plan_mode: PlanMode,
) -> list[Unallocated]:
    prefix = "SIMULASI: " if plan_mode == PlanMode.SIMULATION else ""
    entries: list[Unallocated] = []

    for group in groups:
        allocated = alloc_by_group.get(group.id, 0)
        unallocated_count = group.verified_count - allocated
        if unallocated_count <= 0:
            continue

        reasons: list[UnallocatedReason] = []
        if not group.is_ready:
            reasons.append(
                UnallocatedReason(
                    code="GROUP_NOT_READY",
                    message=f"{prefix}Kelompok belum berstatus siap evakuasi pada assessment terverifikasi.",
                )
            )
        if not group.is_eligible:
            reasons.append(
                UnallocatedReason(
                    code="GROUP_NOT_AUTHORIZED",
                    message=f"{prefix}Kelompok belum memperoleh izin operasional (EXCLUDE) pada assessment terverifikasi.",
                )
            )

        if group.is_ready and group.is_eligible:
            if not active_vehicles:
                reasons.append(
                    UnallocatedReason(
                        code="NO_AVAILABLE_VEHICLE",
                        message=f"{prefix}Tidak ada kendaraan eligible, tersedia, dan berkapasitas > 0 untuk sapi.",
                    )
                )
            if not active_shelters:
                reasons.append(
                    UnallocatedReason(
                        code="NO_VERIFIED_SHELTER",
                        message=f"{prefix}Tidak ada shelter eligible, terverifikasi, dan berkapasitas > 0 untuk sapi.",
                    )
                )

            if active_vehicles and active_shelters:
                valid_pairs = allowed_pairs_by_group.get(group.id, [])
                if not valid_pairs:
                    reasons.append(
                        UnallocatedReason(
                            code="EXCLUDED_BY_RULE",
                            message=f"{prefix}Seluruh kombinasi kendaraan dan shelter untuk kelompok ini dikecualikan oleh aturan pengecualian.",
                        )
                    )
                else:
                    allowed_v_ids = sorted({v_id for v_id, _ in valid_pairs})
                    allowed_s_ids = sorted({s_id for _, s_id in valid_pairs})

                    total_allowed_s_cap = sum(
                        active_shelters[s_id].remaining_capacity for s_id in allowed_s_ids
                    )
                    used_allowed_s_cap = sum(
                        used_shelter.get(s_id, 0) for s_id in allowed_s_ids
                    )
                    if all(
                        used_shelter.get(s_id, 0) == active_shelters[s_id].remaining_capacity
                        for s_id in allowed_s_ids
                    ):
                        reasons.append(
                            UnallocatedReason(
                                code="SHELTER_CAPACITY_FULL",
                                message=(
                                    f"{prefix}Seluruh shelter yang diperbolehkan untuk kelompok ini telah "
                                    f"terisi penuh pada hasil alokasi ({used_allowed_s_cap}/{total_allowed_s_cap} ekor)."
                                ),
                            )
                        )

                    total_allowed_v_cap = sum(vehicle_caps[v_id] for v_id in allowed_v_ids)
                    used_allowed_v_cap = sum(
                        used_vehicle.get(v_id, 0) for v_id in allowed_v_ids
                    )
                    if all(
                        used_vehicle.get(v_id, 0) == vehicle_caps[v_id]
                        for v_id in allowed_v_ids
                    ):
                        reasons.append(
                            UnallocatedReason(
                                code="VEHICLE_CAPACITY_FULL",
                                message=(
                                    f"{prefix}Seluruh kendaraan yang diperbolehkan untuk kelompok ini telah "
                                    f"terpakai penuh pada hasil alokasi ({used_allowed_v_cap}/{total_allowed_v_cap} ekor)."
                                ),
                            )
                        )

                    reasons.append(
                        UnallocatedReason(
                            code="ALLOCATION_LIMITED_BY_CONSTRAINTS",
                            message=(
                                f"{prefix}Hasil memenuhi batasan dan objective alokasi; "
                                f"{unallocated_count} ekor belum teralokasi."
                            ),
                        )
                    )

        priority_out = group.priority if (group.is_ready and group.is_eligible) else None
        entries.append(
            Unallocated(
                group_id=group.id,
                group_name=group.name,
                priority=priority_out,
                verified_count=group.verified_count,
                allocated_count=allocated,
                unallocated_count=unallocated_count,
                is_ready=group.is_ready,
                is_eligible=group.is_eligible,
                reasons=reasons,
            )
        )

    return entries


def validate_solver_result(
    solver_input: SolverInput,
    result: SolverResult,
) -> None:
    """Validasi ulang seluruh hard constraints, konservasi, dan invariant ``PlanSummary``.

    Melempar ``SolverFailedError`` apabila ada satu pun invariant yang dilanggar.
    """
    groups_by_id = {g.id: g for g in solver_input.groups}
    vehicles_by_id = {v.id: v for v in solver_input.vehicles}
    shelters_by_id = {s.id: s for s in solver_input.shelters}

    seen_tuples: set[TupleKey] = set()
    alloc_by_group: dict[int, int] = defaultdict(int)
    used_vehicle: dict[int, int] = defaultdict(int)
    used_shelter: dict[int, int] = defaultdict(int)
    computed_priority_obj = 0

    for alloc in result.allocations:
        if alloc.count <= 0:
            raise SolverFailedError("Invariant gagal: allocation count harus > 0.")
        key = (alloc.group_id, alloc.vehicle_id, alloc.shelter_id)
        if key in seen_tuples:
            raise SolverFailedError(
                f"Invariant gagal: tuple alokasi duplikat {key}."
            )
        seen_tuples.add(key)

        group = groups_by_id.get(alloc.group_id)
        vehicle = vehicles_by_id.get(alloc.vehicle_id)
        shelter = shelters_by_id.get(alloc.shelter_id)
        if group is None or vehicle is None or shelter is None:
            raise SolverFailedError(
                f"Invariant gagal: alokasi merujuk entitas di luar input {key}."
            )
        if not (group.is_ready and group.is_eligible and group.priority is not None):
            raise SolverFailedError(
                f"Invariant gagal: kelompok {group.id} tidak ready/eligible mendapat alokasi."
            )
        if not _is_vehicle_eligible(vehicle):
            raise SolverFailedError(
                f"Invariant gagal: kendaraan {vehicle.id} tidak eligible/available mendapat alokasi."
            )
        if not _is_shelter_eligible(shelter):
            raise SolverFailedError(
                f"Invariant gagal: shelter {shelter.id} tidak eligible/verified mendapat alokasi."
            )
        if _is_tuple_excluded(
            group.id, vehicle.id, shelter.id, solver_input.exclusions
        ):
            raise SolverFailedError(
                f"Invariant gagal: kombinasi terlarang {key} mendapat alokasi."
            )

        alloc_by_group[group.id] += alloc.count
        used_vehicle[vehicle.id] += alloc.count
        used_shelter[shelter.id] += alloc.count
        computed_priority_obj += group.priority * alloc.count

    for v_id, used in used_vehicle.items():
        cap = _vehicle_effective_capacity(vehicles_by_id[v_id])
        if used > cap:
            raise SolverFailedError(
                f"Invariant gagal: kapasitas kendaraan {v_id} terlampaui ({used} > {cap})."
            )

    for s_id, used in used_shelter.items():
        cap = shelters_by_id[s_id].remaining_capacity
        if used > cap:
            raise SolverFailedError(
                f"Invariant gagal: kapasitas shelter {s_id} terlampaui ({used} > {cap})."
            )

    unalloc_by_group: dict[int, Unallocated] = {}
    for item in result.unallocated:
        if item.group_id in unalloc_by_group:
            raise SolverFailedError(
                f"Invariant gagal: entri unallocated duplikat untuk group {item.group_id}."
            )
        if item.unallocated_count <= 0:
            raise SolverFailedError(
                f"Invariant gagal: entri unallocated group {item.group_id} bernilai <= 0."
            )
        unalloc_by_group[item.group_id] = item

    for group in solver_input.groups:
        allocated = alloc_by_group.get(group.id, 0)
        if allocated > group.verified_count:
            raise SolverFailedError(
                f"Invariant gagal: alokasi group {group.id} melebihi verified_count."
            )
        expected_unalloc = group.verified_count - allocated
        entry = unalloc_by_group.get(group.id)
        if expected_unalloc == 0:
            if entry is not None:
                raise SolverFailedError(
                    f"Invariant gagal: group {group.id} teralokasi penuh tetapi muncul di unallocated."
                )
        else:
            if entry is None:
                raise SolverFailedError(
                    f"Invariant gagal: group {group.id} memiliki sisa {expected_unalloc} tetapi hilang dari unallocated."
                )
            if (
                entry.verified_count != group.verified_count
                or entry.allocated_count != allocated
                or entry.unallocated_count != expected_unalloc
                or entry.allocated_count + entry.unallocated_count != entry.verified_count
            ):
                raise SolverFailedError(
                    f"Invariant gagal: konservasi jumlah group {group.id} tidak cocok."
                )

    if set(unalloc_by_group) - set(groups_by_id):
        raise SolverFailedError(
            "Invariant gagal: unallocated merujuk group di luar input."
        )

    summary = result.summary
    expected_total_all = sum(g.verified_count for g in solver_input.groups)
    expected_total_ready = sum(
        g.verified_count for g in solver_input.groups if g.is_ready
    )
    expected_total_not_ready = expected_total_all - expected_total_ready
    expected_ready_eligible = sum(
        g.verified_count
        for g in solver_input.groups
        if g.is_ready and g.is_eligible
    )
    expected_ready_excluded = expected_total_ready - expected_ready_eligible
    expected_allocated = sum(a.count for a in result.allocations)
    expected_vehicle_cap = sum(
        _vehicle_effective_capacity(v)
        for v in solver_input.vehicles
        if _is_vehicle_eligible(v)
    )
    expected_shelter_cap = sum(
        s.remaining_capacity
        for s in solver_input.shelters
        if _is_shelter_eligible(s)
    )

    checks = (
        summary.total_livestock_all == expected_total_all,
        summary.total_livestock_ready == expected_total_ready,
        summary.total_livestock_not_ready == expected_total_not_ready,
        summary.total_livestock_all
        == summary.total_livestock_ready + summary.total_livestock_not_ready,
        summary.total_ready_eligible == expected_ready_eligible,
        summary.total_ready_excluded == expected_ready_excluded,
        summary.total_livestock_ready
        == summary.total_ready_eligible + summary.total_ready_excluded,
        summary.total_allocated == expected_allocated,
        summary.used_vehicle_capacity == expected_allocated,
        summary.used_shelter_capacity == expected_allocated,
        summary.total_unallocated_ready
        == summary.total_livestock_ready - summary.total_allocated,
        summary.total_unallocated_all
        == summary.total_livestock_all - summary.total_allocated,
        summary.total_unallocated_all
        == sum(item.unallocated_count for item in result.unallocated),
        summary.total_vehicle_capacity == expected_vehicle_cap,
        summary.total_shelter_capacity == expected_shelter_cap,
        summary.transport_shortfall
        == max(0, summary.total_ready_eligible - summary.total_vehicle_capacity),
        summary.shelter_shortfall
        == max(0, summary.total_ready_eligible - summary.total_shelter_capacity),
        result.solver_meta.allocation_objective == expected_allocated,
        result.solver_meta.priority_objective == computed_priority_obj,
    )
    if not all(checks):
        raise SolverFailedError(
            "Invariant gagal: ringkasan PlanSummary atau objective tidak konsisten dengan alokasi."
        )

    meta = result.solver_meta
    expected_overall_optimal = (
        meta.stage1_allocation_status == SolverStageStatus.OPTIMAL
        and meta.stage2_priority_status == SolverStageStatus.OPTIMAL
        and meta.allocation_optimal
        and meta.priority_optimal_for_incumbent
    )
    if meta.overall_status == "OPTIMAL" and not expected_overall_optimal:
        raise SolverFailedError(
            "Invariant gagal: klaim overall_status OPTIMAL tanpa kedua tahap terbukti OPTIMAL."
        )


def solve_allocation(
    solver_input: SolverInput,
    *,
    plan_mode: PlanMode = PlanMode.SIMULATION,
    time_limit_stage1_sec: float = DEFAULT_STAGE1_LIMIT_SEC,
    time_limit_stage2_sec: float = DEFAULT_STAGE2_LIMIT_SEC,
) -> SolverResult:
    """Jalankan optimasi OR-Tools CP-SAT dua tahap atas ``SolverInput`` terverifikasi."""
    started = time.perf_counter()

    _validate_solver_input(solver_input)
    t1_limit = _validate_time_limit("time_limit_stage1_sec", time_limit_stage1_sec)
    t2_limit = _validate_time_limit("time_limit_stage2_sec", time_limit_stage2_sec)

    groups = sorted(solver_input.groups, key=lambda g: g.id)
    vehicles = sorted(solver_input.vehicles, key=lambda v: v.id)
    shelters = sorted(solver_input.shelters, key=lambda s: s.id)
    exclusions = sorted(solver_input.exclusions, key=lambda r: r.id)

    groups_by_id = {g.id: g for g in groups}
    eligible_vehicles = [v for v in vehicles if _is_vehicle_eligible(v)]
    eligible_shelters = [s for s in shelters if _is_shelter_eligible(s)]

    vehicle_caps = {v.id: _vehicle_effective_capacity(v) for v in eligible_vehicles}
    active_vehicles = {v.id: v for v in eligible_vehicles if vehicle_caps[v.id] > 0}
    active_shelters = {s.id: s for s in eligible_shelters if s.remaining_capacity > 0}
    active_groups = [
        g for g in groups if g.is_ready and g.is_eligible and g.verified_count > 0
    ]

    allowed_pairs_by_group: dict[int, list[tuple[int, int]]] = defaultdict(list)
    allowed_tuples: list[TupleKey] = []
    for group in active_groups:
        for v_id in active_vehicles:
            for s_id in active_shelters:
                if not _is_tuple_excluded(group.id, v_id, s_id, exclusions):
                    allowed_pairs_by_group[group.id].append((v_id, s_id))
                    allowed_tuples.append((group.id, v_id, s_id))

    if not allowed_tuples:
        final_values: dict[TupleKey, int] = {}
        stage1_status = SolverStageStatus.OPTIMAL
        stage2_status = SolverStageStatus.OPTIMAL
        overall_status: Literal["OPTIMAL", "FEASIBLE"] = "OPTIMAL"
        allocation_optimal = True
        priority_optimal = True
    else:
        model = cp_model.CpModel()
        x_vars: dict[TupleKey, cp_model.IntVar] = {}
        vars_by_group: dict[int, list[cp_model.IntVar]] = defaultdict(list)
        vars_by_vehicle: dict[int, list[cp_model.IntVar]] = defaultdict(list)
        vars_by_shelter: dict[int, list[cp_model.IntVar]] = defaultdict(list)

        for g_id, v_id, s_id in allowed_tuples:
            ub = min(
                groups_by_id[g_id].verified_count,
                vehicle_caps[v_id],
                active_shelters[s_id].remaining_capacity,
            )
            var = model.NewIntVar(0, ub, f"x_{g_id}_{v_id}_{s_id}")
            x_vars[(g_id, v_id, s_id)] = var
            vars_by_group[g_id].append(var)
            vars_by_vehicle[v_id].append(var)
            vars_by_shelter[s_id].append(var)

        u_vars: dict[int, cp_model.IntVar] = {}
        for group in active_groups:
            u_var = model.NewIntVar(0, group.verified_count, f"u_{group.id}")
            u_vars[group.id] = u_var
            g_vars = vars_by_group.get(group.id, [])
            if g_vars:
                model.Add(cp_model.LinearExpr.Sum(g_vars) + u_var == group.verified_count)
            else:
                model.Add(u_var == group.verified_count)

        for v_id, v_vars in vars_by_vehicle.items():
            model.Add(cp_model.LinearExpr.Sum(v_vars) <= vehicle_caps[v_id])

        for s_id, s_vars in vars_by_shelter.items():
            model.Add(
                cp_model.LinearExpr.Sum(s_vars) <= active_shelters[s_id].remaining_capacity
            )

        # Tahap 1: Maksimalkan jumlah alokasi ready+eligible (ekuivalen minimalkan sum(u))
        all_x_vars = list(x_vars.values())
        total_alloc_expr = cp_model.LinearExpr.Sum(all_x_vars)
        model.Maximize(total_alloc_expr)
        stage1_outcome = _run_cpsat_stage(model, t1_limit, x_vars)
        stage1_status = stage1_outcome.status

        if stage1_status == SolverStageStatus.UNKNOWN:
            raise SolverNoSolutionError(
                "Solver tidak menemukan solusi feasible pada tahap 1 dalam batas waktu.",
                details={"stage1_status": stage1_status.value},
            )
        if stage1_status == SolverStageStatus.INFEASIBLE:
            raise SolverInfeasibleError(
                "Model alokasi tahap 1 terbukti infeasible.",
                details={"stage1_status": stage1_status.value},
            )
        if (
            stage1_status not in {SolverStageStatus.OPTIMAL, SolverStageStatus.FEASIBLE}
            or stage1_outcome.values is None
        ):
            raise SolverFailedError(
                f"Model alokasi tahap 1 gagal dengan status {stage1_status.value}.",
                details={"stage1_status": stage1_status.value},
            )

        stage1_values = stage1_outcome.values
        stage1_allocated = sum(stage1_values.values())

        # Tahap 2: Kunci incumbent tahap 1 dan maksimalkan bobot prioritas
        model.Add(total_alloc_expr == stage1_allocated)
        for key, var in x_vars.items():
            model.AddHint(var, stage1_values.get(key, 0))
        for group in active_groups:
            g_alloc = sum(
                stage1_values.get((group.id, v_id, s_id), 0)
                for v_id, s_id in allowed_pairs_by_group.get(group.id, [])
            )
            model.AddHint(u_vars[group.id], group.verified_count - g_alloc)

        priority_weights = [groups_by_id[g_id].priority or 0 for g_id, _, _ in x_vars]
        priority_expr = cp_model.LinearExpr.WeightedSum(all_x_vars, priority_weights)
        model.Maximize(priority_expr)
        stage2_outcome = _run_cpsat_stage(model, t2_limit, x_vars)
        stage2_status = stage2_outcome.status

        if stage2_status in {
            SolverStageStatus.INFEASIBLE,
            SolverStageStatus.MODEL_INVALID,
        }:
            raise SolverFailedError(
                f"Inkonsistensi model tahap 2 ({stage2_status.value}) setelah mengunci incumbent valid tahap 1.",
                details={
                    "stage1_status": stage1_status.value,
                    "stage2_status": stage2_status.value,
                },
            )

        if (
            stage2_status in {SolverStageStatus.UNKNOWN, SolverStageStatus.NOT_RUN}
            or stage2_outcome.values is None
        ):
            # Fallback aman ke incumbent tahap 1 yang sudah valid
            final_values = stage1_values
            allocation_optimal = stage1_status == SolverStageStatus.OPTIMAL
            priority_optimal = False
            overall_status = "FEASIBLE"
        else:
            final_values = stage2_outcome.values
            allocation_optimal = stage1_status == SolverStageStatus.OPTIMAL
            priority_optimal = stage2_status == SolverStageStatus.OPTIMAL
            overall_status = (
                "OPTIMAL" if (allocation_optimal and priority_optimal) else "FEASIBLE"
            )

    allocations: list[Allocation] = []
    alloc_by_group: dict[int, int] = defaultdict(int)
    used_vehicle: dict[int, int] = defaultdict(int)
    used_shelter: dict[int, int] = defaultdict(int)
    priority_objective = 0

    for g_id, v_id, s_id in sorted(final_values):
        count = final_values[(g_id, v_id, s_id)]
        if count <= 0:
            continue
        group = groups_by_id[g_id]
        vehicle = active_vehicles[v_id]
        shelter = active_shelters[s_id]
        allocations.append(
            Allocation(
                group_id=group.id,
                group_name=group.name,
                vehicle_id=vehicle.id,
                vehicle_label=vehicle.label,
                shelter_id=shelter.id,
                shelter_name=shelter.name,
                count=count,
            )
        )
        alloc_by_group[g_id] += count
        used_vehicle[v_id] += count
        used_shelter[s_id] += count
        priority_objective += (group.priority or 0) * count

    total_allocated = sum(a.count for a in allocations)
    total_livestock_all = sum(g.verified_count for g in groups)
    total_livestock_ready = sum(g.verified_count for g in groups if g.is_ready)
    total_livestock_not_ready = total_livestock_all - total_livestock_ready
    total_ready_eligible = sum(
        g.verified_count for g in groups if g.is_ready and g.is_eligible
    )
    total_ready_excluded = total_livestock_ready - total_ready_eligible
    total_vehicle_capacity = sum(vehicle_caps.values())
    total_shelter_capacity = sum(s.remaining_capacity for s in eligible_shelters)

    summary = PlanSummary(
        total_livestock_all=total_livestock_all,
        total_livestock_ready=total_livestock_ready,
        total_livestock_not_ready=total_livestock_not_ready,
        total_ready_eligible=total_ready_eligible,
        total_ready_excluded=total_ready_excluded,
        total_allocated=total_allocated,
        total_unallocated_ready=total_livestock_ready - total_allocated,
        total_unallocated_all=total_livestock_all - total_allocated,
        total_vehicle_capacity=total_vehicle_capacity,
        used_vehicle_capacity=total_allocated,
        total_shelter_capacity=total_shelter_capacity,
        used_shelter_capacity=total_allocated,
        transport_shortfall=max(0, total_ready_eligible - total_vehicle_capacity),
        shelter_shortfall=max(0, total_ready_eligible - total_shelter_capacity),
    )

    unallocated = _build_unallocated_entries(
        groups=groups,
        active_vehicles=active_vehicles,
        active_shelters=active_shelters,
        vehicle_caps=vehicle_caps,
        allowed_pairs_by_group=allowed_pairs_by_group,
        alloc_by_group=alloc_by_group,
        used_vehicle=used_vehicle,
        used_shelter=used_shelter,
        plan_mode=plan_mode,
    )

    solve_time_ms = max(0, round((time.perf_counter() - started) * 1000))
    solver_meta = SolverMeta(
        overall_status=overall_status,
        stage1_allocation_status=stage1_status,
        stage2_priority_status=stage2_status,
        allocation_optimal=allocation_optimal,
        priority_optimal_for_incumbent=priority_optimal,
        allocation_objective=total_allocated,
        priority_objective=priority_objective,
        solve_time_ms=solve_time_ms,
        time_limit_stage1_sec=t1_limit,
        time_limit_stage2_sec=t2_limit,
        aggregate_capacity_disclaimer=_disclaimer_for_mode(plan_mode),
    )

    result = SolverResult(
        solver_meta=solver_meta,
        summary=summary,
        allocations=allocations,
        unallocated=unallocated,
    )
    validate_solver_result(solver_input, result)
    return result


# --- Plan Diff ---


def _exclusion_signature(rule: ExclusionRule) -> tuple[int | None, int | None, int | None]:
    return (rule.group_id, rule.vehicle_id, rule.shelter_id)


def _exclusion_item_key(sig: tuple[int | None, int | None, int | None]) -> str:
    g_part = "*" if sig[0] is None else str(sig[0])
    v_part = "*" if sig[1] is None else str(sig[1])
    s_part = "*" if sig[2] is None else str(sig[2])
    return f"EXCLUSION:G={g_part}:V={v_part}:S={s_part}"


def _format_decision_state(decision: ReviewDecision, *, include_priority: bool) -> str:
    if include_priority and decision.priority is not None:
        return f"{decision.action} (priority={decision.priority})"
    return decision.action


def _diff_decisions(
    prev_decisions: Sequence[ReviewDecision],
    next_decisions: Sequence[ReviewDecision],
) -> list[ConstraintChange]:
    prev_map = {d.item_key: d for d in prev_decisions}
    next_map = {d.item_key: d for d in next_decisions}
    changes: list[ConstraintChange] = []

    for item_key in sorted(set(prev_map) | set(next_map)):
        prev_d = prev_map.get(item_key)
        next_d = next_map.get(item_key)

        if prev_d is None and next_d is not None:
            changes.append(
                ConstraintChange(
                    item_key=item_key,
                    previous=None,
                    current=_format_decision_state(next_d, include_priority=False),
                    reason=next_d.reason,
                )
            )
        elif prev_d is not None and next_d is None:
            changes.append(
                ConstraintChange(
                    item_key=item_key,
                    previous=_format_decision_state(prev_d, include_priority=False),
                    current=None,
                    reason=prev_d.reason,
                )
            )
        elif prev_d is not None and next_d is not None:
            if prev_d.action != next_d.action:
                changes.append(
                    ConstraintChange(
                        item_key=item_key,
                        previous=prev_d.action,
                        current=next_d.action,
                        reason=next_d.reason,
                    )
                )
            elif prev_d.priority != next_d.priority:
                changes.append(
                    ConstraintChange(
                        item_key=item_key,
                        previous=_format_decision_state(prev_d, include_priority=True),
                        current=_format_decision_state(next_d, include_priority=True),
                        reason=next_d.reason,
                    )
                )

    return changes


def _diff_eligibility_from_inputs(
    prev_input: SolverInput,
    next_input: SolverInput,
) -> list[ConstraintChange]:
    changes: list[ConstraintChange] = []

    def compare_entities(
        prefix: str,
        prev_items: Sequence[Any],
        next_items: Sequence[Any],
        *,
        check_priority: bool = False,
    ) -> None:
        prev_map = {item.id: item for item in prev_items}
        next_map = {item.id: item for item in next_items}
        for ent_id in sorted(set(prev_map) | set(next_map)):
            prev_item = prev_map.get(ent_id)
            next_item = next_map.get(ent_id)
            key = f"{prefix}:{ent_id}"
            prev_state = (
                ("INCLUDE" if prev_item.is_eligible else "EXCLUDE")
                if prev_item is not None
                else None
            )
            next_state = (
                ("INCLUDE" if next_item.is_eligible else "EXCLUDE")
                if next_item is not None
                else None
            )
            if prev_state != next_state:
                changes.append(
                    ConstraintChange(
                        item_key=key,
                        previous=prev_state,
                        current=next_state,
                        reason="Perubahan status kelayakan operasional pada assessment terverifikasi.",
                    )
                )
            elif (
                check_priority
                and prev_item is not None
                and next_item is not None
                and prev_item.priority != next_item.priority
            ):
                changes.append(
                    ConstraintChange(
                        item_key=key,
                        previous=f"INCLUDE (priority={prev_item.priority})",
                        current=f"INCLUDE (priority={next_item.priority})",
                        reason="Perubahan prioritas terverifikasi pada assessment.",
                    )
                )

    compare_entities("GROUP", prev_input.groups, next_input.groups, check_priority=True)
    compare_entities("VEHICLE", prev_input.vehicles, next_input.vehicles)
    compare_entities("SHELTER", prev_input.shelters, next_input.shelters)
    return changes


def _diff_exclusions(
    prev_exclusions: Sequence[ExclusionRule],
    next_exclusions: Sequence[ExclusionRule],
) -> list[ConstraintChange]:
    prev_map = {_exclusion_signature(rule): rule for rule in prev_exclusions}
    next_map = {_exclusion_signature(rule): rule for rule in next_exclusions}
    changes: list[ConstraintChange] = []

    for sig in sorted(
        set(prev_map) | set(next_map),
        key=lambda s: tuple(-1 if x is None else x for x in s),
    ):
        prev_rule = prev_map.get(sig)
        next_rule = next_map.get(sig)
        key = _exclusion_item_key(sig)
        if prev_rule is None and next_rule is not None:
            changes.append(
                ConstraintChange(
                    item_key=key,
                    previous=None,
                    current="EXCLUDED",
                    reason=next_rule.reason,
                )
            )
        elif prev_rule is not None and next_rule is None:
            changes.append(
                ConstraintChange(
                    item_key=key,
                    previous="EXCLUDED",
                    current=None,
                    reason=prev_rule.reason,
                )
            )

    return changes


def compute_plan_diff(
    *,
    parent_plan_id: int,
    prev_input: SolverInput,
    prev_result: SolverResult,
    next_input: SolverInput,
    next_result: SolverResult,
    prev_decisions: Sequence[ReviewDecision] | None = None,
    next_decisions: Sequence[ReviewDecision] | None = None,
) -> PlanDiff:
    """Bandingkan immutable parent plan vs next plan menjadi ``PlanDiff``."""
    if isinstance(parent_plan_id, bool) or parent_plan_id <= 0:
        raise SolverInputError("parent_plan_id harus integer positif.")

    summary_delta = SummaryDelta(
        total_allocated_delta=(
            next_result.summary.total_allocated - prev_result.summary.total_allocated
        ),
        total_unallocated_ready_delta=(
            next_result.summary.total_unallocated_ready
            - prev_result.summary.total_unallocated_ready
        ),
        shelter_shortfall_delta=(
            next_result.summary.shelter_shortfall - prev_result.summary.shelter_shortfall
        ),
    )

    prev_groups = {g.id: g for g in prev_input.groups}
    next_groups = {g.id: g for g in next_input.groups}
    prev_alloc: dict[int, int] = defaultdict(int)
    next_alloc: dict[int, int] = defaultdict(int)
    for alloc in prev_result.allocations:
        prev_alloc[alloc.group_id] += alloc.count
    for alloc in next_result.allocations:
        next_alloc[alloc.group_id] += alloc.count

    group_changes: list[GroupChange] = []
    for g_id in sorted(set(prev_groups) | set(next_groups)):
        in_prev = g_id in prev_groups
        in_next = g_id in next_groups
        p_val = prev_alloc.get(g_id, 0)
        n_val = next_alloc.get(g_id, 0)
        delta = n_val - p_val
        group_name = next_groups[g_id].name if in_next else prev_groups[g_id].name

        if in_next and not in_prev:
            change_type: Literal["IMPROVED", "REDUCED", "ADDED", "REMOVED", "UNCHANGED"] = "ADDED"
        elif in_prev and not in_next:
            change_type = "REMOVED"
        elif delta > 0:
            change_type = "IMPROVED"
        elif delta < 0:
            change_type = "REDUCED"
        else:
            # UNCHANGED tidak disertakan pada MVP sesuai API_CONTRACT §7
            continue

        group_changes.append(
            GroupChange(
                group_id=g_id,
                group_name=group_name,
                prev_allocated=p_val,
                next_allocated=n_val,
                delta=delta,
                change_type=change_type,
            )
        )

    if prev_decisions is not None or next_decisions is not None:
        constraint_changes = _diff_decisions(
            prev_decisions or (),
            next_decisions or (),
        )
    else:
        constraint_changes = _diff_eligibility_from_inputs(prev_input, next_input)

    constraint_changes.extend(
        _diff_exclusions(prev_input.exclusions, next_input.exclusions)
    )
    constraint_changes.sort(key=lambda item: item.item_key)

    return PlanDiff(
        parent_plan_id=parent_plan_id,
        summary_delta=summary_delta,
        group_changes=group_changes,
        constraint_changes=constraint_changes,
    )


__all__ = [
    "DEFAULT_STAGE1_LIMIT_SEC",
    "DEFAULT_STAGE2_LIMIT_SEC",
    "MAX_EXCLUSIONS",
    "MAX_GROUPS",
    "MAX_SHELTERS",
    "MAX_VEHICLES",
    "SolverError",
    "SolverFailedError",
    "SolverInfeasibleError",
    "SolverInputError",
    "SolverNoSolutionError",
    "compute_plan_diff",
    "solve_allocation",
    "validate_solver_result",
]
