"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Play, CheckCircle, XCircle, AlertTriangle, Flag } from "lucide-react";
import { matchApi } from "@/features/matches/api/match-api";
import { rosterApi } from "@/features/rosters/api/roster-api";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import type { MatchDetail } from "@/types/match";
import type { useMatchAdmin } from "@/features/matches/hooks/use-match-admin";
import { TeamMark } from "./team-mark";

interface StatusControlsProps {
  match: MatchDetail;
  startMatch: ReturnType<typeof useMatchAdmin>["startMatch"];
  registerResult: ReturnType<typeof useMatchAdmin>["registerResult"];
}

export function StatusControls({ match, startMatch, registerResult }: StatusControlsProps) {
  const [showComplete, setShowComplete] = useState(false);
  const [winnerId, setWinnerId] = useState<string>("");
  const [isForfeit, setIsForfeit] = useState(false);
  // RC4: スターターが出場人数に満たないまま開始する理由（D14）・開始を経ない不戦勝（Q04）
  const [startReason, setStartReason] = useState("");
  const [showForfeit, setShowForfeit] = useState(false);
  const [forfeitWinner, setForfeitWinner] = useState("");
  const [forfeitReason, setForfeitReason] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const qc = useQueryClient();
  const reopen = useMutation({
    mutationFn: (reason?: string) => matchApi.reopen(match.id, reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["matches"] }),
  });
  const forfeit = useMutation({
    mutationFn: () => rosterApi.forfeitWithoutStart(match.id, forfeitWinner, forfeitReason.trim()),
    onSuccess: () => {
      setShowForfeit(false);
      qc.invalidateQueries({ queryKey: ["matches"] });
    },
  });

  const handleComplete = async () => {
    if (!winnerId) return;
    await registerResult.mutateAsync({
      winner_id: winnerId, was_forfeit: isForfeit, correction_reason: correctionReason.trim() || undefined,
    });
    setShowComplete(false);
  };

  if (match.status === "completed" || match.status === "cancelled") {
    return (
      <section className={a.card2}>
        <h2><Play aria-hidden />ステータス操作</h2>
        <div className={s.sbar}>
          <span className={s.fin}>
            <CheckCircle aria-hidden />
            {match.status === "completed" ? "試合は終了しています" : "試合は中止されました"}
          </span>
          {match.status === "completed" && (
            <button
              type="button"
              disabled={reopen.isPending}
              onClick={() => {
                if (window.confirm("確定した結果を取り消して試合を戻しますか？（次の試合が始まっていると戻せません）")) {
                  // 完了・中止した大会の訂正は管理者だけが理由つきで行う。それ以外は空でよい
                  const reason = window.prompt("理由（大会の完了の後の訂正では必須）") ?? "";
                  reopen.mutate(reason.trim() || undefined);
                }
              }}
              className="ns-btn-line ml-auto disabled:opacity-50"
            >
              {reopen.isPending ? "処理中..." : "結果を取り消して再開"}
            </button>
          )}
        </div>
        {reopen.isError && (
          <p role="alert" className="ns-msg mt-3" data-tone="err">
            <XCircle aria-hidden />{reopen.error instanceof Error ? reopen.error.message : "再開に失敗しました"}
          </p>
        )}
      </section>
    );
  }

  return (
    <section className={a.card2}>
      <h2><Play aria-hidden />ステータス操作</h2>

      {/* 試合開始（出場登録をここで固定する） */}
      {match.status === "scheduled" && (
        <div className={s.sbar}>
          <input
            value={startReason}
            onChange={(e) => setStartReason(e.target.value)}
            placeholder="人数が足りないまま開始する理由（必要なときだけ）"
            aria-label="開始の理由"
            className="ns-inp"
          />
          <button
            type="button"
            onClick={() => startMatch.mutate(startReason.trim() || undefined)}
            disabled={startMatch.isPending}
            className="ns-btn ns-btn-sm h-11"
          >
            <Play aria-hidden />試合開始
          </button>
          <button type="button" onClick={() => setShowForfeit(!showForfeit)} className="ns-btn-line" aria-expanded={showForfeit}>
            <Flag aria-hidden />開始せずに不戦勝
          </button>
        </div>
      )}

      {/* 試合終了 */}
      {match.status === "ongoing" && !showComplete && (
        <div className={s.sbar}>
          <button type="button" onClick={() => setShowComplete(true)} className={s.btnRed}>
            <CheckCircle aria-hidden />試合終了
          </button>
        </div>
      )}

      {startMatch.isError && (
        <p role="alert" className="ns-msg mt-3" data-tone="err">
          <XCircle aria-hidden />{startMatch.error instanceof Error ? startMatch.error.message : "開始できませんでした"}
        </p>
      )}

      {/* 開始を経ない不戦勝（出場登録を固定しない。マップ・成績は記録しない） */}
      {showForfeit && match.status === "scheduled" && (
        <div className={s.pnl}>
          <h3><Flag aria-hidden />開始せずに不戦勝</h3>
          <p>スターターのいないチームがある・相手が来ないなど、試合をせずに決着するときに使います。結果を取り消すと予定に戻ります</p>
          <div className={s.wpick}>
            {[match.team1, match.team2].map((team, i) => (
              <button key={team?.id ?? i} type="button" aria-pressed={!!team && forfeitWinner === team.id} onClick={() => setForfeitWinner(team?.id ?? "")}>
                <TeamMark team={team} right={i === 1} size="m" />
                <span className="min-w-0"><b>勝者: {team?.name ?? "TBD"}</b><small>{team?.tag}</small></span>
              </button>
            ))}
          </div>
          <input
            value={forfeitReason}
            onChange={(e) => setForfeitReason(e.target.value)}
            placeholder="理由（必須）"
            aria-label="不戦勝の理由"
            className="ns-inp"
          />
          <div className={s.fbt}>
            <button
              type="button"
              disabled={!forfeitWinner || !forfeitReason.trim() || forfeit.isPending}
              onClick={() => forfeit.mutate()}
              className="ns-btn ns-btn-sm h-11"
            >
              <Flag aria-hidden />{forfeit.isPending ? "処理中..." : "不戦勝として確定"}
            </button>
          </div>
          {forfeit.isError && (
            <p role="alert" className="ns-msg" data-tone="err">
              <XCircle aria-hidden />{forfeit.error instanceof Error ? forfeit.error.message : "確定できませんでした"}
            </p>
          )}
        </div>
      )}

      {/* 試合終了確認パネル */}
      {showComplete && match.status === "ongoing" && (
        <div className={s.pnl}>
          <h3><AlertTriangle aria-hidden />勝者を選択して試合を終了</h3>

          <div className={s.wpick}>
            {[match.team1, match.team2].map((team, i) => (
              <button key={team?.id ?? i} type="button" aria-pressed={!!team && winnerId === team.id} onClick={() => setWinnerId(team?.id ?? "")}>
                <TeamMark team={team} right={i === 1} size="m" />
                <span className="min-w-0"><b>{team?.name ?? "TBD"}</b><small>{team?.tag}</small></span>
              </button>
            ))}
          </div>

          {/* 没収試合 */}
          <label className="ns-chk">
            <input type="checkbox" checked={isForfeit} onChange={(e) => setIsForfeit(e.target.checked)} />
            <span>没収試合（Forfeit）</span>
          </label>

          <input
            value={correctionReason}
            onChange={(e) => setCorrectionReason(e.target.value)}
            placeholder="訂正の理由（完了した大会を管理者が直すときだけ）"
            aria-label="訂正の理由"
            className="ns-inp"
          />

          <div className={s.fbt}>
            <button type="button" onClick={handleComplete} disabled={!winnerId || registerResult.isPending} className="ns-btn ns-btn-sm h-11">
              <CheckCircle aria-hidden />{registerResult.isPending ? "処理中..." : "試合終了を確定"}
            </button>
            <button type="button" onClick={() => { setShowComplete(false); setWinnerId(""); }} className="ns-btn-line h-11">
              キャンセル
            </button>
          </div>

          {registerResult.isError && (
            <p role="alert" className="ns-msg" data-tone="err">
              <XCircle aria-hidden />{registerResult.error instanceof Error ? registerResult.error.message : "エラーが発生しました。再試行してください。"}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
