"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ZoomIn, ZoomOut, Calendar, Radio, X, ExternalLink, Download, Settings } from "lucide-react";
import { matchApi } from "@/features/matches/api/match-api";
import { MatchOverviewTab } from "@/features/matches/components/match-overview-tab";
import { useAuthStore } from "@/store/auth-store";
import { useTournamentPermissions } from "@/features/tournament-staff/api/staff-api";
import { cn, formatDate } from "@/lib/utils";
import { toneOf } from "@/components/night/tone";
import b from "@/components/night/bracket.module.css";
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
// 主催者の色（--bk-*）は bracket.module.css が受け取り、無いときは案A の色を使う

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
      <section className={cn("ns-panel", b.bkp)} data-glass>
        {/* ── 形式・PNG出力・ズーム ── */}
        <div className={b.bkh}>
          <p className={b.fm}>
            <b>{bracket.format === "double_elimination" ? "ダブルエリミネーション" : "シングルエリミネーション"}</b>
            <span className="hidden sm:inline">•</span>
            <span className="hidden sm:inline">Ctrl+スクロールでズーム</span>
          </p>
          <div className={b.r3}>
            {([
              [false, "PNG（透過）", "背景を透過したPNGとして保存します（配信のオーバーレイ向け）"],
              [true, "PNG（背景あり）", "主催者の背景画像（無ければ画面と同じ地の色）を敷いたPNGとして保存します"],
            ] as const).map(([withBackground, label, hint]) => (
              <button
                key={label}
                type="button"
                onClick={() => exportPng(withBackground)}
                disabled={exporting}
                className="ns-btn-line"
                data-small
                title={hint}
              >
                <Download aria-hidden />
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
        <div ref={outerRef} className={b.cv}>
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
              <div className={b.band}>
                {theme?.logo_url && <img src={theme.logo_url} alt="" />}
                {theme?.title && <p>{theme.title}</p>}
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
                <p className={b.lbt}>Losers Bracket</p>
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
      </section>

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
          {/* ラウンドラベル（最後の列は金色） */}
          <p className={b.rlb} data-fin={ri === rounds.length - 1 && rounds.length > 1 ? "" : undefined}>{label}</p>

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
      type="button"
      onClick={onClick}
      // 高さを CARD_H で固定し、レイアウト計算（配置・コネクタ線）とのズレを防ぐ
      style={{ height: CARD_H }}
      className={b.bc}
      data-live={isOngoing || undefined}
      data-sel={isSelected || undefined}
      aria-label={`${match.team1?.name ?? "TBD"} vs ${match.team2?.name ?? "TBD"}`}
    >
      {/* 試合番号・日付（進行中は LIVE） */}
      <span className={b.bh}>
        {isOngoing ? (
          <span className={b.lv}><i />Live</span>
        ) : (
          <span>
            M{match.match_number}
            {match.scheduled_at && (
              <small> · {new Date(match.scheduled_at).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" })}</small>
            )}
          </span>
        )}
        {/* どの試合が配信されるかは観戦側が一番知りたい情報。
            印を出すだけでなく、ここから配信へ直接飛べるようにする。 */}
        {match.stream_url && (
          <a
            href={match.stream_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="配信を見る"
            className={b.sm}
          >
            <Radio aria-hidden />
            配信
          </a>
        )}
      </span>

      <TeamRow
        team={match.team1}
        seed={match.team1_seed}
        isWinner={isCompleted && match.winner_id === match.team1?.id}
        isLoser={isCompleted && !!match.winner_id && match.winner_id !== match.team1?.id}
        score={match.team1_score}
      />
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

/** ロゴが無いチームの印の色。チーム名から毎回同じ色を選ぶ */
function tagBg(name: string | null | undefined) {
  const [glow, base] = toneOf(name);
  return { background: `linear-gradient(135deg, ${glow}, ${base})` };
}

function TeamRow({ team, seed, isWinner, isLoser, score }: TeamRowProps) {
  if (!team) {
    return (
      <span className={b.tr4}>
        <span className={b.sd} />
        <span className={b.tbd}>TBD</span>
      </span>
    );
  }
  return (
    <span className={b.tr4} data-w={isWinner || undefined} data-l={isLoser || undefined}>
      <span className={b.sd}>{seed ?? ""}</span>
      <span className={b.tg4} style={team.logo_url ? undefined : tagBg(team.name)}>
        {team.logo_url ? <img src={team.logo_url} alt={team.name ?? ""} /> : (team.tag?.slice(0, 2) ?? "?")}
      </span>
      <span className={b.nm4}>{team.name}</span>
      {/* スコア */}
      {score != null && <span className={b.sc4}>{score}</span>}
      {/* 勝者マーク */}
      {isWinner && (
        <svg className={b.ck} fill="currentColor" viewBox="0 0 16 16" aria-hidden>
          <path d="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z" />
        </svg>
      )}
    </span>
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
    <div className={b.zc}>
      <button type="button" onClick={onZoomOut} disabled={zoom <= MIN_ZOOM} aria-label="ズームアウト">
        <ZoomOut aria-hidden />
      </button>
      <button type="button" onClick={onReset} className={b.pct} aria-label="ズームリセット">
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" onClick={onZoomIn} disabled={zoom >= MAX_ZOOM} aria-label="ズームイン">
        <ZoomIn aria-hidden />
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
    <div className={cn("ns-panel", b.bdp)} data-glass>
      {/* ヘッダー */}
      <div className={b.dh2}>
        <p>
          {isOngoing && <Radio aria-hidden className="animate-pulse" />}
          Round {match.round_number} - Match {match.match_number}
          <span className={b.stp2} data-s={match.status}>
            {STATUS_LABEL[match.status] ?? match.status}
          </span>
        </p>
        <button type="button" onClick={onClose} className={b.x2} aria-label="閉じる">
          <X aria-hidden />
        </button>
      </div>

      {/* チーム対戦 */}
      <div className={b.td2}>
        <TeamDetail
          team={match.team1}
          seed={match.team1_seed}
          isWinner={isCompleted && match.winner_id === match.team1?.id}
          align="left"
        />
        <p className={b.vs5}>VS</p>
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
      <div className={b.dmeta}>
        {match.scheduled_at && (
          <span className={b.dt3}>
            <Calendar aria-hidden />
            {formatDate(match.scheduled_at)}
          </span>
        )}
        {match.bracket_side && (
          <span>
            {match.bracket_side === "winners" ? "Winners Bracket" :
             match.bracket_side === "losers" ? "Losers Bracket" : "Grand Finals"}
          </span>
        )}
        <span className={b.sp} />
        {match.stream_url && (
          <a href={match.stream_url} target="_blank" rel="noopener noreferrer" data-live>
            <Radio aria-hidden />
            配信を見る
          </a>
        )}
        {/* 主催者の管理画面への唯一の入口。スコアボードの取り込み、
            スコア登録、Ban/Pick、配信設定がすべてこの先にあるため、
            特定の機能名で呼ばない。 */}
        {canManage && (
          <Link href={`/admin/matches/${match.id}`} data-org>
            <Settings aria-hidden />
            試合を管理（スコアボード取り込み・配信設定）
          </Link>
        )}
        <Link href={`/matches/${match.id}`} data-pri>
          試合ページを開く <ExternalLink aria-hidden />
        </Link>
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
      <div className={b.dload}>
        <i aria-hidden />
        試合情報を読み込み中...
      </div>
    );
  }
  // 取得できなくても対戦カード表示は残す（ブラケットの閲覧を妨げない）
  if (isError || !match) return null;

  return (
    <div className={b.dbody}>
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
    <div className={b.t5} data-rt={align === "right" || undefined} data-tbd={!team || undefined}>
      {/* ロゴ（無ければチームの色とタグ） */}
      <span
        className={b.lg5}
        data-win={isWinner || undefined}
        style={team?.logo_url ? undefined : team ? tagBg(team.name) : { background: "rgba(255,255,255,0.04)" }}
      >
        {team?.logo_url ? <img src={team.logo_url} alt={team.name ?? ""} /> : (team?.tag?.slice(0, 3) ?? "TBD")}
      </span>
      <div>
        {seed != null && <span className={b.sd5}>#{seed} シード</span>}
        <b>{team?.name ?? "TBD"}</b>
        {team?.tag && <small>{team.tag}</small>}
        {isWinner && <span className={b.wb}>WINNER</span>}
      </div>
    </div>
  );
}
