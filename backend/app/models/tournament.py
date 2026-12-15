import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDMixin, pg_enum
from app.models.enums import (
    CheckInMethod,
    GameType,
    NotificationChannel,
    NotificationType,
    RegistrationStatus,
    TournamentFormat,
    TournamentStatus,
)

if TYPE_CHECKING:
    from app.models.user import User
    from app.models.team import Team
    from app.models.player import Player
    from app.models.match import Match


class Tournament(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "tournaments"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(200), nullable=False, unique=True)
    game: Mapped[GameType] = mapped_column(
        pg_enum(GameType, name="game_type"),
        nullable=False,
        index=True,
    )
    format: Mapped[TournamentFormat] = mapped_column(
        pg_enum(TournamentFormat, name="tournament_format"),
        nullable=False,
    )
    status: Mapped[TournamentStatus] = mapped_column(
        pg_enum(TournamentStatus, name="tournament_status"),
        nullable=False,
        default=TournamentStatus.DRAFT,
        index=True,
    )
    organizer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    max_teams: Mapped[int] = mapped_column(Integer, nullable=False, default=16)
    min_teams: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    registration_start_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    registration_end_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    check_in_start_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # チェックイン受付の終了時刻（開始〜終了の幅の間だけチェックイン可能）
    check_in_end_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    start_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    end_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # {"rules": "...", "bo_format": "BO3", "map_pool": [...]}
    rules: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    prize_pool: Mapped[Optional[Decimal]] = mapped_column(Numeric(12, 2), nullable=True)
    prize_currency: Mapped[str] = mapped_column(String(3), nullable=False, default="JPY")
    discord_webhook_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    discord_channel_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    banner_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # 添付ファイル: [{"name": "規約.pdf", "url": "...", "key": "...", "size": 12345, "content_type": "application/pdf"}]
    attachments: Mapped[Optional[list]] = mapped_column(JSONB, nullable=True, default=list)
    # ルール（Section構造Markdown）: {"sections": [{"id": "general", "title": "...", "body_md": "...", "order": 0}]}
    rules_doc: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    is_public: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    require_check_in: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # 主催者が手動でステータスを変更したら True。以降は日程による自動更新の対象外。
    status_locked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    # ── 作成フォームの拡張項目（migration 005 で追加済みのカラム）──────────────
    subtitle: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    thumbnail_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    season: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    split: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    tier: Mapped[Optional[str]] = mapped_column(String(20), nullable=True, default="community")
    visibility: Mapped[str] = mapped_column(String(20), nullable=False, default="public")
    invite_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    seeding_type: Mapped[str] = mapped_column(String(20), nullable=False, default="auto")
    age_restriction: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    region_restriction: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    rank_restriction: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)
    require_team_membership: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # 参加申請の承認方式:
    #   "manual"  … 主催者が個別に承認/却下
    #   "auto"    … 先着順で即時承認（定員超過分は補欠）
    #   "lottery" … 抽選。受付終了時に無作為抽選で当落を決める
    approval_mode: Mapped[str] = mapped_column(String(20), nullable=False, default="manual")
    analytics_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    player_stats_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    ranking_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # RC4: 大会の方式。032 より前の大会は legacy、その後は roster（API では受け取らない）
    roster_mode: Mapped[str] = mapped_column(String(8), nullable=False, default="roster",
                                             server_default="roster")
    roster_locked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    lineup_size: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    roster_max: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)
    # 034: 大会の種類（competitive / streamer）。決めるのは質問のひな形と一覧の列の初期値だけ
    style: Mapped[str] = mapped_column(String(16), nullable=False, default="competitive",
                                       server_default="competitive")
    # 034: 大会ごとの質問・読み方の必須・ランクのポイント（形は services/entry_form.py）
    entry_form: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)

    # Relationships
    organizer: Mapped["User"] = relationship("User", back_populates="organized_tournaments")
    registrations: Mapped[list["TournamentRegistration"]] = relationship(
        "TournamentRegistration", back_populates="tournament"
    )
    brackets: Mapped[list["Bracket"]] = relationship(
        "Bracket", back_populates="tournament", order_by="Bracket.round_number"
    )
    matches: Mapped[list["Match"]] = relationship(
        "Match", back_populates="tournament"
    )
    rankings: Mapped[list["Ranking"]] = relationship(
        "Ranking", back_populates="tournament"
    )
    checkins: Mapped[list["CheckIn"]] = relationship(
        "CheckIn", back_populates="tournament"
    )

    def __repr__(self) -> str:
        return f"<Tournament id={self.id} name={self.name} game={self.game}>"


