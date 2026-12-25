"use client";

import { useState } from "react";
import { TrendingUp, BarChart3 } from "lucide-react";
import { MonthlyTrendChart } from "@/features/admin/components/monthly-trend-chart";
import { GrowthChart } from "@/features/admin/components/growth-chart";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import type { MonthlyTrend, GrowthMetric } from "@/types/admin";

type View = "trend" | "growth";

interface TrendSectionProps {
  trends: MonthlyTrend[];
  growthMetrics: GrowthMetric[];
}

export function TrendSection({ trends, growthMetrics }: TrendSectionProps) {
  const [view, setView] = useState<View>("trend");

  return (
    <section className={a.card2}>
      <div className={s.chd}>
        <div>
          <h2><TrendingUp aria-hidden />{view === "trend" ? "月次推移" : "成長率分析"}</h2>
          <p>{view === "trend" ? "大会・試合・MAU・参加率" : "前月比成長率（%）"}</p>
        </div>

        {/* ビュー切替 */}
        <div className="ns-seg">
          <button type="button" aria-pressed={view === "trend"} onClick={() => setView("trend")} className="gap-1.5">
            <TrendingUp aria-hidden className="h-3.5 w-3.5" />推移
          </button>
          <button type="button" aria-pressed={view === "growth"} onClick={() => setView("growth")} className="gap-1.5">
            <BarChart3 aria-hidden className="h-3.5 w-3.5" />成長率
          </button>
        </div>
      </div>

      {trends.length === 0 ? (
        <div className={a.emp}><BarChart3 aria-hidden />データがありません</div>
      ) : view === "trend" ? (
        <div className="mt-4">
          <MonthlyTrendChart data={trends} />
          {/* 凡例補足 */}
          <div className={s.lg}>
            {[
              { color: "#3b82f6", label: "大会数" },
              { color: "#22c55e", label: "試合数" },
              { color: "#8b5cf6", label: "新規チーム" },
              { color: "#f59e0b", label: "MAU" },
              { color: "#ef4444", label: "参加率" },
            ].map(({ color, label }) => (
              <span key={label}><i style={{ background: color }} />{label}</span>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <GrowthChart data={growthMetrics} />
          <div className={s.gr4}>
            {growthMetrics.map((m) => {
              const isPos = m.growth_rate >= 0;
              return (
                <div key={m.label}>
                  <p>{m.label}</p>
                  <b data-dn={!isPos || undefined}>{isPos ? "+" : ""}{m.growth_rate.toFixed(1)}%</b>
                  <small>{m.current.toLocaleString()} {m.unit}</small>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
