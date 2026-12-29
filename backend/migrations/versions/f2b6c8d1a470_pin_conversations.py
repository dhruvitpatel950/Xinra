"""pin conversations

Revision ID: f2b6c8d1a470
Revises: d7f3a2c81e96
Create Date: 2026-12-29 21:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f2b6c8d1a470'
down_revision: Union[str, Sequence[str], None] = 'd7f3a2c81e96'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('conversations', sa.Column('pinned', sa.Boolean(), server_default=sa.text('false'), nullable=False))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('conversations', 'pinned')
