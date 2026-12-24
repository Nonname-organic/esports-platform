"use client";

import type { CSSProperties } from "react";
import { BarChart2, Activity, AlertCircle } from "lucide-react";
import { useTeamAnalytics } from "@/features/teams/hooks/use-teams";
import { WinRateChart } from "@/features/teams/components/win-rate-chart";
import { MonthlyStatsChart } from "@/features/teams/components/monthly-stats-chart";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";

interface AnalyticsTabProps {
  teamId: string;
}

export function AnalyticsTab({ teamId }: AnalyticsTabProps) {
  const { data: analytics, isLoading, isError } = useTeamAnalytics(teamId);

  if (isLoading) {
    return (
      <>
        <div className={p.skel} style={{ height: 300 }} />
        <div className={cn(p.skel, p.mt20)} style={{ height: 280 }} />
      </>
    );
  }

  if (isError) {
    return (
      <div className="ns-empty" data-error>
        <AlertCircle aria-hidden />
        <b>アナリティクスデータの読み込みに失敗しました</b>
      </div>
    );
  }

  const hasWinRate = (analytics?.win_rate_history.length ?? 0) > 0;
  const hasMonthly = (analytics?.monthly_stats.length ?? 0) > 0;

  return (
    <>
      {/* 勝率推移 */}
      <section className="ns-panel">
        <div className="ns-sh">
          <span className="ns-sh-i" style={{ "--sc": "#34d399", "--sb": "rgba(52,211,153,.14)" } as CSSProperties}><Activity aria-hidden /></span>
          <div><h2>勝率推移</h2><p>月別の勝率とレーティング変動</p></div>
        </div>
        <div className="mt-3.5">
          {hasWinRate ? <WinRateChart data={analytics!.win_rate_history} /> : <p className={p.nodata}>データが不足しています</p>}
        </div>
      </section>

      {/* 月別成績 */}
      <section className={cn("ns-panel", p.mt20)}>
        <div className="ns-sh">
          <span className="ns-sh-i"><BarChart2 aria-hidden /></span>
          <div><h2>月別成績</h2><p>月ごとの勝敗数</p></div>
        </div>
        <div className="mt-3.5">
          {hasMonthly ? <MonthlyStatsChart data={analytics!.monthly_stats} /> : <p className={p.nodata}>データが不足しています</p>}
        </div>
      </section>

      {/* サマリー統計 */}
      {analytics && hasWinRate && (
        <section className={cn("ns-panel", p.mt20)}>
          <h2 className={p.h2i} data-jp>期間サマリー</h2>
          <div className={p.sg} style={{ "--n": 4 } as CSSProperties}>
            {(() => {
              const history = analytics.win_rate_history;
              const latestWR = history[history.length - 1]?.win_rate ?? 0;
              const firstWR = history[0]?.win_rate ?? 0;
              const wrDelta = latestWR - firstWR;
              const totalMatches = analytics.monthly_stats.reduce((acc, m) => acc + m.wins + m.losses, 0);
              const totalWins = analytics.monthly_stats.reduce((acc, m) => acc + m.wins, 0);
              const avgWR = totalMatches > 0 ? (totalWins / totalMatches) * 100 : 0;

              return [
                { label: "期間試合数", value: totalMatches.toString(), sub: "総試合", c: undefined },
                { label: "期間勝率", value: `${avgWR.toFixed(1)}%`, sub: "平均", c: avgWR >= 60 ? "g" : avgWR < 40 ? "r" : undefined },
                { label: "勝率変化", value: `${wrDelta >= 0 ? "+" : ""}${(wrDelta * 100).toFixed(1)}%`, sub: "全期間", c: wrDelta >= 0 ? "g" : "r" },
                { label: "最新レーティング", value: (history[history.length - 1]?.rating ?? 0).toLocaleString(), sub: "Rating", c: "v" },
              ].map(({ label, value, sub, c }) => (
                <div key={label}>
                  <p>{label}</p>
                  <b data-c={c}>{value}</b>
                  <p className="mt-0.5">{sub}</p>
                </div>
              ));
            })()}
          </div>
        </section>
      )}
    </>
  );
}
