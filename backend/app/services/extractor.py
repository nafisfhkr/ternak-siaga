"""Pure DTO recommendation extractor (Jalur A/B/C) tanpa ORM, FastAPI, atau jaringan.

Jalur penilaian geospasial:
- A (OFFICIAL_GEOMETRY): geometri resmi valid (CRS WGS84, urutan lon/lat, ``covers``
  untuk poligon, Haversine km untuk point+radius). Geometri tidak valid -> fallback
  konservatif ``UNKNOWN``. ``OUTSIDE`` bukan jaminan aman.
- B (REGEX_EXTRACTION): ekstraksi radius, sektor, dan sungai/wilayah dengan span
  code-point Python exact (zero-based, end-exclusive). ``max_extracted_radius_km``
  hanya penanda review (``WITHIN_EXTRACTED_RADIUS``); di luar radius tetap ``UNKNOWN``.
- C (MANUAL_ONLY): fallback bila geometri/pola tidak tersedia atau tidak andal; jarak
  dan bearing Haversine tetap disediakan sebagai konteks bila koordinat gunung tersedia.

Location Awareness (KRB) dilampirkan secara paralel tanpa mengubah ``spatial_relation``
dan tidak pernah membentuk prioritas atau hard constraint otomatis.
"""

from __future__ import annotations

import math
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal

from shapely.errors import ShapelyError
from shapely.geometry import Point, shape
from shapely.geometry.base import BaseGeometry

from app.services.contracts import (
    DTO,
    EntityAssessment,
    Highlight,
    LivestockGroup,
    LocationEvidence,
    MagmaSnapshot,
    Shelter,
)

ExtractionMode = Literal["OFFICIAL_GEOMETRY", "REGEX_EXTRACTION", "MANUAL_ONLY"]
SpatialRelation = Literal["INSIDE", "OUTSIDE", "WITHIN_EXTRACTED_RADIUS", "UNKNOWN"]

_EARTH_RADIUS_KM = 6371.0088
_COMPASS_8 = ("N", "NE", "E", "SE", "S", "SW", "W", "NW")
_BOUNDARY_TOLERANCE_KM = 1e-6
_SUPPORTED_CRS_TOKENS = {"4326", "CRS84", "WGS84", "WGS 84"}


class ExtractionResult(DTO):
    """Hasil ekstraksi rekomendasi untuk langsung dipakai oleh ``GET /api/plans/evaluate``."""

    extraction_mode: ExtractionMode
    source_text: str | None
    highlights: list[Highlight]
    max_extracted_radius_km: float | None
    group_assessments: list[EntityAssessment]
    shelter_assessments: list[EntityAssessment]


def _validate_coord_pair(lat: float, lng: float) -> tuple[float, float]:
    if isinstance(lat, bool) or isinstance(lng, bool):
        raise TypeError("Koordinat lat/lng tidak boleh bertipe boolean.")
    lat_f = float(lat)
    lng_f = float(lng)
    if not (math.isfinite(lat_f) and math.isfinite(lng_f)):
        raise ValueError("Koordinat lat/lng harus bernilai finite.")
    if not (-90.0 <= lat_f <= 90.0 and -180.0 <= lng_f <= 180.0):
        raise ValueError("Koordinat lat/lng di luar rentang geografis WGS84.")
    return lat_f, lng_f


