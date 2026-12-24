import re
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.enums import BOFormat, GameType, TournamentFormat, TournamentStatus

_HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")
# CSS の url("…") とキャンバスにそのまま渡すので、空白・引用符・括弧の入った URL は受けない
_IMAGE_URL = re.compile(r"^(/api/v1/upload/|https://)[^\s\"'()<>\\]+$")


class BracketTheme(BaseModel):
    """主催者が決めるトーナメント表の見た目（rules.bracket_theme）。サイトの表示と PNG の両方で使う。

    shortcut: 画像はアップロードの URL をそのまま持つ。S3 を使う構成では署名付き URL が期限切れになるので、
    その時はチームのロゴと同じく読み出しのたびに署名し直す
    """

    model_config = ConfigDict(extra="forbid")

    background_url: str | None = Field(default=None, max_length=1000)
    logo_url: str | None = Field(default=None, max_length=1000)
    title: str | None = Field(default=None, max_length=80)
    card_color: str | None = None
    text_color: str | None = None
    accent_color: str | None = None
    line_color: str | None = None

    @field_validator("card_color", "text_color", "accent_color", "line_color")
    @classmethod
    def _hex(cls, v: str | None) -> str | None:
        if not v:
            return None
        if not _HEX_COLOR.match(v):
            raise ValueError("色は #RRGGBB の形で指定してください")
        return v

    @field_validator("background_url", "logo_url")
    @classmethod
    def _image(cls, v: str | None) -> str | None:
        if not v:
            return None
        if not _IMAGE_URL.match(v):
            raise ValueError("画像はアップロードした画像の URL を指定してください")
        return v


def _check_bracket_theme(rules: dict | None) -> dict | None:
    """rules の中の bracket_theme を確かめ、空の項目を落とした形にそろえる。"""
    if not rules or rules.get("bracket_theme") is None:
        return rules
    theme = BracketTheme.model_validate(rules["bracket_theme"]).model_dump(exclude_none=True)
    return {**rules, "bracket_theme": theme or None}


def _check_bo(rules: dict | None) -> None:
    """試合の形式は BO5 まで（試合の format 列は BO1・BO3・BO5 しか持てず、BO7 はブラケットの生成で落ちていた）。"""
    rules = rules or {}
    overrides = rules.get("bo_overrides")
    picked = [rules.get("bo_format"), *(overrides.values() if isinstance(overrides, dict) else ())]
    if any(v and v not in {b.value for b in BOFormat} for v in picked):
        raise ValueError("BO 形式は BO1・BO3・BO5 から選んでください")


class CreateRankPoints(BaseModel):
    """作成画面のポイント制。キーはランク（作成画面の日本語の表記も可）、値は点数。"""

    points: dict[str, Annotated[int, Field(ge=0, le=1000)]] = Field(..., min_length=1)
    team_cap: int | None = Field(default=None, ge=0, le=100000)


class TournamentCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=200)
    game: GameType
    format: TournamentFormat
    max_teams: int = Field(default=16, ge=2, le=64)
    min_teams: int = Field(default=2, ge=2)
    registration_start_at: datetime | None = None
    registration_end_at: datetime | None = None
    check_in_start_at: datetime | None = None
    check_in_end_at: datetime | None = None
    start_at: datetime | None = None
    end_at: datetime | None = None
    rules: dict | None = None
    prize_pool: Decimal | None = Field(default=None, ge=0)
    prize_currency: str = Field(default="JPY", max_length=3)
    description: str | None = None
    attachments: list[dict] | None = None
    is_public: bool = True
    # 未指定なら rules.visibility（作成画面はそこへ入れて送る）、それも無ければ public
    visibility: str | None = Field(default=None, pattern="^(public|limited|private)$")
    require_check_in: bool = False
    # 参加申請の承認方式: manual（主催者が個別承認）/ auto（先着順で自動承認）
    approval_mode: str = Field(default="manual", pattern="^(manual|auto|lottery)$")
    # RC4: 名簿の大会の出場人数と名簿の上限（VALORANT は空なら 5・7）
    lineup_size: int | None = Field(default=None, ge=1, le=20)
    roster_max: int | None = Field(default=None, ge=1, le=40)
    # 034: 大会の種類。指定したときだけ、その種類の質問のひな形を入れる（作成画面は必ず送る）。
    # 指定の無い API の呼び出しは今までどおり質問の無い大会になる（style は competitive）
    style: str | None = Field(default=None, pattern="^(competitive|streamer)$")
    # {min_rank, max_rank, rank_type}。ランクのポイントの表はこの範囲のランクを持つ
    rank_restriction: dict | None = None
    # 作成画面で「ポイント制」を選んだとき。ランクの質問に点数とチームの上限を付ける（無ければ質問を足す）
    rank_points: CreateRankPoints | None = None

    @model_validator(mode="after")
    def validate_dates(self) -> "TournamentCreate":
        if self.registration_end_at and self.registration_start_at:
            if self.registration_end_at <= self.registration_start_at:
                raise ValueError("参加受付終了日は開始日より後である必要があります")
        if self.start_at and self.registration_end_at:
            if self.start_at <= self.registration_end_at:
                raise ValueError("大会開始日は参加受付終了日より後である必要があります")
        if self.end_at and self.start_at:
            if self.end_at <= self.start_at:
                raise ValueError("大会終了日は開始日より後である必要があります")
        return self

    @field_validator("max_teams")
    @classmethod
    def max_must_be_power_of_two_for_elimination(cls, v: int) -> int:
        return v

    @field_validator("rules")
    @classmethod
    def _bracket_theme(cls, v: dict | None) -> dict | None:
        _check_bo(v)
        return _check_bracket_theme(v)


class TournamentUpdate(BaseModel):
    """大会情報の更新。作成フォームで設定した項目を後から全て編集できるようにする。

    作成時に rules(JSON) へ格納している拡張項目（賞金内訳・配信・Discord・スポンサー・
    連絡先・分析設定など）は、rules をまるごと差し替えることで更新する。
    """

    name: str | None = Field(default=None, min_length=2, max_length=200)
    status: TournamentStatus | None = None
    format: TournamentFormat | None = None
    max_teams: int | None = Field(default=None, ge=2, le=64)
    min_teams: int | None = Field(default=None, ge=2)
    registration_start_at: datetime | None = None
    registration_end_at: datetime | None = None
    check_in_start_at: datetime | None = None
    check_in_end_at: datetime | None = None
    start_at: datetime | None = None
    end_at: datetime | None = None
    rules: dict | None = None
    prize_pool: Decimal | None = None
    prize_currency: str | None = Field(default=None, max_length=3)
    description: str | None = None
    attachments: list[dict] | None = None
    is_public: bool | None = None
    require_check_in: bool | None = None
    require_team_membership: bool | None = None
    approval_mode: str | None = Field(default=None, pattern="^(manual|auto|lottery)$")
    lineup_size: int | None = Field(default=None, ge=1, le=20)
    roster_max: int | None = Field(default=None, ge=1, le=40)
    # 作成フォームの拡張項目のうち、tournaments テーブルに実カラムがあるもの
    subtitle: str | None = Field(default=None, max_length=200)
    banner_url: str | None = None
    thumbnail_url: str | None = None
    season: str | None = Field(default=None, max_length=50)
    split: str | None = Field(default=None, max_length=50)
    tier: str | None = Field(default=None, max_length=20)
    visibility: str | None = Field(default=None, pattern="^(public|limited|private)$")
    seeding_type: str | None = Field(default=None, max_length=20)
    age_restriction: dict | None = None
    region_restriction: dict | None = None
    rank_restriction: dict | None = None
    analytics_enabled: bool | None = None
    player_stats_enabled: bool | None = None
    ranking_enabled: bool | None = None

    @field_validator("rules")
    @classmethod
    def _bracket_theme(cls, v: dict | None) -> dict | None:
        _check_bo(v)
        return _check_bracket_theme(v)


