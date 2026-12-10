"""Unit, invariant, status-matrix, diff, purity & stress tests untuk solver.py (TC10, TC11)."""

from __future__ import annotations

import ast
from datetime import UTC, datetime
from pathlib import Path

import pytest

from app.services import solver as solver_module
from app.services.contracts import (
    Allocation,
    ExclusionRule,
    Fingerprint,
    PlanMode,
    ReviewDecision,
    SolverGroup,
    SolverInput,
    SolverShelter,
    SolverStageStatus,
    SolverVehicle,
)
from app.services.solver import (
    SolverFailedError,
    SolverInfeasibleError,
    SolverInputError,
    SolverNoSolutionError,
    _StageOutcome,
    compute_plan_diff,
    solve_allocation,
    validate_solver_result,
)

TS = datetime(2026, 12, 10, 10, 0, 0, tzinfo=UTC)
SERVICES_DIR = Path(__file__).resolve().parents[1] / "app" / "services"


def make_fp(inv_rev: int = 12, ass_rev: int = 3) -> Fingerprint:
    return Fingerprint(
        snapshot_content_hash="fixture-phase0-v1",
        inventory_revision=inv_rev,
        assessment_revision=ass_rev,
    )


def make_prd_demo_input(*, shelter2_eligible: bool = True) -> SolverInput:
    """Skenario ilustratif PRD & solver_result_mock.json: 120 sapi, 5 truk x 24, 2 shelter (60+40)."""
    return SolverInput(
        snapshot_id=4,
        assessment_id=7 if shelter2_eligible else 8,
        fingerprint=make_fp(12, 3 if shelter2_eligible else 4),
        groups=[
            SolverGroup(id=10, name="Kelompok A (simulasi)", verified_count=60, is_ready=True, is_eligible=True, priority=3),
            SolverGroup(id=11, name="Kelompok B (simulasi)", verified_count=40, is_ready=True, is_eligible=True, priority=2),
            SolverGroup(id=12, name="Kelompok C (simulasi)", verified_count=20, is_ready=True, is_eligible=True, priority=1),
        ],
        vehicles=[
            SolverVehicle(id=i, label=f"Truk 0{i} (simulasi)", capacity_per_trip=6, remaining_permitted_trips=4, is_available=True, is_eligible=True, compatible_species="sapi")
            for i in range(1, 6)
        ],
        shelters=[
            SolverShelter(id=1, name="Shelter A (simulasi)", remaining_capacity=60, is_verified=True, is_eligible=True, compatible_species="sapi"),
            SolverShelter(id=2, name="Shelter B (simulasi)", remaining_capacity=40, is_verified=True, is_eligible=shelter2_eligible, compatible_species="sapi"),
        ],
        exclusions=[],
    )


def test_prd_demo_scenario_exact_objectives_and_invariants() -> None:
    inp = make_prd_demo_input(shelter2_eligible=True)
    res = solve_allocation(inp, plan_mode=PlanMode.SIMULATION)

    assert res.solver_meta.overall_status == "OPTIMAL"
    assert res.solver_meta.stage1_allocation_status == SolverStageStatus.OPTIMAL
    assert res.solver_meta.stage2_priority_status == SolverStageStatus.OPTIMAL
    assert res.solver_meta.allocation_optimal is True
    assert res.solver_meta.priority_optimal_for_incumbent is True
    assert res.solver_meta.allocation_objective == 100
    assert res.solver_meta.priority_objective == 260
    assert "SIMULASI" in res.solver_meta.aggregate_capacity_disclaimer

    assert res.summary.total_livestock_all == 120
    assert res.summary.total_livestock_ready == 120
    assert res.summary.total_livestock_not_ready == 0
    assert res.summary.total_ready_eligible == 120
    assert res.summary.total_ready_excluded == 0
    assert res.summary.total_allocated == 100
    assert res.summary.total_unallocated_ready == 20
    assert res.summary.total_unallocated_all == 20
    assert res.summary.total_vehicle_capacity == 120
    assert res.summary.used_vehicle_capacity == 100
    assert res.summary.total_shelter_capacity == 100
    assert res.summary.used_shelter_capacity == 100
    assert res.summary.transport_shortfall == 0
    assert res.summary.shelter_shortfall == 20

    assert len(res.unallocated) == 1
    un = res.unallocated[0]
    assert un.group_id == 12
    assert un.unallocated_count == 20
    codes = {r.code for r in un.reasons}
    assert "SHELTER_CAPACITY_FULL" in codes
    assert "ALLOCATION_LIMITED_BY_CONSTRAINTS" in codes
    assert "LOWER_PRIORITY_PREEMPTED" not in codes


