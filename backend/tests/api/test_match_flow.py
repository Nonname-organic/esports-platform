"""試合の進行まわりの回帰テスト。

- 対戦チームによる結果報告 → 相手チームの確認・異議（主催者の直接確定と両立する）
- 確定済み試合の再開（次の試合へ送ったチームも取り除く）
- Discord Bot の不戦勝（結果登録と勝ち上がりまで行う）
- ダブルエリミネーションの敗者側進行
- 参加の辞退、大会進行状況の表示
- RC2: 再開時の古い報告の解消、選手成績の重複防止、異議の理由の公開範囲、辞退ボタンの表示
"""
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select, update

from app.core.exceptions import BusinessRuleError
from app.core.security import issue_tokens
from app.models.discord import DiscordLink
from app.models.enums import (
    BOFormat,
    GameType,
    MatchStatus,
    MemberRole,
    RegistrationStatus,
    TournamentFormat,
    TournamentStatus,
    UserRole,
)
from app.models.match import Map, Match, MatchGame, MatchResult, PlayerMatchStats
from app.models.match_report import MatchResultReport
from app.models.team import TeamMember
from app.models.tournament import TournamentRegistration
from app.schemas.match import (
    GamePlayerStatsUpdate,
    GameStatsCreate,
    MatchResultCreate,
    PlayerStatsCreate,
)
from app.services.match import MatchService
from app.services.scoreboard_import import ScoreboardImportService
from app.services.tournament import TournamentService
from tests import factories as f


class _Cache:
    async def get(self, *a, **k): return None
    async def set(self, *a, **k): pass
    async def delete(self, *a, **k): pass
    async def delete_pattern(self, *a, **k): return 0
    async def acquire_lock(self, *a, **k): return True
    async def release_lock(self, *a, **k): pass
    async def publish(self, *a, **k): pass


def _h(user) -> dict:
    return {"Authorization": f"Bearer {issue_tokens(user)[0]}"}


async def _setup(db, *, n=4, fmt=TournamentFormat.SINGLE_ELIMINATION, generate=True):
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    # RC4: 名簿の方式の大会。出場人数 2 で、各チームに承認済みの名簿の選手を 2 人用意する
    tour = await f.make_tournament(db, organizer=org, status=TournamentStatus.ONGOING, format=fmt,
                                   lineup_size=2, roster_max=6)
    owners, teams = [], []
    for i in range(n):
        owner = await f.make_user(db)
        team = await f.make_team(db, owner=owner, name=f"Flow {fmt.value[:4]} {i}", tag=f"F{i}{fmt.value[:2]}")
        await f.register_team(db, tournament=tour, team=team)
        for k in range(2):
            await f.roster_player(db, tournament=tour, team=team, name=f"{team.tag}-{k}")
        owners.append(owner)
        teams.append(team)
    if generate:
        await TournamentService(db, _Cache()).generate_bracket(tour.id, org)
    return org, tour, owners, teams


async def _round1(db, tour):
    return (await db.execute(
        select(Match).where(Match.tournament_id == tour.id, Match.round_number == 1)
        .order_by(Match.match_number)
    )).scalars().all()


def _owner_of(team_id, owners, teams):
    return owners[[t.id for t in teams].index(team_id)]


