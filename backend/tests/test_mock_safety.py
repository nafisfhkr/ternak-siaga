import json
from pathlib import Path

from app.services.contracts import LivestockGroup, LocationEvidence, MagmaSnapshot, Shelter, Vehicle


FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"


def test_fixtures_are_synthetic_and_valid() -> None:
    magma = MagmaSnapshot.model_validate_json((FIXTURES / "magma_mock.json").read_text(encoding="utf-8"))
    location = LocationEvidence.model_validate_json((FIXTURES / "location_awareness_mock.json").read_text(encoding="utf-8"))
    inventory = json.loads((FIXTURES / "inventory_mock.json").read_text(encoding="utf-8"))
    assert magma.source.attribution is None
    assert magma.status_level is magma.recommendation_text is None
    assert magma.plan_mode == "SIMULATION"
    assert location.status == "UNKNOWN" and location.needs_operator_review
    assert "SIMULASI" in inventory["source_label"]
    for key, dto in (("groups", LivestockGroup), ("vehicles", Vehicle), ("shelters", Shelter)):
        for item in inventory[key]:
            dto.model_validate(item)
