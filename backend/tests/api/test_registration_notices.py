"""参加申請の当落の連絡。アプリ内の通知だけで行い、Discord へは送らない。

承認（主催者の承認・先着・抽選の当選）では「参加確定のお知らせ」を、抽選に外れたチームには
「参加申請結果のお知らせ」（補欠）を、チームのオーナーと全員へ 1 通ずつ送る。
"""
from datetime import datetime, timezone

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from app.core.security import issue_tokens
from app.events.registry import Ev
from app.models.discord import DiscordLink
from app.models.enums import RegistrationStatus, TournamentStatus, UserRole
from app.models.tournament import Notification
from app.notifications.consumer import NotificationConsumer
from app.services.registration_lottery import run_registration_lottery
from tests import factories as f

API = "/api/v1"


def _h(user) -> dict:
    return {"Authorization": f"Bearer {issue_tokens(user)[0]}"}


@pytest.fixture
def discord_sent(monkeypatch) -> list:
    """Bot へのキューに積まれたものを集める（積まれたら Discord へ送ろうとしたということ）。"""
    sent: list = []

    async def record(self, event_type, payload):
        sent.append(event_type)

    from app.services.discord_service import DiscordEventPublisher
    monkeypatch.setattr(DiscordEventPublisher, "publish", record)
    return sent


async def _team(db, name: str):
    """オーナーと選手 1 人のチーム。選手は Discord を連携している。"""
    owner = await f.make_user(db)
    team = await f.make_team(db, owner=owner, name=name)
    member = await f.make_user(db)
    await f.add_member(db, team=team, player=await f.make_player(db, user=member, in_game_name=f"{name}-1"))
    db.add(DiscordLink(user_id=member.id, discord_user_id=member.id.hex[:20], linked_at=datetime.now(timezone.utc)))
    await db.flush()
    return team, owner, [owner.id, member.id]


async def _titles(db, user_ids) -> dict:
    rows = (await db.execute(
        select(Notification.user_id, Notification.title).where(Notification.user_id.in_(user_ids))
    )).all()
    got: dict = {u: [] for u in user_ids}
    for user_id, title in rows:
        got[user_id].append(title)
    return got


class TestRegistrationNotices:
    @pytest.mark.asyncio
    async def test_主催者が承認すると_オーナーと全員に参加確定が1通ずつ届き_Discordへは送らない(
        self, client: AsyncClient, db, discord_sent
    ):
        organizer = await f.make_user(db, role=UserRole.ORGANIZER)
        t = await f.make_tournament(db, organizer=organizer, name="承認カップ")
        team, _, users = await _team(db, "A")
        reg = await f.register_team(db, tournament=t, team=team, status=RegistrationStatus.PENDING)

        r = await client.patch(f"{API}/tournaments/{t.id}/registrations/{reg.id}",
                               params={"status": "approved"}, headers=_h(organizer))
        assert r.status_code == 200, r.text

        assert await _titles(db, users) == {u: ["【承認カップ】大会参加確定のお知らせ"] for u in users}
        # 同じ承認を Outbox の通知からもう 1 通送らない
        assert not NotificationConsumer(None).handles(Ev.TOURNAMENT_REGISTRATION_APPROVED)
        assert discord_sent == []

    @pytest.mark.asyncio
    async def test_先着の大会は申請した時点でチームの全員に参加確定が届く(
        self, client: AsyncClient, db, discord_sent
    ):
        organizer = await f.make_user(db, role=UserRole.ORGANIZER)
        t = await f.make_tournament(db, organizer=organizer, name="先着カップ", approval_mode="auto")
        team, owner, users = await _team(db, "B")

        r = await client.post(f"{API}/tournaments/{t.id}/register",
                              json={"team_id": str(team.id)}, headers=_h(owner))
        assert r.status_code in (200, 201), r.text

        assert await _titles(db, users) == {u: ["【先着カップ】大会参加確定のお知らせ"] for u in users}
        assert discord_sent == []

    @pytest.mark.asyncio
    async def test_抽選の当選と落選は_どちらのチームにもアプリ内で1通ずつ届く(self, db, discord_sent):
        organizer = await f.make_user(db, role=UserRole.ORGANIZER)
        t = await f.make_tournament(db, organizer=organizer, name="抽選カップ", approval_mode="lottery",
                                    max_teams=1, status=TournamentStatus.REGISTRATION_CLOSED)
        teams = [await _team(db, n) for n in ("C", "D")]
        for team, _, _ in teams:
            await f.register_team(db, tournament=t, team=team, status=RegistrationStatus.PENDING)

        assert await run_registration_lottery(db, t, object()) == 1

        results = []
        for _, _, users in teams:
            titles = await _titles(db, users)
            assert all(len(v) == 1 for v in titles.values()), titles
            assert len({v[0] for v in titles.values()}) == 1, titles  # 同じチームの全員に同じ知らせ
            results.append(titles[users[0]][0])
        assert set(results) == {"【抽選カップ】大会参加確定のお知らせ", "【抽選カップ】大会参加申請結果のお知らせ"}
        assert discord_sent == []
