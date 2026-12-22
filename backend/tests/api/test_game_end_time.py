"""マップごとの終了時刻。タイムラインはこれを出す（以前はどのマップも試合開始の時刻を出していた）。"""
import pytest
from httpx import AsyncClient

from app.core.security import issue_tokens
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
    map1 = (await games())[1]["ended_at"]
    assert map1 is not None

    assert (await client.post(f"{url}/games/2/score", headers=h, json={"team1_score": 8, "team2_score": 13})).status_code == 204
    g = await games()
    assert g[2]["ended_at"] is not None and g[2]["ended_at"] > map1

    # マップ 1 のスコアを直しても、終了時刻はそのまま
    assert (await client.post(f"{url}/games/1/score", headers=h, json={"team1_score": 13, "team2_score": 11})).status_code == 204
    assert (await games())[1]["ended_at"] == map1