class TestResultReport:
    @pytest.mark.asyncio
    async def test_報告して相手が確認すると確定し勝者が次へ進む(self, client: AsyncClient, db):
        _org, tour, owners, teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        a, b = _owner_of(m.team1_id, owners, teams), _owner_of(m.team2_id, owners, teams)

        res = await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(a), json={"winner_id": str(m.team1_id)})
        assert res.json()["data"]["status"] == "pending", res.text
        state = (await client.get(f"/api/v1/matches/{m.id}/report", headers=_h(b))).json()["data"]
        assert state["can_confirm"] and state["can_dispute"] and state["report"]["status"] == "pending"
        # 報告した側は自分で確認できない
        assert (await client.post(f"/api/v1/matches/{m.id}/report/confirm", headers=_h(a))).status_code == 403

        res = await client.post(f"/api/v1/matches/{m.id}/report/confirm", headers=_h(b))
        assert res.status_code == 200, res.text
        await db.refresh(m)
        assert (m.status, m.winner_id) == (MatchStatus.COMPLETED, m.team1_id)
        nxt = await db.get(Match, m.next_match_id)
        assert m.team1_id in (nxt.team1_id, nxt.team2_id)

    @pytest.mark.asyncio
    async def test_異議は主催者の結果登録で決着する(self, client: AsyncClient, db):
        org, tour, owners, teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        a, b = _owner_of(m.team1_id, owners, teams), _owner_of(m.team2_id, owners, teams)
        await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(a), json={"winner_id": str(m.team1_id)})
        res = await client.post(f"/api/v1/matches/{m.id}/report/dispute", headers=_h(b), json={"reason": "スコアが違う"})
        assert res.json()["data"]["status"] == "disputed", res.text
        # 異議中は報告し直せない
        res = await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(a), json={"winner_id": str(m.team1_id)})
        assert res.status_code == 400

        assert (await client.patch(f"/api/v1/matches/{m.id}/start", headers=_h(org))).status_code == 204
        res = await client.post(f"/api/v1/matches/{m.id}/result", headers=_h(org), json={"winner_id": str(m.team2_id)})
        assert res.status_code == 204, res.text
        report = (await db.execute(select(MatchResultReport).where(MatchResultReport.match_id == m.id))).scalar_one()
        assert report.status == "superseded"
        await db.refresh(m)
        assert m.winner_id == m.team2_id

    @pytest.mark.asyncio
    async def test_両チームの報告が食い違うと異議になり一致すれば確定(self, client: AsyncClient, db):
        _org, tour, owners, teams = await _setup(db)
        m1, m2 = (await _round1(db, tour))[:2]
        a, b = _owner_of(m1.team1_id, owners, teams), _owner_of(m1.team2_id, owners, teams)
        await client.post(f"/api/v1/matches/{m1.id}/report", headers=_h(a), json={"winner_id": str(m1.team1_id)})
        res = await client.post(f"/api/v1/matches/{m1.id}/report", headers=_h(b), json={"winner_id": str(m1.team2_id)})
        assert res.json()["data"]["status"] == "disputed"

        c, d = _owner_of(m2.team1_id, owners, teams), _owner_of(m2.team2_id, owners, teams)
        await client.post(f"/api/v1/matches/{m2.id}/report", headers=_h(c), json={"winner_id": str(m2.team2_id)})
        res = await client.post(f"/api/v1/matches/{m2.id}/report", headers=_h(d), json={"winner_id": str(m2.team2_id)})
        assert res.json()["data"]["status"] == "confirmed"
        await db.refresh(m2)
        assert m2.winner_id == m2.team2_id

    @pytest.mark.asyncio
    async def test_報告できるのはオーナーかキャプテンと主催者(self, client: AsyncClient, db):
        org, tour, _owners, teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        team1 = next(t for t in teams if t.id == m.team1_id)
        member_user = await f.make_user(db)
        captain_user = await f.make_user(db)
        outsider = await f.make_user(db)
        await f.add_member(db, team=team1, player=await f.make_player(db, user=member_user), role=MemberRole.PLAYER)
        await f.add_member(db, team=team1, player=await f.make_player(db, user=captain_user), role=MemberRole.CAPTAIN)
        body = {"winner_id": str(m.team1_id)}
        for u in (member_user, outsider):
            assert (await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(u), json=body)).status_code == 403
        res = await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(captain_user), json=body)
        assert res.json()["data"]["status"] == "pending", res.text
        # 主催者の報告はその場で確定する
        res = await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(org), json=body)
        assert res.json()["data"]["status"] == "confirmed", res.text


class TestReopenAndForfeit:
    @pytest.mark.asyncio
    async def test_再開すると結果と次の試合への進出が取り消される(self, client: AsyncClient, db):
        org, tour, _owners, _teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        svc = MatchService(db, _Cache())
        await svc.start_match(m.id, org)
        await svc.register_result(m.id, MatchResultCreate(winner_id=m.team1_id), org)

        other_org = await f.make_user(db, role=UserRole.ORGANIZER)
        assert (await client.post(f"/api/v1/matches/{m.id}/reopen", headers=_h(other_org))).status_code == 403
        assert (await client.post(f"/api/v1/matches/{m.id}/reopen", headers=_h(org))).status_code == 204
        await db.refresh(m)
        assert (m.status, m.winner_id) == (MatchStatus.ONGOING, None)
        nxt = await db.get(Match, m.next_match_id)
        assert m.team1_id not in (nxt.team1_id, nxt.team2_id)
        assert (await db.execute(select(MatchResult).where(MatchResult.match_id == m.id))).first() is None

    @pytest.mark.asyncio
    async def test_次の試合が始まっていたら再開できない(self, client: AsyncClient, db):
        org, tour, _owners, _teams = await _setup(db)
        m1, m2 = (await _round1(db, tour))[:2]
        svc = MatchService(db, _Cache())
        for m in (m1, m2):
            await svc.start_match(m.id, org)
            await svc.register_result(m.id, MatchResultCreate(winner_id=m.team1_id), org)
        await svc.start_match(m1.next_match_id, org)
        assert (await client.post(f"/api/v1/matches/{m1.id}/reopen", headers=_h(org))).status_code == 400

    @pytest.mark.asyncio
    async def test_Botの不戦勝は結果を登録して勝者を次へ送る(self, client: AsyncClient, db):
        org, tour, _owners, _teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        db.add(DiscordLink(user_id=org.id, discord_user_id="900001", linked_at=datetime.now(UTC)))
        await db.flush()
        res = await client.post(
            f"/api/v1/bot/matches/{m.id}/forfeit", json={"winner_id": str(m.team2_id)},
            headers={"X-Bot-Secret": "ci-bot-secret", "X-Discord-User-Id": "900001"},
        )
        assert res.status_code == 200, res.text
        await db.refresh(m)
        assert (m.status, m.winner_id) == (MatchStatus.COMPLETED, m.team2_id)
        result = (await db.execute(select(MatchResult).where(MatchResult.match_id == m.id))).scalar_one()
        assert result.was_forfeit
        nxt = await db.get(Match, m.next_match_id)
        assert m.team2_id in (nxt.team1_id, nxt.team2_id)


