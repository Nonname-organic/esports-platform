"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ClipboardList, Loader2, Plus, Trash2 } from "lucide-react";
import { VALORANT_RANKS } from "@/lib/valorant";
import type { TournamentDetail } from "@/types/tournament";
import { rankRange, type EntryForm, type Question, type QuestionKind } from "../api/participants-api";
import { useEntryForm, useSaveEntryForm } from "../hooks/use-participants";

const KINDS: { value: QuestionKind; label: string }[] = [
  { value: "text", label: "短い文" }, { value: "long_text", label: "長い文" }, { value: "url", label: "URL" },
  { value: "number", label: "数値" }, { value: "choice", label: "1 つ選ぶ" }, { value: "multi_choice", label: "複数選ぶ" },
  { value: "agree", label: "同意" }, { value: "rank", label: "ランク" },
];
const INPUT = "w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white placeholder-slate-600 outline-none focus:border-brand-500";
const SELECT = `${INPUT} bg-slate-800`;
const MAX_QUESTIONS = 30;

const blank = (): Question => ({
  id: null, scope: "team", answered_by: "participant", kind: "text", label: "", help: "",
  required: false, choices: [], visibility: "staff",
});

/**
 * 管理画面の設定タブ「参加の質問」（主催者・info のスタッフ）。
 * 質問・読み方の必須・ランクのポイントを編集して、まるごと保存する。確かめはサーバーが行う。
 */
