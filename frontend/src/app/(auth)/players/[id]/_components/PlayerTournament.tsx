"use client";

import { Award } from "lucide-react";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import { CareerTab } from "./career-tab";
import { AchievementsTab } from "./achievements-tab";

/**
 * Tournament タブ。
 * 既存の大会分析（CareerTab: KPI・戦績・エージェント使用率・マップ勝率）を維持しつつ、
 * 実績（AchievementsTab: 大会成績・順位）を統合表示する。
 */
export function PlayerTournament({ playerId }: { playerId: string }) {
  return (
    <>
      <CareerTab playerId={playerId} />
      <section className={cn("ns-panel", p.mt20)}>
        <h2 className={p.h2i} data-jp><Award aria-hidden />大会実績</h2>
        <AchievementsTab playerId={playerId} />
      </section>
    </>
  );
}
