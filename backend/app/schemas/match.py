import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.models.enums import BOFormat, BanPickAction, MatchStatus, SideType


class ScoreUpdate(BaseModel):
    team1_score: int = Field(..., ge=0)
    team2_score: int = Field(..., ge=0)
    side_first_team1: SideType | None = None
    duration_seconds: int | None = Field(default=None, ge=0)
    # RC4: 完了・中止した大会の訂正（管理者だけ）の理由
    correction_reason: str | None = Field(default=None, max_length=1000)


class BanPickCreate(BaseModel):
    team_id: uuid.UUID
    action: BanPickAction
    # 画面のマップ一覧は "ascent" のような内部名を値に持つため
    # UUID とどちらも受け付け、サービス層で解決する
    map_id: str
    order: int = Field(..., ge=1)


class MatchResultCreate(BaseModel):
    winner_id: uuid.UUID
    was_forfeit: bool = False
    game_stats: list["GameStatsCreate"] | None = None
    # RC4: 完了・中止した大会の訂正（管理者だけ）の理由
    correction_reason: str | None = Field(default=None, max_length=1000)


class PlayerStatsCreate(BaseModel):
    player_id: uuid.UUID
    team_id: uuid.UUID
    agent: str | None = None
    kills: int = Field(default=0, ge=0)
    deaths: int = Field(default=0, ge=0)
    assists: int = Field(default=0, ge=0)
    score: int = Field(default=0, ge=0)
    first_bloods: int = Field(default=0, ge=0)
    custom_stats: dict | None = None


class GamePlayerStatsUpdate(BaseModel):
    """スコアボード取り込み用: 1マップ分のスコアと選手成績をまとめて保存する。"""

    map_id: str | None = None
    team1_score: int = Field(..., ge=0)
    team2_score: int = Field(..., ge=0)
    duration_seconds: int | None = Field(default=None, ge=0)
    player_stats: list[PlayerStatsCreate]
    # RC4: 完了・中止した大会の訂正（管理者だけ）の理由
    correction_reason: str | None = Field(default=None, max_length=1000)


class GameStatsCreate(BaseModel):
    game_number: int = Field(..., ge=1, le=5)
    map_id: str
    team1_score: int = Field(..., ge=0)
    team2_score: int = Field(..., ge=0)
    winner_id: uuid.UUID
    side_first_team1: SideType | None = None
    duration_seconds: int | None = None
    player_stats: list[PlayerStatsCreate]


class PlayerStatsResponse(BaseModel):
    player_id: str
    player_name: str
    team_id: str
    agent: str | None
    kills: int
    deaths: int
    assists: int
    kda: float
    score: int
    first_bloods: int
    custom_stats: dict | None

    model_config = {"from_attributes": True}


class MatchGameResponse(BaseModel):
    id: str
    game_number: int
    map_id: str | None
    map_name: str | None
    team1_score: int
    team2_score: int
    winner_id: str | None
    duration_seconds: int | None
    ended_at: datetime | None = None  # マップの勝敗が決まった時刻（記録が無い古いマップは None）
    player_stats: list[PlayerStatsResponse]

    model_config = {"from_attributes": True}


class BanPickResponse(BaseModel):
    team_id: str
    action: BanPickAction
    map_id: str
    map_name: str
    order: int

    model_config = {"from_attributes": True}


class MatchTeam(BaseModel):
    id: str
    name: str
    tag: str
    logo_url: str | None


class MatchSummary(BaseModel):
    """大会の試合一覧用。詳細（games / ban_picks）は含めない軽量版。"""

    id: str
    tournament_id: str
    format: BOFormat
    status: MatchStatus
    round_number: int
    match_number: int
    team1: MatchTeam | None
    team2: MatchTeam | None
    # マップ取得数（BO3以上で「2-1」のように表示するため）
    team1_wins: int = 0
    team2_wins: int = 0
    winner_id: str | None
    scheduled_at: datetime | None
    started_at: datetime | None
    ended_at: datetime | None
    stream_url: str | None

    model_config = {"from_attributes": True}


class MatchDetail(BaseModel):
    id: str
    tournament_id: str
    format: BOFormat
    status: MatchStatus
    round_number: int
    team1: MatchTeam | None
    team2: MatchTeam | None
    winner_id: str | None
    scheduled_at: datetime | None
    started_at: datetime | None
    ended_at: datetime | None
    games: list[MatchGameResponse]
    ban_picks: list[BanPickResponse]
    stream_url: str | None
    vod_url: str | None

    model_config = {"from_attributes": True}


# WebSocket メッセージ型
class WSScoreUpdateMessage(BaseModel):
    type: str = "score_update"
    match_id: str
    game_number: int
    team1_score: int
    team2_score: int


class WSMatchCompleteMessage(BaseModel):
    type: str = "match_complete"
    match_id: str
    winner_id: str
    winner_score: int
    loser_score: int


class WSBracketUpdateMessage(BaseModel):
    type: str = "bracket_update"
    tournament_id: str
    updated_match_id: str
    next_match_id: str | None
