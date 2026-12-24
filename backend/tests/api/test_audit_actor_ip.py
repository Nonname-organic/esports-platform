"""監査ログの IP アドレスは、管理者の全体監査だけに返す回帰テスト。

チームのログ（管理者と、申請先の大会の主催者が読める）と大会のログ（その大会の主催者が読める）に、
操作した人（他のメンバーや管理者も含む）の IP アドレスまで返していた。
"""
import uuid

import pytest
from httpx import AsyncClient

from app.core.security import issue_tokens
from app.models.enums import UserRole
from app.models.team import Team
from tests import factories as f
from tests.conftest import auth_headers

IP = "203.0.113.7"  # documentation range (RFC 5737)


def _h(user) -> dict:
    return {**auth_headers(issue_tokens(user)[0]), "X-Forwarded-For": IP}


class TestAuditLogActorIp:
    @pytest.mark.asyncio
    async def test_チームの監査ログはIPを返さず管理者の全体監査は返す(self, client: AsyncClient, db):
        owner = await f.make_user(db)
        admin = await f.make_user(db, role=UserRole.ADMIN)
        res = await client.post("/api/v1/teams", headers=_h(owner),
                                json={"name": "Audit Ip", "tag": "AIP", "game": "VALORANT"})
        assert res.status_code == 201, res.text
        team_id = res.json()["data"]["id"]

        org = await f.make_user(db, role=UserRole.ORGANIZER)
        team = await db.get(Team, uuid.UUID(team_id))
        await f.register_team(db, tournament=await f.make_tournament(db, organizer=org), team=team)
        res = await client.get(f"/api/v1/teams/{team_id}/audit", headers=_h(org))
        assert res.status_code == 200, res.text
        log = res.json()["data"]
        assert [it["action"] for it in log] == ["team.created"]
        assert "actor_ip" not in log[0]

        res = await client.get("/api/v1/admin/audit", params={"entity_type": "team"}, headers=_h(admin))
        assert [it["actor_ip"] for it in res.json()["data"] if it["entity_id"] == team_id] == [IP]

    @pytest.mark.asyncio
    async def test_大会の監査ログも主催者にはIPを返さない(self, client: AsyncClient, db):
        org = await f.make_user(db, role=UserRole.ORGANIZER)
        tour = await f.make_tournament(db, organizer=org)
        res = await client.patch(f"/api/v1/tournaments/{tour.id}", headers=_h(org), json={"name": "Audit Ip Cup"})
        assert res.status_code == 200, res.text

        res = await client.get(f"/api/v1/tournaments/{tour.id}/audit", headers=_h(org))
        assert res.status_code == 200, res.text
        log = res.json()["data"]
        assert log and all("actor_ip" not in it for it in log)
