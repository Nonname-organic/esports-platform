"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Search, SlidersHorizontal, Trophy, X, ChevronLeft, ChevronRight, ChevronDown, AlertCircle } from "lucide-react";
import { TournamentCard } from "@/features/tournaments/components/tournament-card";
import { TournamentGridSkeleton, TOURNAMENT_GRID } from "@/features/tournaments/components/tournament-skeleton";
import { useTournamentList } from "@/features/tournaments/hooks/use-tournaments";
import { SELECTABLE_GAMES, type GameType, type TournamentStatus } from "@/types/tournament";
import type { TournamentSortOrder } from "@/features/tournaments/api/tournament-api";
import { PHOTO } from "@/components/night/photos";
import s from "./tournaments.module.css";

// 選択可能タイトルは SELECTABLE_GAMES に一元化（現在は VALORANT のみ）
const GAMES: Array<{ value: GameType | "ALL"; label: string }> = [
  { value: "ALL", label: "すべて" },
  ...SELECTABLE_GAMES,
];

// ステータスはカードのバッジと同じ色（受付中=ティール / 受付終了=アンバー / 開催中=ピンク / 終了=グレー / 中止=ローズ）
const STATUSES: Array<{ value: TournamentStatus | "ALL"; label: string; dot?: string; pulse?: boolean }> = [
  { value: "ALL", label: "すべて" },
  { value: "registration_open", label: "参加受付中", dot: "var(--teal)" },
  { value: "registration_closed", label: "受付終了", dot: "var(--amber)" },
  { value: "ongoing", label: "開催中", dot: "var(--pink)", pulse: true },
  { value: "completed", label: "終了済み", dot: "rgba(255,255,255,.45)" },
  { value: "cancelled", label: "中止", dot: "var(--rose)" },
];

const SORTS: Array<{ value: TournamentSortOrder; label: string }> = [
  { value: "start_at_asc", label: "開催日が近い順" },
  { value: "start_at_desc", label: "開催日が遠い順" },
  { value: "created_at_desc", label: "作成日が新しい順" },
];

