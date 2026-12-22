"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ZoomIn, ZoomOut, RotateCcw, Calendar, Radio, X, ExternalLink, Download, Settings } from "lucide-react";
import { matchApi } from "@/features/matches/api/match-api";
import { MatchOverviewTab } from "@/features/matches/components/match-overview-tab";
import { useAuthStore } from "@/store/auth-store";
import { useTournamentPermissions } from "@/features/tournament-staff/api/staff-api";
import { cn, formatDate } from "@/lib/utils";
import { downloadBlob, renderBracketPng } from "./export-png";
import { getRoundLabel } from "./round-label";
import { themeVars } from "./theme";
import type { BracketMatch, BracketResponse, BracketTheme } from "@/types/tournament";

// ── レイアウト定数 ─────────────────────────────────────────────────────────────
// CARD_H はカード側にも height として適用する（ここだけ変えると配置とズレるため）。
const CARD_W = 220;
const CARD_H = 116;        // ヘッダー(34) + チーム行(40×2) + 区切り線
const SLOT_GAP = 16;       // カード間の垂直ギャップ
const SLOT_H = CARD_H + SLOT_GAP;
const COL_GAP = 48;        // ラウンド間の水平ギャップ
const COL_W = CARD_W + COL_GAP;
// ラウンドラベル(24) + 下マージン(12)。カードとコネクタ線を同じだけ下げる。
const ROUND_LABEL_H = 36;
// 主催者のロゴと見出しの帯（h-12 + mb-4）。PNG の BAND_H と同じ
const BAND_H = 64;
// 主催者の色（CSS 変数）。無いときは今までの色（slate-200 / brand-400）
const TEXT = "var(--bk-text, #e2e8f0)";
const ACCENT = "var(--bk-accent, #60a5fa)";

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2.0;
const ZOOM_STEP = 0.15;

// ── 型 ────────────────────────────────────────────────────────────────────────
interface PositionedMatch {
  match: BracketMatch;
  x: number;
  y: number;
  centerY: number;
}

interface RoundData {
  roundNum: number;
  label: string;
  matches: PositionedMatch[];
}

interface BracketViewProps {
  bracket: BracketResponse;
  className?: string;
  /** 主催者のデザイン（大会の rules.bracket_theme）。無ければ今までの見た目 */
  theme?: BracketTheme | null;
}

// ── ユーティリティ ────────────────────────────────────────────────────────────

function buildLayout(rounds: { roundNum: number; matches: BracketMatch[] }[]): {
  layoutRounds: RoundData[];
  totalWidth: number;
  totalHeight: number;
} {
  const firstRoundCount = rounds[0]?.matches.length ?? 1;
  const totalHeight = firstRoundCount * SLOT_H + ROUND_LABEL_H;
  const layoutRounds: RoundData[] = [];

  rounds.forEach(({ roundNum, matches }, ri) => {
    const slotsPerMatch = Math.pow(2, ri);
    const posMatches: PositionedMatch[] = matches.map((match, mi) => {
      const y = mi * slotsPerMatch * SLOT_H + ((slotsPerMatch * SLOT_H - CARD_H) / 2);
      const centerY = y + CARD_H / 2;
      return { match, x: ri * COL_W, y, centerY };
    });

    const side = matches[0]?.bracket_side ?? null;
    const fromEnd = rounds.length - ri;
    layoutRounds.push({
      roundNum,
      // ri は描画している列の位置。勝者側・敗者側で別々に buildLayout を
      // 呼ぶため、ここでの位置はそのブラケット内での順番になる。
      label: getRoundLabel(ri + 1, fromEnd, "single_elimination", side),
      matches: posMatches,
    });
  });

  const totalWidth = rounds.length * COL_W;
  return { layoutRounds, totalWidth, totalHeight };
}

