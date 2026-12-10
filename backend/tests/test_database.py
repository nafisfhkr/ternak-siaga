"""Database foundation tests, hanya pada DB test terisolasi yang eksplisit.

Set TEST_DATABASE_URL ke PostgreSQL disposable (bukan DB develop/produksi).
Semua penulisan dibatalkan dengan rollback, sehingga database tidak berubah.
"""

import os

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(
    not TEST_DATABASE_URL,
    reason="TEST_DATABASE_URL belum disetel; DB test terisolasi diperlukan",
)

HEAD_REVISION = "0002_database_security"
RLS_TABLES = {
    "users",
    "magma_tokens",
    "magma_snapshots",
    "location_assessments",
    "livestock_groups",
    "vehicles",
    "shelters",
    "exclusion_rules",
    "planning_state",
    "planning_assessments",
    "plans",
    "auth_rate_limits",
    "alembic_version",
}

TABLES = {
    "users",
    "magma_tokens",
    "magma_snapshots",
    "location_assessments",
    "livestock_groups",
    "vehicles",
    "shelters",
    "exclusion_rules",
    "planning_state",
    "planning_assessments",
    "plans",
    "auth_rate_limits",
}


@pytest.fixture
def connection():
    engine = create_engine(TEST_DATABASE_URL)
    with engine.connect() as conn:
        transaction = conn.begin()
        try:
            yield conn
        finally:
            transaction.rollback()
    engine.dispose()


def test_head_revision_applied(connection) -> None:
    version = connection.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
    assert version == HEAD_REVISION


def test_all_foundation_tables_exist(connection) -> None:
    names = set(
        connection.execute(
            text("SELECT table_name FROM information_schema.tables WHERE table_schema='public'")
        ).scalars()
    )
    assert TABLES <= names


def test_jsonb_and_timezone_columns(connection) -> None:
    payload_type = connection.execute(
        text(
            "SELECT data_type FROM information_schema.columns "
            "WHERE table_name='magma_snapshots' AND column_name='normalized_payload'"
        )
    ).scalar_one()
    assert payload_type == "jsonb"
    timestamp_type = connection.execute(
        text(
            "SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a "
            "JOIN pg_class c ON c.oid=a.attrelid WHERE c.relname='magma_snapshots' AND a.attname='created_at'"
        )
    ).scalar_one()
    assert timestamp_type == "timestamp with time zone"


def test_partial_unique_index_for_approved_plan(connection) -> None:
    definition = connection.execute(
        text("SELECT indexdef FROM pg_indexes WHERE indexname='uq_one_approved_plan_per_scope'")
    ).scalar_one()
    assert "UNIQUE" in definition
    assert "APPROVED" in definition
    assert "status" in definition


def test_revision_field_defaults(connection) -> None:
    inventory_revision, assessment_revision = connection.execute(
        text(
            "INSERT INTO planning_state (volcano_code, plan_mode) "
            "VALUES ('TEST-P0', 'SIMULATION') RETURNING inventory_revision, assessment_revision"
        )
    ).one()
    assert (inventory_revision, assessment_revision) == (0, 0)


def test_wildcard_exclusion_is_rejected(connection) -> None:
    with pytest.raises(IntegrityError), connection.begin_nested():
            connection.execute(
                text(
                    "INSERT INTO exclusion_rules "
                    "(volcano_code, inventory_source_mode, group_id, vehicle_id, shelter_id, reason) "
                    "VALUES ('TEST-P0', 'SIMULATION', NULL, NULL, NULL, 'invalid')"
                )
            )


def test_foreign_key_is_enforced(connection) -> None:
    with pytest.raises(IntegrityError), connection.begin_nested():
            connection.execute(
                text(
                    "INSERT INTO exclusion_rules "
                    "(volcano_code, inventory_source_mode, group_id, vehicle_id, shelter_id, reason) "
                    "VALUES ('TEST-P0', 'SIMULATION', 999999, NULL, NULL, 'missing group')"
                )
            )


def test_only_one_approved_plan_per_scope(connection) -> None:
    user_id = connection.execute(
        text(
            "INSERT INTO users (username, password_hash, role) "
            "VALUES ('db_test_operator', 'x', 'operator') RETURNING id"
        )
    ).scalar_one()
    snapshot_id = connection.execute(
        text(
            "INSERT INTO magma_snapshots "
            "(volcano_code, content_hash, normalized_payload, source_meta, magma_source_mode, "
            "inventory_source_mode, plan_mode) "
            "VALUES ('TEST-P0', 'h', '{}'::jsonb, '{}'::jsonb, 'MOCK', 'SIMULATION', 'SIMULATION') RETURNING id"
        )
    ).scalar_one()
    assessment_id = connection.execute(
        text(
            "INSERT INTO planning_assessments "
            "(volcano_code, plan_mode, snapshot_id, fingerprint, immutable_input, decisions, status, "
            "confirmed_by, valid_until) "
            "VALUES ('TEST-P0', 'SIMULATION', :sid, '{}'::jsonb, '{}'::jsonb, '[]'::jsonb, 'VERIFIED', :uid, "
            "now() + interval '1 hour') RETURNING id"
        ),
        {"sid": snapshot_id, "uid": user_id},
    ).scalar_one()
    insert_plan = text(
        "INSERT INTO plans (volcano_code, plan_mode, snapshot_id, assessment_id, fingerprint, "
        "immutable_input, immutable_output, status, created_by) "
        "VALUES ('TEST-P0', 'SIMULATION', :sid, :aid, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, 'APPROVED', :uid)"
    )
    connection.execute(insert_plan, {"sid": snapshot_id, "aid": assessment_id, "uid": user_id})
    with pytest.raises(IntegrityError), connection.begin_nested():
        connection.execute(insert_plan, {"sid": snapshot_id, "aid": assessment_id, "uid": user_id})


def test_rls_enabled_on_application_tables(connection) -> None:
    enabled = set(
        connection.execute(
            text(
                "SELECT c.relname FROM pg_class c "
                "JOIN pg_namespace n ON n.oid = c.relnamespace "
                "WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity"
            )
        ).scalars()
    )
    assert RLS_TABLES <= enabled


def test_no_public_privileges_on_application_tables(connection) -> None:
    grants = connection.execute(
        text(
            "SELECT table_name, grantee FROM information_schema.role_table_grants "
            "WHERE table_schema = 'public' "
            "AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role')"
        )
    ).all()
    assert grants == []


def test_owner_keeps_required_privileges(connection) -> None:
    for table in TABLES:
        allowed = connection.execute(
            text("SELECT has_table_privilege(current_user, :table_name, 'SELECT')"),
            {"table_name": f"public.{table}"},
        ).scalar_one()
        assert allowed is True


def test_non_owner_without_grant_cannot_read(connection) -> None:
    # pg_monitor adalah role bawaan PostgreSQL, tidak memiliki grant pada tabel aplikasi.
    for table in RLS_TABLES:
        allowed = connection.execute(
            text("SELECT has_table_privilege('pg_monitor', :table_name, 'SELECT')"),
            {"table_name": f"public.{table}"},
        ).scalar_one()
        assert allowed is False
