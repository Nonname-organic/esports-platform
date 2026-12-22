import uuid
from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Literal

from sqlalchemy import ColumnElement, and_, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.enums import GameType, RegistrationStatus, TournamentStatus
from app.models.match import Match, MatchResult
from app.models.tournament import (
    Bracket,
    Ranking,
    Tournament,
    TournamentRegistration,
)
from app.repositories.base import BaseRepository, like_contains


def publicly_listed() -> ColumnElement[bool]:
    """一覧・検索・ホームに載せてよい大会の条件。

    下書きと、公開設定が「公開」以外（限定公開・非公開）の大会は載せない。
    URL を知っている人による詳細ページへの直接アクセスはこれとは別に扱う。
    """
    return and_(
        Tournament.is_public.is_(True),
        Tournament.visibility == "public",
        Tournament.status != TournamentStatus.DRAFT,
    )


# 大会一覧の並び順。値は画面（tournament-api.ts の TournamentSortOrder）と同じ
TournamentSort = Literal["start_at_asc", "start_at_desc", "created_at_desc"]


def _after(key, value, ref_id: uuid.UUID, desc: bool) -> ColumnElement[bool]:
    """(key, id) の並びで、基準の行より後ろに来る行。key が NULL の行は最後（NULLS LAST）。"""
    later_id = Tournament.id < ref_id if desc else Tournament.id > ref_id
    if value is None:
        return and_(key.is_(None), later_id)
    later_key = key < value if desc else key > value
    return or_(later_key, and_(key == value, later_id), key.is_(None))