class TestDoubleElimination:
    @pytest.mark.asyncio
    async def test_敗者側へ送られグランドファイナルまで進む(self, db):
        org, tour, _owners, _teams = await _setup(db, fmt=TournamentFormat.DOUBLE_ELIMINATION)
        svc = MatchService(db, _Cache())

        async def play(match_id, winner_slot):
            m = await db.get(Match, match_id)
            await db.refresh(m)
            winner = m.team1_id if winner_slot == 1 else m.team2_id
            loser = m.team2_id if winner_slot == 1 else m.team1_id
            await svc.start_match(m.id, org)
            await svc.register_result(m.id, MatchResultCreate(winner_id=winner), org)
            return m, winner, loser

        w1, w2 = (await _round1(db, tour))[:2]
        m1, _a, b = await play(w1.id, 1)
        _m2, _c, d = await play(w2.id, 1)
        lb1 = await db.get(Match, m1.loser_next_match_id)
        await db.refresh(lb1)
        assert {lb1.team1_id, lb1.team2_id} == {b, d}  # 1回戦の敗者2チーム

        wf, a2, c2 = await play(m1.next_match_id, 1)  # 勝者側決勝
        _lb1m, b2, _ = await play(lb1.id, 1)
        lb2 = await db.get(Match, wf.loser_next_match_id)
        await db.refresh(lb2)
        assert {lb2.team1_id, lb2.team2_id} == {c2, b2}  # 勝者側決勝の敗者が敗者側へ
        lbf, lb_winner, _ = await play(lb2.id, 1)
        gf = await db.get(Match, wf.next_match_id)
        await db.refresh(gf)
        assert {gf.team1_id, gf.team2_id} == {a2, lb_winner}
        assert lbf.next_match_id == gf.id


class TestWithdrawAndProgress:
    @pytest.mark.asyncio
    async def test_組み合わせ生成前なら辞退できる(self, client: AsyncClient, db):
        org = await f.make_user(db, role=UserRole.ORGANIZER)
        tour = await f.make_tournament(db, organizer=org)
        owner, member = await f.make_user(db), await f.make_user(db)
        team = await f.make_team(db, owner=owner, name="Withdraw Team", tag="WDR")
        await f.add_member(db, team=team, player=await f.make_player(db, user=member), role=MemberRole.PLAYER)
        await f.register_team(db, tournament=tour, team=team, status=RegistrationStatus.PENDING)

        assert (await client.post(f"/api/v1/tournaments/{tour.id}/withdraw", headers=_h(member))).status_code == 403
        res = await client.post(f"/api/v1/tournaments/{tour.id}/withdraw", headers=_h(owner))
        assert res.json()["data"]["status"] == "withdrawn", res.text
        reg = (await db.execute(select(TournamentRegistration).where(
            TournamentRegistration.team_id == team.id))).scalar_one()
        assert reg.status == RegistrationStatus.WITHDRAWN

    @pytest.mark.asyncio
    async def test_組み合わせ生成後は辞退できない(self, client: AsyncClient, db):
        _org, tour, owners, _teams = await _setup(db)
        res = await client.post(f"/api/v1/tournaments/{tour.id}/withdraw", headers=_h(owners[0]))
        assert res.status_code == 400, res.text

    @pytest.mark.asyncio
    async def test_進行状況とMatchCenterが表示できる(self, client: AsyncClient, db):
        org, tour, _owners, _teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        svc = MatchService(db, _Cache())
        await svc.start_match(m.id, org)
        for path in ("overview", "live", "statistics", "bracket"):
            res = await client.get(f"/api/v1/tournaments/{tour.id}/{path}")
            assert res.status_code == 200, (path, res.text)
        detail = (await client.get(f"/api/v1/matches/{m.id}")).json()["data"]
        assert detail["status"] == "ongoing" and detail["team1"]["id"] == str(m.team1_id)
        live = (await client.get(f"/api/v1/tournaments/{tour.id}/live")).json()["data"]
        assert live  # 進行中の試合を含む集計が返る


# ══ RC2: 再開時の古い報告・成績の重複・異議の理由の公開範囲・辞退ボタン ══════════════

async def _finish(db, svc, org, match_id, winner_slot=1):
    m = await db.get(Match, match_id)
    await db.refresh(m)
    if m.status == MatchStatus.SCHEDULED:
        await svc.start_match(m.id, org)
    winner = m.team1_id if winner_slot == 1 else m.team2_id
    await svc.register_result(m.id, MatchResultCreate(winner_id=winner), org)
    return winner


async def _report_state(client, match_id, user) -> dict:
    res = await client.get(f"/api/v1/matches/{match_id}/report", headers=_h(user))
    assert res.status_code == 200, res.text
    return res.json()["data"]


