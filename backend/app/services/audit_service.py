"""AuditService — 監査ログ閲覧（機能① / ADR-0012）。

list_audit（internal限定）を読み、正規化 DTO（AuditLogItem）へ変換する。
actor_id → username は一括解決して N+1 を避ける。表示用に、操作した人（Riot ID があればそれ）・対象の名前・
日本語の操作名と内容（audit_text）も付ける。操作した人の IP アドレスは個人に関する情報のため、
管理者の全体監査（include_ip=True）だけに返す。チームのオーナー・キャプテンや大会の主催者向けには返さない。
"""

from __future__ import annotations

import uuid
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.domain_event import DomainEvent
from app.models.match import Match
from app.models.player import Player
from app.models.roster import ParticipationDispute, TeamInvitation, TournamentRosterEntry
from app.models.team import Team, TeamMember
from app.models.tournament import Tournament
from app.models.user import User
from app.repositories.event import EventRepository
from app.services import audit_text


class AuditService:
    def __init__(self, db: AsyncSession):
        self._db = db
        self._repo = EventRepository(db)

    async def list(
        self, *, entity_type: Optional[str] = None, entity_id: Optional[uuid.UUID] = None,
        actor_id: Optional[uuid.UUID] = None, action: Optional[str] = None,
        limit: int = 50, offset: int = 0, include_ip: bool = False,
    ) -> list[dict]:
        events = await self._repo.list_audit(
            entity_type=entity_type, entity_id=entity_id,
            actor_id=actor_id, event_type=action, limit=limit, offset=offset,
        )
        names, labels = await self._resolve_actor_names(events)
        refs = await self._resolve_refs(events)
        return [self._to_item(e, names, include_ip, labels, refs) for e in events]

    async def _resolve_actor_names(self, events: list[DomainEvent]) -> tuple[dict, dict]:
        """actor_id を一括で username と表示名（Riot ID、無ければ username）に解決（N+1回避）。"""
        return await self._user_labels({e.actor_id for e in events if e.actor_id})

    async def _user_labels(self, ids: set[uuid.UUID]) -> tuple[dict, dict]:
        """ユーザーの username と、表示名（選手の Riot ID があればそれ、無ければ username）。"""
        if not ids:
            return {}, {}
        names = dict((await self._db.execute(select(User.id, User.username).where(User.id.in_(ids)))).all())
        labels = dict(names)
        for uid, game, tag in (await self._db.execute(
            select(Player.user_id, Player.riot_gamename, Player.riot_tagline)
            .where(Player.user_id.in_(ids), Player.riot_gamename.isnot(None), Player.riot_tagline.isnot(None))
        )).all():
            labels[uid] = f"{game}#{tag}"
        return names, labels

    async def _resolve_refs(self, events: list[DomainEvent]) -> dict[str, str]:
        """before / after に出てくる ID と各行の対象（entity）を名前にする。選手は Riot ID。

        UUID はテーブルをまたいでも重ならないので、集めた ID をそのまま各テーブルに問い合わせる。
        """
        ids = audit_text.referenced_ids(p for e in events for p in (e.before, e.after))
        ids |= {e.entity_id for e in events if e.entity_id}
        if not ids:
            return {}
        q = lambda *cols: self._db.execute(select(*cols).where(cols[0].in_(ids)))  # noqa: E731
        # 所属・名簿・異議の ID はその選手、招待の ID は招待された人に読み替える
        alias: dict[uuid.UUID, uuid.UUID] = {}
        for model in (TeamMember, TournamentRosterEntry, ParticipationDispute):
            alias.update(dict((await q(model.id, model.player_id)).all()))
        invitee = dict((await q(TeamInvitation.id, TeamInvitation.invitee_user_id)).all())
        matches = (await q(Match.id, Match.team1_id, Match.team2_id)).all()
        team_ids = ids | {t for _, t1, t2 in matches for t in (t1, t2) if t}

        refs: dict[str, str] = {}
        for pid, game, tag, ign in (await self._db.execute(
            select(Player.id, Player.riot_gamename, Player.riot_tagline, Player.in_game_name)
            .where(Player.id.in_(ids | set(alias.values())))
        )).all():
            refs[str(pid)] = f"{game}#{tag}" if game and tag else ign
        for rid, pid in alias.items():
            if str(pid) in refs:
                refs[str(rid)] = refs[str(pid)]
        for tid, name in (await self._db.execute(select(Team.id, Team.name).where(Team.id.in_(team_ids)))).all():
            refs[str(tid)] = name
        for tid, name in (await q(Tournament.id, Tournament.name)).all():
            refs[str(tid)] = name
        names, labels = await self._user_labels(ids | set(invitee.values()))
        refs.update({str(uid): uname for uid, uname in names.items() if uid in ids})
        refs.update({str(iid): labels[uid] for iid, uid in invitee.items() if uid in labels})
        for mid, t1, t2 in matches:
            refs[str(mid)] = f"{refs.get(str(t1), '未定')} vs {refs.get(str(t2), '未定')}"
        return refs

    @staticmethod
    def _to_item(e: DomainEvent, names: dict, include_ip: bool = False,
                 labels: Optional[dict] = None, refs: Optional[dict] = None) -> dict:
        refs = refs or {}
        fields = (e.event_metadata or {}).get("fields")
        item = {
            "id": str(e.id),
            "action": e.type,
            "action_label": audit_text.ACTION_LABEL.get(e.type, e.type),
            "summary": audit_text.summarize(e.type, e.before, e.after, refs,
                                            fields if isinstance(fields, list) else None),
            "entity_label": refs.get(str(e.entity_id)),
            "actor_id": str(e.actor_id) if e.actor_id else None,
            "actor_name": names.get(e.actor_id) if e.actor_id else None,
            "actor_label": (labels or names).get(e.actor_id) if e.actor_id else None,
            "actor_type": e.actor_type,
            "entity_type": e.entity_type,
            "entity_id": str(e.entity_id),
            "before": e.before,
            "after": e.after,
            "created_at": (e.occurred_at or e.created_at).isoformat(),
        }
        if include_ip:
            item["actor_ip"] = str(e.actor_ip) if e.actor_ip else None
        return item
