"use client";

import { Award } from "lucide-react";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import { useSponsors } from "@/features/sponsors/hooks/use-sponsors";

export function TeamSponsors({ teamId }: { teamId: string }) {
  const { data: sponsors } = useSponsors(teamId);
  if (!sponsors || sponsors.length === 0) return null;

  return (
    <section className={cn("ns-panel", p.mt20)}>
      <h2 className={p.h2i} data-jp><Award aria-hidden /> スポンサー</h2>
      <div className={p.spn}>
        {sponsors.map((s) => {
          const inner = (
            <>
              <span className={p.sl}>{s.logo_url ? <img src={s.logo_url} alt={s.name} /> : s.name.slice(0, 2)}</span>
              <span>
                <b>{s.name}</b>
                {s.sponsor_type && <small>{s.sponsor_type}</small>}
              </span>
            </>
          );
          return s.url ? (
            <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer">{inner}</a>
          ) : (
            <div key={s.id}>{inner}</div>
          );
        })}
      </div>
    </section>
  );
}
