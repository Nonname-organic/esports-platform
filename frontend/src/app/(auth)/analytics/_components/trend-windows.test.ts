import { toWindows } from "./trend-windows";

const now = Date.parse("2026-12-25T12:00:00Z");
const row = (date: string, matches: number, margin: number | null, kda: number) =>
  ({ date, matches, avg_round_margin: margin, avg_kda: kda, avg_duration_seconds: null });

describe("toWindows", () => {
  it("今日で終わる区切りにまとめ、平均は試合数で重み付けする", () => {
    const w = toWindows([
      row("2026-12-25", 3, 2, 1.2),
      row("2026-11-26", 1, 6, 0), // 29 日前は直近。KDA 0 は記録なし
      row("2026-11-25", 2, null, 1), // 30 日前は一つ前
      row("2026-01-01", 9, 1, 1), // 6 区切りより古い
    ], 30, 6, now);
    expect(w).toHaveLength(6);
    expect(w[5]).toEqual({ from: "11/26", to: "12/25", matches: 4, margin: 3, kda: 1.2 });
    expect(w[4]).toMatchObject({ to: "11/25", matches: 2, margin: null, kda: 1 });
    expect(w.slice(0, 4).every((x) => x.matches === 0)).toBe(true);
  });

  it("時差で今日より先の日付になった行も直近に入れる", () => {
    expect(toWindows([row("2026-12-26", 2, 3, 1)], 7, 6, now)[5].matches).toBe(2);
  });
});
