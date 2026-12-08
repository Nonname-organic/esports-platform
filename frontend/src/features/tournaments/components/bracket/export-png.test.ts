import type { BracketMatch } from "@/types/tournament";
import { LABEL_H, layoutSections, type ExportRound } from "./export-png";

// 画面の buildLayout と同じ置き方（カード 116px、1 枠 132px、上下に 8px の余白）
const card = (x: number, y: number) => ({ match: {} as BracketMatch, x, y, centerY: y + 58 });
const round = (roundNum: number, label: string, cards: ReturnType<typeof card>[]): ExportRound => ({
  roundNum, label, matches: cards,
});

const cardTops = (s: ReturnType<typeof layoutSections>["sections"][number]) =>
  s.section.rounds.flatMap((r) => r.matches.map((m) => s.cardsY + m.y));

describe("layoutSections", () => {
  it("8 チームのシングルエリミで、ラウンド名の帯の下にカードが来る（準々決勝の文字が隠れない）", () => {
    const se = [
      round(1, "準々決勝", [0, 1, 2, 3].map((i) => card(0, i * 132 + 8))),
      round(2, "準決勝", [0, 1].map((i) => card(268, i * 264 + 74))),
      round(3, "決勝", [card(536, 206)]),
    ];
    const layout = layoutSections([{ rounds: se }, { title: "Losers Bracket", rounds: [] }]);

    expect(layout.sections).toHaveLength(1); // 空の敗者側は描かない
    const [s] = layout.sections;
    expect(Math.min(...cardTops(s))).toBeGreaterThanOrEqual(s.labelY + LABEL_H);
    expect(layout.height).toBe(s.bottom);
    expect(layout.width).toBe(536 + 220);
  });

  it("ダブルエリミの敗者側は勝者側の下に積み、決勝のカード（y=0）も文字と重ならない", () => {
    const winners = [
      round(1, "Round 1", [card(0, 8), card(0, 140)]),
      round(2, "グランドファイナル", [card(268, 0)]),
    ];
    const losers = [round(3, "Losers Round 1", [card(0, 8)])];
    const layout = layoutSections([{ rounds: winners }, { title: "Losers Bracket", rounds: losers }]);

    const [w, l] = layout.sections;
    for (const s of layout.sections) {
      expect(Math.min(...cardTops(s))).toBeGreaterThanOrEqual(s.labelY + LABEL_H);
    }
    expect(l.titleY).not.toBeNull();
    expect(l.titleY!).toBeGreaterThan(w.bottom);
    expect(layout.height).toBe(l.bottom);
  });
});
