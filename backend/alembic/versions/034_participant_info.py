"""参加者情報: 読み方、大会の種類、大会ごとの質問と回答

列を足すだけで、既存の表・列・データは変えない。前のイメージに戻しても、古いコードはこれらの列を
使わずに動く。downgrade は回答と読み方を消すので、戻すときは使わずに列を残す。

Revision ID: 034
Revises: 033
"""
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "034"
down_revision = "033"
branch_labels = None
depends_on = None

EMPTY = sa.text("'{}'::jsonb")


def upgrade() -> None:
    op.add_column("teams", sa.Column("name_reading", sa.String(100), nullable=True))
    op.add_column("players", sa.Column("name_reading", sa.String(100), nullable=True))
    op.add_column("tournaments", sa.Column("style", sa.String(16), nullable=False, server_default="competitive"))
    op.create_check_constraint("ck_tournaments_style", "tournaments", "style IN ('competitive','streamer')")
    op.add_column("tournaments", sa.Column("entry_form", postgresql.JSONB(), nullable=True))
    op.add_column("tournament_registrations",
                  sa.Column("answers", postgresql.JSONB(), nullable=False, server_default=EMPTY))
    op.add_column("tournament_roster_entries",
                  sa.Column("answers", postgresql.JSONB(), nullable=False, server_default=EMPTY))


def downgrade() -> None:
    op.drop_column("tournament_roster_entries", "answers")
    op.drop_column("tournament_registrations", "answers")
    op.drop_column("tournaments", "entry_form")
    op.drop_constraint("ck_tournaments_style", "tournaments", type_="check")
    op.drop_column("tournaments", "style")
    op.drop_column("players", "name_reading")
    op.drop_column("teams", "name_reading")
