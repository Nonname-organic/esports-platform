"""ログ（監査ログ）を日本語で、人は Riot ID で出す。チームのログは管理者と、申請先の大会の主催者だけが見られる。"""
import pytest
from httpx import AsyncClient

from app.core.security import issue_tokens
from app.models.enums import MemberRole, UserRole
from app.services.audit_text import summarize
from tests import factories as f
from tests.conftest import auth_headers

API = "/api/v1"


def _h(user) -> dict:
    return auth_headers(issue_tokens(user)[0])


@pytest.mark.asyncio
async def test_チームのログは管理者と申請先の主催者だけが見られ_選手はRiot_IDで出る(client: AsyncClient, db):
    owner = await f.make_user(db)
    await f.make_player(db, user=owner, in_game_name="OwnerIgn", riot_gamename="Boss", riot_tagline="JP1")
    invitee = await f.make_user(db)
    await f.make_player(db, user=invitee, in_game_name="RenIgn", riot_gamename="Ren", riot_tagline="AXL")
    captain_user = await f.make_user(db)
    captain = await f.make_player(db, user=captain_user, in_game_name="Cap")
    team = await f.make_team(db, owner=owner, name="AURORA")
    await f.add_member(db, team=team, player=captain, role=MemberRole.CAPTAIN)

    res = await client.post(f"{API}/teams/{team.id}/invitations", headers=_h(owner),
                            json={"username": invitee.username, "role": "player"})
    assert res.status_code == 201, res.text
    res = await client.delete(f"{API}/teams/{team.id}/invitations/{res.json()['data']['id']}", headers=_h(owner))
    assert res.status_code in (200, 204), res.text

    unrelated_org = await f.make_user(db, role=UserRole.ORGANIZER)
    for who in (owner, captain_user, invitee, unrelated_org):
        assert (await client.get(f"{API}/teams/{team.id}/audit", headers=_h(who))).status_code == 403

    org = await f.make_user(db, role=UserRole.ORGANIZER)
    await f.register_team(db, tournament=await f.make_tournament(db, organizer=org), team=team)
    admin = await f.make_user(db, role=UserRole.ADMIN)
    for who in (org, admin):
        res = await client.get(f"{API}/teams/{team.id}/audit", headers=_h(who))
        assert res.status_code == 200, res.text
    log = {it["action"]: it for it in res.json()["data"]}
    invited = log["team.member.invited"]
    assert invited["action_label"] == "メンバー招待"
    assert invited["actor_label"] == "Boss#JP1" and invited["actor_name"] == owner.username
    assert invited["summary"] == "選手: Ren#AXL / ロール: プレイヤー"
    # 招待の取り消しは招待の ID しか持たない。招待された人の Riot ID に置き換え、ID は出さない
    assert log["team.member.invitation_cancelled"]["summary"] == "選手: Ren#AXL"
    assert log["team.member.invited"]["entity_label"] == "AURORA"


@pytest.mark.asyncio
async def test_ユーザーのロール変更は日本語で_対象のユーザー名が付く(client: AsyncClient, db):
    admin = await f.make_user(db, role=UserRole.ADMIN)
    target = await f.make_user(db)
    res = await client.patch(f"{API}/admin/users/{target.id}", headers=_h(admin), json={"role": "organizer"})
    assert res.status_code == 200, res.text
    res = await client.get(f"{API}/admin/audit", params={"entity_type": "user"}, headers=_h(admin))
    row = next(it for it in res.json()["data"] if it["entity_id"] == str(target.id))
    assert (row["action_label"], row["entity_label"], row["summary"]) == ("ロール変更", target.username, "ロール: 選手 → 主催者")


def test_内部のIDは出さず_入れ子の名簿の変更と日時と一覧も日本語にする():
    pid, rid = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"
    names = {pid: "Ren#AXL"}
    assert summarize("tournament.registration.approved", None,
                     {"registration_id": rid, "team_id": "33333333-3333-3333-3333-333333333333", "lottery": True},
                     names) == "抽選: 当選"
    assert summarize("tournament.roster.changed", None,
                     {"entry_id": pid, "scope": "organizer",
                      "before": {"status": "accepted", "default_slot": "starter"},
                      "after": {"status": "removed", "default_slot": "starter"}},
                     names) == "選手: Ren#AXL / 状態: 承諾 → 外れた / 操作した立場: 主催者"
    assert summarize("tournament.updated", {"start_at": "2027-01-09 10:00:00+00:00", "format": "swiss"},
                     {"start_at": "2027-01-10 10:00:00+00:00", "format": "swiss"}, {}) \
        == "開始日時: 2027/01/09 19:00 → 2027/01/10 19:00"
    assert summarize("tournament.staff.invited", None,
                     {"user": "cup_staff", "status": "invited", "permissions": ["matches", "status"]}, {}) \
        == "ユーザー: cup_staff / 状態: 招待中 / 任せた操作: 試合の運営・大会の状態の変更"
    # 日時だけを保存した古いログは、保存した項目の名前を出す
    assert summarize("tournament.updated", {}, {}, {}, ["start_at", "end_at"]) == "保存した項目: 開始日時、終了日時"
