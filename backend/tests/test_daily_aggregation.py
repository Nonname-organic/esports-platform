"""夜間の集計（daily_aggregation）が、その日に終わった試合の成績から agg_player_stats を作り直す。

ゲームの種類は大会が持つ（Match に game 列は無い）。Match.game を参照していたため、
毎日 02:00 UTC の実行が AttributeError で落ちていた。
"""
from datetime import UTC, date, datetime

import pytest
from sqlalchemy import select

from app.models.analytics import AggPlayerStats
from app.models.enums import GameType, MatchStatus, PeriodType, TournamentStatus, UserRole
from app.models.match import Match, MatchGame, PlayerMatchStats
from app.workers.etl_scheduler import _rebuild_player_stats_for_date
from tests import factories as f


@pytest.mark.asyncio
async def test_その日に終わった試合の成績を選手ごとに集計し_作り直しても重ならない(db):
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    tour = await f.make_tournament(db, organizer=org, status=TournamentStatus.ONGOING)
    teams, players = [], []
    for tag in ("AGA", "AGB"):
        team = await f.make_team(db, owner=await f.make_user(db), name=f"Agg {tag}", tag=tag)
        await f.register_team(db, tournament=tour, team=team)
        players.append(await f.roster_player(db, tournament=tour, team=team, name=f"agg-{tag}"))
        teams.append(team)
    (a, b), (pa, pb) = teams, players
    ended = datetime(2026, 12, 8, 12, 0, tzinfo=UTC)
    match = Match(tournament_id=tour.id, round_number=1, match_number=1, status=MatchStatus.COMPLETED,
                  team1_id=a.id, team2_id=b.id, winner_id=a.id, ended_at=ended)
    db.add(match)
    await db.flush()
    for n, (kills_a, kills_b) in enumerate([(20, 10), (15, 12)], start=1):
        game = MatchGame(match_id=match.id, game_number=n, team1_score=13, team2_score=8, winner_id=a.id)
        db.add(game)
        await db.flush()
        db.add_all([
            PlayerMatchStats(match_game_id=game.id, player_id=pa.id, team_id=a.id,
                             kills=kills_a, deaths=5, assists=3, created_at=ended),
            PlayerMatchStats(match_game_id=game.id, player_id=pb.id, team_id=b.id,
                             kills=kills_b, deaths=10, assists=1, created_at=ended),
        ])
    await db.flush()

    for _ in range(2):  # 同じ日をもう一度作り直しても行は重ならない
        assert await _rebuild_player_stats_for_date(db, ended.date()) == 2
        await db.flush()

    rows = (await db.execute(select(AggPlayerStats).order_by(AggPlayerStats.total_kills.desc()))).scalars().all()
    assert [(r.player_id, r.game, r.period_type, r.period_date, r.tournament_id,
             r.games_played, r.total_kills, r.total_deaths, r.total_assists) for r in rows] == [
        (pa.id, GameType.VALORANT, PeriodType.DAILY, ended.date(), tour.id, 2, 35, 10, 6),
        (pb.id, GameType.VALORANT, PeriodType.DAILY, ended.date(), tour.id, 2, 22, 20, 2),
    ]
    # 試合の無い日は何も作らない
    assert await _rebuild_player_stats_for_date(db, date(2026, 12, 7)) == 0
