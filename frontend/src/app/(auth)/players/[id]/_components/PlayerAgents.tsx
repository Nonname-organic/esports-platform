"use client";

import { Target } from "lucide-react";
import p from "@/components/night/profile.module.css";
import { usePlayerCareer } from "@/features/career/hooks/use-career";
import { AgentCard, type AgentCardData } from "./shared/agent-card";
import { EmptyState } from "./shared/empty-state";

export function PlayerAgents({ playerId }: { playerId: string }) {
  const { data: career, isLoading } = usePlayerCareer(playerId);

  const agents: AgentCardData[] = (career?.agent_usage ?? []).map((a) => ({
    agent: a.agent, games: a.games, win_rate: a.win_rate, pick_rate: null,
    acs: null, kd: null, kda: a.avg_kda,
  }));

  return (
    <>
      <div className={p.th2}>
        <span className="ns-hi"><Target aria-hidden /></span>
        <div><h2>Agents</h2><p>大会でのエージェント別成績</p></div>
      </div>

      {isLoading ? (
        <div className={p.agc}>
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className={p.skel} style={{ height: 150 }} />)}
        </div>
      ) : agents.length === 0 ? (
        <EmptyState icon={Target} title="エージェントデータがありません" desc="大会参加後に表示されます。" />
      ) : (
        <div className={p.agc}>
          {agents.map((a) => <AgentCard key={a.agent} data={a} />)}
        </div>
      )}
    </>
  );
}
