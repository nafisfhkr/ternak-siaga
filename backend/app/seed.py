"""Idempotent simulation seeder untuk development & demo lokal TernakSiaga.

PERINGATAN KEAMANAN:
- Modul ini HANYA boleh dijalankan pada mode simulasi (``USE_MAGMA_MOCK=true``,
  ``MAGMA_SOURCE_MODE=MOCK``, ``INVENTORY_SOURCE_MODE=SIMULATION``).
- Seluruh data bersifat sintetis dan berlabel ``SIMULASI``; bukan data resmi PVMBG.
- Tidak ada kredensial produksi yang di-hardcode. Password user lokal disediakan
  via argumen fungsi atau env ``SEED_OPERATOR_PASSWORD`` dan ``SEED_COORDINATOR_PASSWORD``.

Penggunaan CLI dari direktori ``backend/``:
    SEED_OPERATOR_PASSWORD=... SEED_COORDINATOR_PASSWORD=... python -m app.seed
    python -m app.seed --inventory-only
"""

from __future__ import annotations

import argparse
import os
import sys
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import SessionLocal
from app.models import (
    LivestockGroup,
    MagmaSnapshot,
    PlanningState,
    Shelter,
    User,
    Vehicle,
)

# Parameter Argon2 sesuai docs/PRD.md §1
_PASSWORD_HASHER = PasswordHash(
    (Argon2Hasher(memory_cost=19456, time_cost=2, parallelism=1),)
)

SEED_SNAPSHOT_CONTENT_HASH = "fixture-seed-v1"
SEED_SNAPSHOT_TIMESTAMP = datetime(2026, 12, 10, 5, 55, 0, tzinfo=UTC)

# Skenario ilustratif PRD: 120 sapi siap, 5 truk x 24 = 120, 2 shelter (60 + 40 = 100)
SEED_GROUPS: tuple[dict[str, Any], ...] = (
    {
        "group_code": "KLP-DEMO-01",
        "name": "Kelompok Ternak A (simulasi)",
        "species": "sapi",
        "lat": -7.5800,
        "lng": 110.4457,
        "verified_count": 60,
        "is_ready": True,
        "priority": 3,
    },
    {
        "group_code": "KLP-DEMO-02",
        "name": "Kelompok Ternak B (simulasi)",
        "species": "sapi",
        "lat": -7.5950,
        "lng": 110.4350,
        "verified_count": 40,
        "is_ready": True,
        "priority": 2,
    },
    {
        "group_code": "KLP-DEMO-03",
        "name": "Kelompok Ternak C (simulasi)",
        "species": "sapi",
        "lat": -7.6100,
        "lng": 110.4600,
        "verified_count": 20,
        "is_ready": True,
        "priority": 1,
    },
)

SEED_VEHICLES: tuple[dict[str, Any], ...] = tuple(
    {
        "label": f"Truk 0{idx} (simulasi)",
        "compatible_species": "sapi",
        "capacity_per_trip": 6,
        "remaining_permitted_trips": 4,
        "is_available": True,
    }
    for idx in range(1, 6)
)

SEED_SHELTERS: tuple[dict[str, Any], ...] = (
    {
        "name": "Shelter A (simulasi)",
        "compatible_species": "sapi",
        "lat": -7.6600,
        "lng": 110.4200,
        "remaining_capacity": 60,
        "is_verified": True,
    },
    {
        "name": "Shelter B (simulasi)",
        "compatible_species": "sapi",
        "lat": -7.6750,
        "lng": 110.4700,
        "remaining_capacity": 40,
        "is_verified": True,
    },
)

MIN_SEED_PASSWORD_LEN = 8


@dataclass(frozen=True)
class SeedSummary:
    volcano_code: str
    users_created: int
    snapshots_created: int
    groups_created: int
    vehicles_created: int
    shelters_created: int
    planning_state_created: bool


