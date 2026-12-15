"""参加者の情報（034）: 質問の設定の保存、回答の修正、運営用の参加者一覧と CSV。

確かめ方は entry_form.py に置き、ここは権限・行ロック・読み込み・監査だけを持つ。
"""
import csv
import io
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BusinessRuleError, ConflictError, ForbiddenError, NotFoundError
from app.core.redis import CacheKeys, RedisCache
from app.events import Ev, EventEnvelope, EventService
from app.models.discord import DiscordLink
from app.models.enums import MemberRole, RegistrationStatus, TournamentStatus
from app.models.player import Player
from app.models.roster import TournamentRosterEntry
from app.models.team import Team, TeamMember
from app.models.tournament import Tournament, TournamentRegistration
from app.models.user import User
from app.schemas.player import tracker_profile_url
from app.services import entry_form as ef
from app.services import tournament_staff as staff
from app.services.membership import formal_consents, grace_deadline

LIVE = (RegistrationStatus.PENDING, RegistrationStatus.APPROVED, RegistrationStatus.WAITLISTED)
CLOSED = (TournamentStatus.COMPLETED, TournamentStatus.CANCELLED)
VIEW_PERMS = {"registrations", "lineups"}  # 一覧は個人の情報が入るので、この 2 つだけ（16 章の 2）
FORM_VIEW_PERMS = {"info", "registrations", "lineups"}
JST = timezone(timedelta(hours=9))
STATUS_JA = {"pending": "審査中", "approved": "承認", "rejected": "却下", "withdrawn": "辞退", "waitlisted": "補欠"}
ROSTER_JA = {"invited": "招待中", "accepted": "参加"}
SLOT_JA = {"starter": "先発", "bench": "控え", "coach": "コーチ", "analyst": "アナリスト"}


def reading_or_none(value: str | None) -> str | None:
    return (value or "").strip() or None


def require_answers(form: dict | None, scope: str, answers: dict) -> None:
    lacking = ef.missing(form, scope, answers)
    if lacking:
        raise BusinessRuleError(f"答えていない必須の質問があります: {'、'.join(lacking)}")


async def lock_registration(db: AsyncSession, registration_id) -> TournamentRegistration | None:
    """ポイントの合計を数える前に申請の行を固定する。同じチームの承諾が同時に来ても上限を超えないように。"""
    return (await db.execute(select(TournamentRegistration).where(
        TournamentRegistration.id == registration_id).with_for_update())).scalar_one_or_none()


async def team_points(db: AsyncSession, form: dict | None, registration_id, *, exclude_entry_id=None) -> int:
    """名簿の参加済みの選手（先発と控え）の点数の合計。招待中の選手は数えない。"""
    q = select(TournamentRosterEntry.answers).where(
        TournamentRosterEntry.registration_id == registration_id, TournamentRosterEntry.status == "accepted")
    if exclude_entry_id is not None:
        q = q.where(TournamentRosterEntry.id != exclude_entry_id)
    return sum(ef.points_of(form, a) or 0 for a in (await db.execute(q)).scalars())


async def apply_accept(db: AsyncSession, t: Tournament, entry: TournamentRosterEntry, player: Player,
                       answers: dict | None, name_reading: str | None) -> None:
    """名簿の招待を承諾するときの回答と読み方。申請の行は呼ぶ側で固定しておく。"""
    form = t.entry_form
    new = ef.merge_answers(form, "member", entry.answers, answers, staff=False)
    require_answers(form, "member", new)
    reading = reading_or_none(name_reading)
    if reading:
        player.name_reading = reading
    if (form or {}).get("require_reading") and not player.name_reading:
        raise BusinessRuleError("選手名の読み方を入れてください")
    others = await team_points(db, form, entry.registration_id, exclude_entry_id=entry.id)
    ef.check_rank(form, t.rank_restriction, new, others=others)
    entry.answers = new


def _when(dt: datetime | None) -> str:
    return dt.astimezone(JST).strftime("%Y-%m-%d %H:%M") if dt else ""


def _text(v) -> str:
    if v is None:
        return ""
    if v is True:
        return "はい"
    return "、".join(v) if isinstance(v, list) else str(v)


def csv_cell(v) -> str:
    """表計算で式として動かないように、式の始まりになる文字の前に ' を付ける。"""
    s = _text(v)
    return f"'{s}" if s[:1] in ("=", "+", "-", "@", "\t", "\r") else s


