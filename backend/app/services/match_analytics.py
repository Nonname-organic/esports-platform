"""
Match Analytics Service
- ACS (Average Combat Score) 算出
- MVP 自動算出（match_mvps。Outbox の MvpConsumer が試合の結果・大会の完了で同期する）
- Glicko-2 レーティング更新
"""

from __future__ import annotations

import math
import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, String, column, delete, func, select, table
from sqlalchemy.dialects.postgresql import JSONB, UUID, insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.events.envelope import EventEnvelope
from app.events.registry import Ev
from app.models.enums import MatchStatus
from app.models.match import Match, MatchGame, PlayerMatchStats
from app.models.player import Player
from app.models.tournament import Tournament
from app.repositories.tournament import publicly_listed

# マイグレーション 005 の表。ORM のモデルは無いので、使う列だけをここで宣言する
match_mvps = table(
    "match_mvps",
    column("id", UUID(as_uuid=True)),
    column("match_id", UUID(as_uuid=True)),
    column("player_id", UUID(as_uuid=True)),
    column("player_name", String),
    column("team_id", UUID(as_uuid=True)),
    column("kda", Float),
    column("mvp_score", Float),
    column("stats_snapshot", JSONB),
    column("created_at", DateTime(timezone=True)),
)


def listed_mvps():
    """数える MVP（player_id, team_id）: 一覧に載る大会（S7）の、完了した試合のものだけ。

    選手・チームのページとランキングは MVP の数をここから数える。再開中の試合と、
    限定公開・非公開・下書きの大会の MVP は数えない（行は消さない）。
    """
    return (
        select(match_mvps.c.player_id, match_mvps.c.team_id)
        .join(Match, Match.id == match_mvps.c.match_id)
        .join(Tournament, Tournament.id == Match.tournament_id)
        .where(Match.status == MatchStatus.COMPLETED, publicly_listed())
        .subquery()
    )


class ACSCalculator:
    """Average Combat Score 算出 (VALORANT準拠)"""

    @staticmethod
    def calculate(kills: int, deaths: int, assists: int, score: int, rounds: int) -> float:
        if rounds == 0:
            return 0.0
        # VALORANT ACS: スコア / ラウンド数
        return round(score / rounds, 1)

    @staticmethod
    def calculate_kpr(kills: int, rounds: int) -> float:
        if rounds == 0:
            return 0.0
        return round(kills / rounds, 2)

    @staticmethod
    def calculate_first_blood_rate(first_bloods: int, rounds: int) -> float:
        if rounds == 0:
            return 0.0
        return round(first_bloods / rounds * 100, 1)


class Glicko2:
    """
    Glicko-2 レーティングシステム
    https://www.glicko.net/glicko/glicko2.pdf
    """

    TAU = 0.5  # システム定数 (0.3-1.2 推奨)
    EPSILON = 0.000001
    SCALE = 173.7178  # 変換定数

    @classmethod
    def update_rating(
        cls,
        rating: float,
        deviation: float,
        volatility: float,
        opponents: list[tuple[float, float, float]],  # (opponent_rating, opponent_rd, score)
    ) -> tuple[float, float, float]:
        """
        レーティング更新
        Returns: (new_rating, new_deviation, new_volatility)
        """
        if not opponents:
            # 試合なし: 偏差のみ増加
            new_rd = min(math.sqrt(deviation ** 2 + volatility ** 2), 350)
            return rating, new_rd, volatility

        # Glicko-2スケールに変換
        mu = (rating - 1500) / cls.SCALE
        phi = deviation / cls.SCALE

        # 対戦相手の変換
        mu_js = [(r - 1500) / cls.SCALE for r, _, _ in opponents]
        phi_js = [rd / cls.SCALE for _, rd, _ in opponents]
        scores = [s for _, _, s in opponents]

        # 期待スコア計算
        g_phis = [1 / math.sqrt(1 + 3 * pj ** 2 / math.pi ** 2) for pj in phi_js]
        E_values = [1 / (1 + math.exp(-g * (mu - mj))) for g, mj in zip(g_phis, mu_js)]

        # v (推定分散の逆数)
        v = 1 / sum(g ** 2 * E * (1 - E) for g, E in zip(g_phis, E_values))

        # delta (推定改善量)
        delta = v * sum(g * (s - E) for g, E, s in zip(g_phis, E_values, scores))

        # volatility 更新 (Illinois algorithm)
        a = math.log(volatility ** 2)
        A = a
        f = lambda x: (
            math.exp(x) * (delta ** 2 - phi ** 2 - v - math.exp(x)) /
            (2 * (phi ** 2 + v + math.exp(x)) ** 2) -
            (x - a) / cls.TAU ** 2
        )

        B = a - cls.TAU * math.sqrt(delta ** 2 + phi ** 2 + v) if delta ** 2 > phi ** 2 + v else a - cls.TAU

        fA, fB = f(A), f(B)
        for _ in range(100):
            C = A + (A - B) * fA / (fB - fA)
            fC = f(C)
            if fB * fC < 0:
                A, fA = B, fB
            else:
                fA = fA / 2
            B, fB = C, fC
            if abs(B - A) < cls.EPSILON:
                break

        new_volatility = math.exp(A / 2)

        # 新しい偏差
        phi_star = math.sqrt(phi ** 2 + new_volatility ** 2)
        new_phi = 1 / math.sqrt(1 / phi_star ** 2 + 1 / v)

        # 新しいレーティング
        new_mu = mu + new_phi ** 2 * sum(g * (s - E) for g, E, s in zip(g_phis, E_values, scores))

        # Glicko-1スケールに戻す
        new_rating = cls.SCALE * new_mu + 1500
        new_deviation = cls.SCALE * new_phi

        return round(new_rating, 2), round(new_deviation, 2), round(new_volatility, 6)


