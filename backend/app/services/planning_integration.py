"""Nafis-side bridge to Echa's planning boundary.

This module contains no planning business logic. Production mutation paths must
receive a concrete boundary; tests may inject a deterministic test double.

The current Echa-owned Protocol returns only ``bool``. Until the proposed
``PlanningChangeResult`` is approved, this bridge accepts either a bool or an
object/dict exposing ``invalidated_plan_ids`` and records the real IDs so the
adapter never fabricates an empty list after a real invalidation.
"""

from __future__ import annotations

from typing import Any

from app.errors import ApiError
from app.services.planning_state import (
    LocationEvidenceChange,
    PlanningStateBoundary,
    SnapshotChange,
)


class PlanningIntegration:
    def __init__(self, boundary: PlanningStateBoundary | None):
        self.boundary = boundary
        self.last_invalidated_plan_ids: list[int] = []

    @staticmethod
    def _extract_ids(result: Any) -> list[int]:
        if isinstance(result, bool):
            return []
        if isinstance(result, dict):
            raw = result.get("invalidated_plan_ids", [])
        else:
            raw = getattr(result, "invalidated_plan_ids", [])
        if isinstance(raw, (str, bytes)):
            return []
        try:
            return [int(value) for value in raw]
        except (TypeError, ValueError):
            return []

    def _apply(self, snapshot: SnapshotChange | None, location: LocationEvidenceChange | None) -> bool:
        self.last_invalidated_plan_ids = []
        if self.boundary is None:
            raise ApiError(
                503,
                "PLANNING_UNAVAILABLE",
                "Invalidasi planning atomik belum tersedia.",
            )
        result = self.boundary.apply_changes(snapshot, location)
        self.last_invalidated_plan_ids = self._extract_ids(result)
        changed = getattr(result, "changed", result if isinstance(result, bool) else False)
        return bool(changed or self.last_invalidated_plan_ids)

    def apply_snapshot(self, change: SnapshotChange) -> bool:
        if not change.material:
            return False
        return self._apply(change, None)

    def apply_location(self, change: LocationEvidenceChange) -> bool:
        if not change.material:
            return False
        return self._apply(None, change)

    def drain_invalidated_plan_ids(self) -> list[int]:
        ids = list(self.last_invalidated_plan_ids)
        self.last_invalidated_plan_ids = []
        return ids
