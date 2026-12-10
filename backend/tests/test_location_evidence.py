"""Unit & contract tests untuk backend/app/services/location_evidence.py (TC03, TC04)."""

from datetime import UTC, datetime

import pytest

from app.services.contracts import (
    Freshness,
    KrbRecord,
    MagmaSourceMode,
    SourceMeta,
)
from app.services.location_evidence import (
    build_unknown_location_evidence,
    interpret_location_evidence,
    is_location_evidence_material_change,
)


def make_source(
    *,
    mode: MagmaSourceMode = MagmaSourceMode.MOCK,
    freshness: Freshness = Freshness.FRESH,
    sync_status: str = "OK",
    fetched_at: datetime | None = None,
) -> SourceMeta:
    ts = fetched_at or datetime(2026, 12, 10, 6, 0, 0, tzinfo=UTC)
    return SourceMeta(
        magma_source_mode=mode,
        freshness=freshness,
        attribution=None if mode == MagmaSourceMode.MOCK else "MAGMA Indonesia, PVMBG",
        source_label=(
            "SIMULASI — bukan data resmi MAGMA"
            if mode == MagmaSourceMode.MOCK
            else "MAGMA Indonesia, PVMBG"
        ),
        source_ref="fixture:loc-v1" if mode == MagmaSourceMode.MOCK else "magma:loc",
        published_at=None,
        fetched_at=ts,
        last_checked_at=ts,
        sync_status=sync_status,
        disclaimer="TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis.",
    )


def test_valid_pilot_krb_records_return_available_and_preserve_labels() -> None:
    records = [
        KrbRecord(label="KRB III", volcano_code="DEMO-MERAPI", layer_ref="krb:v1"),
        KrbRecord(label="KRB II", volcano_code="demo-merapi", layer_ref="krb:v1"),
        KrbRecord(label="KRB III", volcano_code="DEMO-MERAPI", layer_ref="krb:v1"),  # duplicate
    ]
    ev = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=records,
        source=make_source(mode=MagmaSourceMode.LIVE),
        evidence_id=101,
    )
    assert ev.status == "AVAILABLE"
    assert ev.needs_operator_review is True
    assert ev.id == 101
    assert [r.label for r in ev.krb_records] == ["KRB II", "KRB III"]
    assert "bukan rekomendasi" in ev.note.lower()
    assert "hard constraint otomatis" in ev.note.lower()


def test_empty_or_no_coverage_returns_unknown_not_safe() -> None:
    ev = interpret_location_evidence(
        entity_type="SHELTER",
        entity_id=1,
        lat=-7.66,
        lng=110.42,
        pilot_volcano_code="DEMO-MERAPI",
        records=[],
        source=make_source(),
    )
    assert ev.status == "UNKNOWN"
    assert ev.krb_records == []
    assert ev.needs_operator_review is True
    assert "bukan jaminan" in ev.note.lower()
    assert ev.note.startswith("SIMULASI:")


def test_disabled_or_missing_source_returns_unknown() -> None:
    ev = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=[KrbRecord(label="KRB III", volcano_code="DEMO-MERAPI", layer_ref="krb:v1")],
        source=None,
    )
    assert ev.status == "UNKNOWN"
    assert ev.krb_records == []
    assert ev.source is None
    assert ev.needs_operator_review is True


@pytest.mark.parametrize(
    ("freshness", "sync_status"),
    [
        (Freshness.STALE, "OK"),
        (Freshness.UNAVAILABLE, "ERROR"),
        (Freshness.FRESH, "ERROR"),
        (Freshness.FRESH, "NOT_CHECKED"),
    ],
)
def test_stale_or_failed_source_forces_unknown_manual_review(
    freshness: Freshness, sync_status: str
) -> None:
    ev = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=[KrbRecord(label="KRB III", volcano_code="DEMO-MERAPI", layer_ref="krb:v1")],
        source=make_source(freshness=freshness, sync_status=sync_status),
    )
    assert ev.status == "UNKNOWN"
    assert ev.krb_records == []
    assert ev.needs_operator_review is True
    assert ev.source is not None and ev.source.freshness == freshness


def test_other_volcano_records_are_not_linked_to_pilot() -> None:
    ev = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=[KrbRecord(label="KRB III", volcano_code="OTHER-VOLCANO", layer_ref="krb:v1")],
        source=make_source(mode=MagmaSourceMode.LIVE),
    )
    assert ev.status == "UNKNOWN"
    assert ev.krb_records == []
    assert "selain pilot" in ev.note.lower()


