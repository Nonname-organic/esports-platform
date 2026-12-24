import type { CSSProperties } from "react";
import p from "@/components/night/profile.module.css";
import { mapTone } from "@/components/night/map-tone";
import { fmtNum, fmtPct, wrHex, DASH } from "./stat-format";

export interface MapCardData {
  map: string;
  games: number;
  win_rate: number;
  acs: number | null;
  kd: number | null;
  kda: number | null;
  attack_win_rate?: number | null;
  defense_win_rate?: number | null;
  first_kill_rate?: number | null;
}

/** Mapカード（Maps タブのグリッド要素） */
export function MapCard({ data }: { data: MapCardData }) {
  const [a1, a2] = mapTone(data.map);
  return (
    <div className={p.mpc} style={{ "--a1": `${a1}88`, "--a2": a2 } as CSSProperties}>
      <div className={p.mpArt}>
        <div className="min-w-0">
          <h3>{data.map}</h3>
          <p>{data.games}試合</p>
        </div>
        <span className={p.wr} style={{ "--wc": wrHex(data.win_rate) } as CSSProperties}>{fmtPct(data.win_rate, 0)}</span>
      </div>

      <div className={p.mpBd}>
        {/* Attack / Defense バー */}
        <SideBar label="ATK" value={data.attack_win_rate} color="#ef4444" />
        <SideBar label="DEF" value={data.defense_win_rate} color="#3b82f6" />

        <div className={p.mini} style={{ "--n": 4 } as CSSProperties}>
          <div><b>{fmtNum(data.acs, 0)}</b><p>ACS</p></div>
          <div><b>{fmtNum(data.kd, 2)}</b><p>KD</p></div>
          <div><b>{fmtNum(data.kda, 2)}</b><p>KDA</p></div>
          <div><b>{data.first_kill_rate != null ? fmtPct(data.first_kill_rate, 0) : DASH}</b><p>FK%</p></div>
        </div>
      </div>
    </div>
  );
}

function SideBar({ label, value, color }: { label: string; value: number | null | undefined; color: string }) {
  const pct = value != null ? Math.round(value * 100) : null;
  return (
    <div className={p.sbar}>
      <span>{label}</span>
      <span className={p.tr}>{pct != null && <i style={{ width: `${pct}%`, background: color }} />}</span>
      <em>{pct != null ? `${pct}%` : DASH}</em>
    </div>
  );
}
