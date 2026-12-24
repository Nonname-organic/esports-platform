"use client";

import Link from "next/link";
import { Swords, AlertCircle, ChevronRight } from "lucide-react";
import { useTeamRivals } from "@/features/career/hooks/use-career";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";

interface RivalsTabProps {
  teamId: string;
}

export function RivalsTab({ teamId }: RivalsTabProps) {
  const { data: rivals, isLoading, isError } = useTeamRivals(teamId);

  if (isLoading) {
    return (
      <div>
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className={p.skel} style={{ height: 72, marginTop: 10 }} />)}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="ns-empty" data-error>
        <AlertCircle aria-hidden />
        <b>対戦履歴の読み込みに失敗しました</b>
      </div>
    );
  }

  if (!rivals || rivals.length === 0) {
    return (
      <div className="ns-empty">
        <Swords aria-hidden />
        <b>対戦履歴がありません</b>
      </div>
    );
  }

  return (
    <>
      <p className={p.secl}>対戦頻度の高い相手TOP{rivals.length}</p>
      <ul className={p.rv}>
        {rivals.map((r) => {
          const pct = Math.round(r.win_rate * 100);
          const tone = pct >= 60 ? "#6ee7b7" : pct < 40 ? "#fda4af" : undefined;
          return (
            <li key={r.team_id}>
              <Link href={`/teams/${r.team_id}`}>
                <span className={cn("ns-tav", p.tavLg)}>{r.team_tag.slice(0, 3)}</span>
                <span className={p.rvName}><b>{r.team_name}</b><small>{r.matches}回対戦</small></span>
                <span className={p.rvWl}>
                  <span style={{ color: "#6ee7b7" }}>{r.wins}W</span><i>-</i><span style={{ color: "#fda4af" }}>{r.losses}L</span>
                </span>
                <span className={p.rvRate}>
                  <small style={tone ? { color: tone } : undefined}>勝率 {pct}%</small>
                  <span className={p.wrb}><i style={{ width: `${pct}%` }} /></span>
                </span>
                <ChevronRight aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
