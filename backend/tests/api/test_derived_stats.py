"""選手・チームのページの集計の回帰テスト。

- MVP 回数が常に 0（match_mvps を書く処理が呼ばれていなかった）
- 選手の優勝回数が常に 0、実績タブが常に空（書き込みの無い player_achievements を読んでいた）
- /players/{id}/stats の first_blood_rate が 0 固定、total_games が試合数
- 分析の active_teams が team1 の枠しか数えていなかった
- 大会終了の公開活動に大会名が無く「『大会』が終了しました」になっていた
"""
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.security import issue_tokens
from app.events import Ev, EventEnvelope
from app.events.dispatcher import InProcessDispatcher
from app.events.relay import OutboxRelay
from app.models.enums import GameType, MatchStatus, TournamentStatus, UserRole
from app.models.match import Map, Match, MatchGame, PlayerMatchStats
from app.models.tournament_report import TournamentReport
from app.schemas.match import GamePlayerStatsUpdate, GameStatsCreate, MatchResultCreate, PlayerStatsCreate
from app.services import match_analytics
from app.services.activity_service import ActivityService
from app.services.match import MatchService
from app.services.match_analytics import MvpConsumer, match_mvps
from app.services.tournament import TournamentService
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


def _now():
    return datetime.now(UTC)


def _row(player, team_id, k, d, a, fb=0):
    return PlayerStatsCreate(player_id=player.id, team_id=team_id, kills=k, deaths=d, assists=a, first_bloods=fb)


async def _career(client, player) -> dict:
    res = await client.get(f"/api/v1/players/{player.id}/career")
    assert res.status_code == 200, res.text
    return res.json()["data"]


