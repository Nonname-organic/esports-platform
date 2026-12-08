/**
 * 主催者のデザイン（rules.bracket_theme）を、画面と PNG で同じ配色にするための小物。
 * 色が指定されていない項目は今までの配色のままにする。
 */
import type { CSSProperties } from "react";
import type { BracketTheme } from "@/types/tournament";

/** 編集画面の色の初期値。これと同じ色は保存しない（未指定＝今までの配色） */
export const DEFAULT_COLORS = {
  card_color: "#0f172a",
  text_color: "#e2e8f0",
  accent_color: "#2563eb",
  line_color: "#64748b",
} as const;

/** "#RRGGBB" を透明度つきの rgba() にする */
export function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** 大会の rules から取り出す。項目が 1 つも無ければ null（今までの見た目） */
export function themeFromRules(rules: Record<string, unknown> | null | undefined): BracketTheme | null {
  const theme = rules?.bracket_theme as BracketTheme | null | undefined;
  return theme && Object.values(theme).some(Boolean) ? theme : null;
}

/** 編集画面の値を保存の形にする。空欄と既定と同じ色は送らない。何も残らなければ null */
export function themeForSave(values: Record<keyof BracketTheme, string>): BracketTheme | null {
  const defaults: Record<string, string> = DEFAULT_COLORS;
  const kept = Object.entries(values)
    .map(([k, v]) => [k, (v ?? "").trim()])
    .filter(([k, v]) => v && v !== defaults[k]);
  return kept.length ? Object.fromEntries(kept) : null;
}

/**
 * サイトのトーナメント表に渡す CSS 変数。主催者が決めた項目だけ入れ、
 * 部品側は var(--bk-*, 今までの色) で読むので、無い項目は今までの見た目のまま。
 */
export function themeVars(theme: BracketTheme | null | undefined): CSSProperties {
  const t = theme ?? {};
  const v: Record<string, string> = {};
  // 背景画像の上でもラウンド名が読めるよう、背景があるときはカードの色の地を敷く
  if (t.card_color || t.background_url) v["--bk-card"] = t.card_color || DEFAULT_COLORS.card_color;
  if (t.text_color) v["--bk-text"] = t.text_color;
  if (t.accent_color) {
    v["--bk-accent"] = t.accent_color;
    v["--bk-accent-bg"] = withAlpha(t.accent_color, 0.12);
  }
  if (t.line_color) v["--bk-line"] = t.line_color;
  return v as CSSProperties;
}

/** PNG に描くときの色。指定の無い色は画面と同じ既定の色 */
export function exportPalette(theme: BracketTheme | null | undefined) {
  const t = theme ?? {};
  return {
    card: t.card_color || "#0f172a",
    cardBorder: t.line_color ? withAlpha(t.line_color, 0.5) : "rgba(255,255,255,0.12)",
    header: t.text_color ? withAlpha(t.text_color, 0.04) : "rgba(255,255,255,0.04)",
    label: t.text_color ? withAlpha(t.text_color, 0.7) : "#94a3b8",
    text: t.text_color || "#e2e8f0",
    textDim: t.text_color ? withAlpha(t.text_color, 0.45) : "#64748b",
    winner: t.text_color || "#ffffff",
    winnerBg: withAlpha(t.accent_color || "#2563eb", 0.18),
    accent: t.accent_color || "#2563eb",
    line: t.line_color || "rgba(255,255,255,0.18)",
    stream: "#ef4444",
  };
}

export type ExportPalette = ReturnType<typeof exportPalette>;
