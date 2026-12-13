"""Normalization and persistence boundary for MAGMA activity data.

MOCK is deliberately fixture-only. LIVE is fail-closed unless explicitly enabled;
the adapter never accepts an upstream URL from a caller.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import threading
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.config import Settings
from app.errors import ApiError
from app.models import MagmaSnapshot
from app.services.contracts import MagmaSnapshot as SnapshotDTO
from app.services.magma_transport import (
    HttpxTransport,
    MagmaHttpError,
    MagmaTransport,
    MagmaTransportError,
)
from app.services.planning_integration import PlanningIntegration
from app.services.planning_state import PlanningStateBoundary, SnapshotChange
from app.services.token_manager import MagmaAuthCooldown, MagmaTokenManager

FIXTURE = Path(__file__).resolve().parents[2] / "fixtures" / "magma_mock.json"
DISCLAIMER = "TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis."
GA_STATUS_LEVELS = {
    1: "Level I (Normal)",
    2: "Level II (Waspada)",
    3: "Level III (Siaga)",
    4: "Level IV (Awas)",
}
_REFRESH_LOCK = threading.Lock()


def normalize_status_level(value: Any) -> str | None:
    """Normalize documented numeric ga_status while preserving textual source values."""

    if value is None:
        return None
    if isinstance(value, int) and not isinstance(value, bool):
        return GA_STATUS_LEVELS.get(value)
    return value if isinstance(value, str) else None


class MagmaAdapter:
    def __init__(self, session: Session, settings: Settings, transport=None, planning_boundary: PlanningStateBoundary | None = None):
        self.session, self.settings = session, settings
        self.planning = PlanningIntegration(planning_boundary)
        self.transport = MagmaTransport(
            transport=transport or HttpxTransport(),
            min_pacing_sec=settings.magma_min_pacing_sec,
            timeout_sec=settings.magma_timeout_sec,
        )

    def _mode(self) -> str:
        if self.settings.magma_source_mode == "LIVE" and self.settings.use_magma_mock:
            raise ApiError(500, "INTERNAL_ERROR", "Konfigurasi MAGMA tidak konsisten.")
        return self.settings.magma_source_mode

    def _payload(self, code: str) -> dict[str, Any]:
        if self._mode() == "MOCK":
            payload = json.loads(FIXTURE.read_text(encoding="utf-8"))
            payload["volcano_code"] = code
            return payload
        if self._mode() != "LIVE":
            raise ApiError(503, "MAGMA_UNAVAILABLE", "Data MAGMA historis belum tersedia.")
        try:
            token = asyncio.run(MagmaTokenManager(self.session, self.transport, self.settings).ensure_token())
            ref = asyncio.run(self.transport.request("GET", "/data/api/v2/volcano/list", headers={"Authorization": f"Bearer {token}"}))
            rows = ref.payload if isinstance(ref.payload, list) else []
            match = next((r for r in rows if isinstance(r, dict) and r.get("ga_code") == code), None)
            if not match:
                raise ApiError(404, "NOT_FOUND", "Gunung api tidak ditemukan.")
            var = asyncio.run(self.transport.request("GET", f"/data/api/v2/volcano/var/{code}", headers={"Authorization": f"Bearer {token}"}))
            item = var.payload.get("data", [None])[0] if isinstance(var.payload, dict) else None
            item = item if isinstance(item, dict) else {}
            report = item.get("laporan_terakhir")
            report = report if isinstance(report, dict) else {}
            report_date = report.get("tanggal")
            try:
                published_date = date.fromisoformat(report_date) if isinstance(report_date, str) else None
            except ValueError:
                published_date = None
            return {"volcano_code": code, "volcano_name": match.get("ga_nama_gapi", ""), "volcano_lat": match.get("ga_lat_gapi"), "volcano_lng": match.get("ga_lon_gapi"), "status_level": normalize_status_level(match.get("ga_status")), "recommendation_text": None, "published_date": published_date.isoformat() if published_date else None, "geometry_geojson": None}
        except MagmaHttpError as exc:
            raise ApiError(503, "MAGMA_UNAVAILABLE", "Data MAGMA tidak tersedia.", {"upstream_code": exc.code}) from exc
        except (MagmaTransportError, MagmaAuthCooldown) as exc:
            raise ApiError(503, "MAGMA_UNAVAILABLE", "Data MAGMA sedang tidak dapat dihubungi. Coba lagi beberapa saat.") from exc

    def _dto(self, row: MagmaSnapshot) -> dict[str, Any]:
        payload = dict(row.normalized_payload)
        source = dict(row.source_meta or {})
        payload["status_level"] = normalize_status_level(payload.get("status_level"))
        if row.fetched_at is None:
            source["freshness"] = "UNAVAILABLE"
        elif source.get("sync_status") != "OK" or row.fetched_at.tzinfo is None or datetime.now(UTC) - row.fetched_at > timedelta(seconds=self.settings.magma_activity_ttl_sec):
            source["freshness"] = "STALE"
        else:
            source["freshness"] = "FRESH"
        payload.update({"id": row.id, "content_hash": row.content_hash, "source": source, "inventory_source_mode": row.inventory_source_mode, "plan_mode": row.plan_mode})
        return SnapshotDTO.model_validate(payload).model_dump(mode="json")

    def _save(self, code: str, payload: dict[str, Any]) -> tuple[dict[str, Any], bool]:
        now = datetime.now(UTC)
        material = {k: payload.get(k) for k in ("volcano_code", "volcano_name", "volcano_lat", "volcano_lng", "status_level", "recommendation_text", "geometry_geojson")}
        digest = hashlib.sha256(json.dumps(material, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
        previous = self.session.execute(select(MagmaSnapshot).where(MagmaSnapshot.volcano_code == code).order_by(desc(MagmaSnapshot.created_at))).scalars().first()
        changed = previous is None or previous.content_hash != digest
        source = {"magma_source_mode": self.settings.magma_source_mode, "freshness": "FRESH", "attribution": None if self.settings.magma_source_mode == "MOCK" else "MAGMA Indonesia, PVMBG", "source_label": "SIMULASI — bukan data resmi MAGMA" if self.settings.magma_source_mode == "MOCK" else "MAGMA Indonesia, PVMBG", "source_ref": "fixture:activity-v1" if self.settings.magma_source_mode == "MOCK" else "magma:/api/v2/volcano/var", "published_date": payload.get("published_date"), "published_at": None, "fetched_at": now.isoformat(), "last_checked_at": now.isoformat(), "sync_status": "OK", "disclaimer": DISCLAIMER}
        if changed:
            self.planning.apply_snapshot(SnapshotChange(code, self.settings.plan_mode, 0, digest, True))
        row = MagmaSnapshot(volcano_code=code, content_hash=digest, normalized_payload=material, source_meta=source, magma_source_mode=self.settings.magma_source_mode, inventory_source_mode=self.settings.inventory_source_mode, plan_mode=self.settings.plan_mode, fetched_at=now)
        self.session.add(row); self.session.commit(); self.session.refresh(row)
        return self._dto(row), changed

    def refresh(self, code: str | None):
        code = code or self.settings.default_volcano_code
        with _REFRESH_LOCK:
            latest = self.session.execute(select(MagmaSnapshot).where(MagmaSnapshot.volcano_code == code).order_by(desc(MagmaSnapshot.created_at))).scalars().first()
            if self.settings.magma_source_mode == "LIVE" and latest and latest.fetched_at and latest.fetched_at.tzinfo is not None:
                elapsed = (datetime.now(UTC) - latest.fetched_at).total_seconds()
                if elapsed < self.settings.magma_refresh_cooldown_sec:
                    retry_after = max(1, int(self.settings.magma_refresh_cooldown_sec - elapsed))
                    raise ApiError(429, "MAGMA_REFRESH_COOLDOWN", "Data MAGMA baru saja diperbarui. Coba lagi sebentar.", {"retry_after": retry_after}, {"Retry-After": str(retry_after)})
            snapshot, changed = self._save(code, self._payload(code))
            return {"snapshot": snapshot, "content_changed": changed, "invalidated_plan_ids": []}

    def latest(self, code: str | None):
        code = code or self.settings.default_volcano_code
        row = self.session.execute(select(MagmaSnapshot).where(MagmaSnapshot.volcano_code == code).order_by(desc(MagmaSnapshot.created_at))).scalars().first()
        if not row:
            raise ApiError(404, "NOT_FOUND", "Snapshot MAGMA belum tersedia.")
        return self._dto(row)

    def list_volcanoes(self):
        rows = self.session.execute(select(MagmaSnapshot).order_by(desc(MagmaSnapshot.created_at))).scalars().all()
        unique = {}
        for row in rows:
            unique.setdefault(row.volcano_code, row)
        return {"default_volcano_code": self.settings.default_volcano_code, "magma_source_mode": self.settings.magma_source_mode, "items": [{"volcano_code": r.volcano_code, "volcano_name": r.normalized_payload.get("volcano_name", ""), "province": None, "lat": r.normalized_payload.get("volcano_lat"), "lng": r.normalized_payload.get("volcano_lng"), "latest_status_level": normalize_status_level(r.normalized_payload.get("status_level"))} for r in unique.values()], "total": len(unique)}

    def snapshots(self, code, limit, offset):
        q = select(MagmaSnapshot).order_by(desc(MagmaSnapshot.created_at))
        if code: q = q.where(MagmaSnapshot.volcano_code == code)
        rows = self.session.execute(q).scalars().all()
        return {"items": [self._dto(r) for r in rows[offset:offset + limit]], "total": len(rows)}