class TestMvp:
    @pytest.mark.asyncio
    async def test_勝ったチームの全マップ合計KDA首位がMVPで_成績の修正と再開に追従する(
        self, client: AsyncClient, db, monkeypatch,
    ):
        monkeypatch.setattr(match_analytics, "AsyncSessionLocal", TestSessionLocal)
        org = await f.make_user(db, role=UserRole.ORGANIZER)
        tour = await f.make_tournament(db, organizer=org, status=TournamentStatus.ONGOING, lineup_size=2, roster_max=6)
        roster = {}
        for i in range(2):
            team = await f.make_team(db, owner=await f.make_user(db), name=f"MVP {i} {uuid.uuid4().hex[:4]}", tag=f"MV{i}")
            await f.register_team(db, tournament=tour, team=team)
            roster[team.id] = [await f.roster_player(db, tournament=tour, team=team, name=f"MV{i}-{k}") for k in range(2)]
        await TournamentService(db, _Cache()).generate_bracket(tour.id, org)
        m = (await db.execute(select(Match).where(Match.tournament_id == tour.id, Match.round_number == 1)
                              .order_by(Match.match_number))).scalars().first()
        mp = Map(game=GameType.VALORANT, internal_name=f"map-{uuid.uuid4().hex[:6]}", display_name="MVP Map")
        db.add(mp)
        await db.flush()
        win, lose = m.team1_id, m.team2_id
        (p1, p2), (l1, l2) = roster[win], roster[lose]
        # 1 マップ目だけなら p1、2 マップの合計では p2 が上。負けた側の l1 は KDA が最も高いが対象外
        game1 = [_row(p1, win, 10, 5, 2), _row(p2, win, 6, 6, 6), _row(l1, lose, 30, 1, 5), _row(l2, lose, 0, 9, 0)]
        game2 = [_row(p1, win, 5, 10, 0), _row(p2, win, 6, 2, 4), _row(l1, lose, 1, 9, 0), _row(l2, lose, 0, 9, 0)]
        svc = MatchService(db, _Cache())
        await svc.start_match(m.id, org)
        await svc.register_result(m.id, MatchResultCreate(winner_id=win, game_stats=[
            GameStatsCreate(game_number=1, map_id=str(mp.id), team1_score=13, team2_score=7, winner_id=win,
                            player_stats=game1),
            GameStatsCreate(game_number=2, map_id=str(mp.id), team1_score=13, team2_score=9, winner_id=win,
                            player_stats=game2),
        ]), org)

        relay = OutboxRelay(InProcessDispatcher([MvpConsumer()]), "test-worker")

        async def mvp_rows():
            await relay.run_once(db)  # worker の Outbox の 1 周（SQS は使わない）
            return (await db.execute(select(match_mvps.c.player_id, match_mvps.c.team_id)
                                     .where(match_mvps.c.match_id == m.id))).all()

        assert await mvp_rows() == [(p2.id, win)]
        assert [(await _career(client, p))["mvp_count"] for p in (p1, p2, l1)] == [0, 1, 0]
        card = (await client.get(f"/api/v1/teams/{win}/achievement-card")).json()["data"]
        assert card["mvps"] == 1
        assert (await client.get(f"/api/v1/teams/{lose}/achievement-card")).json()["data"]["mvps"] == 0

        # 確定の後に 2 マップ目の成績を直すと、MVP も入れ替わる
        await svc.save_game_player_stats(m.id, 2, GamePlayerStatsUpdate(
            map_id=str(mp.id), team1_score=13, team2_score=9,
            player_stats=[_row(p1, win, 30, 1, 0), _row(p2, win, 0, 10, 0), _row(l1, lose, 1, 9, 0),
                          _row(l2, lose, 0, 9, 0)]), org)
        assert await mvp_rows() == [(p1.id, win)]

        # 再開した試合には MVP が無い
        await svc.reopen_match(m.id, org)
        assert await mvp_rows() == []
        assert (await _career(client, p1))["mvp_count"] == 0

    @pytest.mark.asyncio
    async def test_大会の完了で全試合を合わせ直し_何度処理しても1行_非公開大会は数えない(
        self, client: AsyncClient, db, monkeypatch,
    ):
        monkeypatch.setattr(match_analytics, "AsyncSessionLocal", TestSessionLocal)
        owner = await f.make_user(db)
        made = []
        for visibility in ("public", "private"):
            tour = await f.make_tournament(db, organizer=owner, status=TournamentStatus.COMPLETED, visibility=visibility)
            team = await f.make_team(db, owner=owner, name=f"Done {visibility} {uuid.uuid4().hex[:4]}")
            other = await f.make_team(db, owner=owner, name=f"Other {visibility} {uuid.uuid4().hex[:4]}")
            player = await f.make_player(db, user=await f.make_user(db))
            match = Match(tournament_id=tour.id, team1_id=team.id, team2_id=other.id, status=MatchStatus.COMPLETED,
                          winner_id=team.id, ended_at=_now())
            db.add(match)
            await db.flush()
            game = MatchGame(match_id=match.id, game_number=1, team1_score=13, team2_score=5, winner_id=team.id)
            db.add(game)
            await db.flush()
            db.add(PlayerMatchStats(match_game_id=game.id, player_id=player.id, team_id=team.id,
                                    kills=20, deaths=10, assists=5, created_at=_now()))
            made.append((tour, match, player))
        await db.commit()  # consumer は自前のセッションで読む

        consumer = MvpConsumer()
        for tour, _m, _p in made:
            env = EventEnvelope.build(type=Ev.TOURNAMENT_COMPLETED, entity_type="tournament", entity_id=tour.id)
            await consumer.handle(env)
            await consumer.handle(env)  # at-least-once の再配送
        rows = (await db.execute(select(match_mvps.c.match_id, match_mvps.c.player_id))).all()
        assert sorted(rows) == sorted((m.id, p.id) for _t, m, p in made)
        assert [(await _career(client, p))["mvp_count"] for _t, _m, p in made] == [1, 0]


