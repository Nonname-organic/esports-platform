"use client";

import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Download, ExternalLink, Loader2, Search, Table2 } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { cn, formatDate } from "@/lib/utils";
import { BackLink } from "@/components/back-link";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import o from "@/components/night/org.module.css";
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

const STATUS: Record<ParticipantTeam["status"], { label: string }> = {
  pending: { label: "審査中" },
  approved: { label: "承認" },
  waitlisted: { label: "補欠" },
  rejected: { label: "却下" },
  withdrawn: { label: "辞退" },
};
const LIVE: ParticipantTeam["status"][] = ["pending", "approved", "waitlisted"];
const BTN = "ns-btn-line";

interface Column { id: string; label: string; cell: (p: ParticipantPlayer) => ReactNode }

function link(url: string | null, text?: string) {
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {text ?? url} <ExternalLink aria-hidden />
    </a>
  ) : "—";
}

/** 選手の列。ストリーマー向けでは、読み方・公開の回答（配信先など）・ポイントを前に出す。 */
function playerColumns(memberQs: Question[], style: string): Column[] {
  const base: Column[] = [
    { id: "slot", label: "先発・控え", cell: (p) => (p.slot === "starter" ? "先発" : "控え") },
    { id: "status", label: "名簿", cell: (p) => (p.status === "accepted" ? "参加" : <span className={o.amb}>招待中</span>) },
    { id: "name", label: "選手名", cell: (p) => <b className="text-white">{p.name}</b> },
    { id: "reading", label: "読み方", cell: (p) => p.reading ?? <span className={o.dash}>—</span> },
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
      return answerText(q, v) || <span className={o.dash}>—</span>;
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
  if (isLoading) return <div className="flex justify-center py-24"><Loader2 aria-label="読み込み中" className="h-6 w-6 animate-spin text-[var(--v2)]" /></div>;
  if (error || !data) {
    return (
      <div className={cn("ns-pad", o.wide)}>
        <div className="ns-empty" data-error="">
          <Table2 aria-hidden />
          <b>{error instanceof Error ? error.message : "参加者の一覧を読めませんでした"}</b>
        </div>
      </div>
    );
  }

  const setF = (patch: Partial<ParticipantFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const playerCount = teams.reduce((n, t) => n + t.players.length, 0);

  return (
    <>
      <PageHero
        img={PHOTO.arena}
        imgPos="center 40%"
        height={300}
        crumb={<BackLink fallback={`/organizer/tournaments/${id}`} />}
        eyebrow={<><Table2 aria-hidden className="h-3.5 w-3.5" />PARTICIPANTS</>}
        title="参加者一覧"
        sub={<>{data.tournament.name}<span className="ml-3 text-[var(--dim)]">{teams.length} チーム・{playerCount} 人</span></>}
        actions={data.can_export && (
          <button type="button" onClick={exportCsv} disabled={busy} className="ns-btn ns-btn-sm">
            <Download aria-hidden /> 絞り込みのまま CSV に書き出す
          </button>
        )}
      />
      <div className={cn("ns-pad", o.wide)}>

      {/* 絞り込み */}
      <div className={o.pfil}>
        {(Object.keys(STATUS) as ParticipantTeam["status"][]).map((s) => (
          <label key={s} className="ns-chk">
            <input type="checkbox" checked={filters.statuses?.includes(s) ?? false}
              onChange={(e) => setF({ statuses: e.target.checked ? [...(filters.statuses ?? []), s] : (filters.statuses ?? []).filter((x) => x !== s) })} />
            {STATUS[s].label}
          </label>
        ))}
        <div className="ns-selw w-auto">
          <select aria-label="チェックイン" value={filters.checkedIn === undefined ? "" : String(filters.checkedIn)}
            onChange={(e) => setF({ checkedIn: e.target.value === "" ? undefined : e.target.value === "true" })}
            className="!h-9 !rounded-[10px] !text-[13px]">
            <option value="">チェックイン: すべて</option>
            <option value="true">チェックイン済み</option>
            <option value="false">未チェックイン</option>
          </select>
          <ChevronDown aria-hidden />
        </div>
        <label className="ns-chk">
          <input type="checkbox" checked={!!filters.unanswered}
            onChange={(e) => setF({ unanswered: e.target.checked })} /> 未回答あり
        </label>
        <label className="ns-chk">
          <input type="checkbox" checked={!!filters.overCap}
            onChange={(e) => setF({ overCap: e.target.checked })} /> 上限超え
        </label>
        <div className={cn(o.srch, "!max-w-xs")}>
          <Search aria-hidden />
          <input aria-label="検索" value={filters.q ?? ""} onChange={(e) => setF({ q: e.target.value })} maxLength={100}
            placeholder="チーム名・選手名・読み方・Riot ID" className="ns-inp !h-10 !text-[13px]" />
        </div>
      </div>

      {/* 列の表示・非表示 */}
      <details className={o.cols}>
        <summary>表示する列</summary>
        <div className={o.chks}>
          {columns.map((c) => (
            <label key={c.id} className="ns-chk">
              <input type="checkbox" checked={!hidden.includes(c.id)} onChange={() => toggleColumn(c.id)} /> {c.label}
            </label>
          ))}
        </div>
      </details>

      {notice && <p role="alert" className="ns-msg" data-tone="err">{notice}</p>}

      <div className={o.tbw}>
        <table className={o.tb}>
          <thead>
            <tr>
              {shown.map((c) => <th key={c.id} scope="col">{c.label}</th>)}
              <th scope="col"><span className="sr-only">操作</span></th>
            </tr>
          </thead>
          <tbody>
            {teams.length === 0 && (
              <tr><td colSpan={shown.length + 1} className="!py-10 text-center">条件に合うチームはありません</td></tr>
            )}
            {teams.map((team) => (
              <Fragment key={team.registration_id}>
                <TeamRow team={team} teamQs={teamQs} colSpan={shown.length + 1} canEdit={data.can_edit} busy={busy}
                  editing={editing === `team:${team.registration_id}`}
                  onEdit={(on) => setEditing(on ? `team:${team.registration_id}` : null)} onDecide={decide} tournamentId={id} />
                {team.players.map((p) => (
                  <Fragment key={p.entry_id}>
                    <tr data-p="">
                      {shown.map((c) => <td key={c.id}>{c.cell(p)}</td>)}
                      <td className="text-right">
                        {data.can_edit && memberQs.length > 0 && (
                          <button type="button" className={BTN} data-small="" onClick={() => setEditing(editing === `member:${p.entry_id}` ? null : `member:${p.entry_id}`)}>
                            直す
                          </button>
                        )}
                      </td>
                    </tr>
                    {editing === `member:${p.entry_id}` && (
                      <tr data-ed="">
                        <td colSpan={shown.length + 1}>
                          <MemberEditor player={p} questions={memberQs} onDone={() => setEditing(null)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
                {team.staff_members.map((c) => (
                  <tr key={c.player_id} data-st="">
                    <td colSpan={shown.length + 1}>
                      {c.role === "coach" ? "コーチ" : "アナリスト"}: <span className="text-[var(--mute)]">{c.name}</span>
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
    </>
  );
}

function TeamRow({ team, teamQs, colSpan, canEdit, busy, editing, onEdit, onDecide, tournamentId }: {
  team: ParticipantTeam; teamQs: Question[]; colSpan: number; canEdit: boolean; busy: boolean; editing: boolean;
  onEdit: (on: boolean) => void; onDecide: (regId: string, status: "approved" | "rejected") => void; tournamentId: string;
}) {
  const status = STATUS[team.status];
  return (
    <>
      <tr data-team="">
        <td colSpan={colSpan}>
          <div className={o.trw}>
            {team.seed !== null && <span className={o.dash}>#{team.seed}</span>}
            <b>{team.name}</b>
            {team.reading && <span>（{team.reading}）</span>}
            <span className={o.dash}>[{team.tag}]</span>
            <span className={o.rs} data-s={team.status}>{status.label}</span>
            <span className={o.dash}>申請 {formatDate(team.registered_at)}</span>
            <span className={team.checked_in_at ? o.grn : o.dash}>
              {team.checked_in_at ? "チェックイン済み" : "未チェックイン"}
            </span>
            {team.representative && (
              <span>代表 {team.representative.username}（Discord: {team.representative.discord ?? "—"}）</span>
            )}
            {team.points !== null && (
              <span className={team.over_cap ? o.ovr : "font-bold text-white"}>
                {team.points}{team.cap !== null ? ` / ${team.cap}` : ""} 点{team.over_cap ? "（上限超え）" : ""}
              </span>
            )}
            {team.missing_count > 0 && <span className={o.amb}>未回答 {team.missing_count}</span>}
            <span>
              {canEdit && teamQs.length > 0 && (
                <button type="button" className={BTN} data-small="" onClick={() => onEdit(!editing)}>チームの回答を直す</button>
              )}
              {canEdit && ["pending", "waitlisted", "withdrawn"].includes(team.status) && (
                <button type="button" className={BTN} data-small="" disabled={busy} onClick={() => onDecide(team.registration_id, "approved")}>承認</button>
              )}
              {canEdit && team.status !== "withdrawn" && team.status !== "rejected" && (
                <button type="button" className="ns-btn-danger" data-small="" disabled={busy}
                  onClick={() => window.confirm(`${team.name} の申請を却下しますか？`) && onDecide(team.registration_id, "rejected")}>
                  却下
                </button>
              )}
            </span>
          </div>
          {teamQs.length > 0 && !editing && (
            <div className={o.tqa}>
              {teamQs.map((q) => (
                <span key={q.id}>
                  {q.label}{q.answered_by === "staff" ? "（運営）" : ""}:{" "}
                  <b>{answerText(q, q.id ? team.answers[q.id] : undefined) || "—"}</b>
                </span>
              ))}
            </div>
          )}
          {team.notes && <p className={cn(o.dash, "mt-1.5")}>申請メモ: {team.notes}</p>}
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
    <div className={o.edb}>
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
    <div className={cn(o.edb, "!mt-0")}>
      <p className="mb-3 text-[12.5px] text-[var(--dim)]">{player.name} の回答（運営の修正はランクの範囲と上限で断りません。超えたチームは赤く出ます）</p>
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
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onSave} disabled={pending} className="ns-btn ns-btn-sm">
          {pending ? "保存中..." : "保存"}
        </button>
        <button type="button" onClick={onCancel} className={BTN}>やめる</button>
      </div>
      {error instanceof Error && <p role="alert" className="ns-msg mt-3" data-tone="err">{error.message}</p>}
    </>
  );
}