function ymNow(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function ymLabel(ym: string): string {
  const [y, m] = ym.split("-");
  return `${y}年${Number(m)}月`;
}

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function TournamentsClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [searchInput, setSearchInput] = useState(searchParams.get("q") ?? "");
  const [game, setGame] = useState<GameType | "ALL">((searchParams.get("game") as GameType) ?? "ALL");
  const [status, setStatus] = useState<TournamentStatus | "ALL">((searchParams.get("status") as TournamentStatus) ?? "ALL");
  const [sort, setSort] = useState<TournamentSortOrder>((searchParams.get("sort") as TournamentSortOrder) ?? "start_at_asc");
  // デフォルトは「当月」。"ALL" で全期間。
  const [month, setMonth] = useState<string>(() => {
    const mp = searchParams.get("month");
    return mp === "all" ? "ALL" : (mp ?? ymNow());
  });

  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [pageIdx, setPageIdx] = useState(0);

  const debouncedSearch = useDebounce(searchInput, 400);

  // フィルター変更時はページを先頭に戻す
  const resetPage = useCallback(() => {
    setCursors([undefined]);
    setPageIdx(0);
  }, []);

  useEffect(() => { resetPage(); }, [debouncedSearch, game, status, sort, month, resetPage]);

  // URL同期
  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("q", debouncedSearch);
    if (game !== "ALL") params.set("game", game);
    if (status !== "ALL") params.set("status", status);
    if (sort !== "start_at_asc") params.set("sort", sort);
    if (month === "ALL") params.set("month", "all");
    else if (month !== ymNow()) params.set("month", month);
    const qs = params.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  }, [debouncedSearch, game, status, sort, month, pathname, router]);

  const params = {
    q: debouncedSearch || undefined,
    game: game !== "ALL" ? game : undefined,
    status: status !== "ALL" ? status : undefined,
    sort,
    month: month !== "ALL" ? month : undefined,
    cursor: cursors[pageIdx],
  };

  const { data, isLoading, isFetching, isError } = useTournamentList(params);

  const handleNext = () => {
    if (data?.meta.has_next && data.meta.cursor) {
      const next = [...cursors.slice(0, pageIdx + 1), data.meta.cursor];
      setCursors(next);
      setPageIdx(pageIdx + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePrev = () => {
    if (pageIdx > 0) {
      setPageIdx(pageIdx - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleReset = () => {
    setSearchInput("");
    setGame("ALL");
    setStatus("ALL");
    setSort("start_at_asc");
    setMonth(ymNow());
  };

  const hasFilters = searchInput || game !== "ALL" || status !== "ALL";
  const tournaments = data?.data ?? [];
  const isFirstPage = pageIdx === 0;
  const hasNext = data?.meta.has_next ?? false;

  const [ymYear, ymMonth] = month === "ALL" ? ["", ""] : month.split("-");

  return (
    <div>
      {/* ページの見出し */}
      <section className={s.lhero}>
        <div className="ns-photo" style={{ "--img": `url(${PHOTO.stage})` } as React.CSSProperties} />
        <div className={s.shade} />
        <div className="ns-beam ns-beam-1" />
        <div className="ns-beam ns-beam-2" />
        <div className="ns-grain" />
        <div className={`ns-pad ${s.lheroIn}`}>
          <div>
            <p className="ns-eyebrow">TOURNAMENTS</p>
            <h1>大会一覧</h1>
            <p className={s.sub}>
              {month === "ALL" ? "すべての期間の大会" : `${ymLabel(month)}に受付・開催する大会`}
            </p>
          </div>

          {/* 月ナビゲーション（デフォルト＝当月） */}
          <div className={s.mnav}>
            {month === "ALL" ? (
              <button type="button" onClick={() => setMonth(ymNow())} className="ns-btn-ghost">
                今月を表示
              </button>
            ) : (
              <>
                <div className={s.mcap}>
                  <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} className={s.mbtn} aria-label="前の月">
                    <ChevronLeft />
                  </button>
                  <span className={s.mlabel}>
                    <span>{ymYear}年</span>
                    <b>{Number(ymMonth)}月</b>
                  </span>
                  <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} className={s.mbtn} aria-label="次の月">
                    <ChevronRight />
                  </button>
                </div>
                <button type="button" onClick={() => setMonth("ALL")} className="ns-btn-ghost">
                  すべて
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="ns-pad">
        {/* フィルターバー */}
        <div className={s.filters}>
          {/* 検索 + ソート */}
          <div className={s.frow}>
            <label className={s.field}>
              <Search aria-hidden />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="大会名で検索..."
                aria-label="大会名で検索"
              />
              {searchInput && (
                <button type="button" onClick={() => setSearchInput("")} aria-label="検索をクリア">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>

            <label className={s.sort}>
              <SlidersHorizontal aria-hidden />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as TournamentSortOrder)}
                aria-label="並び順"
              >
                {SORTS.map(({ value, label }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <ChevronDown className={s.dn} aria-hidden />
            </label>
          </div>

          <div className={s.frow2}>
            {/* ゲームタブ */}
            <div className={s.fg}>
              <span className={s.flabel}>ゲーム</span>
              <div className={s.seg} role="group" aria-label="ゲーム">
                {GAMES.map(({ value, label }) => (
                  <button key={value} type="button" onClick={() => setGame(value)} aria-pressed={game === value}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <span className={s.fdiv} aria-hidden />

            {/* ステータスフィルター（カードのバッジと同じ色） */}
            <div className={s.fg}>
              <span className={s.flabel}>ステータス</span>
              <div className={s.pills} role="group" aria-label="ステータス">
                {STATUSES.map(({ value, label, dot, pulse }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setStatus(value)}
                    aria-pressed={status === value}
                    className={s.pill}
                  >
                    {dot && <i style={{ "--c": dot } as React.CSSProperties} data-pulse={pulse ? "" : undefined} />}
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {hasFilters && (
              <button type="button" onClick={handleReset} className={s.reset}>
                <X aria-hidden />
                リセット
              </button>
            )}
          </div>
        </div>

        {/* 結果件数 */}
        {!isLoading && data ? (
          <p className={s.count}>
            <b>{data.meta.total != null ? data.meta.total : tournaments.length}</b>件
            {isFetching && <em>更新中...</em>}
          </p>
        ) : (
          <div className={s.count} aria-hidden>&nbsp;</div>
        )}

        {/* コンテンツ */}
        <div className={s.list} data-fetching={isFetching && !isLoading ? "" : undefined}>
          {isLoading ? (
            <TournamentGridSkeleton count={12} />
          ) : isError ? (
            <ErrorState onRetry={resetPage} />
          ) : tournaments.length === 0 ? (
            <EmptyState hasFilters={!!hasFilters} onReset={handleReset} />
          ) : (
            <div className={TOURNAMENT_GRID}>
              {tournaments.map((t) => (
                <TournamentCard key={t.id} tournament={t} />
              ))}
            </div>
          )}

          {/* ページネーション */}
          {(hasNext || !isFirstPage) && !isLoading && !isError && (
            <div className={s.pager}>
              <button type="button" onClick={handlePrev} disabled={isFirstPage || isFetching} className="ns-btn-ghost ns-btn-sm">
                <ChevronLeft />
                前のページ
              </button>
              <span>{pageIdx + 1} ページ目</span>
              <button type="button" onClick={handleNext} disabled={!hasNext || isFetching} className="ns-btn-ghost ns-btn-sm">
                次のページ
                <ChevronRight />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState({ hasFilters, onReset }: { hasFilters: boolean; onReset: () => void }) {
  return (
    <div className="ns-empty">
      <Trophy aria-hidden />
      <b>{hasFilters ? "条件に合う大会がありません" : "大会がまだありません"}</b>
      <p>
        {hasFilters
          ? "フィルターを変えて再度お試しください。"
          : "最初の大会が開催されるまでお待ちください。"}
      </p>
      {hasFilters && (
        <button type="button" onClick={onReset} className="ns-btn-ghost ns-btn-sm">
          フィルターをリセット
        </button>
      )}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="ns-empty" data-error="">
      <AlertCircle aria-hidden />
      <b>読み込みに失敗しました</b>
      <p>ネットワークエラーが発生しました。</p>
      <button type="button" onClick={onRetry} className="ns-btn-ghost ns-btn-sm">
        再試行
      </button>
    </div>
  );
}
