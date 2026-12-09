"""大会スタッフ（主催者が招待し、本人が承諾した人と、任された操作の種類）

表を 1 つ足すだけで、既存の表・列・データは変えない。前のイメージに戻しても、古いコードはこの表を
使わずに動く。downgrade で消えるのはスタッフの割り当てだけ（大会・試合のデータには触れない）。

Revision ID: 033
Revises: 032
"""
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "033"
down_revision = "032"
branch_labels = None
depends_on = None

UUID = postgresql.UUID(as_uuid=True)
PERMISSIONS = "ARRAY['matches','lineups','registrations','bracket','info','status']::varchar[]"


def upgrade() -> None:
    op.create_table(
        "tournament_staff",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("tournament_id", UUID, sa.ForeignKey("tournaments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", UUID, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("invited_by", UUID, sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("status", sa.String(16), nullable=False, server_default="invited"),
        sa.Column("permissions", postgresql.ARRAY(sa.String(32)), nullable=False,
                  server_default=sa.text("ARRAY['matches']::varchar[]")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("status IN ('invited','accepted','declined','removed','left')",
                           name="ck_tournament_staff_status"),
        sa.CheckConstraint(f"permissions <@ {PERMISSIONS}", name="ck_tournament_staff_permissions"),
    )
    # 同じ人を同じ大会に二重に招待しない（招待中・参加中の行だけ。辞退・外れた後は招待し直せる）
    op.create_index("uq_tournament_staff_active", "tournament_staff", ["tournament_id", "user_id"], unique=True,
                    postgresql_where=sa.text("status IN ('invited','accepted')"))
    op.create_index("ix_tournament_staff_user", "tournament_staff", ["user_id", "status"])


def downgrade() -> None:
    op.drop_table("tournament_staff")
