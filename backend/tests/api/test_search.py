"""グローバル検索の回帰テスト。

全 Provider が 1 つの AsyncSession を asyncio.gather で同時に使っていたため、
セッションが接続を張っている間に重なった選手・大会・試合の Provider が失敗し、
チーム以外はヒットしなかった。
"""
import pytest
from httpx import AsyncClient

from app.models.enums import UserRole
from tests import factories as f


@pytest.mark.asyncio
async def test_種別を省略しても選手名と公開大会名でヒットする(client: AsyncClient, db):
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    player = await f.make_player(db, in_game_name="Zephyrine")
    tour = await f.make_tournament(db, organizer=org, name="Kestrel Invitational")

    for q, bucket, want in (("Zephyrine", "players", player.id),
                            ("Kestrel Invitational", "tournaments", tour.id)):
        # 新しい接続を張るところから検索させる（プールに空き接続があると重なっても通ってしまう）
        await db.commit()
        await db.bind.dispose()
        res = await client.get("/api/v1/search", params={"q": q})
        assert res.status_code == 200, res.text
        assert [h["id"] for h in res.json()["data"][bucket]] == [str(want)]
