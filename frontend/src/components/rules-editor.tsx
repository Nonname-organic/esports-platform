"use client";

import { useEffect, useState } from "react";
import { Loader2, Save, Check, ChevronDown, Eye, EyeOff, Sparkles } from "lucide-react";
import {
  useRules,
  useRulesTemplates,
  useUpdateRules,
  useApplyRulesTemplate,
} from "@/features/rules/hooks/use-rules";
import type { RulesSection } from "@/features/rules/api/rules-api";
import { SimpleMarkdown } from "@/components/simple-markdown";
import a from "@/components/night/acct.module.css";
import o from "@/components/night/org.module.css";
import { cn } from "@/lib/utils";

/** 主催者向けルール編集（固定Section構造 + テンプレート適用）。 */
export function RulesEditor({ tournamentId }: { tournamentId: string }) {
  const { data: doc, isLoading } = useRules(tournamentId);
  const { data: templates } = useRulesTemplates();
  const update = useUpdateRules(tournamentId);
  const applyTemplate = useApplyRulesTemplate(tournamentId);

  const [sections, setSections] = useState<RulesSection[]>([]);
  const [preview, setPreview] = useState(false);
  const [templateId, setTemplateId] = useState("");
  const [confirmApply, setConfirmApply] = useState(false);

  // サーバーのdoc（未設定なら全固定Sectionの空雛形）をローカル編集状態へ反映
  useEffect(() => {
    if (doc?.sections) {
      setSections([...doc.sections].sort((a, b) => a.order - b.order));
    }
  }, [doc]);

  if (isLoading) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Loader2 aria-label="読み込み中" className="h-6 w-6 animate-spin text-[var(--v2)]" />
      </div>
    );
  }

  const setBody = (id: string, body_md: string) =>
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, body_md } : s)));

  const save = () => update.mutate({ sections });

  const doApplyTemplate = () => {
    if (!templateId) return;
    applyTemplate.mutate(templateId, { onSuccess: () => setConfirmApply(false) });
  };

  return (
    <div className="space-y-4">
      {/* テンプレート適用 */}
      <section className={a.card2}>
        <h2><Sparkles aria-hidden />テンプレートから適用</h2>
        <p className={a.lead2}>既存の入力内容はテンプレートで上書きされます。</p>
        <div className={cn(a.fbt, "mt-4")}>
          <div className="ns-selw min-w-[240px] flex-1 sm:flex-none">
            <select
              value={templateId}
              onChange={(e) => { setTemplateId(e.target.value); setConfirmApply(false); }}
              aria-label="テンプレート"
              className="!h-10"
            >
              <option value="">テンプレートを選択…</option>
              {(templates ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}{t.game ? `（${t.game}）` : ""}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden />
          </div>
          {!confirmApply ? (
            <button type="button" onClick={() => setConfirmApply(true)} disabled={!templateId} className="ns-btn-line">
              適用
            </button>
          ) : (
            <>
              <span className={o.warn3}>上書きしますか？</span>
              <button type="button" onClick={doApplyTemplate} disabled={applyTemplate.isPending} className="ns-btn-danger">
                {applyTemplate.isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                上書きする
              </button>
              <button type="button" onClick={() => setConfirmApply(false)} className="ns-btn-line">
                キャンセル
              </button>
            </>
          )}
        </div>
        {applyTemplate.isError && (
          <p role="alert" className="ns-msg mt-3" data-tone="err">
            {applyTemplate.error instanceof Error ? applyTemplate.error.message : "適用に失敗しました"}
          </p>
        )}
      </section>

      {/* 編集ツールバー */}
      <div className={o.rtool}>
        <button type="button" onClick={() => setPreview((v) => !v)} className="ns-btn-line">
          {preview ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          {preview ? "編集に戻る" : "プレビュー"}
        </button>
        <div>
          {update.isSuccess && !update.isPending && (
            <span className={o.ok3}><Check aria-hidden /> 保存しました</span>
          )}
          <button type="button" onClick={save} disabled={update.isPending} className="ns-btn ns-btn-sm">
            {update.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <Save aria-hidden />}
            保存
          </button>
        </div>
      </div>
      {update.isError && (
        <p role="alert" className="ns-msg" data-tone="err">
          {update.error instanceof Error ? update.error.message : "保存に失敗しました"}
        </p>
      )}

      {/* 各Section（固定id順） */}
      <div>
        {sections.map((s, i) => (
          <div key={s.id} className={o.rsec}>
            <label htmlFor={`rules-${s.id}`}><i>{String(i + 1).padStart(2, "0")}</i>{s.title}</label>
            {preview ? (
              s.body_md.trim() ? (
                <div className={o.pv2}><SimpleMarkdown source={s.body_md} /></div>
              ) : (
                <p className={o.none}>（未入力）</p>
              )
            ) : (
              <textarea
                id={`rules-${s.id}`}
                value={s.body_md}
                onChange={(e) => setBody(s.id, e.target.value)}
                rows={6}
                placeholder="Markdownで入力できます（- 箇条書き / **太字** / # 見出し）"
                className="ns-tarea"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
