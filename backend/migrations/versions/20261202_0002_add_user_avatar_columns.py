"""Add avatar_url and avatar_public_id columns to users

Revision ID: 20261202_0002
Revises: 20261202_0001
Create Date: 2026-12-02 13:00:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "20261202_0002"
down_revision: Union[str, None] = "20261202_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("avatar_url", sa.String(length=512), nullable=True))
    op.add_column("users", sa.Column("avatar_public_id", sa.String(length=255), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "avatar_public_id")
    op.drop_column("users", "avatar_url")

