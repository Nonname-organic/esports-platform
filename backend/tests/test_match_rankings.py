"""試合結果の登録で大会の順位表が更新される（SQS の無い環境: Outbox → Worker）。

本番（ConoHa）には SQS が無く、順位表は Outbox Relay の consumer だけが作る。consumer は
自分のセッションを開くので、結果をコミットしてから worker と同じ consumer の組で Relay を回す。
同じイベントの再配送や、SQS のある環境で SQS 側からも同じ試合が届いても二重に数えないことと、
試合を再開すると消えた結果が順位表から抜けることも見る。
"""
import uuid

import pytest
from sqlalchemy import select, update

from app.core.config import settings
from app.events.dispatcher import InProcessDispatcher
from app.events.registry import Ev
from app.events.relay import OutboxRelay
from app.models.domain_event import DomainEvent
from app.models.enums import GameType, MatchStatus, TournamentStatus, UserRole
from app.models.match import Map, Match
from app.models.tournament import Ranking
from app.schemas.match import GameStatsCreate, MatchResultCreate
from app.services import match_analytics
from app.services.match import MatchService
from app.workers.handlers import match_result
from app.workers.sqs_consumer import outbox_consumers
from tests import factories as f
from tests.conftest import TestSessionLocal


class _Cache:
    async def get(self, *a, **k): return None
    async def set(self, *a, **k): pass
    async def delete(self, *a, **k): pass
    async def delete_pattern(self, *a, **k): return 0
    async def acquire_lock(self, *a, **k): return True
    async def release_lock(self, *a, **k): pass
    async def publish(self, *a, **k): pass


async def _standings(tournament_id) -> list[tuple]:
    async with TestSessionLocal() as s:
        rows = await s.execute(
            select(Ranking.team_id, Ranking.rank_position, Ranking.points, Ranking.wins,
                   Ranking.losses, Ranking.game_wins, Ranking.game_losses)
            .where(Ranking.tournament_id == tournament_id)
            .order_by(Ranking.rank_position)
        )
        return [tuple(r) for r in rows]


async def _relay_once() -> int:
    relay = OutboxRelay(InProcessDispatcher(outbox_consumers(_Cache())), worker_id="test-worker")
    async with TestSessionLocal() as s:
        return await relay.run_once(s)


@pytest.mark.asyncio
async def test_SQSが無くても結果の登録で順位表が更新され_重ねて届いても二重に数えない(db, monkeypatch):
    monkeypatch.setattr(settings, "SQS_MATCH_QUEUE_URL", None)
    monkeypatch.setattr(match_result, "AsyncSessionLocal", TestSessionLocal)  # consumer をテスト用DBへ
    monkeypatch.setattr(match_analytics, "AsyncSessionLocal", TestSessionLocal)  # 同じイベントを MVP も受ける

    org = await f.make_user(db, role=UserRole.ORGANIZER)
    tour = await f.make_tournament(db, organizer=org, status=TournamentStatus.ONGOING,
                                   lineup_size=2, roster_max=4)
    teams = []
    for i in range(2):
        team = await f.make_team(db, owner=await f.make_user(db), name=f"Standings {i}", tag=f"ST{i}")
        await f.register_team(db, tournament=tour, team=team)
        for j in range(2):
            await f.roster_player(db, tournament=tour, team=team, name=f"st{i}{j}")
        teams.append(team)
    a, b = teams[0].id, teams[1].id
    match = Match(tournament_id=tour.id, round_number=1, match_number=1,
                  status=MatchStatus.SCHEDULED, team1_id=a, team2_id=b)
    mp = Map(game=GameType.VALORANT, internal_name=f"st-{uuid.uuid4().hex[:6]}", display_name="Standings")
    db.add_all([match, mp])
    await db.flush()

    svc = MatchService(db, _Cache())
    await svc.start_match(match.id, org)
    # b が 2-1 で勝つ（マップ数も順位表に載る）
    games = [
        GameStatsCreate(game_number=n, map_id=str(mp.id), team1_score=s1, team2_score=s2,
                        winner_id=w, player_stats=[])
        for n, (s1, s2, w) in enumerate([(7, 13, b), (13, 9, a), (11, 13, b)], start=1)
    ]
    await svc.register_result(match.id, MatchResultCreate(winner_id=b, game_stats=games), org)
    await db.commit()  # 本番ではリクエストの終わりにコミットされる
    assert await _standings(tour.id) == []

    expected = [
        # (チーム, 順位, ポイント, 勝, 敗, マップ勝, マップ負)
        (b, 1, 3, 1, 0, 2, 1),
        (a, 2, 0, 0, 1, 1, 2),
    ]
    assert await _relay_once() == 1
    assert await _standings(tour.id) == expected
    # イベントは試合単位で、順位表に要る大会は after に載る（MVP など試合単位の consumer と共用）
    event = await db.scalar(select(DomainEvent).where(DomainEvent.type == Ev.TOURNAMENT_MATCH_RESULT_UPDATED))
    assert (event.entity_type, str(event.entity_id), event.after) == (
        "match", str(match.id), {"tournament_id": str(tour.id)})

    # Outbox は at-least-once。同じイベントがもう一度配られても変わらない
    await db.execute(
        update(DomainEvent)
        .where(DomainEvent.type == Ev.TOURNAMENT_MATCH_RESULT_UPDATED)
        .values(dispatched_at=None)
    )
    await db.commit()
    assert await _relay_once() == 1
    assert await _standings(tour.id) == expected

    # SQS のある環境では、同じ試合が SQS の経路（worker の handler）からも届く
    async with TestSessionLocal() as s:
        await match_result.handle_match_result(
            {"tournament_id": str(tour.id), "match_id": str(match.id)}, s, _Cache())
        await s.commit()
    assert await _standings(tour.id) == expected

    # 再開で結果が消えたら、順位表からも抜ける（再開も同じイベントを出す）
    await svc.reopen_match(match.id, org)
    await db.commit()
    assert await _relay_once() == 1
    assert await _standings(tour.id) == []
