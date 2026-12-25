import type { CSSProperties, ReactNode } from "react";
import s from "./analytics.module.css";

/** style に CSS 変数（--c など）を渡す */
export const cssVars = (vars: Record<string, string | number>) => vars as CSSProperties;

/** 統計画面のセクション：英字の札・見出し・説明と、右端の操作 */
export function Sec({ tag, color, title, sub, right, children }: {
  tag: string;
  color: string;
  title: string;
  sub?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={s.sec} style={cssVars({ "--c": color })}>
      <div className={s.sh}>
        <div>
          <p className={s.tgl}>{tag}</p>
          <h2>{title}</h2>
          {sub && <p className={s.d}>{sub}</p>}
        </div>
        {right && <div className={s.rt}>{right}</div>}
      </div>
      {children}
    </section>
  );
}
