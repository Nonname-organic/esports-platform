"""大会スタッフ: ユーザー名で招待 → 本人が承諾。権限は操作の種類ごとで、効くのは参加中の間だけ。

- 6 種類それぞれ、任されていれば通り、任されていなければ 403
- 大会の削除・スタッフの管理・名簿方式・監査ログは主催者と管理者だけ
- 大会の編集は、デザインだけ（bracket）・デザイン以外（info）・状態（status）に分かれる
"""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.security import issue_tokens
from app.models.enums import BOFormat, MatchStatus, RegistrationStatus, TournamentStatus, UserRole
from app.models.match import Match
from app.models.tournament import Notification
from app.models.tournament_staff import STAFF_PERMISSIONS, TournamentStaff
from tests import factories as f

API = "/api/v1"


def _h(user) -> dict:
    return {"Authorization": f"Bearer {issue_tokens(user)[0]}"}


async def _setup(db, **kw):
    org = await f.make_user(db, role=UserRole.ORGANIZER)
    t = await f.make_tournament(db, organizer=org, rules={"note": "keep", "bracket_theme": {"title": "Old"}}, **kw)
    return org, t


async def _staff(db, t, perms, *, status="accepted", role=UserRole.PLAYER):
    user = await f.make_user(db, role=role)
    db.add(TournamentStaff(tournament_id=t.id, user_id=user.id, status=status, permissions=list(perms)))
    await db.flush()
    return user


async def _match(db, t):
    teams = [await f.make_team(db, owner=await f.make_user(db)) for _ in range(2)]
    m = Match(tournament_id=t.id, team1_id=teams[0].id, team2_id=teams[1].id, format=BOFormat.BO1,
              status=MatchStatus.SCHEDULED, round_number=1, match_number=1)
    db.add(m)
    reg = await f.register_team(db, tournament=t, team=teams[0], status=RegistrationStatus.PENDING)
    await db.flush()
    return m, reg


async def _op(client, kind, t, m, reg, headers):
    if kind == "status":
        return await client.patch(f"{API}/tournaments/{t.id}/status", json={"status": "registration_closed"},
                                  headers=headers)
    if kind == "registrations":
        return await client.patch(f"{API}/tournaments/{t.id}/registrations/{reg.id}?status=approved", headers=headers)
    if kind == "bracket":
        return await client.post(f"{API}/tournaments/{t.id}/bracket", headers=headers)
    if kind == "info":
        return await client.put(f"{API}/tournaments/{t.id}/rules", json={"sections": []}, headers=headers)
    if kind == "matches":
        return await client.patch(f"{API}/matches/{m.id}/stream", json={"stream_url": "https://www.twitch.tv/x"},
                                  headers=headers)
    assert kind == "lineups"
    return await client.get(f"{API}/matches/{m.id}/substitutions", headers=headers)


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", STAFF_PERMISSIONS)
async def test_任された種類の操作だけができる(client: AsyncClient, db, kind):
    _org, t = await _setup(db)
    m, reg = await _match(db, t)
    allowed = await _staff(db, t, [kind])
    others = await _staff(db, t, [p for p in STAFF_PERMISSIONS if p != kind])
    invited = await _staff(db, t, STAFF_PERMISSIONS, status="invited")
    left = await _staff(db, t, STAFF_PERMISSIONS, status="left")

    assert (await _op(client, kind, t, m, reg, _h(others))).status_code == 403
    assert (await _op(client, kind, t, m, reg, _h(invited))).status_code == 403  # 招待中は何もできない
    assert (await _op(client, kind, t, m, reg, _h(left))).status_code == 403
    res = await _op(client, kind, t, m, reg, _h(allowed))
    assert res.status_code != 403, res.text


