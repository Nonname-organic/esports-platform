"use client";

import { useAnalyticsVeto } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { toneOf } from "@/components/night/tone";
import { Sec, cssVars } from "./sec";
import s from "./analytics.module.css";

const BAN = "#FF7A8A";
const PICK = "#2DD4BF";

function Gauge({ label, color, rate, count }: { label: string; color: string; rate: number; count: number }) {
  const p = (rate * 100).toFixed(1);
  return (
    <>
      <div className={s.gauge} style={cssVars({ "--c": color, "--p": p })}><b>{p}%</b></div>
      <p className={s.lb} style={cssVars({ "--c": color })}>{label}</p>
      <p className={s.ct}>{count}回</p>
    </>
  );
}

/** マップ BAN/PICK 率 — 大会の ban_picks に基づく集計。 */
export function VetoSection() {
  const { game, tournamentId } = useAnalyticsFilterStore();
  const { data, isLoading } = useAnalyticsVeto({ game, tournamentId: tournamentId || undefined });
  const rows = data ?? [];

  return (
    <Sec tag="BAN / PICK" color={BAN} title="マップ BAN / PICK 率" sub="大会のBAN/PICKフェーズ集計">
      {isLoading && <div className={s.skel} />}
      {!isLoading && rows.length === 0 && <p className={s.none}>BAN/PICKデータがまだありません</p>}
      {rows.length > 0 && (
        <div className={s.vt}>
          {rows.map((r) => (
            <div key={r.map_name} className={s.kc} style={cssVars({ "--mc": toneOf(r.map_name)[0] })}>
              <div className={s.vim} />
              <h4>{r.map_name}</h4>
              <Gauge label="BAN" color={BAN} rate={r.ban_rate} count={r.bans} />
              <Gauge label="PICK" color={PICK} rate={r.pick_rate} count={r.picks} />
            </div>
          ))}
        </div>
      )}
    </Sec>
  );
}
