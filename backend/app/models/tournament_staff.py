"""大会スタッフ: 主催者がユーザー名で招待し、本人が承諾した人と、任された操作の種類。

状態は文字列と CHECK（migration 033）で持つ。権限が効くのは accepted の間だけ。
"""
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, UUIDMixin

# 任せられる操作の種類（画面の並び順）。大会の削除とスタッフの管理は主催者だけなので、ここには無い
STAFF_PERMISSIONS = ("matches", "lineups", "registrations", "bracket", "info", "status")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TournamentStaff(UUIDMixin, Base):
    __tablename__ = "tournament_staff"

    tournament_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tournaments.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    invited_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"))
    # invited → accepted / declined / removed（招待の取り消し）。accepted → removed（外された）/ left（やめた）
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="invited")
    permissions: Mapped[list[str]] = mapped_column(ARRAY(String(32)), nullable=False, default=lambda: ["matches"])
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now())
    responded_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
