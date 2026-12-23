/**
 * 大会作成フォームの、画面に依らない決まり: サイドバーの印と、ポイント制の確かめと送る形。
 */
import { rankRange } from "@/features/participants/api/participants-api";
import { FORM_STEPS } from "@/types/tournament-create";

export type StepStatus = "active" | "error" | "done" | "todo";

/** 進んだだけでは緑にしない。離れたステップに直す欄が残っていれば赤、無ければ緑 */
export function stepStatus(
  idx: number, current: number, left: ReadonlySet<number>, errorKeys: readonly string[],
): StepStatus {
  if (idx === current) return "active";
  if (!left.has(idx)) return "todo";
  return (FORM_STEPS[idx].fields as readonly string[]).some((f) => errorKeys.includes(f)) ? "error" : "done";
}

/** 作成 API が返した欄の名前（"rank_points.team_cap" など）を、作成画面の欄にする。画面に無い欄は null */
export function formFieldOf(apiField: string): string | null {
  const [top, sub] = apiField.split(".");
  // BO・賞金・スポンサーなどは rules にまとめて送る。rules 全体の確かめは BO の形式だけ
  const key = top === "rules" ? sub ?? "bo_format" : top;
  return FORM_STEPS.some((s) => (s.fields as readonly string[]).includes(key)) ? key : null;
}

type Restriction = Record<string, unknown> | null | undefined;
type PointsInput = { points?: Record<string, string | number>; team_cap?: string | number } | undefined;

const within = (v: unknown, max: number) =>
  v !== "" && v != null && Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= max;

/** ポイント制で、範囲の中のランクの点数（0〜1000）と上限がそろっているか。足りなければその理由 */
export function pointsIssue(restriction: Restriction, rp: PointsInput, ranks: string[]): string | null {
  const bad = rankRange(restriction, ranks).filter((r) => !within(rp?.points?.[r], 1000));
  if (bad.length) {
    const more = bad.length > 3 ? ` ほか${bad.length - 3}件` : "";
    return `点数（0〜1000）が入っていないランクがあります: ${bad.slice(0, 3).join("・")}${more}`;
  }
  if (!within(rp?.team_cap, 100000)) return "チームの合計の上限を入れてください";
  return null;
}

/** 作成 API に送る形。範囲を狭めたあとに残った範囲の外の点数は送らない */
export function rankPointsPayload(restriction: Restriction, rp: PointsInput, ranks: string[]) {
  return {
    points: Object.fromEntries(rankRange(restriction, ranks).map((r) => [r, Number(rp?.points?.[r])])),
    team_cap: Number(rp?.team_cap),
  };
}