class TournamentSummary(BaseModel):
    id: str
    name: str
    game: GameType
    format: TournamentFormat
    status: TournamentStatus
    max_teams: int
    registered_teams: int
    registration_start_at: datetime | None = None
    registration_end_at: datetime | None = None
    start_at: datetime | None
    end_at: datetime | None = None
    prize_pool: Decimal | None
    banner_url: str | None

    model_config = {"from_attributes": True}


class TournamentDetail(TournamentSummary):
    description: str | None
    rules: dict | None
    attachments: list[dict] | None = None
    organizer_id: str
    registration_start_at: datetime | None
    registration_end_at: datetime | None
    check_in_start_at: datetime | None
    check_in_end_at: datetime | None = None
    end_at: datetime | None
    require_check_in: bool
    created_at: datetime
    updated_at: datetime
    # 編集フォームで初期値として読み戻すための項目（作成フォームと対応）
    subtitle: str | None = None
    thumbnail_url: str | None = None
    season: str | None = None
    split: str | None = None
    tier: str | None = None
    visibility: str | None = None
    seeding_type: str | None = None
    min_teams: int | None = None
    prize_currency: str | None = None
    require_team_membership: bool | None = None
    approval_mode: str | None = Field(default=None, pattern="^(manual|auto|lottery)$")
    lineup_size: int | None = Field(default=None, ge=1, le=20)
    roster_max: int | None = Field(default=None, ge=1, le=40)
    age_restriction: dict | None = None
    region_restriction: dict | None = None
    rank_restriction: dict | None = None
    analytics_enabled: bool | None = None
    player_stats_enabled: bool | None = None
    ranking_enabled: bool | None = None
    is_public: bool | None = None
    # RC4: 大会の方式（読み取り専用）と名簿の固定の時刻
    roster_mode: str | None = None
    roster_locked_at: datetime | None = None
    style: str | None = None  # 034: competitive / streamer（質問そのものは GET /entry-form）

    model_config = {"from_attributes": True}


class RegistrationRequest(BaseModel):
    team_id: str
    notes: str | None = None
    # 034: チームへの質問の回答（キーは質問の ID）と、チーム名の読み方（チームに保存する）
    answers: dict[str, Any] = Field(default_factory=dict)
    team_name_reading: str | None = Field(default=None, max_length=100)


class RegistrationInfo(BaseModel):
    id: str
    team_id: str
    team_name: str
    team_tag: str
    team_logo_url: str | None
    status: str
    notes: str | None
    registered_at: datetime


class StatusChangeRequest(BaseModel):
    status: TournamentStatus


class BracketMatchTeam(BaseModel):
    id: str | None
    name: str | None
    tag: str | None
    logo_url: str | None


class BracketMatch(BaseModel):
    id: str
    round_number: int
    match_number: int
    team1: BracketMatchTeam | None
    team2: BracketMatchTeam | None
    winner_id: str | None
    status: str
    scheduled_at: datetime | None
    # ダブルエリミネーションでの所属（winners / losers / grand_finals）。
    # シングルエリミ・総当たりでは null
    bracket_side: str | None = None
    # 配信対象の試合だけ URL が入る。ブラケット上で印を出すのに使う。
    stream_url: str | None = None
    # ブラケットに出すスコア。BO1 はラウンド数、BO3以上は取ったマップ数。
    # 未消化の試合では null。
    team1_score: int | None = None
    team2_score: int | None = None

    model_config = {"from_attributes": True}


class BracketResponse(BaseModel):
    tournament_id: str
    format: TournamentFormat
    # round_number をキーに全試合を返す。ダブルエリミネーションでは
    # 各試合の bracket_side（winners/losers/grand_finals）で振り分ける
    rounds: dict[int, list[BracketMatch]]
