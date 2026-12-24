"use client";

import { usePlayerRankCard } from "@/features/rankings/hooks/use-rankings";
import { RankCard } from "@/components/rank-card";
import p from "@/components/night/profile.module.css";

/** プレイヤープロフィールの Rank Card（Achievement と横並び配置可）。 */
export function PlayerRankCard({ playerId }: { playerId: string }) {
  const { data: card, isLoading } = usePlayerRankCard(playerId);
  if (isLoading) return <div className={p.skel} style={{ height: 224 }} />;
  if (!card) return null;
  return <RankCard card={card} heading="RANK" />;
}
