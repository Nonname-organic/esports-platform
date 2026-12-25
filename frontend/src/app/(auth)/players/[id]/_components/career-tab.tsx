"use client";

import { Trophy, Star, TrendingUp, Crosshair, Award, AlertCircle } from "lucide-react";
import { usePlayerCareer } from "@/features/career/hooks/use-career";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import { SummaryCard } from "./shared/summary-card";
import { StatsGrid } from "./shared/stats-grid";

interface CareerTabProps {
  playerId: string;
}

export function CareerTab({ playerId }: CareerTabProps) {
  const { data: career, isLoading, isError } = usePlayerCareer(playerId);

  if (isLoading) {
    return (
      <div className={p.sumc} style={{ marginTop: 0 }}>
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className={p.skel} style={{ height: 84 }} />)}
      </div>
    );
  }

  if (isError || !career) {
    return (
      <div className="ns-empty" data-error>
        <AlertCircle aria-hidden />
        <b>キャリアデータの読み込みに失敗しました</b>
      </div>
    );
  }

  const winRatePct = (career.win_rate * 100).toFixed(1);
  const maxGames = career.agent_usage[0]?.games || 1;

  return (
    <>
      {/* KPIグリッド */}
      <div className={p.sumc} style={{ marginTop: 0 }}>
        <SummaryCard icon={Trophy} color="#b9a8ff" label="総試合数" main={String(career.total_matches)} />
        <SummaryCard icon={TrendingUp} color="#34d399" label="勝率" main={`${winRatePct}%`} />
        <SummaryCard icon={Award} color="#facc15" label="優勝回数" main={String(career.championships)} />
        <SummaryCard icon={Star} color="#c084fc" label="MVP回数" main={String(career.mvp_count)} />
      </div>

      {/* 戦績サマリー */}
      <section className={cn("ns-panel", p.mt20)}>
        <h2 className={p.h2i} data-jp><Crosshair aria-hidden />戦績サマリー</h2>
        <StatsGrid
          cols={6}
          items={[
            { label: "勝利", value: `${career.total_wins}`, tone: "g" },
            { label: "敗北", value: `${career.total_losses}`, tone: "r" },
            { label: "大会参加数", value: `${career.tournaments_played}` },
            { label: "平均ACS", value: career.avg_acs.toFixed(1) },
            { label: "平均KDA", value: career.avg_kda.toFixed(2), tone: career.avg_kda >= 1.5 ? "g" : undefined },
            { label: "K/D/A", value: `${career.avg_kills.toFixed(1)}/${career.avg_deaths.toFixed(1)}/${career.avg_assists.toFixed(1)}` },
          ]}
        />
      </section>

      {(career.agent_usage.length > 0 || career.map_performance.length > 0) && (
        <div className={cn(p.g2, p.mt20)}>
          {/* Agent使用率（棒は試合数、数字は勝率と KDA） */}
          {career.agent_usage.length > 0 && (
            <section className="ns-panel">
              <h2 className={p.h2i} data-jp>エージェント使用率 TOP{Math.min(career.agent_usage.length, 8)}</h2>
              <div className="mt-2.5">
                {career.agent_usage.slice(0, 8).map((a) => (
                  <div key={a.agent} className={p.urow}>
                    <span>{a.agent} <small className={p.dim}>{a.games}試合</small></span>
                    <span className={p.tr}><i style={{ width: `${(a.games / maxGames) * 100}%` }} /></span>
                    <b>{(a.win_rate * 100).toFixed(0)}%</b>
                    <em>{a.avg_kda.toFixed(2)}</em>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Map勝率 */}
          {career.map_performance.length > 0 && (
            <section className="ns-panel">
              <h2 className={p.h2i} data-jp>マップ勝率</h2>
              <div className="mt-2.5">
                {career.map_performance.map((m) => {
                  const pct = Math.round(m.win_rate * 100);
                  return (
                    <div key={m.map_name} className={p.urow}>
                      <span>{m.map_name} <small className={p.dim}>{m.games}試合</small></span>
                      <span className={p.tr}><i style={{ width: `${pct}%` }} /></span>
                      <b style={{ color: pct >= 60 ? "#6ee7b7" : pct >= 40 ? undefined : "#fda4af" }}>{pct}%</b>
                      <em />
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}
