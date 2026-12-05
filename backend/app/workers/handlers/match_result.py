import uuid
import logging

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.core.redis import RedisCache
from app.events.envelope import EventEnvelope
from app.events.registry import Ev
from app.services.ranking import RankingService

logger = logging.getLogger(__name__)


async def handle_match_result(
    body: dict, db: AsyncSession, cache: RedisCache
) -> None:
    """試合結果イベント（SQS）を受けて大会の順位表を作り直す。"""
    tournament_id = uuid.UUID(body["tournament_id"])
    await RankingService(db, cache).update_after_match(tournament_id)
    logger.info(f"Ranking rebuilt for tournament={tournament_id} match={body.get('match_id')}")


class RankingConsumer:
    """Outbox の tournament.match.result_updated を受けて大会の順位表を作り直す。

    SQS の無い環境（ConoHa）ではこれが唯一の経路。SQS の経路と重なっても、
    作り直しは結果から数え直すので二重に数えない。
    """

    def __init__(self, cache: RedisCache):
        self._cache = cache

    def handles(self, event_type: str) -> bool:
        return event_type == Ev.TOURNAMENT_MATCH_RESULT_UPDATED

    async def handle(self, envelope: EventEnvelope) -> None:
        tournament_id = uuid.UUID((envelope.after or {})["tournament_id"])  # entity は試合
        async with AsyncSessionLocal() as db:
            await RankingService(db, self._cache).update_after_match(tournament_id)
            await db.commit()
        logger.info(f"Ranking rebuilt for tournament={tournament_id} event={envelope.event_id}")