class TestReopenResetsReports:
    @pytest.mark.asyncio
    async def test_再開すると次の試合の古い報告が消え入れ替わった相手だけでは確定できない(self, client: AsyncClient, db):
        org, tour, owners, teams = await _setup(db)
        m1, m2 = (await _round1(db, tour))[:2]
        svc = MatchService(db, _Cache())
        a = await _finish(db, svc, org, m1.id)  # m1 は team1（A）の勝ち
        c = await _finish(db, svc, org, m2.id)  # m2 は team1（C）の勝ち
        final = await db.get(Match, m1.next_match_id)
        await db.refresh(final)
        assert {final.team1_id, final.team2_id} == {a, c}

        # 決勝の開始前に、A が「C の勝ち」と報告しておく（確認待ち）
        res = await client.post(f"/api/v1/matches/{final.id}/report", headers=_h(_owner_of(a, owners, teams)),
                                json={"winner_id": str(c)})
        assert res.json()["data"]["status"] == "pending", res.text

        # 主催者が m1 を再開し、B の勝ちに直す。決勝の相手は A から B に入れ替わる
        assert (await client.post(f"/api/v1/matches/{m1.id}/reopen", headers=_h(org))).status_code == 204
        assert (await db.execute(select(MatchResultReport).where(
            MatchResultReport.match_id == final.id))).first() is None
        b = await _finish(db, svc, org, m1.id, winner_slot=2)
        await db.refresh(final)
        assert {final.team1_id, final.team2_id} == {b, c}

        # A の古い報告を、C だけの確認で確定させることはできない
        res = await client.post(f"/api/v1/matches/{final.id}/report/confirm",
                                headers=_h(_owner_of(c, owners, teams)))
        assert res.status_code == 400, res.text
        await db.refresh(final)
        assert (final.status, final.winner_id) == (MatchStatus.SCHEDULED, None)
        state = await _report_state(client, final.id, _owner_of(b, owners, teams))
        assert state["report"] is None and state["can_report"]

    @pytest.mark.asyncio
    async def test_再開した試合の報告と異議は消えて両チームが報告し直せる(self, client: AsyncClient, db):
        org, tour, owners, teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        a, b = _owner_of(m.team1_id, owners, teams), _owner_of(m.team2_id, owners, teams)
        await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(a), json={"winner_id": str(m.team1_id)})
        await client.post(f"/api/v1/matches/{m.id}/report/dispute", headers=_h(b), json={"reason": "スコアが違う"})
        await _finish(db, MatchService(db, _Cache()), org, m.id, winner_slot=2)  # 主催者が B の勝ちで裁定

        assert (await client.post(f"/api/v1/matches/{m.id}/reopen", headers=_h(org))).status_code == 204
        state = await _report_state(client, m.id, a)
        assert state["report"] is None and state["can_report"] and not state["can_confirm"]

        res = await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(a), json={"winner_id": str(m.team1_id)})
        assert res.json()["data"]["status"] == "pending", res.text
        res = await client.post(f"/api/v1/matches/{m.id}/report/confirm", headers=_h(b))
        assert res.json()["data"]["status"] == "confirmed", res.text
        await db.refresh(m)
        assert (m.status, m.winner_id) == (MatchStatus.COMPLETED, m.team1_id)


async def _with_players(db, teams):
    mp = Map(game=GameType.VALORANT, internal_name=f"map-{uuid.uuid4().hex[:6]}", display_name="RC2 Map")
    db.add(mp)
    await db.flush()
    roster = {}
    for team in teams:
        # RC4: 成績を書けるのは出場登録（名簿の既定のスターター）の選手。_setup で作った 2 人を使う
        from app.models.player import Player
        from app.models.roster import TournamentRosterEntry
        roster[team.id] = list((await db.execute(
            select(Player).join(TournamentRosterEntry, TournamentRosterEntry.player_id == Player.id)
            .where(TournamentRosterEntry.team_id == team.id, TournamentRosterEntry.status == "accepted")
            .order_by(TournamentRosterEntry.invited_at))).scalars())[:2]
    return mp, roster


def _player_rows(roster, team_ids, kills):
    return [PlayerStatsCreate(player_id=p.id, team_id=t, kills=kills) for t in team_ids for p in roster[t]]


async def _stats(db, match_id) -> list[PlayerMatchStats]:
    return list((await db.execute(
        select(PlayerMatchStats).join(MatchGame, MatchGame.id == PlayerMatchStats.match_game_id)
        .where(MatchGame.match_id == match_id)
    )).scalars().all())


class TestStatsAreNotDuplicated:
    @pytest.mark.asyncio
    async def test_再開して登録し直しても選手成績は二重にならない(self, client: AsyncClient, db):
        org, tour, _owners, teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        mp, roster = await _with_players(db, teams)
        svc = MatchService(db, _Cache())
        ids = (m.team1_id, m.team2_id)

        def result(kills):
            return MatchResultCreate(winner_id=m.team1_id, game_stats=[GameStatsCreate(
                game_number=1, map_id=str(mp.id), team1_score=13, team2_score=7, winner_id=m.team1_id,
                player_stats=_player_rows(roster, ids, kills))])

        await svc.start_match(m.id, org)
        await svc.register_result(m.id, result(10), org)
        assert len(await _stats(db, m.id)) == 4

        await svc.reopen_match(m.id, org)
        await svc.register_result(m.id, result(25), org)
        rows = await _stats(db, m.id)
        assert len(rows) == 4  # 置き換え（以前は 8 行になっていた）
        assert {r.kills for r in rows} == {25}
        games = (await db.execute(
            select(func.count()).select_from(MatchGame).where(MatchGame.match_id == m.id))).scalar_one()
        assert games == 1

    @pytest.mark.asyncio
    async def test_マップごとに保存した成績の後で結果を登録しても二重にならない(self, client: AsyncClient, db):
        org, tour, _owners, teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        mp, roster = await _with_players(db, teams)
        svc = MatchService(db, _Cache())
        ids = (m.team1_id, m.team2_id)
        await svc.start_match(m.id, org)
        await svc.save_game_player_stats(m.id, 1, GamePlayerStatsUpdate(
            map_id=str(mp.id), team1_score=13, team2_score=7, player_stats=_player_rows(roster, ids, 5)), org)
        assert len(await _stats(db, m.id)) == 4

        await svc.register_result(m.id, MatchResultCreate(winner_id=m.team1_id, game_stats=[GameStatsCreate(
            game_number=1, map_id=str(mp.id), team1_score=13, team2_score=7, winner_id=m.team1_id,
            player_stats=_player_rows(roster, ids, 9))]), org)
        rows = await _stats(db, m.id)
        assert len(rows) == 4 and {r.kills for r in rows} == {9}