def assert_simulation_mode_only(settings: Settings) -> None:
    """Fail-closed guard: tolak seeding di luar mode MOCK + SIMULATION."""
    if (
        not settings.use_magma_mock
        or settings.magma_source_mode != "MOCK"
        or settings.inventory_source_mode != "SIMULATION"
        or settings.plan_mode != "SIMULATION"
    ):
        raise RuntimeError(
            "Seed simulasi dilarang di luar konfigurasi USE_MAGMA_MOCK=true, "
            "MAGMA_SOURCE_MODE=MOCK, INVENTORY_SOURCE_MODE=SIMULATION."
        )


def _hash_password(password: str, *, label: str) -> str:
    if len(password) < MIN_SEED_PASSWORD_LEN:
        raise ValueError(
            f"Password seed untuk {label} minimal {MIN_SEED_PASSWORD_LEN} karakter."
        )
    return _PASSWORD_HASHER.hash(password)


def _build_seed_snapshot_payload(volcano_code: str) -> tuple[dict[str, Any], dict[str, Any]]:
    ts_iso = SEED_SNAPSHOT_TIMESTAMP.isoformat().replace("+00:00", "Z")
    source_meta: dict[str, Any] = {
        "magma_source_mode": "MOCK",
        "freshness": "FRESH",
        "attribution": None,
        "source_label": "SIMULASI — bukan data resmi MAGMA",
        "source_ref": "fixture:seed-v1",
        "published_at": None,
        "fetched_at": ts_iso,
        "last_checked_at": ts_iso,
        "sync_status": "OK",
        "disclaimer": (
            "TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak "
            "menerbitkan perintah evakuasi otomatis."
        ),
    }
    normalized_payload: dict[str, Any] = {
        "volcano_code": volcano_code,
        "volcano_name": "Gunung pilot (simulasi)",
        "volcano_lat": -7.5407,
        "volcano_lng": 110.4457,
        "status_level": None,
        "recommendation_text": (
            "SIMULASI (contoh fiktif): tinjau lokasi sektor selatan sejauh 5 km "
            "dan sungai A sejauh 7 km."
        ),
        "geometry_geojson": None,
    }
    return normalized_payload, source_meta


