import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    AlreadyExistsError,
    ForbiddenError,
    GoneError,
    NotFoundError,
)
from app.core.redis import RedisCache
from app.models.enums import MemberRole, UserRole
from app.models.player import Player
from app.models.team import Team, TeamMember
from app.models.tournament import Tournament, TournamentRegistration
from app.models.user import User
from app.repositories.team import TeamMemberRepository, TeamRepository
from app.schemas.team import TeamCreate, TeamUpdate
from app.services.membership import formal_consents, grace_deadline

GONE_ADD_MEMBER = "メンバーの追加は招待に変わりました。チームの管理画面から招待を送ってください"
from app.core.storage import resign_stored_url
from app.events import Ev, EventEnvelope, EventService


class TeamService:
    def __init__(self, db: AsyncSession, cache: RedisCache):
        self._db = db
        self._repo = TeamRepository(db)
        self._member_repo = TeamMemberRepository(db)

    async def _emit(self, event_type: str, entity_id, *, before=None, after=None, metadata=None) -> None:
        """ドメインイベントを同一Txで記録（ADR-0008）。actor/trace はコンテキストが自動補完。"""
        await EventService(self._db).emit(EventEnvelope.build(
            type=event_type, entity_type="team", entity_id=entity_id,
            producer="team", before=before, after=after, metadata=metadata,
        ))

    # ── 権限チェック ──────────────────────────────────────────────────────────

    def _is_owner(self, team: Team, user: User) -> bool:
        return team.owner_id == user.id or user.role.value == "admin"

    async def _get_member_role(self, team_id: uuid.UUID, user_id: uuid.UUID) -> MemberRole | None:
        """ユーザーのチーム内ロールを返す（非メンバーはNone）"""
        player = await self._db.scalar(select(Player).where(Player.user_id == user_id))
        if not player:
            return None
        member = await self._member_repo.find_active(team_id, player.id)
        # RC4: 期限の後の本人未確認・否認の所属は、チーム内の権限を持たない（D7）
        if member is None or member.consent not in formal_consents(await grace_deadline(self._db)):
            return None
        return member.role

    async def _require_owner_or_captain(self, team: Team, user: User) -> None:
        if self._is_owner(team, user):
            return
        role = await self._get_member_role(team.id, user.id)
        if role not in (MemberRole.CAPTAIN,):
            raise ForbiddenError("この操作はチームオーナーまたはキャプテンのみ実行できます")

    # ── チーム CRUD ───────────────────────────────────────────────────────────

    async def list_teams(self, game=None, limit=20, cursor=None):
        return await self._repo.list_teams(game=game, limit=limit, cursor=cursor)

    async def get_my_teams(self, user_id: uuid.UUID) -> list[Team]:
        return await self._repo.list_my_teams(user_id)

    async def get_audit(self, team_id: uuid.UUID, current_user: User, *, limit: int = 50, offset: int = 0) -> list[dict]:
        """チーム監査ログ。見られるのは管理者と、このチームが参加申請した大会の主催者だけ
        （申請の状態・大会の状態は問わない。チームのオーナー・メンバーには見せない）。

        主催者のロールは本人が設定で切り替えられるので、ロールだけでは通さない。
        """
        await self.get_team(team_id)
        if current_user.role != UserRole.ADMIN and not await self._db.scalar(
            select(TournamentRegistration.id)
            .join(Tournament, Tournament.id == TournamentRegistration.tournament_id)
            .where(TournamentRegistration.team_id == team_id, Tournament.organizer_id == current_user.id)
            .limit(1)
        ):
            raise ForbiddenError("ログを見られるのは管理者と、このチームが申請した大会の主催者だけです")
        from app.services.audit_service import AuditService
        return await AuditService(self._db).list(
            entity_type="team", entity_id=team_id, limit=limit, offset=offset,
        )

    async def get_team(self, team_id: uuid.UUID) -> Team:
        team = await self._repo.get_by_id(team_id)
        if not team or not team.is_active:
            raise NotFoundError("チームが見つかりません")
        return team

    async def create_team(self, data: TeamCreate, owner: User) -> Team:
        if await self._repo.exists_name(data.name):
            raise AlreadyExistsError("このチーム名は既に使用されています")
        if await self._repo.exists_tag(data.tag, data.game.value):
            raise AlreadyExistsError("このタグはこのゲームで既に使用されています")

        team = await self._repo.create(
            owner_id=owner.id,
            name=data.name,
            tag=data.tag.upper(),
            name_reading=(data.name_reading or "").strip() or None,
            game=data.game,
            description=data.description,
            country=data.country,
            logo_url=data.logo_url,
            banner_url=data.banner_url,
            twitter_handle=data.twitter_handle,
            is_active=True,
        )

        # オーナーをキャプテンとして自動追加
        player = await self._db.scalar(select(Player).where(Player.user_id == owner.id))
        if player:
            await self._member_repo.create(
                team_id=team.id,
                player_id=player.id,
                role=MemberRole.CAPTAIN,
                joined_at=datetime.now(timezone.utc),
                consent="self",  # RC4: 作成者自身の所属は本人の操作でできた所属
            )

        await self._emit(Ev.TEAM_CREATED, team.id, after={
            "name": team.name, "tag": team.tag,
            "game": team.game.value if hasattr(team.game, "value") else str(team.game),
        })
        return team

    async def update_team(self, team_id: uuid.UUID, data: TeamUpdate, current_user: User) -> Team:
        team = await self.get_team(team_id)
        await self._require_owner_or_captain(team, current_user)

        updates = data.model_dump(exclude_none=True)
        if "name" in updates and updates["name"] != team.name:
            if await self._repo.exists_name(updates["name"], exclude_id=team_id):
                raise AlreadyExistsError("このチーム名は既に使用されています")
        if "tag" in updates:
            updates["tag"] = updates["tag"].upper()
        updates_reading = {}
        if "name_reading" in updates:  # 空文字は消す（repo.update は None を飛ばすので直接入れる）
            reading = updates.pop("name_reading").strip() or None
            if reading != team.name_reading:
                updates_reading["name_reading"] = (team.name_reading, reading)
                team.name_reading = reading

        before = {k: getattr(team, k, None) for k in updates if isinstance(getattr(team, k, None), (str, int, float, bool, type(None)))}
        team = await self._repo.update(team, **updates)
        after = {k: getattr(team, k, None) for k in before}
        for k, (old, new) in updates_reading.items():
            before[k], after[k] = old, new
        await self._emit(Ev.TEAM_UPDATED, team.id, before=before, after=after,
                         metadata={"fields": list(updates.keys()) + list(updates_reading)})
        return team

    async def delete_team(self, team_id: uuid.UUID, current_user: User) -> None:
        team = await self.get_team(team_id)
        if not self._is_owner(team, current_user):
            raise ForbiddenError("チームの削除はオーナーのみ実行できます")
        await self._repo.update(team, is_active=False)
        # タグの孤児掃除（ADR-0014）
        from app.services.tag_service import TagService
        await TagService(self._db).clear_entity("team", team_id)

    # ── メンバー管理 ──────────────────────────────────────────────────────────

    async def get_members(self, team_id: uuid.UUID) -> list[dict]:
        await self.get_team(team_id)
        members = await self._member_repo.get_active_members(team_id)
        formal = formal_consents(await grace_deadline(self._db))

        result = []
        for m in members:
            player = await self._db.scalar(select(Player).where(Player.id == m.player_id))
            user = None
            if player and player.user_id:
                user = await self._db.scalar(select(User).where(User.id == player.user_id))
            result.append({
                "id": m.id,
                "player_id": m.player_id,
                "user_id": player.user_id if player else None,
                "in_game_name": player.in_game_name if player else None,
                "username": user.username if user else None,
                "avatar_url": resign_stored_url(user.avatar_url) if user else None,
                "role": m.role.value,
                "jersey_number": m.jersey_number,
                "joined_at": m.joined_at,
                "is_active": True,
                "consent": m.consent,
                "formal": m.consent in formal,
            })
        return result

    async def add_member(self, *_args, **_kwargs) -> dict:
        """RC4: 所属を直接作る経路は残さない（招待に置き換えた。設計の 8.3）。"""
        raise GoneError(GONE_ADD_MEMBER)

    async def remove_member(
        self, team_id: uuid.UUID, player_id: uuid.UUID, current_user: User
    ) -> None:
        team = await self.get_team(team_id)
        member = await self._member_repo.find_active(team_id, player_id)
        if not member:
            raise NotFoundError("メンバーが見つかりません")

        # オーナー・キャプテン・本人のみ削除可
        current_player = await self._db.scalar(
            select(Player).where(Player.user_id == current_user.id)
        )
        is_self = current_player and current_player.id == player_id

        if not self._is_owner(team, current_user) and not is_self:
            role = await self._get_member_role(team_id, current_user.id)
            if role != MemberRole.CAPTAIN:
                raise ForbiddenError("この操作を行う権限がありません")

        # オーナーは脱退不可
        owner_player = await self._db.scalar(
            select(Player).where(Player.user_id == team.owner_id)
        )
        if owner_player and owner_player.id == player_id and not current_user.role.value == "admin":
            raise ForbiddenError("チームオーナーは脱退できません。先に所有権を移転してください")

        await self._member_repo.soft_delete(member)
        await self._emit(Ev.TEAM_MEMBER_REMOVED, team_id, after={"player_id": str(player_id)})
