"use client";

import { History } from "lucide-react";
import type { AuditLogItem } from "@/features/audit/api/audit-api";
import a from "@/components/night/acct.module.css";

// 操作名と内容の日本語はサーバー（audit_text）が付ける。showEntity は全体ログ用（どのチーム・大会の行かを出す）
export function AuditLogTable({ items, isLoading, showEntity }: { items?: AuditLogItem[]; isLoading?: boolean; showEntity?: boolean }) {
  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-white/5" />)}
      </div>
    );
  }

  if (!items || items.length === 0) {
    return <div className={a.emp}><History aria-hidden />監査ログはまだありません</div>;
  }

  return (
    <ul className={a.alog}>
      {items.map((it) => {
        const actor = it.actor_label ?? it.actor_name;
        const entity = showEntity ? it.entity_label : null;
        return (
          <li key={it.id}>
            <span className={a.acn}>{it.action_label ?? it.action}</span>
            <div className="min-w-0">
              <b>
                {actor ?? (it.actor_type === "system" ? "システム" : it.actor_type === "bot" ? "Bot" : "—")}
                {it.actor_name && actor !== it.actor_name && (
                  <span className="ml-1 font-normal text-[var(--faint)]">（{it.actor_name}）</span>
                )}
                {it.actor_ip && <span className={a.ip}>{it.actor_ip}</span>}
              </b>
              {(entity || it.summary) && (
                <p>
                  {entity && <em className={a.ent}>{entity}</em>}
                  {it.summary}
                </p>
              )}
            </div>
            <time dateTime={it.created_at}>
              {new Date(it.created_at).toLocaleString("ja-JP", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            </time>
          </li>
        );
      })}
    </ul>
  );
}
