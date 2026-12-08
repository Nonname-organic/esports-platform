"""
CareerAggregationService
- 既存の Match / MatchGame / PlayerMatchStats / rankings / ratings / achievements を集約
- Player Career / Team Career を算出
- Redisキャッシュ（TTL 10分）
- 試合終了・ランキング更新時に invalidate して再集計

設計方針:
- 永続テーブル(player_careers/team_careers)は重い集計のスナップショット用に確保
- 通常はオンザフライ集計 + Redisキャッシュで応答（整合性とシンプルさ優先）
- 公開のチーム・選手ページ用なので、一覧に載る大会（publicly_listed）の試合だけを
  数える。限定公開・非公開の大会の対戦相手や勝敗が出ないようにする（S7）
"""

import json
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select, text, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import RedisCache
from app.models.enums import MatchStatus, TournamentStatus
from app.models.match import Match, MatchGame, PlayerMatchStats, Map
from app.models.player import Player
from app.models.team import Team
from app.models.tournament import Tournament
from app.repositories.tournament import publicly_listed
from app.services.match_analytics import ACSCalculator, listed_mvps


CAREER_CACHE_TTL = 600  # 10分
# 大会の区分の表示名（frontend の tournament-history-card と同じ）
_PLACEMENT_LABELS = {"champion": "優勝", "runner_up": "準優勝", "top4": "ベスト4", "participated": "参加"}


def _win_streaks(results: list[bool]) -> tuple[int, int]:
    """勝敗の並びから (現在の連勝数, 最長連勝数) を返す。

    results は時系列順。直近が負けなら現在の連勝は 0。
    """
    best = run = 0
    for won in results:
        run = run + 1 if won else 0
        best = max(best, run)
    return run, best


