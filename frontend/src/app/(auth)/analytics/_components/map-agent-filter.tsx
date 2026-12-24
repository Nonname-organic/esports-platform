"use client";

const SELECT =
  "rounded-lg border border-white/10 bg-slate-800 px-3 py-1.5 text-xs text-slate-300 outline-none focus:border-brand-500";

// 大会や期間を変えて選んだ値が一覧から消えても、選んだまま見えるよう残す（結果は「条件に合う〜がありません」）
const options = (names: string[], value: string) => {
  const sorted = [...new Set(names)].sort();
  return value && !sorted.includes(value) ? [...sorted, value] : sorted;
};

/** セクションの見出しに置く、マップ・エージェントの絞り込み */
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
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label={`${label}をマップで絞り込む`} value={map} onChange={(e) => onMap(e.target.value)} className={SELECT}>
        <option value="">すべてのマップ</option>
        {options(maps, map).map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
      <select aria-label={`${label}をエージェントで絞り込む`} value={agent} onChange={(e) => onAgent(e.target.value)} className={SELECT}>
        <option value="">すべてのエージェント</option>
        {options(agents, agent).map((a) => (
          <option key={a} value={a}>{a}</option>
        ))}
      </select>
    </div>
  );
}