def test_pilot_record_ignores_other_volcano_but_rejects_unverified_identity() -> None:
    # Pilot + gunung lain eksplisit -> hanya pilot yang dipakai
    ev_filtered = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=[
            KrbRecord(label="KRB II", volcano_code="DEMO-MERAPI", layer_ref="krb:v1"),
            KrbRecord(label="KRB III", volcano_code="OTHER-VOLCANO", layer_ref="krb:v1"),
        ],
        source=make_source(mode=MagmaSourceMode.LIVE),
    )
    assert ev_filtered.status == "AVAILABLE"
    assert len(ev_filtered.krb_records) == 1
    assert ev_filtered.krb_records[0].volcano_code == "DEMO-MERAPI"

    # Ada record tanpa volcano_code (unverified identity) -> ambigu -> UNKNOWN
    ev_ambig = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=[
            KrbRecord(label="KRB II", volcano_code="DEMO-MERAPI", layer_ref="krb:v1"),
            KrbRecord(label="KRB III", volcano_code=None, layer_ref="krb:v1"),
        ],
        source=make_source(mode=MagmaSourceMode.LIVE),
    )
    assert ev_ambig.status == "UNKNOWN"
    assert ev_ambig.krb_records == []


def test_ambiguous_or_error_or_out_of_bounds_returns_unknown() -> None:
    src = make_source()
    rec = [KrbRecord(label="KRB III", volcano_code="DEMO-MERAPI", layer_ref="krb:v1")]

    ev_ambig = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=rec,
        source=src,
        is_ambiguous=True,
    )
    assert ev_ambig.status == "UNKNOWN"

    ev_err = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=rec,
        source=src,
        error_reason="upstream timeout",
    )
    assert ev_err.status == "UNKNOWN"
    assert "upstream timeout" in ev_err.note

    ev_oob = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-95.0,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=rec,
        source=src,
    )
    assert ev_oob.status == "UNKNOWN"


def test_non_finite_or_bool_coordinates_rejected() -> None:
    with pytest.raises(ValueError):
        build_unknown_location_evidence(
            entity_type="GROUP", entity_id=1, lat=float("nan"), lng=110.4
        )
    with pytest.raises(TypeError):
        build_unknown_location_evidence(
            entity_type="GROUP", entity_id=1, lat=True, lng=110.4  # type: ignore[arg-type]
        )


def test_material_change_detection() -> None:
    t1 = datetime(2026, 12, 10, 6, 0, 0, tzinfo=UTC)
    t2 = datetime(2026, 12, 10, 7, 0, 0, tzinfo=UTC)

    unknown_1 = build_unknown_location_evidence(
        entity_type="GROUP", entity_id=10, lat=-7.58, lng=110.45
    )
    assert is_location_evidence_material_change(None, unknown_1) is False

    avail_1 = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=[KrbRecord(label="KRB II", volcano_code="DEMO-MERAPI", layer_ref="krb:v1")],
        source=make_source(fetched_at=t1),
        evidence_id=1,
    )
    assert is_location_evidence_material_change(None, avail_1) is True

    # Identical content, only fetched_at and evidence_id changed -> non-material
    avail_refetch = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=[KrbRecord(label="KRB II", volcano_code="DEMO-MERAPI", layer_ref="krb:v1")],
        source=make_source(fetched_at=t2),
        evidence_id=2,
    )
    assert is_location_evidence_material_change(avail_1, avail_refetch) is False

    # KRB label changed -> material
    avail_changed = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=[KrbRecord(label="KRB III", volcano_code="DEMO-MERAPI", layer_ref="krb:v1")],
        source=make_source(fetched_at=t2),
        evidence_id=3,
    )
    assert is_location_evidence_material_change(avail_1, avail_changed) is True

    # Coordinate moved -> material
    avail_moved = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.59,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=[KrbRecord(label="KRB II", volcano_code="DEMO-MERAPI", layer_ref="krb:v1")],
        source=make_source(fetched_at=t2),
        evidence_id=4,
    )
    assert is_location_evidence_material_change(avail_1, avail_moved) is True

    # Validity lost (AVAILABLE -> UNKNOWN because STALE) -> material
    became_stale = interpret_location_evidence(
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        pilot_volcano_code="DEMO-MERAPI",
        records=[KrbRecord(label="KRB II", volcano_code="DEMO-MERAPI", layer_ref="krb:v1")],
        source=make_source(freshness=Freshness.STALE, fetched_at=t2),
        evidence_id=5,
    )
    assert is_location_evidence_material_change(avail_1, became_stale) is True
