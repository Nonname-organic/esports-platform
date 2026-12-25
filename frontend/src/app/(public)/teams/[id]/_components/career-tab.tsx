"use client";

import type { CSSProperties } from "react";
import { Trophy, Activity, Award, Swords, Target, Map, AlertCircle } from "lucide-react";
import { useTeamCareer } from "@/features/career/hooks/use-career";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";

interface CareerTabProps {
  teamId: string;
}

export function CareerTab({ teamId }: CareerTabProps) {
  const { data: career, isLoading, isError } = useTeamCareer(teamId);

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
  const maxGames = career.agent_trends[0]?.games || 1;
  const hasMaps = career.map_performance.length > 0;
  const hasAgents = career.agent_trends.length > 0;

  return (
    <>
      {/* KPI */}
      <div className={p.sumc} style={{ marginTop: 0 }}>
        <Kpi color="#b9a8ff" icon={Swords} label="総試合数" value={career.total_matches} />
        <Kpi color="#34d399" icon={Activity} label="勝率" value={`${winRatePct}%`} highlight={career.win_rate >= 0.6} />
        <Kpi color="#facc15" icon={Trophy} label="優勝回数" value={career.championships} />
        <Kpi color="#c084fc" icon={Award} label="大会参加数" value={career.tournaments_played} />
      </div>

      {/* 戦績 + レート */}
      <div className={cn(p.g2, p.mt20)}>
        <section className="ns-panel">
          <h2 className={p.h2i} data-jp>戦績</h2>
          <div className={p.wl}>
            <div className={p.bar3}>
              <i style={{ width: `${career.win_rate * 100}%`, background: "#34d399" }} />
              {career.total_matches > 0 && <i style={{ width: `${(1 - career.win_rate) * 100}%`, background: "#fb7185" }} />}
            </div>
            <div className={p.lb3}>
              <b style={{ color: "#6ee7b7" }}>{career.total_wins}勝</b>
              <span className={p.dim}>勝率 {winRatePct}%</span>
              <b style={{ color: "#fda4af" }}>{career.total_losses}敗</b>
            </div>
          </div>
        </section>

        <section className="ns-panel">
          <h2 className={p.h2i} data-jp>レーティング</h2>
          <div className={p.rate2}>
            <div><b>{career.current_rating?.toLocaleString() ?? "—"}</b><p>現在レート</p></div>
            <div><b style={{ color: "#b9a8ff" }}>{career.peak_rating?.toLocaleString() ?? "—"}</b><p>最高レート</p></div>
          </div>
        </section>
      </div>

      {(hasMaps || hasAgents) && (
        <div className={cn(p.g2, p.mt20)}>
          {/* マップ分析 */}
          {hasMaps && (
            <section className="ns-panel">
              <h2 className={p.h2i} data-jp><Map aria-hidden />マップ分析</h2>
              <div className="mt-2.5">
                {career.map_performance.map((m) => {
                  const pct = Math.round(m.win_rate * 100);
                  return (
                    <div key={m.map_name} className={p.urow}>
                      <span>{m.map_name} <small>{m.games}試合</small></span>
                      <span className={p.tr}><i style={{ width: `${pct}%` }} /></span>
                      <b style={{ color: pct >= 60 ? "#6ee7b7" : pct < 40 ? "#fda4af" : undefined }}>{pct}%</b>
                      <em />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* エージェントトレンド（棒は使った回数、数字は勝率） */}
          {hasAgents && (
            <section className="ns-panel">
              <h2 className={p.h2i} data-jp><Target aria-hidden />エージェントトレンド</h2>
              <div className="mt-2.5">
                {career.agent_trends.slice(0, 8).map((a) => (
                  <div key={a.agent} className={p.urow}>
                    <span>{a.agent}</span>
                    <span className={p.tr}><i style={{ width: `${(a.games / maxGames) * 100}%` }} /></span>
                    <b>{(a.win_rate * 100).toFixed(0)}%</b>
                    <em />
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}

function Kpi({ color, icon: Icon, label, value, highlight }: {
  color: string; icon: React.ElementType; label: string; value: string | number; highlight?: boolean;
}) {
  return (
    <div style={{ "--c": color } as CSSProperties}>
      <span className={p.ib}><Icon aria-hidden /></span>
      <span><p>{label}</p><b style={highlight ? { color: "#6ee7b7" } : undefined}>{value}</b></span>
    </div>
  );
}