@pytest.mark.asyncio
async def test_主催者だけの操作はスタッフには開かない(client: AsyncClient, db):
    _org, t = await _setup(db)
    # 主催者ロールを持つスタッフでも、ほかの人の大会の削除・監査ログ・スタッフの管理はできない
    s = await _staff(db, t, STAFF_PERMISSIONS, role=UserRole.ORGANIZER)
    other = await f.make_user(db)
    assert (await client.delete(f"{API}/tournaments/{t.id}", headers=_h(s))).status_code == 403
    assert (await client.get(f"{API}/tournaments/{t.id}/audit", headers=_h(s))).status_code == 403
    assert (await client.post(f"{API}/tournaments/{t.id}/roster-mode", headers=_h(s))).status_code == 403
    res = await client.post(f"{API}/tournaments/{t.id}/staff", json={"username": other.username}, headers=_h(s))
    assert res.status_code == 403
    row = await db.scalar(select(TournamentStaff).where(TournamentStaff.user_id == s.id))
    res = await client.patch(f"{API}/tournaments/{t.id}/staff/{row.id}", json={"permissions": ["info"]},
                             headers=_h(s))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_招待から承諾_外す_やめるまで(client: AsyncClient, db):
    org, t = await _setup(db)
    user = await f.make_user(db)

    res = await client.post(f"{API}/tournaments/{t.id}/staff", json={"username": user.username}, headers=_h(org))
    assert res.status_code == 201, res.text
    staff_id = res.json()["data"]["id"]
    assert res.json()["data"]["permissions"] == ["matches"]  # 初期値は「試合の運営」だけ
    for body, code in (({"username": user.username}, 409), ({"username": "no-such-user"}, 404),
                       ({"username": org.username}, 409), ({"username": user.username, "permissions": []}, 422),
                       ({"username": user.username, "permissions": ["delete"]}, 422)):
        assert (await client.post(f"{API}/tournaments/{t.id}/staff", json=body, headers=_h(org))).status_code == code

    perms = await client.get(f"{API}/tournaments/{t.id}/my-permissions", headers=_h(user))
    assert perms.json()["data"] == {"role": "none", "permissions": []}
    assert (await client.get(f"{API}/tournaments/{t.id}/staff", headers=_h(user))).status_code == 403
    mine = (await client.get(f"{API}/me/staff-assignments", headers=_h(user))).json()["data"]
    assert [(r["id"], r["status"], r["tournament_name"]) for r in mine] == [(staff_id, "invited", t.name)]
    # 招待中は自分で外せない（承諾か辞退で返事する）。ほかの人は返事できない
    assert (await client.delete(f"{API}/tournaments/{t.id}/staff/{staff_id}", headers=_h(user))).status_code == 409
    stranger = await f.make_user(db)
    assert (await client.post(f"{API}/staff-invitations/{staff_id}/accept", headers=_h(stranger))).status_code == 404

    assert (await client.post(f"{API}/staff-invitations/{staff_id}/accept", headers=_h(user))).status_code == 200
    assert (await client.post(f"{API}/staff-invitations/{staff_id}/accept", headers=_h(user))).status_code == 409
    perms = await client.get(f"{API}/tournaments/{t.id}/my-permissions", headers=_h(user))
    assert perms.json()["data"] == {"role": "staff", "permissions": ["matches"]}
    listed = (await client.get(f"{API}/tournaments/{t.id}/staff", headers=_h(user))).json()["data"]
    assert [(r["username"], r["status"]) for r in listed] == [(user.username, "accepted")]

    # 権限の変更は次の操作から効く
    res = await client.patch(f"{API}/tournaments/{t.id}/staff/{staff_id}", json={"permissions": ["status", "info"]},
                             headers=_h(org))
    assert res.json()["data"]["permissions"] == ["info", "status"]
    perms = await client.get(f"{API}/tournaments/{t.id}/my-permissions", headers=_h(user))
    assert perms.json()["data"]["permissions"] == ["info", "status"]

    # 主催者が外すと権限は消え、本人に通知が届く。外した後は招待し直せる
    assert (await client.delete(f"{API}/tournaments/{t.id}/staff/{staff_id}", headers=_h(org))).status_code == 204
    perms = await client.get(f"{API}/tournaments/{t.id}/my-permissions", headers=_h(user))
    assert perms.json()["data"]["role"] == "none"
    titles = (await db.execute(select(Notification.title).where(Notification.user_id == user.id))).scalars().all()
    assert "大会スタッフから外れました" in titles
    res = await client.post(f"{API}/tournaments/{t.id}/staff", json={"username": user.username}, headers=_h(org))
    assert res.status_code == 201
    again = res.json()["data"]["id"]

    # 本人がやめると主催者に通知が届く
    await client.post(f"{API}/staff-invitations/{again}/accept", headers=_h(user))
    assert (await client.delete(f"{API}/tournaments/{t.id}/staff/{again}", headers=_h(user))).status_code == 204
    assert await db.scalar(select(TournamentStaff.status).where(TournamentStaff.id == uuid.UUID(again))) == "left"
    titles = (await db.execute(select(Notification.title).where(Notification.user_id == org.id))).scalars().all()
    assert {"大会スタッフの招待が承諾されました", "大会スタッフがやめました"} <= set(titles)

    audit = (await client.get(f"{API}/tournaments/{t.id}/audit", headers=_h(org))).json()["data"]
    assert {"tournament.staff.invited", "tournament.staff.changed"} <= {a["action"] for a in audit}


