import type { TrendPoint } from "@/types/analytics";

export interface TrendWindow {
  /** M/D */
  from: string;
  to: string;
  matches: number;
  margin: number | null;
  kda: number | null;
}

const DAY = 86_400_000;
const md = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};

/**
 * 日ごとの行を、今日で終わる days 日ずつの n 区切りにまとめる（古い順。最後が直近）。
 * shortcut: 日ごとの平均を試合数で重み付けした近似（KDA は本来は選手ごとの平均）。正確にするなら API が区切りごとに集計して返す
 */
export function toWindows(rows: TrendPoint[], days: number, n = 6, now = Date.now()): TrendWindow[] {
  const today = Date.parse(new Date(now).toISOString().slice(0, 10));
  const acc = Array.from({ length: n }, (_, i) => {
    const end = today - (n - 1 - i) * days * DAY;
    return { from: md(end - (days - 1) * DAY), to: md(end), matches: 0, mSum: 0, mW: 0, kSum: 0, kW: 0 };
  });
  for (const r of rows) {
    // 日付は UTC。時差で「明日」になった行も直近に入れる
    const back = Math.max(0, Math.floor((today - Date.parse(r.date)) / DAY / days));
    const w = acc[n - 1 - back];
    if (!w) continue;
    w.matches += r.matches;
    if (r.avg_round_margin != null) {
      w.mSum += r.avg_round_margin * r.matches;
      w.mW += r.matches;
    }
    // KDA の記録が無い日は 0 で届くので数えない
    if (r.avg_kda > 0) {
      w.kSum += r.avg_kda * r.matches;
      w.kW += r.matches;
    }
  }
  return acc.map(({ from, to, matches, mSum, mW, kSum, kW }) => ({
    from, to, matches, margin: mW ? mSum / mW : null, kda: kW ? kSum / kW : null,
  }));
}
