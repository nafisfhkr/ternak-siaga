import pytest
from app.errors import ApiError
from app.services.planning_integration import PlanningIntegration
from app.services.planning_state import LocationEvidenceChange, SnapshotChange


class BoundaryDouble:
    def __init__(self):
        self.calls = []

    def apply_changes(self, snapshot, location):
        self.calls.append((snapshot, location))
        return True


def snapshot_change(material=True):
    return SnapshotChange("DEMO-MERAPI", "SIMULATION", 4, "hash-v2", material)


def test_material_change_requires_concrete_boundary():
    with pytest.raises(ApiError) as exc:
        PlanningIntegration(None).apply_snapshot(snapshot_change())
    assert exc.value.code == "PLANNING_UNAVAILABLE"


def test_identical_or_nonmaterial_change_is_ignored_without_boundary():
    integration = PlanningIntegration(None)
    assert integration.apply_snapshot(snapshot_change(material=False)) is False
    assert integration.apply_location(LocationEvidenceChange("GROUP", 1, False, "loc:1")) is False


def test_boundary_receives_scoped_material_changes():
    boundary = BoundaryDouble()
    integration = PlanningIntegration(boundary)
    assert integration.apply_snapshot(snapshot_change()) is True
    assert integration.apply_location(LocationEvidenceChange("GROUP", 10, True, "loc:10")) is True
    assert boundary.calls[0][0].volcano_code == "DEMO-MERAPI"
    assert boundary.calls[1][1].entity_id == 10
