"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ClipboardList, Loader2, Plus, Trash2 } from "lucide-react";
import a from "@/components/night/acct.module.css";
import o from "@/components/night/org.module.css";
import { cn } from "@/lib/utils";
import { VALORANT_RANKS } from "@/lib/valorant";
import type { TournamentDetail } from "@/types/tournament";
import { rankRange, type EntryForm, type Question, type QuestionKind } from "../api/participants-api";
import { useEntryForm, useSaveEntryForm } from "../hooks/use-participants";

const KINDS: { value: QuestionKind; label: string }[] = [
  { value: "text", label: "短い文" }, { value: "long_text", label: "長い文" }, { value: "url", label: "URL" },
  { value: "number", label: "数値" }, { value: "choice", label: "1 つ選ぶ" }, { value: "multi_choice", label: "複数選ぶ" },
  { value: "agree", label: "同意" }, { value: "rank", label: "ランク" },
];
const INPUT = "ns-inp !h-10 !text-[13.5px]";
const MAX_QUESTIONS = 30;

/** 下向きの印つきの選択欄（ns-selw）。props はそのまま select に渡す */
function Sel({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn("ns-selw", className)}>
      <select {...props} className="!h-10 !text-[13.5px]" />
      <ChevronDown aria-hidden />
    </div>
  );
}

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
    return <div className="flex justify-center py-6"><Loader2 aria-label="読み込み中" className="h-5 w-5 animate-spin text-[var(--v2)]" /></div>;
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
    <section className={a.card2}>
      <h2><ClipboardList aria-hidden /> 参加の質問</h2>
      <p className={a.lead2}>
        申請（チームへの質問）と名簿の承諾（選手への質問）のときに答えてもらいます。運営の欄は運営だけが書けます。
      </p>

      <div className={cn(a.frow2, "mt-5 items-start")}>
        <div className="ns-fl">
          <label htmlFor="ef-style">大会の種類</label>
          <Sel id="ef-style" value={style} onChange={(e) => { setStyle(e.target.value as typeof style); setSaved(false); }}>
            <option value="competitive">競技向け</option>
            <option value="streamer">ストリーマー向け</option>
          </Sel>
          <p className="ns-hint">参加者一覧の列の並びが変わります（質問は変わりません）</p>
        </div>
        <label className="ns-chk sm:pt-8">
          <input type="checkbox" checked={form.require_reading} onChange={(e) => edit({ require_reading: e.target.checked })} />
          チーム名と選手名の読み方を必須にする
        </label>
      </div>

      {legacy && (
        <p className="ns-msg mt-4" data-tone="warn">
          この大会は旧方式（名簿なし）です。選手への質問は、名簿の方式に切り替えると使えます
        </p>
      )}

      <div className="mt-5">
        {form.questions.map((q, i) => (
          <div key={q.id ?? `new-${i}`} className={o.qb}>
            <div className={o.qt}>
              <input aria-label="見出し" value={q.label} maxLength={100} placeholder="見出し（例: 代表の Discord ユーザー名）"
                onChange={(e) => setQ(i, { label: e.target.value })} className={INPUT} />
              <button type="button" aria-label="上へ" disabled={i === 0} onClick={() => move(i, -1)} className={o.ibt}>
                <ArrowUp aria-hidden />
              </button>
              <button type="button" aria-label="下へ" disabled={i === form.questions.length - 1} onClick={() => move(i, 1)} className={o.ibt}>
                <ArrowDown aria-hidden />
              </button>
              <button type="button" aria-label="消す" onClick={() => remove(i)} className={o.ibt} data-del="">
                <Trash2 aria-hidden />
              </button>
            </div>
            <div className={o.q4}>
              <Sel aria-label="対象" value={q.scope} onChange={(e) => setQ(i, { scope: e.target.value as Question["scope"] })}>
                <option value="team">チーム（代表が答える）</option>
                <option value="member" disabled={legacy}>選手（本人が答える）</option>
              </Sel>
              <Sel aria-label="答える人" value={q.answered_by}
                onChange={(e) => setQ(i, { answered_by: e.target.value as Question["answered_by"] })}>
                <option value="participant">参加者</option>
                <option value="staff">運営（運営だけが書く）</option>
              </Sel>
              <Sel aria-label="形式" value={q.kind} onChange={(e) => setQ(i, { kind: e.target.value as QuestionKind })}>
                {KINDS.filter((k) => k.value !== "rank" || valorant).map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </Sel>
              <Sel aria-label="公開" value={q.visibility}
                onChange={(e) => setQ(i, { visibility: e.target.value as Question["visibility"] })}>
                <option value="staff">運営だけが見る</option>
                <option value="public">公開</option>
              </Sel>
            </div>
            {(q.kind === "choice" || q.kind === "multi_choice") && (
              <textarea aria-label="選択肢" rows={3} value={q.choices.join("\n")} placeholder="選択肢を 1 行に 1 つ（20 個まで）"
                onChange={(e) => setQ(i, { choices: e.target.value.split("\n").map((c) => c.slice(0, 50)).slice(0, 20) })}
                onBlur={() => setQ(i, { choices: q.choices.map((c) => c.trim()).filter(Boolean) })}
                className="ns-tarea mt-2 !min-h-[96px] !text-[13.5px]" />
            )}
            <div className={o.qh}>
              <input aria-label="説明" value={q.help} maxLength={500} placeholder="説明（任意）"
                onChange={(e) => setQ(i, { help: e.target.value })} className={INPUT} />
              <label className="ns-chk">
                <input type="checkbox" checked={q.required} onChange={(e) => setQ(i, { required: e.target.checked })} />
                必須
              </label>
            </div>
          </div>
        ))}
      </div>

      <button type="button" disabled={form.questions.length >= MAX_QUESTIONS}
        onClick={() => edit({ questions: [...form.questions, blank()] })}
        className="ns-btn-line mt-3">
        <Plus aria-hidden /> 質問を足す（{form.questions.length}/{MAX_QUESTIONS}）
      </button>

      {valorant && !legacy && (
        <div className={o.sec3}>
          <h3>ランクのポイント</h3>
          <p className={a.lead2}>
            選手のランクの回答に点数を付け、チームの合計（先発と控え。コーチは入らない）に上限を設けます。
            ランクの範囲は「大会情報を編集」の参加条件（最低・最高ランク）で決まります。
          </p>
          <Sel aria-label="ポイントの対象" value={rp?.question_id ?? ""} className="mt-3 sm:max-w-sm"
            onChange={(e) => edit({ rank_points: e.target.value
              ? { question_id: e.target.value, points: rp?.points ?? {}, team_cap: rp?.team_cap ?? null } : null })}>
            <option value="">ポイントを使わない</option>
            {rankTargets.map((q) => <option key={q.id} value={q.id!}>{q.label}</option>)}
          </Sel>
          {rankTargets.length === 0 && (
            <p className="ns-hint mt-1.5">選手への「ランク」の質問を足して保存すると、ここで選べます</p>
          )}
          {rp && (
            <>
              <div className={o.pts4}>
                {range.map((rank) => (
                  <label key={rank}>
                    {rank}
                    <input type="number" min={0} max={1000} value={rp.points[rank] ?? ""} placeholder="点"
                      onChange={(e) => setPoint(rank, e.target.value)} className={INPUT} />
                  </label>
                ))}
              </div>
              <p className="ns-hint mt-1.5">範囲の中のランクは全部入れてください（0 点も可）。全部空なら点数は使いません</p>
              <div className="ns-fl mt-4">
                <label htmlFor="ef-cap">チームの上限（空なら上限なし）</label>
                <input id="ef-cap" type="number" min={0} value={rp.team_cap ?? ""} className={cn(INPUT, o.capw)}
                  onChange={(e) => edit({ rank_points: { ...rp, team_cap: e.target.value === "" ? null : Math.max(0, Math.trunc(Number(e.target.value)) || 0) } })} />
              </div>
            </>
          )}
        </div>
      )}

      <div className={cn(a.fbt, "mt-6")}>
        <button type="button" onClick={submit} disabled={save.isPending} className="ns-btn ns-btn-sm">
          {save.isPending && <Loader2 aria-hidden className="animate-spin" />}
          保存
        </button>
        {saved && !save.isPending && <span className={o.ok3}>保存しました</span>}
      </div>
      {save.isError && (
        <p role="alert" className="ns-msg mt-3" data-tone="err">
          {save.error instanceof Error ? save.error.message : "保存に失敗しました"}
        </p>
      )}
    </section>
  );
}