def _has_valid_optional_coords(lat: float | None, lng: float | None) -> bool:
    if lat is None or lng is None:
        return False
    if isinstance(lat, bool) or isinstance(lng, bool):
        return False
    lat_f = float(lat)
    lng_f = float(lng)
    return (
        math.isfinite(lat_f)
        and math.isfinite(lng_f)
        and -90.0 <= lat_f <= 90.0
        and -180.0 <= lng_f <= 180.0
    )


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Hitung jarak permukaan bola (Haversine) dalam kilometer."""
    la1, lo1 = _validate_coord_pair(lat1, lng1)
    la2, lo2 = _validate_coord_pair(lat2, lng2)

    phi1 = math.radians(la1)
    phi2 = math.radians(la2)
    dphi = math.radians(la2 - la1)
    dlambda = math.radians(lo2 - lo1)

    sin_dphi = math.sin(dphi / 2.0)
    sin_dlambda = math.sin(dlambda / 2.0)
    a = sin_dphi * sin_dphi + math.cos(phi1) * math.cos(phi2) * sin_dlambda * sin_dlambda
    a = min(1.0, max(0.0, a))
    return 2.0 * _EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def compass_bearing_8(
    from_lat: float,
    from_lng: float,
    to_lat: float,
    to_lng: float,
) -> str | None:
    """Hitung arah kompas 8 penjuru dari titik asal ke titik tujuan.

    Mengembalikan ``None`` apabila kedua titik identik.
    """
    la1, lo1 = _validate_coord_pair(from_lat, from_lng)
    la2, lo2 = _validate_coord_pair(to_lat, to_lng)
    if math.isclose(la1, la2, abs_tol=1e-12) and math.isclose(lo1, lo2, abs_tol=1e-12):
        return None

    phi1 = math.radians(la1)
    phi2 = math.radians(la2)
    dlambda = math.radians(lo2 - lo1)

    y = math.sin(dlambda) * math.cos(phi2)
    x = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(
        dlambda
    )
    bearing_deg = (math.degrees(math.atan2(y, x)) + 360.0) % 360.0
    index = int(((bearing_deg + 22.5) % 360.0) // 45.0)
    return _COMPASS_8[index]


# --- Regex patterns untuk Jalur B (REGEX_EXTRACTION) ---

_RADIUS_RE = re.compile(
    r"(?<!\w)(\d+(?:[.,]\d+)?)\s*(km|kilometer|m|meter)(?!\w|[²³])",
    re.IGNORECASE,
)

_THOUSANDS_DOT_RE = re.compile(r"^\d{1,3}(?:\.\d{3})+$")

_DIRECTION_MAP: tuple[tuple[str, str], ...] = (
    (r"timur\s+laut", "NE"),
    (r"barat\s+daya", "SW"),
    (r"barat\s+laut", "NW"),
    (r"tenggara", "SE"),
    (r"utara", "N"),
    (r"timur", "E"),
    (r"selatan", "S"),
    (r"barat", "W"),
)
_SINGLE_DIR_PATTERN = "|".join(pattern for pattern, _ in _DIRECTION_MAP)
_SINGLE_DIR_RE = re.compile(rf"(?<!\w)(?:{_SINGLE_DIR_PATTERN})(?!\w)", re.IGNORECASE)
_SECTOR_RE = re.compile(
    rf"(?<!\w)(?:{_SINGLE_DIR_PATTERN})"
    rf"(?:\s*(?:[-–—/]|hingga|sampai(?:\s+dengan)?|s\.?d\.?)\s*(?:{_SINGLE_DIR_PATTERN}))*"
    rf"(?!\w)",
    re.IGNORECASE,
)
_PROVINCE_PREFIX_RE = re.compile(
    r"(?:jawa|sumatera|sumatra|kalimantan|sulawesi|papua|nusa|maluku|jakarta)\s+$",
    re.IGNORECASE,
)

_RIVER_STOPWORDS = frozenset(
    {
        "agar",
        "arah",
        "atau",
        "berpotensi",
        "bila",
        "dalam",
        "dan",
        "dari",
        "dengan",
        "di",
        "hingga",
        "ini",
        "itu",
        "jarak",
        "jika",
        "karena",
        "ke",
        "km",
        "kilometer",
        "m",
        "meter",
        "pada",
        "radius",
        "sampai",
        "sd",
        "sejauh",
        "sekitar",
        "sektor",
        "sepanjang",
        "serta",
        "tersebut",
        "tidak",
        "untuk",
        "yang",
    }
)
_RIVER_PREFIX_RE = re.compile(
    r"(?<!\w)(?:alur\s+sungai|aliran\s+sungai|bukaan\s+kawah|sungai|kali|besuk|lembah)(?!\w)",
    re.IGNORECASE,
)
_WORD_TOKEN_RE = re.compile(r"[ \t]+([A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?:-[A-Za-zÀ-ÖØ-öø-ÿ0-9]+)?)")


def _parse_radius_km(number_raw: str, unit_raw: str) -> float | None:
    unit = unit_raw.lower()
    if unit in {"m", "meter"} and _THOUSANDS_DOT_RE.match(number_raw):
        value = float(number_raw.replace(".", ""))
    else:
        value = float(number_raw.replace(",", "."))
    if not math.isfinite(value) or value <= 0.0:
        return None
    if unit in {"m", "meter"}:
        return round(value / 1000.0, 6)
    return value


def _normalize_single_direction(token: str) -> str | None:
    lowered = re.sub(r"\s+", " ", token.strip().lower())
    mapping = {
        "timur laut": "NE",
        "barat daya": "SW",
        "barat laut": "NW",
        "tenggara": "SE",
        "utara": "N",
        "timur": "E",
        "selatan": "S",
        "barat": "W",
    }
    return mapping.get(lowered)


def _extract_river_matches(source_text: str) -> list[Highlight]:
    highlights: list[Highlight] = []
    for match in _RIVER_PREFIX_RE.finditer(source_text):
        start = match.start()
        cursor = match.end()
        tokens_added = 0
        while tokens_added < 3:
            token_match = _WORD_TOKEN_RE.match(source_text, cursor)
            if token_match is None:
                break
            word = token_match.group(1)
            if word.lower() in _RIVER_STOPWORDS:
                break
            # Hindari menarik angka radius atau kata pembuka sungai baru
            if word.isdigit():
                break
            if word.lower() in {"sungai", "kali", "besuk", "lembah", "alur", "aliran"}:
                break
            cursor = token_match.end()
            tokens_added += 1

        if tokens_added == 0:
            continue
        text = source_text[start:cursor]
        highlights.append(
            Highlight(
                entity_type="RIVER_AREA",
                text=text,
                start_idx=start,
                end_idx=cursor,
                normalized=text,
                normalized_km=None,
            )
        )
    return highlights


def _spans_overlap(a_start: int, a_end: int, b_start: int, b_end: int) -> bool:
    return a_start < b_end and b_start < a_end


def extract_text_highlights(
    source_text: str | None,
) -> tuple[list[Highlight], float | None]:
    """Ekstrak ``RADIUS_KM``, ``SECTOR``, dan ``RIVER_AREA`` dengan span code-point exact.

    Setiap ``Highlight`` dijamin memenuhi ``source_text[h.start_idx:h.end_idx] == h.text``.
    """
    if not source_text:
        return [], None

    # Prioritas resolusi overlap: RADIUS_KM (0) > RIVER_AREA (1) > SECTOR (2)
    prioritized: list[tuple[int, Highlight]] = []

    for match in _RADIUS_RE.finditer(source_text):
        radius_km = _parse_radius_km(match.group(1), match.group(2))
        if radius_km is None:
            continue
        start, end = match.span()
        prioritized.append(
            (
                0,
                Highlight(
                    entity_type="RADIUS_KM",
                    text=source_text[start:end],
                    start_idx=start,
                    end_idx=end,
                    normalized=None,
                    normalized_km=radius_km,
                ),
            )
        )

    for river_hl in _extract_river_matches(source_text):
        prioritized.append((1, river_hl))

    for match in _SECTOR_RE.finditer(source_text):
        start, end = match.span()
        prefix_window = source_text[max(0, start - 20) : start]
        if _PROVINCE_PREFIX_RE.search(prefix_window):
            continue
        codes: list[str] = []
        for dir_match in _SINGLE_DIR_RE.finditer(match.group(0)):
            code = _normalize_single_direction(dir_match.group(0))
            if code and code not in codes:
                codes.append(code)
        if not codes:
            continue
        prioritized.append(
            (
                2,
                Highlight(
                    entity_type="SECTOR",
                    text=source_text[start:end],
                    start_idx=start,
                    end_idx=end,
                    normalized=codes,
                    normalized_km=None,
                ),
            )
        )

    prioritized.sort(key=lambda item: (item[0], item[1].start_idx, -item[1].end_idx))
    accepted: list[Highlight] = []
    for _, candidate in prioritized:
        if any(
            _spans_overlap(candidate.start_idx, candidate.end_idx, ex.start_idx, ex.end_idx)
            for ex in accepted
        ):
            continue
        accepted.append(candidate)

    accepted.sort(key=lambda hl: (hl.start_idx, hl.end_idx))
    radii = [
        hl.normalized_km
        for hl in accepted
        if hl.entity_type == "RADIUS_KM" and hl.normalized_km is not None
    ]
    max_radius = max(radii) if radii else None
    return accepted, max_radius


# --- Validasi & klasifikasi Geometri Resmi untuk Jalur A (OFFICIAL_GEOMETRY) ---


@dataclass(frozen=True)
class _PointRadiusZone:
    center_lat: float
    center_lng: float
    radius_km: float


@dataclass(frozen=True)
class _ParsedOfficialGeometry:
    polygons: tuple[BaseGeometry, ...]
    point_zones: tuple[_PointRadiusZone, ...]


def _validate_crs(geojson: Mapping[str, Any]) -> bool:
    crs = geojson.get("crs")
    if crs is None:
        return True
    if not isinstance(crs, Mapping):
        return False
    props = crs.get("properties")
    if not isinstance(props, Mapping):
        return False
    name = str(props.get("name", "")).upper()
    return any(token in name for token in _SUPPORTED_CRS_TOKENS)


def _validate_geojson_coords_recursive(coords: Any) -> bool:
    if isinstance(coords, (list, tuple)):
        if not coords:
            return False
        if isinstance(coords[0], (int, float)) and not isinstance(coords[0], bool):
            if len(coords) < 2:
                return False
            lng, lat = coords[0], coords[1]
            if isinstance(lng, bool) or isinstance(lat, bool):
                return False
            lng_f = float(lng)
            lat_f = float(lat)
            if not (math.isfinite(lng_f) and math.isfinite(lat_f)):
                return False
            # GeoJSON wajib (lng, lat) WGS84 -> mendeteksi lon/lat terbalik
            return -180.0 <= lng_f <= 180.0 and -90.0 <= lat_f <= 90.0
        return all(_validate_geojson_coords_recursive(item) for item in coords)
    return False


def _extract_positive_radius_km(container: Mapping[str, Any]) -> float | None:
    raw = container.get("radius_km")
    if raw is None and isinstance(container.get("properties"), Mapping):
        raw = container["properties"].get("radius_km")
    if raw is None or isinstance(raw, bool):
        return None
    try:
        val = float(raw)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(val) or val <= 0.0:
        return None
    return val


def _parse_single_geometry(
    obj: Mapping[str, Any],
    *,
    properties_container: Mapping[str, Any] | None = None,
) -> tuple[list[BaseGeometry], list[_PointRadiusZone]] | None:
    if not _validate_crs(obj):
        return None

    gtype = obj.get("type")
    if gtype == "Feature":
        geom = obj.get("geometry")
        if not isinstance(geom, Mapping):
            return None
        return _parse_single_geometry(geom, properties_container=obj)

    if gtype == "FeatureCollection":
        features = obj.get("features")
        if not isinstance(features, list) or not features:
            return None
        all_polys: list[BaseGeometry] = []
        all_points: list[_PointRadiusZone] = []
        for feat in features:
            if not isinstance(feat, Mapping):
                return None
            parsed = _parse_single_geometry(feat)
            if parsed is None:
                return None
            all_polys.extend(parsed[0])
            all_points.extend(parsed[1])
        return (all_polys, all_points) if (all_polys or all_points) else None

    if gtype == "GeometryCollection":
        geometries = obj.get("geometries")
        if not isinstance(geometries, list) or not geometries:
            return None
        all_polys = []
        all_points = []
        for child in geometries:
            if not isinstance(child, Mapping):
                return None
            parsed = _parse_single_geometry(
                child, properties_container=properties_container
            )
            if parsed is None:
                return None
            all_polys.extend(parsed[0])
            all_points.extend(parsed[1])
        return (all_polys, all_points) if (all_polys or all_points) else None

    if gtype in {"Polygon", "MultiPolygon"}:
        coords = obj.get("coordinates")
        if not _validate_geojson_coords_recursive(coords):
            return None
        try:
            geom = shape(dict(obj))
        except (ShapelyError, TypeError, ValueError, KeyError, IndexError):
            return None
        if geom.is_empty or not geom.is_valid:
            return None
        return ([geom], [])

    if gtype == "Point":
        coords = obj.get("coordinates")
        if not _validate_geojson_coords_recursive(coords):
            return None
        radius_km = _extract_positive_radius_km(obj)
        if radius_km is None and properties_container is not None:
            radius_km = _extract_positive_radius_km(properties_container)
        if radius_km is None:
            return None
        lng_f = float(coords[0])
        lat_f = float(coords[1])
        return ([], [_PointRadiusZone(center_lat=lat_f, center_lng=lng_f, radius_km=radius_km)])

    return None


def _parse_official_geometry(
    geojson: dict[str, Any] | None,
) -> tuple[_ParsedOfficialGeometry | None, bool]:
    """Kembalikan ``(parsed_or_none, was_invalid)``."""
    if geojson is None:
        return None, False
    if not isinstance(geojson, Mapping):
        return None, True
    parsed = _parse_single_geometry(geojson)
    if parsed is None:
        return None, True
    polys, points = parsed
    if not polys and not points:
        return None, True
    return _ParsedOfficialGeometry(polygons=tuple(polys), point_zones=tuple(points)), False


def _classify_official_geometry(
    parsed: _ParsedOfficialGeometry,
    lat: float,
    lng: float,
) -> tuple[SpatialRelation, str]:
    point = Point(lng, lat)  # Shapely memakai urutan (x=lng, y=lat)
    on_boundary = False
    for poly in parsed.polygons:
        if poly.covers(point):
            if poly.touches(point):
                on_boundary = True
            return (
                "INSIDE",
                (
                    "Berada tepat pada batas geometri rekomendasi resmi (covers=True); "
                    "tetap tinjau arahan operasional petugas."
                    if on_boundary
                    else "Berada di dalam cakupan geometri rekomendasi resmi; "
                    "tetap tinjau arahan operasional petugas."
                ),
            )

    for zone in parsed.point_zones:
        dist = haversine_km(zone.center_lat, zone.center_lng, lat, lng)
        if dist <= zone.radius_km + _BOUNDARY_TOLERANCE_KM:
            on_boundary = math.isclose(
                dist, zone.radius_km, abs_tol=_BOUNDARY_TOLERANCE_KM
            )
            return (
                "INSIDE",
                (
                    f"Berada tepat pada batas radius geometri resmi ({zone.radius_km:g} km, "
                    "Haversine); tetap tinjau arahan operasional petugas."
                    if on_boundary
                    else f"Berada dalam radius geometri resmi ({dist:.2f} km <= "
                    f"{zone.radius_km:g} km, Haversine); tetap tinjau arahan petugas."
                ),
            )

    return (
        "OUTSIDE",
        (
            "Berada di luar geometri rekomendasi resmi; OUTSIDE bukan jaminan lokasi aman. "
            "Tetap tinjau arahan operasional dan konteks KRB secara manual."
        ),
    )


def _build_regex_context_summary(highlights: Sequence[Highlight]) -> str:
    radii = [
        hl.normalized_km
        for hl in highlights
        if hl.entity_type == "RADIUS_KM" and hl.normalized_km is not None
    ]
    sectors = [hl.text for hl in highlights if hl.entity_type == "SECTOR"]
    rivers = [hl.text for hl in highlights if hl.entity_type == "RIVER_AREA"]
    parts: list[str] = []
    if len(set(radii)) > 1:
        parts.append(
            "terdapat beberapa nilai radius berbeda pada teks rekomendasi "
            f"({', '.join(f'{r:g} km' for r in sorted(set(radii)))})"
        )
    if sectors:
        parts.append(f"sektor disebut: {', '.join(sectors)}")
    if rivers:
        parts.append(f"sungai/wilayah disebut: {', '.join(rivers)}")
    return "; ".join(parts)


def _assess_entity(
    *,
    entity_type: Literal["GROUP", "SHELTER"],
    entity_id: int,
    lat: float,
    lng: float,
    volcano_lat: float | None,
    volcano_lng: float | None,
    extraction_mode: ExtractionMode,
    official_geom: _ParsedOfficialGeometry | None,
    geometry_invalid: bool,
    max_extracted_radius_km: float | None,
    regex_context: str,
    location_evidence: LocationEvidence | None,
) -> EntityAssessment:
    if location_evidence is not None and (
        location_evidence.entity_type != entity_type
        or location_evidence.entity_id != entity_id
    ):
        raise ValueError(
            f"LocationEvidence ({location_evidence.entity_type}:{location_evidence.entity_id}) "
            f"tidak cocok dengan target {entity_type}:{entity_id}."
        )

    distance_km: float | None = None
    bearing: str | None = None
    raw_distance_km: float | None = None

    if _has_valid_optional_coords(volcano_lat, volcano_lng):
        assert volcano_lat is not None and volcano_lng is not None
        raw_distance_km = haversine_km(volcano_lat, volcano_lng, lat, lng)
        distance_km = round(raw_distance_km, 3)
        bearing = compass_bearing_8(volcano_lat, volcano_lng, lat, lng)

    if extraction_mode == "OFFICIAL_GEOMETRY" and official_geom is not None:
        spatial_relation, note = _classify_official_geometry(official_geom, lat, lng)
    elif extraction_mode == "REGEX_EXTRACTION":
        if raw_distance_km is not None and max_extracted_radius_km is not None:
            if raw_distance_km <= max_extracted_radius_km + _BOUNDARY_TOLERANCE_KM:
                spatial_relation = "WITHIN_EXTRACTED_RADIUS"
                note = (
                    f"Jarak Haversine ({distance_km:.2f} km) masuk kandidat radius "
                    f"ekstraksi maksimum ({max_extracted_radius_km:g} km). "
                    "Bukan zona bahaya resmi dan bukan prioritas otomatis; tinjau kutipan asli."
                )
            else:
                spatial_relation = "UNKNOWN"
                note = (
                    f"Jarak Haversine ({distance_km:.2f} km) melebihi radius ekstraksi "
                    f"maksimum ({max_extracted_radius_km:g} km); tetap UNKNOWN (bukan jaminan "
                    "aman). Tinjau teks rekomendasi asli secara manual."
                )
        else:
            spatial_relation = "UNKNOWN"
            note = (
                "Koordinat gunung atau radius ekstraksi tidak tersedia untuk menghitung "
                "kandidat radius; tinjau teks rekomendasi asli secara manual."
            )
        if regex_context:
            note = f"{note} Konteks kutipan: {regex_context}."
    else:
        spatial_relation = "UNKNOWN"
        if geometry_invalid:
            note = (
                "Geometri rekomendasi resmi tidak valid (gagal validasi CRS/lon-lat/bentuk) "
                "sehingga tidak digunakan; tinjau teks rekomendasi dan arahan secara manual."
            )
        elif distance_km is not None:
            note = (
                f"Mode penilaian manual; jarak konteks ke gunung {distance_km:.2f} km "
                f"(arah {bearing or 'pusat'}). Tinjau arahan operasional secara manual."
            )
        else:
            note = (
                "Koordinat gunung/bukti geometri tidak tersedia; tinjau rekomendasi "
                "dan arahan operasional secara manual."
            )

    return EntityAssessment(
        entity_id=entity_id,
        distance_to_volcano_km=distance_km,
        bearing_from_volcano=bearing,
        spatial_relation=spatial_relation,
        location_evidence=location_evidence,
        suggested_priority=None,
        needs_operator_review=True,
        note=note,
    )


def extract_recommendation(
    *,
    snapshot: MagmaSnapshot | None,
    groups: Sequence[LivestockGroup],
    shelters: Sequence[Shelter],
    group_location_evidences: Mapping[int, LocationEvidence] | None = None,
    shelter_location_evidences: Mapping[int, LocationEvidence] | None = None,
) -> ExtractionResult:
    """Entrypoint utama ekstraksi rekomendasi (Jalur A/B/C) untuk ``GET /api/plans/evaluate``.

    Urutan pemilihan jalur:
    1. ``OFFICIAL_GEOMETRY`` jika ``snapshot.geometry_geojson`` ada dan valid.
    2. Jika ``snapshot.geometry_geojson`` ada tetapi TIDAK valid -> ``MANUAL_ONLY``
       (``spatial_relation=UNKNOWN``), sambil tetap mengekstrak span kutipan teks bila ada.
    3. ``REGEX_EXTRACTION`` jika tidak ada geometri resmi tetapi teks rekomendasi memuat
       minimal satu highlight valid.
    4. ``MANUAL_ONLY`` sebagai fallback konservatif.
    """
    source_text = snapshot.recommendation_text if snapshot is not None else None
    highlights, max_extracted_radius_km = extract_text_highlights(source_text)

    geojson = snapshot.geometry_geojson if snapshot is not None else None
    official_geom, geometry_invalid = _parse_official_geometry(geojson)

    if official_geom is not None:
        extraction_mode: ExtractionMode = "OFFICIAL_GEOMETRY"
    elif geometry_invalid:
        extraction_mode = "MANUAL_ONLY"
    elif highlights:
        extraction_mode = "REGEX_EXTRACTION"
    else:
        extraction_mode = "MANUAL_ONLY"

    volcano_lat = snapshot.volcano_lat if snapshot is not None else None
    volcano_lng = snapshot.volcano_lng if snapshot is not None else None
    regex_context = _build_regex_context_summary(highlights)

    group_ev_map = group_location_evidences or {}
    shelter_ev_map = shelter_location_evidences or {}

    sorted_groups = sorted(groups, key=lambda g: g.id)
    sorted_shelters = sorted(shelters, key=lambda s: s.id)

    group_assessments = [
        _assess_entity(
            entity_type="GROUP",
            entity_id=group.id,
            lat=group.lat,
            lng=group.lng,
            volcano_lat=volcano_lat,
            volcano_lng=volcano_lng,
            extraction_mode=extraction_mode,
            official_geom=official_geom,
            geometry_invalid=geometry_invalid,
            max_extracted_radius_km=max_extracted_radius_km,
            regex_context=regex_context,
            location_evidence=group_ev_map.get(group.id),
        )
        for group in sorted_groups
    ]

    shelter_assessments = [
        _assess_entity(
            entity_type="SHELTER",
            entity_id=shelter.id,
            lat=shelter.lat,
            lng=shelter.lng,
            volcano_lat=volcano_lat,
            volcano_lng=volcano_lng,
            extraction_mode=extraction_mode,
            official_geom=official_geom,
            geometry_invalid=geometry_invalid,
            max_extracted_radius_km=max_extracted_radius_km,
            regex_context=regex_context,
            location_evidence=shelter_ev_map.get(shelter.id),
        )
        for shelter in sorted_shelters
    ]

    return ExtractionResult(
        extraction_mode=extraction_mode,
        source_text=source_text,
        highlights=highlights,
        max_extracted_radius_km=max_extracted_radius_km,
        group_assessments=group_assessments,
        shelter_assessments=shelter_assessments,
    )


__all__ = [
    "ExtractionMode",
    "ExtractionResult",
    "SpatialRelation",
    "compass_bearing_8",
    "extract_recommendation",
    "extract_text_highlights",
    "haversine_km",
]
