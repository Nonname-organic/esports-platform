import p from "@/components/night/profile.module.css";
import { fmtNum, DASH } from "./stat-format";

export interface MatchRow {
  id: string;
  agent: string | null;
  map_name: string | null;
  won: boolean | null;
  score?: string | null;
  kills: number;
  deaths: number;
  assists: number;
  kd: number | null;
  kda: number | null;
  acs: number | null;
  played_at: string | null;
  onClick?: () => void;
}

/** Matches タブ / Competitive の試合一覧テーブル（狭い画面では横にスクロール） */
export function MatchTable({ rows }: { rows: MatchRow[] }) {
  return (
    <section className="ns-panel" data-tight>
      <div className={p.tblWrap}>
        <table className="ns-tbl" style={{ minWidth: 640 }}>
          <thead>
            <tr>
              <th>結果</th>
              <th>Map</th>
              <th>Agent</th>
              <th>K/D/A</th>
              <th data-r>KD</th>
              <th data-r>KDA</th>
              <th data-r>ACS</th>
              <th data-r>日時</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} onClick={m.onClick} data-click={m.onClick ? true : undefined}>
                <td>
                  <span className={p.res} data-r={m.won === true ? "w" : m.won === false ? "l" : undefined}>
                    {m.won === true ? "WIN" : m.won === false ? "LOSS" : DASH}
                    {m.score ? ` ${m.score}` : ""}
                  </span>
                </td>
                <td className={p.en}>{m.map_name ?? DASH}</td>
                <td className={p.en}>{m.agent ?? DASH}</td>
                <td className={p.kda3}>
                  <span data-k>{m.kills}</span><i>/</i><span data-d>{m.deaths}</span><i>/</i><span data-a>{m.assists}</span>
                </td>
                <td data-r data-n>{fmtNum(m.kd, 2)}</td>
                <td data-r data-n>{fmtNum(m.kda, 2)}</td>
                <td data-r data-n>{fmtNum(m.acs, 0)}</td>
                <td data-r className={p.dim}>
                  {m.played_at ? new Date(m.played_at).toLocaleDateString("ja-JP", { month: "short", day: "numeric" }) : DASH}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
