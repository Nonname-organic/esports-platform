"""034 参加者の情報: 読み方、大会ごとの質問と回答、ランクの範囲とポイント、運営用の一覧と CSV。

- 質問の設定は主催者と info のスタッフだけ。回答がある質問は形式・対象・答える人を変えられない
- 申請と本人の回答では、必須の質問と読み方（必須のとき）を確かめる（名簿は載せた時点で参加。承認は無い）
- 参加者の操作ではランクの範囲とチームの上限を超えられない。外した選手は数えない。運営の修正は通す
- 一覧は registrations と lineups のスタッフまで。運営の欄は参加者に見えない。クエリの回数はチーム数で増えない
- CSV は BOM 付き、式になる値の無効化、絞り込み、監査の記録
"""
import csv
import io

import pytest
from httpx import AsyncClient
from sqlalchemy import event

from app.core.security import issue_tokens
from app.models.enums import GameType, MemberRole, RegistrationStatus, UserRole
from app.models.tournament_staff import TournamentStaff
from tests import factories as f

API = "/api/v1"
AGREE, MEMO, RANK, CLIP, CHECKED = "q_00000001", "q_00000002", "q_00000003", "q_00000004", "q_00000005"


def _h(user) -> dict:
    return {"Authorization": f"Bearer {issue_tokens(user)[0]}"}


def _q(qid, scope, kind, label, *, by="participant", required=False, choices=(), visibility="staff") -> dict:
    return {"id": qid, "scope": scope, "answered_by": by, "kind": kind, "label": label, "help": "",
            "required": required, "choices": list(choices), "visibility": visibility}


def _form(*, cap=None, points=None, reading=False) -> dict:
    return {"require_reading": reading, "questions": [
        _q(AGREE, "team", "agree", "同意", required=True),
        _q(MEMO, "team", "long_text", "運営メモ", by="staff"),
        _q(RANK, "member", "rank", "最高ランク", required=True),
        _q(CLIP, "member", "url", "配信先", visibility="public"),
        _q(CHECKED, "member", "agree", "ランク確認済み", by="staff"),
    ], "rank_points": {"question_id": RANK, "points": points or {}, "team_cap": cap}}


POINTS = {"Diamond 1": 6, "Diamond 2": 6, "Diamond 3": 7, "Ascendant 1": 8, "Ascendant 2": 8, "Ascendant 3": 9,
          "Immortal 1": 10, "Immortal 2": 10, "Immortal 3": 11}
RANGE = {"min_rank": "ダイヤモンド1", "max_rank": "イモータル3", "rank_type": "peak"}


async def _setup(db, **kw):
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    t = await f.make_tournament(db, organizer=org, **kw)
    return org, t


async def _staff(db, t, perms):
    user = await f.make_user(db)
    db.add(TournamentStaff(tournament_id=t.id, user_id=user.id, status="accepted", permissions=list(perms)))
    await db.flush()
    return user


async def _team(db, t, *, status=RegistrationStatus.PENDING, answers=None, name=None):
    owner = await f.make_user(db)
    team = await f.make_team(db, owner=owner, name=name)
    reg = await f.register_team(db, tournament=t, team=team, status=status)
    if answers is not None:
        reg.answers = answers
        await db.flush()
    return owner, team, reg


async def _rostered(db, t, team, *, answers=None, status="accepted", name=None):
    """名簿に載った選手（ログインできるユーザー付き）。"""
    user = await f.make_user(db)
    player = await f.make_player(db, user=user, in_game_name=name or f"P-{user.username[-5:]}",
                                 riot_gamename="Ace", riot_tagline="JP1")
    await f.add_member(db, team=team, player=player)
    entry = await f.add_roster(db, tournament=t, team=team, player=player, status=status)
    if answers is not None:
        entry.answers = answers
        await db.flush()
    return user, player, entry


async def _answer(client, entry, user, **body):
    return await client.put(f"{API}/roster-entries/{entry.id}/answers", json=body, headers=_h(user))


