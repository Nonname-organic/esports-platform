"""チームのログ（GET /teams/{id}/audit）は管理者だけが読める（2026-12-25 の決定）。

主催者のロールは設定（PATCH /auth/me/organizer）で誰でも自分で切り替えられるので、
ロールで通すと、ログインした人なら誰でも他のチームのログを読めてしまっていた（RC5）。
チームが参加申請した大会の主催者にも、チームのオーナーにも見せない。
"""
import pytest
from httpx import AsyncClient

from app.core.security import issue_tokens
from app.models.enums import UserRole
from tests import factories as f
from tests.conftest import auth_headers

API = "/api/v1"


def _h(user) -> dict:
    return auth_headers(issue_tokens(user)[0])


async def _status(client: AsyncClient, team, user) -> int:
    return (await client.get(f"{API}/teams/{team.id}/audit", headers=_h(user))).status_code


@pytest.mark.asyncio
async def test_主催者に切り替えただけの人は関係の無いチームのログを読めない(client: AsyncClient, db):
    owner = await f.make_user(db)
    team = await f.make_team(db, owner=owner, name="ROSE")

    outsider = await f.make_user(db)
    res = await client.patch(f"{API}/auth/me/organizer", headers=_h(outsider), json={"enabled": True})
    assert res.status_code == 200, res.text
    assert res.json()["role"] == "organizer"

    assert await _status(client, team, outsider) == 403


@pytest.mark.asyncio
async def test_申請先の大会の主催者もオーナーも読めず_管理者だけが読める(client: AsyncClient, db):
    owner = await f.make_user(db)
    team = await f.make_team(db, owner=owner, name="LILY")
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    await f.register_team(db, tournament=await f.make_tournament(db, organizer=org), team=team)

    assert await _status(client, team, org) == 403
    assert await _status(client, team, owner) == 403

    admin = await f.make_user(db, role=UserRole.ADMIN)
    assert await _status(client, team, admin) == 200
