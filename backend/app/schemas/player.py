"""
Player schemas - Riot API連携を考慮した設計

将来的なRiot API統合:
- riot_puuid: Riot APIの永続的ユーザー識別子
- riot_gamename/riot_tagline: Riot ID構成要素
- 登録時にName#TAGを入力 → 将来的にRiot APIで検証・PUUID取得
- 今は Riot API を使わず、tracker.gg のプロフィール URL からも Riot ID を受け付ける（下の riot_id_from_tracker_url）
"""

import uuid
from datetime import datetime
from typing import Optional
from urllib.parse import quote, unquote, urlsplit

from pydantic import BaseModel, Field, computed_field, field_validator

# ── tracker.gg のプロフィール URL ──────────────────────────────────────────────
# Riot API は使わない（公開サービスには本番キーと RSO が要る）。選手が貼った tracker.gg の
# URL から Riot ID を読み取り、選手ページのリンクは Riot ID から組み立て直す。
# 貼られた URL そのものは保存も表示もしない（リンク先を tracker.gg 以外にさせない）。
_TRACKER_HOSTS = {"tracker.gg", "www.tracker.gg"}
_TRACKER_PROFILE_PATH = "/valorant/profile/riot/"


def riot_id_from_tracker_url(value: str) -> str:
    """tracker.gg の VALORANT プロフィール URL なら Riot ID（名前#タグ）に直す。URL でなければそのまま返す。"""
    text = value.strip()
    if not text.lower().startswith(("http://", "https://", "tracker.gg/", "www.tracker.gg/")):
        return value
    parts = urlsplit(text if "://" in text else f"https://{text}")
    if (parts.hostname or "") not in _TRACKER_HOSTS or not parts.path.startswith(_TRACKER_PROFILE_PATH):
        raise ValueError("tracker.gg の VALORANT プロフィールの URL を入力してください")
    riot_id = unquote(parts.path[len(_TRACKER_PROFILE_PATH):].split("/", 1)[0])
    if "#" not in riot_id and parts.fragment:
        # 手で「名前#タグ」と打った URL は # 以降が fragment に分かれる（アドレス欄では %23）
        riot_id = f"{riot_id}#{unquote(parts.fragment.split('/', 1)[0])}"
    name, _, tag = riot_id.partition("#")
    if not name.strip() or not tag.strip() or "#" in tag:
        raise ValueError("URL から Riot ID（名前#タグ）を読み取れませんでした")
    return f"{name.strip()}#{tag.strip()}"


def tracker_profile_url(game: str, gamename: Optional[str], tagline: Optional[str]) -> Optional[str]:
    """Riot ID が名前とタグに分かれている VALORANT の選手だけ、tracker.gg のプロフィール URL を返す。"""
    if game != "VALORANT" or not gamename or not tagline:
        return None
    return f"https://tracker.gg/valorant/profile/riot/{quote(f'{gamename}#{tagline}', safe='')}/overview"


# ── ゲーム別ロール定義 ─────────────────────────────────────────────────────────
GAME_ROLES: dict[str, list[str]] = {
    "VALORANT": ["Duelist", "Sentinel", "Initiator", "Controller"],
    "LOL": ["Top", "Jungle", "Mid", "ADC", "Support"],
    "APEX": ["Assault", "Recon", "Skirmisher", "Controller", "Support"],
    "CS2": ["Entry Fragger", "AWPer", "Support", "Lurker", "IGL"],
    "OVERWATCH": ["Tank", "Damage", "Support"],
}


class RiotIdInput(BaseModel):
    """Riot ID（Name#TAG形式）入力の検証"""
    riot_id: str = Field(..., description="Riot ID (例: SEN Tenz#NA1 または 名前#タグ)")

    @field_validator("riot_id")
    @classmethod
    def validate_riot_id(cls, v: str) -> str:
        if "#" in v:
            parts = v.split("#", 1)
            if len(parts[0]) < 1 or len(parts[1]) < 1:
                raise ValueError("Riot IDの形式が正しくありません（例: Name#TAG）")
        return v

    def parse(self) -> tuple[str, Optional[str], Optional[str]]:
        """(in_game_name, gamename, tagline) を返す"""
        if "#" in self.riot_id:
            gamename, tagline = self.riot_id.split("#", 1)
            return self.riot_id, gamename.strip(), tagline.strip()
        return self.riot_id, None, None