# ── 質問の設定 ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_作成で種類のひな形が入り_運営の欄は参加者に返さない(client: AsyncClient, db):
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    res = await client.post(f"{API}/tournaments", json={
        "name": "Streamer Cup", "game": "VALORANT", "format": "single_elimination", "style": "streamer",
        "rank_restriction": {"min_rank": "ダイヤモンド1", "max_rank": "イモータル3", "rank_type": "current"}},
        headers=_h(org))
    assert res.status_code == 201 and res.json()["data"]["style"] == "streamer"
    assert res.json()["data"]["rank_restriction"]["min_rank"] == "ダイヤモンド1"  # 作成で入れたランク制限が残る
    tid = res.json()["data"]["id"]
    full = (await client.get(f"{API}/tournaments/{tid}/entry-form", headers=_h(org))).json()["data"]
    labels = [q["label"] for q in full["questions"]]
    assert labels == ["ルールと確認事項に同意する", "運営メモ", "最高ランク", "区分", "配信先", "ランク確認済み"]
    assert full["require_reading"] is True and full["can_edit"] is True
    assert full["rank_points"]["question_id"] == full["questions"][2]["id"]
    public = (await client.get(f"{API}/tournaments/{tid}/entry-form")).json()["data"]
    assert [q["label"] for q in public["questions"]] == ["ルールと確認事項に同意する", "最高ランク", "区分", "配信先"]
    assert public["can_edit"] is False

    res = await client.post(f"{API}/tournaments", json={
        "name": "Open Cup", "game": "VALORANT", "format": "single_elimination", "style": "competitive"},
        headers=_h(org))
    form = (await client.get(f"{API}/tournaments/{res.json()['data']['id']}/entry-form",
                             headers=_h(org))).json()["data"]
    assert form["style"] == "competitive" and "代表の Discord ユーザー名" in [q["label"] for q in form["questions"]]

    # 種類を指定しない API の呼び出しは、今までどおり質問の無い大会になる
    res = await client.post(f"{API}/tournaments", json={
        "name": "Api Cup", "game": "VALORANT", "format": "single_elimination"}, headers=_h(org))
    form = (await client.get(f"{API}/tournaments/{res.json()['data']['id']}/entry-form",
                             headers=_h(org))).json()["data"]
    assert (form["style"], form["questions"], form["require_reading"]) == ("competitive", [], False)


@pytest.mark.asyncio
async def test_作成でポイント制を選ぶと_ランクの質問に点数と上限が付く(client: AsyncClient, db):
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    ja = {"ダイヤモンド1": 6, "ダイヤモンド2": 6, "ダイヤモンド3": 7, "アセンダント1": 8, "アセンダント2": 8,
          "アセンダント3": 9, "イモータル1": 10, "イモータル2": 10, "イモータル3": 11}  # 作成画面は日本語の表記で送る
    body = {"name": "Points Cup", "game": "VALORANT", "format": "single_elimination", "style": "competitive",
            "rank_restriction": RANGE, "rank_points": {"points": ja, "team_cap": 40}}

    async def form_of(res):
        assert res.status_code == 201, res.text
        return (await client.get(f"{API}/tournaments/{res.json()['data']['id']}/entry-form",
                                 headers=_h(org))).json()["data"]

    # 競技向けにはランクの質問が無いので、ランクと「ランク確認済み」を足して点数を付ける
    form = await form_of(await client.post(f"{API}/tournaments", json=body, headers=_h(org)))
    rank = next(q for q in form["questions"] if q["kind"] == "rank")
    assert (rank["label"], rank["scope"], rank["required"]) == ("最高ランク", "member", True)
    assert "ランク確認済み" in [q["label"] for q in form["questions"]]
    assert form["rank_points"] == {"question_id": rank["id"], "points": POINTS, "team_cap": 40}

    # ストリーマー向けはひな形のランクの質問に付ける（2 つ目は足さない）
    form = await form_of(await client.post(f"{API}/tournaments", json={**body, "name": "Points Cup 2", "style": "streamer"},
                                           headers=_h(org)))
    assert [q["kind"] for q in form["questions"]].count("rank") == 1
    assert form["rank_points"]["points"] == POINTS and form["rank_points"]["team_cap"] == 40

    # 範囲の中で点数の無いランクがあれば作らない
    res = await client.post(f"{API}/tournaments", json={**body, "name": "Points Cup 3",
                                                        "rank_points": {"points": {"ダイヤモンド1": 6}, "team_cap": 40}},
                            headers=_h(org))
    assert res.status_code == 422 and "点数がありません" in res.text


