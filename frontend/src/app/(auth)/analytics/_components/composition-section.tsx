"use client";

import { Layers } from "lucide-react";
import { useAnalyticsMapCompositions } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function CompositionSection() {
  const { game, tournamentId, dateFrom, dateTo, map, agent } = useAnalyticsFilterStore();

  // エージェントはサーバーで絞る（各マップ上位 5 件の外にある構成も拾うため）。マップは全マップぶん届いているのでここで絞る
  const { data, isLoading } = useAnalyticsMapCompositions({
    game,
    tournamentId: tournamentId || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    agent: agent || undefined,
  });
  const maps = (data ?? []).filter((m) => !map || m.map_name === map);

  return (
    <section className="rounded-xl border border-white/10 bg-slate-900">
      <div className="flex items-center gap-2 border-b border-white/10 px-5 py-4">
        <div className="rounded-lg bg-teal-500/10 p-1.5">
          <Layers className="h-4 w-4 text-teal-400" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-white">マップ別の構成</h2>
          <p className="text-xs text-slate-500">
            マップごとに、よく使われた 5 体の組み合わせ（使用回数・勝率）{agent && `・${agent} を含むものだけ`}
          </p>
        </div>
      </div>

      <div className="px-5 py-4">
        {isLoading && <div className="h-48 animate-pulse rounded-xl bg-white/5" />}
        {!isLoading && maps.length === 0 && (
          <div className="flex h-32 items-center justify-center">
            <p className="text-sm text-slate-500">
              {map || agent ? "条件に合う構成がありません" : "構成のデータがありません"}
            </p>
          </div>
        )}
        {!isLoading && maps.length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {maps.map((m) => (
              <div key={m.map_id} className="rounded-lg border border-white/10 bg-white/[0.02] p-4">
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-white">{m.map_name}</h3>
                  <span className="text-xs text-slate-500">延べ {m.team_games} チーム</span>
                </div>
                <ol className="space-y-3">
                  {m.compositions.map((c) => (
                    <li key={c.agents.join("/")} className="text-xs">
                      <div className="flex flex-wrap gap-1">
                        {c.agents.map((agent, i) => (
                          <span key={`${agent}-${i}`} className="rounded bg-white/5 px-1.5 py-0.5 text-slate-300">
                            {agent}
                          </span>
                        ))}
                      </div>
                      <p className="mt-1 text-slate-500">
                        {c.games} 回（{pct(c.pick_rate)}）・勝率 {pct(c.win_rate)}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
