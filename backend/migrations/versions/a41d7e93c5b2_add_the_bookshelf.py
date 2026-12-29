"""add the bookshelf

Revision ID: a41d7e93c5b2
Revises: 3fa1c86b2e07
Create Date: 2026-12-29 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a41d7e93c5b2'
down_revision: Union[str, Sequence[str], None] = '3fa1c86b2e07'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

FILE_COLUMNS = {'original_filename': sa.Text(), 'storage_key': sa.Text(), 'checksum': sa.Text(), 'file_size': sa.Integer()}


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('documents', sa.Column('title', sa.Text(), nullable=True))
    # The same rule as for a new PDF: "my-book.pdf" becomes "my book".
    op.execute(r"""
        UPDATE documents SET title = coalesce(nullif(trim(regexp_replace(
            regexp_replace(original_filename, '\.[^.]*$', ''), '[-_[:space:][:cntrl:]]+', ' ', 'g')), ''), 'Untitled')
    """)
    op.alter_column('documents', 'title', nullable=False)
    op.add_column('documents', sa.Column('author', sa.Text(), server_default='', nullable=False))
    op.add_column('documents', sa.Column('reading_status', sa.Text(), server_default='wishlist', nullable=False))
    for name, type_ in FILE_COLUMNS.items():
        op.alter_column('documents', name, existing_type=type_, nullable=True)
    op.add_column('conversations', sa.Column('document_id', sa.BigInteger(), nullable=True))
    op.create_foreign_key(
        'conversations_document_id_fkey', 'conversations', 'documents', ['document_id'], ['id'], ondelete='CASCADE'
    )
    op.create_index('ix_conversations_document_id', 'conversations', ['document_id'])


def downgrade() -> None:
    """Downgrade schema. The older version cannot keep a book without a PDF."""
    op.drop_column('conversations', 'document_id')
    op.execute("DELETE FROM documents WHERE storage_key IS NULL")
    for name, type_ in FILE_COLUMNS.items():
        op.alter_column('documents', name, existing_type=type_, nullable=False)
    for name in ('reading_status', 'author', 'title'):
        op.drop_column('documents', name)
