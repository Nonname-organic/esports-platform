"""お問い合わせ（メール＋管理者の通知）と、管理画面の月次推移・最近のアクティビティ。"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from httpx import AsyncClient

from app.core.config import settings
from app.core.security import issue_tokens
from app.models.enums import MatchStatus, RegistrationStatus, UserRole
from app.models.match import Match
from tests import factories as f
from tests.conftest import auth_headers

API = "/api/v1"


def _h(user) -> dict:
    return auth_headers(issue_tokens(user)[0])


def _ip() -> dict:
    # お問い合わせは IP ごとに数を絞っている。テストごとに別の IP から送る
    return {"X-Real-IP": f"198.51.100.{uuid.uuid4().int % 250 + 1}"}


@pytest.mark.asyncio
async def test_お問い合わせは送り先へメールし_管理者の通知にだけ出る(client: AsyncClient, db, monkeypatch):
    sent = {}

    async def fake_send(to, subject, body, reply_to=None):
        sent.update(to=to, subject=subject, body=body, reply_to=reply_to)
        return True

    monkeypatch.setattr("app.core.email.send_email", fake_send)
    res = await client.post(f"{API}/inquiries", headers=_ip(), json={
        "email": "fan@example.com", "subject": "大会の\n参加方法", "body": "  エントリーの締切を教えてください。\n2行目  "})
    assert res.status_code == 201, res.text
    assert sent["to"] == settings.INQUIRY_TO == "info@axelia-esports.jp"
    assert sent["reply_to"] == "fan@example.com"
    assert sent["subject"] == "[お問い合わせ] 大会の 参加方法"  # 件名はヘッダに入るので 1 行にする
    assert "fan@example.com" in sent["body"] and "2行目" in sent["body"]

    player = await f.make_user(db)
    assert (await client.get(f"{API}/admin/notifications", headers=_h(player))).status_code == 403
    mine = (await client.get(f"{API}/notifications", headers=_h(player))).json()["data"]
    assert all("参加方法" not in n["title"] for n in mine)

    admin = await f.make_user(db, role=UserRole.ADMIN)
    items = (await client.get(f"{API}/admin/notifications", headers=_h(admin))).json()["data"]
    item = next(n for n in items if n["title"] == "お問い合わせ: 大会の 参加方法")
    assert item["is_read"] is False
    assert item["message"] == "送信者: fan@example.com\n\nエントリーの締切を教えてください。\n2行目"

    res = await client.patch(f"{API}/admin/notifications/{item['id']}/read", headers=_h(admin))
    assert res.status_code == 200, res.text
    items = (await client.get(f"{API}/admin/notifications", headers=_h(admin))).json()["data"]
    assert next(n for n in items if n["id"] == item["id"])["is_read"] is True


@pytest.mark.asyncio
async def test_メールが送れなくても問い合わせは残り_通知にその旨が出る(client: AsyncClient, db, monkeypatch):
    async def fail(*_a, **_k):
        return False

    monkeypatch.setattr("app.core.email.send_email", fail)
    res = await client.post(f"{API}/inquiries", headers=_ip(),
                            json={"email": "a@example.com", "subject": "SMTP なし", "body": "本文"})
    assert res.status_code == 201, res.text
    admin = await f.make_user(db, role=UserRole.ADMIN)
    items = (await client.get(f"{API}/admin/notifications", headers=_h(admin))).json()["data"]
    item = next(n for n in items if n["title"] == "お問い合わせ: SMTP なし")
    assert "メールでは届いていません" in item["message"]


@pytest.mark.asyncio
@pytest.mark.parametrize("payload", [
    {"email": "not-an-email", "subject": "件名", "body": "本文"},
    {"email": "a@example.com", "subject": "  \n ", "body": "本文"},
    {"email": "a@example.com", "subject": "件名", "body": "   "},
    {"email": "a@example.com", "subject": "件名", "body": "x" * 4001},
])
async def test_お問い合わせの入力が不正なら受け付けない(client: AsyncClient, payload):
    assert (await client.post(f"{API}/inquiries", headers=_ip(), json=payload)).status_code == 422


@pytest.mark.asyncio
async def test_管理画面の月次推移と最近のアクティビティは実データから出る(client: AsyncClient, db):
    admin = await f.make_user(db, role=UserRole.ADMIN)
    org = await f.make_user(db, role=UserRole.ORGANIZER, username=f"org_{uuid.uuid4().hex[:6]}")
    now = datetime.now(timezone.utc)
    tour = await f.make_tournament(db, organizer=org, name=f"Insight Cup {uuid.uuid4().hex[:4]}", max_teams=4)
    tour.start_at = now  # 今月に開催する大会
    a = await f.make_team(db, owner=org, name=f"Alpha {uuid.uuid4().hex[:4]}")
    b = await f.make_team(db, owner=org, name=f"Bravo {uuid.uuid4().hex[:4]}")
    await f.register_team(db, tournament=tour, team=a)
    await f.register_team(db, tournament=tour, team=b, status=RegistrationStatus.PENDING)
    db.add(Match(tournament_id=tour.id, team1_id=a.id, team2_id=b.id, status=MatchStatus.COMPLETED,
                 winner_id=a.id, ended_at=now - timedelta(minutes=1)))
    await db.flush()

    data = (await client.get(f"{API}/admin/dashboard", headers=_h(admin))).json()["data"]
    trends = data["monthly_trends"]
    jst = now.astimezone(timezone(timedelta(hours=9)))
    assert len(trends) == 6 and trends[-1]["month"] == f"{jst.year}/{jst.month:02d}"
    this_month = trends[-1]
    assert this_month["tournaments"] >= 1 and this_month["matches"] >= 1 and this_month["new_teams"] >= 2
    assert 0 < this_month["participation_rate"] <= 100

    acts = data["recent_activities"]
    by_type = {(x["type"], x["title"]) for x in acts}
    assert ("match_completed", f"{a.name} vs {b.name}") in by_type
    assert ("team_registered", b.name) in by_type
    assert ("tournament_created", tour.name) in by_type
    assert ("user_joined", org.username) in by_type
    match = next(x for x in acts if x["type"] == "match_completed" and x["title"] == f"{a.name} vs {b.name}")
    assert match["description"] == f"{tour.name}・{a.name} の勝ち"
    assert [x["created_at"] for x in acts] == sorted((x["created_at"] for x in acts), reverse=True)
