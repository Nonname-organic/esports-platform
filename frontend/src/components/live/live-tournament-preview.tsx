"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { ListResponse, TournamentSummary } from "@/types/tournament";
import { TournamentLiveCard } from "./tournament-live-card";
import s from "./live.module.css";

/** 「開催中(LIVE)」の大会プレビュー。 */
export function LiveTournamentPreview({ initial }: { initial: TournamentSummary[] }) {
  // 60秒ごとに再取得。タブ非表示中は自動停止（refetchIntervalInBackground: false）。
  const { data } = useQuery({
    queryKey: ["live", "ongoing-tournaments"],
    queryFn: async () => {
      const res = await apiClient.get<ListResponse<TournamentSummary>>(
        "/api/v1/tournaments?status=ongoing&limit=3",
      );
      return res.data;
    },
    initialData: initial,
    refetchInterval: 60000,
    refetchIntervalInBackground: false,
    staleTime: 30000,
  });

  const tournaments = (data ?? []).slice(0, 3);
  if (tournaments.length === 0) return null;

  return (
    <section className={s.onair}>
      <div className={s.lvHead}>
        <div>
          <p className="ns-eyebrow">LIVE NOW</p>
          <h2>
            <span><em>開催中</em>の大会</span>
            <span className="ns-badge" data-tone="live">LIVE</span>
          </h2>
        </div>
        <Link href="/tournaments?status=ongoing" className={s.more}>
          すべて見る
          <ChevronRight aria-hidden />
        </Link>
      </div>

      <div className={s.lvGrid}>
        {tournaments.map((t) => (
          <TournamentLiveCard key={t.id} t={t} mode="live" />
        ))}
      </div>
    </section>
  );
}
