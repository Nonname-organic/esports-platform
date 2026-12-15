"use client";

import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Download, ExternalLink, Loader2, Search, Table2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { cn, formatDate } from "@/lib/utils";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { tournamentApi } from "@/features/tournaments/api/tournament-api";
import {
  answerText, answersPayload, matchesFilters, participantsApi,
  type Answers, type ParticipantFilters, type ParticipantPlayer, type ParticipantTeam, type Question,
} from "../api/participants-api";
import { AnswerFields } from "./answer-fields";
import {
  participantKeys, useParticipants, useUpdateMemberAnswers, useUpdateTeamAnswers,
} from "../hooks/use-participants";

const STATUS: Record<ParticipantTeam["status"], { label: string; tone: string }> = {
  pending: { label: "審査中", tone: "text-yellow-400 bg-yellow-400/10" },
  approved: { label: "承認", tone: "text-green-400 bg-green-400/10" },
  waitlisted: { label: "補欠", tone: "text-blue-400 bg-blue-400/10" },
  rejected: { label: "却下", tone: "text-red-400 bg-red-400/10" },
  withdrawn: { label: "辞退", tone: "text-slate-400 bg-slate-400/10" },
};
const LIVE: ParticipantTeam["status"][] = ["pending", "approved", "waitlisted"];
const BTN = "rounded-md border border-white/10 px-2 py-1 text-xs text-slate-300 hover:text-white disabled:opacity-40";

interface Column { id: string; label: string; cell: (p: ParticipantPlayer) => ReactNode }

function link(url: string | null, text?: string) {
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-400 hover:underline">
      {text ?? url} <ExternalLink className="h-3 w-3" />
    </a>
  ) : "—";
}

/** 選手の列。ストリーマー向けでは、読み方・公開の回答（配信先など）・ポイントを前に出す。 */
function playerColumns(memberQs: Question[], style: string): Column[] {
  const base: Column[] = [
    { id: "slot", label: "先発・控え", cell: (p) => (p.slot === "starter" ? "先発" : "控え") },
    { id: "status", label: "名簿", cell: (p) => (p.status === "accepted" ? "参加" : <span className="text-yellow-400">招待中</span>) },
    { id: "name", label: "選手名", cell: (p) => <span className="font-semibold text-white">{p.name}</span> },
    { id: "reading", label: "読み方", cell: (p) => p.reading ?? <span className="text-slate-600">—</span> },
    { id: "riot_id", label: "Riot ID", cell: (p) => p.riot_id ?? "—" },
    { id: "tracker", label: "Tracker", cell: (p) => link(p.tracker_url, "開く") },
    { id: "rank", label: "ランク（プロフィール）", cell: (p) => p.rank ?? "—" },
    { id: "twitter", label: "X", cell: (p) => p.twitter ?? "—" },
    { id: "twitch", label: "Twitch", cell: (p) => p.twitch ?? "—" },
    { id: "discord", label: "Discord", cell: (p) => p.discord ?? "—" },
  ];
  const questions: Column[] = memberQs.map((q) => ({
    id: `q:${q.id}`,
    label: q.answered_by === "staff" ? `${q.label}（運営）` : q.label,
    cell: (p) => {
      const v = q.id ? p.answers[q.id] : undefined;
      if (q.kind === "url" && typeof v === "string") return link(v);
      return answerText(q, v) || <span className="text-slate-600">—</span>;
    },
  }));
  const points: Column = { id: "points", label: "ポイント", cell: (p) => p.points ?? "—" };
  if (style !== "streamer") return [...base, ...questions, points];
  const front = ["slot", "status", "name", "reading"];
  const publicQs = questions.filter((c) => memberQs.find((q) => `q:${q.id}` === c.id)?.visibility === "public");
  return [
    ...base.filter((c) => front.includes(c.id)), ...publicQs, points,
    ...questions.filter((c) => !publicQs.includes(c)), ...base.filter((c) => !front.includes(c.id)),
  ];
}