def test_reopt_scenario_and_compute_plan_diff() -> None:
    prev_input = make_prd_demo_input(shelter2_eligible=True)
    prev_result = solve_allocation(prev_input, plan_mode=PlanMode.SIMULATION)

    next_input = make_prd_demo_input(shelter2_eligible=False)
    next_result = solve_allocation(next_input, plan_mode=PlanMode.SIMULATION)

    assert next_result.summary.total_allocated == 60
    assert next_result.summary.shelter_shortfall == 60
    assert next_result.solver_meta.priority_objective == 180

    prev_decisions = [
        ReviewDecision(
            item_key="SHELTER:2",
            action="INCLUDE",
            priority=None,
            reason="Shelter B awal valid pada simulasi.",
            evidence_refs=["snapshot:4"],
            valid_until=TS,
        )
    ]
    next_decisions = [
        ReviewDecision(
            item_key="SHELTER:2",
            action="EXCLUDE",
            priority=None,
            reason="Petugas mencabut izin penggunaan dalam skenario latihan setelah meninjau bukti baru.",
            evidence_refs=["snapshot:5"],
            valid_until=TS,
        )
    ]

    diff = compute_plan_diff(
        parent_plan_id=5,
        prev_input=prev_input,
        prev_result=prev_result,
        next_input=next_input,
        next_result=next_result,
        prev_decisions=prev_decisions,
        next_decisions=next_decisions,
    )
    assert diff.parent_plan_id == 5
    assert diff.summary_delta.total_allocated_delta == -40
    assert diff.summary_delta.total_unallocated_ready_delta == 40
    assert diff.summary_delta.shelter_shortfall_delta == 40

    # Hanya Kelompok B berubah (-40); Kelompok A dan C UNCHANGED tidak masuk MVP
    assert len(diff.group_changes) == 1
    gc = diff.group_changes[0]
    assert gc.group_id == 11
    assert gc.prev_allocated == 40
    assert gc.next_allocated == 0
    assert gc.delta == -40
    assert gc.change_type == "REDUCED"

    assert len(diff.constraint_changes) == 1
    cc = diff.constraint_changes[0]
    assert cc.item_key == "SHELTER:2"
    assert cc.previous == "INCLUDE"
    assert cc.current == "EXCLUDE"
    assert "mencabut izin" in cc.reason


def test_diff_detects_added_removed_groups_and_exclusion_changes() -> None:
    prev_input = make_prd_demo_input(shelter2_eligible=True)
    prev_result = solve_allocation(prev_input)

    # Hapus group 12, tambah group 13, tambah exclusion rule
    next_groups = [*prev_input.groups[:2], SolverGroup(id=13, name="Kelompok D", verified_count=10, is_ready=True, is_eligible=True, priority=1)]
    rule = ExclusionRule(id=1, group_id=13, vehicle_id=None, shelter_id=2, reason="Akses ditutup.", updated_at=TS)
    next_input = prev_input.model_copy(update={"groups": next_groups, "exclusions": [rule]})
    next_result = solve_allocation(next_input)

    diff = compute_plan_diff(
        parent_plan_id=5,
        prev_input=prev_input,
        prev_result=prev_result,
        next_input=next_input,
        next_result=next_result,
    )
    by_id = {c.group_id: c for c in diff.group_changes}
    assert by_id[12].change_type == "REMOVED"
    assert by_id[13].change_type == "ADDED"
    assert any(c.item_key == "EXCLUSION:G=13:V=*:S=2" and c.current == "EXCLUDED" for c in diff.constraint_changes)


