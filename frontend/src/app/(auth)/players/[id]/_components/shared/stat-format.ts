/** 統計値のフォーマット共通ユーティリティ（空データ対応） */

export const DASH = "—";

export function fmtNum(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return DASH;
  return v.toFixed(digits);
}

export function fmtInt(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return DASH;
  return Math.round(v).toLocaleString();
}

export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v == null || Number.isNaN(v)) return DASH;
  return `${(v * 100).toFixed(digits)}%`;
}

/** win_rate の色（16進。案A の札の大きな数字に使う） */
export function wrHex(v: number | null | undefined): string {
  if (v == null) return "#94a3b8";
  if (v >= 0.6) return "#6ee7b7";
  if (v >= 0.5) return "#fde68a";
  return "#fda4af";
}