class TestReportStateVisibility:
    @pytest.mark.asyncio
    async def test_異議の理由は両チームと主催者と管理者にだけ返る(self, client: AsyncClient, db):
        org, tour, owners, teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        team1 = next(t for t in teams if t.id == m.team1_id)
        team2 = next(t for t in teams if t.id == m.team2_id)
        a, b = _owner_of(team1.id, owners, teams), _owner_of(team2.id, owners, teams)
        member1, member2, captain2 = await f.make_user(db), await f.make_user(db), await f.make_user(db)
        await f.add_member(db, team=team1, player=await f.make_player(db, user=member1), role=MemberRole.PLAYER)
        await f.add_member(db, team=team2, player=await f.make_player(db, user=member2), role=MemberRole.PLAYER)
        await f.add_member(db, team=team2, player=await f.make_player(db, user=captain2), role=MemberRole.CAPTAIN)
        admin = await f.make_user(db, role=UserRole.ADMIN)
        outsider = await f.make_user(db)
        other_org = await f.make_user(db, role=UserRole.ORGANIZER)
        third_team_owner = next(o for o, t in zip(owners, teams) if t.id not in (team1.id, team2.id))

        await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(a), json={"winner_id": str(m.team1_id)})
        reason = "相手チームのスコアが違う（第2マップ）"
        res = await client.post(f"/api/v1/matches/{m.id}/report/dispute", headers=_h(b), json={"reason": reason})
        assert res.json()["data"]["status"] == "disputed", res.text

        for viewer in (a, b, member1, member2, captain2, org, admin):
            state = await _report_state(client, m.id, viewer)
            assert state["report"]["dispute_reason"] == reason, viewer.username
        for viewer in (outsider, other_org, third_team_owner):
            state = await _report_state(client, m.id, viewer)
            assert state["report"]["status"] == "disputed"
            assert state["report"]["dispute_reason"] is None, viewer.username
            assert reason not in str(state)
        assert (await client.get(f"/api/v1/matches/{m.id}/report")).status_code == 401
        # 公開の試合詳細にも理由は出ない
        assert reason not in (await client.get(f"/api/v1/matches/{m.id}")).text

    @pytest.mark.asyncio
    async def test_異議中はチームからは報告できず主催者は裁定できる(self, client: AsyncClient, db):
        org, tour, owners, teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        a, b = _owner_of(m.team1_id, owners, teams), _owner_of(m.team2_id, owners, teams)
        await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(a), json={"winner_id": str(m.team1_id)})
        await client.post(f"/api/v1/matches/{m.id}/report/dispute", headers=_h(b), json={"reason": "違う"})
        for team_user in (a, b):
            state = await _report_state(client, m.id, team_user)
            assert not state["can_report"] and not state["can_confirm"] and not state["can_dispute"]
        assert (await _report_state(client, m.id, org))["can_report"]
        res = await client.post(f"/api/v1/matches/{m.id}/report", headers=_h(org), json={"winner_id": str(m.team2_id)})
        assert res.json()["data"]["status"] == "confirmed", res.text