class MatchAnalyticsService:
    def __init__(self, db: AsyncSession):
        self._db = db

    async def sync_mvp(self, match_id: uuid.UUID) -> None:
        """その試合の match_mvps の行を、今の結果と成績に合わせる（冪等。何度呼んでも同じ行になる）。

        規則は試合ページ（match-result.tsx）と同じ: 勝ったチームの選手のうち、全マップ合計の
        KDA が最も高い選手。完了していない試合（再開を含む）と、勝った側の成績が無い試合は行を消す。
        """
        match = await self._db.get(Match, match_id)
        rows = []
        if match is not None and match.status == MatchStatus.COMPLETED and match.winner_id:
            rows = (await self._db.execute(
                select(
                    PlayerMatchStats.player_id, Player.in_game_name,
                    func.sum(PlayerMatchStats.kills).label("k"),
                    func.sum(PlayerMatchStats.deaths).label("d"),
                    func.sum(PlayerMatchStats.assists).label("a"),
                )
                .join(MatchGame, MatchGame.id == PlayerMatchStats.match_game_id)
                .join(Player, Player.id == PlayerMatchStats.player_id)
                .where(MatchGame.match_id == match_id, PlayerMatchStats.team_id == match.winner_id)
                .group_by(PlayerMatchStats.player_id, Player.in_game_name)
            )).all()
        if match is None or not rows:
            await self._db.execute(delete(match_mvps).where(match_mvps.c.match_id == match_id))
            return

        # 同点はキルの多い方、その次は選手の ID で決める（試合ページの同点は並び順しだい）
        best = max(rows, key=lambda r: ((r.k + r.a) / max(r.d, 1), r.k, str(r.player_id)))
        kda = (best.k + best.a) / max(best.d, 1)
        stmt = pg_insert(match_mvps).values(
            id=uuid.uuid4(), match_id=match_id, player_id=best.player_id, player_name=best.in_game_name,
            team_id=match.winner_id, kda=kda, mvp_score=kda,
            stats_snapshot={"kills": best.k, "deaths": best.d, "assists": best.a},
            created_at=datetime.now(timezone.utc),
        )
        updated = ("player_id", "player_name", "team_id", "kda", "mvp_score", "stats_snapshot")
        await self._db.execute(stmt.on_conflict_do_update(
            index_elements=[match_mvps.c.match_id], set_={c: stmt.excluded[c] for c in updated},
        ))


class MvpConsumer:
    """Outbox の consumer（worker）。SQS の無い環境でも、結果の変わった試合の MVP を同期する。

    tournament.completed（レポートの再生成を含む）では大会の全試合を合わせ直す。
    この同期より前に終わった試合の MVP も、ここで埋まる。
    """

    _HANDLED = {Ev.TOURNAMENT_MATCH_RESULT_UPDATED, Ev.TOURNAMENT_COMPLETED}

    def handles(self, event_type: str) -> bool:
        return event_type in self._HANDLED

    async def handle(self, envelope: EventEnvelope) -> None:
        entity_id = uuid.UUID(str(envelope.entity_id))
        async with AsyncSessionLocal() as db:
            match_ids = [entity_id]
            if envelope.type == Ev.TOURNAMENT_COMPLETED:
                match_ids = list((await db.execute(
                    select(Match.id).where(Match.tournament_id == entity_id)
                )).scalars())
            service = MatchAnalyticsService(db)
            for match_id in match_ids:
                await service.sync_mvp(match_id)
            await db.commit()
