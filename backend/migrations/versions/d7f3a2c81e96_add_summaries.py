"""add summaries

Revision ID: d7f3a2c81e96
Revises: c58e20b6f1d4
Create Date: 2026-12-29 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd7f3a2c81e96'
down_revision: Union[str, Sequence[str], None] = 'c58e20b6f1d4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('documents', sa.Column('summary', sa.Text(), nullable=True))
    op.add_column('sections', sa.Column('summary', sa.Text(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('sections', 'summary')
    op.drop_column('documents', 'summary')
