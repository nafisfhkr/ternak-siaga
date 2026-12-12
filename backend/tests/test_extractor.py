"""Unit & contract tests untuk backend/app/services/extractor.py (TC05, TC06)."""

from datetime import UTC, datetime

import pytest

from app.services.contracts import (
    Freshness,
    InventorySourceMode,
    KrbRecord,
    LivestockGroup,
    LocationEvidence,
    MagmaSnapshot,
    MagmaSourceMode,
    PlanMode,
    Shelter,
    SourceMeta,
)
from app.services.extractor import (
    compass_bearing_8,
    extract_recommendation,
    extract_text_highlights,
    haversine_km,
)

TS = datetime(2026, 12, 10, 6, 0, 0, tzinfo=UTC)


def make_snapshot(
    *,
    recommendation_text: str | None = None,
    geometry_geojson: dict | None = None,
    volcano_lat: float | None = -7.5407,
    volcano_lng: float | None = 110.4457,
) -> MagmaSnapshot:
    return MagmaSnapshot(
        id=4,
        volcano_code="DEMO-MERAPI",
        volcano_name="Gunung pilot (simulasi)",
        volcano_lat=volcano_lat,
        volcano_lng=volcano_lng,
        status_level=None,
        recommendation_text=recommendation_text,
        geometry_geojson=geometry_geojson,
        content_hash="fixture-v1",
        source=SourceMeta(
            magma_source_mode=MagmaSourceMode.MOCK,
            freshness=Freshness.FRESH,
            attribution=None,
            source_label="SIMULASI — bukan data resmi MAGMA",
            source_ref="fixture:extractor-test",
            published_at=None,
            fetched_at=TS,
            last_checked_at=TS,
            sync_status="OK",
            disclaimer="TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis.",
        ),
        inventory_source_mode=InventorySourceMode.SIMULATION,
        plan_mode=PlanMode.SIMULATION,
    )


def make_group(group_id: int, lat: float, lng: float) -> LivestockGroup:
    return LivestockGroup(
        id=group_id,
        group_code=f"KLP-{group_id}",
        name=f"Kelompok {group_id} (simulasi)",
        species="sapi",
        lat=lat,
        lng=lng,
        verified_count=20,
        is_ready=True,
        priority=2,
        staging=None,
        updated_at=TS,
    )


def make_shelter(shelter_id: int, lat: float, lng: float) -> Shelter:
    return Shelter(
        id=shelter_id,
        name=f"Shelter {shelter_id} (simulasi)",
        compatible_species="sapi",
        lat=lat,
        lng=lng,
        remaining_capacity=50,
        is_verified=True,
        updated_at=TS,
    )


def test_haversine_and_bearing_accuracy() -> None:
    # 1 derajat lintang di sekitar ekuator ~ 111.195 km
    d_north = haversine_km(0.0, 110.0, 1.0, 110.0)
    assert 111.0 < d_north < 111.4
    assert compass_bearing_8(0.0, 110.0, 1.0, 110.0) == "N"
    assert compass_bearing_8(0.0, 110.0, -1.0, 110.0) == "S"
    assert compass_bearing_8(0.0, 110.0, 0.0, 111.0) == "E"
    assert compass_bearing_8(0.0, 110.0, 0.0, 109.0) == "W"
    assert compass_bearing_8(-7.54, 110.44, -7.54, 110.44) is None


def test_contract_example_regex_highlights_exact_spans() -> None:
    # Contoh persis dari docs/API_CONTRACT.md §7
    text = "Contoh fiktif: tinjau lokasi sektor selatan sejauh 5 km dan sungai A sejauh 7 km."
    highlights, max_km = extract_text_highlights(text)

    assert max_km == 7.0
    assert [(h.entity_type, h.text, h.start_idx, h.end_idx, h.normalized, h.normalized_km) for h in highlights] == [
        ("SECTOR", "selatan", 36, 43, ["S"], None),
        ("RADIUS_KM", "5 km", 51, 55, None, 5.0),
        ("RIVER_AREA", "sungai A", 60, 68, "sungai A", None),
        ("RADIUS_KM", "7 km", 76, 80, None, 7.0),
    ]
    for hl in highlights:
        assert text[hl.start_idx : hl.end_idx] == hl.text