class TournamentRepository(BaseRepository[Tournament]):
    def __init__(self, db: AsyncSession):
        super().__init__(Tournament, db)

    async def get_with_details(self, tournament_id: uuid.UUID) -> Tournament | None:
        result = await self._db.execute(
            select(Tournament)
            .where(Tournament.id == tournament_id)
            .options(selectinload(Tournament.organizer))
        )
        return result.scalar_one_or_none()

    async def list_by_game_status(
        self,
        game: GameType | None = None,
        status: TournamentStatus | None = None,
        limit: int = 20,
        cursor: uuid.UUID | None = None,
        from_at: datetime | None = None,
        to_at: datetime | None = None,
        q: str | None = None,
        sort: TournamentSort = "start_at_desc",
    ) -> tuple[list[Tournament], bool]:
        filters = [publicly_listed()]
        if game:
            filters.append(Tournament.game == game)
        if status:
            filters.append(Tournament.status == status)
        if q:
            filters.append(Tournament.name.ilike(like_contains(q)))
        # 開催日が未定（NULL）の大会はどちらの向きでも最後。値が同じ大会は id の順で決める
        key = Tournament.created_at if sort == "created_at_desc" else Tournament.start_at
        desc = sort != "start_at_asc"
        # cursor は前のページの最後の大会。その大会の並び順の値から続きを取る
        if cursor and (ref := await self.get_by_id(cursor)):
            filters.append(_after(key, getattr(ref, key.key), ref.id, desc))
        # 期間（月）で絞り込み: 受付期間 or 開催期間 が [from_at, to_at) と重なる大会
        if from_at and to_at:
            reg_overlap = and_(
                Tournament.registration_start_at < to_at,
                Tournament.registration_end_at >= from_at,
            )
            event_overlap = and_(
                Tournament.start_at < to_at,
                func.coalesce(Tournament.end_at, Tournament.start_at) >= from_at,
            )
            filters.append(or_(reg_overlap, event_overlap))

        stmt = (
            select(Tournament)
            .where(and_(*filters))
            .order_by(
                (key.desc() if desc else key.asc()).nullslast(),
                Tournament.id.desc() if desc else Tournament.id.asc(),
            )
            .limit(limit + 1)
        )
        result = await self._db.execute(stmt)
        items = list(result.scalars().all())
        has_next = len(items) > limit
        return items[:limit], has_next

    async def get_registered_teams_count(self, tournament_id: uuid.UUID) -> int:
        result = await self._db.execute(
            select(func.count(TournamentRegistration.id)).where(
                and_(
                    TournamentRegistration.tournament_id == tournament_id,
                    TournamentRegistration.status == RegistrationStatus.APPROVED,
                )
            )
        )
        return result.scalar_one()

    async def get_registration(
        self, tournament_id: uuid.UUID, team_id: uuid.UUID
    ) -> TournamentRegistration | None:
        result = await self._db.execute(
            select(TournamentRegistration).where(
                and_(
                    TournamentRegistration.tournament_id == tournament_id,
                    TournamentRegistration.team_id == team_id,
                )
            )
        )
        return result.scalar_one_or_none()

    async def create_registration(
        self,
        tournament_id: uuid.UUID,
        team_id: uuid.UUID,
        notes: str | None = None,
        status: RegistrationStatus = RegistrationStatus.PENDING,
    ) -> TournamentRegistration:
        reg = TournamentRegistration(
            tournament_id=tournament_id,
            team_id=team_id,
            status=status,
            notes=notes,
            registered_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        self._db.add(reg)
        await self._db.flush()
        return reg

    async def get_approved_registrations(
        self, tournament_id: uuid.UUID
    ) -> list[TournamentRegistration]:
        result = await self._db.execute(
            select(TournamentRegistration)
            .where(
                and_(
                    TournamentRegistration.tournament_id == tournament_id,
                    TournamentRegistration.status == RegistrationStatus.APPROVED,
                )
            )
            .order_by(TournamentRegistration.seed.asc().nullslast())
            .options(selectinload(TournamentRegistration.team))
        )
        return list(result.scalars().all())

    async def create_brackets(
        self, tournament_id: uuid.UUID, brackets_data: list[dict]
    ) -> list[Bracket]:
        brackets = [Bracket(**data, tournament_id=tournament_id) for data in brackets_data]
        self._db.add_all(brackets)
        await self._db.flush()
        return brackets

    async def list_by_organizer(
        self, organizer_id: uuid.UUID, limit: int = 50
    ) -> list[Tournament]:
        result = await self._db.execute(
            select(Tournament)
            .where(Tournament.organizer_id == organizer_id)
            .order_by(Tournament.created_at.desc())
            .limit(limit)
        )
        return list(result.scalars().all())

    async def get_all_registrations(
        self, tournament_id: uuid.UUID
    ) -> list[TournamentRegistration]:
        result = await self._db.execute(
            select(TournamentRegistration)
            .where(TournamentRegistration.tournament_id == tournament_id)
            .options(selectinload(TournamentRegistration.team))
            .order_by(TournamentRegistration.registered_at.asc())
        )
        return list(result.scalars().all())

    async def get_registration_by_id(
        self, registration_id: uuid.UUID
    ) -> TournamentRegistration | None:
        result = await self._db.execute(
            select(TournamentRegistration)
            .where(TournamentRegistration.id == registration_id)
            .options(selectinload(TournamentRegistration.team))
        )
        return result.scalar_one_or_none()

    async def update_registration_status(
        self, reg: TournamentRegistration, status: RegistrationStatus
    ) -> TournamentRegistration:
        reg.status = status
        reg.updated_at = datetime.now(timezone.utc)
        await self._db.flush()
        return reg

    async def get_brackets_with_matches(self, tournament_id: uuid.UUID) -> list[Bracket]:
        from app.models.match import Match

        result = await self._db.execute(
            select(Bracket)
            .where(Bracket.tournament_id == tournament_id)
            .options(
                selectinload(Bracket.matches).options(
                    selectinload(Match.team1),
                    selectinload(Match.team2),
                    selectinload(Match.winner),
                    # スコアはマップ単位(MatchGame)にしか無いので、
                    # ブラケットに出すためここで一緒に読む
                    selectinload(Match.games),
                )
            )
            .order_by(Bracket.round_number.asc())
        )
        return list(result.scalars().all())


class RankingRepository(BaseRepository[Ranking]):
    def __init__(self, db: AsyncSession):
        super().__init__(Ranking, db)

    async def get_tournament_rankings(
        self, tournament_id: uuid.UUID, limit: int = 50
    ) -> list[Ranking]:
        result = await self._db.execute(
            select(Ranking)
            .where(Ranking.tournament_id == tournament_id)
            .options(selectinload(Ranking.team))
            .order_by(Ranking.rank_position.asc())
            .limit(limit)
        )
        return list(result.scalars().all())

    async def rebuild(self, tournament_id: uuid.UUID) -> None:
        """大会の成績を、確定した試合結果（match_results）から作り直す。

        1試合分ずつ足し込まず毎回数え直すので、同じ試合の通知が何度届いても
        （Outbox の再配送・SQS との重複）二重に数えず、再開で消えた結果も次で抜ける。
        勝ちは3点・負けは0点。順位はポイント→勝数の順で、並んだら先に結果が出たチームが上。
        """
        # 同じ大会の作り直しを1件ずつにする。rankings には (大会, チーム) の一意制約が無く、
        # 並ぶと消して入れ直す間に行が二重にできる。NO KEY UPDATE なので大会を参照する行の追加は止めない
        locked = await self._db.scalar(
            select(Tournament.id).where(Tournament.id == tournament_id).with_for_update(key_share=True)
        )
        if locked is None:
            return  # 大会が消えていれば成績の行も一緒に消えている
        results = await self._db.execute(
            select(MatchResult.winner_id, MatchResult.loser_id, MatchResult.winner_score, MatchResult.loser_score)
            .join(Match, Match.id == MatchResult.match_id)
            .where(Match.tournament_id == tournament_id)
            .order_by(MatchResult.created_at, MatchResult.id)
        )
        table: defaultdict[uuid.UUID, Counter[str]] = defaultdict(Counter)
        for winner, loser, won, lost in results:
            table[winner].update(points=3, wins=1, game_wins=won, game_losses=lost)
            table[loser].update(losses=1, game_wins=lost, game_losses=won)

        await self._db.execute(delete(Ranking).where(Ranking.tournament_id == tournament_id))
        now = datetime.now(timezone.utc)
        ordered = sorted(table.items(), key=lambda kv: (-kv[1]["points"], -kv[1]["wins"]))
        self._db.add_all([
            Ranking(tournament_id=tournament_id, team_id=team_id, rank_position=i, updated_at=now, **stats)
            for i, (team_id, stats) in enumerate(ordered, start=1)
        ])
        await self._db.flush()
