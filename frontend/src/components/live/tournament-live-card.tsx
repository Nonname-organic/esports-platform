"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Clock, Coins, PlayCircle, Timer } from "lucide-react";
import { formatPrize } from "@/lib/utils";
import type { TournamentSummary } from "@/types/tournament";
import { deadlineLabel } from "@/features/live/lib/format";
import s from "./live.module.css";

type Mode = "entry" | "live";

function elapsedLabel(startIso: string | null): string {
  if (!startIso) return "進行中";
  const ms = Date.now() - new Date(startIso).getTime();
  if (Number.isNaN(ms)) return "進行中";
  if (ms < 0) return "まもなく開始";
  const h = Math.floor(ms / 3600000);
  if (h >= 1) return `開始${h}時間経過`;
  return `開始${Math.max(1, Math.floor(ms / 60000))}分経過`;
}

/** 開催中(LIVE) / 受付中(ENTRY OPEN) 共通の大会カード。状態バッジ・締切・賞金・参加率を強調。 */
export function TournamentLiveCard({ t, mode }: { t: TournamentSummary; mode: Mode }) {
  const fill = Math.min((t.registered_teams / Math.max(t.max_teams, 1)) * 100, 100);
  const dl = mode === "entry" ? deadlineLabel(t.registration_end_at) : null;
  const isLive = mode === "live";

  // 経過時間は時刻依存 → mount後のみ描画（hydration mismatch回避 / 行は常設でCLSなし）
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <Link href={`/tournaments/${t.id}`} className={s.lc} data-mode={mode}>
      {/* バナー（無ければ描いた絵） */}
      <div className={s.lcMedia}>
        {t.banner_url ? (
          <div className="ns-photo" style={{ "--img": `url(${JSON.stringify(t.banner_url)})` } as React.CSSProperties} />
        ) : (
          <div className="ns-art" />
        )}
        <div className={s.shade} />

        {/* ゲーム + 状態バッジ */}
        <span className="ns-chip" data-game="">{t.game}</span>
        {mode === "entry" ? (
          <span className="ns-badge" data-tone="open">ENTRY OPEN</span>
        ) : (
          <span className="ns-badge" data-tone="live">LIVE</span>
        )}

        {/* 締切 or 経過時間 */}
        {dl ? (
          <span className={s.el} data-tone={dl.urgent ? "urgent" : "soon"}>
            <Clock aria-hidden /> {dl.text}
          </span>
        ) : isLive ? (
          <span className={s.el}>
            <Timer aria-hidden /> {mounted ? elapsedLabel(t.start_at) : "進行中"}
          </span>
        ) : null}

        {t.prize_pool != null && t.prize_pool > 0 && (
          <span className={s.pzc}>
            <Coins aria-hidden /> {formatPrize(t.prize_pool)}
          </span>
        )}
      </div>

      {/* 本文 */}
      <div className={s.lcBody}>
        <h3>{t.name}</h3>
        <p className={s.tm}>
          <Users aria-hidden />
          <b>{t.registered_teams}</b>/ {t.max_teams} Teams
        </p>
        <div className={s.prog}>
          <span>{mode === "entry" ? "エントリー状況" : "参加状況"}</span>
          <span>{fill.toFixed(0)}%</span>
        </div>
        <div className="ns-bar">
          <i style={{ width: `${fill}%` }} />
        </div>
        {isLive && (
          <span className={s.watch}>
            <PlayCircle aria-hidden /> 観戦する
          </span>
        )}
      </div>
    </Link>
  );
}