class PlayerCreate(BaseModel):
    # 必須
    game: str = Field(..., description="ゲーム種別")
    riot_id: str = Field(..., min_length=1, max_length=111, description="Riot ID または IGN（Name#TAG形式推奨）")

    # ロール
    main_role: Optional[str] = Field(None, max_length=50, description="メインロール")
    sub_roles: Optional[list[str]] = Field(default_factory=list, description="サブロール一覧")

    # プロフィール
    discord_id: Optional[str] = Field(None, max_length=100)
    agent_pool: Optional[list[str]] = Field(default_factory=list, description="使用エージェント一覧")
    rank: Optional[str] = Field(None, max_length=50)
    region: Optional[str] = Field(None, max_length=20)
    bio: Optional[str] = Field(None, max_length=1000)
    real_name: Optional[str] = Field(None, max_length=100)
    name_reading: Optional[str] = Field(None, max_length=100)
    nationality: Optional[str] = Field(None, max_length=50)
    twitter_handle: Optional[str] = Field(None, max_length=100)
    twitch_handle: Optional[str] = Field(None, max_length=100)

    @field_validator("riot_id", mode="before")
    @classmethod
    def _accept_tracker_url(cls, v: object) -> object:
        # 長い URL でも、長さの検査より前に Riot ID へ直す
        return riot_id_from_tracker_url(v) if isinstance(v, str) else v


class PlayerUpdate(BaseModel):
    riot_id: Optional[str] = Field(None, max_length=111)
    main_role: Optional[str] = Field(None, max_length=50)
    sub_roles: Optional[list[str]] = None
    discord_id: Optional[str] = Field(None, max_length=100)
    agent_pool: Optional[list[str]] = None
    rank: Optional[str] = Field(None, max_length=50)
    region: Optional[str] = Field(None, max_length=20)
    bio: Optional[str] = Field(None, max_length=1000)
    real_name: Optional[str] = Field(None, max_length=100)
    name_reading: Optional[str] = Field(None, max_length=100)
    nationality: Optional[str] = Field(None, max_length=50)
    twitter_handle: Optional[str] = Field(None, max_length=100)
    twitch_handle: Optional[str] = Field(None, max_length=100)
    # 個人詳細スタッツ（第2層）の公開設定。MVP・大会成績（第1層）は常に公開。
    stats_public: Optional[bool] = None

    @field_validator("riot_id", mode="before")
    @classmethod
    def _accept_tracker_url(cls, v: object) -> object:
        return riot_id_from_tracker_url(v) if isinstance(v, str) else v


class PlayerSchema(BaseModel):
    id: uuid.UUID
    user_id: Optional[uuid.UUID]
    in_game_name: str
    name_reading: Optional[str] = None
    riot_id: Optional[str]
    riot_gamename: Optional[str]
    riot_tagline: Optional[str]
    riot_puuid: Optional[str]      # Riot API取得済みの場合のみ
    game: str
    rank: Optional[str]
    main_role: Optional[str]
    sub_roles: Optional[list]
    agent_pool: Optional[list]
    discord_id: Optional[str]
    region: Optional[str]
    nationality: Optional[str]
    real_name: Optional[str]
    bio: Optional[str]
    twitter_handle: Optional[str]
    twitch_handle: Optional[str]
    stats_public: bool = True
    created_at: datetime
    updated_at: datetime

    # 関連情報（JOIN取得）
    username: Optional[str] = None
    avatar_url: Optional[str] = None
    team_name: Optional[str] = None
    team_id: Optional[uuid.UUID] = None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def tracker_url(self) -> Optional[str]:
        return tracker_profile_url(self.game, self.riot_gamename, self.riot_tagline)


class PlayerPublicSchema(BaseModel):
    """
    未認証でも参照できるプレイヤー情報。

    一覧・詳細は誰でも閲覧できるため、個人を特定・接触できる情報は含めない。
    除外しているもの:
      real_name  … 本名
      discord_id … 直接コンタクトが可能になる
      riot_puuid … Riot APIの内部識別子。外部に出す必要がない
      user_id    … 内部のユーザーID
    本人が自分の値を編集する画面では /players/me（要認証）を使う。
    """

    id: uuid.UUID
    in_game_name: str
    name_reading: Optional[str] = None
    riot_id: Optional[str]
    riot_gamename: Optional[str]
    riot_tagline: Optional[str]
    game: str
    rank: Optional[str]
    main_role: Optional[str]
    sub_roles: Optional[list]
    agent_pool: Optional[list]
    region: Optional[str]
    nationality: Optional[str]
    bio: Optional[str]
    twitter_handle: Optional[str]
    twitch_handle: Optional[str]
    stats_public: bool = True
    created_at: datetime
    updated_at: datetime

    username: Optional[str] = None
    avatar_url: Optional[str] = None
    team_name: Optional[str] = None
    team_id: Optional[uuid.UUID] = None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def tracker_url(self) -> Optional[str]:
        return tracker_profile_url(self.game, self.riot_gamename, self.riot_tagline)
