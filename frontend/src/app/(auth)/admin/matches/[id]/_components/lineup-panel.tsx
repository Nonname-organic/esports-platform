"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, Users, XCircle } from "lucide-react";
import { rosterApi, type Substitution } from "@/features/rosters/api/roster-api";
import { rosterKeys, useLineups, useSubstitutions } from "@/features/rosters/hooks/use-rosters";
import { NightSelect } from "@/components/night/night-select";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import type { MatchDetail } from "@/types/match";
import { TeamMark } from "./team-mark";

const KIND_LABEL: Record<Substitution["kind"], string> = {
  between_maps: "マップの間の交代",
  mid_map: "マップの途中の交代",
  fill: "補充（足りない人数を埋める）",
};
const STATUS_LABEL: Record<Substitution["status"], string> = {
  requested: "申請中", approved: "承認", rejected: "却下",
};

/**
 * 出場登録と交代（RC4・主催者）。開始で固定した出場登録を見せ、交代を理由つきで記録する。
 * チームからの交代の申請はここで承認・却下する。成績を書けるのは、そのマップに出た選手だけ。
 */
export function LineupPanel({ match }: { match: MatchDetail }) {
  const qc = useQueryClient();
  const { data: lineup } = useLineups(match.id);
  const { data: subs } = useSubstitutions(match.id, !!lineup?.locked_at);
  const teams = [match.team1, match.team2].filter(Boolean) as { id: string; name: string; tag: string; logo_url: string | null }[];
  const [teamId, setTeamId] = useState("");
  const [game, setGame] = useState(1);
  const [kind, setKind] = useState<Substitution["kind"]>("between_maps");
  const [outId, setOutId] = useState("");
  const [inId, setInId] = useState("");
  const [reason, setReason] = useState("");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: rosterKeys.lineups(match.id) });
    qc.invalidateQueries({ queryKey: rosterKeys.substitutions(match.id) });
  };
  const submit = useMutation({
    mutationFn: () => rosterApi.submitSubstitution(match.id, game, {
      team_id: teamId, kind, out_player_id: kind === "fill" ? null : outId, in_player_id: inId,
      reason: reason.trim() || undefined,
    }),
    onSuccess: () => { setOutId(""); setInId(""); setReason(""); refresh(); },
  });
  const decide = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      rosterApi.decideSubstitution(match.id, id, approve ? "approve" : "reject"),
    onSuccess: refresh,
  });

  if (!lineup || !lineup.locked_at) {
    return (
      <div className={s.emp5}>
        <Users aria-hidden />
        出場登録は試合の開始で固定されます（名簿の既定の役目から作ります）
      </div>
    );
  }

  const entries = lineup.entries;
  const nameOf = new Map(entries.map((e) => [e.id, e.in_game_name ?? "選手"]));
  const teamEntries = entries.filter((e) => e.team_id === teamId);
  const err = submit.error ?? decide.error;

  return (
    <section className={a.card2}>
      <h2><Users aria-hidden />出場登録と交代</h2>

      <div className={s.lnp}>
        {teams.map((t) => (
          <div key={t.id}>
            <b><TeamMark team={t} right={t.id === match.team2?.id} size="s" />{t.name}</b>
            {(["starter", "bench"] as const).map((slot) => (
              <p key={slot}>
                <span>{slot === "starter" ? "スターター" : "控え"}: </span>
                {entries.filter((e) => e.team_id === t.id && e.slot === slot).map((e) => e.in_game_name ?? "選手").join("、") || "—"}
              </p>
            ))}
          </div>
        ))}
      </div>

      {(subs ?? []).length > 0 && (
        <ul className={s.subl}>
          {(subs ?? []).map((sub) => (
            <li key={sub.id} data-s={sub.status}>
              <span className={s.mn}>マップ {sub.game_number}</span>
              <span>{KIND_LABEL[sub.kind]}</span>
              <span>
                {sub.out_lineup_entry_id ? `${nameOf.get(sub.out_lineup_entry_id)} → ` : "＋ "}
                {nameOf.get(sub.in_lineup_entry_id)}
              </span>
              <span className={s.stx} data-s={sub.status}>{STATUS_LABEL[sub.status]}</span>
              {sub.status === "requested" && (
                <span className={s.fbt}>
                  <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: sub.id, approve: true })}
                    className={a.btnOk}>承認</button>
                  <button type="button" disabled={decide.isPending} onClick={() => decide.mutate({ id: sub.id, approve: false })}
                    className={a.btnNo}>却下</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className={s.subf}>
        <p><ArrowLeftRight aria-hidden />交代を記録する（主催者の記録は理由が必須）</p>
        <div className={s.row6}>
          <NightSelect aria-label="チーム" value={teamId} onChange={(e) => { setTeamId(e.target.value); setOutId(""); setInId(""); }}>
            <option value="">チーム</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </NightSelect>
          <NightSelect aria-label="マップ" value={game} onChange={(e) => setGame(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>マップ {n}</option>)}
          </NightSelect>
          <NightSelect aria-label="種類" value={kind} onChange={(e) => setKind(e.target.value as Substitution["kind"])}>
            {(Object.keys(KIND_LABEL) as Substitution["kind"][]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </NightSelect>
          {kind !== "fill" && (
            <NightSelect aria-label="抜ける選手" value={outId} onChange={(e) => setOutId(e.target.value)}>
              <option value="">抜ける選手</option>
              {teamEntries.map((e) => <option key={e.id} value={e.player_id}>{e.in_game_name ?? "選手"}</option>)}
            </NightSelect>
          )}
          <NightSelect aria-label="入る選手" value={inId} onChange={(e) => setInId(e.target.value)}>
            <option value="">入る選手</option>
            {teamEntries.map((e) => <option key={e.id} value={e.player_id}>{e.in_game_name ?? "選手"}</option>)}
          </NightSelect>
        </div>
        <div className={s.row7}>
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="理由（必須）" aria-label="交代の理由" className="ns-inp" />
          <button type="button"
            disabled={!teamId || !inId || (kind !== "fill" && !outId) || !reason.trim() || submit.isPending}
            onClick={() => submit.mutate()}
            className="ns-btn-line disabled:opacity-40">
            {submit.isPending ? "記録中..." : "交代を記録"}
          </button>
        </div>
        {err && (
          <p role="alert" className="ns-msg mt-3" data-tone="err">
            <XCircle aria-hidden />{err instanceof Error ? err.message : "記録できませんでした"}
          </p>
        )}
      </div>
    </section>
  );
}
