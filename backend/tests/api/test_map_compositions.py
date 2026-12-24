"""統計分析のマップ別の構成（GET /analytics/maps/compositions）。"""
import uuid
from datetime import UTC, datetime

import pytest
from httpx import AsyncClient

from app.models.enums import GameType, MatchStatus, TournamentStatus
from app.models.match import Map, Match, MatchGame, PlayerMatchStats
from tests import factories as f

STANDARD = ("Jett", "Omen", "Killjoy", "Sova", "KAY/O")
DOUBLE_INIT = ("Raze", "Brimstone", "Cypher", "Skye", "Viper")


async def _seed(db):
    """Ascent で 2 試合、Bind で 4 人ぶんしか無い構成を含む 1 試合と、非公開の大会の 1 試合。"""
    owner = await f.make_user(db)
    a = await f.make_team(db, owner=owner)
    b = await f.make_team(db, owner=owner)
    roster = {a.id: [await f.make_player(db) for _ in range(5)],
              b.id: [await f.make_player(db) for _ in range(5)]}
    tag = uuid.uuid4().hex[:6]
    ascent = Map(game=GameType.VALORANT, internal_name=f"ascent_{tag}", display_name=f"Ascent {tag}")
    bind = Map(game=GameType.VALORANT, internal_name=f"bind_{tag}", display_name=f"Bind {tag}")
    db.add_all([ascent, bind])
    public = await f.make_tournament(db, organizer=owner, status=TournamentStatus.COMPLETED)
    private = await f.make_tournament(db, organizer=owner, status=TournamentStatus.COMPLETED,
                                      visibility="private")

    async def play(tour, map_, winner, picks):
        match = Match(tournament_id=tour.id, team1_id=a.id, team2_id=b.id, status=MatchStatus.COMPLETED,
                      winner_id=winner.id, ended_at=datetime.now(UTC))
        db.add(match)
        await db.flush()
        game = MatchGame(match_id=match.id, game_number=1, map_id=map_.id, team1_score=13, team2_score=9,
                         winner_id=winner.id)
        db.add(game)
        await db.flush()
        for team, agents in picks:
            for player, agent in zip(roster[team.id], agents):
                db.add(PlayerMatchStats(match_game_id=game.id, player_id=player.id, team_id=team.id,
                                        agent=agent, kills=10, deaths=10, assists=5,
                                        created_at=datetime.now(UTC)))
        await db.flush()

    await play(public, ascent, a, [(a, STANDARD), (b, DOUBLE_INIT)])
    await play(public, ascent, b, [(a, STANDARD), (b, STANDARD)])
    await play(public, bind, b, [(a, STANDARD[:4]), (b, DOUBLE_INIT)])  # a は 4 人ぶんしか無い
    await play(private, bind, a, [(a, STANDARD), (b, STANDARD)])  # 一覧に載らない大会
    return ascent, bind


def _mine(res, ascent, bind):
    return [m for m in res.json()["data"] if m["map_id"] in (str(ascent.id), str(bind.id))]


@pytest.mark.asyncio
async def test_マップごとに5体の構成を数え_欠けた構成と非公開の大会は数えない(client: AsyncClient, db):
    ascent, bind = await _seed(db)

    res = await client.get("/api/v1/analytics/maps/compositions?game=VALORANT")
    assert res.status_code == 200
    mine = _mine(res, ascent, bind)
    assert [(m["map_name"], m["team_games"]) for m in mine] == [(ascent.display_name, 4), (bind.display_name, 1)]
    assert [(c["agents"], c["games"], c["wins"], c["win_rate"], c["pick_rate"])
            for c in mine[0]["compositions"]] == [
        (sorted(STANDARD), 3, 2, 0.6667, 0.75),
        (sorted(DOUBLE_INIT), 1, 0, 0.0, 0.25),
    ]
    assert [(c["agents"], c["games"], c["wins"]) for c in mine[1]["compositions"]] == [
        (sorted(DOUBLE_INIT), 1, 1)]


@pytest.mark.asyncio
async def test_エージェントで絞ると_そのエージェントを含む構成だけを出す(client: AsyncClient, db):
    ascent, bind = await _seed(db)

    res = await client.get("/api/v1/analytics/maps/compositions", params={"game": "VALORANT", "agent": "Raze"})
    assert res.status_code == 200
    # 延べチーム数と使用率の母数は、絞っても各マップ全体のまま
    assert [(m["map_name"], m["team_games"], [(c["agents"], c["games"], c["pick_rate"]) for c in m["compositions"]])
            for m in _mine(res, ascent, bind)] == [
        (ascent.display_name, 4, [(sorted(DOUBLE_INIT), 1, 0.25)]),
        (bind.display_name, 1, [(sorted(DOUBLE_INIT), 1, 1.0)]),
    ]

    # Bind の Jett は 4 人ぶんしか無い構成なので数えず、Jett を含む構成が無い Bind は出ない
    res = await client.get("/api/v1/analytics/maps/compositions", params={"game": "VALORANT", "agent": "Jett"})
    assert [m["map_name"] for m in _mine(res, ascent, bind)] == [ascent.display_name]
