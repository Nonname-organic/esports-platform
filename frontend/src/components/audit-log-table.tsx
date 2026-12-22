"use client";

import { History, User as UserIcon } from "lucide-react";
import type { AuditLogItem } from "@/features/audit/api/audit-api";

// 操作名と内容の日本語はサーバー（audit_text）が付ける。showEntity は全体ログ用（どのチーム・大会の行かを出す）
export function AuditLogTable({ items, isLoading, showEntity }: { items?: AuditLogItem[]; isLoading?: boolean; showEntity?: boolean }) {
  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-white/5" />)}
      </div>
    );
  }
  if (!items || items.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-xl border border-dashed border-white/10 py-12 text-center">
        <History className="mb-2 h-8 w-8 text-slate-700" />
        <p className="text-sm text-slate-500">監査ログはまだありません</p>
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-slate-900">
      <ul className="divide-y divide-white/5">
        {items.map((it) => {
          const actor = it.actor_label ?? it.actor_name;
          return (
            <li key={it.id} className="flex items-start gap-3 px-4 py-3">
              <div className="mt-0.5 rounded-lg bg-white/5 p-1.5">
                <UserIcon className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {showEntity && it.entity_label && (
                    <span className="text-xs font-semibold text-white">{it.entity_label}</span>
                  )}
                  <span className="rounded-md bg-brand-500/10 px-2 py-0.5 text-xs font-semibold text-brand-400">
                    {it.action_label ?? it.action}
                  </span>
                  <span className="text-xs text-slate-400">
                    {actor ?? (it.actor_type === "system" ? "システム" : it.actor_type === "bot" ? "Bot" : "—")}
                    {it.actor_name && actor !== it.actor_name && (
                      <span className="ml-1 text-slate-600">（{it.actor_name}）</span>
                    )}
                  </span>
                  {it.actor_ip && <span className="text-[10px] text-slate-600">{it.actor_ip}</span>}
                </div>
                {it.summary && <p className="mt-0.5 break-words text-xs text-slate-500">{it.summary}</p>}
              </div>
              <span className="flex-shrink-0 text-xs text-slate-600">
                {new Date(it.created_at).toLocaleString("ja-JP", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