/** 運営用の参加者一覧（034）。チームごとの見出しの行の下に、選手・コーチの行が並ぶ。 */
export function ParticipantsView({ id }: { id: string }) {
  const { ready, authed } = useRequireAuth();
  const { data, isLoading, error } = useParticipants(id, ready && authed);
  const qc = useQueryClient();
  const [filters, setFilters] = useState<ParticipantFilters>({ statuses: LIVE });
  const [hidden, setHidden] = useState<string[]>([]);
  const [editing, setEditing] = useState<string | null>(null); // "team:<registration_id>" か "member:<entry_id>"
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const style = data?.tournament.style ?? "competitive";
  const storageKey = `participants:hidden-columns:${style}`;

  // 列の表示・非表示はブラウザに保存する（大会の種類ごと）
  useEffect(() => {
    try { setHidden(JSON.parse(localStorage.getItem(storageKey) ?? "[]")); } catch { setHidden([]); }
  }, [storageKey]);
  const toggleColumn = (colId: string) => {
    const next = hidden.includes(colId) ? hidden.filter((c) => c !== colId) : [...hidden, colId];
    setHidden(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };

  const teamQs = useMemo(() => (data?.form.questions ?? []).filter((q) => q.scope === "team"), [data]);
  const memberQs = useMemo(() => (data?.form.questions ?? []).filter((q) => q.scope === "member"), [data]);
  const columns = useMemo(() => playerColumns(memberQs, style), [memberQs, style]);
  const shown = columns.filter((c) => !hidden.includes(c.id));
  const teams = (data?.teams ?? []).filter((t) => matchesFilters(t, filters));
  const refresh = () => qc.invalidateQueries({ queryKey: participantKeys.list(id) });

  const decide = async (regId: string, status: "approved" | "rejected") => {
    setBusy(true);
    setNotice(null);
    try {
      await tournamentApi.updateRegistration(id, regId, status);
      await refresh();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "更新に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const blob = await apiClient.download(participantsApi.csvPath(id, filters));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `participants-${id.slice(0, 8)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "書き出しに失敗しました");
    } finally {
      setBusy(false);
    }
  };

  if (!ready || !authed) return null;
  if (isLoading) return <div className="flex justify-center py-24"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-slate-400">
        {error instanceof Error ? error.message : "参加者の一覧を読めませんでした"}
      </div>
    );
  }

  const setF = (patch: Partial<ParticipantFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const playerCount = teams.reduce((n, t) => n + t.players.length, 0);

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-6">
      <Link href={`/organizer/tournaments/${id}`} className="mb-3 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-white">
        <ChevronLeft className="h-3.5 w-3.5" /> 大会の管理に戻る
      </Link>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Table2 className="h-6 w-6 text-brand-400" />
        <h1 className="text-xl font-black text-white">参加者一覧</h1>
        <span className="text-sm text-slate-400">{data.tournament.name}</span>
        <span className="text-xs text-slate-500">{teams.length} チーム・{playerCount} 人</span>
        {data.can_export && (
          <button type="button" onClick={exportCsv} disabled={busy}
            className="ml-auto flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50">
            <Download className="h-4 w-4" /> 絞り込みのまま CSV に書き出す
          </button>
        )}
      </div>

      {/* 絞り込み */}
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-white/10 bg-slate-900 px-4 py-3 text-xs text-slate-300">
        {(Object.keys(STATUS) as ParticipantTeam["status"][]).map((s) => (
          <label key={s} className="flex items-center gap-1.5">
            <input type="checkbox" className="h-3.5 w-3.5 accent-brand-500" checked={filters.statuses?.includes(s) ?? false}
              onChange={(e) => setF({ statuses: e.target.checked ? [...(filters.statuses ?? []), s] : (filters.statuses ?? []).filter((x) => x !== s) })} />
            {STATUS[s].label}
          </label>
        ))}
        <select aria-label="チェックイン" value={filters.checkedIn === undefined ? "" : String(filters.checkedIn)}
          onChange={(e) => setF({ checkedIn: e.target.value === "" ? undefined : e.target.value === "true" })}
          className="rounded-md border border-white/10 bg-slate-800 px-2 py-1">
          <option value="">チェックイン: すべて</option>
          <option value="true">チェックイン済み</option>
          <option value="false">未チェックイン</option>
        </select>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" className="h-3.5 w-3.5 accent-brand-500" checked={!!filters.unanswered}
            onChange={(e) => setF({ unanswered: e.target.checked })} /> 未回答あり
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" className="h-3.5 w-3.5 accent-brand-500" checked={!!filters.overCap}
            onChange={(e) => setF({ overCap: e.target.checked })} /> 上限超え
        </label>
        <label className="ml-auto flex items-center gap-1.5 rounded-md border border-white/10 px-2 py-1">
          <Search className="h-3.5 w-3.5 text-slate-500" />
          <input aria-label="検索" value={filters.q ?? ""} onChange={(e) => setF({ q: e.target.value })} maxLength={100}
            placeholder="チーム名・選手名・読み方・Riot ID" className="w-56 bg-transparent outline-none placeholder-slate-600" />
        </label>
      </div>

      {/* 列の表示・非表示 */}
      <details className="mb-3 text-xs text-slate-400">
        <summary className="cursor-pointer select-none">表示する列</summary>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {columns.map((c) => (
            <label key={c.id} className="flex items-center gap-1.5">
              <input type="checkbox" className="h-3.5 w-3.5 accent-brand-500" checked={!hidden.includes(c.id)}
                onChange={() => toggleColumn(c.id)} /> {c.label}
            </label>
          ))}
        </div>
      </details>

      {notice && <p role="alert" className="mb-3 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">{notice}</p>}

      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="min-w-full text-left text-xs text-slate-300">
          <thead className="bg-slate-900 text-[11px] uppercase text-slate-500">
            <tr>
              {shown.map((c) => <th key={c.id} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold">{c.label}</th>)}
              <th scope="col" className="px-3 py-2"><span className="sr-only">操作</span></th>
            </tr>
          </thead>
          <tbody>
            {teams.length === 0 && (
              <tr><td colSpan={shown.length + 1} className="px-3 py-10 text-center text-slate-500">条件に合うチームはありません</td></tr>
            )}
            {teams.map((team) => (
              <Fragment key={team.registration_id}>
                <TeamRow team={team} teamQs={teamQs} colSpan={shown.length + 1} canEdit={data.can_edit} busy={busy}
                  editing={editing === `team:${team.registration_id}`}
                  onEdit={(on) => setEditing(on ? `team:${team.registration_id}` : null)} onDecide={decide} tournamentId={id} />
                {team.players.map((p) => (
                  <Fragment key={p.entry_id}>
                    <tr className="border-t border-white/5 bg-slate-950/40">
                      {shown.map((c) => <td key={c.id} className="whitespace-nowrap px-3 py-1.5">{c.cell(p)}</td>)}
                      <td className="px-3 py-1.5 text-right">
                        {data.can_edit && memberQs.length > 0 && (
                          <button type="button" className={BTN} onClick={() => setEditing(editing === `member:${p.entry_id}` ? null : `member:${p.entry_id}`)}>
                            直す
                          </button>
                        )}
                      </td>
                    </tr>
                    {editing === `member:${p.entry_id}` && (
                      <tr className="bg-slate-900/80">
                        <td colSpan={shown.length + 1} className="px-3 py-3">
                          <MemberEditor player={p} questions={memberQs} onDone={() => setEditing(null)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
                {team.staff_members.map((c) => (
                  <tr key={c.player_id} className="border-t border-white/5 bg-slate-950/20 text-slate-500">
                    <td colSpan={shown.length + 1} className="px-3 py-1.5">
                      {c.role === "coach" ? "コーチ" : "アナリスト"}: <span className="text-slate-300">{c.name}</span>
                      {c.reading && <span>（{c.reading}）</span>} ・ Discord: {c.discord ?? "—"}
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TeamRow({ team, teamQs, colSpan, canEdit, busy, editing, onEdit, onDecide, tournamentId }: {
  team: ParticipantTeam; teamQs: Question[]; colSpan: number; canEdit: boolean; busy: boolean; editing: boolean;
  onEdit: (on: boolean) => void; onDecide: (regId: string, status: "approved" | "rejected") => void; tournamentId: string;
}) {
  const status = STATUS[team.status];
  return (
    <>
      <tr className="border-t-2 border-white/10 bg-slate-900">
        <td colSpan={colSpan} className="px-3 py-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {team.seed !== null && <span className="text-slate-500">#{team.seed}</span>}
            <span className="text-sm font-bold text-white">{team.name}</span>
            {team.reading && <span className="text-slate-400">（{team.reading}）</span>}
            <span className="text-slate-500">[{team.tag}]</span>
            <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-bold", status.tone)}>{status.label}</span>
            <span className="text-slate-500">申請 {formatDate(team.registered_at)}</span>
            <span className={team.checked_in_at ? "text-green-400" : "text-slate-500"}>
              {team.checked_in_at ? "チェックイン済み" : "未チェックイン"}
            </span>
            {team.representative && (
              <span className="text-slate-400">代表 {team.representative.username}（Discord: {team.representative.discord ?? "—"}）</span>
            )}
            {team.points !== null && (
              <span className={cn("font-semibold", team.over_cap ? "rounded bg-red-500/15 px-1.5 text-red-400" : "text-slate-300")}>
                {team.points}{team.cap !== null ? ` / ${team.cap}` : ""} 点{team.over_cap ? "（上限超え）" : ""}
              </span>
            )}
            {team.missing_count > 0 && <span className="text-yellow-400">未回答 {team.missing_count}</span>}
            <span className="ml-auto flex gap-1.5">
              {canEdit && teamQs.length > 0 && (
                <button type="button" className={BTN} onClick={() => onEdit(!editing)}>チームの回答を直す</button>
              )}
              {canEdit && ["pending", "waitlisted", "withdrawn"].includes(team.status) && (
                <button type="button" className={BTN} disabled={busy} onClick={() => onDecide(team.registration_id, "approved")}>承認</button>
              )}
              {canEdit && team.status !== "withdrawn" && team.status !== "rejected" && (
                <button type="button" className={BTN} disabled={busy}
                  onClick={() => window.confirm(`${team.name} の申請を却下しますか？`) && onDecide(team.registration_id, "rejected")}>
                  却下
                </button>
              )}
            </span>
          </div>
          {teamQs.length > 0 && !editing && (
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-slate-400">
              {teamQs.map((q) => (
                <span key={q.id}>
                  {q.label}{q.answered_by === "staff" ? "（運営）" : ""}:{" "}
                  <span className="text-slate-200">{answerText(q, q.id ? team.answers[q.id] : undefined) || "—"}</span>
                </span>
              ))}
            </div>
          )}
          {team.notes && <p className="mt-1 text-slate-500">申請メモ: {team.notes}</p>}
          {editing && <TeamEditor team={team} questions={teamQs} tournamentId={tournamentId} onDone={() => onEdit(false)} />}
        </td>
      </tr>
    </>
  );
}

function TeamEditor({ team, questions, tournamentId, onDone }: {
  team: ParticipantTeam; questions: Question[]; tournamentId: string; onDone: () => void;
}) {
  const [draft, setDraft] = useState<Answers>(team.answers);
  const save = useUpdateTeamAnswers(tournamentId);
  return (
    <div className="mt-2 max-w-xl rounded-lg border border-white/10 bg-slate-950 p-3">
      <AnswerFields questions={questions} value={draft} onChange={setDraft} idPrefix={`staff-team-${team.registration_id}`} />
      <Actions pending={save.isPending} error={save.error}
        onSave={() => save.mutate({ registrationId: team.registration_id, answers: answersPayload(questions, draft) }, { onSuccess: onDone })}
        onCancel={onDone} />
    </div>
  );
}

function MemberEditor({ player, questions, onDone }: { player: ParticipantPlayer; questions: Question[]; onDone: () => void }) {
  const [draft, setDraft] = useState<Answers>(player.answers);
  const save = useUpdateMemberAnswers();
  return (
    <div className="max-w-xl">
      <p className="mb-2 text-xs text-slate-400">{player.name} の回答（運営の修正はランクの範囲と上限で断りません。超えたチームは赤く出ます）</p>
      <AnswerFields questions={questions} value={draft} onChange={setDraft} idPrefix={`staff-member-${player.entry_id}`} />
      <Actions pending={save.isPending} error={save.error}
        onSave={() => save.mutate({ entryId: player.entry_id, answers: answersPayload(questions, draft) }, { onSuccess: onDone })}
        onCancel={onDone} />
    </div>
  );
}

function Actions({ pending, error, onSave, onCancel }: {
  pending: boolean; error: unknown; onSave: () => void; onCancel: () => void;
}) {
  return (
    <>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onSave} disabled={pending}
          className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
          {pending ? "保存中..." : "保存"}
        </button>
        <button type="button" onClick={onCancel} className={BTN}>やめる</button>
      </div>
      {error instanceof Error && <p role="alert" className="mt-2 text-xs text-red-400">{error.message}</p>}
    </>
  );
}
