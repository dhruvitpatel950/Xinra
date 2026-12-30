"""remember the page

Revision ID: a9e4d1b7c360
Revises: f2b6c8d1a470
Create Date: 2026-12-30 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a9e4d1b7c360'
down_revision: Union[str, Sequence[str], None] = 'f2b6c8d1a470'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('documents', sa.Column('current_page', sa.Integer(), nullable=True))
    op.add_column('documents', sa.Column('read_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('documents', 'read_at')
    op.drop_column('documents', 'current_page')