def test_hard_constraints_wildcards_not_ready_non_eligible_and_zero_capacity() -> None:
    inp = SolverInput(
        snapshot_id=4,
        assessment_id=9,
        fingerprint=make_fp(),
        groups=[
            SolverGroup(id=1, name="Ready Eligible", verified_count=30, is_ready=True, is_eligible=True, priority=3),
            SolverGroup(id=2, name="Not Ready", verified_count=15, is_ready=False, is_eligible=True, priority=3),
            SolverGroup(id=3, name="Ready Excluded", verified_count=10, is_ready=True, is_eligible=False, priority=None),
            SolverGroup(id=4, name="Blocked by Rule", verified_count=12, is_ready=True, is_eligible=True, priority=2),
        ],
        vehicles=[
            SolverVehicle(id=1, label="Truk Aktif", capacity_per_trip=5, remaining_permitted_trips=4, is_available=True, is_eligible=True, compatible_species="sapi"),  # cap 20
            SolverVehicle(id=2, label="Truk Zero Trip", capacity_per_trip=10, remaining_permitted_trips=0, is_available=True, is_eligible=True, compatible_species="sapi"),  # cap 0
            SolverVehicle(id=3, label="Truk Unavailable", capacity_per_trip=10, remaining_permitted_trips=5, is_available=False, is_eligible=True, compatible_species="sapi"),
            SolverVehicle(id=4, label="Truk Excluded", capacity_per_trip=10, remaining_permitted_trips=5, is_available=True, is_eligible=False, compatible_species="sapi"),
        ],
        shelters=[
            SolverShelter(id=1, name="Shelter Aktif", remaining_capacity=50, is_verified=True, is_eligible=True, compatible_species="sapi"),
            SolverShelter(id=2, name="Shelter Unverified", remaining_capacity=50, is_verified=False, is_eligible=True, compatible_species="sapi"),
        ],
        exclusions=[
            # Wildcard melarang group 4 ke semua vehicle & shelter
            ExclusionRule(id=1, group_id=4, vehicle_id=None, shelter_id=None, reason="Jalur kelompok 4 terputus.", updated_at=TS),
        ],
    )

    res = solve_allocation(inp)
    assert res.summary.total_livestock_all == 67
    assert res.summary.total_livestock_ready == 52
    assert res.summary.total_livestock_not_ready == 15
    assert res.summary.total_ready_eligible == 42
    assert res.summary.total_ready_excluded == 10
    assert res.summary.total_vehicle_capacity == 20
    assert res.summary.total_shelter_capacity == 50
    assert res.summary.total_allocated == 20
    assert res.summary.transport_shortfall == 22
    assert res.summary.shelter_shortfall == 0

    un_map = {u.group_id: u for u in res.unallocated}
    assert "VEHICLE_CAPACITY_FULL" in {r.code for r in un_map[1].reasons}
    assert un_map[2].priority is None
    assert "GROUP_NOT_READY" in {r.code for r in un_map[2].reasons}
    assert un_map[3].priority is None
    assert "GROUP_NOT_AUTHORIZED" in {r.code for r in un_map[3].reasons}
    assert "EXCLUDED_BY_RULE" in {r.code for r in un_map[4].reasons}


def test_zero_active_combinations_returns_honest_zero_allocation_with_reasons() -> None:
    inp = SolverInput(
        snapshot_id=4,
        assessment_id=10,
        fingerprint=make_fp(),
        groups=[SolverGroup(id=1, name="G1", verified_count=10, is_ready=True, is_eligible=True, priority=3)],
        vehicles=[],
        shelters=[],
        exclusions=[],
    )
    res = solve_allocation(inp)
    assert res.solver_meta.overall_status == "OPTIMAL"
    assert res.summary.total_allocated == 0
    assert res.allocations == []
    codes = {r.code for r in res.unallocated[0].reasons}
    assert {"NO_AVAILABLE_VEHICLE", "NO_VERIFIED_SHELTER"}.issubset(codes)