@pytest.mark.asyncio
async def test_質問の設定は主催者とinfoのスタッフだけ(client: AsyncClient, db):
    org, t = await _setup(db)
    body = {"require_reading": False, "questions": [_q(None, "team", "text", "代表の Discord")]}
    for perms in (["registrations", "lineups", "bracket", "status", "matches"],):
        assert (await client.put(f"{API}/tournaments/{t.id}/entry-form", json=body,
                                 headers=_h(await _staff(db, t, perms)))).status_code == 403
    res = await client.put(f"{API}/tournaments/{t.id}/entry-form", json=body,
                           headers=_h(await _staff(db, t, ["info"])))
    assert res.status_code == 200
    qid = res.json()["data"]["questions"][0]["id"]
    assert qid.startswith("q_") and len(qid) == 10  # ID はサーバーが振る
    res = await client.put(f"{API}/tournaments/{t.id}/entry-form", json={**body, "style": "streamer"},
                           headers=_h(org))
    assert res.status_code == 200 and res.json()["data"]["style"] == "streamer"
    audit = (await client.get(f"{API}/tournaments/{t.id}/audit", headers=_h(org))).json()["data"]
    assert "tournament.entry_form.updated" in {a["action"] for a in audit}


@pytest.mark.asyncio
@pytest.mark.parametrize("question,detail", [
    (_q(None, "team", "choice", "区分"), "選択肢を入れて"),
    (_q(None, "team", "rank", "ランク"), "ランクの質問"),
    (_q(None, "team", "text", "x" * 101), None),
    (_q(None, "team", "choice", "区分", choices=["a", "a"]), None),
    (_q("q_xyz", "team", "text", "ID"), None),
])
async def test_質問の形を確かめる(client: AsyncClient, db, question, detail):
    org, t = await _setup(db)
    res = await client.put(f"{API}/tournaments/{t.id}/entry-form", json={"questions": [question]}, headers=_h(org))
    assert res.status_code == 422
    if detail:
        assert detail in res.json()["detail"]


@pytest.mark.asyncio
async def test_質問の数とランクのポイントの上限(client: AsyncClient, db):
    org, t = await _setup(db, rank_restriction=RANGE)
    many = [_q(None, "team", "text", f"質問{i}") for i in range(31)]
    assert (await client.put(f"{API}/tournaments/{t.id}/entry-form", json={"questions": many},
                             headers=_h(org))).status_code == 422
    form = _form(points={"Diamond 1": 6})  # 範囲の中の Diamond 2 以降が無い
    res = await client.put(f"{API}/tournaments/{t.id}/entry-form", json=form, headers=_h(org))
    assert res.status_code == 422 and "Diamond 2" in res.json()["detail"]
    form = _form(points={**POINTS, "Mythic": 1})
    assert (await client.put(f"{API}/tournaments/{t.id}/entry-form", json=form, headers=_h(org))).status_code == 422
    assert (await client.put(f"{API}/tournaments/{t.id}/entry-form", json=_form(points=POINTS, cap=30),
                             headers=_h(org))).status_code == 200

    _o, t2 = await _setup(db, game=GameType.APEX)
    res = await client.put(f"{API}/tournaments/{t2.id}/entry-form", json=_form(), headers=_h(_o))
    assert res.status_code == 422  # ランクの一覧があるのは VALORANT だけ


