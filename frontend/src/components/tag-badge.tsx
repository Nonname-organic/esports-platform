import type { CSSProperties } from "react";
import type { Tag } from "@/features/tags/api/tag-api";

export function TagBadge({ tag, onRemove }: { tag: Tag; onRemove?: () => void }) {
  return (
    <span className="ns-ttag" style={tag.color ? ({ "--c": tag.color } as CSSProperties) : undefined}>
      {tag.label}
      {onRemove && (
        <button type="button" onClick={onRemove} className="ml-0.5 opacity-60 hover:opacity-100" aria-label="削除">
          ×
        </button>
      )}
    </span>
  );
}

export function TagList({ tags }: { tags?: Tag[] }) {
  if (!tags || tags.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((t) => <TagBadge key={t.id} tag={t} />)}
    </div>
  );
}
