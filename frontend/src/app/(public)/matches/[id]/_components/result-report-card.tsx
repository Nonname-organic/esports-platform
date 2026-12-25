"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Flag } from "lucide-react";
import { matchApi } from "@/features/matches/api/match-api";
import { useAuthStore } from "@/store/auth-store";
import pf from "@/components/night/profile.module.css";
import m from "@/components/night/match.module.css";
import type { MatchDetail } from "@/types/match";

const STATUS_LABEL = {
  pending: "相手チームの確認待ち",
  confirmed: "確定しました",
  disputed: "異議あり（主催者の裁定待ち）",
  superseded: "主催者が結果を確定しました",
} as const;

/**
 * 対戦チームのオーナー・キャプテンが結果を報告し、相手チームが確認・異議を出す。
 * 何ができるかはサーバーが返す can_* で決め、画面側で権限を推測しない。
 */
export function ResultReportCard({ match }: { match: MatchDetail }) {
  const authed = useAuthStore((s) => s.isAuthenticated);
  const qc = useQueryClient();
  const [winner, setWinner] = useState<string>("");
  const [reason, setReason] = useState("");
  const { data } = useQuery({
    queryKey: ["matches", match.id, "report"],
    queryFn: () => matchApi.reportState(match.id),
    select: (r) => r.data,
    enabled: authed && !!match.team1 && !!match.team2,
  });
  // 試合詳細（["matches", "detail", id]）と報告状態の両方を取り直す
  const done = () => qc.invalidateQueries({ queryKey: ["matches"] });
  const report = useMutation({ mutationFn: (w: string) => matchApi.report(match.id, w), onSuccess: done });
  const confirm = useMutation({ mutationFn: () => matchApi.confirmReport(match.id), onSuccess: done });
  const dispute = useMutation({ mutationFn: (r: string) => matchApi.disputeReport(match.id, r), onSuccess: done });

  if (!data || !match.team1 || !match.team2) return null;
  const { can_report, can_confirm, can_dispute } = data;
  if (!data.report && !can_report) return null;

  const teamName = (id: string) => (id === match.team1!.id ? match.team1!.name : match.team2!.name);
  const error = [report, confirm, dispute].find((m) => m.isError)?.error;
  const busy = report.isPending || confirm.isPending || dispute.isPending;

  return (
    <section className="ns-panel" aria-labelledby="result-report-title">
      <h2 id="result-report-title" className={pf.h2i} data-jp="">
        <Flag aria-hidden="true" /> 結果の報告
      </h2>

      {data.report && (
        <p className={m.rpNote}>
          {teamName(data.report.reported_by_team_id)} の報告：勝者 {teamName(data.report.winner_id)}
          <span className={m.rpSt}>{STATUS_LABEL[data.report.status]}</span>
          {data.report.dispute_reason && (
            <span className={m.rpWhy}>理由：{data.report.dispute_reason}</span>
          )}
        </p>
      )}

      {can_confirm && (
        <div className={m.rpf}>
          <button type="button" disabled={busy} onClick={() => confirm.mutate()} className="ns-btn ns-btn-sm">
            この結果で確定する
          </button>
        </div>
      )}
      {can_dispute && (
        <form className={m.rpf} onSubmit={(e) => { e.preventDefault(); if (reason.trim()) dispute.mutate(reason.trim()); }}>
          <div>
            <label htmlFor="dispute-reason" className="sr-only">異議の理由</label>
            <input id="dispute-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000}
              placeholder="異議の理由（例: スコアが違う）" className="ns-inp" />
          </div>
          <button type="submit" disabled={busy || !reason.trim()} className="ns-btn-danger">
            異議を出す
          </button>
        </form>
      )}
      {can_report && (
        <form className={m.rpf} onSubmit={(e) => { e.preventDefault(); if (winner) report.mutate(winner); }}>
          <div className="ns-fl">
            <label htmlFor="report-winner">勝者</label>
            <div className="ns-selw">
              <select id="report-winner" value={winner} onChange={(e) => setWinner(e.target.value)}>
                <option value="">選択してください</option>
                <option value={match.team1.id}>{match.team1.name}</option>
                <option value={match.team2.id}>{match.team2.name}</option>
              </select>
              <ChevronDown aria-hidden="true" />
            </div>
          </div>
          <button type="submit" disabled={busy || !winner} className="ns-btn" style={{ height: 50 }}>
            {data.report?.status === "pending" ? "報告し直す・報告する" : "結果を報告する"}
          </button>
        </form>
      )}
      {error && <p role="alert" className="ns-ferr">{error instanceof Error ? error.message : "操作に失敗しました"}</p>}
    </section>
  );
}
