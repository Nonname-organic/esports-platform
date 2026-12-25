import type { CSSProperties } from "react";
import p from "@/components/night/profile.module.css";
import { fmtNum, fmtPct, wrHex } from "./stat-format";

export interface AgentCardData {
  agent: string;
  games: number;
  win_rate: number;
  pick_rate?: number | null;
  acs: number | null;
  kd: number | null;
  kda: number | null;
  mvp_rate?: number | null;
  avg_placement?: number | null;
}

/** Agentカード（Agents タブのグリッド要素）。クリックでAgent詳細へ */
export function AgentCard({ data, onClick }: { data: AgentCardData; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className={p.ag2} style={{ "--wc": wrHex(data.win_rate) } as CSSProperties}>
      <div className={p.agT}>
        <div className="min-w-0">
          <h3>{data.agent}</h3>
          <p>{data.games}試合{data.pick_rate != null ? ` · Pick ${fmtPct(data.pick_rate, 0)}` : ""}</p>
        </div>
        <span className={p.wr}>{fmtPct(data.win_rate, 0)}</span>
      </div>
      <div className={p.mini}>
        <div><b>{fmtNum(data.acs, 0)}</b><p>ACS</p></div>
        <div><b>{fmtNum(data.kd, 2)}</b><p>KD</p></div>
        <div><b>{fmtNum(data.kda, 2)}</b><p>KDA</p></div>
      </div>
    </button>
  );
}
