import Link from "next/link";
import { User, Shield, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import type { Player, PlayerCareerStats } from "@/types/player";

interface PlayerHeaderProps {
  player: Player;
  stats: PlayerCareerStats;
}

/** 選手の名札（帯に重ねるガラスの板）: 顔・ゲーム・ロール・名前・所属チーム・エージェント・4つの数字 */
export function PlayerHeader({ player, stats }: PlayerHeaderProps) {
  const winRatePct = ((stats.win_rate ?? 0) * 100).toFixed(1);

  return (
    <header className={cn("ns-panel", p.pcHd)} data-glass>
      <div className={p.pcTop}>
        {/* アバター */}
        <span className={p.pav}>
          {player.avatar_url ? <img src={player.avatar_url} alt={player.in_game_name} /> : <User aria-hidden />}
        </span>

        {/* 名前・ゲーム・ロール */}
        <div className={p.who}>
          <div className={p.tagrow}>
            <span className="ns-tg" data-en data-tone="v">{player.game}</span>
            {player.main_role && <span className="ns-tg" data-en>{player.main_role}</span>}
            {player.nationality && <span className="ns-tg" data-en>{player.nationality}</span>}
          </div>
          <h1>{player.in_game_name}</h1>
        </div>

        {/* 所属チーム */}
        {player.team_id && (
          <Link href={`/teams/${player.team_id}`} className={p.tlink}>
            <span className={p.lg2}><Shield aria-hidden /></span>
            <span><small>TEAM</small><b>{player.team_name}</b></span>
            <ExternalLink aria-hidden />
          </Link>
        )}
      </div>

      <div className={p.pcMid}>
        {/* エージェント専門 */}
        {player.agent_pool && player.agent_pool.length > 0 ? (
          <div className={p.ap}>
            <span className="ns-flabel">AGENT POOL</span>
            <div className={p.tagrow}>
              {player.agent_pool.map((agent) => <span key={agent} className="ns-tg" data-en>{agent}</span>)}
            </div>
          </div>
        ) : <span />}

        {/* キャリアスタッツ */}
        <div className={p.pcSt}>
          <div><p>勝率</p><b style={(stats.win_rate ?? 0) >= 0.6 ? { color: "#6ee7b7" } : undefined}>{winRatePct}%</b></div>
          <div><p>KDA</p><b>{(stats.avg_kda ?? 0).toFixed(2)}</b></div>
          <div><p>K/D/A</p><b data-sm>{`${(stats.avg_kills ?? 0).toFixed(1)}/${(stats.avg_deaths ?? 0).toFixed(1)}/${(stats.avg_assists ?? 0).toFixed(1)}`}</b></div>
          <div><p>試合数</p><b>{(stats.total_matches ?? 0).toString()}</b></div>
        </div>
      </div>
    </header>
  );
}
