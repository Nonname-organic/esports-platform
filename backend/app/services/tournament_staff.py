"""大会スタッフ: 主催者が任せた操作の種類ごとの権限と、招待 → 承諾の流れ。

権限の判定はここに集める。管理者と主催者は常にすべて可。スタッフは参加中（accepted）の間だけ、
任された種類の操作ができる（毎回 DB を見るので、権限の変更・外す・やめるは次の操作から効く）。
大会の削除・スタッフの管理・名簿方式への切り替え・Discord の連携・監査ログは主催者と管理者だけ。
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.core.redis import RedisCache
from app.events import Ev, EventEnvelope, EventService
from app.models.enums import UserRole
from app.models.tournament import Tournament
from app.models.tournament_staff import STAFF_PERMISSIONS, TournamentStaff
from app.models.user import User

MAX_STAFF = 20  # 1 大会あたり（招待中＋参加中）
ACTIVE = ("invited", "accepted")


def is_owner(t: Tournament, user: User) -> bool:
    """主催者か管理者。スタッフに任せられない操作はこれで判定する。"""
    return user.role == UserRole.ADMIN or t.organizer_id == user.id


async def permissions_of(db: AsyncSession, t: Tournament, user: User) -> set[str]:
    if is_owner(t, user):
        return set(STAFF_PERMISSIONS)
    perms = await db.scalar(select(TournamentStaff.permissions).where(
        TournamentStaff.tournament_id == t.id, TournamentStaff.user_id == user.id,
        TournamentStaff.status == "accepted"))
    return set(perms or ())


async def can(db: AsyncSession, t: Tournament, user: User, perm: str) -> bool:
    return is_owner(t, user) or perm in await permissions_of(db, t, user)


async def require(db: AsyncSession, t: Tournament, user: User, perm: str,
                  message: str = "この大会でこの操作を行う権限がありません") -> None:
    if not await can(db, t, user, perm):
        raise ForbiddenError(message)


def _ordered(permissions) -> list[str]:
    wanted = set(permissions)
    return [p for p in STAFF_PERMISSIONS if p in wanted]


def _now() -> datetime:
    return datetime.now(timezone.utc)


class TournamentStaffService:
    def __init__(self, db: AsyncSession, cache: RedisCache | None):
        self._db = db
        self._cache = cache

    async def _tournament(self, tournament_id: uuid.UUID) -> Tournament:
        t = await self._db.get(Tournament, tournament_id)
        if t is None:
            raise NotFoundError("大会", str(tournament_id))
        return t

    async def _locked(self, staff_id: uuid.UUID) -> TournamentStaff | None:
        return (await self._db.execute(select(TournamentStaff).where(TournamentStaff.id == staff_id)
                                       .with_for_update().execution_options(populate_existing=True))).scalar_one_or_none()

    async def _emit(self, event_type: str, t: Tournament, *, before=None, after=None) -> None:
        await EventService(self._db).emit(EventEnvelope.build(
            type=event_type, entity_type="tournament", entity_id=t.id,
            producer="tournament_staff", before=before, after=after,
        ))

    async def _notify(self, user_id, title: str, body: str, action_url: str, row: TournamentStaff) -> None:
        from app.services.notification_service import NotificationService
        await NotificationService(self._db, self._cache).create(
            user_id=user_id, ntype="tournament_staff", title=title, body=body, action_url=action_url,
            metadata={"staff_id": str(row.id), "tournament_id": str(row.tournament_id)},
        )

    async def _username(self, user_id) -> str:
        return await self._db.scalar(select(User.username).where(User.id == user_id)) or ""

    # ── 主催者・管理者の操作 ─────────────────────────────────────────────

    async def list_staff(self, tournament_id: uuid.UUID, user: User) -> list[tuple[TournamentStaff, User]]:
        """招待中・参加中のスタッフ。主催者・管理者と、参加中のスタッフが見られる。"""
        t = await self._tournament(tournament_id)
        if not is_owner(t, user) and not await self._db.scalar(select(TournamentStaff.id).where(
                TournamentStaff.tournament_id == t.id, TournamentStaff.user_id == user.id,
                TournamentStaff.status == "accepted")):
            raise ForbiddenError("スタッフの一覧は、大会の主催者とスタッフだけが見られます")
        return list((await self._db.execute(
            select(TournamentStaff, User).join(User, User.id == TournamentStaff.user_id)
            .where(TournamentStaff.tournament_id == t.id, TournamentStaff.status.in_(ACTIVE))
            .order_by(TournamentStaff.created_at))).all())

    async def invite(self, tournament_id: uuid.UUID, username: str, permissions: list[str],
                     user: User) -> tuple[TournamentStaff, User]:
        t = await self._tournament(tournament_id)
        if not is_owner(t, user):
            raise ForbiddenError("スタッフを招待できるのは、大会の主催者と管理者だけです")
        target = await self._db.scalar(select(User).where(User.username == username.strip(), User.is_active.is_(True)))
        if target is None:
            raise NotFoundError("ユーザー", username)
        if target.id == t.organizer_id:
            raise ConflictError("主催者はスタッフに招待できません")
        # shortcut: 同時に招待すると上限を 1 人ほど超えうる。困るようなら大会の行をロックする
        count = await self._db.scalar(select(func.count()).select_from(TournamentStaff).where(
            TournamentStaff.tournament_id == t.id, TournamentStaff.status.in_(ACTIVE)))
        if count >= MAX_STAFF:
            raise ConflictError(f"スタッフは招待中を含めて 1 大会 {MAX_STAFF} 人までです")
        row = TournamentStaff(id=uuid.uuid4(), tournament_id=t.id, user_id=target.id, invited_by=user.id,
                              status="invited", permissions=_ordered(permissions), created_at=_now())
        try:
            async with self._db.begin_nested():  # 違反のときは、この行だけを戻す
                self._db.add(row)
        except IntegrityError:
            raise ConflictError("このユーザーは既に招待中か、スタッフとして参加中です") from None
        await self._emit(Ev.TOURNAMENT_STAFF_INVITED, t, after={
            "user": target.username, "status": "invited", "permissions": row.permissions})
        await self._notify(target.id, "大会スタッフへの招待", f"{t.name} の大会スタッフに招待されました",
                           "/dashboard", row)
        return row, target

    async def _active_row(self, t: Tournament, staff_id: uuid.UUID) -> TournamentStaff:
        row = await self._locked(staff_id)
        if row is None or row.tournament_id != t.id or row.status not in ACTIVE:
            raise NotFoundError("スタッフ", str(staff_id))
        return row

    async def update_permissions(self, tournament_id: uuid.UUID, staff_id: uuid.UUID, permissions: list[str],
                                 user: User) -> TournamentStaff:
        t = await self._tournament(tournament_id)
        if not is_owner(t, user):
            raise ForbiddenError("スタッフの権限を変えられるのは、大会の主催者と管理者だけです")
        row = await self._active_row(t, staff_id)
        before, row.permissions = row.permissions, _ordered(permissions)
        await self._db.flush()
        await self._emit(Ev.TOURNAMENT_STAFF_CHANGED, t, before={"permissions": before},
                         after={"user": await self._username(row.user_id), "permissions": row.permissions})
        return row

    async def remove(self, tournament_id: uuid.UUID, staff_id: uuid.UUID, user: User) -> None:
        """主催者・管理者は招待の取り消しと外すこと、本人は参加中のスタッフをやめることができる。"""
        t = await self._tournament(tournament_id)
        row = await self._active_row(t, staff_id)
        before = row.status
        if is_owner(t, user):
            row.status = "removed"
        elif row.user_id == user.id and row.status == "accepted":
            row.status = "left"
        elif row.user_id == user.id:
            raise ConflictError("招待には「承諾」か「辞退」で返事してください")
        else:
            raise ForbiddenError("スタッフを外せるのは、大会の主催者と管理者だけです")
        row.ended_at = _now()
        await self._db.flush()
        name = await self._username(row.user_id)
        await self._emit(Ev.TOURNAMENT_STAFF_CHANGED, t, before={"status": before},
                         after={"user": name, "status": row.status})
        if row.status == "left":
            await self._notify(t.organizer_id, "大会スタッフがやめました",
                               f"{name} さんが {t.name} の大会スタッフをやめました",
                               f"/organizer/tournaments/{t.id}", row)
        elif before == "accepted":
            await self._notify(row.user_id, "大会スタッフから外れました", f"{t.name} の大会スタッフから外れました",
                               f"/tournaments/{t.id}", row)

    # ── 招待された本人の操作 ─────────────────────────────────────────────

    async def respond(self, staff_id: uuid.UUID, accept: bool, user: User) -> TournamentStaff:
        row = await self._locked(staff_id)
        if row is None or row.user_id != user.id:
            raise NotFoundError("招待", str(staff_id))
        if row.status != "invited":
            raise ConflictError("この招待には返事ができません（取り消されたか、既に返事済みです）")
        t = await self._tournament(row.tournament_id)
        row.status, row.responded_at = ("accepted" if accept else "declined"), _now()
        if not accept:
            row.ended_at = row.responded_at
        await self._db.flush()
        await self._emit(Ev.TOURNAMENT_STAFF_CHANGED, t, before={"status": "invited"},
                         after={"user": user.username, "status": row.status})
        verb = "承諾" if accept else "辞退"
        await self._notify(t.organizer_id, f"大会スタッフの招待が{verb}されました",
                           f"{user.username} さんが {t.name} の大会スタッフを{verb}しました",
                           f"/organizer/tournaments/{t.id}", row)
        return row

    async def mine(self, user: User) -> list[tuple[TournamentStaff, Tournament]]:
        """自分あての招待（invited）と、担当している大会（accepted）。"""
        return list((await self._db.execute(
            select(TournamentStaff, Tournament).join(Tournament, Tournament.id == TournamentStaff.tournament_id)
            .where(TournamentStaff.user_id == user.id, TournamentStaff.status.in_(ACTIVE))
            .order_by(TournamentStaff.created_at.desc()))).all())

    async def my_permissions(self, tournament_id: uuid.UUID, user: User) -> dict:
        t = await self._tournament(tournament_id)
        role = ("admin" if user.role == UserRole.ADMIN else "organizer" if t.organizer_id == user.id else None)
        perms = await permissions_of(self._db, t, user)
        return {"role": role or ("staff" if perms else "none"), "permissions": _ordered(perms)}