class TestWithdrawDisplay:
    @pytest.mark.asyncio
    async def test_辞退ボタンはオーナーとキャプテンにだけ出て主催者は辞退を取り消せる(self, client: AsyncClient, db):
        org = await f.make_user(db, role=UserRole.ORGANIZER)
        tour = await f.make_tournament(db, organizer=org)
        owner, captain, member = await f.make_user(db), await f.make_user(db), await f.make_user(db)
        team = await f.make_team(db, owner=owner, name="Withdraw Display", tag="WDD")
        await f.add_member(db, team=team, player=await f.make_player(db, user=captain), role=MemberRole.CAPTAIN)
        await f.add_member(db, team=team, player=await f.make_player(db, user=member), role=MemberRole.PLAYER)
        reg = await f.register_team(db, tournament=tour, team=team, status=RegistrationStatus.PENDING)

        async def mine(user):
            res = await client.get(f"/api/v1/tournaments/{tour.id}/my-registration", headers=_h(user))
            assert res.status_code == 200, res.text
            return res.json()["data"]

        assert (await mine(owner))["can_withdraw"] and (await mine(captain))["can_withdraw"]
        assert (await mine(member))["can_withdraw"] is False

        res = await client.post(f"/api/v1/tournaments/{tour.id}/withdraw", headers=_h(captain))
        assert res.json()["data"]["status"] == "withdrawn", res.text
        state = await mine(owner)
        assert (state["status"], state["can_withdraw"]) == ("withdrawn", False)

        # 辞退の取り消しは主催者が承認し直す（他の主催者はできない）
        other_org = await f.make_user(db, role=UserRole.ORGANIZER)
        url = f"/api/v1/tournaments/{tour.id}/registrations/{reg.id}?status=approved"
        assert (await client.patch(url, headers=_h(other_org))).status_code == 403
        res = await client.patch(url, headers=_h(org))
        assert res.status_code == 200, res.text
        state = await mine(owner)
        assert (state["status"], state["can_withdraw"]) == ("approved", True)

    @pytest.mark.asyncio
    async def test_2チームで関わっていても有効な方の登録を表示して辞退できる(self, client: AsyncClient, db):
        org = await f.make_user(db, role=UserRole.ORGANIZER)
        tour = await f.make_tournament(db, organizer=org)
        owner = await f.make_user(db)
        old_team = await f.make_team(db, owner=owner, name="Old Team", tag="OLD")
        new_team = await f.make_team(db, owner=owner, name="New Team", tag="NEW")
        await f.register_team(db, tournament=tour, team=old_team, status=RegistrationStatus.WITHDRAWN)
        await f.register_team(db, tournament=tour, team=new_team, status=RegistrationStatus.PENDING)

        res = await client.get(f"/api/v1/tournaments/{tour.id}/my-registration", headers=_h(owner))
        data = res.json()["data"]
        assert (data["team_id"], data["status"], data["can_withdraw"]) == (str(new_team.id), "pending", True)

        res = await client.post(f"/api/v1/tournaments/{tour.id}/withdraw", headers=_h(owner))
        assert res.json()["data"]["status"] == "withdrawn", res.text
        regs = {r.team_id: r.status for r in (await db.execute(select(TournamentRegistration).where(
            TournamentRegistration.tournament_id == tour.id))).scalars()}
        assert regs == {old_team.id: RegistrationStatus.WITHDRAWN, new_team.id: RegistrationStatus.WITHDRAWN}


# ── RC3（S8）: 成績は、出場する2チームの所属選手のぶんだけ ────────────────────────
class TestScoreboardFinalizes:
    @pytest.mark.asyncio
    async def test_勝敗が決まるマップを保存すると確定して勝者が次へ進む(self, client: AsyncClient, db):
        org, tour, _owners, teams = await _setup(db)
        bo3, bo1 = (await _round1(db, tour))[:2]
        bo1.format = BOFormat.BO1
        mp, roster = await _with_players(db, teams)
        svc = MatchService(db, _Cache())

        async def save(m, n, s1, s2):
            await svc.save_game_player_stats(m.id, n, GamePlayerStatsUpdate(
                map_id=str(mp.id), team1_score=s1, team2_score=s2,
                player_stats=_player_rows(roster, (m.team1_id, m.team2_id), 5)), org)
            await db.refresh(m)
            return m.status

        await svc.start_match(bo3.id, org)
        assert await save(bo3, 1, 13, 7) == MatchStatus.ONGOING  # BO3 の 1 本目では決まらない
        assert await save(bo3, 2, 9, 13) == MatchStatus.ONGOING  # 1-1
        assert await save(bo3, 3, 13, 11) == MatchStatus.COMPLETED
        assert bo3.winner_id == bo3.team1_id
        result = (await db.execute(select(MatchResult).where(MatchResult.match_id == bo3.id))).scalar_one()
        assert (result.winner_score, result.loser_score) == (2, 1)
        final = (await db.execute(select(Match).where(
            Match.tournament_id == tour.id, Match.round_number == 2))).scalar_one()
        assert bo3.team1_id in (final.team1_id, final.team2_id)  # 勝者が次の試合へ
        assert await save(bo3, 3, 13, 11) == MatchStatus.COMPLETED  # 確定後の修正は成績だけ直す

        await svc.start_match(bo1.id, org)
        assert await save(bo1, 1, 5, 13) == MatchStatus.COMPLETED  # BO1 は 1 本で決まる
        assert bo1.winner_id == bo1.team2_id

    @pytest.mark.asyncio
    async def test_2対0で決まった後の3マップ目は断り_保存済みのマップは直せる(self, db):
        org, tour, _owners, teams = await _setup(db)
        bo3, other = (await _round1(db, tour))[:2]
        mp, roster = await _with_players(db, teams)
        svc = MatchService(db, _Cache())

        async def save(m, n, s1, s2):
            await svc.save_game_player_stats(m.id, n, GamePlayerStatsUpdate(
                map_id=str(mp.id), team1_score=s1, team2_score=s2,
                player_stats=_player_rows(roster, (m.team1_id, m.team2_id), 5)), org)
            await db.refresh(m)
            return m.status

        await svc.start_match(bo3.id, org)
        await save(bo3, 1, 13, 7)
        assert await save(bo3, 2, 13, 9) == MatchStatus.COMPLETED  # 2-0 で確定
        with pytest.raises(BusinessRuleError, match="新しいマップは追加できません"):
            await save(bo3, 3, 14, 12)
        assert await save(bo3, 2, 13, 11) == MatchStatus.COMPLETED  # 保存済みのマップは直せる
        games = (await db.execute(select(MatchGame.game_number).where(MatchGame.match_id == bo3.id))).scalars()
        assert sorted(games) == [1, 2]

        await _finish(db, svc, org, other.id)  # マップを入れずに結果だけで確定した試合には、後からマップを足せる
        assert await save(other, 1, 13, 5) == MatchStatus.COMPLETED

    @pytest.mark.asyncio
    async def test_試合開始を押さずに読み取って保存しても_開始して確定まで進む(self, client: AsyncClient, db):
        org, tour, _owners, teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        m.format = BOFormat.BO1
        mp, roster = await _with_players(db, teams)
        assert (m.status, m.lineup_locked_at) == (MatchStatus.SCHEDULED, None)
        # 開始の前の読み取りでも、開始で固定される名簿の選手が候補になる
        candidates = await ScoreboardImportService(db)._load_roster(m)
        assert {c.player_id for c in candidates} == {p.id for t in (m.team1_id, m.team2_id) for p in roster[t]}

        url = f"/api/v1/matches/{m.id}/games/1/player-stats"
        body = {"map_id": str(mp.id), "team1_score": 13, "team2_score": 7, "player_stats": [
            _row(p, t) for t in (m.team1_id, m.team2_id) for p in roster[t]]}
        other = await f.make_user(db, role=UserRole.ORGANIZER)
        assert (await client.post(url, headers=_h(other), json=body)).status_code == 403
        await db.refresh(m)
        assert m.status == MatchStatus.SCHEDULED  # 権限の無い人の保存では開始しない

        res = await client.post(url, headers=_h(org), json=body)
        assert res.status_code == 204, res.text
        await db.refresh(m)
        assert (m.status, m.winner_id) == (MatchStatus.COMPLETED, m.team1_id)
        assert m.started_at is not None and m.lineup_locked_at is not None
        assert len(await _stats(db, m.id)) == 4

    @pytest.mark.asyncio
    async def test_試合開始を押さずにスコアを入れても開始する_対戦チームが未定なら断る(self, client: AsyncClient, db):
        org, tour, _owners, _teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        body = {"team1_score": 13, "team2_score": 7}
        res = await client.post(f"/api/v1/matches/{m.id}/games/1/score", headers=_h(org), json=body)
        assert res.status_code == 204, res.text
        await db.refresh(m)
        assert m.status == MatchStatus.ONGOING and m.lineup_locked_at is not None

        final = (await db.execute(select(Match).where(
            Match.tournament_id == tour.id, Match.round_number == 2))).scalar_one()
        res = await client.post(f"/api/v1/matches/{final.id}/games/1/score", headers=_h(org), json=body)
        assert res.status_code == 400, res.text
        await db.refresh(final)
        assert final.status == MatchStatus.SCHEDULED

    @pytest.mark.asyncio
    async def test_読み取ったスコアは撮った側が左なので_team1_team2_の順に直す(self, db, monkeypatch):
        _org, tour, _owners, teams = await _setup(db)
        m = (await _round1(db, tour))[0]
        _mp, roster = await _with_players(db, teams)
        from app.services import scoreboard_ocr as so

        async def detected(shooter):  # shooter の選手が撮った画面: 左 13 - 右 9、撮った側の行は緑
            rows = [so.ScoreboardRow(name=p.in_game_name, team_hint="green" if t == shooter else "red")
                    for t in (m.team1_id, m.team2_id) for p in roster[t]]
            parsed = so.ScoreboardParseResult(rows=rows, detected_score=(13, 9))
            monkeypatch.setattr(so, "parse_scoreboard", lambda raw: (parsed, None))
            return (await ScoreboardImportService(db).parse(m.id, b"img"))["detected_score"]

        assert await detected(m.team1_id) == [13, 9]
        assert await detected(m.team2_id) == [9, 13]  # team2 側の画面は入れ替える


