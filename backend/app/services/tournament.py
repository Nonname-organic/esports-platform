import math
import uuid
from datetime import datetime, timezone
from itertools import combinations

from sqlalchemy import inspect as sa_inspect, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import BusinessRuleError, ConflictError, ForbiddenError, NotFoundError
from app.core.redis import CacheKeys, CacheTTL, RedisCache
from app.models.enums import (
    MatchStatus,
    RegistrationStatus,
    TournamentFormat,
    TournamentStatus,
    UserRole,
)
from app.models.match import Match
from app.models.tournament import Tournament
from app.models.user import User
from app.repositories.tournament import RankingRepository, TournamentRepository
from app.schemas.tournament import (
    BracketMatch,
    BracketMatchTeam,
    BracketResponse,
    TournamentCreate,
    TournamentUpdate,
)
from app.core.storage import resign_stored_url
from app.events import Ev, EventEnvelope, EventService
from app.services.membership import formal_clause
from app.services.roster import (
    CLOSED,
    NOT_STARTED,
    closed_tournament_guard,
    is_legacy,
    lock_roster,
    record_correction,
)


def guard_status_change(tournament, new_status, user) -> None:
    """完了・中止した大会の状態は管理者だけが変える（Q15。主催者が戻して訂正の規則を避けられないように）。
    legacy の大会を開催中にしない。未開始の legacy の大会を完了にしない（Q01・Q18）。"""
    if new_status == tournament.status:
        return
    if tournament.status in CLOSED and user.role != UserRole.ADMIN:
        raise ConflictError("完了・中止した大会の状態は、管理者だけが変更できます")
    if not is_legacy(tournament):
        return
    if new_status == TournamentStatus.ONGOING:
        raise ConflictError("この大会は名簿の無い旧方式（legacy）のため開催中にできません。"
                            "未開始のうちに名簿の方式へ切り替えてください")
    if new_status == TournamentStatus.COMPLETED and tournament.status in NOT_STARTED:
        raise ConflictError("始まっていない旧方式（legacy）の大会は完了にできません。中止にしてください")
from app.services.registration_lottery import APPROVAL_MODE_LOTTERY, run_registration_lottery
from app.services import tournament_staff as staff


def _is_scalar(v) -> bool:
    # 日時も残す（ログに「開始日時: 前 → 後」を出すため）
    return isinstance(v, (str, int, float, bool, datetime)) or v is None or hasattr(v, "value")


def _scalar(v):
    """イベント payload 用にスカラー化（Enum は .value、Decimal/日時は str）。"""
    if v is None or isinstance(v, (str, int, float, bool)):
        return v
    if hasattr(v, "value"):  # Enum
        return v.value
    return str(v)


def bracket_scores(match) -> dict[str, int | None]:
    """ブラケットに出すスコアを決める。BracketMatch へそのまま展開して使う。

    スコアはマップ単位(MatchGame)にしか無い。BO1 ならそのマップのラウンド数、
    BO3以上なら取ったマップ数を出すのが観戦者の期待に合う。
    まだ1マップも終わっていない試合は None にして、何も出さない。
    """
    empty = {"team1_score": None, "team2_score": None}

    # 未ロードの関連に触ると、非同期セッションでは遅延読み込みが走って
    # MissingGreenlet になる。読み込まれていなければスコア無しとして扱う
    state = sa_inspect(match, raiseerr=False)
    if state is not None and "games" in state.unloaded:
        return empty

    games = list(getattr(match, "games", None) or [])
    if not games:
        return empty

    fmt = getattr(match.format, "value", match.format) or "BO1"
    if str(fmt).upper() == "BO1":
        game = games[0]
        return {"team1_score": game.team1_score, "team2_score": game.team2_score}

    team1 = sum(1 for g in games if g.winner_id and g.winner_id == match.team1_id)
    team2 = sum(1 for g in games if g.winner_id and g.winner_id == match.team2_id)
    if team1 == 0 and team2 == 0:
        return empty
    return {"team1_score": team1, "team2_score": team2}


# ラウンド別BOの指定キー。終盤から数えた位置で持つ（決勝=0, 準決勝=1, 準々決勝=2）。
# 参加チーム数が変わっても「決勝だけBO3」の意味が変わらないようにするため、
# ラウンド番号ではなく終盤からの距離で表す。
BO_ROUND_KEYS = {"final": 0, "semifinal": 1, "quarterfinal": 2}

# 生きている参加登録（辞退・見送り以外）と、チームが自分で辞退できる大会の段階（組み合わせの生成前）
LIVE_REGISTRATION = (RegistrationStatus.PENDING, RegistrationStatus.APPROVED, RegistrationStatus.WAITLISTED)
WITHDRAWABLE_STAGES = (
    TournamentStatus.REGISTRATION_OPEN, TournamentStatus.REGISTRATION_CLOSED, TournamentStatus.CHECK_IN,
)


