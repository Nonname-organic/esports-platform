import { combatScore } from "./valorant";

describe("combatScore", () => {
  it("ACS とラウンド数から合計スコアを出す（表示側の 合計 ÷ ラウンド数 で元の ACS に戻る）", () => {
    expect(combatScore(271, 21)).toBe(5691);
    expect(Math.round(combatScore(271, 21) / 21)).toBe(271);
  });

  it("ラウンド数が無ければ 0", () => {
    expect(combatScore(271, 0)).toBe(0);
  });
});