function buildDELayout(allRounds: { roundNum: number; matches: BracketMatch[] }[]): {
  winners: RoundData[];
  losers: RoundData[];
  finals: RoundData[];
  totalWidth: number;
  totalHeight: number;
} {
  const winnerRounds = allRounds.filter(r =>
    r.matches.some(m => m.bracket_side === "winners" || m.bracket_side == null)
    && !r.matches.some(m => m.bracket_side === "grand_finals" || m.bracket_side === "losers")
  );
  const loserRounds = allRounds.filter(r =>
    r.matches.some(m => m.bracket_side === "losers")
  );
  const finalRounds = allRounds.filter(r =>
    r.matches.some(m => m.bracket_side === "grand_finals")
  );

  // fallback: split by round count for SE-like API
  if (winnerRounds.length === 0 && loserRounds.length === 0) {
    const half = Math.ceil(allRounds.length / 2);
    const se = allRounds.slice(0, half);
    const { layoutRounds: w, totalHeight: wH } = buildLayout(se);
    return {
      winners: w,
      losers: [],
      finals: [],
      totalWidth: allRounds.length * COL_W,
      totalHeight: wH,
    };
  }

  const { layoutRounds: wRounds, totalHeight: wH } = buildLayout(
    winnerRounds.map(r => ({ roundNum: r.roundNum, matches: r.matches }))
  );
  const { layoutRounds: lRounds, totalHeight: lH } = buildLayout(
    loserRounds.map(r => ({ roundNum: r.roundNum, matches: r.matches }))
  );
  const finalsLayouts: RoundData[] = finalRounds.map((r, ri) => ({
    roundNum: r.roundNum,
    label: "グランドファイナル",
    matches: r.matches.map((match, mi) => ({
      match,
      x: (winnerRounds.length + ri) * COL_W,
      y: mi * (CARD_H + 12),
      centerY: mi * (CARD_H + 12) + CARD_H / 2,
    })),
  }));

  return {
    winners: wRounds,
    losers: lRounds,
    finals: finalsLayouts,
    totalWidth: (winnerRounds.length + loserRounds.length + finalRounds.length) * COL_W,
    totalHeight: wH + lH + 48,
  };
}

