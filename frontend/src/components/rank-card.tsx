"use client";

import { Swords, Target, CalendarClock, Star } from "lucide-react";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import type { RankCard as RankCardData } from "@/features/rankings/api/ranking-api";
import { RankBadge } from "./rank-badge";
import { AnimatedNumber } from "./live/animated-number";

/**
 * Tier ランクカード（チーム/プレイヤー完全共通 / ADR-0016）。
 * Achievement Card の横に配置できる自己完結コンポーネント。データ取得はしない。
 */
export function RankCard({ card, heading = "RANK" }: { card: RankCardData; heading?: string }) {
  const name = card.team_name ?? card.in_game_name ?? "";
  const ranked = card.rank != null;
  const circ = 2 * Math.PI * 44;
  const progress = Math.max(0, Math.min(1, card.progress));

  return (
    <section className={cn("ns-panel", p.rkc)} style={{ "--t": card.tier_color } as CSSProperties}>
      <div className={p.rkHdr}>
        <h2 className={p.h2i}><Swords aria-hidden />{heading}</h2>
        <p className={p.gl}>{ranked ? <>Global <b>#{card.rank}</b> / {card.total_ranked}</> : "未ランク"}</p>
      </div>

      <div className={p.rkMid}>
        {/* Tier の輪（次の Tier までの進み具合） */}
        <div className={p.ring}>
          <svg viewBox="0 0 100 100" aria-hidden>
            <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="7" />
            <circle cx="50" cy="50" r="44" fill="none" stroke={card.tier_color} strokeWidth="7" strokeLinecap="round"
              strokeDasharray={`${(circ * progress).toFixed(1)} ${circ.toFixed(1)}`} />
          </svg>
          <span>{card.tier_label}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className={p.rkNm}>{name}</p>
          <p className={p.rkRp}><AnimatedNumber value={card.rp} durationMs={1100} /><small>RP</small></p>
          <p className={p.nx}><span>次のTier</span><b>{card.next_tier_label ?? "MAX"}</b></p>
          <div className={p.pb}><i style={{ width: `${Math.round(progress * 100)}%` }} /></div>
        </div>
      </div>

      <div className={p.rk3}>
        <div><CalendarClock aria-hidden /><b>{card.current_season_rp.toLocaleString()}</b><p>今季 RP</p></div>
        <div><Target aria-hidden /><b>{(card.win_rate * 100).toFixed(0)}%</b><p>勝率</p></div>
        <div><Star aria-hidden /><b style={card.best_season_tier_color ? { color: card.best_season_tier_color } : undefined}>{card.best_season_tier ?? "—"}</b><p>Best Tier</p></div>
      </div>

      {card.seasons.length > 0 && (
        <div className={p.sea}>
          <h3 className={p.h3s}>Season History</h3>
          <ul>
            {card.seasons.map((s) => (
              <li key={s.key}>
                <span>{s.label}</span>
                <span><RankBadge variant="compact" label={s.tier_label} color={s.tier_color} /></span>
                <span className={p.n}>{s.rp.toLocaleString()} RP</span>
                <span className={p.r}>{s.rank != null ? `#${s.rank}` : "—"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
