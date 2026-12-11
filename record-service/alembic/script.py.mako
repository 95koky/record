"""${message}"""

from alembic import op

revision = ${repr(up_revision)}
down_revision = ${repr(down_revision)}
branch_labels = ${repr(branch_labels)}
depends_on = ${repr(depends_on)}


def upgrade() -> None:
    """마이그레이션을 적용함."""


def downgrade() -> None:
    """마이그레이션을 되돌림."""
