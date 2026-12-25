import type { CSSProperties } from "react";
import p from "@/components/night/profile.module.css";

export interface StatItem {
  label: string;
  value: string;
  hint?: string;
  highlight?: boolean;
  /** 値の色: g=緑 r=赤 v=紫 */
  tone?: "g" | "r" | "v";
}

interface StatsGridProps {
  items: StatItem[];
  cols?: 2 | 3 | 4 | 6;
}

/** ラベル/値の札の並び。値が "—"（空データ）でも崩れないよう統一表示 */
export function StatsGrid({ items, cols = 3 }: StatsGridProps) {
  return (
    <div className={p.sg} style={{ "--n": cols } as CSSProperties}>
      {items.map(({ label, value, hint, highlight, tone }) => (
        <div key={label} data-hl={highlight || undefined}>
          <p>
            {label}
            {hint && <small> ({hint})</small>}
          </p>
          <b data-c={tone}>{value}</b>
        </div>
      ))}
    </div>
  );
}