@pytest.mark.asyncio
async def test_回答がある質問は形式を変えられない(client: AsyncClient, db):
    org, t = await _setup(db, entry_form=_form())
    await _team(db, t, answers={AGREE: True})
    form = _form()
    form["questions"][0]["kind"] = "text"
    res = await client.put(f"{API}/tournaments/{t.id}/entry-form", json=form, headers=_h(org))
    assert res.status_code == 400 and "回答があるため" in res.json()["detail"]

    choice = _q("q_0000000a", "team", "choice", "区分", choices=["A", "B"])
    t.entry_form = {**_form(), "questions": [*_form()["questions"], choice]}
    await db.flush()
    await _team(db, t, answers={AGREE: True, "q_0000000a": "B"})
    form = {**_form(), "questions": [*_form()["questions"], {**choice, "choices": ["A", "C"]}]}
    res = await client.put(f"{API}/tournaments/{t.id}/entry-form", json=form, headers=_h(org))
    assert res.status_code == 400 and "足すことだけ" in res.json()["detail"]
    form = {**_form(), "questions": [*_form()["questions"], {**choice, "label": "区分（改）", "choices": ["A", "B", "C"]}]}
    assert (await client.put(f"{API}/tournaments/{t.id}/entry-form", json=form, headers=_h(org))).status_code == 200

    # 消した質問の ID を使い回すと、古い回答が新しい質問の回答に見えてしまう
    assert (await client.put(f"{API}/tournaments/{t.id}/entry-form", json=_form(), headers=_h(org))).status_code == 200
    again = {**_form(), "questions": [*_form()["questions"], _q("q_0000000a", "team", "number", "人数")]}
    res = await client.put(f"{API}/tournaments/{t.id}/entry-form", json=again, headers=_h(org))
    assert res.status_code == 422 and "消した質問" in res.json()["detail"]


@pytest.mark.asyncio
async def test_旧方式の大会では選手への質問を使えない(client: AsyncClient, db):
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    t = await f.make_legacy_tournament(db, organizer=org)
    res = await client.put(f"{API}/tournaments/{t.id}/entry-form", json=_form(), headers=_h(org))
    assert res.status_code == 400 and "名簿の方式" in res.json()["detail"]
    team_only = {"questions": [_q(None, "team", "text", "代表の Discord")]}
    assert (await client.put(f"{API}/tournaments/{t.id}/entry-form", json=team_only,
                             headers=_h(org))).status_code == 200


# ── 申請と承諾 ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_申請では必須の質問と読み方を確かめ_読み方はチームに残る(client: AsyncClient, db):
    _org, t = await _setup(db, entry_form=_form(reading=True))
    owner = await f.make_user(db)
    team = await f.make_team(db, owner=owner)
    url = f"{API}/tournaments/{t.id}/register"
    res = await client.post(url, json={"team_id": str(team.id), "team_name_reading": "てすと"}, headers=_h(owner))
    assert res.status_code == 400 and "同意" in res.json()["detail"]
    res = await client.post(url, json={"team_id": str(team.id), "answers": {AGREE: True}}, headers=_h(owner))
    assert res.status_code == 400 and "読み方" in res.json()["detail"]
    res = await client.post(url, json={"team_id": str(team.id), "answers": {AGREE: True, MEMO: "x"},
                                       "team_name_reading": "てすと"}, headers=_h(owner))
    assert res.status_code == 403  # 運営の欄は参加者が書けない
    res = await client.post(url, json={"team_id": str(team.id), "answers": {AGREE: True},
                                       "team_name_reading": " てすと "}, headers=_h(owner))
    assert res.status_code == 201
    await db.refresh(team)
    assert team.name_reading == "てすと"
    mine = (await client.get(f"{API}/tournaments/{t.id}/my-registration", headers=_h(owner))).json()["data"]
    assert mine["answers"] == {AGREE: True} and mine["missing"] == [] and mine["can_edit_answers"] is True


