"""Preserve original documented MAGMA response bodies per endpoint.

Revision ID: 0003_raw_magma_responses
Revises: 0002_database_security
"""

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

from alembic import op

revision = "0003_raw_magma_responses"
down_revision = "0002_database_security"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "magma_snapshots",
        sa.Column("upstream_responses", JSONB(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("magma_snapshots", "upstream_responses")