class CareerAggregationService:
    def __init__(self, db: AsyncSession, cache: RedisCache):
        self._db = db
        self._cache = cache

    # ══════════════════════════════════════════════════════════════════════════
    # Player Career
    # ══════════════════════════════════════════════════════════════════════════
    async def get_player_career(self, player_id: uuid.UUID) -> dict:
        cache_key = f"career:player:{player_id}"
        cached = await self._cache.get(cache_key)
        if cached:
            return cached  # type: ignore[return-value]

        result = await self._aggregate_player(player_id)
        await self._cache.set(cache_key, result, ttl=CAREER_CACHE_TTL)
        return result

    async def _aggregate_player(self, player_id: uuid.UUID) -> dict:
        player = await self._db.scalar(select(Player).where(Player.id == player_id))
        if not player:
            from app.core.exceptions import NotFoundError
            raise NotFoundError("プレイヤー", str(player_id))

        # 全プレイヤーゲーム統計を取得（match_game + match をJOIN）
        rows = (await self._db.execute(
            select(
                PlayerMatchStats.agent,
                PlayerMatchStats.team_id,
                PlayerMatchStats.kills,
                PlayerMatchStats.deaths,
                PlayerMatchStats.assists,
                PlayerMatchStats.score,
                PlayerMatchStats.first_bloods,
                MatchGame.team1_score,
                MatchGame.team2_score,
                MatchGame.winner_id.label("game_winner"),
                MatchGame.map_id,
                Match.id.label("match_id"),
                Match.winner_id.label("match_winner"),
                Match.tournament_id,
                Match.started_at.label("match_started"),
                Match.ended_at.label("match_ended"),
            )
            .join(MatchGame, PlayerMatchStats.match_game_id == MatchGame.id)
            .join(Match, MatchGame.match_id == Match.id)
            .join(Tournament, Tournament.id == Match.tournament_id)
            .where(
                PlayerMatchStats.player_id == player_id,
                Match.status == MatchStatus.COMPLETED,
                publicly_listed(),
            )
        )).all()

        rows = await self._exclude_unattributed(player_id, rows)

        # マップ名解決
        map_names = await self._load_map_names()

        # 集計
        total_kills = total_deaths = total_assists = total_score = total_first_bloods = 0
        total_rounds = 0
        game_count = len(rows)

        agent_agg: dict[str, dict] = defaultdict(lambda: {"games": 0, "wins": 0, "kda_sum": 0.0})
        map_agg: dict[uuid.UUID, dict] = defaultdict(lambda: {"games": 0, "wins": 0})
        match_results: dict[uuid.UUID, bool] = {}  # match_id -> won
        tournaments: set = set()

        for r in rows:
            total_kills += r.kills
            total_deaths += r.deaths
            total_assists += r.assists
            total_score += r.score
            total_first_bloods += r.first_bloods
            total_rounds += (r.team1_score or 0) + (r.team2_score or 0)
            tournaments.add(r.tournament_id)

            won_game = r.game_winner == r.team_id
            kda = (r.kills + r.assists) / max(r.deaths, 1)

            if r.agent:
                a = agent_agg[r.agent]
                a["games"] += 1
                a["wins"] += 1 if won_game else 0
                a["kda_sum"] += kda

            if r.map_id:
                m = map_agg[r.map_id]
                m["games"] += 1
                m["wins"] += 1 if won_game else 0

            # マッチ単位の勝敗（チームが勝者か）
            match_results[r.match_id] = (r.match_winner == r.team_id)

        total_matches = len(match_results)
        total_wins = sum(1 for won in match_results.values() if won)
        total_losses = total_matches - total_wins
        win_rate = total_wins / total_matches if total_matches else 0.0
        rounds = max(total_rounds, 1)

        # レーティング・実績取得
        rating = await self._get_player_rating(player_id, player.game.value)
        championships, mvp_count = await self._get_player_titles(player_id)

        return {
            "player_id": str(player_id),
            "in_game_name": player.in_game_name,
            "game": player.game.value,
            "total_matches": total_matches,
            "total_wins": total_wins,
            "total_losses": total_losses,
            "win_rate": round(win_rate, 4),
            "championships": championships,
            "mvp_count": mvp_count,
            "tournaments_played": len(tournaments),
            "current_rating": rating.get("current") if rating else None,
            "peak_rating": rating.get("peak") if rating else None,
            "avg_acs": round(total_score / rounds, 1) if rounds else 0.0,
            "avg_kda": round((total_kills + total_assists) / max(total_deaths, 1), 2),
            "avg_kills": round(total_kills / game_count, 1) if game_count else 0.0,
            "avg_deaths": round(total_deaths / game_count, 1) if game_count else 0.0,
            "avg_assists": round(total_assists / game_count, 1) if game_count else 0.0,
            # /players/{id}/stats 用（マップ数と、ファーストブラッドを取ったラウンドの割合 %）
            "total_games": game_count,
            "first_blood_rate": ACSCalculator.calculate_first_blood_rate(total_first_bloods, total_rounds),
            "agent_usage": [
                {
                    "agent": agent,
                    "games": d["games"],
                    "wins": d["wins"],
                    "win_rate": round(d["wins"] / d["games"], 4) if d["games"] else 0.0,
                    "avg_kda": round(d["kda_sum"] / d["games"], 2) if d["games"] else 0.0,
                }
                for agent, d in sorted(agent_agg.items(), key=lambda x: -x[1]["games"])
            ],
            "map_performance": [
                {
                    "map_name": map_names.get(mid, str(mid)[:8]),
                    "games": d["games"],
                    "wins": d["wins"],
                    "win_rate": round(d["wins"] / d["games"], 4) if d["games"] else 0.0,
                }
                for mid, d in sorted(map_agg.items(), key=lambda x: -x[1]["games"])
            ],
        }

    # ══════════════════════════════════════════════════════════════════════════
    # Team Career
    # ══════════════════════════════════════════════════════════════════════════
    async def get_team_career(self, team_id: uuid.UUID) -> dict:
        # 返す項目を増やしたときはキーの版を上げる。上げないと古い形の
        # キャッシュが残り、読み出し側が KeyError で落ちる
        cache_key = f"career:team:v2:{team_id}"
        cached = await self._cache.get(cache_key)
        if cached:
            return cached  # type: ignore[return-value]

        result = await self._aggregate_team(team_id)
        await self._cache.set(cache_key, result, ttl=CAREER_CACHE_TTL)
        return result

    async def _aggregate_team(self, team_id: uuid.UUID) -> dict:
        team = await self._db.scalar(select(Team).where(Team.id == team_id))
        if not team:
            from app.core.exceptions import NotFoundError
            raise NotFoundError("チーム", str(team_id))

        # チームの全試合（team1 or team2）。連勝記録を数えるため時系列に並べる
        matches = (await self._db.execute(
            select(Match)
            .join(Tournament, Tournament.id == Match.tournament_id)
            .where(
                ((Match.team1_id == team_id) | (Match.team2_id == team_id)),
                Match.status == MatchStatus.COMPLETED,
                publicly_listed(),
            )
            .order_by(Match.ended_at.asc().nulls_last(), Match.round_number.asc())
        )).scalars().all()

        total_matches = len(matches)
        total_wins = sum(1 for m in matches if m.winner_id == team_id)
        total_losses = total_matches - total_wins
        win_rate = total_wins / total_matches if total_matches else 0.0
        tournaments = {m.tournament_id for m in matches}
        current_streak, best_streak = _win_streaks(
            [m.winner_id == team_id for m in matches]
        )

        # ライバル分析（対戦頻度）
        rival_agg: dict[uuid.UUID, dict] = defaultdict(lambda: {"matches": 0, "wins": 0})
        for m in matches:
            opponent = m.team2_id if m.team1_id == team_id else m.team1_id
            if opponent:
                rival_agg[opponent]["matches"] += 1
                rival_agg[opponent]["wins"] += 1 if m.winner_id == team_id else 0

        # 対戦相手名解決
        rival_ids = list(rival_agg.keys())
        rival_names = {}
        if rival_ids:
            rival_teams = (await self._db.execute(
                select(Team.id, Team.name, Team.tag).where(Team.id.in_(rival_ids))
            )).all()
            rival_names = {t.id: (t.name, t.tag) for t in rival_teams}

        # マップ・エージェント分析（チームのPlayerMatchStats集約）
        map_agg, agent_agg = await self._team_map_agent_stats(team_id)
        map_names = await self._load_map_names()

        game_wins, game_total = await self._team_game_record(team_id)
        rating = await self._get_team_rating(team_id)
        championships = await self._get_team_titles(team_id)

        return {
            "team_id": str(team_id),
            "team_name": team.name,
            "team_tag": team.tag,
            "game": team.game.value,
            "total_matches": total_matches,
            "total_wins": total_wins,
            "total_losses": total_losses,
            "win_rate": round(win_rate, 4),
            "championships": championships,
            "tournaments_played": len(tournaments),
            "current_streak": current_streak,
            "best_streak": best_streak,
            "game_wins": game_wins,
            "game_losses": game_total - game_wins,
            "game_win_rate": round(game_wins / game_total, 4) if game_total else 0.0,
            "current_rating": rating.get("current") if rating else None,
            "peak_rating": rating.get("peak") if rating else None,
            "map_performance": [
                {
                    "map_name": map_names.get(mid, str(mid)[:8]),
                    "games": d["games"], "wins": d["wins"],
                    "win_rate": round(d["wins"] / d["games"], 4) if d["games"] else 0.0,
                }
                for mid, d in sorted(map_agg.items(), key=lambda x: -x[1]["games"])
            ],
            "agent_trends": [
                {
                    "agent": agent, "games": d["games"], "wins": d["wins"],
                    "win_rate": round(d["wins"] / d["games"], 4) if d["games"] else 0.0,
                    "avg_kda": round(d["kda_sum"] / d["games"], 2) if d["games"] else 0.0,
                }
                for agent, d in sorted(agent_agg.items(), key=lambda x: -x[1]["games"])
            ],
            "rivals": [
                {
                    "team_id": str(rid),
                    "team_name": rival_names.get(rid, ("Unknown", "?"))[0],
                    "team_tag": rival_names.get(rid, ("Unknown", "?"))[1],
                    "matches": d["matches"],
                    "wins": d["wins"],
                    "losses": d["matches"] - d["wins"],
                    "win_rate": round(d["wins"] / d["matches"], 4) if d["matches"] else 0.0,
                }
                for rid, d in sorted(rival_agg.items(), key=lambda x: -x[1]["matches"])[:10]
            ],
        }

    async def _team_map_agent_stats(self, team_id: uuid.UUID):
        rows = (await self._db.execute(
            select(
                PlayerMatchStats.agent,
                PlayerMatchStats.kills,
                PlayerMatchStats.deaths,
                PlayerMatchStats.assists,
                MatchGame.winner_id.label("game_winner"),
                MatchGame.map_id,
            )
            .join(MatchGame, PlayerMatchStats.match_game_id == MatchGame.id)
            .join(Match, MatchGame.match_id == Match.id)
            .join(Tournament, Tournament.id == Match.tournament_id)
            .where(
                PlayerMatchStats.team_id == team_id,
                Match.status == MatchStatus.COMPLETED,
                publicly_listed(),
            )
        )).all()

        map_agg: dict = defaultdict(lambda: {"games": 0, "wins": 0})
        agent_agg: dict = defaultdict(lambda: {"games": 0, "wins": 0, "kda_sum": 0.0})
        for r in rows:
            won = r.game_winner == team_id
            if r.map_id:
                map_agg[r.map_id]["games"] += 1
                map_agg[r.map_id]["wins"] += 1 if won else 0
            if r.agent:
                kda = (r.kills + r.assists) / max(r.deaths, 1)
                agent_agg[r.agent]["games"] += 1
                agent_agg[r.agent]["wins"] += 1 if won else 0
                agent_agg[r.agent]["kda_sum"] += kda
        return map_agg, agent_agg

    # ── ヘルパー（生SQL: モデル未定義テーブル） ────────────────────────────────
    async def _load_map_names(self) -> dict:
        result = await self._db.execute(select(Map.id, Map.display_name))
        return {row.id: row.display_name for row in result.all()}

    async def _get_player_rating(self, player_id: uuid.UUID, game: str) -> Optional[dict]:
        try:
            row = (await self._db.execute(text(
                "SELECT rating, peak_rating FROM player_ratings "
                "WHERE player_id = :pid AND game = :game"
            ), {"pid": str(player_id), "game": game})).first()
            if row:
                return {"current": row[0], "peak": row[1] or row[0]}
        except Exception:
            pass
        return None

    async def _team_game_record(self, team_id: uuid.UUID) -> tuple[int, int]:
        """マップ単位の (勝ち数, 総数) を返す。

        map_performance は選手ごとの PlayerMatchStats を集めたもので、
        1マップが5件に数えられる。マップの勝敗はここで別に数える。
        """
        row = (await self._db.execute(
            select(
                func.count().filter(MatchGame.winner_id == team_id).label("wins"),
                func.count().label("total"),
            )
            .select_from(MatchGame)
            .join(Match, Match.id == MatchGame.match_id)
            .join(Tournament, Tournament.id == Match.tournament_id)
            .where(
                (Match.team1_id == team_id) | (Match.team2_id == team_id),
                Match.status == MatchStatus.COMPLETED,
                publicly_listed(),
            )
        )).first()
        if not row:
            return 0, 0
        return int(row.wins or 0), int(row.total or 0)

    async def _get_team_rating(self, team_id: uuid.UUID) -> Optional[dict]:
        # チームレーティングは rankings テーブルの points を流用
        try:
            row = (await self._db.execute(text(
                "SELECT MAX(points) FROM rankings WHERE team_id = :tid"
            ), {"tid": str(team_id)})).first()
            if row and row[0] is not None:
                return {"current": float(row[0]), "peak": float(row[0])}
        except Exception:
            pass
        return None

    async def _exclude_unattributed(self, player_id: uuid.UUID, rows) -> list:
        """RC4（D4・Q13）: 本人否認・期限の後の本人未確認の所属の期間と、異議が認められた試合の成績を外す。

        行は消さない。試合の時刻と重なる所属が、すべて数えない状態のときだけ外す（所属が分からない行は残す）。
        """
        from app.models.roster import ParticipationDispute
        from app.models.team import TeamMember
        from app.services.membership import CONSENTED, grace_deadline
        deadline = await grace_deadline(self._db)
        counted = CONSENTED + (("unconfirmed",) if deadline is None or datetime.now(timezone.utc) < deadline else ())
        members = (await self._db.execute(select(
            TeamMember.team_id, TeamMember.joined_at, TeamMember.left_at, TeamMember.consent,
        ).where(TeamMember.player_id == player_id))).all()
        upheld = set((await self._db.execute(select(ParticipationDispute.match_id).where(
            ParticipationDispute.player_id == player_id, ParticipationDispute.status == "upheld"))).scalars())
        kept = []
        for r in rows:
            if r.match_id in upheld:
                continue
            at = r.match_started or r.match_ended
            overlapping = [m for m in members if m.team_id == r.team_id and at is not None
                           and m.joined_at <= at and (m.left_at is None or m.left_at >= at)]
            if overlapping and not any(m.consent in counted for m in overlapping):
                continue
            kept.append(r)
        return kept

    async def _get_player_titles(self, player_id: uuid.UUID) -> tuple[int, int]:
        """(優勝回数, MVP 回数)。

        優勝は RC4 の帰属の関数で数える（S8-2・設計の 6.6: 大会履歴・個人の RP と同じ規則で、保存しない）。
        以前は player_achievements を見ていたが、書き込む処理が無く常に 0 だった。
        """
        from app.player_profile.history import PlayerHistoryAggregator
        from app.rankings.attribution import attribution_entries
        entries = await attribution_entries(
            self._db, PlayerHistoryAggregator(self._db)._report_data, player_ids={player_id})
        championships = sum(1 for e in entries if e["label"] == "champion")
        mvps = listed_mvps()
        mvp_count = await self._db.scalar(
            select(func.count()).select_from(mvps).where(mvps.c.player_id == player_id))
        return championships, int(mvp_count or 0)

    async def _get_team_titles(self, team_id: uuid.UUID) -> int:
        """優勝した大会の数。完了した大会の決勝を勝ったかで数える。

        以前は team_achievements を見ていたが、実績を作る処理がまだ無く
        常に0だった。4戦全勝して優勝したチームの画面にも「0優勝」と
        出てしまうため、ブラケットから直接求める。
        """
        finals = (
            select(Match.winner_id)
            .join(Tournament, Tournament.id == Match.tournament_id)
            .where(
                Match.status == MatchStatus.COMPLETED,
                Tournament.status == TournamentStatus.COMPLETED,
                Match.winner_id.is_not(None),
                publicly_listed(),
            )
            .distinct(Match.tournament_id)
            .order_by(Match.tournament_id, Match.round_number.desc(), Match.match_number.desc())
            .subquery()
        )
        n = await self._db.scalar(
            select(func.count()).select_from(finals).where(finals.c.winner_id == team_id)
        )
        return int(n or 0)

    # ── 実績一覧 ────────────────────────────────────────────────────────────────
    async def get_player_achievements(self, player_id: uuid.UUID) -> list[dict]:
        """大会の成績。大会履歴と同じく帰属の関数から出す（設計の 6.6: 保存しない）。

        以前は player_achievements を見ていたが、書き込む処理が無く常に空だった。
        """
        from app.player_profile.history import PlayerHistoryAggregator
        return [{
            "id": h["tournament_id"], "type": h["placement"], "title": h["tournament_name"],
            "description": _PLACEMENT_LABELS.get(h["placement"], h["placement"]), "icon_url": None,
            "tournament_id": h["tournament_id"], "earned_at": h["ended_at"] or "",
        } for h in await PlayerHistoryAggregator(self._db).history(player_id)]

    async def get_team_achievements(self, team_id: uuid.UUID) -> list[dict]:
        try:
            rows = (await self._db.execute(text(
                "SELECT id, achievement_type, title, description, tournament_id, earned_at "
                "FROM team_achievements WHERE team_id = :tid ORDER BY earned_at DESC"
            ), {"tid": str(team_id)})).all()
            return [{
                "id": str(r[0]), "type": r[1], "title": r[2], "description": r[3],
                "icon_url": None, "tournament_id": str(r[4]) if r[4] else None,
                "earned_at": r[5].isoformat() if r[5] else "",
            } for r in rows]
        except Exception:
            return []

    async def get_player_rating_history(self, player_id: uuid.UUID, game: str) -> list[dict]:
        try:
            rows = (await self._db.execute(text(
                "SELECT rating_after, delta, created_at FROM player_rating_history "
                "WHERE player_id = :pid AND game = :game ORDER BY created_at ASC LIMIT 100"
            ), {"pid": str(player_id), "game": game})).all()
            return [{
                "date": r[2].isoformat() if r[2] else "",
                "rating": r[0], "delta": r[1],
            } for r in rows]
        except Exception:
            return []

    # ── キャッシュ無効化（試合終了・ランキング更新時に呼ぶ） ──────────────────
    async def invalidate_player(self, player_id: uuid.UUID) -> None:
        await self._cache.delete(f"career:player:{player_id}")

    async def invalidate_team(self, team_id: uuid.UUID) -> None:
        await self._cache.delete(f"career:team:v2:{team_id}")
