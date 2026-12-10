"""Nafis-side bridge to Echa's planning boundary.

This module contains no planning business logic. Production mutation paths must
receive a concrete boundary; tests may inject a deterministic test double.
"""

from app.errors import ApiError
from app.services.planning_state import (
    LocationEvidenceChange,
    PlanningStateBoundary,
    SnapshotChange,
)


class PlanningIntegration:
    def __init__(self, boundary: PlanningStateBoundary | None):
        self.boundary = boundary

    def apply_snapshot(self, change: SnapshotChange) -> bool:
        if not change.material:
            return False
        if self.boundary is None:
            raise ApiError(503, "PLANNING_UNAVAILABLE", "Invalidasi planning atomik belum tersedia.")
        return self.boundary.apply_changes(change, None)

    def apply_location(self, change: LocationEvidenceChange) -> bool:
        if not change.material:
            return False
        if self.boundary is None:
            raise ApiError(503, "PLANNING_UNAVAILABLE", "Invalidasi planning atomik belum tersedia.")
        return self.boundary.apply_changes(None, change)

