"""Pure DTO location evidence interpretation for Official Location Assessment (KRB).

Modul ini murni mengolah DTO dari ``app.services.contracts`` tanpa ORM, FastAPI,
maupun akses jaringan. Prinsip utama:
- Bukti kosong, gagal, stale, ambigu, atau lintas gunung -> ``UNKNOWN`` (bukan aman).
- Label KRB resmi dipertahankan apa adanya tanpa membuat kategori bahaya baru.
- KRB adalah konteks terpisah, bukan rekomendasi dinamis maupun izin transfer.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from typing import Literal

from app.services.contracts import (
    Freshness,
    KrbRecord,
    LocationEvidence,
    MagmaSourceMode,
    SourceMeta,
)

EntityKind = Literal["GROUP", "SHELTER"]

_COORD_TOLERANCE = 1e-7
_DEFAULT_UNKNOWN_NOTE = (
    "Bukti lokasi KRB tidak tersedia; bukan jaminan lokasi aman. "
    "Tinjau arahan operasional secara manual."
)


def _validate_finite_coords(lat: float, lng: float) -> tuple[float, float]:
    if isinstance(lat, bool) or isinstance(lng, bool):
        raise TypeError("Koordinat lat/lng tidak boleh bertipe boolean.")
    lat_f = float(lat)
    lng_f = float(lng)
    if not (math.isfinite(lat_f) and math.isfinite(lng_f)):
        raise ValueError("Koordinat lat/lng harus bernilai finite.")
    return lat_f, lng_f


def _coords_in_bounds(lat: float, lng: float) -> bool:
    return -90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0


def _sim_prefix(source: SourceMeta | None) -> str:
    if source is not None and source.magma_source_mode == MagmaSourceMode.MOCK:
        return "SIMULASI: "
    return ""


def _canonical_krb_key(record: KrbRecord) -> tuple[str, str, str]:
    return (
        record.label.strip(),
        (record.volcano_code or "").strip().upper(),
        (record.layer_ref or "").strip(),
    )


def _dedupe_and_sort_records(records: Sequence[KrbRecord]) -> list[KrbRecord]:
    seen: set[tuple[str, str, str]] = set()
    unique: list[KrbRecord] = []
    for record in records:
        key = _canonical_krb_key(record)
        if key not in seen:
            seen.add(key)
            unique.append(record)
    unique.sort(key=_canonical_krb_key)
    return unique


def build_unknown_location_evidence(
    *,
    entity_type: EntityKind,
    entity_id: int,
    lat: float,
    lng: float,
    reason: str | None = None,
    evidence_id: int | None = None,
    source: SourceMeta | None = None,
) -> LocationEvidence:
    """Bangun fallback ``LocationEvidence`` berstatus ``UNKNOWN``."""
    lat_f, lng_f = _validate_finite_coords(lat, lng)
    prefix = _sim_prefix(source)
    if reason and reason.strip():
        clean_reason = reason.strip()
        if prefix and clean_reason.upper().startswith("SIMULASI"):
            note = clean_reason
        else:
            note = f"{prefix}{clean_reason}"
    else:
        note = f"{prefix}{_DEFAULT_UNKNOWN_NOTE}"

    return LocationEvidence(
        id=evidence_id,
        entity_type=entity_type,
        entity_id=entity_id,
        lat=lat_f,
        lng=lng_f,
        status="UNKNOWN",
        krb_records=[],
        source=source,
        needs_operator_review=True,
        note=note,
    )


def interpret_location_evidence(
    *,
    entity_type: EntityKind,
    entity_id: int,
    lat: float,
    lng: float,
    pilot_volcano_code: str,
    records: Sequence[KrbRecord] | None,
    source: SourceMeta | None,
    evidence_id: int | None = None,
    is_ambiguous: bool = False,
    error_reason: str | None = None,
) -> LocationEvidence:
    """Normalisasi dan validasi bukti lokasi KRB secara konservatif.

    Menghasilkan ``AVAILABLE`` hanya apabila seluruh syarat berikut terpenuhi:
    1. Tidak ada error upstream dan tidak ditandai ambigu.
    2. Koordinat valid dalam rentang WGS84 (lat [-90, 90], lng [-180, 180]).
    3. ``source`` tersedia dengan ``freshness == FRESH`` dan ``sync_status == "OK"``.
    4. Minimal ada satu ``KrbRecord`` berlabel non-kosong yang ``volcano_code``-nya
       terverifikasi cocok dengan ``pilot_volcano_code``, serta tidak ada record
       beridentitas gunung kosong/ambigu yang tercampur.

    Dalam semua kondisi lainnya, hasil adalah ``UNKNOWN`` dengan ``needs_operator_review=True``.
    """
    lat_f, lng_f = _validate_finite_coords(lat, lng)

    if error_reason and error_reason.strip():
        return build_unknown_location_evidence(
            entity_type=entity_type,
            entity_id=entity_id,
            lat=lat_f,
            lng=lng_f,
            reason=(
                f"Bukti lokasi tidak dapat digunakan ({error_reason.strip()}); "
                "bukan jaminan aman. Tinjau secara manual."
            ),
            evidence_id=evidence_id,
            source=source,
        )

    if not _coords_in_bounds(lat_f, lng_f):
        return build_unknown_location_evidence(
            entity_type=entity_type,
            entity_id=entity_id,
            lat=lat_f,
            lng=lng_f,
            reason=(
                "Koordinat entitas berada di luar rentang geografis valid; "
                "bukti lokasi UNKNOWN. Tinjau secara manual."
            ),
            evidence_id=evidence_id,
            source=source,
        )

    if source is None:
        return build_unknown_location_evidence(
            entity_type=entity_type,
            entity_id=entity_id,
            lat=lat_f,
            lng=lng_f,
            reason=(
                "Metadata sumber bukti lokasi tidak tersedia (fitur nonaktif atau belum "
                "diambil); bukan jaminan lokasi aman. Tinjau secara manual."
            ),
            evidence_id=evidence_id,
            source=None,
        )

    if source.freshness != Freshness.FRESH or source.sync_status != "OK":
        return build_unknown_location_evidence(
            entity_type=entity_type,
            entity_id=entity_id,
            lat=lat_f,
            lng=lng_f,
            reason=(
                f"Bukti lokasi berstatus {source.freshness.value}/{source.sync_status} "
                "sehingga tidak berlaku untuk penilaian otomatis; bukan jaminan aman. "
                "Tinjau secara manual."
            ),
            evidence_id=evidence_id,
            source=source,
        )

    if is_ambiguous:
        return build_unknown_location_evidence(
            entity_type=entity_type,
            entity_id=entity_id,
            lat=lat_f,
            lng=lng_f,
            reason=(
                "Hasil cakupan lokasi bersifat ambigu; bukan jaminan lokasi aman. "
                "Tinjau bukti dan arahan secara manual."
            ),
            evidence_id=evidence_id,
            source=source,
        )

    pilot_norm = pilot_volcano_code.strip().upper()
    if not pilot_norm:
        return build_unknown_location_evidence(
            entity_type=entity_type,
            entity_id=entity_id,
            lat=lat_f,
            lng=lng_f,
            reason=(
                "Kode gunung pilot tidak tersedia untuk memverifikasi identitas KRB; "
                "tinjau secara manual."
            ),
            evidence_id=evidence_id,
            source=source,
        )

    if not records:
        return build_unknown_location_evidence(
            entity_type=entity_type,
            entity_id=entity_id,
            lat=lat_f,
            lng=lng_f,
            reason=(
                "Tidak ditemukan cakupan KRB pada koordinat ini (no coverage); "
                "bukan jaminan lokasi aman. Tinjau secara manual."
            ),
            evidence_id=evidence_id,
            source=source,
        )

    matched_records: list[KrbRecord] = []
    other_volcano_count = 0
    unverified_identity_count = 0
    blank_label_count = 0

    for record in records:
        if not record.label.strip():
            blank_label_count += 1
            continue
        if record.volcano_code is None or not record.volcano_code.strip():
            unverified_identity_count += 1
            continue
        if record.volcano_code.strip().upper() == pilot_norm:
            matched_records.append(record)
        else:
            other_volcano_count += 1

    if unverified_identity_count > 0:
        return build_unknown_location_evidence(
            entity_type=entity_type,
            entity_id=entity_id,
            lat=lat_f,
            lng=lng_f,
            reason=(
                "Terdapat catatan KRB tanpa identitas gunung terverifikasi sehingga "
                "hasil bersifat ambigu; bukan jaminan lokasi aman. Tinjau secara manual."
            ),
            evidence_id=evidence_id,
            source=source,
        )

    if not matched_records:
        if other_volcano_count > 0:
            reason = (
                "Catatan KRB yang ditemukan berasal dari gunung selain pilot aktif "
                "sehingga tidak dikaitkan; bukan jaminan lokasi aman. Tinjau secara manual."
            )
        elif blank_label_count > 0:
            reason = (
                "Catatan KRB tidak memiliki label resmi yang valid; "
                "bukan jaminan lokasi aman. Tinjau secara manual."
            )
        else:
            reason = (
                "Tidak ditemukan catatan KRB yang relevan untuk pilot aktif; "
                "bukan jaminan lokasi aman. Tinjau secara manual."
            )
        return build_unknown_location_evidence(
            entity_type=entity_type,
            entity_id=entity_id,
            lat=lat_f,
            lng=lng_f,
            reason=reason,
            evidence_id=evidence_id,
            source=source,
        )

    deduped = _dedupe_and_sort_records(matched_records)
    prefix = _sim_prefix(source)
    labels_preview = ", ".join(r.label.strip() for r in deduped)
    extra = (
        " Catatan dari gunung lain diabaikan."
        if other_volcano_count > 0
        else ""
    )
    note = (
        f"{prefix}Konteks KRB resmi tersedia ({labels_preview}). "
        "KRB bukan rekomendasi aktivitas terkini, bukan izin transfer, dan bukan "
        f"hard constraint otomatis; tetap tinjau arahan petugas.{extra}"
    )

    return LocationEvidence(
        id=evidence_id,
        entity_type=entity_type,
        entity_id=entity_id,
        lat=lat_f,
        lng=lng_f,
        status="AVAILABLE",
        krb_records=deduped,
        source=source,
        needs_operator_review=True,
        note=note,
    )


def _source_validity_signature(
    source: SourceMeta | None,
) -> tuple[MagmaSourceMode, Freshness, str] | None:
    if source is None:
        return None
    return (source.magma_source_mode, source.freshness, source.sync_status)


def is_location_evidence_material_change(
    previous: LocationEvidence | None,
    current: LocationEvidence,
) -> bool:
    """Tentukan apakah pembaruan ``LocationEvidence`` bersifat material bagi planning state.

    Perubahan non-material (seperti pembaruan ``fetched_at``, ``last_checked_at``,
    ``id``, atau teks ``note`` tanpa perubahan fakta bukti) mengembalikan ``False``.
    """
    if previous is None:
        return current.status == "AVAILABLE"

    if (previous.entity_type, previous.entity_id) != (
        current.entity_type,
        current.entity_id,
    ):
        return True

    if not (
        math.isclose(previous.lat, current.lat, abs_tol=_COORD_TOLERANCE)
        and math.isclose(previous.lng, current.lng, abs_tol=_COORD_TOLERANCE)
    ):
        return True

    if previous.status != current.status:
        return True

    prev_records = tuple(sorted(_canonical_krb_key(r) for r in previous.krb_records))
    curr_records = tuple(sorted(_canonical_krb_key(r) for r in current.krb_records))
    if prev_records != curr_records:
        return True

    return _source_validity_signature(previous.source) != _source_validity_signature(
        current.source
    )


__all__ = [
    "EntityKind",
    "build_unknown_location_evidence",
    "interpret_location_evidence",
    "is_location_evidence_material_change",
]
