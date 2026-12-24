"use client";

import { Users, Swords, Coins } from "lucide-react";
import { formatPrize } from "@/lib/utils";
import { useTournamentStatistics } from "@/features/tournament-live/hooks/use-tournament-live";
import { AnimatedNumber } from "@/components/live/animated-number";
import s from "./tournament-live.module.css";

/** Statistics カード: 参加数 / 試合数 / 賞金（CountUp）。 */
export function TournamentStatisticsCard({ tournamentId }: { tournamentId: string }) {
  const { data } = useTournamentStatistics(tournamentId);
  if (!data) return null;

  const tiles = [
    { icon: Users, sb: "rgba(138,92,255,.16)", sc: "var(--v2)", label: "参加チーム", value: data.participants, suffix: `/${data.max_teams}` },
    { icon: Swords, sb: "rgba(255,77,157,.14)", sc: "#ffa3cc", label: "試合数", value: data.matches },
  ];

  return (
    <div className={s.stats}>
      {tiles.map((t) => (
        <div key={t.label} className={s.stat} style={{ "--sb": t.sb, "--sc": t.sc } as React.CSSProperties}>
          <span className={s.si}><t.icon aria-hidden /></span>
          <b>
            <AnimatedNumber value={t.value} durationMs={1000} />
            {t.suffix && <small>{t.suffix}</small>}
          </b>
          <p>{t.label}</p>
        </div>
      ))}
      {/* Prize */}
      <div className={s.stat} style={{ "--sb": "rgba(243,201,105,.14)", "--sc": "var(--gold)" } as React.CSSProperties}>
        <span className={s.si}><Coins aria-hidden /></span>
        <b>{data.prize_pool && data.prize_pool > 0 ? formatPrize(data.prize_pool, data.prize_currency) : "—"}</b>
        <p>賞金総額</p>
      </div>
    </div>
  );
}
