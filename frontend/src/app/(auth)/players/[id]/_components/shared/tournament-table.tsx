import Link from "next/link";
import p from "@/components/night/profile.module.css";
import { DASH } from "./stat-format";

export interface TournamentRow {
  id: string;
  name: string;
  placement?: string | null;   // 順位（例: "優勝", "TOP4", "3位"）
  agent?: string | null;
  win_rate?: string | null;
  kda?: string | null;
  date?: string | null;
  href?: string;
}

/** 順位の文字から札の色を選ぶ（優勝=金、TOP=銅、ほかは灰） */
function placeTone(placement: string): string | undefined {
  if (placement.includes("優勝")) return "champion";
  if (placement.includes("TOP")) return "top4";
  return undefined;
}

/** 大会成績の一覧テーブル（Tournament / History で使用） */
export function TournamentTable({ rows }: { rows: TournamentRow[] }) {
  return (
    <div className={p.tblWrap} style={{ padding: 0, marginTop: 10 }}>
      <table className="ns-tbl" style={{ minWidth: 560 }}>
        <thead>
          <tr>
            <th>大会</th>
            <th>順位</th>
            <th>Agent</th>
            <th data-r>勝率</th>
            <th data-r>KDA</th>
            <th data-r>日付</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><b>{r.href ? <Link href={r.href} className="hover:underline">{r.name}</Link> : r.name}</b></td>
              <td>{r.placement ? <span className={p.pl} data-p={placeTone(r.placement)}>{r.placement}</span> : DASH}</td>
              <td className={p.en}>{r.agent ?? DASH}</td>
              <td data-r data-n>{r.win_rate ?? DASH}</td>
              <td data-r data-n>{r.kda ?? DASH}</td>
              <td data-r className={p.dim}>{r.date ? new Date(r.date).toLocaleDateString("ja-JP") : DASH}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
