import { cn } from "@/lib/utils";

function Shimmer({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-md bg-white/5",
        className,
      )}
    />
  );
}

export function TournamentCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[22px] border border-white/10 bg-white/[0.03]">
      <Shimmer className="h-[214px] rounded-none" />
      <div className="space-y-3 px-[22px] pb-5 pt-4">
        <Shimmer className="h-5 w-3/4" />
        <Shimmer className="h-4 w-1/2" />
        <div className="flex items-center justify-between">
          <Shimmer className="h-4 w-1/3" />
          <Shimmer className="h-4 w-1/4" />
        </div>
        <Shimmer className="h-1.5 w-full rounded-full" />
      </div>
    </div>
  );
}

/** 大会一覧のカードの並び（一覧と読み込み中の表示で同じにする） */
export const TOURNAMENT_GRID = "grid grid-cols-1 gap-[18px] sm:grid-cols-2 sm:gap-x-[22px] sm:gap-y-7 min-[1200px]:grid-cols-3";

export function TournamentGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className={TOURNAMENT_GRID}>
      {Array.from({ length: count }).map((_, i) => (
        <TournamentCardSkeleton key={i} />
      ))}
    </div>
  );
}