def resolve_bo_format(tournament, round_number: int, rounds_count: int,
                      default: str = "BO3") -> str:
    """そのラウンドで使うBO形式を決める。

    rules には次の形で入る:
        {"bo_format": "BO1", "bo_overrides": {"final": "BO3", "semifinal": "BO3"}}

    「決勝のみBO3」は final だけ、「準決勝からBO3」は final と semifinal の
    両方を指定する。ラウンドごとの指定だけで両方を表せるので、
    「以降」のような別概念は持たせない。

    指定が無いラウンドは bo_format（無ければ default）になる。
    参加チーム数が少なく該当ラウンドが存在しない場合は、単に無視される。
    """
    rules = tournament.rules or {}
    base = rules.get("bo_format") or default
    overrides = rules.get("bo_overrides")
    if not isinstance(overrides, dict):
        return base

    # 終盤からの距離（決勝 = 0, 準決勝 = 1, 準々決勝 = 2）
    from_end = rounds_count - round_number
    for key, offset in BO_ROUND_KEYS.items():
        if offset == from_end and overrides.get(key):
            return overrides[key]
    return base


class TournamentService:
    def __init__(self, db: AsyncSession, cache: RedisCache):
        self._repo = TournamentRepository(db)
        self._ranking_repo = RankingRepository(db)
        self._cache = cache
        self._db = db

    async def _emit(self, event_type: str, entity_id, *, before=None, after=None, metadata=None) -> None:
        """ドメインイベントを同一Txで記録（ADR-0008）。actor/trace はコンテキストが自動補完。"""
        await EventService(self._db).emit(EventEnvelope.build(
            type=event_type, entity_type="tournament", entity_id=entity_id,
            producer="tournament", before=before, after=after, metadata=metadata,
        ))

    async def create(self, data: TournamentCreate, organizer: User) -> Tournament:
        import re
        slug_base = re.sub(r"[^\w\s-]", "", data.name.lower()).strip()
        slug_base = re.sub(r"[\s_-]+", "-", slug_base) or "tournament"
        slug = slug_base
        counter = 1
        while True:
            existing = await self._db.execute(
                __import__("sqlalchemy").select(Tournament).where(Tournament.slug == slug)
            )
            if not existing.scalar_one_or_none():
                break
            slug = f"{slug_base}-{counter}"
            counter += 1

        fields = data.model_dump(exclude_none=True)
        # 作成画面は公開設定を rules.visibility にだけ入れて送る。列へ写さないと
        # 「非公開」を選んでも一覧・検索に出てしまう
        requested = fields.pop("visibility", None) or (data.rules or {}).get("visibility")
        fields["visibility"] = requested if requested in ("public", "limited", "private") else "public"
        # 034: 種類を指定されたら、そのひな形の質問を最初から入れる（主催者が後から変えられる）
        if data.style:
            from app.services.entry_form import preset
            fields["entry_form"] = preset(data.style, game=data.game.value)
        rank_points = fields.pop("rank_points", None)
        if rank_points is not None:
            from app.services.entry_form import with_rank_points
            fields["entry_form"] = with_rank_points(fields.get("entry_form"), rank_points, game=data.game.value,
                                                    rank_restriction=data.rank_restriction)

        tournament = await self._repo.create(
            **fields,
            slug=slug,
            organizer_id=organizer.id,
        )
        await self._emit(Ev.TOURNAMENT_CREATED, tournament.id, after={
            "name": tournament.name,
            "game": tournament.game.value if hasattr(tournament.game, "value") else str(tournament.game),
            "format": tournament.format.value if hasattr(tournament.format, "value") else str(tournament.format),
        })
        await self._cache.delete_pattern("cache:tournament:list:*")
        return tournament

    async def get_detail(self, tournament_id: uuid.UUID) -> Tournament:
        cache_key = CacheKeys.TOURNAMENT_DETAIL.replace("{id}", str(tournament_id))
        cached = await self._cache.get(cache_key)
        if cached:
            return cached  # type: ignore[return-value]

        tournament = await self._repo.get_with_details(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        return tournament

    @staticmethod
    def _limit_to_permissions(tournament, update_data: dict, perms: set[str]) -> dict:
        """スタッフの編集を任された範囲に絞る。デザイン（rules.bracket_theme）は bracket、ほかは info、状態は status。"""
        stored = tournament.rules or {}
        if "info" not in perms:
            # デザインだけを任された: 送られた rules のデザインだけを、保存済みの rules に重ねる
            if set(update_data) - {"rules"}:
                raise ForbiddenError("この大会で変えられるのはトーナメント表のデザインだけです")
            theme = (update_data.get("rules") or {}).get("bracket_theme")
            update_data = {"rules": {**stored, "bracket_theme": theme}}
        elif "bracket" not in perms and isinstance(update_data.get("rules"), dict):
            # デザインは任されていない: 保存済みのデザインのまま
            rules = {k: v for k, v in update_data["rules"].items() if k != "bracket_theme"}
            if stored.get("bracket_theme") is not None:
                rules["bracket_theme"] = stored["bracket_theme"]
            update_data["rules"] = rules
        if ("status" in update_data and TournamentStatus(update_data["status"]) != tournament.status
                and "status" not in perms):
            raise ForbiddenError("大会の状態を変える権限がありません")
        return update_data

    async def update(
        self, tournament_id: uuid.UUID, data: TournamentUpdate, current_user: User
    ) -> Tournament:
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))

        perms = await staff.permissions_of(self._db, tournament, current_user)
        if not perms & {"info", "bracket"}:
            raise ForbiddenError("この大会を編集する権限がありません")

        update_data = data.model_dump(exclude_none=True)
        update_data = self._limit_to_permissions(tournament, update_data, perms)
        if "status" in update_data:
            guard_status_change(tournament, TournamentStatus(update_data["status"]), current_user)
        # 変更対象フィールドのスカラー値のみ before に記録（差分・PII非対象 / ADR-0008）
        keys = [k for k in update_data if _is_scalar(getattr(tournament, k, None))]
        before = {k: _scalar(getattr(tournament, k, None)) for k in keys}
        tournament = await self._repo.update(tournament, **update_data)
        after = {k: _scalar(getattr(tournament, k, None)) for k in keys}
        await self._emit(Ev.TOURNAMENT_UPDATED, tournament.id, before=before, after=after,
                         metadata={"fields": list(update_data.keys())})

        if tournament.status == TournamentStatus.ONGOING:
            await lock_roster(self._db, tournament)  # Q17

        # 受付終了後に抽選へ切り替えた場合はその場で抽選する。
        # 抽選は「受付終了へ遷移した瞬間」に走るため、既に受付終了済みの大会を
        # 後から抽選に変えても実行される機会が無くなってしまうのを防ぐ。
        if (tournament.approval_mode == APPROVAL_MODE_LOTTERY
                and tournament.status == TournamentStatus.REGISTRATION_CLOSED):
            await run_registration_lottery(self._db, tournament, self._cache)

        await self._cache.delete(
            CacheKeys.TOURNAMENT_DETAIL.replace("{id}", str(tournament_id))
        )
        await self._cache.delete_pattern("cache:tournament:list:*")
        return tournament

    async def _require_team_authority(self, team_id: uuid.UUID, user: User) -> None:
        """申請できるのは、そのチームのオーナーかキャプテンだけ。

        大会参加はチームとしての約束なので、一般メンバーや無関係の
        ログインユーザーが勝手に申し込めないようにする。
        """
        from app.models.enums import MemberRole
        from app.models.player import Player
        from app.models.team import Team, TeamMember

        team = await self._db.get(Team, team_id)
        if not team or not team.is_active:
            raise NotFoundError("チーム", str(team_id))
        if team.owner_id == user.id or user.role == UserRole.ADMIN:
            return

        role = (await self._db.execute(
            select(TeamMember.role)
            .join(Player, Player.id == TeamMember.player_id)
            .where(
                TeamMember.team_id == team_id,
                Player.user_id == user.id,
                TeamMember.left_at.is_(None),
                await formal_clause(self._db),
            )
        )).scalar_one_or_none()
        if role != MemberRole.CAPTAIN:
            raise ForbiddenError(
                "参加申請できるのはチームのオーナーまたはキャプテンだけです"
            )

    async def register_team(
        self, tournament_id: uuid.UUID, team_id: uuid.UUID, notes: str | None,
        current_user: User, *, answers: dict | None = None, team_name_reading: str | None = None,
    ) -> RegistrationStatus:
        """チームの参加申請。確定した申請ステータスを返す。

        approval_mode:
          manual  : 審査中(pending)で溜め、主催者が個別に承認/却下する
          auto    : 先着順で即時承認。定員に達した後は補欠(waitlisted)で受け付ける
          lottery : 抽選。受付中は審査中のままで、受付終了時に無作為抽選する
        """
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))

        if tournament.status != TournamentStatus.REGISTRATION_OPEN:
            raise BusinessRuleError("現在参加申請を受け付けていません")

        # 申請できる立場かどうかは、書き込みの前・重複判定の前に確かめる
        await self._require_team_authority(team_id, current_user)

        existing = await self._repo.get_registration(tournament_id, team_id)
        if existing:
            raise BusinessRuleError("既に参加申請済みです")

        registered_count = await self._repo.get_registered_teams_count(tournament_id)
        is_full = registered_count >= tournament.max_teams

        if tournament.approval_mode == "auto":
            status = RegistrationStatus.WAITLISTED if is_full else RegistrationStatus.APPROVED
        elif tournament.approval_mode == APPROVAL_MODE_LOTTERY:
            # 抽選は受付終了時にまとめて行うため、受付中は定員で締め切らない
            status = RegistrationStatus.PENDING
        else:
            # 手動承認: 承認済みが定員に達していたら新規申請を受け付けない（従来動作）
            if is_full:
                raise BusinessRuleError("参加チームが上限に達しています")
            status = RegistrationStatus.PENDING

        # 034: チームへの質問の回答と、チーム名の読み方（チームに保存し、次の大会でも使う）
        from app.models.team import Team
        from app.services import entry_form as ef
        from app.services.participants import reading_or_none, require_answers
        form = tournament.entry_form
        team_answers = ef.merge_answers(form, "team", {}, answers, staff=False)
        require_answers(form, "team", team_answers)
        team = await self._db.get(Team, team_id)
        if reading_or_none(team_name_reading):
            team.name_reading = reading_or_none(team_name_reading)
        if (form or {}).get("require_reading") and not team.name_reading:
            raise BusinessRuleError("チーム名の読み方を入れてください")

        reg = await self._repo.create_registration(tournament_id, team_id, notes, status=status)
        reg.answers = team_answers

        if status == RegistrationStatus.APPROVED:
            await self._emit(
                Ev.TOURNAMENT_REGISTRATION_APPROVED, tournament_id,
                after={"registration_id": str(reg.id), "team_id": str(team_id), "auto_approved": True},
            )
            # 主催者の承認・抽選の当選と同じ「参加確定のお知らせ」をチームの全員へ送る
            from app.services.registration_notifier import notify_registration_approved
            await notify_registration_approved(self._db, self._cache, tournament, team_id)
        return status

    async def withdraw(self, tournament_id: uuid.UUID, current_user: User) -> RegistrationStatus:
        """自チームの参加申請を取り下げる（チームのオーナー・キャプテン、ブラケット生成前のみ）。

        生成後に抜けると組み合わせが崩れるため、その段階では主催者に任せる。
        """
        from app.api.v1.tournaments import _user_registration

        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        reg = await _user_registration(self._db, tournament_id, current_user)
        if not reg or reg.status not in LIVE_REGISTRATION:
            raise NotFoundError("登録", "取り下げられる参加申請がありません")
        await self._require_team_authority(reg.team_id, current_user)
        if tournament.status not in WITHDRAWABLE_STAGES or await self._repo.get_brackets_with_matches(tournament_id):
            raise BusinessRuleError("組み合わせの生成後は辞退できません。主催者に連絡してください")

        before = reg.status.value
        reg = await self._repo.update_registration_status(reg, RegistrationStatus.WITHDRAWN)
        await self._emit(Ev.TOURNAMENT_REGISTRATION_WITHDRAWN, tournament_id, before={"status": before},
                         after={"registration_id": str(reg.id), "team_id": str(reg.team_id)})
        await self._cache.delete(CacheKeys.TOURNAMENT_DETAIL.replace("{id}", str(tournament_id)))
        return reg.status

    async def generate_bracket(
        self, tournament_id: uuid.UUID, current_user: User
    ) -> BracketResponse:
        tournament = await self._repo.get_with_details(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))

        await staff.require(self._db, tournament, current_user, "bracket", "ブラケット生成の権限がありません")

        # 受付終了/チェックイン/開催中で生成可能。
        # 日程ベースの自動ステータス更新により受付終了→開催中へ即遷移し得るため、
        # 開催中も許可する（フロントの生成ボタン活性条件と一致させる）。
        if tournament.status not in (
            TournamentStatus.REGISTRATION_CLOSED,
            TournamentStatus.CHECK_IN,
            TournamentStatus.ONGOING,
        ):
            raise BusinessRuleError("参加受付終了後にブラケットを生成してください")

        # 冪等性: 既にブラケットが生成済みなら重複生成しない（二重クリック/再訪対策）。
        existing = await self._repo.get_brackets_with_matches(tournament_id)
        if existing:
            raise BusinessRuleError(
                "ブラケットは既に生成されています。再生成が必要な場合は既存のブラケットを削除してください"
            )

        registrations = await self._repo.get_approved_registrations(tournament_id)
        if len(registrations) < tournament.min_teams:
            raise BusinessRuleError(
                f"ブラケット生成には最低{tournament.min_teams}チームの参加承認が必要です"
            )

        if tournament.format == TournamentFormat.SINGLE_ELIMINATION:
            result = await self._generate_single_elimination(tournament, registrations)
        elif tournament.format == TournamentFormat.DOUBLE_ELIMINATION:
            result = await self._generate_double_elimination(tournament, registrations)
        elif tournament.format == TournamentFormat.ROUND_ROBIN:
            result = await self._generate_round_robin(tournament, registrations)
        else:
            raise BusinessRuleError(f"{tournament.format} のブラケット自動生成は未対応です")

        await self._emit(Ev.TOURNAMENT_BRACKET_GENERATED, tournament.id, after={
            "format": _scalar(tournament.format),
            "teams": len(registrations),
        })
        return result

    async def _generate_single_elimination(
        self, tournament: Tournament, registrations: list
    ) -> BracketResponse:
        teams = [reg.team for reg in registrations]
        n = len(teams)
        rounds_count = math.ceil(math.log2(n))
        total_slots = 2**rounds_count

        # バイ（不戦勝）の処理: チーム数が2の累乗でない場合
        byes = total_slots - n
        padded_teams = teams + [None] * byes

        matches_by_round: dict[int, list] = {}
        created_matches: list[Match] = []

        # ラウンド1のブラケット作成
        bracket_r1 = await self._repo.create_brackets(
            tournament.id,
            [
                {
                    "round_number": 1,
                    "bracket_type": "winners",
                    "created_at": datetime.now(timezone.utc),
                }
            ],
        )

        match_number = 1
        round1_matches = []
        for i in range(0, len(padded_teams), 2):
            t1 = padded_teams[i]
            t2 = padded_teams[i + 1] if i + 1 < len(padded_teams) else None
            match = Match(
                tournament_id=tournament.id,
                bracket_id=bracket_r1[0].id,
                team1_id=t1.id if t1 else None,
                team2_id=t2.id if t2 else None,
                winner_id=t1.id if t2 is None and t1 else None,  # バイ
                format=resolve_bo_format(tournament, 1, rounds_count),
                status=MatchStatus.SCHEDULED if t2 else MatchStatus.COMPLETED,
                round_number=1,
                match_number=match_number,
            )
            self._db.add(match)
            round1_matches.append(match)
            match_number += 1

        await self._db.flush()
        matches_by_round[1] = round1_matches

        # 後続ラウンドのプレースホルダー作成
        prev_matches = round1_matches
        for r in range(2, rounds_count + 1):
            bracket = await self._repo.create_brackets(
                tournament.id,
                [
                    {
                        "round_number": r,
                        "bracket_type": "winners",
                        "created_at": datetime.now(timezone.utc),
                    }
                ],
            )
            round_matches = []
            for i in range(0, len(prev_matches), 2):
                match = Match(
                    tournament_id=tournament.id,
                    bracket_id=bracket[0].id,
                    format=resolve_bo_format(tournament, r, rounds_count),
                    status=MatchStatus.SCHEDULED,
                    round_number=r,
                    match_number=i // 2 + 1,
                )
                self._db.add(match)
                round_matches.append(match)
            await self._db.flush()

            # 前ラウンドのnext_match_idを設定
            for j, m in enumerate(prev_matches):
                m.next_match_id = round_matches[j // 2].id
            await self._db.flush()

            matches_by_round[r] = round_matches
            prev_matches = round_matches

        # レスポンス構築
        rounds = {}
        for round_num, matches in matches_by_round.items():
            rounds[round_num] = [
                BracketMatch(
                    id=str(m.id),
                    round_number=m.round_number,
                    match_number=m.match_number,
                    team1=BracketMatchTeam(
                        id=str(m.team1_id) if m.team1_id else None,
                        name=None, tag=None, logo_url=None,
                    ) if m.team1_id else None,
                    team2=BracketMatchTeam(
                        id=str(m.team2_id) if m.team2_id else None,
                        name=None, tag=None, logo_url=None,
                    ) if m.team2_id else None,
                    winner_id=str(m.winner_id) if m.winner_id else None,
                    status=m.status.value,
                    stream_url=m.stream_url,
                    scheduled_at=None,
                )
                for m in matches
            ]

        await self._cache.delete(
            CacheKeys.BRACKET.replace("{tournament_id}", str(tournament.id))
        )
        return BracketResponse(
            tournament_id=str(tournament.id),
            format=tournament.format,
            rounds=rounds,
        )

    async def _generate_double_elimination(
        self, tournament: Tournament, registrations: list
    ) -> BracketResponse:
        """ダブルエリミネーションのブラケットを生成する。

        構造（S = チーム数, R = log2(S)）:
          Winners: R ラウンド。敗者は Losers の対応ラウンドへ落ちる
          Losers : 2(R-1) ラウンド。奇数ラウンドはLB内部戦、偶数ラウンドで
                   Winners の敗者を受け入れる。再戦をなるべく避けるため
                   Winners 敗者は逆順で配置する
          Grand Final: Winners 優勝 vs Losers 優勝の1試合
                   （コミュニティ大会向けにブラケットリセットは行わない）

        バイ（不戦勝）を Losers 側へ連鎖させる処理は複雑でバグの温床に
        なるため、チーム数が2の累乗の場合のみ生成を許可する。
        """
        teams = [reg.team for reg in registrations]
        n = len(teams)
        if n < 4 or (n & (n - 1)) != 0:
            raise BusinessRuleError(
                "ダブルエリミネーションは4・8・16・32チームなど2の累乗の"
                f"チーム数で生成できます（現在の承認チーム数: {n}）"
            )

        rounds_count = int(math.log2(n))
        bo_format = tournament.rules.get("bo_format", "BO3") if tournament.rules else "BO3"
        now = datetime.now(timezone.utc)

        # ラウンド別BOは、ダブルエリミではグランドファイナルにだけ適用する。
        # Winners/Losers は進行が一直線でないため「準決勝」の対応付けが
        # 一意に決まらず、取り違えると意図しない試合数になるため。
        grand_final_bo = (tournament.rules or {}).get("bo_overrides", {}).get("final")             if isinstance((tournament.rules or {}).get("bo_overrides"), dict) else None

        async def create_round(round_number: int, bracket_type: str, count: int) -> list[Match]:
            bracket = await self._repo.create_brackets(
                tournament.id,
                [{"round_number": round_number, "bracket_type": bracket_type,
                  "created_at": now}],
            )
            round_bo = grand_final_bo if (bracket_type == "grand_final" and grand_final_bo) else bo_format
            matches = []
            for i in range(count):
                match = Match(
                    tournament_id=tournament.id,
                    bracket_id=bracket[0].id,
                    format=round_bo,
                    status=MatchStatus.SCHEDULED,
                    round_number=round_number,
                    match_number=i + 1,
                )
                self._db.add(match)
                matches.append(match)
            await self._db.flush()
            return matches

        # ── Winners（round_number 1..R） ─────────────────────────────────────
        winners: list[list[Match]] = []
        for r in range(1, rounds_count + 1):
            winners.append(await create_round(r, "winners", n // (2 ** r)))
        # 1回戦にチームを配置
        for i, match in enumerate(winners[0]):
            match.team1_id = teams[2 * i].id
            match.team2_id = teams[2 * i + 1].id
        # Winners 内の勝者配線
        for r in range(len(winners) - 1):
            for i, match in enumerate(winners[r]):
                match.next_match_id = winners[r + 1][i // 2].id

        # ── Losers（round_number R+1 .. R+2(R-1)） ──────────────────────────
        losers: list[list[Match]] = []
        lb_rounds = 2 * (rounds_count - 1)
        for l in range(1, lb_rounds + 1):
            depth = (l + 1) // 2 + 1  # l=1,2→2 / l=3,4→3 …
            losers.append(await create_round(rounds_count + l, "losers", n // (2 ** depth)))

        # Losers 内の勝者配線: 奇数(内部戦)→同じ位置、偶数(受入戦)→半分に集約
        for l in range(1, lb_rounds):  # 1..lb_rounds-1 → l+1 へ
            src, dst = losers[l - 1], losers[l]
            for i, match in enumerate(src):
                if l % 2 == 1:  # 内部戦 → 同数の受入戦へ1対1
                    match.next_match_id = dst[i].id
                else:  # 受入戦 → 内部戦へ2勝者→1試合
                    match.next_match_id = dst[i // 2].id

        # Winners 敗者の落下先
        for i, match in enumerate(winners[0]):  # R1: 2敗者→LB1試合
            match.loser_next_match_id = losers[0][i // 2].id
        for r in range(2, rounds_count + 1):  # R2以降: 対応する受入戦へ逆順配置
            dst = losers[2 * (r - 1) - 1]
            src = winners[r - 1]
            for i, match in enumerate(src):
                match.loser_next_match_id = dst[len(src) - 1 - i].id

        # ── Grand Final（round_number 3R-1） ────────────────────────────────
        grand_final = await create_round(3 * rounds_count - 1, "grand_final", 1)
        winners[-1][0].next_match_id = grand_final[0].id
        losers[-1][0].next_match_id = grand_final[0].id

        await self._db.flush()
        await self._cache.delete(
            CacheKeys.BRACKET.replace("{tournament_id}", str(tournament.id))
        )
        return await self.get_bracket(tournament.id)

    async def _generate_round_robin(
        self, tournament: Tournament, registrations: list
    ) -> BracketResponse:
        teams = [reg.team for reg in registrations]
        bracket = await self._repo.create_brackets(
            tournament.id,
            [
                {
                    "round_number": 1,
                    "bracket_type": "winners",
                    "created_at": datetime.now(timezone.utc),
                }
            ],
        )

        matches_by_round: dict[int, list] = {1: []}
        match_number = 1
        for t1, t2 in combinations(teams, 2):
            match = Match(
                tournament_id=tournament.id,
                bracket_id=bracket[0].id,
                team1_id=t1.id,
                team2_id=t2.id,
                format=tournament.rules.get("bo_format", "BO1") if tournament.rules else "BO1",
                status=MatchStatus.SCHEDULED,
                round_number=1,
                match_number=match_number,
            )
            self._db.add(match)
            matches_by_round[1].append(match)
            match_number += 1

        await self._db.flush()
        return BracketResponse(
            tournament_id=str(tournament.id),
            format=tournament.format,
            rounds={
                1: [
                    BracketMatch(
                        id=str(m.id),
                        round_number=1,
                        match_number=m.match_number,
                        team1=None, team2=None,
                        winner_id=None,
                        status=m.status.value,
                        stream_url=m.stream_url,
                        scheduled_at=None,
                    )
                    for m in matches_by_round[1]
                ]
            },
        )

    async def get_my_tournaments(self, organizer_id: uuid.UUID) -> list[Tournament]:
        return await self._repo.list_by_organizer(organizer_id)

    async def delete(self, tournament_id: uuid.UUID, current_user: User) -> None:
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        if current_user.role != UserRole.ADMIN and tournament.organizer_id != current_user.id:
            raise ForbiddenError("この大会を削除する権限がありません")
        if tournament.status == TournamentStatus.ONGOING:
            raise BusinessRuleError("開催中の大会は削除できません")
        await self._repo.delete(tournament)
        await self._cache.delete_pattern("cache:tournament:*")

    async def change_status(
        self, tournament_id: uuid.UUID, new_status: TournamentStatus, current_user: User
    ) -> Tournament:
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        await staff.require(self._db, tournament, current_user, "status", "ステータス変更の権限がありません")

        # 主催者は任意のステータスへ手動変更できる（RC4: legacy の大会の開催中・未開始からの完了を除く）。
        # 手動変更後は status_locked=True にし、日程による自動更新の対象外とする。
        guard_status_change(tournament, new_status, current_user)
        old_status = tournament.status
        tournament = await self._repo.update(
            tournament, status=new_status, status_locked=True
        )

        # 受付終了に入ったら、抽選大会の当落をここで確定する
        if new_status == TournamentStatus.REGISTRATION_CLOSED:
            await run_registration_lottery(self._db, tournament, self._cache)
        if new_status == TournamentStatus.ONGOING:
            await lock_roster(self._db, tournament)  # Q17

        # 遷移先に応じて1イベントを発火（ADR-0008: 1操作=1イベント）
        metadata = None
        if new_status == TournamentStatus.COMPLETED:
            event_type = Ev.TOURNAMENT_COMPLETED            # public + dispatch（P1-3でReport）
            metadata = {"tournament_name": tournament.name}  # 公開タイムラインの表示名
        elif old_status == TournamentStatus.DRAFT and new_status == TournamentStatus.REGISTRATION_OPEN:
            event_type = Ev.TOURNAMENT_PUBLISHED
        else:
            event_type = Ev.TOURNAMENT_STATUS_CHANGED
        await self._emit(event_type, tournament.id, before={"status": old_status.value},
                         after={"status": new_status.value}, metadata=metadata)

        await self._cache.delete(CacheKeys.TOURNAMENT_DETAIL.replace("{id}", str(tournament_id)))
        return tournament

    async def switch_to_roster(self, tournament_id: uuid.UUID, current_user: User) -> Tournament:
        """旧方式（legacy）の未開始の大会を、名簿の方式に切り替える（一方向。Q01）。"""
        from sqlalchemy import exists
        from app.models.match import MatchResult
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        if current_user.role != UserRole.ADMIN and tournament.organizer_id != current_user.id:
            raise ForbiddenError("大会の方式を切り替えられるのは主催者と管理者だけです")
        if not is_legacy(tournament):
            raise ConflictError("この大会は既に名簿の方式です")
        if tournament.status not in NOT_STARTED:
            raise ConflictError("切り替えられるのは、まだ始まっていない大会だけです")
        # バイ（完了・結果の行なし・相手なし）以外の試合が、すべて予定のままであること
        is_bye = ((Match.status == MatchStatus.COMPLETED)
                  & (Match.team1_id.is_(None) | Match.team2_id.is_(None))
                  & ~exists().where(MatchResult.match_id == Match.id))
        progressed = await self._db.scalar(select(Match.id).where(
            Match.tournament_id == tournament.id, Match.status != MatchStatus.SCHEDULED, ~is_bye).limit(1))
        if progressed:
            raise ConflictError("始まった試合のある大会は切り替えられません")
        tournament.roster_mode = "roster"
        await self._db.flush()
        await self._emit(Ev.TOURNAMENT_ROSTER_MODE_CHANGED, tournament.id,
                         before={"roster_mode": "legacy"}, after={"roster_mode": "roster"})
        await self._cache.delete(CacheKeys.TOURNAMENT_DETAIL.replace("{id}", str(tournament_id)))
        return tournament

    async def get_audit(self, tournament_id: uuid.UUID, current_user: User, *, limit: int = 50, offset: int = 0) -> list[dict]:
        """大会監査ログ（organizer/Admin のみ / ADR-0012）。"""
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        if current_user.role != UserRole.ADMIN and tournament.organizer_id != current_user.id:
            raise ForbiddenError("監査ログを閲覧する権限がありません")
        from app.services.audit_service import AuditService
        return await AuditService(self._db).list(
            entity_type="tournament", entity_id=tournament_id, limit=limit, offset=offset,
        )

    async def get_rules(self, tournament_id: uuid.UUID) -> dict:
        """ルール（Section構造）を取得。未設定なら全固定Sectionの空雛形を返す。"""
        from app.schemas.rules import empty_doc
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        return tournament.rules_doc or empty_doc()

    async def update_rules(self, tournament_id: uuid.UUID, doc: dict, current_user: User) -> dict:
        """ルールを差し替え（organizer/Admin のみ）。固定id以外のSectionは無視。"""
        from app.schemas.rules import SECTION_IDS
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        await staff.require(self._db, tournament, current_user, "info", "ルールを編集する権限がありません")
        sections = [s for s in (doc.get("sections") or []) if s.get("id") in SECTION_IDS]
        clean = {"sections": sections}
        await self._repo.update(tournament, rules_doc=clean)
        await self._cache.delete(CacheKeys.TOURNAMENT_DETAIL.replace("{id}", str(tournament_id)))
        return clean

    async def apply_rules_template(self, tournament_id: uuid.UUID, template_id: str, current_user: User) -> dict:
        """テンプレート（VALORANT標準等）を適用（organizer/Admin のみ）。"""
        from app.schemas.rules import get_template_doc
        doc = get_template_doc(template_id)
        if doc is None:
            raise NotFoundError("テンプレート", template_id)
        return await self.update_rules(tournament_id, doc, current_user)

    async def get_report(self, tournament_id: uuid.UUID):
        """生成済み大会レポートを取得（無ければ None）。"""
        from app.repositories.tournament_report import TournamentReportRepository
        return await TournamentReportRepository(self._db).get_by_tournament(tournament_id)

    async def request_report_generation(self, tournament_id: uuid.UUID, current_user: User) -> None:
        """レポート生成を要求（同期生成せず tournament.completed を emit / ADR-0009）。"""
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        await staff.require(self._db, tournament, current_user, "info", "レポート生成の権限がありません")
        if tournament.status != TournamentStatus.COMPLETED:
            raise BusinessRuleError("完了した大会のみレポートを生成できます")
        # 同期生成せず、同じイベントで非同期生成（Worker の ReportConsumer が拾う）
        await self._emit(Ev.TOURNAMENT_COMPLETED, tournament.id, after={"status": tournament.status.value},
                         metadata={"regenerate": True, "tournament_name": tournament.name})

    async def list_registrations(self, tournament_id: uuid.UUID, current_user: User) -> list:
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        # 状態の変更（抽選の件数の確認）とブラケットの生成でも、申請の件数を見る
        if not await staff.permissions_of(self._db, tournament, current_user) & {"registrations", "bracket", "status"}:
            raise ForbiddenError("登録一覧を閲覧する権限がありません")
        return await self._repo.get_all_registrations(tournament_id)

    async def update_registration(
        self,
        tournament_id: uuid.UUID,
        registration_id: uuid.UUID,
        status: RegistrationStatus,
        current_user: User,
        reason: str | None = None,
    ):
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))
        await staff.require(self._db, tournament, current_user, "registrations", "この操作を行う権限がありません")
        reg = await self._repo.get_registration_by_id(registration_id)
        if not reg or reg.tournament_id != tournament_id:
            raise NotFoundError("登録", str(registration_id))
        admin_fix = closed_tournament_guard(tournament, current_user, reason)  # Q15
        before_status = reg.status.value
        reg = await self._repo.update_registration_status(reg, status)
        if admin_fix:
            await record_correction(self._db, kind="registration_change", reason=reason, actor=current_user,
                                    tournament_id=tournament.id, before={"status": before_status},
                                    after={"status": status.value, "registration_id": str(reg.id)})

        # 承認/却下のみイベント化（dispatch=True → P1-2 で通知 consumer）
        if status == RegistrationStatus.APPROVED:
            await self._emit(Ev.TOURNAMENT_REGISTRATION_APPROVED, tournament_id,
                             after={"registration_id": str(registration_id), "team_id": str(reg.team_id)})
            # 承認チームのメンバーへ、Discord招待リンクを同封した通知を送る
            from app.services.registration_notifier import notify_registration_approved
            await notify_registration_approved(
                self._db, self._cache, tournament, reg.team_id
            )
        elif status == RegistrationStatus.REJECTED:
            await self._emit(Ev.TOURNAMENT_REGISTRATION_REJECTED, tournament_id,
                             after={"registration_id": str(registration_id), "team_id": str(reg.team_id)})
        return reg

    async def get_bracket(self, tournament_id: uuid.UUID) -> BracketResponse:
        cache_key = CacheKeys.BRACKET.replace("{tournament_id}", str(tournament_id))
        # ブラケットはリアルタイム性が高いためキャッシュTTLは短め
        tournament = await self._repo.get_by_id(tournament_id)
        if not tournament:
            raise NotFoundError("大会", str(tournament_id))

        brackets = await self._repo.get_brackets_with_matches(tournament_id)
        # bracket_type はDB表記(grand_final)、APIはフロント互換の表記に揃える
        side_map = {"winners": "winners", "losers": "losers",
                    "grand_final": "grand_finals"}
        rounds: dict[int, list[BracketMatch]] = {}
        for bracket in brackets:
            r = bracket.round_number
            target = rounds.setdefault(r, [])
            side = side_map.get(bracket.bracket_type or "winners", "winners")
            for match in bracket.matches:
                target.append(
                    BracketMatch(
                        id=str(match.id),
                        round_number=match.round_number,
                        match_number=match.match_number,
                        team1=BracketMatchTeam(
                            id=str(match.team1.id),
                            name=match.team1.name,
                            tag=match.team1.tag,
                            logo_url=resign_stored_url(match.team1.logo_url),
                        ) if match.team1 else None,
                        team2=BracketMatchTeam(
                            id=str(match.team2.id),
                            name=match.team2.name,
                            tag=match.team2.tag,
                            logo_url=resign_stored_url(match.team2.logo_url),
                        ) if match.team2 else None,
                        winner_id=str(match.winner_id) if match.winner_id else None,
                        status=match.status.value,
                        stream_url=match.stream_url,
                        **bracket_scores(match),
                        scheduled_at=match.scheduled_at,
                        bracket_side=side,
                    )
                )

        return BracketResponse(
            tournament_id=str(tournament_id),
            format=tournament.format,
            rounds=rounds,
        )
