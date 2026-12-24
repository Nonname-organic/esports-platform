"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { PlaneTakeoff } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { formatPrize } from "@/lib/utils";
import type { ListResponse, TournamentSummary } from "@/types/tournament";
import { Countdown } from "@/components/live/countdown";
import s from "./hero.module.css";

function startShort(iso: string | null): string {
  if (!iso) return "TBD";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "TBD" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * 受付中で「最も人気の」大会 = Hero の受付カウンター（ENTRY OPEN）。
 * 空港の搭乗ゲート / ディパーチャーボードを模した実データ表示（捏造なし）。
 *
 * 人気度: エントリー数（registered_teams）→ 充足率 → 締切が近い順。
 * TODO: 将来はチーム/協賛のブースト係数（sponsored / featured weight）で優先表示する。
 */
export function FeaturedEntry() {
  const { data, isLoading } = useQuery({
    queryKey: ["live", "entry-open"],
    queryFn: async () => {
      const res = await apiClient.get<ListResponse<TournamentSummary>>(
        "/api/v1/tournaments?status=registration_open&limit=12",
      );
      return res.data;
    },
    refetchInterval: 60000,
    refetchIntervalInBackground: false,
    staleTime: 30000,
  });

  const t = (data ?? [])
    .slice()
    .sort((a, b) => {
      // 人気順: エントリー数 → 充足率 → 締切が近い順。
      const ra = a.registered_teams ?? 0;
      const rb = b.registered_teams ?? 0;
      if (rb !== ra) return rb - ra;
      const fa = a.max_teams ? (a.registered_teams ?? 0) / a.max_teams : 0;
      const fb = b.max_teams ? (b.registered_teams ?? 0) / b.max_teams : 0;
      if (fb !== fa) return fb - fa;
      const ta = a.registration_end_at ? new Date(a.registration_end_at).getTime() : Infinity;
      const tb = b.registration_end_at ? new Date(b.registration_end_at).getTime() : Infinity;
      return ta - tb;
    })[0];

  if (isLoading && !t) {
    return <div className={`${s.feSkel} animate-pulse`} />;
  }
  if (!t) return null;

  return (
    <Link href={`/tournaments/${t.id}`} className={s.fe} aria-label={`受付中の大会 ${t.name}`}>
      {/* ゲート帯 */}
      <div className={s.feGate}>
        <i className={s.ld} aria-hidden />
        <b>ENTRY OPEN</b>
        <span className="hidden sm:inline">· RECEPTION GATE</span>
        <span className="ns-chip" data-game="">{t.game}</span>
      </div>

      {/* バナー（無ければ描いた絵） */}
      <div className={s.fePhoto}>
        {t.banner_url ? (
          <div className="ns-photo" style={{ "--img": `url(${JSON.stringify(t.banner_url)})` } as React.CSSProperties} />
        ) : (
          <div className="ns-art" />
        )}
      </div>

      <div className={s.feBody}>
        {/* 便名 = 大会名 */}
        <p className="ns-kicker">
          <PlaneTakeoff aria-hidden /> NOW BOARDING
        </p>
        <h3>{t.name}</h3>

        {/* ディパーチャーボード行 */}
        <dl className={s.board}>
          <BoardCell label="TEAMS" value={String(t.max_teams)} />
          <BoardCell label="REGISTERED" value={`${t.registered_teams}/${t.max_teams}`} accent />
          <BoardCell label="PRIZE" value={t.prize_pool && t.prize_pool > 0 ? formatPrize(t.prize_pool) : "—"} />
          <BoardCell label="STARTS" value={startShort(t.start_at)} />
        </dl>

        {/* カウントダウン + CTA */}
        <div className={s.feCta}>
          <div>
            <p className="ns-kicker">ENTRY CLOSES IN</p>
            <Countdown target={t.registration_end_at} size="lg" />
          </div>
          <span className="ns-btn">エントリーする</span>
        </div>
      </div>
    </Link>
  );
}

function BoardCell({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={accent ? s.acc : undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
