"use client";

import { Swords } from "lucide-react";
import p from "@/components/night/profile.module.css";
import { usePlayerCareer } from "@/features/career/hooks/use-career";

/** Agent Pool: 使用エージェントの起用率/勝率/KDA。最多起用に Favorite Glow。 */
export function AgentPoolCard({ playerId }: { playerId: string }) {
  const { data: c } = usePlayerCareer(playerId);
  const agents = c?.agent_usage ?? [];
  if (agents.length === 0) return null;

  const totalGames = agents.reduce((s, a) => s + a.games, 0) || 1;
  const favorite = agents[0]?.agent;

  return (
    <section className="ns-panel">
      <h2 className={p.h2i}><Swords aria-hidden />Agent Pool</h2>
      <div className={p.apool}>
        {agents.slice(0, 6).map((a) => (
          <div key={a.agent} data-fav={a.agent === favorite || undefined}>
            <span className={p.an}>{a.agent}</span>
            <div className={p.s3}>
              <span><b>{Math.round((a.games / totalGames) * 100)}%</b><p>起用</p></span>
              <span><b data-hl={a.win_rate >= 0.55 || undefined}>{(a.win_rate * 100).toFixed(0)}%</b><p>勝率</p></span>
              <span><b>{a.avg_kda.toFixed(2)}</b><p>KDA</p></span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
