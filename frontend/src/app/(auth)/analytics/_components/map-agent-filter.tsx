"use client";

import { ChevronDown } from "lucide-react";
import s from "./analytics.module.css";

// 大会や期間を変えて選んだ値が一覧から消えても、選んだまま見えるよう残す（結果は「条件に合う〜がありません」）
const options = (names: string[], value: string) => {
  const sorted = [...new Set(names)].sort();
  return value && !sorted.includes(value) ? [...sorted, value] : sorted;
};

/** セクションの見出しの下に置く、マップ・エージェントの絞り込み */
export function MapAgentFilter({ label, maps, agents, map, agent, onMap, onAgent }: {
  /** 読み上げで区別するためのセクション名 */
  label: string;
  maps: string[];
  agents: string[];
  map: string;
  agent: string;
  onMap: (map: string) => void;
  onAgent: (agent: string) => void;
}) {
  return (
    <div className={s.flt}>
      <span className="ns-selw">
        <select aria-label={`${label}をマップで絞り込む`} value={map} onChange={(e) => onMap(e.target.value)}>
          <option value="">すべてのマップ</option>
          {options(maps, map).map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        <ChevronDown aria-hidden />
      </span>
      <span className="ns-selw">
        <select aria-label={`${label}をエージェントで絞り込む`} value={agent} onChange={(e) => onAgent(e.target.value)}>
          <option value="">すべてのエージェント</option>
          {options(agents, agent).map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        <ChevronDown aria-hidden />
      </span>
    </div>
  );
}
