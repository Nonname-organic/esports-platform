"use client";

import { Map as MapIcon } from "lucide-react";
import p from "@/components/night/profile.module.css";
import { usePlayerCareer } from "@/features/career/hooks/use-career";

/** Map Performance: マップ別勝率。 */
export function MapPerformanceCard({ playerId }: { playerId: string }) {
  const { data: c } = usePlayerCareer(playerId);
  const maps = c?.map_performance ?? [];
  if (maps.length === 0) return null;

  return (
    <section className="ns-panel">
      <h2 className={p.h2i}><MapIcon aria-hidden />Map Performance</h2>
      <ul className={p.mperf}>
        {maps.slice(0, 6).map((m) => {
          const wr = Math.round(m.win_rate * 100);
          const good = m.win_rate >= 0.5;
          return (
            <li key={m.map_name}>
              <span>{m.map_name}</span>
              <span className={p.tr}><i data-low={!good || undefined} style={{ width: `${wr}%` }} /></span>
              <em><b data-hl={good || undefined}>{wr}%</b> · {m.games}戦</em>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
