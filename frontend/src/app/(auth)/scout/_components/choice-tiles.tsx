"use client";

import { useId, type CSSProperties } from "react";
import sc from "@/components/night/scout.module.css";

/** 複数選択のタイル（LFT・LFP のフォームで共用）。n は1行に並べる数（既定 3） */
export function CheckTiles({ options, value, onChange, n }: {
  options: readonly string[];
  value: string[];
  onChange: (v: string[]) => void;
  n?: number;
}) {
  const toggle = (opt: string) =>
    onChange(value.includes(opt) ? value.filter((x) => x !== opt) : [...value, opt]);
  return (
    <div className={sc.cbg} style={n ? ({ "--n": n } as CSSProperties) : undefined}>
      {options.map((opt) => {
        const on = value.includes(opt);
        return (
          <label key={opt} data-on={on || undefined}>
            <input type="checkbox" checked={on} onChange={() => toggle(opt)} />
            <i aria-hidden />
            {opt}
          </label>
        );
      })}
    </div>
  );
}

/** 1つだけ選ぶタイル。同じ name のラジオなので矢印キーで選び直せる */
export function RadioTiles({ options, value, onChange, n }: {
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  n?: number;
}) {
  const name = useId();
  return (
    <div className={sc.cbg} style={{ "--n": n ?? options.length } as CSSProperties}>
      {options.map((opt) => (
        <label key={opt.value} data-on={value === opt.value || undefined}>
          <input type="radio" name={name} checked={value === opt.value} onChange={() => onChange(opt.value)} />
          <i aria-hidden />
          {opt.label}
        </label>
      ))}
    </div>
  );
}
