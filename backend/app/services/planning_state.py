"""Boundary milik Inventory/Plans (Echa).

Semua perubahan revision dan invalidasi harus berada dalam satu transaksi
yang memegang lock planning_state. Interface diputuskan bersama Nafis/Echa
sebelum adapter MAGMA atau router inventory memanggil service ini.

STATUS: PENDING REVIEW — dokumentasi interface, bukan implementasi.
Business logic (increment revision, invalidation, approval) tetap milik Echa.
Adapter MAGMA tidak boleh membuat mekanisme invalidasi terpisah; ia hanya
melaporkan perubahan relevan ke boundary ini melalui kontrak di bawah.

Kebutuhan bersama yang harus dipenuhi implementasi Echa:

1. Satu baris state per (volcano_code, plan_mode), dengan inventory_revision,
   assessment_revision, snapshot aktif dan snapshot_content_hash.
2. Perubahan material — snapshot resmi relevan, bukti lokasi material/kehilangan
   validitas, perubahan izin/keputusan, inventory — meningkatkan revision dan
   menginvalidasi assessment/plan dalam SATU transaksi yang sama.
3. Lock state dipegang saat snapshot dan saat persist, dilepaskan saat solver
   berjalan. Sebelum persist, lock diambil lagi dan fingerprint/freshness/mode
   divalidasi ulang; perubahan setelah snapshot menghasilkan STALE, bukan DRAFT.
4. Fetch identik/nonmaterial dan gunung lain tidak menaikkan revision.
   Gap expiry tidak dihapus oleh refresh baru; validitas dihitung ulang saat read.
5. Transaction ownership berada di service ini. Pemanggil tidak boleh
   meng-commit/invalidate sendiri atau menahan DB transaction saat komputasi.
"""

from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class SnapshotChange:
    """Perubahan snapshot resmi yang dilaporkan adapter ke boundary."""

    volcano_code: str
    plan_mode: str
    snapshot_id: int
    content_hash: str
    material: bool


@dataclass(frozen=True)
class LocationEvidenceChange:
    """Perubahan bukti lokasi yang material bagi suatu entitas."""

    entity_type: str
    entity_id: int
    material: bool
    evidence_ref: str | None


@dataclass(frozen=True)
class PlanningSnapshot:
    """Hasil pembacaan state di bawah lock, dipakai solver."""

    volcano_code: str
    plan_mode: str
    snapshot_content_hash: str
    inventory_revision: int
    assessment_revision: int
    current_assessment_id: int | None


class PlanningStateBoundary(Protocol):
    """Interface bersama Nafis ↔ Echa. Implementasi oleh feature branch Echa."""

    def read_locked(self, volcano_code: str, plan_mode: str) -> PlanningSnapshot:
        """Ambil snapshot konsisten; lock dilepaskan sebelum solver berjalan."""
        ...

    def apply_changes(
        self,
        snapshot: SnapshotChange | None,
        location: LocationEvidenceChange | None,
    ) -> bool:
        """Terapkan perubahan relevan secara atomik; bool menandai invalidasi."""
        ...

    def validate_before_persist(self, snapshot: PlanningSnapshot) -> bool:
        """Lock ulang lalu cek revision/fingerprint/freshness/mode saat persist."""
        ...


__all__ = [
    "LocationEvidenceChange",
    "PlanningSnapshot",
    "PlanningStateBoundary",
    "SnapshotChange",
]
