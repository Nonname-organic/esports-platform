import type { CSSProperties } from "react";
import p from "@/components/night/profile.module.css";

interface SummaryCardProps {
  icon: React.ElementType;
  /** アイコンの色（背景はこの色を薄くしたもの） */
  color: string;
  label: string;
  main: string;
  sub?: string;
}

/** アイコン付きの1指標サマリーカード（親は profile.module.css の .sumc） */
export function SummaryCard({ icon: Icon, color, label, main, sub }: SummaryCardProps) {
  return (
    <div style={{ "--c": color } as CSSProperties}>
      <span className={p.ib}><Icon aria-hidden /></span>
      <span>
        <p>{label}</p>
        <b>{main}</b>
        {sub && <small>{sub}</small>}
      </span>
    </div>
  );
}
