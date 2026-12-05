import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.core.redis import CacheKeys, CacheTTL, RedisCache
from app.repositories.tournament import RankingRepository, TournamentRepository
from app.schemas.analytics import RankingEntry
from app.core.storage import resign_stored_url


class RankingService:
    def __init__(self, db: AsyncSession, cache: RedisCache):
        self._repo = RankingRepository(db)
        self._tournament_repo = TournamentRepository(db)
        self._cache = cache

    async def get_tournament_rankings(
        self, tournament_id: uuid.UUID, limit: int = 50
    ) -> list[RankingEntry]:
        cache_key = CacheKeys.RANKING_TOURNAMENT.replace("{id}", str(tournament_id))
        cached = await self._cache.get(cache_key)
        if cached:
            return [RankingEntry(**r) for r in cached]

        tournament = await self._tournament_repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))

        rankings = await self._repo.get_tournament_rankings(tournament_id, limit)
        entries = [
            RankingEntry(
                rank_position=r.rank_position,
                team_id=str(r.team_id),
                team_name=r.team.name if r.team else "",
                team_tag=r.team.tag if r.team else "",
                team_logo_url=resign_stored_url(r.team.logo_url) if r.team else None,
                points=r.points,
                wins=r.wins,
                losses=r.losses,
                game_wins=r.game_wins,
                game_losses=r.game_losses,
                win_rate=r.wins / max(r.wins + r.losses, 1),
            )
            for r in rankings
        ]

        await self._cache.set(
            cache_key,
            [e.model_dump() for e in entries],
            ttl=CacheTTL.RANKING,
        )
        return entries

    async def update_after_match(self, tournament_id: uuid.UUID, **_per_match: object) -> None:
        """試合結果の後に大会の順位表を作り直す。Worker（Outbox と SQS）から呼ばれる。

        確定した結果から毎回数え直すので、同じ試合が両方の経路や再配送で届いても二重に数えない。
        デモ用スクリプトが渡してくる1試合分の値（winner_id など）は使わない。
        """
        await self._repo.rebuild(tournament_id)

        # キャッシュ無効化
        await self._cache.delete(
            CacheKeys.RANKING_TOURNAMENT.replace("{id}", str(tournament_id))
        )
