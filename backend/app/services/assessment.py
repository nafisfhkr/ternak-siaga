"""Build and persist coordinator-verified planning assessments."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.config import Settings
from app.errors import ApiError
from app.models import (
    ExclusionRule as ExclusionRuleRow,
)
from app.models import (
    LivestockGroup as LivestockGroupRow,
)
from app.models import (
    LocationAssessment,
    PlanningState,
)
from app.models import (
    MagmaSnapshot as MagmaSnapshotRow,
)
from app.models import (
    PlanningAssessment as PlanningAssessmentRow,
)
from app.models import (
    Shelter as ShelterRow,
)
from app.models import (
    Vehicle as VehicleRow,
)
from app.schemas import ConfirmAssessmentRequest
from app.services.contracts import (
    ExclusionReason,
    ExclusionRule,
    Fingerprint,
    LivestockGroup,
    LocationEvidence,
    MagmaSnapshot,
    PlanningAssessment,
    ReviewDecision,
    ReviewItem,
    Shelter,
    SourceMeta,
    SourceModes,
    Staging,
    Vehicle,
    VerifiedConstraints,
    VerifiedPriority,
)
from app.services.extractor import extract_recommendation
from app.services.magma_adapter import normalize_status_level
from app.services.planning_state import get_state, invalidate_scope

DISCLAIMER = (
    "TernakSiaga bukan kanal peringatan resmi PVMBG dan tidak menerbitkan "
    "perintah evakuasi otomatis."
)


def _now() -> datetime:
    return datetime.now(UTC)


def _scope(settings: Settings) -> tuple[str, str, str]:
    return (
        settings.default_volcano_code,
        settings.inventory_source_mode,
        settings.plan_mode,
    )


def _group(row: LivestockGroupRow) -> LivestockGroup:
    staging = Staging.model_validate(row.staging) if row.staging is not None else None
    return LivestockGroup(
        id=row.id,
        group_code=row.group_code,
        name=row.name,
        species=row.species,
        lat=row.lat,
        lng=row.lng,
        verified_count=row.verified_count,
        is_ready=row.is_ready,
        priority=row.priority,
        staging=staging,
        updated_at=row.updated_at,
    )


def _vehicle(row: VehicleRow) -> Vehicle:
    return Vehicle(
        id=row.id,
        label=row.label,
        compatible_species=row.compatible_species,
        capacity_per_trip=row.capacity_per_trip,
        remaining_permitted_trips=row.remaining_permitted_trips,
        is_available=row.is_available,
        total_effective_capacity=row.capacity_per_trip * row.remaining_permitted_trips,
        updated_at=row.updated_at,
    )


def _shelter(row: ShelterRow) -> Shelter:
    return Shelter(
        id=row.id,
        name=row.name,
        compatible_species=row.compatible_species,
        lat=row.lat,
        lng=row.lng,
        remaining_capacity=row.remaining_capacity,
        is_verified=row.is_verified,
        updated_at=row.updated_at,
    )


def _exclusion(row: ExclusionRuleRow) -> ExclusionRule:
    return ExclusionRule(
        id=row.id,
        group_id=row.group_id,
        vehicle_id=row.vehicle_id,
        shelter_id=row.shelter_id,
        reason=row.reason,
        updated_at=row.updated_at,
    )


class AssessmentService:
    def __init__(self, session: Session, settings: Settings):
        self.session = session
        self.settings = settings

    def _rows(self):
        volcano, inventory_mode, _ = _scope(self.settings)
        groups = self.session.scalars(
            select(LivestockGroupRow)
            .where(
                LivestockGroupRow.volcano_code == volcano,
                LivestockGroupRow.inventory_source_mode == inventory_mode,
            )
            .order_by(LivestockGroupRow.id)
        ).all()
        vehicles = self.session.scalars(
            select(VehicleRow)
            .where(
                VehicleRow.volcano_code == volcano,
                VehicleRow.inventory_source_mode == inventory_mode,
            )
            .order_by(VehicleRow.id)
        ).all()
        shelters = self.session.scalars(
            select(ShelterRow)
            .where(
                ShelterRow.volcano_code == volcano,
                ShelterRow.inventory_source_mode == inventory_mode,
            )
            .order_by(ShelterRow.id)
        ).all()
        exclusions = self.session.scalars(
            select(ExclusionRuleRow)
            .where(
                ExclusionRuleRow.volcano_code == volcano,
                ExclusionRuleRow.inventory_source_mode == inventory_mode,
            )
            .order_by(ExclusionRuleRow.id)
        ).all()
        return groups, vehicles, shelters, exclusions

    def _snapshot(self) -> tuple[MagmaSnapshotRow | None, MagmaSnapshot | None]:
        volcano, inventory_mode, plan_mode = _scope(self.settings)
        row = self.session.scalar(
            select(MagmaSnapshotRow)
            .where(
                MagmaSnapshotRow.volcano_code == volcano,
                MagmaSnapshotRow.magma_source_mode == self.settings.magma_source_mode,
                MagmaSnapshotRow.inventory_source_mode == inventory_mode,
                MagmaSnapshotRow.plan_mode == plan_mode,
            )
            .order_by(desc(MagmaSnapshotRow.created_at), desc(MagmaSnapshotRow.id))
        )
        if row is None:
            return None, None
        source = dict(row.source_meta or {})
        fetched = row.fetched_at
        if fetched is None:
            source["freshness"] = "UNAVAILABLE"
        elif fetched.tzinfo is None or (
            source.get("sync_status") != "OK"
            or _now() - fetched > timedelta(seconds=self.settings.magma_activity_ttl_sec)
        ):
            source["freshness"] = "STALE"
        else:
            source["freshness"] = "FRESH"
        payload = dict(row.normalized_payload or {})
        payload["status_level"] = normalize_status_level(payload.get("status_level"))
        payload.update(
            {
                "id": row.id,
                "content_hash": row.content_hash,
                "source": source,
                "inventory_source_mode": row.inventory_source_mode,
                "plan_mode": row.plan_mode,
            }
        )
        return row, MagmaSnapshot.model_validate(payload)

    def _location_evidence(
        self,
        entity_type: str,
        entity_id: int,
        lat: float,
        lng: float,
    ) -> LocationEvidence | None:
        volcano = self.settings.default_volcano_code
        row = self.session.scalar(
            select(LocationAssessment)
            .where(
                LocationAssessment.volcano_code == volcano,
                LocationAssessment.entity_type == entity_type,
                LocationAssessment.entity_id == entity_id,
                LocationAssessment.lat == lat,
                LocationAssessment.lng == lng,
            )
            .order_by(desc(LocationAssessment.created_at), desc(LocationAssessment.id))
        )
        if row is None:
            return None
        evidence = dict(row.evidence or {})
        fresh = (
            row.created_at is not None
            and row.created_at.tzinfo is not None
            and _now() - row.created_at
            <= timedelta(seconds=self.settings.location_evidence_ttl_sec)
        )
        source = None
        if row.source_meta:
            source_payload = dict(row.source_meta)
            source_payload["freshness"] = "FRESH" if fresh else "STALE"
            source = SourceMeta.model_validate(source_payload)
        if not fresh:
            evidence["status"] = "UNKNOWN"
            evidence["needs_operator_review"] = True
            evidence["note"] = "Bukti lokasi kedaluwarsa; tinjau secara manual."
        evidence.update(
            {
                "id": row.id,
                "entity_type": entity_type,
                "entity_id": entity_id,
                "lat": lat,
                "lng": lng,
                "source": source.model_dump(mode="json") if source else None,
            }
        )
        return LocationEvidence.model_validate(evidence)

    def _state(self) -> PlanningState | None:
        volcano, _, plan_mode = _scope(self.settings)
        return get_state(self.session, volcano, plan_mode)

    def _assessment(self, state: PlanningState | None) -> PlanningAssessmentRow | None:
        if state is None or state.current_assessment_id is None:
            return None
        return self.session.get(PlanningAssessmentRow, state.current_assessment_id)

    def evaluate(self) -> dict[str, Any]:
        _, _, plan_mode = _scope(self.settings)
        groups_rows, vehicles_rows, shelters_rows, exclusions_rows = self._rows()
        groups = [_group(row) for row in groups_rows]
        vehicles = [_vehicle(row) for row in vehicles_rows]
        shelters = [_shelter(row) for row in shelters_rows]
        exclusions = [_exclusion(row) for row in exclusions_rows]
        snapshot_row, snapshot = self._snapshot()
        state = self._state()
        inventory_revision = state.inventory_revision if state else 0
        assessment_revision = state.assessment_revision if state else 0
        fingerprint = {
            "snapshot_content_hash": snapshot_row.content_hash if snapshot_row else None,
            "inventory_revision": inventory_revision,
            "assessment_revision": assessment_revision,
        }

        group_location = {
            row.id: evidence
            for row in groups_rows
            if (evidence := self._location_evidence("GROUP", row.id, row.lat, row.lng))
        }
        shelter_location = {
            row.id: evidence
            for row in shelters_rows
            if (evidence := self._location_evidence("SHELTER", row.id, row.lat, row.lng))
        }
        extraction = extract_recommendation(
            snapshot=snapshot,
            groups=groups,
            shelters=shelters,
            group_location_evidences=group_location,
            shelter_location_evidences=shelter_location,
        )

        current_assessment = self._assessment(state)
        prior_decisions = {
            d.get("item_key"): d for d in (current_assessment.decisions or [])
        } if current_assessment else {}
        assessment_current = bool(
            current_assessment
            and current_assessment.status == "VERIFIED"
            and current_assessment.valid_until > _now()
            and current_assessment.fingerprint.get("snapshot_content_hash") == fingerprint["snapshot_content_hash"]
            and current_assessment.fingerprint.get("inventory_revision") == inventory_revision
            and current_assessment.fingerprint.get("assessment_revision") == assessment_revision
        )

        item_specs = [
            *(("GROUP", row.id) for row in groups_rows),
            *(("VEHICLE", row.id) for row in vehicles_rows),
            *(("SHELTER", row.id) for row in shelters_rows),
            ("EXCLUSIONS", None),
            ("DIRECTIVE", None),
        ]
        review_items: list[ReviewItem] = []
        for entity_type, entity_id in item_specs:
            item_key = f"{entity_type}:{entity_id}" if entity_id is not None else entity_type
            prior = prior_decisions.get(item_key)
            prior_dto = ReviewDecision.model_validate(prior) if prior else None
            reusable = bool(
                assessment_current and prior_dto and prior_dto.valid_until > _now()
            )
            reason = [] if reusable else [
                "DECISION_EXPIRED" if prior_dto and prior_dto.valid_until <= _now()
                else "INVENTORY_CHANGED" if current_assessment and not assessment_current
                else "FIRST_REVIEW"
            ]
            review_items.append(
                ReviewItem(
                    item_key=item_key,
                    entity_type=entity_type,
                    entity_id=entity_id,
                    status="REUSABLE" if reusable else "NEEDS_REVIEW",
                    reason_codes=reason,
                    previous_decision_ref=(f"assessment:{current_assessment.id}:{item_key}" if reusable else None),
                    previous_decision=prior_dto if reusable else None,
                )
            )

        blockers: list[dict[str, str]] = []
        if snapshot is None:
            blockers.append({"code": "MAGMA_SNAPSHOT_UNAVAILABLE", "message": "Belum ada snapshot MAGMA tersimpan untuk pilot ini."})
        elif snapshot.source.freshness != "FRESH":
            blockers.append({"code": "MAGMA_STALE", "message": "Snapshot MAGMA sudah tidak fresh; verifikasi ditutup sampai bukti baru tersedia."})
        elif snapshot.source.magma_source_mode == "MOCK":
            blockers.append({"code": "MAGMA_MOCK_DISABLED", "message": "Data sintetis tidak dapat dipakai untuk verifikasi atau rencana."})
        elif snapshot.source.magma_source_mode == "HISTORICAL":
            blockers.append({"code": "MAGMA_HISTORICAL_DISABLED", "message": "Data historis tidak dapat dipakai sebagai kondisi MAGMA aktif untuk verifikasi atau rencana."})
        can_confirm = snapshot is not None and not blockers and bool(snapshot.recommendation_text or snapshot.status_level)
        if snapshot is not None and not (snapshot.recommendation_text or snapshot.status_level):
            blockers.append({"code": "MAGMA_EVIDENCE_INSUFFICIENT", "message": "Snapshot belum memuat bukti status atau rekomendasi yang dapat ditinjau."})

        return {
            "snapshot_id": snapshot_row.id if snapshot_row else None,
            "snapshot": snapshot.model_dump(mode="json") if snapshot else None,
            "fingerprint": fingerprint,
            "plan_mode": plan_mode,
            "extraction_mode": extraction.extraction_mode,
            "source_text": extraction.source_text,
            "highlights": [item.model_dump(mode="json") for item in extraction.highlights],
            "max_extracted_radius_km": extraction.max_extracted_radius_km,
            "group_assessments": [item.model_dump(mode="json") for item in extraction.group_assessments],
            "shelter_assessments": [item.model_dump(mode="json") for item in extraction.shelter_assessments],
            "inventory": {
                "groups": [item.model_dump(mode="json") for item in groups],
                "vehicles": [item.model_dump(mode="json") for item in vehicles],
                "shelters": [item.model_dump(mode="json") for item in shelters],
                "exclusions": [item.model_dump(mode="json") for item in exclusions],
            },
            "review_items": [item.model_dump(mode="json") for item in review_items],
            "review_summary": {
                "needs_review": sum(item.status == "NEEDS_REVIEW" for item in review_items),
                "reusable": sum(item.status == "REUSABLE" for item in review_items),
            },
            "can_confirm": can_confirm,
            "blockers": blockers,
            "disclaimer": DISCLAIMER,
        }

    def confirm(self, body: ConfirmAssessmentRequest, user_id: int) -> tuple[dict[str, Any], int]:
        preview = self.evaluate()
        snapshot_row, snapshot = self._snapshot()
        if not preview["can_confirm"] or snapshot_row is None or snapshot is None:
            raise ApiError(409, "MAGMA_STALE", "Bukti MAGMA tidak tersedia atau tidak memenuhi syarat.")
        if body.snapshot_id != snapshot_row.id and body.expected_fingerprint.snapshot_content_hash != snapshot_row.content_hash:
            raise ApiError(409, "REVISION_CONFLICT", "Snapshot telah berubah; muat ulang evaluasi.")
        actual = preview["fingerprint"]
        if (
            body.expected_fingerprint.snapshot_content_hash != actual["snapshot_content_hash"]
            or body.expected_fingerprint.inventory_revision != actual["inventory_revision"]
            or body.expected_fingerprint.assessment_revision != actual["assessment_revision"]
        ):
            raise ApiError(409, "REVISION_CONFLICT", "Inventaris atau assessment berubah; muat ulang evaluasi.")
        if not body.directive_confirmed or not body.directive_note.strip():
            raise ApiError(400, "VALIDATION_ERROR", "Konfirmasi dan catatan arahan wajib diisi.")

        items = {item["item_key"]: item for item in preview["review_items"]}
        explicit: dict[str, ReviewDecision] = {}
        for decision in body.decisions:
            if decision.item_key in explicit or decision.item_key not in items:
                raise ApiError(400, "VALIDATION_ERROR", "Keputusan duplikat atau tidak dikenal.")
            explicit[decision.item_key] = decision
        prior_assessment = self._assessment(self._state())
        prior = {d.get("item_key"): d for d in (prior_assessment.decisions or [])} if prior_assessment else {}
        previous_refs = {
            item["previous_decision_ref"]: item["item_key"]
            for item in items.values()
            if item["previous_decision_ref"]
        }
        if len(set(body.reuse_decision_refs)) != len(body.reuse_decision_refs):
            raise ApiError(400, "VALIDATION_ERROR", "Referensi reuse duplikat.")
        reused: dict[str, ReviewDecision] = {}
        for ref in body.reuse_decision_refs:
            key = previous_refs.get(ref)
            if key is None or key in reused or key in explicit:
                raise ApiError(409, "ASSESSMENT_STALE", "Keputusan yang dipakai ulang sudah tidak valid.")
            decision = ReviewDecision.model_validate(prior[key])
            if decision.valid_until <= _now():
                raise ApiError(409, "ASSESSMENT_STALE", "Keputusan yang dipakai ulang telah kedaluwarsa.")
            reused[key] = decision
        decisions: dict[str, ReviewDecision] = {**reused, **explicit}
        if set(decisions) != set(items):
            missing = sorted(set(items) - set(decisions))
            raise ApiError(400, "VALIDATION_ERROR", f"Keputusan wajib belum lengkap: {', '.join(missing)}")

        groups, vehicles, shelters, exclusions = self._rows()
        group_by_id = {row.id: row for row in groups}
        vehicle_by_id = {row.id: row for row in vehicles}
        shelter_by_id = {row.id: row for row in shelters}
        allowed_refs = {f"snapshot:{snapshot_row.id}"}
        location_refs: dict[str, set[str]] = {}
        for entity_type, assessments in (
            ("GROUP", preview["group_assessments"]),
            ("SHELTER", preview["shelter_assessments"]),
        ):
            for item in assessments:
                evidence = item.get("location_evidence")
                if evidence and evidence.get("id"):
                    key = f"{entity_type}:{item['entity_id']}"
                    location_refs[key] = {f"location:{evidence['id']}"}
        for key, decision in decisions.items():
            item = items[key]
            entity_type, entity_id = item["entity_type"], item["entity_id"]
            if (
                not decision.reason.strip()
                or decision.valid_until.tzinfo is None
                or decision.valid_until <= _now()
            ):
                raise ApiError(400, "VALIDATION_ERROR", "Alasan dan masa berlaku keputusan wajib valid.")
            valid_refs = allowed_refs | location_refs.get(key, set())
            if len(set(decision.evidence_refs)) != len(decision.evidence_refs) or not set(decision.evidence_refs).issubset(valid_refs):
                raise ApiError(400, "VALIDATION_ERROR", "Referensi bukti tidak tersedia pada preview aktif.")
            if entity_type == "DIRECTIVE" and decision.action != "CONFIRM":
                raise ApiError(400, "VALIDATION_ERROR", "Arahan hanya dapat dikonfirmasi.")
            if entity_type == "DIRECTIVE" and decision.reason.strip() != body.directive_note.strip():
                raise ApiError(400, "VALIDATION_ERROR", "Alasan arahan harus sama dengan catatan arahan yang dikonfirmasi.")
            if entity_type == "EXCLUSIONS" and decision.action != "CONFIRM":
                raise ApiError(400, "VALIDATION_ERROR", "Aturan pengecualian harus dikonfirmasi.")
            if entity_type in ("EXCLUSIONS", "DIRECTIVE") and decision.priority is not None:
                raise ApiError(400, "VALIDATION_ERROR", "Keputusan konfirmasi tidak menerima prioritas.")
            if entity_type == "GROUP":
                row = group_by_id[entity_id]
                if decision.action not in ("INCLUDE", "EXCLUDE"):
                    raise ApiError(400, "VALIDATION_ERROR", "Keputusan kelompok harus INCLUDE atau EXCLUDE.")
                if decision.action == "INCLUDE" and (not row.is_ready or decision.priority is None):
                    raise ApiError(400, "VALIDATION_ERROR", "Kelompok belum siap atau prioritas belum ditetapkan.")
                if decision.action != "INCLUDE" and decision.priority is not None:
                    raise ApiError(400, "VALIDATION_ERROR", "Keputusan EXCLUDE tidak menerima prioritas.")
            if entity_type in ("VEHICLE", "SHELTER") and decision.action not in ("INCLUDE", "EXCLUDE"):
                raise ApiError(400, "VALIDATION_ERROR", "Keputusan aset harus INCLUDE atau EXCLUDE.")
            if entity_type in ("VEHICLE", "SHELTER") and decision.priority is not None:
                raise ApiError(400, "VALIDATION_ERROR", "Prioritas hanya berlaku untuk kelompok ternak.")
            if entity_type == "VEHICLE" and decision.action == "INCLUDE":
                row = vehicle_by_id[entity_id]
                if not row.is_available or row.capacity_per_trip * row.remaining_permitted_trips <= 0:
                    raise ApiError(400, "VALIDATION_ERROR", "Kendaraan tidak tersedia untuk diikutkan.")
            if entity_type == "SHELTER" and decision.action == "INCLUDE":
                row = shelter_by_id[entity_id]
                if not row.is_verified or row.remaining_capacity <= 0:
                    raise ApiError(400, "VALIDATION_ERROR", "Shelter belum terverifikasi atau kapasitasnya kosong.")

        valid_until = min(
            _now() + timedelta(hours=8),
            *(decision.valid_until for decision in decisions.values()),
        )
        if valid_until <= _now():
            raise ApiError(400, "VALIDATION_ERROR", "Masa berlaku keputusan telah berakhir.")
        volcano, inventory_mode, plan_mode = _scope(self.settings)
        state = get_state(self.session, volcano, plan_mode, lock=True, create=True)
        assert state is not None
        locked_preview = self.evaluate()
        if (
            body.expected_fingerprint.snapshot_content_hash
            != locked_preview["fingerprint"]["snapshot_content_hash"]
            or body.expected_fingerprint.inventory_revision
            != state.inventory_revision
            or body.expected_fingerprint.assessment_revision
            != state.assessment_revision
        ):
            raise ApiError(409, "REVISION_CONFLICT", "Inventaris atau bukti berubah; muat ulang evaluasi.")
        preview = locked_preview
        snapshot_row, snapshot = self._snapshot()
        if not preview["can_confirm"] or snapshot_row is None or snapshot is None:
            raise ApiError(409, "MAGMA_STALE", "Bukti MAGMA tidak tersedia atau tidak memenuhi syarat.")
        state_hash = state.snapshot_content_hash
        if state_hash not in (None, snapshot_row.content_hash):
            raise ApiError(409, "REVISION_CONFLICT", "Fingerprint MAGMA berubah saat konfirmasi.")
        identical = (
            prior_assessment
            and prior_assessment.status == "VERIFIED"
            and prior_assessment.fingerprint.get("snapshot_content_hash") == snapshot_row.content_hash
            and prior_assessment.fingerprint.get("inventory_revision") == state.inventory_revision
            and prior_assessment.fingerprint.get("assessment_revision") == state.assessment_revision
            and prior_assessment.valid_until > _now()
            and prior_assessment.immutable_input.get("directive_note") == body.directive_note.strip()
            and prior_assessment.decisions == [decisions[key].model_dump(mode="json") for key in items]
        )
        if identical:
            return self.assessment_payload(prior_assessment, snapshot), 200

        invalidated = invalidate_scope(self.session, volcano, plan_mode, "ASSESSMENT_CHANGED")
        state.assessment_revision += 1
        state.current_snapshot_id = snapshot_row.id
        state.snapshot_content_hash = snapshot_row.content_hash
        final_decisions = [decisions[key].model_dump(mode="json") for key in items]
        evidence_refs = sorted({ref for decision in decisions.values() for ref in decision.evidence_refs if ref.startswith("location:")})
        exclusions_current = [_exclusion(row).model_dump(mode="json") for row in exclusions]
        immutable_input = {
            "source_modes": SourceModes(
                magma_source_mode=self.settings.magma_source_mode,
                inventory_source_mode=inventory_mode,
                plan_mode=plan_mode,
            ).model_dump(mode="json"),
            "snapshot": snapshot.model_dump(mode="json"),
            "inventory": {
                "groups": [_group(row).model_dump(mode="json") for row in groups],
                "vehicles": [_vehicle(row).model_dump(mode="json") for row in vehicles],
                "shelters": [_shelter(row).model_dump(mode="json") for row in shelters],
                "exclusions": exclusions_current,
            },
            "decisions": final_decisions,
            "reused_decision_refs": list(body.reuse_decision_refs),
            "invalidated_plan_ids": invalidated,
            "directive_note": body.directive_note.strip(),
            "location_evidence_refs": evidence_refs,
        }
        row = PlanningAssessmentRow(
            volcano_code=volcano,
            plan_mode=plan_mode,
            snapshot_id=snapshot_row.id,
            fingerprint={
                "snapshot_content_hash": snapshot_row.content_hash,
                "inventory_revision": state.inventory_revision,
                "assessment_revision": state.assessment_revision,
            },
            immutable_input=immutable_input,
            decisions=final_decisions,
            status="VERIFIED",
            confirmed_by=user_id,
            valid_until=valid_until,
        )
        self.session.add(row)
        self.session.flush()
        state.current_assessment_id = row.id
        self.session.commit()
        self.session.refresh(row)
        payload = self.assessment_payload(row, snapshot)
        payload["invalidated_plan_ids"] = invalidated
        return payload, 201

    def assessment_payload(self, row: PlanningAssessmentRow, snapshot: MagmaSnapshot | None = None) -> dict[str, Any]:
        data = row.immutable_input
        modes = data["source_modes"]
        decisions = [ReviewDecision.model_validate(item) for item in row.decisions]
        priorities = [
            VerifiedPriority(group_id=int(item.item_key.split(":", 1)[1]), priority=item.priority)
            for item in decisions
            if item.item_key.startswith("GROUP:") and item.action == "INCLUDE" and item.priority is not None
        ]
        included = {item.item_key for item in decisions if item.action == "INCLUDE"}
        return PlanningAssessment(
            id=row.id,
            volcano_code=row.volcano_code,
            snapshot_id=row.snapshot_id,
            fingerprint=Fingerprint.model_validate(row.fingerprint),
            source_modes=SourceModes.model_validate(modes),
            status=row.status,
            eligible_group_ids=[int(key.split(":", 1)[1]) for key in included if key.startswith("GROUP:")],
            eligible_vehicle_ids=[int(key.split(":", 1)[1]) for key in included if key.startswith("VEHICLE:")],
            eligible_shelter_ids=[int(key.split(":", 1)[1]) for key in included if key.startswith("SHELTER:")],
            verified_priorities=priorities,
            verified_constraints=VerifiedConstraints(
                exclusion_rule_ids=[item["id"] for item in data["inventory"]["exclusions"]],
                directive_confirmed=True,
            ),
            location_evidence_refs=data["location_evidence_refs"],
            exclusion_reasons=[
                ExclusionReason(item_key=item.item_key, reason=item.reason)
                for item in decisions if item.action == "EXCLUDE"
            ],
            reviewed_items=[item.item_key for item in decisions],
            reused_decision_refs=data.get("reused_decision_refs", []),
            directive_note=data["directive_note"],
            confirmed_by=row.confirmed_by,
            confirmed_at=row.confirmed_at,
            valid_until=row.valid_until,
            invalidated_plan_ids=data.get("invalidated_plan_ids", []),
        ).model_dump(mode="json")