// ── メインコンポーネント ───────────────────────────────────────────────────────
export function BracketView({ bracket, className, theme }: BracketViewProps) {
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<BracketMatch | null>(null);
  const [exporting, setExporting] = useState(false);
  const outerRef = useRef<HTMLDivElement>(null);

  const changeZoom = useCallback((delta: number) => {
    setZoom(z => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z + delta)));
  }, []);

  // Ctrl + scroll でズーム
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        changeZoom(-e.deltaY * 0.003);
      }
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, [changeZoom]);

  const sortedRounds = Object.entries(bracket.rounds)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([rn, matches]) => ({
      roundNum: Number(rn),
      matches: [...matches].sort((a, b) => a.match_number - b.match_number),
    }));

  const isDE = bracket.format === "double_elimination";

  const { layoutRounds, winners, losers, finals, totalWidth, totalHeight } = (() => {
    if (isDE) {
      const de = buildDELayout(sortedRounds);
      return { layoutRounds: [], ...de };
    }
    const se = buildLayout(sortedRounds);
    return { ...se, winners: [], losers: [], finals: [] };
  })();

  const rounds = isDE ? [...winners, ...finals] : layoutRounds;
  const band = theme?.logo_url || theme?.title ? BAND_H : 0;

  const exportPng = async (withBackground: boolean) => {
    setExporting(true);
    try {
      // 画面のDOMではなく同じ座標から描き直す。ズームやスクロールの影響を受けない。
      const blob = await renderBracketPng(
        [{ rounds }, { title: "Losers Bracket", rounds: losers }],
        { scale: 2, theme, withBackground },
      );
      downloadBlob(blob, "bracket.png");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={cn("relative flex flex-col", className)}>
      {/* ── ズームコントロール ── */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="text-xs text-slate-500">
            {bracket.format === "double_elimination" ? "ダブルエリミネーション" : "シングルエリミネーション"}
          </span>
          <span className="hidden text-xs text-slate-600 sm:inline">•</span>
          <span className="hidden text-xs text-slate-500 sm:inline">Ctrl+スクロールでズーム</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {([
            [false, "PNG（透過）", "背景を透過したPNGとして保存します（配信のオーバーレイ向け）"],
            [true, "PNG（背景あり）", "主催者の背景画像（無ければ画面と同じ地の色）を敷いたPNGとして保存します"],
          ] as const).map(([withBackground, label, hint]) => (
            <button
              key={label}
              onClick={() => exportPng(withBackground)}
              disabled={exporting}
              className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-400 transition-colors hover:text-white disabled:opacity-50"
              title={hint}
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? "出力中..." : label}
            </button>
          ))}
          <ZoomControls
            zoom={zoom}
            onZoomIn={() => changeZoom(ZOOM_STEP)}
            onZoomOut={() => changeZoom(-ZOOM_STEP)}
            onReset={() => setZoom(1)}
          />
        </div>
      </div>

      {/* ── キャンバス ── */}
      <div
        ref={outerRef}
        className="overflow-auto rounded-xl border border-white/10 bg-slate-950"
        style={{ cursor: "grab" }}
      >
        <div
          className="relative p-8 transition-transform duration-100"
          style={{
            ...themeVars(theme),
            ...(theme?.background_url ? {
              backgroundImage: `url("${theme.background_url}")`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            } : {}),
            transform: `scale(${zoom})`,
            transformOrigin: "top left",
            width: totalWidth + 64,
            height: (isDE ? totalHeight + 80 : totalHeight) + band + 64,
            minWidth: "max-content",
          }}
        >
          {/* 主催者のロゴと見出し（PNG にも同じ帯を描く） */}
          {band > 0 && (
            <div className="mb-4 flex h-12 items-center gap-3">
              {theme?.logo_url && (
                <img src={theme.logo_url} alt="" className="h-12 w-12 object-contain" />
              )}
              {theme?.title && (
                <p className="whitespace-nowrap text-2xl font-black" style={{ color: TEXT }}>
                  {theme.title}
                </p>
              )}
            </div>
          )}

          {/* Winners / SE ブラケット */}
          <BracketGrid
            rounds={rounds}
            totalRounds={rounds.length}
            onSelect={setSelected}
            selected={selected}
          />

          {/* Losers ブラケット（DE） */}
          {isDE && losers.length > 0 && (
            <div style={{ marginTop: 48 }}>
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-600">
                Losers Bracket
              </p>
              <BracketGrid
                rounds={losers}
                totalRounds={losers.length}
                onSelect={setSelected}
                selected={selected}
              />
            </div>
          )}
        </div>
      </div>

      {/* ── マッチ詳細パネル ── */}
      {selected && (
        <MatchDetailPanel match={selected} tournamentId={bracket.tournament_id} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

// ── ブラケットグリッド（SE / Winnersブラケット共用）──────────────────────────
interface BracketGridProps {
  rounds: RoundData[];
  totalRounds: number;
  onSelect: (m: BracketMatch) => void;
  selected: BracketMatch | null;
}

function BracketGrid({ rounds, totalRounds, onSelect, selected }: BracketGridProps) {
  if (rounds.length === 0) return null;
  const firstRoundCount = rounds[0]?.matches.length ?? 1;
  const gridH = firstRoundCount * SLOT_H + ROUND_LABEL_H;

  return (
    <div className="relative" style={{ height: gridH, width: totalRounds * COL_W }}>
      {/* SVGコネクター。カードはラウンドラベル分だけ下にあるので、線も同じだけ下げる。
          線の色は子の line に引き継がれる */}
      <svg
        className="pointer-events-none absolute inset-x-0"
        style={{ top: ROUND_LABEL_H, stroke: "var(--bk-line, rgba(255,255,255,0.12))" }}
        width={totalRounds * COL_W}
        height={gridH}
      >
        {rounds.slice(0, -1).map(({ matches }, ri) => (
          <g key={ri}>
            {matches.map(({ match, centerY }, mi) => {
              // 対応する次ラウンドのマッチ
              const nextRound = rounds[ri + 1];
              if (!nextRound) return null;
              const parentMatch = nextRound.matches[Math.floor(mi / 2)];
              if (!parentMatch) return null;

              const x1 = ri * COL_W + CARD_W;
              const x2 = (ri + 1) * COL_W;
              const xMid = x1 + COL_GAP / 2;

              return (
                <g key={match.id}>
                  {/* マッチ右端 → 垂直線の合流点 */}
                  <line
                    x1={x1} y1={centerY}
                    x2={xMid} y2={centerY}
                    strokeWidth="1.5"
                  />
                  {/* 合流点 → 次マッチ左端 (偶数・奇数ペアの最後だけ描画) */}
                  {mi % 2 === 1 && (
                    <>
                      <line
                        x1={xMid} y1={rounds[ri].matches[mi - 1].centerY}
                        x2={xMid} y2={centerY}
                        strokeWidth="1.5"
                      />
                      <line
                        x1={xMid} y1={parentMatch.centerY}
                        x2={x2} y2={parentMatch.centerY}
                        strokeWidth="1.5"
                      />
                    </>
                  )}
                </g>
              );
            })}
          </g>
        ))}
      </svg>

      {/* ラウンドヘッダー + カード */}
      {rounds.map(({ roundNum, label, matches }, ri) => (
        <div
          key={roundNum}
          className="absolute top-0"
          style={{ left: ri * COL_W, width: CARD_W }}
        >
          {/* ラウンドラベル */}
          <div className="mb-3 flex items-center justify-center">
            <span
              className="rounded-full px-3 py-1 text-xs font-semibold"
              style={{ background: "var(--bk-card, rgba(255,255,255,0.05))", color: "var(--bk-text, #64748b)" }}
            >
              {label}
            </span>
          </div>

          {/* マッチカード群 */}
          {matches.map(({ match, y }) => (
            <div
              key={match.id}
              className="absolute"
              style={{ top: y + ROUND_LABEL_H, width: CARD_W }}
            >
              <BracketMatchCard
                match={match}
                isSelected={selected?.id === match.id}
                onClick={() => onSelect(match)}
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// ── マッチカード ──────────────────────────────────────────────────────────────
interface BracketMatchCardProps {
  match: BracketMatch;
  isSelected: boolean;
  onClick: () => void;
}

function BracketMatchCard({ match, isSelected, onClick }: BracketMatchCardProps) {
  const isOngoing = match.status === "ongoing";
  const isCompleted = match.status === "completed";

  return (
    <button
      onClick={onClick}
      // 高さを CARD_H で固定し、レイアウト計算（配置・コネクタ線）とのズレを防ぐ
      style={{ height: CARD_H, backgroundColor: "var(--bk-card, #0f172a)" }}
      className={cn(
        "flex w-full flex-col overflow-hidden rounded-lg border text-left transition-all duration-150 will-change-transform",
        "hover:-translate-y-0.5 hover:border-brand-500/50 hover:shadow-md hover:shadow-brand-500/10",
        "focus:outline-none focus:ring-2 focus:ring-brand-500/50",
        isSelected && "border-brand-500/70 shadow-md shadow-brand-500/10",
        // LIVE: 赤点滅 + Glow / Completed: 少しフェード / それ以外: 通常
        isOngoing && !isSelected && "border-red-500/50 shadow-[0_0_18px_-4px_rgba(239,68,68,0.6)] animate-glow-pulse",
        isCompleted && !isSelected && "border-white/8 opacity-95",
        !isOngoing && !isCompleted && !isSelected && "border-white/8",
      )}
      aria-label={`${match.team1?.name ?? "TBD"} vs ${match.team2?.name ?? "TBD"}`}
    >
      {/* ステータスバー */}
      {isOngoing && (
        <div className="flex shrink-0 items-center gap-1.5 border-b border-red-500/20 bg-red-500/10 px-2.5 py-1">
          <span className="h-1.5 w-1.5 animate-live-blink rounded-full bg-red-400" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-red-400">Live</span>
        </div>
      )}
      {!isOngoing && (
        <div className="flex shrink-0 items-center justify-between gap-1 border-b border-white/5 px-2.5 py-1">
          <span className="text-[10px] text-slate-600">
            M{match.match_number}
            {match.scheduled_at && (
              <span className="ml-1.5">· {new Date(match.scheduled_at).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" })}</span>
            )}
          </span>
          {/* どの試合が配信されるかは観戦側が一番知りたい情報。
              印を出すだけでなく、ここから配信へ直接飛べるようにする。 */}
          {match.stream_url && (
            <a
              href={match.stream_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title="配信を見る"
              className="flex items-center gap-0.5 rounded bg-red-500/15 px-1 text-[9px] font-bold text-red-400 transition-colors hover:bg-red-500/30 hover:text-red-300"
            >
              <Radio className="h-2.5 w-2.5" />
              配信
            </a>
          )}
        </div>
      )}

      {/* Team 1 */}
      <TeamRow
        team={match.team1}
        seed={match.team1_seed}
        isWinner={isCompleted && match.winner_id === match.team1?.id}
        isLoser={isCompleted && !!match.winner_id && match.winner_id !== match.team1?.id}
        score={match.team1_score}
      />

      <div className="border-t border-white/5" />

      {/* Team 2 */}
      <TeamRow
        team={match.team2}
        seed={match.team2_seed}
        isWinner={isCompleted && match.winner_id === match.team2?.id}
        isLoser={isCompleted && !!match.winner_id && match.winner_id !== match.team2?.id}
        score={match.team2_score}
      />
    </button>
  );
}

interface TeamRowProps {
  team: BracketMatch["team1"];
  seed: number | null | undefined;
  isWinner: boolean;
  isLoser: boolean;
  /** BO1 はラウンド数、BO3以上は取ったマップ数。未消化なら出さない */
  score?: number | null;
}

function TeamRow({ team, seed, isWinner, isLoser, score }: TeamRowProps) {
  return (
    <div
      className={cn(
        "flex flex-1 items-center gap-2 px-2.5 py-2 transition-colors",
        isLoser && "opacity-35",
        !team && "opacity-25",
      )}
      // 勝者行の地は主催者が強調色を決めたときだけ付ける（今までは無し）
      style={isWinner ? { background: "var(--bk-accent-bg, transparent)" } : undefined}
    >
      {/* シード番号 */}
      {seed != null && (
        <span className="flex-shrink-0 text-[10px] font-bold text-slate-600 w-3 text-center">
          {seed}
        </span>
      )}

      {/* ロゴ */}
      <div className="h-6 w-6 flex-shrink-0 overflow-hidden rounded">
        {team?.logo_url ? (
          <img src={team.logo_url} alt={team.name ?? ""} className="h-full w-full object-contain" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-white/8">
            <span className="text-[9px] font-bold text-slate-500">
              {team?.tag?.slice(0, 2) ?? "?"}
            </span>
          </div>
        )}
      </div>

      {/* チーム名 */}
      <div className="flex-1 min-w-0">
        {team ? (
          <p className="truncate text-xs font-semibold leading-tight" style={{ color: isWinner ? ACCENT : TEXT }}>
            {team.name}
          </p>
        ) : (
          <p className="text-xs text-slate-600">TBD</p>
        )}
      </div>

      {/* スコア */}
      {score != null && (
        <span
          className="flex-shrink-0 text-xs font-black tabular-nums"
          style={{ color: isWinner ? ACCENT : "var(--bk-text, #94a3b8)" }}
        >
          {score}
        </span>
      )}

      {/* 勝者マーク */}
      {isWinner && (
        <svg className="h-3.5 w-3.5 flex-shrink-0" style={{ color: ACCENT }} fill="currentColor" viewBox="0 0 16 16">
          <path d="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z" />
        </svg>
      )}
    </div>
  );
}

// ── ズームコントロール ─────────────────────────────────────────────────────────
interface ZoomControlsProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
}

function ZoomControls({ zoom, onZoomIn, onZoomOut, onReset }: ZoomControlsProps) {
  return (
    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-900 px-1 py-1">
      <button
        onClick={onZoomOut}
        disabled={zoom <= MIN_ZOOM}
        className="rounded p-1.5 text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-30 transition-colors"
        aria-label="ズームアウト"
      >
        <ZoomOut className="h-3.5 w-3.5" />
      </button>

      <button
        onClick={onReset}
        className="min-w-[3rem] rounded px-2 py-1 text-xs font-mono text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
        aria-label="ズームリセット"
      >
        {Math.round(zoom * 100)}%
      </button>

      <button
        onClick={onZoomIn}
        disabled={zoom >= MAX_ZOOM}
        className="rounded p-1.5 text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-30 transition-colors"
        aria-label="ズームイン"
      >
        <ZoomIn className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

// ── マッチ詳細パネル ──────────────────────────────────────────────────────────
interface MatchDetailPanelProps {
  match: BracketMatch;
  tournamentId: string;
  onClose: () => void;
}

function MatchDetailPanel({ match, tournamentId, onClose }: MatchDetailPanelProps) {
  const isCompleted = match.status === "completed";
  const isOngoing = match.status === "ongoing";
  // 管理導線は、この大会の主催者・管理者と、試合の運営か出場登録を任されたスタッフに出す。
  // 実際の可否はサーバー側で判定するので、ここは見せるかどうかだけの判断。
  const isAuthenticated = useAuthStore((st) => st.isAuthenticated);
  const perms = useTournamentPermissions(tournamentId, isAuthenticated);
  const canManage = perms.can("matches") || perms.can("lineups");

  const STATUS_LABEL: Record<string, string> = {
    scheduled: "予定",
    ongoing: "進行中",
    completed: "終了",
    cancelled: "中止",
    forfeit: "没収試合",
    no_show: "不戦敗",
  };

  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-slate-900 shadow-xl">
      {/* ヘッダー */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
        <div className="flex items-center gap-2">
          {isOngoing && <Radio className="h-4 w-4 animate-pulse text-red-400" />}
          <span className="text-sm font-semibold text-white">
            Round {match.round_number} - Match {match.match_number}
          </span>
          <span className={cn(
            "rounded-full px-2 py-0.5 text-xs font-medium",
            isOngoing ? "bg-red-500/10 text-red-400" :
            isCompleted ? "bg-slate-500/10 text-slate-400" :
            "bg-white/5 text-slate-500"
          )}>
            {STATUS_LABEL[match.status] ?? match.status}
          </span>
        </div>
        <button
          onClick={onClose}
          className="rounded p-1 text-slate-500 hover:bg-white/5 hover:text-white transition-colors"
          aria-label="閉じる"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* チーム対戦 */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-6 py-5">
        {/* Team 1 */}
        <TeamDetail
          team={match.team1}
          seed={match.team1_seed}
          isWinner={isCompleted && match.winner_id === match.team1?.id}
          align="left"
        />

        {/* VS */}
        <div className="text-center">
          <p className="text-xl font-black text-slate-600">VS</p>
        </div>

        {/* Team 2 */}
        <TeamDetail
          team={match.team2}
          seed={match.team2_seed}
          isWinner={isCompleted && match.winner_id === match.team2?.id}
          align="right"
        />
      </div>

      {/* 試合内容（マップ別スコア・統計など。マッチ詳細ページと同じ表示） */}
      <MatchDetailBody matchId={match.id} />

      {/* メタ情報 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/10 px-5 py-3">
        {match.scheduled_at && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Calendar className="h-3.5 w-3.5" />
            <span>{formatDate(match.scheduled_at)}</span>
          </div>
        )}
        {match.bracket_side && (
          <p className="text-xs text-slate-600">
            {match.bracket_side === "winners" ? "Winners Bracket" :
             match.bracket_side === "losers" ? "Losers Bracket" : "Grand Finals"}
          </p>
        )}
        {match.stream_url && (
          <a
            href={match.stream_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-lg bg-red-500 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-red-600"
          >
            <Radio className="h-3.5 w-3.5" />
            配信を見る
          </a>
        )}
        <div className="ml-auto flex items-center gap-3">
          {/* 主催者の管理画面への唯一の入口。スコアボードの取り込み、
              スコア登録、Ban/Pick、配信設定がすべてこの先にあるため、
              特定の機能名で呼ばない。 */}
          {canManage && (
            <Link
              href={`/admin/matches/${match.id}`}
              className="flex items-center gap-1 text-xs font-semibold text-amber-400 transition-colors hover:text-amber-300"
            >
              <Settings className="h-3 w-3" />
              試合を管理（スコアボード取り込み・配信設定）
            </Link>
          )}
          <Link
            href={`/matches/${match.id}`}
            className="flex items-center gap-1 text-xs text-brand-400 transition-colors hover:text-brand-300"
          >
            試合ページを開く <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * ブラケットから開いた試合の中身。
 * マッチ詳細ページ（Upcomingのリンク先）と同じ Overview を出す。
 * ブラケットAPIは対戦カードしか持たないため、ここで試合本体を取得する。
 */
function MatchDetailBody({ matchId }: { matchId: string }) {
  const { data: match, isLoading, isError } = useQuery({
    queryKey: ["matches", "detail", matchId],
    queryFn: () => matchApi.get(matchId),
    select: (res) => res.data,
    staleTime: 30 * 1000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 border-t border-white/10 py-6 text-xs text-slate-500">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
        試合情報を読み込み中...
      </div>
    );
  }
  // 取得できなくても対戦カード表示は残す（ブラケットの閲覧を妨げない）
  if (isError || !match) return null;

  return (
    <div className="border-t border-white/10 px-5 pb-4">
      <MatchOverviewTab match={match} />
    </div>
  );
}

interface TeamDetailProps {
  team: BracketMatch["team1"];
  seed: number | null | undefined;
  isWinner: boolean;
  align: "left" | "right";
}

function TeamDetail({ team, seed, isWinner, align }: TeamDetailProps) {
  return (
    <div className={cn("flex flex-col items-center gap-2", align === "right" && "")}>
      {/* ロゴ */}
      <div className={cn(
        "h-14 w-14 overflow-hidden rounded-xl border",
        isWinner ? "border-brand-500/40" : "border-white/10"
      )}>
        {team?.logo_url ? (
          <img src={team.logo_url} alt={team.name ?? ""} className="h-full w-full object-contain" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-white/5">
            <span className="text-sm font-bold text-slate-500">{team?.tag?.slice(0, 3) ?? "TBD"}</span>
          </div>
        )}
      </div>

      {/* チーム名 */}
      <div className={cn("text-center", !team && "opacity-40")}>
        {seed != null && (
          <span className="mb-0.5 block text-[10px] font-semibold text-slate-600">
            #{seed} シード
          </span>
        )}
        <p className={cn("text-sm font-bold", isWinner ? "text-brand-400" : "text-white")}>
          {team?.name ?? "TBD"}
        </p>
        {team?.tag && <p className="text-xs text-slate-500">{team.tag}</p>}
        {isWinner && (
          <span className="mt-1 inline-block rounded-full bg-brand-500/10 px-2 py-0.5 text-xs font-semibold text-brand-400">
            WINNER
          </span>
        )}
      </div>
    </div>
  );
}
