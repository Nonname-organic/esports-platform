import { Suspense } from "react";
import type { Metadata } from "next";
import { TournamentsClient } from "./_components/tournaments-client";
import { TournamentGridSkeleton } from "@/features/tournaments/components/tournament-skeleton";

export const metadata: Metadata = {
  title: "大会一覧",
  description: "参加・観戦できる e-スポーツ大会を探す",
};

export default function TournamentsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TournamentsClient />
    </Suspense>
  );
}

function PageSkeleton() {
  return (
    <div>
      <div className="relative h-[400px] overflow-hidden max-md:h-[300px]">
        <div className="ns-art" />
      </div>
      <div className="ns-pad">
        <div className="-mt-[52px] h-[140px] animate-pulse rounded-3xl border border-white/10 bg-white/[0.04]" />
        <div className="mt-[86px]">
          <TournamentGridSkeleton count={12} />
        </div>
      </div>
    </div>
  );
}
