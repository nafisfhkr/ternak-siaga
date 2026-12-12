"""Initial foundation schema.

Revision ID: 0001_foundation
Revises:

Schema didefinisikan secara eksplisit agar migration historis tidak bergantung
pada metadata model aktif. Urutan pembuatan mengikuti Ketergantungan foreign key.
"""

import sqlalchemy as sa
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision = "0001_foundation"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("username", sa.String(120), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("role", sa.String(20), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False, server_default=text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=text("now()")),
    )
    op.create_unique_constraint("users_username_key", "users", ["username"])
    op.create_check_constraint("ck_users_role", "users", "role IN ('operator','coordinator')")

    op.create_table(
        "magma_tokens",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("credential_scope", sa.String(120), nullable=False),
        sa.Column("encrypted_token", sa.Text()),
        sa.Column("last_login_attempt_at", sa.DateTime(timezone=True)),
        sa.Column("obtained_at", sa.DateTime(timezone=True)),
        sa.Column("expires_at", sa.DateTime(timezone=True)),
    )
    op.create_unique_constraint("magma_tokens_credential_scope_key", "magma_tokens", ["credential_scope"])

    op.create_table(
        "magma_snapshots",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("volcano_code", sa.String(40), nullable=False),
        sa.Column("content_hash", sa.String(128), nullable=False),
        sa.Column("normalized_payload", JSONB(), nullable=False),
        sa.Column("source_meta", JSONB(), nullable=False),
        sa.Column("magma_source_mode", sa.String(20), nullable=False),
        sa.Column("inventory_source_mode", sa.String(20), nullable=False),
        sa.Column("plan_mode", sa.String(20), nullable=False),
        sa.Column("fetched_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=text("now()")),
    )
    op.create_index("ix_magma_snapshots_volcano_code", "magma_snapshots", ["volcano_code"])
    op.create_check_constraint(
        "ck_snapshot_magma_mode", "magma_snapshots", "magma_source_mode IN ('LIVE','HISTORICAL','MOCK')"
    )
    op.create_check_constraint(
        "ck_snapshot_inventory_mode", "magma_snapshots", "inventory_source_mode IN ('VERIFIED_FIELD','SIMULATION')"
    )
    op.create_check_constraint(
        "ck_snapshot_plan_mode", "magma_snapshots", "plan_mode IN ('OPERATIONAL','SIMULATION')"
    )

    op.create_table(
        "location_assessments",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("volcano_code", sa.String(40), nullable=False),
        sa.Column("entity_type", sa.String(20), nullable=False),
        sa.Column("entity_id", sa.Integer(), nullable=False),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("evidence", JSONB(), nullable=False),
        sa.Column("source_meta", JSONB()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=text("now()")),
    )
    op.create_index("ix_location_entity", "location_assessments", ["volcano_code", "entity_type", "entity_id"])

    op.create_table(
        "livestock_groups",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("volcano_code", sa.String(40), nullable=False),
        sa.Column("inventory_source_mode", sa.String(20), nullable=False),
        sa.Column("group_code", sa.String(40), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("species", sa.String(20), nullable=False, server_default=text("'sapi'")),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("verified_count", sa.Integer(), nullable=False),
        sa.Column("is_ready", sa.Boolean(), nullable=False),
        sa.Column("priority", sa.Integer(), nullable=False),
        sa.Column("pin_hash", sa.Text()),
        sa.Column("auth_version", sa.Integer(), nullable=False, server_default=text("0")),
        sa.Column("staging", JSONB()),
        sa.Column("staging_revision", sa.Integer(), nullable=False, server_default=text("0")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=text("now()")),
    )
    op.create_unique_constraint(
        "uq_group_scope_code", "livestock_groups", ["volcano_code", "inventory_source_mode", "group_code"]
    )
    op.create_check_constraint("ck_group_count", "livestock_groups", "verified_count BETWEEN 0 AND 100000")
    op.create_check_constraint("ck_group_priority", "livestock_groups", "priority BETWEEN 1 AND 3")
    op.create_check_constraint(
        "ck_group_coords", "livestock_groups", "lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180"
    )
    op.create_check_constraint(
        "ck_group_revisions", "livestock_groups", "auth_version >= 0 AND staging_revision >= 0"
    )

    op.create_table(
        "vehicles",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("volcano_code", sa.String(40), nullable=False),
        sa.Column("inventory_source_mode", sa.String(20), nullable=False),
        sa.Column("label", sa.String(120), nullable=False),
        sa.Column("compatible_species", sa.String(20), nullable=False, server_default=text("'sapi'")),
        sa.Column("capacity_per_trip", sa.Integer(), nullable=False),
        sa.Column("remaining_permitted_trips", sa.Integer(), nullable=False),
        sa.Column("is_available", sa.Boolean(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=text("now()")),
    )
    op.create_check_constraint("ck_vehicle_capacity", "vehicles", "capacity_per_trip BETWEEN 1 AND 100000")
    op.create_check_constraint("ck_vehicle_trips", "vehicles", "remaining_permitted_trips BETWEEN 0 AND 1000")

    op.create_table(
        "shelters",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("volcano_code", sa.String(40), nullable=False),
        sa.Column("inventory_source_mode", sa.String(20), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("compatible_species", sa.String(20), nullable=False, server_default=text("'sapi'")),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("remaining_capacity", sa.Integer(), nullable=False),
        sa.Column("is_verified", sa.Boolean(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=text("now()")),
    )
    op.create_check_constraint("ck_shelter_capacity", "shelters", "remaining_capacity BETWEEN 0 AND 100000")
    op.create_check_constraint(
        "ck_shelter_coords", "shelters", "lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180"
    )

    op.create_table(
        "exclusion_rules",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("volcano_code", sa.String(40), nullable=False),
        sa.Column("inventory_source_mode", sa.String(20), nullable=False),
        sa.Column("group_id", sa.Integer(), sa.ForeignKey("livestock_groups.id", ondelete="CASCADE")),
        sa.Column("vehicle_id", sa.Integer(), sa.ForeignKey("vehicles.id", ondelete="CASCADE")),
        sa.Column("shelter_id", sa.Integer(), sa.ForeignKey("shelters.id", ondelete="CASCADE")),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=text("now()")),
    )
    op.create_check_constraint(
        "ck_exclusion_dimension",
        "exclusion_rules",
        "group_id IS NOT NULL OR vehicle_id IS NOT NULL OR shelter_id IS NOT NULL",
    )

    op.create_table(
        "planning_assessments",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("volcano_code", sa.String(40), nullable=False),
        sa.Column("plan_mode", sa.String(20), nullable=False),
        sa.Column("snapshot_id", sa.Integer(), sa.ForeignKey("magma_snapshots.id"), nullable=False),
        sa.Column("fingerprint", JSONB(), nullable=False),
        sa.Column("immutable_input", JSONB(), nullable=False),
        sa.Column("decisions", JSONB(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("confirmed_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=False, server_default=text("now()")),
        sa.Column("valid_until", sa.DateTime(timezone=True), nullable=False),
        sa.Column("stale_reasons", JSONB(), nullable=False, server_default=text("'[]'::jsonb")),
    )
    op.create_index("ix_assessment_scope", "planning_assessments", ["volcano_code", "plan_mode"])
    op.create_check_constraint(
        "ck_assessment_mode", "planning_assessments", "plan_mode IN ('OPERATIONAL','SIMULATION')"
    )
    op.create_check_constraint("ck_assessment_status", "planning_assessments", "status IN ('VERIFIED','STALE')")

    op.create_table(
        "planning_state",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("volcano_code", sa.String(40), nullable=False),
        sa.Column("plan_mode", sa.String(20), nullable=False),
        sa.Column("current_snapshot_id", sa.Integer(), sa.ForeignKey("magma_snapshots.id")),
        sa.Column("snapshot_content_hash", sa.String(128)),
        sa.Column("inventory_revision", sa.Integer(), nullable=False, server_default=text("0")),
        sa.Column("assessment_revision", sa.Integer(), nullable=False, server_default=text("0")),
        sa.Column("current_assessment_id", sa.Integer(), sa.ForeignKey("planning_assessments.id")),
    )
    op.create_unique_constraint("uq_planning_scope", "planning_state", ["volcano_code", "plan_mode"])
    op.create_check_constraint(
        "ck_planning_revisions", "planning_state", "inventory_revision >= 0 AND assessment_revision >= 0"
    )
    op.create_check_constraint("ck_planning_mode", "planning_state", "plan_mode IN ('OPERATIONAL','SIMULATION')")

    op.create_table(
        "plans",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("volcano_code", sa.String(40), nullable=False),
        sa.Column("plan_mode", sa.String(20), nullable=False),
        sa.Column("snapshot_id", sa.Integer(), sa.ForeignKey("magma_snapshots.id"), nullable=False),
        sa.Column("assessment_id", sa.Integer(), sa.ForeignKey("planning_assessments.id"), nullable=False),
        sa.Column("parent_plan_id", sa.Integer(), sa.ForeignKey("plans.id")),
        sa.Column("fingerprint", JSONB(), nullable=False),
        sa.Column("immutable_input", JSONB(), nullable=False),
        sa.Column("immutable_output", JSONB(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("stale_reasons", JSONB(), nullable=False, server_default=text("'[]'::jsonb")),
        sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=text("now()")),
        sa.Column("approved_by", sa.Integer(), sa.ForeignKey("users.id")),
        sa.Column("approved_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_plan_scope", "plans", ["volcano_code", "plan_mode"])
    op.create_index(
        "uq_one_approved_plan_per_scope",
        "plans",
        ["volcano_code", "plan_mode"],
        unique=True,
        postgresql_where=text("status = 'APPROVED'"),
    )
    op.create_check_constraint(
        "ck_plan_status", "plans", "status IN ('DRAFT','APPROVED','STALE','SUPERSEDED')"
    )
    op.create_check_constraint("ck_plan_mode", "plans", "plan_mode IN ('OPERATIONAL','SIMULATION')")

    op.create_table(
        "auth_rate_limits",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("key_hash", sa.String(128), nullable=False),
        sa.Column("key_type", sa.String(20), nullable=False),
        sa.Column("window_started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("failed_count", sa.Integer(), nullable=False, server_default=text("0")),
    )
    op.create_unique_constraint("uq_rate_limit_key", "auth_rate_limits", ["key_hash", "key_type"])
    op.create_check_constraint("ck_rate_failed_count", "auth_rate_limits", "failed_count >= 0")


def downgrade() -> None:
    for table in (
        "auth_rate_limits",
        "plans",
        "planning_state",
        "planning_assessments",
        "exclusion_rules",
        "shelters",
        "vehicles",
        "livestock_groups",
        "location_assessments",
        "magma_snapshots",
        "magma_tokens",
        "users",
    ):
        op.drop_table(table)
