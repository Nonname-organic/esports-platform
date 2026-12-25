"use client";

import { useState } from "react";
import { Loader2, Plus, Check } from "lucide-react";
import { useEntityTags, useSetEntityTags, useTagCatalog } from "@/features/tags/hooks/use-tags";
import type { TagEntityType } from "@/features/tags/api/tag-api";
import { TagBadge } from "@/components/tag-badge";

/** エンティティのタグ編集（owner/organizer 等が使用）。差し替え PUT で保存。 */
export function TagEditor({ entityType, entityId }: { entityType: TagEntityType; entityId: string }) {
  const { data: current } = useEntityTags(entityType, entityId);
  const { data: catalog } = useTagCatalog();
  const save = useSetEntityTags(entityType, entityId);
  const [input, setInput] = useState("");

  const labels = (current ?? []).map((t) => t.label);

  const commit = (next: string[]) => save.mutate(Array.from(new Set(next)));

  const add = (label: string) => {
    const v = label.trim();
    if (!v || labels.some((l) => l.toLowerCase() === v.toLowerCase())) { setInput(""); return; }
    commit([...labels, v]);
    setInput("");
  };
  const remove = (label: string) => commit(labels.filter((l) => l !== label));

  const suggestions = (catalog ?? [])
    .filter((t) => input && t.label.toLowerCase().includes(input.toLowerCase()))
    .filter((t) => !labels.some((l) => l.toLowerCase() === t.label.toLowerCase()))
    .slice(0, 6);

  return (
    <div className="mt-4 space-y-3">
      <div className="flex min-h-6 flex-wrap items-center gap-2">
        {(current ?? []).map((t) => (
          <TagBadge key={t.id} tag={t} onRemove={() => remove(t.label)} />
        ))}
        {save.isPending && <Loader2 aria-label="保存中" className="h-3.5 w-3.5 animate-spin text-[var(--dim)]" />}
        {save.isSuccess && !save.isPending && <Check aria-label="保存しました" className="h-3.5 w-3.5 text-emerald-300" />}
      </div>

      <div className="relative">
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(input); } }}
            placeholder="タグを追加（Enterで確定）"
            aria-label="追加するタグ"
            className="ns-inp h-10"
          />
          <button type="button" onClick={() => add(input)} disabled={!input.trim()} className="ns-btn-line" data-small aria-label="タグを追加">
            <Plus aria-hidden />
          </button>
        </div>
        {suggestions.length > 0 && (
          <div className="absolute z-10 mt-1 w-full rounded-xl border border-[var(--line2)] bg-[#120f24] p-1 shadow-xl">
            {suggestions.map((t) => (
              <button key={t.id} type="button" onClick={() => add(t.label)}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm text-[var(--mute)] hover:bg-white/5 hover:text-white">
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {save.isError && (
        <p role="alert" className="ns-ferr">{save.error instanceof Error ? save.error.message : "保存に失敗しました"}</p>
      )}
    </div>
  );
}
