"""マイチームは、チームごとに自分のロール（オーナーだけなら無し）を返す。"""
import pytest
from httpx import AsyncClient

from app.core.security import issue_tokens
from app.models.enums import MemberRole
from tests import factories as f
from tests.conftest import auth_headers


@pytest.mark.asyncio
async def test_マイチームは自分のロールを返す(client: AsyncClient, db):
    me = await f.make_user(db)
    player = await f.make_player(db, user=me)
    owned = await f.make_team(db, owner=me, name="Owned Only")
    other_owner = await f.make_user(db)
    joined = await f.make_team(db, owner=other_owner, name="Joined As Sub")
    await f.add_member(db, team=joined, player=player, role=MemberRole.SUBSTITUTE)
    both = await f.make_team(db, owner=me, name="Owner And Captain")
    await f.add_member(db, team=both, player=player, role=MemberRole.CAPTAIN)

    res = await client.get("/api/v1/teams/mine", headers=auth_headers(issue_tokens(me)[0]))
    assert res.status_code == 200, res.text
    roles = {t["name"]: t["my_role"] for t in res.json()["data"]}
    assert roles == {"Owned Only": None, "Joined As Sub": "substitute", "Owner And Captain": "captain"}
