"""Controlled Location Awareness refresh boundary (owner: Backend Core / Nafis)."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.config import Settings
from app.errors import ApiError
from app.models import LivestockGroup, LocationAssessment, MagmaSnapshot, Shelter
from app.services.contracts import KrbRecord, SourceMeta
from app.services.location_evidence import interpret_location_evidence
from app.services.magma_transport import (
    HttpxTransport,
    MagmaTransport,
    MagmaTransportError,
)
from app.services.token_manager import MagmaTokenManager


class LocationAwarenessService:
    def __init__(self, session: Session, settings: Settings, transport: MagmaTransport | None = None):
        self.session = session
        self.settings = settings
        self.transport = transport

    def _entity(self, entity_type: str, entity_id: int):
        model = LivestockGroup if entity_type == "GROUP" else Shelter
        return self.session.execute(
            select(model).where(
                model.id == entity_id,
                model.volcano_code == self.settings.default_volcano_code,
                model.inventory_source_mode == self.settings.inventory_source_mode,
            )
        ).scalar_one_or_none()

    def _cached(self, entity_type: str, entity_id: int) -> LocationAssessment | None:
        row = self.session.execute(
            select(LocationAssessment)
            .where(
                LocationAssessment.entity_type == entity_type,
                LocationAssessment.entity_id == entity_id,
                LocationAssessment.volcano_code == self.settings.default_volcano_code,
            )
            .order_by(desc(LocationAssessment.created_at))
        ).scalars().first()
        if row and row.created_at and row.created_at >= datetime.now(UTC) - timedelta(seconds=self.settings.location_evidence_ttl_sec):
            return row
        return None

    def _source(self, *, status: str = "OK") -> SourceMeta:
        now = datetime.now(UTC)
        return SourceMeta(
            magma_source_mode=self.settings.magma_source_mode,
            freshness="FRESH",
            attribution=None if self.settings.magma_source_mode == "MOCK" else "MAGMA Indonesia, PVMBG",
            source_label="SIMULASI — bukan data resmi MAGMA" if self.settings.magma_source_mode == "MOCK" else "MAGMA Indonesia, PVMBG",
            source_ref="fixture:location-awareness-v1" if self.settings.magma_source_mode == "MOCK" else "magma:/api/public/geohazard/my-location",
            published_at=None,
            fetched_at=now,
            last_checked_at=now,
            sync_status=status,
            disclaimer="TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan perintah evakuasi otomatis.",
        )

    def _unknown(self, entity, entity_type: str, reason: str):
        source = None if self.settings.magma_source_mode == "MOCK" else self._source(status="ERROR")
        return interpret_location_evidence(
            entity_type=entity_type, entity_id=entity.id, lat=entity.lat, lng=entity.lng,
            pilot_volcano_code=self.settings.default_volcano_code, records=[], source=source,
            error_reason=reason,
        )

    def _live_records(self, payload: Any, official_name: str | None) -> tuple[list[KrbRecord], bool]:
        data = payload.get("data") if isinstance(payload, dict) else None
        data = data if isinstance(data, dict) else {}
        feature = data.get("volcano")
        if isinstance(feature, list):
            if len(feature) != 1:
                return [], True
            feature = feature[0]
        if not isinstance(feature, dict):
            return [], False
        name = str(feature.get("namobj") or "").strip()
        if not name or not official_name or name.casefold() != official_name.casefold():
            return [], True
        level = feature.get("indga")
        try:
            level_i = int(level)
        except (TypeError, ValueError):
            return [], True
        if level_i not in (1, 2, 3):
            return [], True
        label = str(feature.get("label") or feature.get("remark") or f"indga={level_i}").strip()
        ref = str(feature.get("id") or feature.get("feature_id") or "location-awareness")
        return [KrbRecord(label=label, volcano_code=self.settings.default_volcano_code, layer_ref=ref)], False

    def _fetch(self, entity, entity_type: str):
        if not self.settings.enable_location_awareness or self.settings.magma_source_mode != "LIVE":
            return self._unknown(entity, entity_type, "Location Awareness belum aktif atau data resmi belum tersedia.")
        if self.transport is None:
            self.transport = MagmaTransport(transport=HttpxTransport(), min_pacing_sec=self.settings.magma_min_pacing_sec, timeout_sec=self.settings.magma_timeout_sec)
        try:
            token = asyncio.run(MagmaTokenManager(self.session, self.transport, self.settings).ensure_token())
            response = asyncio.run(self.transport.request("GET", "/data/api/public/geohazard/my-location", {"lat": entity.lat, "lng": entity.lng}, {"Authorization": f"Bearer {token}"}))
            snapshot = self.session.execute(select(MagmaSnapshot).where(MagmaSnapshot.volcano_code == self.settings.default_volcano_code).order_by(desc(MagmaSnapshot.created_at))).scalars().first()
            official_name = snapshot.normalized_payload.get("volcano_name") if snapshot else None
            records, ambiguous = self._live_records(response.payload, official_name)
            return interpret_location_evidence(entity_type=entity_type, entity_id=entity.id, lat=entity.lat, lng=entity.lng, pilot_volcano_code=self.settings.default_volcano_code, records=records, source=self._source(), is_ambiguous=ambiguous)
        except (KeyError, TypeError, ValueError, MagmaTransportError):
            return self._unknown(entity, entity_type, "Permintaan bukti lokasi gagal atau respons tidak dapat diverifikasi.")

    def refresh(self, entities: list[dict[str, Any]]):
        if len(entities) > 10:
            raise ApiError(400, "VALIDATION_ERROR", "Maksimal 10 entitas unik per refresh.")
        seen: set[tuple[str, int]] = set()
        items = []
        for requested in entities:
            entity_type, entity_id = requested["entity_type"], requested["entity_id"]
            key = (entity_type, entity_id)
            if key in seen:
                continue
            seen.add(key)
            entity = self._entity(entity_type, entity_id)
            if entity is None:
                raise ApiError(404, "NOT_FOUND", "Entitas tidak ditemukan dalam scope pilot.")
            cached = self._cached(entity_type, entity_id)
            if cached:
                from app.services.contracts import LocationEvidence
                cached_payload = dict(cached.evidence)
                cached_payload.update(
                    id=cached.id,
                    entity_type=entity_type,
                    entity_id=entity_id,
                    lat=cached.lat,
                    lng=cached.lng,
                    source=cached.source_meta,
                )
                items.append(LocationEvidence.model_validate(cached_payload).model_dump(mode="json"))
                continue
            evidence = self._fetch(entity, entity_type)
            row = LocationAssessment(volcano_code=self.settings.default_volcano_code, entity_type=entity_type, entity_id=entity_id, lat=entity.lat, lng=entity.lng, evidence=evidence.model_dump(mode="json", exclude={"id", "source"}), source_meta=evidence.source.model_dump(mode="json") if evidence.source else None)
            self.session.add(row); self.session.commit(); self.session.refresh(row)
            evidence = evidence.model_copy(update={"id": row.id})
            items.append(evidence.model_dump(mode="json"))
        return {"items": items, "total": len(items), "invalidated_plan_ids": []}