def test_stage_status_matrix_fallback_and_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    inp = make_prd_demo_input(shelter2_eligible=True)
    # 1. Stage 1 FEASIBLE + Stage 2 UNKNOWN -> fallback ke incumbent stage 1, overall FEASIBLE
    fake_stage1 = {(10, 1, 1): 24, (10, 2, 1): 24}
    outcomes = iter(
        [
            _StageOutcome(status=SolverStageStatus.FEASIBLE, values=fake_stage1),
            _StageOutcome(status=SolverStageStatus.UNKNOWN, values=None),
        ]
    )
    monkeypatch.setattr(solver_module, "_run_cpsat_stage", lambda *a, **kw: next(outcomes))
    res = solve_allocation(inp)
    assert res.solver_meta.overall_status == "FEASIBLE"
    assert res.solver_meta.allocation_optimal is False
    assert res.solver_meta.priority_optimal_for_incumbent is False
    assert res.solver_meta.allocation_objective == 48
    assert res.solver_meta.priority_objective == 48 * 3

    # 2. Stage 1 FEASIBLE + Stage 2 OPTIMAL -> overall FEASIBLE (optimum hanya utk incumbent)
    outcomes2 = iter(
        [
            _StageOutcome(status=SolverStageStatus.FEASIBLE, values=fake_stage1),
            _StageOutcome(status=SolverStageStatus.OPTIMAL, values=fake_stage1),
        ]
    )
    monkeypatch.setattr(solver_module, "_run_cpsat_stage", lambda *a, **kw: next(outcomes2))
    res2 = solve_allocation(inp)
    assert res2.solver_meta.overall_status == "FEASIBLE"
    assert res2.solver_meta.allocation_optimal is False
    assert res2.solver_meta.priority_optimal_for_incumbent is True

    # 3. Stage 1 UNKNOWN -> SolverNoSolutionError (503)
    monkeypatch.setattr(
        solver_module,
        "_run_cpsat_stage",
        lambda *a, **kw: _StageOutcome(status=SolverStageStatus.UNKNOWN, values=None),
    )
    with pytest.raises(SolverNoSolutionError) as exc_no_sol:
        solve_allocation(inp)
    assert exc_no_sol.value.code == "SOLVER_NO_SOLUTION"

    # 4. Stage 1 INFEASIBLE -> SolverInfeasibleError (409)
    monkeypatch.setattr(
        solver_module,
        "_run_cpsat_stage",
        lambda *a, **kw: _StageOutcome(status=SolverStageStatus.INFEASIBLE, values=None),
    )
    with pytest.raises(SolverInfeasibleError) as exc_inf:
        solve_allocation(inp)
    assert exc_inf.value.code == "SOLVER_INFEASIBLE"

    # 5. Stage 1 OPTIMAL + Stage 2 INFEASIBLE -> SolverFailedError (500 inkonsistensi)
    outcomes5 = iter(
        [
            _StageOutcome(status=SolverStageStatus.OPTIMAL, values=fake_stage1),
            _StageOutcome(status=SolverStageStatus.INFEASIBLE, values=None),
        ]
    )
    monkeypatch.setattr(solver_module, "_run_cpsat_stage", lambda *a, **kw: next(outcomes5))
    with pytest.raises(SolverFailedError) as exc_fail:
        solve_allocation(inp)
    assert exc_fail.value.code == "SOLVER_FAILED"


def test_invalid_inputs_and_post_solve_invariant_guard() -> None:
    inp = make_prd_demo_input()
    # Ready+eligible tanpa priority -> SolverInputError
    bad_group = inp.groups[0].model_copy(update={"priority": None})
    with pytest.raises(SolverInputError):
        solve_allocation(inp.model_copy(update={"groups": [bad_group]}))

    # Duplicate ID -> SolverInputError
    with pytest.raises(SolverInputError):
        solve_allocation(inp.model_copy(update={"groups": [inp.groups[0], inp.groups[0]]}))

    # Post-solve invariant verifier mendeteksi alokasi korup
    valid_res = solve_allocation(inp)
    tampered = valid_res.model_copy(
        update={
            "allocations": [
                *valid_res.allocations,
                Allocation(
                    group_id=12,
                    group_name="Kelompok C (simulasi)",
                    vehicle_id=5,
                    vehicle_label="Truk 05 (simulasi)",
                    shelter_id=2,
                    shelter_name="Shelter B (simulasi)",
                    count=99,
                ),
            ]
        }
    )
    with pytest.raises(SolverFailedError):
        validate_solver_result(inp, tampered)


def test_determinism_under_shuffled_input_order() -> None:
    inp_a = make_prd_demo_input()
    inp_b = inp_a.model_copy(
        update={
            "groups": list(reversed(inp_a.groups)),
            "vehicles": list(reversed(inp_a.vehicles)),
            "shelters": list(reversed(inp_a.shelters)),
        }
    )
    res_a = solve_allocation(inp_a)
    res_b = solve_allocation(inp_b)
    assert res_a.allocations == res_b.allocations
    assert res_a.summary == res_b.summary
    assert res_a.solver_meta.allocation_objective == res_b.solver_meta.allocation_objective
    assert res_a.solver_meta.priority_objective == res_b.solver_meta.priority_objective


def test_mvp_max_bounds_stress_50x10x10_with_200_exclusions() -> None:
    groups = [
        SolverGroup(
            id=i,
            name=f"Kelompok {i}",
            verified_count=10 + (i % 7),
            is_ready=True,
            is_eligible=True,
            priority=(i % 3) + 1,  # type: ignore[arg-type]
        )
        for i in range(1, 51)
    ]
    vehicles = [
        SolverVehicle(
            id=v,
            label=f"Truk {v}",
            capacity_per_trip=8,
            remaining_permitted_trips=7,
            is_available=True,
            is_eligible=True,
            compatible_species="sapi",
        )
        for v in range(1, 11)
    ]
    shelters = [
        SolverShelter(
            id=s,
            name=f"Shelter {s}",
            remaining_capacity=50,
            is_verified=True,
            is_eligible=True,
            compatible_species="sapi",
        )
        for s in range(1, 11)
    ]
    exclusions = [
        ExclusionRule(
            id=idx,
            group_id=(idx % 50) + 1,
            vehicle_id=((idx * 3) % 10) + 1,
            shelter_id=((idx * 7) % 10) + 1,
            reason="Simulasi stress test.",
            updated_at=TS,
        )
        for idx in range(1, 201)
    ]
    inp = SolverInput(
        snapshot_id=4,
        assessment_id=99,
        fingerprint=make_fp(),
        groups=groups,
        vehicles=vehicles,
        shelters=shelters,
        exclusions=exclusions,
    )
    res = solve_allocation(inp, plan_mode=PlanMode.OPERATIONAL)
    assert res.solver_meta.overall_status in {"OPTIMAL", "FEASIBLE"}
    assert res.solver_meta.solve_time_ms < 5000
    assert res.summary.total_allocated == 500
    assert "SIMULASI" not in res.solver_meta.aggregate_capacity_disclaimer