def seed_simulation_data(
    session: Session,
    *,
    volcano_code: str = "DEMO-MERAPI",
    operator_password: str | None = None,
    coordinator_password: str | None = None,
    seed_users: bool = True,
) -> SeedSummary:
    """Seed data simulasi secara idempotent ke database lokal/test."""
    users_created = 0
    if seed_users:
        op_pw = operator_password or os.environ.get("SEED_OPERATOR_PASSWORD")
        coord_pw = coordinator_password or os.environ.get("SEED_COORDINATOR_PASSWORD")
        if not op_pw or not coord_pw:
            raise ValueError(
                "Password seed belum disetel. Berikan argumen operator_password & "
                "coordinator_password, setel env SEED_OPERATOR_PASSWORD & "
                "SEED_COORDINATOR_PASSWORD, atau gunakan seed_users=False."
            )
        staff_specs = (
            ("operator_merapi", op_pw, "operator"),
            ("koordinator_merapi", coord_pw, "coordinator"),
        )
        for username, raw_pw, role in staff_specs:
            existing_user = session.execute(
                select(User).where(User.username == username)
            ).scalar_one_or_none()
            if existing_user is None:
                session.add(
                    User(
                        username=username,
                        password_hash=_hash_password(raw_pw, label=username),
                        role=role,
                        active=True,
                    )
                )
                users_created += 1

    snapshots_created = 0
    snapshot = session.execute(
        select(MagmaSnapshot).where(
            MagmaSnapshot.volcano_code == volcano_code,
            MagmaSnapshot.content_hash == SEED_SNAPSHOT_CONTENT_HASH,
            MagmaSnapshot.magma_source_mode == "MOCK",
            MagmaSnapshot.plan_mode == "SIMULATION",
        )
    ).scalar_one_or_none()
    if snapshot is None:
        normalized_payload, source_meta = _build_seed_snapshot_payload(volcano_code)
        snapshot = MagmaSnapshot(
            volcano_code=volcano_code,
            content_hash=SEED_SNAPSHOT_CONTENT_HASH,
            normalized_payload=normalized_payload,
            source_meta=source_meta,
            magma_source_mode="MOCK",
            inventory_source_mode="SIMULATION",
            plan_mode="SIMULATION",
            fetched_at=SEED_SNAPSHOT_TIMESTAMP,
        )
        session.add(snapshot)
        session.flush()
        snapshots_created = 1

    groups_created = 0
    for spec in SEED_GROUPS:
        existing_group = session.execute(
            select(LivestockGroup).where(
                LivestockGroup.volcano_code == volcano_code,
                LivestockGroup.inventory_source_mode == "SIMULATION",
                LivestockGroup.group_code == spec["group_code"],
            )
        ).scalar_one_or_none()
        if existing_group is None:
            session.add(
                LivestockGroup(
                    volcano_code=volcano_code,
                    inventory_source_mode="SIMULATION",
                    staging=None,
                    staging_revision=0,
                    auth_version=0,
                    **spec,
                )
            )
            groups_created += 1

    vehicles_created = 0
    for spec in SEED_VEHICLES:
        existing_vehicle = session.execute(
            select(Vehicle).where(
                Vehicle.volcano_code == volcano_code,
                Vehicle.inventory_source_mode == "SIMULATION",
                Vehicle.label == spec["label"],
            )
        ).scalar_one_or_none()
        if existing_vehicle is None:
            session.add(
                Vehicle(
                    volcano_code=volcano_code,
                    inventory_source_mode="SIMULATION",
                    **spec,
                )
            )
            vehicles_created += 1

    shelters_created = 0
    for spec in SEED_SHELTERS:
        existing_shelter = session.execute(
            select(Shelter).where(
                Shelter.volcano_code == volcano_code,
                Shelter.inventory_source_mode == "SIMULATION",
                Shelter.name == spec["name"],
            )
        ).scalar_one_or_none()
        if existing_shelter is None:
            session.add(
                Shelter(
                    volcano_code=volcano_code,
                    inventory_source_mode="SIMULATION",
                    **spec,
                )
            )
            shelters_created += 1

    planning_state_created = False
    state = session.execute(
        select(PlanningState).where(
            PlanningState.volcano_code == volcano_code,
            PlanningState.plan_mode == "SIMULATION",
        )
    ).scalar_one_or_none()
    if state is None:
        session.add(
            PlanningState(
                volcano_code=volcano_code,
                plan_mode="SIMULATION",
                current_snapshot_id=snapshot.id,
                snapshot_content_hash=snapshot.content_hash,
                inventory_revision=1,
                assessment_revision=0,
                current_assessment_id=None,
            )
        )
        planning_state_created = True

    session.commit()
    return SeedSummary(
        volcano_code=volcano_code,
        users_created=users_created,
        snapshots_created=snapshots_created,
        groups_created=groups_created,
        vehicles_created=vehicles_created,
        shelters_created=shelters_created,
        planning_state_created=planning_state_created,
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Idempotent simulation seeder untuk TernakSiaga (MOCK + SIMULATION only)."
    )
    parser.add_argument(
        "--inventory-only",
        action="store_true",
        help="Seed snapshot, inventaris, dan planning_state tanpa membuat akun staff.",
    )
    args = parser.parse_args(argv)

    settings = get_settings()
    assert_simulation_mode_only(settings)

    with SessionLocal() as session:
        summary = seed_simulation_data(
            session,
            volcano_code=settings.default_volcano_code,
            seed_users=not args.inventory_only,
        )

    print(
        f"Seed simulasi selesai untuk {summary.volcano_code}: "
        f"users=+{summary.users_created}, snapshots=+{summary.snapshots_created}, "
        f"groups=+{summary.groups_created}, vehicles=+{summary.vehicles_created}, "
        f"shelters=+{summary.shelters_created}, "
        f"planning_state_created={summary.planning_state_created}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())


__all__ = [
    "SEED_GROUPS",
    "SEED_SHELTERS",
    "SEED_SNAPSHOT_CONTENT_HASH",
    "SEED_VEHICLES",
    "SeedSummary",
    "assert_simulation_mode_only",
    "seed_simulation_data",
]