@pytest.mark.asyncio
async def test_辞退と_招待の上限(client: AsyncClient, db, monkeypatch):
    from app.services import tournament_staff
    monkeypatch.setattr(tournament_staff, "MAX_STAFF", 2)
    org, t = await _setup(db)
    users = [await f.make_user(db) for _ in range(3)]
    ids = []
    for u in users[:2]:
        res = await client.post(f"{API}/tournaments/{t.id}/staff", json={"username": u.username}, headers=_h(org))
        ids.append(res.json()["data"]["id"])
    res = await client.post(f"{API}/tournaments/{t.id}/staff", json={"username": users[2].username}, headers=_h(org))
    assert res.status_code == 409 and "2 人まで" in res.json()["detail"]
    # 辞退すると枠が空く
    assert (await client.post(f"{API}/staff-invitations/{ids[0]}/decline", headers=_h(users[0]))).status_code == 200
    res = await client.post(f"{API}/tournaments/{t.id}/staff", json={"username": users[2].username}, headers=_h(org))
    assert res.status_code == 201


@pytest.mark.asyncio
async def test_デザインだけのスタッフはデザインだけを変えられる(client: AsyncClient, db):
    _org, t = await _setup(db)
    s = await _staff(db, t, ["bracket"])
    url = f"{API}/tournaments/{t.id}"
    res = await client.patch(url, json={"name": "renamed", "rules": {"bracket_theme": {"title": "New"}}}, headers=_h(s))
    assert res.status_code == 403
    # rules のほかの項目は送られても使わず、保存済みの値のまま
    res = await client.patch(url, json={"rules": {"bracket_theme": {"title": "New"}, "note": "x"}}, headers=_h(s))
    assert res.status_code == 200, res.text
    await db.refresh(t)
    assert t.rules == {"note": "keep", "bracket_theme": {"title": "New"}}


@pytest.mark.asyncio
async def test_情報の編集だけのスタッフはデザインと状態を変えられない(client: AsyncClient, db):
    _org, t = await _setup(db, status=TournamentStatus.REGISTRATION_OPEN)
    s = await _staff(db, t, ["info"])
    url = f"{API}/tournaments/{t.id}"
    res = await client.patch(url, json={"name": "renamed", "status": "registration_open",
                                        "rules": {"note": "changed", "bracket_theme": {"title": "New"}}},
                             headers=_h(s))
    assert res.status_code == 200, res.text
    await db.refresh(t)
    assert t.name == "renamed"
    assert t.rules == {"note": "changed", "bracket_theme": {"title": "Old"}}  # デザインは元のまま
    res = await client.patch(url, json={"status": "cancelled"}, headers=_h(s))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_添付ファイルは情報の編集を任されたスタッフも上げられる(client: AsyncClient, db, monkeypatch):
    from app.api.v1 import upload as upload_api
    monkeypatch.setattr(upload_api, "_store", lambda *a, **k: "https://example.com/x.txt")
    _org, t = await _setup(db)
    info = await _staff(db, t, ["info"])
    matches = await _staff(db, t, ["matches"])
    files = {"file": ("a.txt", b"hello", "text/plain")}
    assert (await client.post(f"{API}/upload/file", files=files, headers=_h(matches))).status_code == 403
    assert (await client.post(f"{API}/upload/file", files=files, headers=_h(info))).status_code == 200
