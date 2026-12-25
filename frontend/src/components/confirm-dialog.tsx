"use client";

import { useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";
import o from "@/components/night/org.module.css";

/**
 * 取り消しづらい操作の前に出す確認ダイアログ。
 * 見出し・本文・注意書きを分けて表示し、何が起きるかを読ませてから実行させる。
 */
export function ConfirmDialog({
  open,
  title,
  description,
  notes,
  confirmLabel = "実行する",
  cancelLabel = "キャンセル",
  tone = "warning",
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: React.ReactNode;
  /** 箇条書きの注意事項 */
  notes?: React.ReactNode[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "warning" | "danger";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  // Escape で閉じる（誤操作からの離脱を簡単にする）
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className={o.modal} onClick={onCancel}>
      <div
        className={o.box}
        data-tone={tone}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2><AlertTriangle aria-hidden />{title}</h2>
          <button type="button" onClick={onCancel} aria-label="閉じる" className={o.x}>
            <X aria-hidden />
          </button>
        </div>

        {description && <div className={o.d}>{description}</div>}

        {notes && notes.length > 0 && (
          <ul>
            {notes.map((n, i) => <li key={i}>{n}</li>)}
          </ul>
        )}

        <div className={o.fbt}>
          <button type="button" onClick={onCancel} className="ns-btn-line">{cancelLabel}</button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={tone === "danger" ? "ns-btn-danger" : "ns-btn ns-btn-sm"}
          >
            {busy ? "処理中..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
