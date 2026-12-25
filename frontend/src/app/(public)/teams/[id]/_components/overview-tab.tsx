import type { CSSProperties } from "react";
import { Trophy, Activity, Zap, Award } from "lucide-react";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import type { TeamStats, Team } from "@/types/team";
import { TeamSponsors } from "./team-sponsors";
import { TeamAchievements } from "./team-achievements";
import { TeamRankCard } from "./team-rank-card";

interface OverviewTabProps {
  team: Team;
  stats: TeamStats;
}

export function OverviewTab({ team, stats }: OverviewTabProps) {
  const gameWinRatePct = (stats.game_win_rate * 100).toFixed(1);
  const winRatePct = (stats.win_rate * 100).toFixed(1);
  const streak = stats.current_streak;
  const peak = stats.peak_rating != null && stats.peak_rating > 0 ? stats.peak_rating : null;

  return (
    <>
      {/* ストリーク + ハイライト */}
      {(streak !== 0 || stats.best_streak > 0 || peak != null) && (
        <div className={p.strk} data-lose={streak < 0 || undefined}>
          {streak !== 0 && (
            <span className={p.sb2}>
              <Zap aria-hidden />
              {streak > 0 ? `${streak}連勝中` : `${Math.abs(streak)}連敗中`}
            </span>
          )}
          {stats.best_streak > 0 && <p>ベストストリーク: <b>{stats.best_streak}連勝</b></p>}
          {peak != null && <p>最高レーティング: <b>{peak.toLocaleString()}</b></p>}
        </div>
      )}

      {/* 実績カード（既存データからの読み取り集約）とランクカード（競技ランキング / ADR-0016） */}
      <div className={cn(p.cols, p.mt20)}>
        <TeamAchievements teamId={String(team.id)} />
        <TeamRankCard teamId={String(team.id)} />
      </div>

      {/* 詳細スタッツ */}
      <div className={p.sumc} data-n="3">
        <Detail color="#b9a8ff" icon={Trophy} label="マッチ成績" main={`${stats.wins}W / ${stats.losses}L`} sub={`${stats.total_matches} 試合`} />
        <Detail color="#34d399" icon={Activity} label="マッチ勝率" main={`${winRatePct}%`} sub={`ゲーム勝率 ${gameWinRatePct}%`} />
        <Detail color="#facc15" icon={Award} label="大会成績" main={`${stats.tournaments_won}優勝`} sub={`${stats.tournaments_played} 大会参加`} />
      </div>

      <div className={cn(p.g2, p.mt20)}>
        {/* ゲーム勝率バー */}
        <section className="ns-panel">
          <h2 className={p.h2i} data-jp>ゲーム勝率内訳</h2>
          <div className={p.gbar}>
            <WinLossRow label="マッチ" wins={stats.wins} losses={stats.losses} />
            <WinLossRow label="ゲーム" wins={stats.game_wins} losses={stats.game_losses} />
          </div>
        </section>

        {/* 設立情報 */}
        {(team.founded_at || team.country || team.region) && (
          <section className="ns-panel">
            <h2 className={p.h2i} data-jp>チーム情報</h2>
            <dl className={p.tinfo}>
              {team.founded_at && (
                <div><dt>設立</dt><dd>{new Date(team.founded_at).getFullYear()}年</dd></div>
              )}
              {team.country && <div><dt>国</dt><dd>{team.country}</dd></div>}
              {team.region && <div><dt>リージョン</dt><dd className={p.en}>{team.region}</dd></div>}
            </dl>
          </section>
        )}
      </div>

      {/* スポンサー */}
      <TeamSponsors teamId={String(team.id)} />
    </>
  );
}

function Detail({ color, icon: Icon, label, main, sub }: {
  color: string; icon: React.ElementType; label: string; main: string; sub: string;
}) {
  return (
    <div style={{ "--c": color } as CSSProperties}>
      <span className={p.ib}><Icon aria-hidden /></span>
      <span><p>{label}</p><b>{main}</b><small>{sub}</small></span>
    </div>
  );
}

function WinLossRow({ label, wins, losses }: { label: string; wins: number; losses: number }) {
  const total = wins + losses;
  const winPct = total > 0 ? (wins / total) * 100 : 0;
  return (
    <div>
      <span>{label}<small>{wins}W {losses}L</small></span>
      <span className={p.tr}><i style={{ width: `${winPct}%` }} /></span>
      <b>{winPct.toFixed(1)}%</b>
    </div>
  );
}
