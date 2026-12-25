"use client";

import { Map as MapIcon } from "lucide-react";
import p from "@/components/night/profile.module.css";
import { usePlayerCareer } from "@/features/career/hooks/use-career";
import { MapCard, type MapCardData } from "./shared/map-card";
import { EmptyState } from "./shared/empty-state";

export function PlayerMaps({ playerId }: { playerId: string }) {
  const { data: career, isLoading } = usePlayerCareer(playerId);

  const maps: MapCardData[] = (career?.map_performance ?? []).map((m) => ({
    map: m.map_name, games: m.games, win_rate: m.win_rate, acs: null, kd: null, kda: null,
    attack_win_rate: null, defense_win_rate: null, first_kill_rate: null,
  }));

  return (
    <>
      <div className={p.th2}>
        <span className="ns-hi"><MapIcon aria-hidden /></span>
        <div><h2>Maps</h2><p>大会でのマップ別成績</p></div>
      </div>

      {isLoading ? (
        <div className={p.agc}>
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className={p.skel} style={{ height: 230 }} />)}
        </div>
      ) : maps.length === 0 ? (
        <EmptyState icon={MapIcon} title="マップデータがありません" desc="大会参加後に表示されます。" />
      ) : (
        <div className={p.agc}>
          {maps.map((m) => <MapCard key={m.map} data={m} />)}
        </div>
      )}
    </>
  );
}