def test_regex_unicode_decimal_meters_ranges_and_multiple_rivers() -> None:
    text = (
        "⚠️ Waspada — sektor selatan–barat daya sejauh 3,5 km, "
        "Kali Boyong sejauh 1.500 meter, dan Besuk Kobokan sejauh 7.5 kilometer."
    )
    highlights, max_km = extract_text_highlights(text)
    assert max_km == 7.5
    assert len(highlights) == 6
    for hl in highlights:
        assert text[hl.start_idx : hl.end_idx] == hl.text

    by_type = {hl.text: hl for hl in highlights}
    assert by_type["selatan–barat daya"].normalized == ["S", "SW"]
    assert by_type["3,5 km"].normalized_km == 3.5
    assert by_type["1.500 meter"].normalized_km == 1.5
    assert by_type["Kali Boyong"].entity_type == "RIVER_AREA"
    assert by_type["Besuk Kobokan"].entity_type == "RIVER_AREA"
    assert by_type["7.5 kilometer"].normalized_km == 7.5


def test_regex_mode_within_radius_and_outside_remains_unknown_no_auto_priority() -> None:
    text = "Tinjau sektor selatan sejauh 5 km dan sungai A sejauh 7 km."
    snap = make_snapshot(recommendation_text=text, volcano_lat=-7.5407, volcano_lng=110.4457)
    # ~4.4 km selatan dari puncak
    near_group = make_group(10, lat=-7.5800, lng=110.4457)
    # ~13.3 km selatan dari puncak (di luar max 7 km -> wajib UNKNOWN, BUKAN OUTSIDE)
    far_shelter = make_shelter(1, lat=-7.6600, lng=110.4200)

    res = extract_recommendation(snapshot=snap, groups=[near_group], shelters=[far_shelter])
    assert res.extraction_mode == "REGEX_EXTRACTION"
    assert res.source_text == text
    assert res.max_extracted_radius_km == 7.0

    ga = res.group_assessments[0]
    assert ga.entity_id == 10
    assert ga.spatial_relation == "WITHIN_EXTRACTED_RADIUS"
    assert ga.suggested_priority is None
    assert ga.needs_operator_review is True
    assert ga.bearing_from_volcano == "S"
    assert ga.distance_to_volcano_km is not None and ga.distance_to_volcano_km < 7.0

    sa = res.shelter_assessments[0]
    assert sa.entity_id == 1
    assert sa.spatial_relation == "UNKNOWN"
    assert sa.suggested_priority is None
    assert sa.needs_operator_review is True
    assert "bukan jaminan" in sa.note.lower()


def test_official_geometry_polygon_covers_boundary_and_outside_not_safe() -> None:
    # Kotak GeoJSON (lng, lat) sekitar [110.40..110.50, -7.60..-7.50]
    polygon = {
        "type": "Polygon",
        "coordinates": [
            [
                [110.40, -7.60],
                [110.50, -7.60],
                [110.50, -7.50],
                [110.40, -7.50],
                [110.40, -7.60],
            ]
        ],
    }
    snap = make_snapshot(geometry_geojson=polygon, recommendation_text=None)
    g_inside = make_group(1, lat=-7.55, lng=110.45)
    g_boundary = make_group(2, lat=-7.60, lng=110.45)  # tepat di garis batas -> covers=True
    s_outside = make_shelter(1, lat=-7.66, lng=110.42)

    res = extract_recommendation(
        snapshot=snap,
        groups=[g_boundary, g_inside],  # urutan acak -> harus tersortir by entity_id
        shelters=[s_outside],
    )
    assert res.extraction_mode == "OFFICIAL_GEOMETRY"
    assert [a.entity_id for a in res.group_assessments] == [1, 2]
    assert res.group_assessments[0].spatial_relation == "INSIDE"
    assert res.group_assessments[1].spatial_relation == "INSIDE"
    assert "batas" in res.group_assessments[1].note.lower()
    assert res.shelter_assessments[0].spatial_relation == "OUTSIDE"
    assert "bukan jaminan" in res.shelter_assessments[0].note.lower()
    assert all(a.suggested_priority is None for a in res.group_assessments)


