"use client";

import { ChevronDown } from "lucide-react";
import o from "@/components/night/org.module.css";
import { VALORANT_RANKS } from "@/lib/valorant";
import type { AnswerValue, Answers, Question } from "../api/participants-api";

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
    <div className={o.af}>
      {questions.map((q) => {
        const id = `${idPrefix}-${q.id}`;
        const v = q.id ? value[q.id] : undefined;
        // 見出しは両端揃えの行に入るので、文字と印をひとつの span にまとめる
        const label = (
          <span>
            {q.label}
            {q.required && <span className="ns-req">*</span>}
            {q.visibility === "public" && <span className={o.pub}>（公開）</span>}
          </span>
        );
        const help = q.help ? <p className="ns-hint">{q.help}</p> : null;
        if (!q.id) return null;
        const qid = q.id;

        if (q.kind === "agree") {
          return (
            <div key={qid}>
              <label htmlFor={id} className="ns-chk">
                <input id={id} type="checkbox" checked={v === true} onChange={(e) => set(qid, e.target.checked)} />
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
              <div className={o.chks}>
                {q.choices.map((c) => (
                  <label key={c} className="ns-chk">
                    <input type="checkbox" checked={picked.includes(c)}
                      onChange={(e) => set(qid, e.target.checked ? [...picked, c] : picked.filter((x) => x !== c))} />
                    {c}
                  </label>
                ))}
              </div>
              {help}
            </fieldset>
          );
        }
        return (
          <div key={qid} className="ns-fl">
            <label htmlFor={id}>{label}</label>
            {q.kind === "long_text" ? (
              <textarea id={id} rows={3} maxLength={MAX.long_text} value={typeof v === "string" ? v : ""}
                onChange={(e) => set(qid, e.target.value)} className="ns-tarea !min-h-[96px]" />
            ) : q.kind === "choice" || q.kind === "rank" ? (
              <div className="ns-selw">
                <select id={id} value={typeof v === "string" ? v : ""} onChange={(e) => set(qid, e.target.value)} className="!h-11">
                  <option value="">選んでください</option>
                  {(q.kind === "rank" ? VALORANT_RANKS : q.choices).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <ChevronDown aria-hidden />
              </div>
            ) : (
              <input id={id} type={q.kind === "number" ? "number" : q.kind === "url" ? "url" : "text"}
                step={q.kind === "number" ? 1 : undefined} maxLength={MAX[q.kind]}
                placeholder={q.kind === "url" ? "https://" : undefined}
                value={v === undefined ? "" : String(v)} onChange={(e) => set(qid, e.target.value)} className="ns-inp !h-11" />
            )}
            {help}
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
