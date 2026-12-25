import { Trophy, Medal, Award, Target, Star, CalendarDays } from "lucide-react";
import type { CSSProperties } from "react";
import p from "@/components/night/profile.module.css";

/**
 * 実績カード（共通・プレゼンテーション専用 / データ取得はしない）。
 * Team だけでなく将来 Player / Tournament の実績カードでも流用できるよう、
 * エンティティ非依存の正規化された props を受け取る。
 */

export interface AchievementCardTitle {
  placement: "champion" | "runner_up" | "top4" | string;
  label: string;          // 大会名など
  href?: string;          // 任意リンク（大会詳細等）
  date?: string | null;   // ISO8601
}

export interface AchievementCardProps {
  heading?: string;
  championships: number;
  runnerUps: number;
  top4: number;
  winRate: number;        // 0..1
  wins: number;
  losses: number;
  matches: number;
  tournaments: number;
  mvps: number;
  since?: string | null;  // ISO8601
  recentTitles: AchievementCardTitle[];
}

const PLACEMENT_LABEL: Record<string, string> = {
  champion: "Champion",
  runner_up: "Runner-up",
  top4: "Top4",
};

function fmtDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("ja-JP", { year: "numeric", month: "short", day: "numeric" });
}

export function AchievementCard({
  heading = "Achievements",
  championships, runnerUps, top4, winRate, wins, losses, matches, tournaments, mvps, since, recentTitles,
}: AchievementCardProps) {
  const sinceYear = since ? new Date(since).getFullYear() : null;

  const tiles = [
    { icon: Trophy, color: "#facc15", label: "Championships", value: championships },
    { icon: Medal, color: "#cbd5e1", label: "Runner-up", value: runnerUps },
    { icon: Award, color: "#f59e0b", label: "Top4", value: top4 },
    { icon: Target, color: "#b9a8ff", label: "Match Win Rate", value: `${(winRate * 100).toFixed(1)}%` },
    { icon: Star, color: "#c084fc", label: "MVP", value: mvps },
  ];

  return (
    <section className="ns-panel">
      <div className={p.achvHd}>
        <h2 className={p.h2i}><Award aria-hidden />{heading}</h2>
        {sinceYear && <span className={p.since}><CalendarDays aria-hidden />Since {sinceYear}</span>}
      </div>

      <div className={p.tl5}>
        {tiles.map((t) => (
          <div key={t.label} style={{ "--c": t.color } as CSSProperties}>
            <t.icon aria-hidden />
            <b>{t.value}</b>
            <p>{t.label}</p>
          </div>
        ))}
      </div>

      <div className={p.sumrow}>
        <span className={p.en}>{wins}W / {losses}L（{matches} 試合）</span>
        <span>参加大会 {tournaments}</span>
      </div>

      {recentTitles.length > 0 && (
        <>
          <h3 className={p.h3s}>Recent Titles</h3>
          <ul className={p.rt}>
            {recentTitles.map((t, i) => {
              const row = (
                <>
                  <span className={p.pl} data-p={t.placement}>{PLACEMENT_LABEL[t.placement] ?? t.placement}</span>
                  <span className={p.rtn}>{t.label}</span>
                  {t.date && <time>{fmtDate(t.date)}</time>}
                </>
              );
              return <li key={`${t.placement}-${i}`}>{t.href ? <a href={t.href}>{row}</a> : <span>{row}</span>}</li>;
            })}
          </ul>
        </>
      )}
    </section>
  );
}
