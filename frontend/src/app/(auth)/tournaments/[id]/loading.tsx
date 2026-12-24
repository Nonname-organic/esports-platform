export default function TournamentDetailLoading() {
  return (
    <div>
      {/* 見出し（バナー）の場所 */}
      <div className="relative h-[468px] overflow-hidden max-md:h-[360px]">
        <div className="ns-art" />
      </div>
      <div className="ns-pad animate-pulse">
        <div className="flex gap-2 border-b border-white/10 py-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-8 w-24 rounded-full bg-white/5" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-11 pb-[120px] pt-9 min-[1200px]:grid-cols-[minmax(0,1fr)_368px]">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-32 rounded-[20px] bg-white/5" />
              ))}
            </div>
            <div className="h-48 rounded-[22px] bg-white/5" />
          </div>
          <div className="space-y-4">
            <div className="h-56 rounded-[22px] bg-white/5" />
            <div className="h-40 rounded-[22px] bg-white/5" />
          </div>
        </div>
      </div>
    </div>
  );
}