def _row(player, team_id, kills=1) -> dict:
    return {"player_id": str(player.id), "team_id": str(team_id), "kills": kills}


async def _started(client, db):
    org, tour, _owners, teams = await _setup(db)
    m = (await _round1(db, tour))[0]
    mp, roster = await _with_players(db, teams)
    assert (await client.patch(f"/api/v1/matches/{m.id}/start", headers=_h(org))).status_code == 204
    await db.refresh(m)
    return org, tour, teams, m, mp, roster


class TestStatsOnlyForParticipants:
    @pytest.mark.asyncio
    async def test_出場チームの選手の登録と修正はこれまでどおりできる(self, client: AsyncClient, db):
        org, _tour, _teams, m, mp, roster = await _started(client, db)
        url = f"/api/v1/matches/{m.id}/games/1/player-stats"
        body = lambda kills: {"map_id": str(mp.id), "team1_score": 13, "team2_score": 7, "player_stats": [
            _row(p, t, kills) for t in (m.team1_id, m.team2_id) for p in roster[t]]}
        assert (await client.post(url, headers=_h(org), json=body(5))).status_code == 204
        assert (await client.post(url, headers=_h(org), json=body(7))).status_code == 204  # 修正
        rows = await _stats(db, m.id)
        assert len(rows) == 4 and {r.kills for r in rows} == {7}

    @pytest.mark.asyncio
    async def test_出場していない選手の成績は主催者にも管理者にも書けない(self, client: AsyncClient, db):
        org, _tour, teams, m, mp, roster = await _started(client, db)
        admin = await f.make_user(db, role=UserRole.ADMIN)
        other = next(t for t in teams if t.id not in (m.team1_id, m.team2_id))  # 同じ大会の別の試合のチーム
        elsewhere_tour = await f.make_tournament(db, organizer=org, status=TournamentStatus.ONGOING)
        elsewhere = await f.make_team(db, owner=await f.make_user(db), name="S8 Elsewhere")
        await f.register_team(db, tournament=elsewhere_tour, team=elsewhere)
        stranger = await f.make_player(db, user=await f.make_user(db), in_game_name="S8 stranger")
        await f.add_member(db, team=elsewhere, player=stranger)
        loner = await f.make_player(db, user=await f.make_user(db), in_game_name="S8 loner")
        p1, p2 = roster[m.team1_id][0], roster[m.team2_id][0]
        cases = {
            "同じ大会の別の試合のチームの選手": _row(roster[other.id][0], other.id),
            "別の試合の選手を出場チームの選手として": _row(roster[other.id][0], m.team1_id),
            "別の大会のチームの選手": _row(stranger, m.team2_id),
            "どのチームにも入っていない選手": _row(loner, m.team1_id),
            "相手チームの選手を自分のチームとして": _row(p2, m.team1_id),
            "同じ選手を2回": _row(p1, m.team1_id),
        }
        stats_url = f"/api/v1/matches/{m.id}/games/1/player-stats"
        for user in (org, admin):
            for name, bad in cases.items():
                body = {"map_id": str(mp.id), "team1_score": 13, "team2_score": 7,
                        "player_stats": [_row(p1, m.team1_id), bad]}
                res = await client.post(stats_url, headers=_h(user), json=body)
                assert res.status_code == 400, (name, res.text)
                result = {"winner_id": str(m.team1_id), "game_stats": [{
                    "game_number": 1, "map_id": str(mp.id), "team1_score": 13, "team2_score": 7,
                    "winner_id": str(m.team1_id), "player_stats": [_row(p1, m.team1_id), bad]}]}
                res = await client.post(f"/api/v1/matches/{m.id}/result", headers=_h(user), json=result)
                assert res.status_code == 400, (name, res.text)
        assert await _stats(db, m.id) == []  # 一部だけ保存されることもない
        await db.refresh(m)
        assert m.status == MatchStatus.ONGOING
        assert (await db.execute(select(MatchResult).where(MatchResult.match_id == m.id))).first() is None
        res = await client.get(f"/api/v1/players/{stranger.id}/career")
        assert res.json()["data"]["total_matches"] == 0  # 他人の公開の通算成績は変わらない

    @pytest.mark.asyncio
    async def test_Botの結果確定でも同じ確認を通る(self, client: AsyncClient, db):
        org, _tour, _teams, m, mp, _roster = await _started(client, db)
        loner = await f.make_player(db, user=await f.make_user(db), in_game_name="S8 bot loner")
        data = MatchResultCreate(winner_id=m.team1_id, game_stats=[GameStatsCreate(
            game_number=1, map_id=str(mp.id), team1_score=13, team2_score=7, winner_id=m.team1_id,
            player_stats=[PlayerStatsCreate(player_id=loner.id, team_id=m.team1_id, kills=99)])])
        with pytest.raises(BusinessRuleError):
            await MatchService(db, _Cache()).register_result(m.id, data, org, authorized=True)

    @pytest.mark.asyncio
    async def test_試合の後に抜けた選手は直せて_出場登録に無い選手は入れられない(self, client: AsyncClient, db):
        # RC4: 成績を書けるのは、開始で固定した出場登録とマップごとの実出場の選手（C1）。
        # 所属の期間ではなく出場の記録で決まる。試合の後にチームを抜けても、出場した選手の成績は直せる
        org, tour, _teams, m, mp, roster = await _started(client, db)
        left_after = roster[m.team1_id][0]
        await db.execute(update(TeamMember).where(TeamMember.player_id == left_after.id)
                         .values(left_at=m.started_at + timedelta(hours=1)))
        team1 = next(t for t in _teams if t.id == m.team1_id)
        not_in_lineup = await f.roster_player(db, tournament=tour, team=team1, name="RC4 not in lineup")
        url = f"/api/v1/matches/{m.id}/games/1/player-stats"
        body = lambda rows: {"map_id": str(mp.id), "team1_score": 13, "team2_score": 7, "player_stats": rows}
        res = await client.post(url, headers=_h(org), json=body([_row(left_after, m.team1_id)]))
        assert res.status_code == 204, res.text
        res = await client.post(url, headers=_h(org), json=body([_row(not_in_lineup, m.team1_id)]))
        assert res.status_code == 400, res.text

        # 終わった試合には、終わった後に所属させた選手の成績を足せない（監査 S8-1 の後付けの手口）
        res = await client.post(f"/api/v1/matches/{m.id}/result", headers=_h(org), json={"winner_id": str(m.team1_id)})
        assert res.status_code == 204, res.text
        await db.refresh(m)
        late = await f.make_player(db, user=await f.make_user(db), in_game_name="S8 late")
        member = await f.add_member(db, team=next(t for t in _teams if t.id == m.team1_id), player=late)
        member.joined_at = m.ended_at + timedelta(minutes=5)
        await db.flush()
        res = await client.post(url, headers=_h(org), json=body([_row(late, m.team1_id)]))
        assert res.status_code == 400, res.text
        res = await client.post(url, headers=_h(org), json=body([_row(left_after, m.team1_id)]))
        assert res.status_code == 204, res.text  # 試合の間に所属していた選手の修正はできる