@pytest.mark.asyncio
async def test_本人の回答では読み方も受け取り_読み方はプロフィールに残る(client: AsyncClient, db):
    _org, t = await _setup(db, entry_form=_form(reading=True))
    _owner, team, _reg = await _team(db, t, answers={AGREE: True})
    user, player, entry = await _rostered(db, t, team)
    mine = (await client.get(f"{API}/me/roster-invitations", headers=_h(user))).json()["data"][0]
    assert mine["missing"] == ["最高ランク"]  # 載った時点で未回答が分かる
    res = await _answer(client, entry, user, answers={RANK: "Gold 1"})
    assert res.status_code == 400 and "読み方" in res.json()["detail"]
    res = await _answer(client, entry, user, name_reading="えーす", answers={CLIP: "https://twitch.tv/a"})
    assert res.status_code == 400 and "最高ランク" in res.json()["detail"]
    res = await _answer(client, entry, user, name_reading="えーす", answers={RANK: "Gold 1", CHECKED: True})
    assert res.status_code == 403
    res = await _answer(client, entry, user, name_reading="えーす",
                        answers={RANK: "Gold 1", CLIP: "javascript:alert(1)"})
    assert res.status_code == 422
    res = await _answer(client, entry, user, name_reading="えーす", answers={RANK: "Gold 1", CLIP: "https://twitch.tv/a"})
    assert res.status_code == 200 and res.json()["data"]["missing"] == []
    await db.refresh(player)
    await db.refresh(entry)
    assert player.name_reading == "えーす" and entry.answers == {RANK: "Gold 1", CLIP: "https://twitch.tv/a"}
    mine = (await client.get(f"{API}/me/roster-invitations", headers=_h(user))).json()["data"][0]
    assert [q["label"] for q in mine["form"]["questions"]] == ["最高ランク", "配信先"]  # 運営の欄は出ない
    assert mine["answers"] == {RANK: "Gold 1", CLIP: "https://twitch.tv/a"}


# ── ランクの範囲とポイント ────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_ランクの範囲の外と上限を超える回答を断る(client: AsyncClient, db):
    _org, t = await _setup(db, entry_form=_form(points=POINTS, cap=20), rank_restriction=RANGE)
    _owner, team, _reg = await _team(db, t, answers={AGREE: True})
    u1, _p1, e1 = await _rostered(db, t, team)
    res = await _answer(client, e1, u1, answers={RANK: "Gold 3"})
    assert res.status_code == 400 and "Diamond 1 〜 Immortal 3" in res.json()["detail"]
    assert (await _answer(client, e1, u1, answers={RANK: "Immortal 1"})).status_code == 200  # 10 点
    await _rostered(db, t, team, status="removed", answers={RANK: "Immortal 3"})  # 外した選手（11 点）は数えない
    u2, _p2, e2 = await _rostered(db, t, team)
    res = await _answer(client, e2, u2, answers={RANK: "Immortal 3"})
    assert res.status_code == 400 and "合計は 10 点" in res.json()["detail"] and "上限の 20 点" in res.json()["detail"]
    assert (await _answer(client, e2, u2, answers={RANK: "Ascendant 1"})).status_code == 200  # 18 点

    # 回答を変えるときも同じ（上限ちょうどは通る）
    res = await client.put(f"{API}/roster-entries/{e2.id}/answers", json={"answers": {RANK: "Immortal 3"}},
                           headers=_h(u2))
    assert res.status_code == 400 and "上限の 20 点" in res.json()["detail"]
    res = await client.put(f"{API}/roster-entries/{e2.id}/answers", json={"answers": {RANK: "Immortal 2"}},
                           headers=_h(u2))
    assert res.status_code == 200 and res.json()["data"]["points"] == 10
    res = await client.put(f"{API}/roster-entries/{e2.id}/answers", json={"answers": {RANK: "Diamond 1"}},
                           headers=_h(u2))
    assert res.status_code == 200 and res.json()["data"]["points"] == 6


@pytest.mark.asyncio
async def test_運営の修正は上限を超えても通り_一覧で印が付く(client: AsyncClient, db):
    org, t = await _setup(db, entry_form=_form(points=POINTS, cap=12), rank_restriction=RANGE)
    _owner, team, _reg = await _team(db, t, answers={AGREE: True})
    _u1, _p1, e1 = await _rostered(db, t, team, status="accepted", answers={RANK: "Diamond 1"})
    u2, _p2, e2 = await _rostered(db, t, team, status="accepted", answers={RANK: "Diamond 1"})
    reg_staff = await _staff(db, t, ["registrations"])
    res = await client.put(f"{API}/roster-entries/{e2.id}/answers",
                           json={"answers": {RANK: "Immortal 3", CHECKED: True}}, headers=_h(reg_staff))
    assert res.status_code == 200 and res.json()["data"]["points"] == 11
    lineups = await _staff(db, t, ["lineups"])
    assert (await client.put(f"{API}/roster-entries/{e1.id}/answers", json={"answers": {RANK: "Diamond 2"}},
                             headers=_h(lineups))).status_code == 403  # 見るだけ
    data = (await client.get(f"{API}/tournaments/{t.id}/participants", headers=_h(lineups))).json()["data"]
    row = data["teams"][0]
    assert (row["points"], row["cap"], row["over_cap"]) == (17, 12, True)
    assert data["can_edit"] is False and data["can_export"] is False
    audit = (await client.get(f"{API}/tournaments/{t.id}/audit", headers=_h(org))).json()["data"]
    changed = next(a for a in audit if a["action"] == "tournament.answers.updated")
    assert changed["after"] == {"最高ランク": "Immortal 3", "ランク確認済み": True}
    # 本人は運営の欄を書けず、名簿の固定の後は直せない
    assert (await client.put(f"{API}/roster-entries/{e2.id}/answers", json={"answers": {CHECKED: False}},
                             headers=_h(u2))).status_code == 403
    t.roster_locked_at = t.created_at
    await db.flush()
    assert (await client.put(f"{API}/roster-entries/{e2.id}/answers", json={"answers": {CLIP: "https://x.tv"}},
                             headers=_h(u2))).status_code == 409


