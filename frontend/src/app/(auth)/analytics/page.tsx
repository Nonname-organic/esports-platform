"use client";

import { RefreshCw } from "lucide-react";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import { useAnalyticsWinRate } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { FilterBar, useCompletedTournaments } from "./_components/filter-bar";
import { KpiCards } from "./_components/kpi-cards";
import { TrendSection } from "./_components/trend-section";
import { MapSection } from "./_components/map-section";
import { AgentSection } from "./_components/agent-section";
import { CompositionSection } from "./_components/composition-section";
import { HeatMapSection } from "./_components/heatmap-section";
import { RankingsSection } from "./_components/rankings-section";
import { VetoSection } from "./_components/veto-section";
import h from "@/components/night/stage-hero.module.css";
import s from "./_components/analytics.module.css";

const ymd = (d: string) => d.replaceAll("-", "/");

/** 上の帯：いちばん使われたエージェントを一文で。数字は KPI と同じ条件 */
function Hero() {
  const { game, tournamentId, dateFrom, dateTo } = useAnalyticsFilterStore();
  const { data } = useAnalyticsWinRate({
    game,
    tournamentId: tournamentId || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });
  const tournament = useCompletedTournaments(game).find((t) => t.id === tournamentId);
  const k = data?.overview;
  const agent = k?.most_played_agent;
  const range = dateFrom || dateTo ? `${dateFrom ? ymd(dateFrom) : ""} 〜 ${dateTo ? ymd(dateTo) : ""}`.trim() : "全期間";

  return (
    <PageHero
      className={h.hero}
      img={PHOTO.stage}
      eyebrow={<>ANALYTICS DASHBOARD<i aria-hidden /><span>BIツール · リアルタイム統計分析</span></>}
      // 狭い画面では「いちばん」「選ばれているのは、」の区切りで折り返す
      title={agent ? <><span className={h.nb}>いちばん</span><span className={h.nb}>選ばれているのは、</span><br /><em>{agent}</em>。</> : "統計分析"}
      titleClassName={h.head}
    >
      {k && (
        <p className={h.lead}>
          {k.most_played_map && <>人気のマップは <em>{k.most_played_map}</em>。</>}
          総試合数 {k.total_matches.toLocaleString()}、
          <span className={h.nb}>{k.total_tournaments.toLocaleString()} 大会の集計です。</span>
        </p>
      )}
      <div className={h.meta}>
        <span className="ns-chip" data-game>{game}</span>
        <span className="ns-chip">{range}</span>
        <span className="ns-chip">{tournament?.name ?? "全大会"}</span>
        <button type="button" className="ns-btn-ghost" onClick={() => window.location.reload()}>
          <RefreshCw aria-hidden />更新
        </button>
      </div>
      <p className={h.vert} aria-hidden>統計分析<small>ANALYTICS</small></p>
    </PageHero>
  );
}

export default function AnalyticsDashboardPage() {
  return (
    <>
      <Hero />
      <div className="ns-pad">
        <FilterBar />
        <KpiCards />
        <AgentSection />
        <TrendSection />
        <MapSection />
        <VetoSection />
        <CompositionSection />
        <HeatMapSection />
        <RankingsSection />
        <p className={s.foot}>AXELIA Analytics · データは10分ごとにキャッシュ更新</p>
      </div>
    </>
  );
}
