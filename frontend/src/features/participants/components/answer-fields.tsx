"use client";

import { VALORANT_RANKS } from "@/lib/valorant";
import type { AnswerValue, Answers, Question } from "../api/participants-api";

const INPUT =
  "mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-slate-600 outline-none transition-colors focus:border-brand-500";
const MAX: Record<string, number> = { text: 200, long_text: 1000, url: 500 };

interface Props {
  questions: Question[];
  value: Answers;
  onChange: (next: Answers) => void;
  /** 同じ画面に複数あるときの label と input の対応づけ用 */
  idPrefix: string;
}

/** 参加の質問への回答欄。申請・名簿の承諾・回答の修正・運営の一覧で同じものを使う。 */
export function AnswerFields({ questions, value, onChange, idPrefix }: Props) {
  const set = (id: string, v: AnswerValue | undefined) => {
    const next = { ...value };
    if (v === undefined || v === "" || v === false || (Array.isArray(v) && v.length === 0)) delete next[id];
    else next[id] = v;
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {questions.map((q) => {
        const id = `${idPrefix}-${q.id}`;
        const v = q.id ? value[q.id] : undefined;
        const label = (
          <span className="text-xs font-medium text-slate-400">
            {q.label}
            {q.required && <span className="text-red-400"> *</span>}
            {q.visibility === "public" && <span className="ml-1 text-[10px] text-slate-500">（公開）</span>}
          </span>
        );
        const help = q.help ? <p className="mt-0.5 text-[11px] text-slate-500">{q.help}</p> : null;
        if (!q.id) return null;
        const qid = q.id;

        if (q.kind === "agree") {
          return (
            <div key={qid}>
              <label htmlFor={id} className="flex items-start gap-2">
                <input id={id} type="checkbox" checked={v === true} onChange={(e) => set(qid, e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-brand-500" />
                {label}
              </label>
              {help}
            </div>
          );
        }
        if (q.kind === "multi_choice") {
          const picked = Array.isArray(v) ? v : [];
          return (
            <fieldset key={qid}>
              <legend>{label}</legend>
              {help}
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {q.choices.map((c) => (
                  <label key={c} className="flex items-center gap-1.5 text-sm text-slate-300">
                    <input type="checkbox" checked={picked.includes(c)} className="h-4 w-4 accent-brand-500"
                      onChange={(e) => set(qid, e.target.checked ? [...picked, c] : picked.filter((x) => x !== c))} />
                    {c}
                  </label>
                ))}
              </div>
            </fieldset>
          );
        }
        return (
          <div key={qid}>
            <label htmlFor={id}>{label}</label>
            {help}
            {q.kind === "long_text" ? (
              <textarea id={id} rows={3} maxLength={MAX.long_text} value={typeof v === "string" ? v : ""}
                onChange={(e) => set(qid, e.target.value)} className={`${INPUT} resize-y`} />
            ) : q.kind === "choice" || q.kind === "rank" ? (
              <select id={id} value={typeof v === "string" ? v : ""} onChange={(e) => set(qid, e.target.value)} className={INPUT}>
                <option value="" className="bg-slate-900">選んでください</option>
                {(q.kind === "rank" ? VALORANT_RANKS : q.choices).map((c) => (
                  <option key={c} value={c} className="bg-slate-900">{c}</option>
                ))}
              </select>
            ) : (
              <input id={id} type={q.kind === "number" ? "number" : q.kind === "url" ? "url" : "text"}
                step={q.kind === "number" ? 1 : undefined} maxLength={MAX[q.kind]}
                placeholder={q.kind === "url" ? "https://" : undefined}
                value={v === undefined ? "" : String(v)} onChange={(e) => set(qid, e.target.value)} className={INPUT} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** 参加者が答える質問（運営の欄を除く）。 */
export function participantQuestions(questions: Question[] | undefined, scope: Question["scope"]): Question[] {
  return (questions ?? []).filter((q) => q.scope === scope && q.answered_by === "participant");
}
