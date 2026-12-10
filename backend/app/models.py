"""Shared PostgreSQL persistence model for the V1.1 foundation."""

from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utc_now():
    return mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


def updated_now():
    """Timestamp untuk baris inventaris yang dapat berubah; mendukung expected_updated_at."""

    return mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=False)
    created_at: Mapped[datetime] = utc_now()
    __table_args__ = (CheckConstraint("role IN ('operator','coordinator')", name="ck_users_role"),)


class MagmaToken(Base):
    __tablename__ = "magma_tokens"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    credential_scope: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    encrypted_token: Mapped[str | None] = mapped_column(Text)
    last_login_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    obtained_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class MagmaSnapshot(Base):
    __tablename__ = "magma_snapshots"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    volcano_code: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    content_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    normalized_payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    source_meta: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    magma_source_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    inventory_source_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    plan_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    fetched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = utc_now()
    __table_args__ = (
        CheckConstraint("magma_source_mode IN ('LIVE','HISTORICAL','MOCK')", name="ck_snapshot_magma_mode"),
        CheckConstraint("inventory_source_mode IN ('VERIFIED_FIELD','SIMULATION')", name="ck_snapshot_inventory_mode"),
        CheckConstraint("plan_mode IN ('OPERATIONAL','SIMULATION')", name="ck_snapshot_plan_mode"),
    )


class LocationAssessment(Base):
    __tablename__ = "location_assessments"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    volcano_code: Mapped[str] = mapped_column(String(40), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(20), nullable=False)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False)
    lat: Mapped[float] = mapped_column(nullable=False)
    lng: Mapped[float] = mapped_column(nullable=False)
    evidence: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    source_meta: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = utc_now()
    __table_args__ = (Index("ix_location_entity", "volcano_code", "entity_type", "entity_id"),)


class LivestockGroup(Base):
    __tablename__ = "livestock_groups"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    volcano_code: Mapped[str] = mapped_column(String(40), nullable=False)
    inventory_source_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    group_code: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    species: Mapped[str] = mapped_column(String(20), server_default="sapi", nullable=False)
    lat: Mapped[float] = mapped_column(nullable=False)
    lng: Mapped[float] = mapped_column(nullable=False)
    verified_count: Mapped[int] = mapped_column(Integer, nullable=False)
    is_ready: Mapped[bool] = mapped_column(Boolean, nullable=False)
    priority: Mapped[int] = mapped_column(Integer, nullable=False)
    pin_hash: Mapped[str | None] = mapped_column(Text)
    auth_version: Mapped[int] = mapped_column(Integer, server_default="0", nullable=False)
    staging: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    staging_revision: Mapped[int] = mapped_column(Integer, server_default="0", nullable=False)
    updated_at: Mapped[datetime] = updated_now()
    __table_args__ = (
        UniqueConstraint("volcano_code", "inventory_source_mode", "group_code", name="uq_group_scope_code"),
        CheckConstraint("verified_count BETWEEN 0 AND 100000", name="ck_group_count"),
        CheckConstraint("priority BETWEEN 1 AND 3", name="ck_group_priority"),
        CheckConstraint("lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180", name="ck_group_coords"),
        CheckConstraint("auth_version >= 0 AND staging_revision >= 0", name="ck_group_revisions"),
    )


class Vehicle(Base):
    __tablename__ = "vehicles"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    volcano_code: Mapped[str] = mapped_column(String(40), nullable=False)
    inventory_source_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    compatible_species: Mapped[str] = mapped_column(String(20), server_default="sapi", nullable=False)
    capacity_per_trip: Mapped[int] = mapped_column(Integer, nullable=False)
    remaining_permitted_trips: Mapped[int] = mapped_column(Integer, nullable=False)
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False)
    updated_at: Mapped[datetime] = updated_now()
    __table_args__ = (
        CheckConstraint("capacity_per_trip BETWEEN 1 AND 100000", name="ck_vehicle_capacity"),
        CheckConstraint("remaining_permitted_trips BETWEEN 0 AND 1000", name="ck_vehicle_trips"),
    )


class Shelter(Base):
    __tablename__ = "shelters"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    volcano_code: Mapped[str] = mapped_column(String(40), nullable=False)
    inventory_source_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    compatible_species: Mapped[str] = mapped_column(String(20), server_default="sapi", nullable=False)
    lat: Mapped[float] = mapped_column(nullable=False)
    lng: Mapped[float] = mapped_column(nullable=False)
    remaining_capacity: Mapped[int] = mapped_column(Integer, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, nullable=False)
    updated_at: Mapped[datetime] = updated_now()
    __table_args__ = (
        CheckConstraint("remaining_capacity BETWEEN 0 AND 100000", name="ck_shelter_capacity"),
        CheckConstraint("lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180", name="ck_shelter_coords"),
    )