def test_pure_engine_modules_have_no_orm_fastapi_or_network_imports() -> None:
    forbidden = {"sqlalchemy", "fastapi", "starlette", "httpx", "urllib", "requests", "socket"}
    for filename in ("location_evidence.py", "extractor.py", "solver.py"):
        tree = ast.parse((SERVICES_DIR / filename).read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    root = alias.name.split(".")[0]
                    assert root not in forbidden, f"{filename} mengimpor modul terlarang: {alias.name}"
            elif isinstance(node, ast.ImportFrom) and node.module:
                root = node.module.split(".")[0]
                assert root not in forbidden, f"{filename} mengimpor modul terlarang: {node.module}"
                assert not node.module.startswith(("app.models", "app.database", "app.config")), (
                    f"{filename} bergantung pada {node.module}"
                )


def test_seed_simulation_dataset_matches_prd_solver_and_extractor_scenarios() -> None:
    from types import SimpleNamespace

    from app.config import get_settings
    from app.seed import (
        SEED_GROUPS,
        SEED_SHELTERS,
        SEED_VEHICLES,
        _build_seed_snapshot_payload,
        assert_simulation_mode_only,
    )
    from app.services.extractor import extract_text_highlights

    # Guard mode simulasi lulus pada config default, menolak LIVE/OPERATIONAL
    assert_simulation_mode_only(get_settings())
    with pytest.raises(RuntimeError):
        assert_simulation_mode_only(
            SimpleNamespace(
                use_magma_mock=False,
                magma_source_mode="LIVE",
                inventory_source_mode="VERIFIED_FIELD",
                plan_mode="OPERATIONAL",
            )  # type: ignore[arg-type]
        )

    # Snapshot seed lolos ekstraksi regex exact span
    payload, source_meta = _build_seed_snapshot_payload("DEMO-MERAPI")
    assert source_meta["attribution"] is None
    assert "SIMULASI" in source_meta["source_label"]
    highlights, max_km = extract_text_highlights(payload["recommendation_text"])
    assert max_km == 7.0
    for hl in highlights:
        assert payload["recommendation_text"][hl.start_idx : hl.end_idx] == hl.text

    # Dataset seed langsung menghasilkan skenario PRD 120 -> 100 (priority 260)
    seed_input = SolverInput(
        snapshot_id=1,
        assessment_id=1,
        fingerprint=make_fp(),
        groups=[
            SolverGroup(
                id=idx,
                name=g["name"],
                verified_count=g["verified_count"],
                is_ready=g["is_ready"],
                is_eligible=True,
                priority=g["priority"],
            )
            for idx, g in enumerate(SEED_GROUPS, start=1)
        ],
        vehicles=[
            SolverVehicle(
                id=idx,
                label=v["label"],
                capacity_per_trip=v["capacity_per_trip"],
                remaining_permitted_trips=v["remaining_permitted_trips"],
                is_available=v["is_available"],
                is_eligible=True,
                compatible_species=v["compatible_species"],
            )
            for idx, v in enumerate(SEED_VEHICLES, start=1)
        ],
        shelters=[
            SolverShelter(
                id=idx,
                name=s["name"],
                remaining_capacity=s["remaining_capacity"],
                is_verified=s["is_verified"],
                is_eligible=True,
                compatible_species=s["compatible_species"],
            )
            for idx, s in enumerate(SEED_SHELTERS, start=1)
        ],
        exclusions=[],
    )
    res = solve_allocation(seed_input, plan_mode=PlanMode.SIMULATION)
    assert res.solver_meta.overall_status == "OPTIMAL"
    assert res.summary.total_allocated == 100
    assert res.summary.shelter_shortfall == 20
    assert res.solver_meta.priority_objective == 260
