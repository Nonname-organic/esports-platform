"use client";

import type { CSSProperties } from "react";
import { CalendarCheck, ClipboardList, BarChart2, Swords, PlayCircle, XCircle } from "lucide-react";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import type { AdminOperations } from "@/types/admin";

interface OpMetricProps {
  icon: React.ElementType;
  /** アイコンの色 */
  c: string;
  label: string;
  value: string;
  sub?: string;
  alert?: boolean;
}

function OpMetric({ icon: Icon, c, label, value, sub, alert }: OpMetricProps) {
  return (
    <div className={s.op} data-al={alert || undefined}>
      <span className={s.ki} style={{ "--c": c } as CSSProperties}><Icon aria-hidden /></span>
      <div className="min-w-0">
        <p>{label}</p>
        <b>{value}</b>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

interface OperationsPanelProps {
  ops: AdminOperations;
}

export function OperationsPanel({ ops }: OperationsPanelProps) {
  const participationPct = (ops.avg_participation_rate * 100).toFixed(1);
  const cancelledPct = (ops.cancelled_rate * 100).toFixed(1);
  const hasPending = ops.pending_registrations > 0;

  return (
    <section className={a.card2}>
      <h2>運営指標</h2>
      <p className={a.lead2}>今月・現在の運営状況</p>
      <div className={s.ops6}>
        <OpMetric icon={CalendarCheck} c="#A78BFA" label="今月開催" value={`${ops.tournaments_this_month}件`} sub="大会" />
        <OpMetric icon={ClipboardList} c={hasPending ? "#FACC15" : "#8B95A8"} label="申請数（承認待ち）" value={`${ops.pending_registrations}件`} alert={hasPending} />
        <OpMetric icon={BarChart2} c="#34D399" label="参加率（平均）" value={`${participationPct}%`} sub="登録/定員" />
        <OpMetric icon={Swords} c="#C084FC" label="本日完了試合" value={`${ops.completed_matches_today}試合`} />
        <OpMetric icon={PlayCircle} c="#FB7185" label="開催中大会" value={`${ops.ongoing_tournaments}件`} />
        <OpMetric icon={XCircle} c="#8B95A8" label="キャンセル率" value={`${cancelledPct}%`} sub="今月" />
      </div>
    </section>
  );
}
