"use client";

import type { CSSProperties } from "react";
import { ChevronDown, Filter } from "lucide-react";
import { cn } from "@/lib/utils";
import sc from "@/components/night/scout.module.css";

/**
 * LFT / LFP 共通の絞り込みバー。
 * ステータスは色付きピル（ワンクリック切替・現在値が一目で分かる）、
 * ロール/ランク/地域はラベル付きセレクトを4カラムで幅いっぱいに並べる。
 */
export interface ScoutStatusOption {
  value: string; // "" = すべて
  label: string;
  /** ドットと選択時の色（カードのバッジと同じ系統）。すべて には不要 */
  color?: string;
}

export function ScoutFilterBar({
  statusOptions,
  status,
  onStatus,
  role,
  onRole,
  roles,
  rankMin,
  onRankMin,
  rankMax,
  onRankMax,
  ranks,
  region,
  onRegion,
  regions,
}: {
  statusOptions: ScoutStatusOption[];
  status: string;
  onStatus: (v: string) => void;
  role: string;
  onRole: (v: string) => void;
  roles: readonly string[];
  rankMin: string;
  onRankMin: (v: string) => void;
  rankMax: string;
  onRankMax: (v: string) => void;
  ranks: readonly string[];
  region: string;
  onRegion: (v: string) => void;
  regions: readonly string[];
}) {
  const selects: Array<[string, string, (v: string) => void, readonly string[], string]> = [
    ["ロール", role, onRole, roles, "すべて"],
    ["最低ランク", rankMin, onRankMin, ranks, "指定なし"],
    ["最高ランク", rankMax, onRankMax, ranks, "指定なし"],
    ["地域", region, onRegion, regions, "すべて"],
  ];

  return (
    <div className={cn("ns-panel", sc.sfb)} data-glass>
      <div className={sc.r1}>
        <span className={sc.fl0}>
          <Filter aria-hidden />
          絞り込み
        </span>

        {/* ステータス: 色付きピル */}
        <div className={sc.stp} role="group" aria-label="ステータス">
          <span className={cn(sc.flabel, "hidden sm:inline")}>ステータス</span>
          {statusOptions.map(({ value, label, color }) => (
            <button
              key={value || "ALL"}
              type="button"
              onClick={() => onStatus(value)}
              aria-pressed={status === value}
              data-all={color ? undefined : ""}
              style={color ? ({ "--d": color } as CSSProperties) : undefined}
            >
              {color && <i aria-hidden />}
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 条件セレクト: 幅いっぱいの4カラム（ランクは最低〜最高の範囲指定） */}
      <div className={sc.r2}>
        {selects.map(([label, value, onChange, list, first]) => (
          <label key={label}>
            <span>{label}</span>
            <span className="ns-selw">
              <select value={value} onChange={(e) => onChange(e.target.value)}>
                <option value="">{first}</option>
                {list.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <ChevronDown aria-hidden />
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
