"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Loader2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { BackLink } from "@/components/back-link";
import { useMyRosterInvitations } from "@/features/rosters/hooks/use-rosters";
import type { MyRosterInvitation } from "@/features/rosters/api/roster-api";
import { answersPayload, answerText, type Answers } from "@/features/participants/api/participants-api";
import { AnswerFields, participantQuestions } from "@/features/participants/components/answer-fields";
import { useUpdateMemberAnswers } from "@/features/participants/hooks/use-participants";

const BTN = "rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-50";
const BTN_SUB = "rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-400 hover:text-white disabled:opacity-50";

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
    <div className="mx-auto max-w-2xl px-4 py-8">
      <BackLink fallback="/settings" />
      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl bg-brand-500/10 p-2.5">
          <ClipboardList className="h-6 w-6 text-brand-400" />
        </div>
        <div>
          <h1 className="text-xl font-black text-white">参加する大会</h1>
          <p className="text-sm text-slate-500">チームが大会の名簿に載せると、ここに出ます。大会の質問があれば答えてください</p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>
      ) : !rows || rows.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-slate-900 py-14 text-center text-sm text-slate-500">
          参加する大会はありません
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <EntryRow key={r.id} row={r} myReading={me?.name_reading ?? ""} />
          ))}
        </div>
      )}
    </div>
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
    <div className="rounded-xl border border-white/8 bg-slate-900 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <Link href={`/tournaments/${r.tournament_id}`} className="font-semibold text-white hover:underline">
            {r.tournament_name}
          </Link>
          <p className="text-xs text-slate-500">
            {r.team_name} ・ {r.default_slot === "starter" ? "スターター" : "控え"}
            {r.roster_locked_at ? " ・ 名簿は固定済み" : ""}
          </p>
        </div>
        {!r.roster_locked_at && (questions.length > 0 || needsReading) && !open && (
          <button type="button" onClick={start} className={lacking.length ? BTN : BTN_SUB}>
            {lacking.length ? "回答する" : "回答を直す"}
          </button>
        )}
      </div>

      {!open && (questions.length > 0 || publicStaff.length > 0 || lacking.length > 0) && (
        <dl className="mt-2 space-y-0.5 border-t border-white/5 pt-2 text-xs">
          {lacking.length > 0 && <p className="text-yellow-400">未回答: {lacking.join("、")}</p>}
          {[...questions, ...publicStaff].map((q) => (
            <div key={q.id} className="flex gap-2">
              <dt className="shrink-0 text-slate-500">{q.label}</dt>
              <dd className="break-all text-white">{answerText(q, q.id ? r.answers?.[q.id] : undefined) || "—"}</dd>
            </div>
          ))}
          {r.points !== null && r.points !== undefined && (
            <div className="flex gap-2"><dt className="text-slate-500">ポイント</dt><dd className="text-white">{r.points}</dd></div>
          )}
        </dl>
      )}

      {open && (
        <div className="mt-3 space-y-3 border-t border-white/5 pt-3">
          <div>
            <label htmlFor={`reading-${r.id}`} className="text-xs font-medium text-slate-400">
              選手名の読み方{needsReading ? <span className="text-red-400"> *</span> : "（任意）"}
            </label>
            <input id={`reading-${r.id}`} value={reading} onChange={(e) => setReading(e.target.value)} maxLength={100}
              placeholder="例: えーす"
              className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-slate-600 outline-none focus:border-brand-500" />
            <p className="mt-0.5 text-[11px] text-slate-500">実況が読み上げます。プロフィールに保存され、公開されます</p>
          </div>
          <AnswerFields questions={questions} value={draft} onChange={setDraft} idPrefix={`member-${r.id}`} />
          <div className="flex gap-2">
            <button type="button" disabled={save.isPending} onClick={submit} className={BTN}>保存</button>
            <button type="button" onClick={() => setOpen(false)} className={BTN_SUB}>やめる</button>
          </div>
          {save.isError && (
            <p role="alert" className="text-xs text-red-400">
              {save.error instanceof Error ? save.error.message : "保存に失敗しました"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