@pytest.mark.asyncio
async def test_チームの回答は代表が固定まで_運営はいつでも直せる(client: AsyncClient, db):
    _org, t = await _setup(db, entry_form=_form())
    owner, _team_, reg = await _team(db, t, answers={AGREE: True})
    url = f"{API}/tournaments/{t.id}/registrations/{reg.id}/answers"
    assert (await client.put(url, json={"answers": {AGREE: False}}, headers=_h(owner))).status_code == 400  # 必須を消す
    assert (await client.put(url, json={"answers": {MEMO: "x"}}, headers=_h(owner))).status_code == 403
    assert (await client.put(url, json={"answers": {AGREE: True}},
                             headers=_h(await f.make_user(db)))).status_code == 403
    t.roster_locked_at = t.created_at
    await db.flush()
    assert (await client.put(url, json={"answers": {AGREE: True}}, headers=_h(owner))).status_code == 409
    res = await client.put(url, json={"answers": {MEMO: "支払い済み"}}, headers=_h(await _staff(db, t, ["registrations"])))
    assert res.status_code == 200 and res.json()["data"]["answers"] == {AGREE: True, MEMO: "支払い済み"}
    mine = (await client.get(f"{API}/tournaments/{t.id}/my-registration", headers=_h(owner))).json()["data"]
    assert mine["answers"] == {AGREE: True} and mine["can_edit_answers"] is False  # 運営メモは見えない


# ── 一覧と CSV ────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_一覧はregistrationsとlineupsだけが見られる(client: AsyncClient, db):
    _org, t = await _setup(db, entry_form=_form())
    owner, _team_, _reg = await _team(db, t, answers={AGREE: True})
    url = f"{API}/tournaments/{t.id}/participants"
    for perms in (["registrations"], ["lineups"]):
        assert (await client.get(url, headers=_h(await _staff(db, t, perms)))).status_code == 200
    for perms in (["bracket", "status", "info", "matches"],):
        assert (await client.get(url, headers=_h(await _staff(db, t, perms)))).status_code == 403
    assert (await client.get(url, headers=_h(owner))).status_code == 403
    assert (await client.get(f"{url}.csv", headers=_h(await _staff(db, t, ["lineups"])))).status_code == 403


async def _full_team(db, t, i):
    _owner, team, _reg = await _team(db, t, answers={AGREE: True}, name=f"Team {i} {t.id.hex[:4]}")
    await _rostered(db, t, team, status="accepted", answers={RANK: "Diamond 1"})
    await _rostered(db, t, team)
    coach = await f.make_player(db, user=await f.make_user(db), in_game_name=f"Coach{i}")
    await f.add_member(db, team=team, player=coach, role=MemberRole.COACH)