class TestPlayerTitlesAndStats:
    @pytest.mark.asyncio
    async def test_優勝回数と実績は帰属の関数で出し_statsはマップ数とFB率を返す(self, client: AsyncClient, db):
        owner = await f.make_user(db)
        player = await f.make_player(db, user=owner)
        champ = await f.make_team(db, owner=owner, name=f"Champ {uuid.uuid4().hex[:4]}")
        runner = await f.make_team(db, owner=owner, name=f"Runner {uuid.uuid4().hex[:4]}")
        member = await f.add_member(db, team=champ, player=player)
        member.joined_at = _now() - timedelta(days=60)  # legacy の大会は所属の期間で帰属する
        for visibility in ("public", "private"):
            tour = await f.make_legacy_tournament(db, organizer=owner, status=TournamentStatus.COMPLETED,
                                                  visibility=visibility)
            for t in (champ, runner):
                await f.register_team(db, tournament=tour, team=t)
            db.add(TournamentReport(tournament_id=tour.id, data={
                "champion": {"team_id": str(champ.id), "team_name": champ.name},
                "runner_up": {"team_id": str(runner.id), "team_name": runner.name},
                "standings": [{"team_id": str(champ.id), "wins": 1, "losses": 0},
                              {"team_id": str(runner.id), "wins": 0, "losses": 1}],
            }))
            if visibility == "public":
                public = tour
                final = Match(tournament_id=tour.id, team1_id=champ.id, team2_id=runner.id,
                              status=MatchStatus.COMPLETED, winner_id=champ.id, ended_at=_now())
                db.add(final)
                await db.flush()
                for n, (s1, s2, fb) in enumerate(((13, 5, 3), (13, 11, 2)), start=1):
                    game = MatchGame(match_id=final.id, game_number=n, team1_score=s1, team2_score=s2,
                                     winner_id=champ.id)
                    db.add(game)
                    await db.flush()
                    db.add(PlayerMatchStats(match_game_id=game.id, player_id=player.id, team_id=champ.id,
                                            kills=15, deaths=10, assists=3, first_bloods=fb, created_at=_now()))
        await db.flush()

        career = await _career(client, player)
        assert career["championships"] == 1  # 非公開の大会の優勝は数えない（S7）
        history = (await client.get(f"/api/v1/players/{player.id}/history")).json()["data"]
        assert [h["placement"] for h in history] == ["champion"]  # 大会履歴と同じ数
        achievements = (await client.get(f"/api/v1/players/{player.id}/achievements")).json()["data"]
        assert [(a["type"], a["title"], a["description"], a["tournament_id"]) for a in achievements] == [
            ("champion", public.name, "優勝", str(public.id))]  # 実績タブも同じ大会だけ

        stats = (await client.get(f"/api/v1/players/{player.id}/stats")).json()["data"]
        assert (stats["total_matches"], stats["total_games"]) == (1, 2)
        assert stats["first_blood_rate"] == round(5 / 42 * 100, 1)  # FB 5 / 42 ラウンド


class TestActiveTeams:
    @pytest.mark.asyncio
    async def test_team2の枠のチームも数える(self, client: AsyncClient, db):
        owner = await f.make_user(db)
        tour = await f.make_tournament(db, organizer=owner, status=TournamentStatus.COMPLETED)
        a, *others = [await f.make_team(db, owner=owner, name=f"Act {i} {uuid.uuid4().hex[:4]}") for i in range(4)]
        for o in others:  # 3 試合とも team1 は a。以前は 1 チームと数えていた
            db.add(Match(tournament_id=tour.id, team1_id=a.id, team2_id=o.id, status=MatchStatus.COMPLETED,
                         winner_id=a.id, ended_at=_now()))
        await db.flush()
        overview = (await client.get("/api/v1/analytics/winrate?game=VALORANT")).json()["data"]["overview"]
        assert overview["active_teams"] == 4


class TestCompletedActivity:
    @pytest.mark.asyncio
    async def test_大会終了の活動に大会名が入り_一覧に載らない大会は出さない(self, db):
        org = await f.make_user(db, role=UserRole.ORGANIZER)
        svc = TournamentService(db, _Cache())
        public = await f.make_tournament(db, organizer=org, status=TournamentStatus.ONGOING, name="Autumn Cup")
        private = await f.make_tournament(db, organizer=org, status=TournamentStatus.ONGOING, name="Secret Cup",
                                          visibility="private")
        for t in (public, private):
            await svc.change_status(t.id, TournamentStatus.COMPLETED, org)
        await svc.request_report_generation(public.id, org)  # レポートの再生成の経路

        titles = [i["title"] for i in await ActivityService(db).global_activity()]
        assert titles == ["「Autumn Cup」が終了しました"] * 2
