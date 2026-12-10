from app.models import LivestockGroup, LocationAssessment
from app.services.location_awareness import LocationAwarenessService


def add_group(session, *, group_id=None):
    group = LivestockGroup(
        id=group_id,
        volcano_code="DEMO-MERAPI",
        inventory_source_mode="SIMULATION",
        group_code="G-LOC",
        name="Kelompok Lokasi",
        species="sapi",
        lat=-7.58,
        lng=110.45,
        verified_count=10,
        is_ready=True,
        priority=2,
    )
    session.add(group)
    session.commit()
    return group


def test_disabled_location_refresh_is_unknown_and_persists(db_session, test_settings):
    group = add_group(db_session)
    result = LocationAwarenessService(db_session, test_settings).refresh(
        [{"entity_type": "GROUP", "entity_id": group.id}]
    )
    evidence = result["items"][0]
    assert result["invalidated_plan_ids"] == []
    assert evidence["status"] == "UNKNOWN"
    assert evidence["needs_operator_review"] is True
    assert db_session.query(LocationAssessment).count() == 1


def test_duplicate_entities_are_deduplicated_and_cache_is_reused(db_session, test_settings):
    group = add_group(db_session)
    service = LocationAwarenessService(db_session, test_settings)
    first = service.refresh(
        [
            {"entity_type": "GROUP", "entity_id": group.id},
            {"entity_type": "GROUP", "entity_id": group.id},
        ]
    )
    second = service.refresh([{"entity_type": "GROUP", "entity_id": group.id}])
    assert first["total"] == second["total"] == 1
    assert first["items"][0]["id"] == second["items"][0]["id"]
    assert db_session.query(LocationAssessment).count() == 1


def test_unknown_entity_is_rejected_outside_scope(db_session, test_settings):
    from app.errors import ApiError

    try:
        LocationAwarenessService(db_session, test_settings).refresh(
            [{"entity_type": "GROUP", "entity_id": 999999}]
        )
    except ApiError as exc:
        assert exc.status_code == 404
    else:
        raise AssertionError("missing entity must be rejected")
