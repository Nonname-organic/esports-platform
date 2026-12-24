"""マップごとの終了時刻。タイムラインはこれを出す（以前はどのマップも試合開始の時刻を出していた）。"""
from datetime import timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.security import issue_tokens
from app.models.match import MatchGame
from tests.api.test_access_control import _ongoing_match
from tests.conftest import auth_headers


@pytest.mark.asyncio
async def test_マップの勝敗が決まった時刻を残し_後の訂正では動かさない(client: AsyncClient, db):
    owner, _, match = await _ongoing_match(db)
    h = auth_headers(issue_tokens(owner)[0])
    url = f"/api/v1/matches/{match.id}"

    async def games() -> dict:
        res = await client.get(url, headers=h)
        assert res.status_code == 200, res.text
        return {g["game_number"]: g for g in res.json()["data"]["games"]}

    # 途中のスコア（同点）では勝敗が決まっていないので、時刻は入らない
    assert (await client.post(f"{url}/games/1/score", headers=h, json={"team1_score": 6, "team2_score": 6})).status_code == 204
    assert (await games())[1]["ended_at"] is None

    assert (await client.post(f"{url}/games/1/score", headers=h, json={"team1_score": 13, "team2_score": 9})).status_code == 204
    assert (await games())[1]["ended_at"] is not None

    # マップ 2 を遊んでいる 30 分が過ぎたことにする
    game1 = (await db.execute(select(MatchGame).where(
        MatchGame.match_id == match.id, MatchGame.game_number == 1))).scalar_one()
    game1.ended_at -= timedelta(minutes=30)
    await db.flush()

    assert (await client.post(f"{url}/games/2/score", headers=h, json={"team1_score": 8, "team2_score": 13})).status_code == 204
    g = await games()
    map1 = g[1]["ended_at"]
    assert map1 is not None and g[2]["ended_at"] is not None and g[2]["ended_at"] > map1

    # マップ 1 のスコアを直しても、終了時刻はそのまま
    assert (await client.post(f"{url}/games/1/score", headers=h, json={"team1_score": 13, "team2_score": 11})).status_code == 204
    assert (await games())[1]["ended_at"] == map1


@pytest.mark.asyncio
async def test_まとめて入力したマップには時刻を出さない(client: AsyncClient, db):
    """試合のあとに続けて入力すると保存した時刻が並ぶだけなので、どのマップにも時刻を出さない。"""
    owner, _, match = await _ongoing_match(db)
    h = auth_headers(issue_tokens(owner)[0])
    url = f"/api/v1/matches/{match.id}"
    for n, (a, b) in enumerate([(13, 9), (8, 13)], start=1):
        assert (await client.post(f"{url}/games/{n}/score", headers=h, json={"team1_score": a, "team2_score": b})).status_code == 204
    res = await client.get(url, headers=h)
    assert [g["ended_at"] for g in res.json()["data"]["games"]] == [None, None]

