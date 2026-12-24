"use client";

import { BarChart3 } from "lucide-react";
import p from "@/components/night/profile.module.css";
import { usePlayerCareer } from "@/features/career/hooks/use-career";
import { AnimatedNumber } from "@/components/live/animated-number";

/** Career Statistics: 主要指標を CountUp 表示。 */
export function CareerStatisticsCard({ playerId }: { playerId: string }) {
  const { data: c } = usePlayerCareer(playerId);
  if (!c) return null;

  const counts = [
    { label: "Matches", value: c.total_matches },
    { label: "Wins", value: c.total_wins },
    { label: "Losses", value: c.total_losses },
    { label: "MVP", value: c.mvp_count },
    { label: "優勝", value: c.championships },
    { label: "大会", value: c.tournaments_played },
  ];
  const rates = [
    { label: "Win Rate", value: `${(c.win_rate * 100).toFixed(1)}%` },
    { label: "KDA", value: c.avg_kda.toFixed(2) },
    { label: "ACS", value: c.avg_acs.toFixed(0) },
    { label: "Peak RR", value: c.peak_rating != null ? String(c.peak_rating) : "—" },
  ];

  return (
    <section className="ns-panel">
      <h2 className={p.h2i}><BarChart3 aria-hidden />Career Statistics</h2>
      <div className={p.cs}>
        {counts.map((s) => (
          <div key={s.label}><b><AnimatedNumber value={s.value} durationMs={900} /></b><p>{s.label}</p></div>
        ))}
        {rates.map((s) => (
          <div key={s.label}><b>{s.value}</b><p>{s.label}</p></div>
        ))}
      </div>
    </section>
  );
}