class ExclusionRule(Base):
    __tablename__ = "exclusion_rules"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    volcano_code: Mapped[str] = mapped_column(String(40), nullable=False)
    inventory_source_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    group_id: Mapped[int | None] = mapped_column(ForeignKey("livestock_groups.id", ondelete="CASCADE"))
    vehicle_id: Mapped[int | None] = mapped_column(ForeignKey("vehicles.id", ondelete="CASCADE"))
    shelter_id: Mapped[int | None] = mapped_column(ForeignKey("shelters.id", ondelete="CASCADE"))
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = updated_now()
    __table_args__ = (
        CheckConstraint("group_id IS NOT NULL OR vehicle_id IS NOT NULL OR shelter_id IS NOT NULL", name="ck_exclusion_dimension"),
    )


class PlanningState(Base):
    __tablename__ = "planning_state"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    volcano_code: Mapped[str] = mapped_column(String(40), nullable=False)
    plan_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    current_snapshot_id: Mapped[int | None] = mapped_column(ForeignKey("magma_snapshots.id"))
    snapshot_content_hash: Mapped[str | None] = mapped_column(String(128))
    inventory_revision: Mapped[int] = mapped_column(Integer, server_default="0", nullable=False)
    assessment_revision: Mapped[int] = mapped_column(Integer, server_default="0", nullable=False)
    current_assessment_id: Mapped[int | None] = mapped_column(ForeignKey("planning_assessments.id"))
    __table_args__ = (
        UniqueConstraint("volcano_code", "plan_mode", name="uq_planning_scope"),
        CheckConstraint("inventory_revision >= 0 AND assessment_revision >= 0", name="ck_planning_revisions"),
        CheckConstraint("plan_mode IN ('OPERATIONAL','SIMULATION')", name="ck_planning_mode"),
    )


class PlanningAssessment(Base):
    __tablename__ = "planning_assessments"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    volcano_code: Mapped[str] = mapped_column(String(40), nullable=False)
    plan_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    snapshot_id: Mapped[int] = mapped_column(ForeignKey("magma_snapshots.id"), nullable=False)
    fingerprint: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    immutable_input: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    decisions: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    confirmed_by: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    confirmed_at: Mapped[datetime] = utc_now()
    valid_until: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    stale_reasons: Mapped[list[str]] = mapped_column(JSONB, server_default=text("'[]'::jsonb"), nullable=False)
    __table_args__ = (
        Index("ix_assessment_scope", "volcano_code", "plan_mode"),
        CheckConstraint("plan_mode IN ('OPERATIONAL','SIMULATION')", name="ck_assessment_mode"),
        CheckConstraint("status IN ('VERIFIED','STALE')", name="ck_assessment_status"),
    )


class Plan(Base):
    __tablename__ = "plans"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    volcano_code: Mapped[str] = mapped_column(String(40), nullable=False)
    plan_mode: Mapped[str] = mapped_column(String(20), nullable=False)
    snapshot_id: Mapped[int] = mapped_column(ForeignKey("magma_snapshots.id"), nullable=False)
    assessment_id: Mapped[int] = mapped_column(ForeignKey("planning_assessments.id"), nullable=False)
    parent_plan_id: Mapped[int | None] = mapped_column(ForeignKey("plans.id"))
    fingerprint: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    immutable_input: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    immutable_output: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    stale_reasons: Mapped[list[str]] = mapped_column(JSONB, server_default=text("'[]'::jsonb"), nullable=False)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = utc_now()
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    __table_args__ = (
        Index("ix_plan_scope", "volcano_code", "plan_mode"),
        Index("uq_one_approved_plan_per_scope", "volcano_code", "plan_mode", unique=True, postgresql_where=text("status = 'APPROVED'")),
        CheckConstraint("status IN ('DRAFT','APPROVED','STALE','SUPERSEDED')", name="ck_plan_status"),
        CheckConstraint("plan_mode IN ('OPERATIONAL','SIMULATION')", name="ck_plan_mode"),
    )


class AuthRateLimit(Base):
    __tablename__ = "auth_rate_limits"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    key_type: Mapped[str] = mapped_column(String(20), nullable=False)
    window_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    failed_count: Mapped[int] = mapped_column(Integer, server_default="0", nullable=False)
    __table_args__ = (
        UniqueConstraint("key_hash", "key_type", name="uq_rate_limit_key"),
        CheckConstraint("failed_count >= 0", name="ck_rate_failed_count"),
    )
