/**
 * 大会作成フォームのサイドバーの印と、ポイント制の確かめ（2026-12-24 の指摘: 未入力のまま進むと緑のチェックが付いた）。
 */
import { SUPPORTED_GAMES } from "@/types/tournament-create";
import { formFieldOf, pointsIssue, rankPointsPayload, stepStatus } from "./create-form";

jest.mock("@/lib/api-client", () => ({ apiClient: {}, ApiError: class extends Error {} }));

const RANKS = [...SUPPORTED_GAMES.VALORANT.ranks];

describe("stepStatus", () => {
  it("進んだだけでは緑にせず、離れたステップに未入力が残れば赤", () => {
    const left = new Set([0]);
    expect(stepStatus(0, 1, left, ["name"])).toBe("error");
    expect(stepStatus(0, 1, left, [])).toBe("done");
    expect(stepStatus(0, 1, left, ["start_at"])).toBe("done"); // 別のステップの欄は数えない
    expect(stepStatus(1, 1, left, ["start_at"])).toBe("active");
    expect(stepStatus(2, 1, left, [])).toBe("todo"); // まだ開いていないステップ
  });
});

describe("ポイント制", () => {
  const range = { min_rank: "ダイヤモンド1", max_rank: "ダイヤモンド3" };

  it("範囲の中のランクの点数と上限がそろうまで理由を返す", () => {
    expect(pointsIssue(range, { points: { "ダイヤモンド1": 6 }, team_cap: 30 }, RANKS))
      .toBe("点数（0〜1000）が入っていないランクがあります: ダイヤモンド2・ダイヤモンド3");
    expect(pointsIssue(range, { points: { "ダイヤモンド1": 6, "ダイヤモンド2": 0, "ダイヤモンド3": "7" }, team_cap: "" }, RANKS))
      .toBe("チームの合計の上限を入れてください");
    expect(pointsIssue(range, { points: { "ダイヤモンド1": 6, "ダイヤモンド2": 0, "ダイヤモンド3": "1001" }, team_cap: 30 }, RANKS))
      .toContain("ダイヤモンド3");
    expect(pointsIssue(range, { points: { "ダイヤモンド1": 6, "ダイヤモンド2": 0, "ダイヤモンド3": "7" }, team_cap: "30" }, RANKS))
      .toBeNull();
    // 範囲の指定が無ければ全 25 段階
    expect(pointsIssue({}, { points: {}, team_cap: 30 }, RANKS)).toContain("ほか22件");
  });

  it("送るのは範囲の中の点数だけで、数にそろえる", () => {
    const rp = { points: { "ゴールド1": 3, "ダイヤモンド1": "6", "ダイヤモンド2": 6, "ダイヤモンド3": 7 }, team_cap: "30" };
    expect(rankPointsPayload(range, rp, RANKS)).toEqual({
      points: { "ダイヤモンド1": 6, "ダイヤモンド2": 6, "ダイヤモンド3": 7 }, team_cap: 30,
    });
  });
});

describe("formFieldOf", () => {
  it("作成 API の欄の名前を、作成画面の欄にする（画面に無い欄と本文全体の確かめは null）", () => {
    expect(formFieldOf("name")).toBe("name");
    expect(formFieldOf("season")).toBe("season"); // 基本情報のステップに入れた
    expect(formFieldOf("rank_points.points.アイアン1")).toBe("rank_points");
    expect(formFieldOf("rules")).toBe("bo_format"); // rules 全体の確かめは BO の形式
    expect(formFieldOf("rules.bo_overrides")).toBe("bo_overrides");
    expect(formFieldOf("lineup_size")).toBeNull();
    expect(formFieldOf("")).toBeNull();
  });
});
