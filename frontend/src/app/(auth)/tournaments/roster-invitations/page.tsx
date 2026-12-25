"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ClipboardList, Loader2, Trophy } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { BackLink } from "@/components/back-link";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import { cn } from "@/lib/utils";
import { useMyRosterInvitations } from "@/features/rosters/hooks/use-rosters";
import type { MyRosterInvitation } from "@/features/rosters/api/roster-api";
import { answersPayload, answerText, type Answers } from "@/features/participants/api/participants-api";
import { AnswerFields, participantQuestions } from "@/features/participants/components/answer-fields";
import { useUpdateMemberAnswers } from "@/features/participants/hooks/use-participants";

const BTN = "ns-btn ns-btn-sm";
const BTN_SUB = "ns-btn-line";

/**
 * 参加する大会（RC4 の名簿）。チームが名簿に載せた時点で参加になる（本人の承認・辞退は無い）。
 * 034: 大会に選手への質問があれば、ここで答える。読み方はプロフィールに保存される。名簿の固定の後は運営に依頼する。
 */
export default function RosterInvitationsPage() {
  const { ready, authed } = useRequireAuth();
  const { data: rows, isLoading } = useMyRosterInvitations(ready && authed);
  const { data: me } = useQuery({
    queryKey: ["players", "me"],
    queryFn: () => apiClient.get<{ data: { name_reading?: string | null } | null }>("/api/v1/players/me"),
    select: (res) => res.data,
    enabled: ready && authed,
  });

  if (!ready || !authed) return null;

  return (
    <>
      <PageHero
        className={a.ac}
        height={270}
        img={PHOTO.arena}
        imgPos="center 45%"
        crumb={<BackLink fallback="/settings" />}
        eyebrow={<><ClipboardList aria-hidden className="h-3.5 w-3.5" />ROSTER</>}
        title="参加する大会"
        sub="チームが大会の名簿に載せると、ここに出ます。大会の質問があれば答えてください"
      />

      <div className={cn("ns-pad", a.acc, a.nar)}>
        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>
        ) : !rows || rows.length === 0 ? (
          <div className="ns-empty">
            <ClipboardList aria-hidden />
            <b>参加する大会はありません</b>
          </div>
        ) : (
          <div>
            {rows.map((r) => (
              <EntryRow key={r.id} row={r} myReading={me?.name_reading ?? ""} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function EntryRow({ row: r, myReading }: { row: MyRosterInvitation; myReading: string }) {
  const questions = participantQuestions(r.form?.questions, "member");
  const publicStaff = (r.form?.questions ?? []).filter((q) => q.answered_by === "staff");
  const needsReading = !!r.form?.require_reading;
  const lacking = [...(r.missing ?? []), ...(needsReading && !myReading ? ["選手名の読み方"] : [])];
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(myReading);
  const [draft, setDraft] = useState<Answers>(r.answers ?? {});
  const save = useUpdateMemberAnswers();

  const start = () => { setReading(myReading); setDraft(r.answers ?? {}); setOpen(true); };
  const submit = () => save.mutate(
    { entryId: r.id, answers: answersPayload(questions, draft), nameReading: reading.trim() || undefined },
    { onSuccess: () => setOpen(false) },
  );

  return (
    <div className={a.lrow} data-col>
      <div className={a.top}>
        <span className={a.tlg} aria-hidden><Trophy /></span>
        <div className={a.inf}>
          <Link href={`/tournaments/${r.tournament_id}`} className={a.t}>{r.tournament_name}</Link>
          <p>
            {r.team_name} ・ {r.default_slot === "starter" ? "スターター" : "控え"}
            {r.roster_locked_at ? " ・ 名簿は固定済み" : ""}
          </p>
        </div>
        {!r.roster_locked_at && (questions.length > 0 || needsReading) && !open && (
          <button type="button" onClick={start} className={lacking.length ? BTN : BTN_SUB} data-small>
            {lacking.length ? "回答する" : "回答を直す"}
          </button>
        )}
      </div>

      {!open && (questions.length > 0 || publicStaff.length > 0 || lacking.length > 0) && (
        <dl className={cn(a.more, a.kv2)}>
          {lacking.length > 0 && <p className={a.warn2}>未回答: {lacking.join("、")}</p>}
          {[...questions, ...publicStaff].map((q) => (
            <div key={q.id}>
              <dt>{q.label}</dt>
              <dd>{answerText(q, q.id ? r.answers?.[q.id] : undefined) || "—"}</dd>
            </div>
          ))}
          {r.points !== null && r.points !== undefined && (
            <div><dt>ポイント</dt><dd>{r.points}</dd></div>
          )}
        </dl>
      )}

      {open && (
        <div className={cn(a.more, "space-y-4")}>
          <div className="ns-fl">
            <label htmlFor={`reading-${r.id}`}>
              <span>選手名の読み方{needsReading ? <span className="ns-req">*</span> : <small>（任意）</small>}</span>
            </label>
            <input id={`reading-${r.id}`} value={reading} onChange={(e) => setReading(e.target.value)} maxLength={100}
              placeholder="例: えーす" className="ns-inp" />
            <p className="ns-hint">実況が読み上げます。プロフィールに保存され、公開されます</p>
          </div>
          <AnswerFields questions={questions} value={draft} onChange={setDraft} idPrefix={`member-${r.id}`} />
          <div className="flex gap-2">
            <button type="button" disabled={save.isPending} onClick={submit} className={BTN}>保存</button>
            <button type="button" onClick={() => setOpen(false)} className={BTN_SUB} data-small>やめる</button>
          </div>
          {save.isError && (
            <p role="alert" className="ns-msg" data-tone="err">
              <AlertCircle aria-hidden />
              {save.error instanceof Error ? save.error.message : "保存に失敗しました"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
