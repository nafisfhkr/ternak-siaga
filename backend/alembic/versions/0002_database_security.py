"""Database security hardening for the TernakSiaga application tables.

Revision ID: 0002_database_security
Revises: 0001_foundation

Mengaktifkan RLS tanpa policy publik dan mencabut privilege publik pada objek
aplikasi yang dikenal secara eksplisit. Role Supabase hanya disentuh bila
benar-benar ada, sehingga migration tetap berjalan pada PostgreSQL lokal.
Tidak ada FORCE ROW LEVEL SECURITY dan tidak ada policy yang dibuat.
"""

import sqlalchemy as sa

from alembic import op

revision = "0002_database_security"
down_revision = "0001_foundation"
branch_labels = None
depends_on = None

# Hanya objek milik aplikasi TernakSiaga yang disentuh.
APP_TABLES = (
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
)
SUPABASE_ROLES = ("anon", "authenticated", "service_role")


def _role_exists(name: str) -> bool:
    result = op.get_bind().execute(sa.text("SELECT 1 FROM pg_roles WHERE rolname = :name"), {"name": name})
    return result.first() is not None


def _application_sequences() -> list[str]:
    """Hanya sequence id milik tabel aplikasi yang memang ada."""
    expected = {f"{table}_id_seq" for table in APP_TABLES if table != "alembic_version"}
    existing = set(
        op.get_bind().execute(
            sa.text(
                "SELECT c.relname FROM pg_class c "
                "JOIN pg_namespace n ON n.oid = c.relnamespace "
                "WHERE n.nspname = 'public' AND c.relkind = 'S'"
            )
        ).scalars()
    )
    return sorted(expected & existing)


def upgrade() -> None:
    for table in APP_TABLES:
        op.execute(sa.text(f'ALTER TABLE public."{table}" ENABLE ROW LEVEL SECURITY'))

    sequences = _application_sequences()

    for role in SUPABASE_ROLES:
        if not _role_exists(role):
            continue
        for table in APP_TABLES:
            op.execute(sa.text(f'REVOKE ALL ON TABLE public."{table}" FROM "{role}"'))
        for sequence in sequences:
            op.execute(sa.text(f'REVOKE ALL ON SEQUENCE public."{sequence}" FROM "{role}"'))

    for table in APP_TABLES:
        op.execute(sa.text(f'REVOKE ALL ON TABLE public."{table}" FROM PUBLIC'))
    for sequence in sequences:
        op.execute(sa.text(f'REVOKE ALL ON SEQUENCE public."{sequence}" FROM PUBLIC'))


def downgrade() -> None:
    """Hanya menonaktifkan RLS; tidak mengembalikan grant publik yang dicabut.

    Pra-0002 tidak aman, sehingga downgrade sengaja tidak memulihkan akses
    anon/authenticated/service_role/PUBLIC. Grant harus diberikan ulang secara
    eksplisit dan disetujui, bukan otomatis.
    """
    for table in APP_TABLES:
        op.execute(sa.text(f'ALTER TABLE public."{table}" DISABLE ROW LEVEL SECURITY'))
