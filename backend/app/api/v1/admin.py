import uuid

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.core.dependencies import AdminUser, DBSession, Cache
from app.core.exceptions import BusinessRuleError, NotFoundError
from app.events import Ev, EventEnvelope, EventService
from app.models.enums import UserRole
from app.schemas.common import Response
from app.services.audit_service import AuditService
from sqlalchemy import join, literal_column, or_, select, func, text, update
from sqlalchemy.orm import aliased
from app.models.user import User
from app.models.tournament import Notification, Tournament, TournamentRegistration
from app.models.match import Match
from app.models.team import Team
from app.models.player import Player
from app.models.domain_event import DomainEvent
from app.models.enums import MatchStatus, RegistrationStatus, TournamentStatus
import datetime
from typing import Any, Optional

router = APIRouter(prefix="/admin", tags=["管理"])


@router.get("/audit", response_model=Response[list[dict]])
async def get_audit_log(
    db: DBSession, current_user: AdminUser,
    entity_type: Optional[str] = Query(default=None),
    action: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    """全体監査ログ（Admin限定 / ADR-0012）。"""
    items = await AuditService(db).list(
        entity_type=entity_type, action=action, limit=limit, offset=offset, include_ip=True,
    )
    return Response(data=items, meta=None)


# ── ユーザー管理（利用停止・ロール変更） ─────────────────────────────────────
class AdminUserUpdate(BaseModel):
    is_active: bool | None = None
    role: UserRole | None = None


def _user_item(u: User) -> dict[str, Any]:
    return {
        "id": str(u.id), "username": u.username, "email": u.email,
        "role": u.role.value, "is_active": u.is_active,
        "created_at": u.created_at.isoformat() if u.created_at else None,
    }


@router.get("/users", response_model=Response[list[dict[str, Any]]])
async def list_users(
    db: DBSession, current_user: AdminUser,
    q: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> Response[list[dict[str, Any]]]:
    """ユーザー一覧（Admin限定）。ユーザー名・メールアドレスの部分一致で絞り込む。"""
    stmt = select(User).order_by(User.created_at.desc()).limit(limit).offset(offset)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(User.username.ilike(like), User.email.ilike(like)))
    users = (await db.execute(stmt)).scalars().all()
    return Response(data=[_user_item(u) for u in users], meta=None)


@router.patch("/users/{user_id}", response_model=Response[dict[str, Any]])
async def update_user(
    user_id: uuid.UUID, data: AdminUserUpdate, db: DBSession, current_user: AdminUser,
) -> Response[dict[str, Any]]:
    """利用停止・再開とロール変更（Admin限定）。操作は監査ログに残す。

    停止したユーザーは次のリクエストから認証を通らない（get_current_user が is_active を見る）。
    """
    # 自分自身は変えられない。これで操作した管理者が必ず残り、管理者ゼロにはならない
    if user_id == current_user.id:
        raise BusinessRuleError("自分自身の状態やロールは変更できません")
    user = await db.get(User, user_id)
    if not user:
        raise NotFoundError("ユーザー", str(user_id))

    events = EventService(db)
    if data.is_active is not None and data.is_active != user.is_active:
        before = user.is_active
        user.is_active = data.is_active
        await events.emit(EventEnvelope.build(
            type=Ev.USER_STATUS_CHANGED, entity_type="user", entity_id=str(user.id), producer="admin",
            before={"is_active": before}, after={"is_active": user.is_active},
        ))
    if data.role is not None and data.role != user.role:
        before_role = user.role.value
        user.role = data.role
        await events.emit(EventEnvelope.build(
            type=Ev.USER_ROLE_CHANGED, entity_type="user", entity_id=str(user.id), producer="admin",
            before={"role": before_role}, after={"role": user.role.value},
        ))
    await db.flush()
    return Response(data=_user_item(user), meta=None)


@router.get("/dashboard")
async def get_dashboard(db: DBSession, current_user: AdminUser):
    """Admin dashboard - KPI と運営指標。

    以前は total_teams=0、dau=総ユーザー数÷3、参加率=0.7、成長率=10.0 と
    いった作った数字を返していた。運営が判断に使う画面なので実データで出す。
    算出元が無いものは 0 や空のまま返し、それらしい値を作らない。
    """

    now = datetime.datetime.now(datetime.timezone.utc)
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    async def count(stmt) -> int:
        return int((await db.execute(stmt)).scalar() or 0)

    total_tournaments = await count(select(func.count()).select_from(Tournament))
    total_users = await count(select(func.count()).select_from(User))
    total_matches = await count(select(func.count()).select_from(Match))
    total_teams = await count(select(func.count()).select_from(Team))
    total_players = await count(select(func.count()).select_from(Player))

    # 稼働ユーザーは domain_events の actor から数える。イベントが無い環境では 0
    async def active_since(since: datetime.datetime, until=None) -> int:
        stmt = select(func.count(func.distinct(DomainEvent.actor_id))).where(
            DomainEvent.actor_id.isnot(None), DomainEvent.created_at >= since
        )
        if until is not None:
            stmt = stmt.where(DomainEvent.created_at < until)
        return await count(stmt)

    day = datetime.timedelta(days=1)
    month = datetime.timedelta(days=30)
    dau = await active_since(now - day)
    mau = await active_since(now - month)
    dau_prev = await active_since(now - day * 2, now - day)
    mau_prev = await active_since(now - month * 2, now - month)

    def growth(current: int, previous: int) -> float:
        """前期比（%）。比較できないときは 0 を返し、伸び率を作らない。"""
        if previous <= 0:
            return 0.0
        return round((current - previous) / previous * 100, 1)

    ongoing = await count(
        select(func.count()).select_from(Tournament)
        .where(Tournament.status == TournamentStatus.ONGOING)
    )
    cancelled = await count(
        select(func.count()).select_from(Tournament)
        .where(Tournament.status == TournamentStatus.CANCELLED)
    )
    tournaments_this_month = await count(
        select(func.count()).select_from(Tournament)
        .where(Tournament.created_at >= month_start)
    )
    pending_registrations = await count(
        select(func.count()).select_from(TournamentRegistration)
        .where(TournamentRegistration.status == RegistrationStatus.PENDING)
    )
    completed_matches_today = await count(
        select(func.count()).select_from(Match).where(
            Match.status == MatchStatus.COMPLETED, Match.ended_at >= day_start
        )
    )
    # 参加率は「埋まった枠 / 用意した枠」。定員未設定の大会は分母から外す。
    # 登録チーム数はテーブルに持っていないので、承認済みの登録を数える
    filled = await count(
        select(func.count()).select_from(TournamentRegistration)
        .join(Tournament, Tournament.id == TournamentRegistration.tournament_id)
        .where(
            TournamentRegistration.status == RegistrationStatus.APPROVED,
            Tournament.max_teams > 0,
        )
    )
    capacity = await count(
        select(func.coalesce(func.sum(Tournament.max_teams), 0))
        .where(Tournament.max_teams > 0)
    )
    participation = round(filled / capacity, 4) if capacity else 0.0

    users_prev = await count(
        select(func.count()).select_from(User).where(User.created_at < month_start)
    )
    tournaments_prev = await count(
        select(func.count()).select_from(Tournament)
        .where(Tournament.created_at < month_start)
    )
    matches_prev = total_matches - await count(
        select(func.count()).select_from(Match).where(Match.created_at >= month_start)
    )

    return {
        "data": {
            "overview": {
                "total_tournaments": total_tournaments,
                "total_teams": total_teams,
                "total_matches": total_matches,
                "total_players": total_players,
                "mau": mau,
                "dau": dau,
                "mau_trend": growth(mau, mau_prev),
                "dau_trend": growth(dau, dau_prev),
            },
            "operations": {
                "tournaments_this_month": tournaments_this_month,
                "pending_registrations": pending_registrations,
                "avg_participation_rate": participation,
                "completed_matches_today": completed_matches_today,
                "ongoing_tournaments": ongoing,
                "cancelled_rate": round(cancelled / total_tournaments, 4)
                if total_tournaments else 0.0,
            },
            "monthly_trends": await _monthly_trends(db, now),
            "growth_metrics": [
                {"label": "ユーザー", "current": total_users,
                 "previous": users_prev, "growth_rate": growth(total_users, users_prev),
                 "unit": "人"},
                {"label": "大会", "current": total_tournaments,
                 "previous": tournaments_prev,
                 "growth_rate": growth(total_tournaments, tournaments_prev),
                 "unit": "件"},
                {"label": "試合", "current": total_matches,
                 "previous": matches_prev,
                 "growth_rate": growth(total_matches, matches_prev),
                 "unit": "試合"},
            ],
            "recent_activities": await _recent_activities(db),
            "notifications": [],  # 通知パネルは /admin/notifications から読む
        }
    }


_JST = datetime.timezone(datetime.timedelta(hours=9))


async def _monthly_trends(db, now: datetime.datetime, months: int = 6) -> list[dict]:
    """直近 months か月（日本時間の月）の推移。古い月から並べる。

    大会数と参加率は、その月に開催した大会（下書き・中止を除き、開始日時で数える）。試合数はその月に
    終わった試合、稼働ユーザーは MAU と同じく domain_events の操作した人、新規チームは作成日で数える。
    """
    local = now.astimezone(_JST)
    y, m = local.year, local.month
    starts: list[datetime.datetime] = []
    for _ in range(months):
        starts.append(datetime.datetime(y, m, 1))
        y, m = (y, m - 1) if m > 1 else (y - 1, 12)
    starts.reverse()
    since = starts[0].replace(tzinfo=_JST)

    async def per_month(value, col, *conds, frm=None) -> dict:
        # 定数をバインドにすると SELECT と GROUP BY が別の式に見えるため、リテラルで書く
        month = func.date_trunc(literal_column("'month'"), func.timezone(literal_column("'Asia/Tokyo'"), col))
        stmt = select(month, value)
        if frm is not None:
            stmt = stmt.select_from(frm)
        rows = (await db.execute(stmt.where(col >= since, *conds).group_by(month))).all()
        return {k: v or 0 for k, v in rows}

    held = (Tournament.status.notin_([TournamentStatus.DRAFT, TournamentStatus.CANCELLED]),)
    tournaments = await per_month(func.count(Tournament.id), Tournament.start_at, *held)
    matches = await per_month(func.count(Match.id), Match.ended_at, Match.status == MatchStatus.COMPLETED)
    active = await per_month(func.count(func.distinct(DomainEvent.actor_id)), DomainEvent.created_at,
                             DomainEvent.actor_id.isnot(None))
    new_teams = await per_month(func.count(Team.id), Team.created_at)
    capacity = await per_month(func.sum(Tournament.max_teams), Tournament.start_at, *held, Tournament.max_teams > 0)
    filled = await per_month(
        func.count(TournamentRegistration.id), Tournament.start_at, *held, Tournament.max_teams > 0,
        TournamentRegistration.status == RegistrationStatus.APPROVED,
        frm=join(TournamentRegistration, Tournament, Tournament.id == TournamentRegistration.tournament_id),
    )
    return [{
        "month": f"{s.year}/{s.month:02d}",
        "tournaments": int(tournaments.get(s, 0)),
        "matches": int(matches.get(s, 0)),
        "active_users": int(active.get(s, 0)),
        "new_teams": int(new_teams.get(s, 0)),
        "participation_rate": round(filled.get(s, 0) / capacity[s] * 100, 1) if capacity.get(s) else 0.0,
    } for s in starts]


async def _recent_activities(db, limit: int = 15) -> list[dict]:
    """最近の動き。大会・参加申請・試合・ユーザーの表から新しい順に取り、時刻順にまとめて limit 件。"""
    found: list[tuple[datetime.datetime, dict]] = []

    def add(kind: str, at, title: str, description: str, entity_type: str, entity_id, **names) -> None:
        if at is None:
            return
        found.append((at, {
            "id": f"{kind}:{entity_id}:{at.isoformat()}", "type": kind, "title": title, "description": description,
            "user_name": names.get("user_name"), "team_name": names.get("team_name"),
            "tournament_name": names.get("tournament_name"),
            "entity_id": str(entity_id), "entity_type": entity_type, "created_at": at.isoformat(),
        }))

    for tid, name, at, organizer in (await db.execute(
        select(Tournament.id, Tournament.name, Tournament.created_at, User.username)
        .join(User, User.id == Tournament.organizer_id)
        .order_by(Tournament.created_at.desc()).limit(limit)
    )).all():
        add("tournament_created", at, name, f"{organizer} が作成", "tournament", tid,
            user_name=organizer, tournament_name=name)

    for tid, etype, at, name in (await db.execute(
        select(DomainEvent.entity_id, DomainEvent.type, DomainEvent.created_at, Tournament.name)
        .join(Tournament, Tournament.id == DomainEvent.entity_id)
        .where(or_(DomainEvent.type == Ev.TOURNAMENT_COMPLETED,
                   (DomainEvent.type == Ev.TOURNAMENT_STATUS_CHANGED)
                   & (DomainEvent.after["status"].astext == TournamentStatus.CANCELLED.value)))
        .order_by(DomainEvent.created_at.desc()).limit(limit)
    )).all():
        if etype == Ev.TOURNAMENT_COMPLETED:
            add("tournament_completed", at, name, "大会が終わりました", "tournament", tid, tournament_name=name)
        else:
            add("tournament_cancelled", at, name, "大会が中止になりました", "tournament", tid, tournament_name=name)

    for at, team, tour, tid in (await db.execute(
        select(TournamentRegistration.registered_at, Team.name, Tournament.name, Tournament.id)
        .join(Team, Team.id == TournamentRegistration.team_id)
        .join(Tournament, Tournament.id == TournamentRegistration.tournament_id)
        .order_by(TournamentRegistration.registered_at.desc()).limit(limit)
    )).all():
        add("team_registered", at, team, f"{tour} に参加を申し込み", "tournament", tid,
            team_name=team, tournament_name=tour)

    t1, t2, winner = aliased(Team), aliased(Team), aliased(Team)
    for mid, at, a, b, w, tour in (await db.execute(
        select(Match.id, Match.ended_at, t1.name, t2.name, winner.name, Tournament.name)
        .join(Tournament, Tournament.id == Match.tournament_id)
        .outerjoin(t1, t1.id == Match.team1_id).outerjoin(t2, t2.id == Match.team2_id)
        .outerjoin(winner, winner.id == Match.winner_id)
        .where(Match.status == MatchStatus.COMPLETED, Match.ended_at.isnot(None))
        .order_by(Match.ended_at.desc()).limit(limit)
    )).all():
        add("match_completed", at, f"{a or '未定'} vs {b or '未定'}", f"{tour}・{w} の勝ち" if w else tour,
            "match", mid, tournament_name=tour)

    for uid, uname, at in (await db.execute(
        select(User.id, User.username, User.created_at).order_by(User.created_at.desc()).limit(limit)
    )).all():
        add("user_joined", at, uname, "ユーザー登録", "user", uid, user_name=uname)

    found.sort(key=lambda x: x[0], reverse=True)
    return [item for _, item in found[:limit]]


# ── 通知（今はお問い合わせだけ。宛先のユーザーを持たない通知を管理者宛てとして扱う） ─────────
_ADMIN_INBOX = Notification.user_id.is_(None)


def _admin_notification(n: Notification) -> dict:
    extra = n.extra_data or {}
    lines = [f"送信者: {extra.get('email') or '—'}", "", n.body]
    if not extra.get("mail_sent"):
        lines += ["", "※ この問い合わせはメールでは届いていません（メール送信の設定を確認してください）"]
    return {
        "id": str(n.id), "type": "info", "title": f"お問い合わせ: {n.title}", "message": "\n".join(lines),
        "is_read": n.is_read, "action_url": None, "created_at": n.created_at.isoformat(),
    }


@router.get("/notifications")
async def get_notifications(db: DBSession, current_user: AdminUser):
    rows = (await db.execute(
        select(Notification).where(_ADMIN_INBOX).order_by(Notification.created_at.desc()).limit(50)
    )).scalars().all()
    return {"data": [_admin_notification(n) for n in rows]}


@router.patch("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: uuid.UUID, db: DBSession, current_user: AdminUser):
    await db.execute(update(Notification).where(_ADMIN_INBOX, Notification.id == notification_id).values(is_read=True))
    return {"data": None}


@router.patch("/notifications/read-all")
async def mark_all_read(db: DBSession, current_user: AdminUser):
    await db.execute(update(Notification).where(_ADMIN_INBOX, Notification.is_read.is_(False)).values(is_read=True))
    return {"data": None}