export function EntryFormEditor({ tournament }: { tournament: TournamentDetail }) {
  const tournamentId = String(tournament.id);
  const { data, isLoading } = useEntryForm(tournamentId);
  const save = useSaveEntryForm(tournamentId);
  // 読み込み済みならその値で始める（あとで届いたら下の effect で入れ直す）
  const [style, setStyle] = useState<"competitive" | "streamer">(data?.style ?? "competitive");
  const [form, setForm] = useState<EntryForm>(() => (data
    ? { require_reading: data.require_reading, questions: data.questions, rank_points: data.rank_points }
    : { require_reading: false, questions: [], rank_points: null }));
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!data) return;
    setStyle(data.style);
    setForm({ require_reading: data.require_reading, questions: data.questions, rank_points: data.rank_points });
  }, [data]);

  if (isLoading || !data) {
    return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-brand-500" /></div>;
  }

  const legacy = data.roster_mode === "legacy";
  const valorant = tournament.game === "VALORANT";
  const edit = (next: Partial<EntryForm>) => { setForm((f) => ({ ...f, ...next })); setSaved(false); };
  const setQ = (i: number, patch: Partial<Question>) =>
    edit({ questions: form.questions.map((q, k) => (k === i ? { ...q, ...patch } : q)) });
  const move = (i: number, d: -1 | 1) => {
    const qs = [...form.questions];
    [qs[i], qs[i + d]] = [qs[i + d], qs[i]];
    edit({ questions: qs });
  };
  const remove = (i: number) => {
    const q = form.questions[i];
    if (!window.confirm(`「${q.label || "無題"}」を消しますか？（回答は残りますが、画面と書き出しに出なくなります）`)) return;
    const rp = form.rank_points && form.rank_points.question_id === q.id ? null : form.rank_points;
    edit({ questions: form.questions.filter((_, k) => k !== i), rank_points: rp });
  };

  const rankTargets = form.questions.filter((q) => q.kind === "rank" && q.scope === "member" && q.id);
  const range = rankRange(tournament.rank_restriction, VALORANT_RANKS);
  const rp = form.rank_points;
  const setPoint = (rank: string, raw: string) => {
    if (!rp) return;
    const points = { ...rp.points };
    if (raw === "") delete points[rank];
    else points[rank] = Math.max(0, Math.min(1000, Math.trunc(Number(raw)) || 0));
    edit({ rank_points: { ...rp, points } });
  };

  const submit = () => save.mutate({
    ...form, style,
    questions: form.questions.map((q) => ({ ...q, choices: q.choices.map((c) => c.trim()).filter(Boolean) })),
  }, { onSuccess: () => setSaved(true) });

  return (
    <div className="rounded-xl border border-white/10 bg-slate-900 p-5">
      <h3 className="mb-1 flex items-center gap-2 text-sm font-bold text-white">
        <ClipboardList className="h-4 w-4 text-brand-400" /> 参加の質問
      </h3>
      <p className="mb-4 text-xs text-slate-500">
        申請（チームへの質問）と名簿の承諾（選手への質問）のときに答えてもらいます。運営の欄は運営だけが書けます。
      </p>

      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-slate-400">
          大会の種類
          <select value={style} onChange={(e) => { setStyle(e.target.value as typeof style); setSaved(false); }} className={`mt-1 ${SELECT}`}>
            <option value="competitive">競技向け</option>
            <option value="streamer">ストリーマー向け</option>
          </select>
          <span className="mt-0.5 block text-[11px] text-slate-500">参加者一覧の列の並びが変わります（質問は変わりません）</span>
        </label>
        <label className="flex items-start gap-2 pt-5 text-sm text-slate-300">
          <input type="checkbox" checked={form.require_reading} onChange={(e) => edit({ require_reading: e.target.checked })}
            className="mt-0.5 h-4 w-4 accent-brand-500" />
          チーム名と選手名の読み方を必須にする
        </label>
      </div>

      {legacy && (
        <p className="mb-3 rounded-lg border border-yellow-500/20 bg-yellow-500/5 px-3 py-2 text-xs text-yellow-400">
          この大会は旧方式（名簿なし）です。選手への質問は、名簿の方式に切り替えると使えます
        </p>
      )}

      <div className="space-y-3">
        {form.questions.map((q, i) => (
          <div key={q.id ?? `new-${i}`} className="rounded-lg border border-white/8 bg-white/[0.02] p-3">
            <div className="flex items-start gap-2">
              <input aria-label="見出し" value={q.label} maxLength={100} placeholder="見出し（例: 代表の Discord ユーザー名）"
                onChange={(e) => setQ(i, { label: e.target.value })} className={INPUT} />
              <button type="button" aria-label="上へ" disabled={i === 0} onClick={() => move(i, -1)}
                className="rounded p-1.5 text-slate-500 hover:text-white disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
              <button type="button" aria-label="下へ" disabled={i === form.questions.length - 1} onClick={() => move(i, 1)}
                className="rounded p-1.5 text-slate-500 hover:text-white disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
              <button type="button" aria-label="消す" onClick={() => remove(i)}
                className="rounded p-1.5 text-slate-500 hover:text-red-400"><Trash2 className="h-4 w-4" /></button>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-4">
              <select aria-label="対象" value={q.scope} onChange={(e) => setQ(i, { scope: e.target.value as Question["scope"] })} className={SELECT}>
                <option value="team">チーム（代表が答える）</option>
                <option value="member" disabled={legacy}>選手（本人が答える）</option>
              </select>
              <select aria-label="答える人" value={q.answered_by}
                onChange={(e) => setQ(i, { answered_by: e.target.value as Question["answered_by"] })} className={SELECT}>
                <option value="participant">参加者</option>
                <option value="staff">運営（運営だけが書く）</option>
              </select>
              <select aria-label="形式" value={q.kind} onChange={(e) => setQ(i, { kind: e.target.value as QuestionKind })} className={SELECT}>
                {KINDS.filter((k) => k.value !== "rank" || valorant).map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
              <select aria-label="公開" value={q.visibility}
                onChange={(e) => setQ(i, { visibility: e.target.value as Question["visibility"] })} className={SELECT}>
                <option value="staff">運営だけが見る</option>
                <option value="public">公開</option>
              </select>
            </div>
            {(q.kind === "choice" || q.kind === "multi_choice") && (
              <textarea aria-label="選択肢" rows={3} value={q.choices.join("\n")} placeholder="選択肢を 1 行に 1 つ（20 個まで）"
                onChange={(e) => setQ(i, { choices: e.target.value.split("\n").map((c) => c.slice(0, 50)).slice(0, 20) })}
                onBlur={() => setQ(i, { choices: q.choices.map((c) => c.trim()).filter(Boolean) })}
                className={`mt-2 ${INPUT}`} />
            )}
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <input aria-label="説明" value={q.help} maxLength={500} placeholder="説明（任意）"
                onChange={(e) => setQ(i, { help: e.target.value })} className={`${INPUT} flex-1`} />
              <label className="flex items-center gap-1.5 text-xs text-slate-300">
                <input type="checkbox" checked={q.required} onChange={(e) => setQ(i, { required: e.target.checked })}
                  className="h-4 w-4 accent-brand-500" />
                必須
              </label>
            </div>
          </div>
        ))}
      </div>

      <button type="button" disabled={form.questions.length >= MAX_QUESTIONS}
        onClick={() => edit({ questions: [...form.questions, blank()] })}
        className="mt-3 flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:text-white disabled:opacity-40">
        <Plus className="h-3.5 w-3.5" /> 質問を足す（{form.questions.length}/{MAX_QUESTIONS}）
      </button>

      {valorant && !legacy && (
        <div className="mt-5 border-t border-white/5 pt-4">
          <h4 className="text-sm font-bold text-white">ランクのポイント</h4>
          <p className="mb-2 text-xs text-slate-500">
            選手のランクの回答に点数を付け、チームの合計（先発と控え。コーチは入らない）に上限を設けます。
            ランクの範囲は「大会情報を編集」の参加条件（最低・最高ランク）で決まります。
          </p>
          <select aria-label="ポイントの対象" value={rp?.question_id ?? ""} className={SELECT}
            onChange={(e) => edit({ rank_points: e.target.value
              ? { question_id: e.target.value, points: rp?.points ?? {}, team_cap: rp?.team_cap ?? null } : null })}>
            <option value="">ポイントを使わない</option>
            {rankTargets.map((q) => <option key={q.id} value={q.id!}>{q.label}</option>)}
          </select>
          {rankTargets.length === 0 && (
            <p className="mt-1 text-[11px] text-slate-500">選手への「ランク」の質問を足して保存すると、ここで選べます</p>
          )}
          {rp && (
            <>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {range.map((rank) => (
                  <label key={rank} className="text-xs text-slate-400">
                    {rank}
                    <input type="number" min={0} max={1000} value={rp.points[rank] ?? ""} placeholder="点"
                      onChange={(e) => setPoint(rank, e.target.value)} className={`mt-0.5 ${INPUT}`} />
                  </label>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">範囲の中のランクは全部入れてください（0 点も可）。全部空なら点数は使いません</p>
              <label className="mt-3 block text-xs text-slate-400">
                チームの上限（空なら上限なし）
                <input type="number" min={0} value={rp.team_cap ?? ""} className={`mt-1 ${INPUT} sm:w-40`}
                  onChange={(e) => edit({ rank_points: { ...rp, team_cap: e.target.value === "" ? null : Math.max(0, Math.trunc(Number(e.target.value)) || 0) } })} />
              </label>
            </>
          )}
        </div>
      )}

      <div className="mt-5 flex items-center gap-3">
        <button type="button" onClick={submit} disabled={save.isPending}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-50">
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          保存
        </button>
        {saved && !save.isPending && <span className="text-xs text-green-400">保存しました</span>}
      </div>
      {save.isError && (
        <p role="alert" className="mt-2 text-xs text-red-400">
          {save.error instanceof Error ? save.error.message : "保存に失敗しました"}
        </p>
      )}
    </div>
  );
}
