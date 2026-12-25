import type { CSSProperties } from "react";
import { Calendar, Play, Square, Trophy, Clock } from "lucide-react";
import m from "@/components/night/match.module.css";
import type { MatchDetail } from "@/types/match";

interface TimelineTabProps {
  match: MatchDetail;
}

interface TimelineEvent {
  id: string;
  time: string | null; // 時刻の記録が無いもの（古いマップ）は時刻を出さない
  label: string;
  detail?: string;
  icon: React.ElementType;
  color: string; // アイコンの色（--c）
}

export function TimelineTab({ match }: TimelineTabProps) {
  const events: TimelineEvent[] = [];

  if (match.scheduled_at) {
    events.push({
      id: "scheduled",
      time: match.scheduled_at,
      label: "試合スケジュール",
      detail: `${match.team1?.name ?? "TBD"} vs ${match.team2?.name ?? "TBD"}`,
      icon: Calendar,
      color: "#94a3b8",
    });
  }

  if (match.started_at) {
    events.push({
      id: "started",
      time: match.started_at,
      label: "試合開始",
      detail: `${match.format} マッチ開始`,
      icon: Play,
      color: "#34d399",
    });
  }

  // ゲームイベント
  for (const game of match.games) {
    if (game.winner_id) {
      const winTeam = game.winner_id === match.team1?.id ? match.team1 : match.team2;
      events.push({
        id: `game-${game.game_number}`,
        time: game.ended_at ?? null,
        label: `Game ${game.game_number} 終了`,
        detail: `${match.team1?.tag} ${game.team1_score} - ${game.team2_score} ${match.team2?.tag} | ${winTeam?.name} WIN${game.map_name ? ` (${game.map_name})` : ""}`,
        icon: Trophy,
        color: "#facc15",
      });
    }
  }

  if (match.ended_at) {
    const t1Wins = match.games.filter((g) => g.winner_id === match.team1?.id).length;
    const t2Wins = match.games.filter((g) => g.winner_id === match.team2?.id).length;
    const winner = match.winner_id === match.team1?.id ? match.team1 : match.team2;
    events.push({
      id: "ended",
      time: match.ended_at,
      label: "試合終了",
      detail: winner ? `${winner.name} 勝利 (${Math.max(t1Wins, t2Wins)}-${Math.min(t1Wins, t2Wins)})` : "試合終了",
      icon: Square,
      color: "#9b7bff",
    });
  }

  if (events.length === 0) {
    return (
      <div className="ns-empty">
        <Clock aria-hidden="true" />
        <p>タイムラインデータがありません</p>
      </div>
    );
  }

  return (
    <section className="ns-panel">
      <ol className={m.tl3}>
        {events.map((event) => (
          <li key={event.id} style={{ "--c": event.color } as CSSProperties}>
            <span className={m.ib3}><event.icon aria-hidden="true" /></span>
            <div>
              <b>{event.label}</b>
              {event.detail && <p>{event.detail}</p>}
            </div>
            {event.time && (
              <time dateTime={event.time}>
                <Clock aria-hidden="true" />
                {new Date(event.time).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}
              </time>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