def test_official_geometry_point_radius_uses_haversine_km() -> None:
    point_feature = {
        "type": "Feature",
        "geometry": {"type": "Point", "coordinates": [110.4457, -7.5407]},
        "properties": {"radius_km": 5.0},
    }
    snap = make_snapshot(geometry_geojson=point_feature)
    g_in = make_group(1, lat=-7.5800, lng=110.4457)  # ~4.37 km
    g_out = make_group(2, lat=-7.6000, lng=110.4457)  # ~6.59 km

    res = extract_recommendation(snapshot=snap, groups=[g_in, g_out], shelters=[])
    assert res.extraction_mode == "OFFICIAL_GEOMETRY"
    assert res.group_assessments[0].spatial_relation == "INSIDE"
    assert res.group_assessments[1].spatial_relation == "OUTSIDE"


@pytest.mark.parametrize(
    "bad_geojson",
    [
        # Self-intersecting bowtie polygon
        {
            "type": "Polygon",
            "coordinates": [
                [
                    [110.40, -7.60],
                    [110.50, -7.50],
                    [110.50, -7.60],
                    [110.40, -7.50],
                    [110.40, -7.60],
                ]
            ],
        },
        # Swapped (lat, lng) sehingga lat=110.40 > 90
        {
            "type": "Polygon",
            "coordinates": [
                [
                    [-7.60, 110.40],
                    [-7.60, 110.50],
                    [-7.50, 110.50],
                    [-7.50, 110.40],
                    [-7.60, 110.40],
                ]
            ],
        },
        # Non-WGS84 CRS
        {
            "type": "Polygon",
            "crs": {"type": "name", "properties": {"name": "EPSG:3857"}},
            "coordinates": [[[110.4, -7.6], [110.5, -7.6], [110.5, -7.5], [110.4, -7.6]]],
        },
        # Empty / malformed
        {"type": "Polygon", "coordinates": []},
    ],
)
def test_invalid_geometry_falls_back_to_manual_unknown_preserving_spans(
    bad_geojson: dict,
) -> None:
    text = "Sektor selatan sejauh 5 km."
    snap = make_snapshot(recommendation_text=text, geometry_geojson=bad_geojson)
    res = extract_recommendation(
        snapshot=snap,
        groups=[make_group(10, lat=-7.55, lng=110.45)],
        shelters=[],
    )
    assert res.extraction_mode == "MANUAL_ONLY"
    assert res.group_assessments[0].spatial_relation == "UNKNOWN"
    assert res.group_assessments[0].needs_operator_review is True
    assert "tidak valid" in res.group_assessments[0].note.lower()
    # Span teks asli tetap akurat walau geometri ditolak
    for hl in res.highlights:
        assert text[hl.start_idx : hl.end_idx] == hl.text


def test_manual_only_without_snapshot_or_text_and_parallel_krb_evidence() -> None:
    krb = LocationEvidence(
        id=1,
        entity_type="GROUP",
        entity_id=10,
        lat=-7.58,
        lng=110.45,
        status="AVAILABLE",
        krb_records=[KrbRecord(label="KRB III", volcano_code="DEMO-MERAPI", layer_ref="krb:v1")],
        source=None,
        needs_operator_review=True,
        note="Konteks KRB.",
    )
    res_no_snap = extract_recommendation(
        snapshot=None,
        groups=[make_group(10, lat=-7.58, lng=110.45)],
        shelters=[make_shelter(1, lat=-7.66, lng=110.42)],
        group_location_evidences={10: krb},
    )
    assert res_no_snap.extraction_mode == "MANUAL_ONLY"
    assert res_no_snap.source_text is None
    assert res_no_snap.highlights == []
    assert res_no_snap.max_extracted_radius_km is None
    ga = res_no_snap.group_assessments[0]
    assert ga.spatial_relation == "UNKNOWN"  # KRB tidak mengubah spatial_relation
    assert ga.suggested_priority is None  # KRB tidak mengatur prioritas otomatis
    assert ga.location_evidence == krb
    assert ga.distance_to_volcano_km is None

    # Mismatched LocationEvidence entity_id harus ditolak
    with pytest.raises(ValueError):
        extract_recommendation(
            snapshot=None,
            groups=[make_group(11, lat=-7.58, lng=110.45)],
            shelters=[],
            group_location_evidences={11: krb},
        )