@pytest.mark.asyncio
async def test_一覧のクエリの回数はチーム数で増えない(client: AsyncClient, db):
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    small = await f.make_tournament(db, organizer=org, entry_form=_form(points=POINTS, cap=30))
    large = await f.make_tournament(db, organizer=org, entry_form=_form(points=POINTS, cap=30))
    await _full_team(db, small, 0)
    for i in range(4):
        await _full_team(db, large, i)

    counts = []
    for t in (small, large):
        seen = []
        listener = lambda *a, **k: seen.append(1)  # noqa: E731
        event.listen(db.bind.sync_engine, "before_cursor_execute", listener)
        try:
            res = await client.get(f"{API}/tournaments/{t.id}/participants", headers=_h(org))
        finally:
            event.remove(db.bind.sync_engine, "before_cursor_execute", listener)
        assert res.status_code == 200
        counts.append(len(seen))
    data = res.json()["data"]
    assert len(data["teams"]) == 4
    team = data["teams"][0]
    assert [(p["status"], p["missing"]) for p in team["players"]] == [("accepted", []), ("accepted", ["最高ランク"])]
    assert team["staff_members"][0]["role"] == "coach" and team["representative"]["username"]
    assert team["players"][0]["tracker_url"].startswith("https://tracker.gg/")
    assert counts[0] == counts[1], counts


@pytest.mark.asyncio
async def test_CSVはBOM付きで式を無効にし_絞り込みと監査を残す(client: AsyncClient, db):
    org, t = await _setup(db, entry_form=_form())
    _o1, team1, _r1 = await _team(db, t, status=RegistrationStatus.APPROVED, name="Alpha",
                                  answers={AGREE: True, MEMO: "=HYPERLINK(\"http://x\")"})
    await _rostered(db, t, team1, status="accepted", answers={RANK: "Gold 1", CLIP: "https://twitch.tv/a"},
                   name="@ace")
    await _team(db, t, status=RegistrationStatus.PENDING, name="Bravo", answers={})
    res = await client.get(f"{API}/tournaments/{t.id}/participants.csv?status=approved", headers=_h(org))
    assert res.status_code == 200 and res.headers["content-type"].startswith("text/csv")
    assert res.content.startswith(b"\xef\xbb\xbf") and res.headers["cache-control"] == "no-store"
    rows = list(csv.reader(io.StringIO(res.content.decode("utf-8-sig"))))
    head, body = rows[0], rows[1:]
    assert len(body) == 1 and body[0][head.index("チーム名")] == "Alpha"  # 審査中の Bravo は絞り込みで落ちる
    assert body[0][head.index("運営メモ")] == "'=HYPERLINK(\"http://x\")"
    assert body[0][head.index("選手名")] == "'@ace" and body[0][head.index("同意")] == "はい"
    assert body[0][head.index("配信先")] == "https://twitch.tv/a" and body[0][head.index("状態")] == "承認"

    res = await client.get(f"{API}/tournaments/{t.id}/participants.csv?unanswered=true", headers=_h(org))
    rows = list(csv.reader(io.StringIO(res.content.decode("utf-8-sig"))))
    assert [r[rows[0].index("チーム名")] for r in rows[1:]] == ["Bravo"]  # 同意が未回答
    audit = (await client.get(f"{API}/tournaments/{t.id}/audit", headers=_h(org))).json()["data"]
    exported = [a for a in audit if a["action"] == "tournament.participants.exported"]
    assert len(exported) == 2 and {e["after"]["rows"] for e in exported} == {1}


# ── 読み方 ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_チームと選手の読み方は編集で入れて空で消せる(client: AsyncClient, db):
    owner = await f.make_user(db)
    team = await f.make_team(db, owner=owner)
    res = await client.patch(f"{API}/teams/{team.id}", json={"name_reading": "あるふぁ"}, headers=_h(owner))
    assert res.status_code == 200 and res.json()["data"]["name_reading"] == "あるふぁ"
    res = await client.patch(f"{API}/teams/{team.id}", json={"name_reading": ""}, headers=_h(owner))
    assert res.status_code == 200 and res.json()["data"]["name_reading"] is None
    player = await f.make_player(db, user=owner)
    res = await client.patch(f"{API}/players/{player.id}", json={"name_reading": "てすたー"}, headers=_h(owner))
    assert res.status_code == 200 and res.json()["data"]["name_reading"] == "てすたー"
    public = (await client.get(f"{API}/players/{player.id}")).json()["data"]
    assert public["name_reading"] == "てすたー"  # 名前と同じく公開