class TournamentRegistration(UUIDMixin, Base):
    __tablename__ = "tournament_registrations"
    __table_args__ = (
        UniqueConstraint("tournament_id", "team_id", name="uq_tournament_team"),
    )

    tournament_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
    )
    team_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("teams.id", ondelete="CASCADE"),
        nullable=False,
    )
    status: Mapped[RegistrationStatus] = mapped_column(
        pg_enum(RegistrationStatus, name="registration_status"),
        nullable=False,
        default=RegistrationStatus.PENDING,
    )
    seed: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    registered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    # 出欠（migration 008）: Discord/Web/管理者からのチェックイン
    checked_in_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    checked_in_via: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    # 034: チームへの質問の回答（キーは質問の ID）
    answers: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")

    # Relationships
    tournament: Mapped["Tournament"] = relationship(
        "Tournament", back_populates="registrations"
    )
    team: Mapped["Team"] = relationship("Team", back_populates="tournament_registrations")


class Bracket(UUIDMixin, Base):
    __tablename__ = "brackets"

    tournament_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
    )
    round_number: Mapped[int] = mapped_column(Integer, nullable=False)
    # "winners", "losers", "grand_final" for double elimination
    bracket_type: Mapped[str] = mapped_column(
        String(20), nullable=False, default="winners"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    # Relationships
    tournament: Mapped["Tournament"] = relationship("Tournament", back_populates="brackets")
    matches: Mapped[list["Match"]] = relationship("Match", back_populates="bracket")


class Ranking(UUIDMixin, Base):
    __tablename__ = "rankings"

    tournament_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    team_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("teams.id", ondelete="CASCADE"),
        nullable=True,
    )
    rank_position: Mapped[int] = mapped_column(Integer, nullable=False)
    points: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    wins: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    losses: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    game_wins: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    game_losses: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    # Relationships
    tournament: Mapped[Optional["Tournament"]] = relationship(
        "Tournament", back_populates="rankings"
    )
    team: Mapped[Optional["Team"]] = relationship("Team")


class CheckIn(UUIDMixin, Base):
    __tablename__ = "checkins"

    tournament_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=False,
    )
    team_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("teams.id", ondelete="CASCADE"),
        nullable=False,
    )
    player_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("players.id", ondelete="SET NULL"),
        nullable=True,
    )
    qr_code: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    checked_in_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    checked_in_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    method: Mapped[Optional[CheckInMethod]] = mapped_column(
        pg_enum(CheckInMethod, name="check_in_method"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    # Relationships
    tournament: Mapped["Tournament"] = relationship("Tournament", back_populates="checkins")
    team: Mapped["Team"] = relationship("Team")
    player: Mapped[Optional["Player"]] = relationship(
        "Player", back_populates="checkins"
    )


class Notification(UUIDMixin, Base):
    __tablename__ = "notifications"

    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    tournament_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("tournaments.id", ondelete="CASCADE"),
        nullable=True,
    )
    type: Mapped[NotificationType] = mapped_column(
        pg_enum(NotificationType, name="notification_type"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    channel: Mapped[NotificationChannel] = mapped_column(
        pg_enum(NotificationChannel, name="notification_channel"),
        nullable=False,
        default=NotificationChannel.IN_APP,
    )
    # {"match_id": "...", "team_id": "..."} など追加情報
    # "metadata" はSQLAlchemy予約語のため属性名を extra_data に変更（DBカラム名は維持）
    extra_data: Mapped[Optional[dict]] = mapped_column("metadata", JSONB, nullable=True)
    action_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    # Relationships
    user: Mapped[Optional["User"]] = relationship("User", back_populates="notifications")
