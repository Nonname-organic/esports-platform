"use client";

import type { CSSProperties } from "react";
import { Trophy, Award, Star, Crosshair, Medal, AlertCircle } from "lucide-react";
import { formatDate } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import { usePlayerAchievements } from "@/features/career/hooks/use-career";

interface AchievementsTabProps {
  playerId: string;
}

const ACHIEVEMENT_ICON: Record<string, { icon: React.ElementType; color: string }> = {
  champion: { icon: Trophy, color: "#facc15" },
  runner_up: { icon: Medal, color: "#cbd5e1" },
  mvp: { icon: Star, color: "#c084fc" },
  top_fragger: { icon: Crosshair, color: "#f87171" },
  default: { icon: Award, color: "#b9a8ff" },
};

export function AchievementsTab({ playerId }: AchievementsTabProps) {
  const { data: achievements, isLoading, isError } = usePlayerAchievements(playerId);

  if (isLoading) {
    return (
      <div className={p.ach}>
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className={p.skel} style={{ height: 76 }} />)}
      </div>
    );
  }

  if (isError) {
    return <p className={p.nodata}><AlertCircle aria-hidden className="mr-1.5 inline h-4 w-4" />実績の読み込みに失敗しました</p>;
  }

  if (!achievements || achievements.length === 0) {
    return (
      <div className={p.nodata}>
        <b className="block text-white">まだ実績がありません</b>
        大会で活躍すると実績が記録されます
      </div>
    );
  }

  return (
    <div className={p.ach}>
      {achievements.map((a) => {
        const cfg = ACHIEVEMENT_ICON[a.type] ?? ACHIEVEMENT_ICON.default;
        const Icon = cfg.icon;
        return (
          <div key={a.id}>
            <span className={p.ai2} style={{ "--c": cfg.color } as CSSProperties}><Icon aria-hidden /></span>
            <span className="min-w-0">
              <b>{a.title}</b>
              {a.description && <small>{a.description}</small>}
            </span>
            <time>{a.earned_at ? formatDate(a.earned_at) : ""}</time>
          </div>
        );
      })}
    </div>
  );
}
