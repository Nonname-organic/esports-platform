"use client";

import { Trophy, Crosshair, Target, Users, Twitter, ExternalLink } from "lucide-react";
import Link from "next/link";
import { usePlayerCareer } from "@/features/career/hooks/use-career";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import type { Player } from "@/types/player";
import { SummaryCard } from "./shared/summary-card";
import { StatsGrid } from "./shared/stats-grid";
import { TabSkeleton } from "./shared/empty-state";
import { fmtNum, fmtInt, fmtPct, DASH } from "./shared/stat-format";
import { PlayerRankCard } from "./player-rank-card";
import { AiAnalysisCard } from "@/components/player-profile/ai-analysis-card";
import { CareerStatisticsCard } from "@/components/player-profile/career-statistics-card";
import { AgentPoolCard } from "@/components/player-profile/agent-pool-card";
import { MapPerformanceCard } from "@/components/player-profile/map-performance-card";
import { TournamentHistoryCard } from "@/components/player-profile/tournament-history-card";

interface Props {
  player: Player;
  playerId: string;
}

export function PlayerOverview({ player, playerId }: Props) {
  const { data: career, isLoading } = usePlayerCareer(playerId);

  if (isLoading) return <TabSkeleton rows={2} />;

  const kd = career && career.avg_deaths ? career.avg_kills / career.avg_deaths : null;

  return (
    <>
      <div className={p.cols}>
        <div className={p.stack}>
          {/* 基本情報 */}
          <section className="ns-panel">
            <h2 className={p.h2i} data-jp><Users aria-hidden />基本情報</h2>
            <div className={p.info}>
              <Info label="ゲーム内名" value={player.in_game_name} en />
              <Info label="所属チーム" value={player.team_name ?? "フリー"} href={player.team_id ? `/teams/${player.team_id}` : undefined} />
              <Info label="メインロール" value={player.main_role ?? DASH} en />
            </div>
            {(player.twitter_handle || player.tracker_url) && (
              <div className={p.links}>
                {player.twitter_handle && (
                  <a href={`https://twitter.com/${player.twitter_handle}`} target="_blank" rel="noopener noreferrer" className="ns-btn-line" data-small>
                    <Twitter aria-hidden /> @{player.twitter_handle}
                  </a>
                )}
                {player.tracker_url && (
                  <a href={player.tracker_url} target="_blank" rel="noopener noreferrer" className="ns-btn-line" data-small>
                    <ExternalLink aria-hidden /> Tracker で戦績を見る
                  </a>
                )}
              </div>
            )}
            {player.bio && <p className={p.bio}>{player.bio}</p>}
          </section>

          {/* AI 分析（ADR-0018 / Read Only・Provider化） */}
          <AiAnalysisCard playerId={playerId} />

          {/* Career / Agent Widget（独立・ADR-0018） */}
          <CareerStatisticsCard playerId={playerId} />
          <AgentPoolCard playerId={playerId} />
        </div>

        <div className={p.stack}>
          {/* ランクカード（競技ランキング / ADR-0016） */}
          <PlayerRankCard playerId={playerId} />
          <TournamentHistoryCard playerId={playerId} />
          <MapPerformanceCard playerId={playerId} />
        </div>
      </div>

      {/* KPIサマリー */}
      <div className={p.sumc}>
        <SummaryCard icon={Trophy} color="#b9a8ff" label="大会勝率" main={fmtPct(career?.win_rate)} sub={`${fmtInt(career?.total_matches)} 試合`} />
        <SummaryCard icon={Crosshair} color="#34d399" label="KDA" main={fmtNum(career?.avg_kda, 2)} sub={`ACS ${fmtNum(career?.avg_acs, 0)}`} />
        <SummaryCard icon={Target} color="#facc15" label="優勝回数" main={fmtInt(career?.championships)} sub={`MVP ${fmtInt(career?.mvp_count)}`} />
        <SummaryCard icon={Trophy} color="#c084fc" label="大会参加数" main={fmtInt(career?.tournaments_played)} sub={`${fmtInt(career?.total_wins)}W ${fmtInt(career?.total_losses)}L`} />
      </div>

      <div className={cn(p.g2, p.mt20, p.g2Wide)}>
        {/* 大会サマリー */}
        <section className="ns-panel">
          <h2 className={p.h2i} data-jp><Trophy aria-hidden />大会サマリー</h2>
          <StatsGrid
            cols={4}
            items={[
              { label: "大会参加数", value: fmtInt(career?.tournaments_played), highlight: true },
              { label: "大会勝率", value: fmtPct(career?.win_rate) },
              { label: "大会総試合数", value: fmtInt(career?.total_matches) },
              { label: "優勝回数", value: fmtInt(career?.championships) },
              { label: "大会ACS", value: fmtNum(career?.avg_acs, 0) },
              { label: "大会KDA", value: fmtNum(career?.avg_kda, 2) },
              { label: "大会KD", value: fmtNum(kd, 2) },
              { label: "MVP回数", value: fmtInt(career?.mvp_count) },
            ]}
          />
        </section>

        {/* 詳細スタッツ */}
        <section className="ns-panel">
          <h2 className={p.h2i} data-jp><Crosshair aria-hidden />詳細スタッツ</h2>
          <StatsGrid
            cols={3}
            items={[
              { label: "勝利", value: fmtInt(career?.total_wins) },
              { label: "敗北", value: fmtInt(career?.total_losses) },
              { label: "平均Kill", value: fmtNum(career?.avg_kills, 1) },
              { label: "平均Death", value: fmtNum(career?.avg_deaths, 1) },
              { label: "平均Assist", value: fmtNum(career?.avg_assists, 1) },
              { label: "最多使用Agent", value: career?.agent_usage?.[0]?.agent ?? DASH },
            ]}
          />
        </section>
      </div>
    </>
  );
}

function Info({ label, value, href, en }: { label: string; value: string; href?: string; en?: boolean }) {
  return (
    <div>
      <span>{label}</span>
      {href ? (
        <b><Link href={href}>{value}</Link></b>
      ) : (
        <b className={en ? p.en : undefined}>{value}</b>
      )}
    </div>
  );
}