def matches(team: dict, *, statuses: set[str] | None = None, checked_in: bool | None = None,
            unanswered: bool = False, over_cap: bool = False, q: str | None = None) -> bool:
    """一覧の絞り込み（画面の絞り込みと同じ意味）。検索に当たったチームは、選手を全員出す。"""
    if statuses and team["status"] not in statuses:
        return False
    if checked_in is not None and bool(team["checked_in_at"]) != checked_in:
        return False
    if unanswered and not team["missing_count"]:
        return False
    if over_cap and not team["over_cap"]:
        return False
    if q:
        needle = q.strip().lower()
        hay = [team["name"], team["reading"], team["tag"]]
        for p in team["players"]:
            hay += [p["name"], p["reading"], p["riot_id"]]
        return any(needle in (h or "").lower() for h in hay)
    return True


class ParticipantService:
    def __init__(self, db: AsyncSession, cache: RedisCache | None):
        self._db = db
        self._cache = cache

    async def _tournament(self, tournament_id) -> Tournament:
        t = await self._db.get(Tournament, tournament_id)
        if t is None:
            raise NotFoundError("大会", str(tournament_id))
        return t

    async def _emit(self, event_type: str, t: Tournament, *, before=None, after=None, metadata=None) -> None:
        await EventService(self._db).emit(EventEnvelope.build(
            type=event_type, entity_type="tournament", entity_id=t.id, producer="participants",
            before=before, after=after, metadata=metadata))

    # ── 質問の設定 ────────────────────────────────────────────────────────

    async def get_form(self, tournament_id, user: User | None) -> dict:
        t = await self._tournament(tournament_id)
        perms = await staff.permissions_of(self._db, t, user) if user else set()
        form = ef.visible_form(t.entry_form, staff=bool(perms & FORM_VIEW_PERMS))
        return {**form, "style": t.style, "roster_mode": t.roster_mode, "can_edit": "info" in perms}

    async def save_form(self, tournament_id, data: ef.EntryForm, style: str | None, user: User) -> dict:
        t = await self._tournament(tournament_id)
        await staff.require(self._db, t, user, "info", "参加の質問を変える権限がありません")
        answered: set[str] = set()
        for model in (TournamentRegistration, TournamentRosterEntry):
            answered |= set((await self._db.execute(select(func.jsonb_object_keys(model.answers)).where(
                model.tournament_id == t.id))).scalars())
        t.entry_form = ef.normalize_form(data, old=t.entry_form, answered_ids=answered, game=t.game.value,
                                         legacy=t.roster_mode == "legacy", rank_restriction=t.rank_restriction)
        if style:
            t.style = style
        await self._db.flush()
        await self._emit(Ev.TOURNAMENT_ENTRY_FORM_UPDATED, t, after={
            "style": t.style, "questions": len(t.entry_form["questions"]),
            "require_reading": t.entry_form["require_reading"]})
        if self._cache:
            await self._cache.delete(CacheKeys.TOURNAMENT_DETAIL.replace("{id}", str(t.id)))
        return await self.get_form(t.id, user)

    # ── 回答の修正 ────────────────────────────────────────────────────────

    async def _audit_answers(self, t: Tournament, scope: str, before: dict, after: dict, by: str, **ids) -> None:
        b, a = ef.changed_labels(t.entry_form, scope, before, after)
        if b or a:
            await self._emit(Ev.TOURNAMENT_ANSWERS_UPDATED, t, before=b, after=a,
                             metadata={"scope": scope, "by": by, **{k: str(v) for k, v in ids.items()}})

    async def update_team_answers(self, tournament_id, registration_id, answers: dict, user: User) -> dict:
        """代表は名簿の固定まで、`registrations` のスタッフはいつでも。運営の欄は運営だけ。"""
        t = await self._tournament(tournament_id)
        reg = await lock_registration(self._db, registration_id)
        if reg is None or reg.tournament_id != t.id:
            raise NotFoundError("参加登録", str(registration_id))
        is_staff = await staff.can(self._db, t, user, "registrations")
        if not is_staff:
            from app.services.tournament import TournamentService
            await TournamentService(self._db, self._cache)._require_team_authority(reg.team_id, user)
            self._require_open(t, reg)
        before = dict(reg.answers or {})
        new = ef.merge_answers(t.entry_form, "team", before, answers, staff=is_staff)
        if not is_staff:
            require_answers(t.entry_form, "team", new)
        reg.answers = new
        await self._db.flush()
        await self._audit_answers(t, "team", before, new, "staff" if is_staff else "team", registration_id=reg.id)
        return {"answers": ef.visible_answers(t.entry_form, "team", new, staff=is_staff),
                "missing": ef.missing(t.entry_form, "team", new)}

    async def update_member_answers(self, entry_id, answers: dict, user: User) -> dict:
        """本人は名簿の固定まで（範囲と上限を確かめる）、`registrations` のスタッフはいつでも（確かめない）。"""
        reg_id = await self._db.scalar(select(TournamentRosterEntry.registration_id).where(
            TournamentRosterEntry.id == entry_id))
        reg = await lock_registration(self._db, reg_id) if reg_id else None
        entry = (await self._db.execute(select(TournamentRosterEntry).where(
            TournamentRosterEntry.id == entry_id).with_for_update())).scalar_one_or_none()
        if entry is None or reg is None:
            raise NotFoundError("名簿の行", str(entry_id))
        t = await self._tournament(entry.tournament_id)
        is_staff = await staff.can(self._db, t, user, "registrations")
        if not is_staff:
            player = await self._db.scalar(select(Player).where(Player.user_id == user.id))
            if player is None or player.id != entry.player_id:
                raise ForbiddenError("自分の回答だけを直せます")
            if entry.status != "accepted":
                raise ConflictError("名簿への参加を承認してから答えてください")
            self._require_open(t, reg)
        form = t.entry_form
        before = dict(entry.answers or {})
        new = ef.merge_answers(form, "member", before, answers, staff=is_staff)
        if not is_staff:
            require_answers(form, "member", new)
            others = await team_points(self._db, form, reg.id, exclude_entry_id=entry.id)
            ef.check_rank(form, t.rank_restriction, new, others=others)
        entry.answers = new
        await self._db.flush()
        await self._audit_answers(t, "member", before, new, "staff" if is_staff else "self",
                                  registration_id=reg.id, entry_id=entry.id)
        return {"answers": ef.visible_answers(form, "member", new, staff=is_staff),
                "missing": ef.missing(form, "member", new), "points": ef.points_of(form, new)}

    @staticmethod
    def _require_open(t: Tournament, reg: TournamentRegistration) -> None:
        if t.status in CLOSED or reg.status not in LIVE:
            raise ConflictError("この参加登録の回答は直せません")
        if t.roster_locked_at is not None:
            raise ConflictError("名簿の固定の後は、回答の修正を運営に依頼してください")

    # ── 一覧と CSV ────────────────────────────────────────────────────────

    async def listing(self, tournament_id, user: User) -> dict:
        """1 回で全件を返す。チーム数によらず、決まった回数のクエリで読む。"""
        t = await self._tournament(tournament_id)
        perms = await staff.permissions_of(self._db, t, user)
        if not perms & VIEW_PERMS:
            raise ForbiddenError("参加者の一覧を見る権限がありません")
        form = t.entry_form
        regs = (await self._db.execute(
            select(TournamentRegistration, Team).join(Team, Team.id == TournamentRegistration.team_id)
            .where(TournamentRegistration.tournament_id == t.id)
            .order_by(TournamentRegistration.seed.asc().nulls_last(), TournamentRegistration.registered_at))).all()
        team_ids = [team.id for _, team in regs]
        entries = (await self._db.execute(
            select(TournamentRosterEntry, Player).join(Player, Player.id == TournamentRosterEntry.player_id)
            .where(TournamentRosterEntry.tournament_id == t.id,
                   TournamentRosterEntry.status.in_(("invited", "accepted")))
            .order_by(case((TournamentRosterEntry.default_slot == "starter", 0), else_=1),
                      TournamentRosterEntry.invited_at))).all()
        coaches = (await self._db.execute(
            select(TeamMember, Player).join(Player, Player.id == TeamMember.player_id)
            .where(TeamMember.team_id.in_(team_ids), TeamMember.left_at.is_(None),
                   TeamMember.role.in_((MemberRole.COACH, MemberRole.ANALYST)),
                   TeamMember.consent.in_(formal_consents(await grace_deadline(self._db))))
            .order_by(TeamMember.joined_at))).all() if team_ids else []
        owner_ids = {team.owner_id for _, team in regs}
        user_ids = owner_ids | {p.user_id for _, p in [*entries, *coaches] if p.user_id}
        users, links, owner_discord = {}, {}, {}
        if user_ids:
            users = {u.id: u for u in (await self._db.execute(select(User).where(User.id.in_(user_ids)))).scalars()}
            links = dict((await self._db.execute(select(DiscordLink.user_id, DiscordLink.discord_username).where(
                DiscordLink.user_id.in_(user_ids)))).all())
            owner_discord = dict((await self._db.execute(select(Player.user_id, Player.discord_id).where(
                Player.user_id.in_(owner_ids)))).all())

        def discord(user_id, own: str | None) -> str | None:
            return links.get(user_id) or own

        by_reg: dict = {}
        for e, p in entries:
            by_reg.setdefault(e.registration_id, []).append({
                "entry_id": str(e.id), "player_id": str(p.id), "slot": e.default_slot, "status": e.status,
                "name": p.in_game_name, "reading": p.name_reading, "riot_id": p.riot_id,
                "tracker_url": tracker_profile_url(p.game.value, p.riot_gamename, p.riot_tagline),
                "rank": p.rank, "twitter": p.twitter_handle, "twitch": p.twitch_handle,
                "discord": discord(p.user_id, p.discord_id),
                "answers": ef.visible_answers(form, "member", e.answers, staff=True),
                "missing": ef.missing(form, "member", e.answers) if e.status == "accepted" else [],
                "points": ef.points_of(form, e.answers) if e.status == "accepted" else None,
            })
        by_team: dict = {}
        for m, p in coaches:
            by_team.setdefault(m.team_id, []).append({
                "player_id": str(p.id), "role": m.role.value, "name": p.in_game_name, "reading": p.name_reading,
                "discord": discord(p.user_id, p.discord_id)})

        uses_points = ef.points_of(form, {}) is not None
        cap = ef.team_cap(form) if uses_points else None
        teams = []
        for reg, team in regs:
            players = by_reg.get(reg.id, [])
            total = sum(p["points"] or 0 for p in players) if uses_points else None
            team_missing = ef.missing(form, "team", reg.answers)
            owner = users.get(team.owner_id)
            teams.append({
                "registration_id": str(reg.id), "team_id": str(team.id), "seed": reg.seed, "name": team.name,
                "reading": team.name_reading, "tag": team.tag, "logo_url": team.logo_url,
                "status": reg.status.value, "registered_at": reg.registered_at, "checked_in_at": reg.checked_in_at,
                "notes": reg.notes,
                "representative": {"user_id": str(owner.id), "username": owner.username,
                                   "discord": discord(owner.id, owner_discord.get(owner.id))} if owner else None,
                "answers": ef.visible_answers(form, "team", reg.answers, staff=True), "missing": team_missing,
                "missing_count": len(team_missing) + sum(len(p["missing"]) for p in players),
                "points": total, "cap": cap, "over_cap": cap is not None and (total or 0) > cap,
                "players": players, "staff_members": by_team.get(team.id, []),
            })
        return {"tournament": {"id": str(t.id), "name": t.name, "game": t.game.value, "style": t.style,
                               "status": t.status.value, "roster_mode": t.roster_mode,
                               "roster_locked_at": t.roster_locked_at},
                "form": ef.visible_form(form, staff=True), "teams": teams,
                "can_edit": "registrations" in perms, "can_export": "registrations" in perms}

    async def export_csv(self, tournament_id, user: User, **filters) -> tuple[str, str]:
        t = await self._tournament(tournament_id)
        await staff.require(self._db, t, user, "registrations", "参加者の一覧を書き出す権限がありません")
        data = await self.listing(tournament_id, user)
        teams = [team for team in data["teams"] if matches(team, **filters)]
        team_qs, member_qs = ef.questions(data["form"], "team"), ef.questions(data["form"], "member")
        head = (["シード", "チーム名", "チーム名の読み方", "略称", "状態", "申請日時", "チェックイン", "代表", "代表の Discord"]
                + [q["label"] for q in team_qs] + ["ポイントの合計", "上限", "未回答", "申請メモ"]
                + ["先発・控え・コーチ", "名簿の状態", "選手名", "選手名の読み方", "Riot ID", "Tracker", "ランク", "X", "Twitch",
                   "Discord"] + [q["label"] for q in member_qs] + ["ポイント"])
        rows = []
        for team in teams:
            rep = team["representative"] or {}
            base = ([team["seed"], team["name"], team["reading"], team["tag"], STATUS_JA.get(team["status"]),
                     _when(team["registered_at"]), _when(team["checked_in_at"]), rep.get("username"),
                     rep.get("discord")] + [team["answers"].get(q["id"]) for q in team_qs]
                    + [team["points"], team["cap"], team["missing_count"], team["notes"]])
            people = [[SLOT_JA[p["slot"]], ROSTER_JA[p["status"]], p["name"], p["reading"], p["riot_id"],
                       p["tracker_url"], p["rank"], p["twitter"], p["twitch"], p["discord"]]
                      + [p["answers"].get(q["id"]) for q in member_qs] + [p["points"]] for p in team["players"]]
            people += [[SLOT_JA[c["role"]], "", c["name"], c["reading"], "", "", "", "", "", c["discord"]]
                       + [None] * len(member_qs) + [None] for c in team["staff_members"]]
            rows += [base + person for person in people] or [base]
        buf = io.StringIO()
        writer = csv.writer(buf, lineterminator="\r\n")
        writer.writerow(head)
        writer.writerows([[csv_cell(v) for v in row] for row in rows])
        await self._emit(Ev.TOURNAMENT_PARTICIPANTS_EXPORTED, t, after={
            "rows": len(rows), "teams": len(teams),
            "filters": {k: (sorted(v) if isinstance(v, set) else v) for k, v in filters.items() if v not in (None, False, "")}})
        return f"participants-{t.id.hex[:8]}.csv", "﻿" + buf.getvalue()
