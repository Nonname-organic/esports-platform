"use client";

import { useState } from "react";
import { Users, Search, AlertCircle } from "lucide-react";
import { useAdminUsers, useUpdateAdminUser } from "@/features/admin/hooks/use-admin";
import type { AdminUserItem } from "@/features/admin/api/admin-api";
import { useAuthStore } from "@/store/auth-store";
import { NightSelect } from "@/components/night/night-select";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";

const ROLE_LABELS: Record<AdminUserItem["role"], string> = {
  admin: "管理者",
  organizer: "主催者",
  team_manager: "チーム管理者",
  player: "選手",
  viewer: "閲覧者",
};

/** 利用停止・再開とロール変更。操作はサーバー側で監査ログに残る。 */
export function UserManagementSection() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const me = useAuthStore((st) => st.user);
  const { data: users, isLoading, isError } = useAdminUsers(query);
  const update = useUpdateAdminUser();

  return (
    <section className={a.card2}>
      <h2><Users aria-hidden />ユーザー管理</h2>
      <form className={s.usr} onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
        <label htmlFor="admin-user-search" className="sr-only">ユーザー名またはメールで検索</label>
        <input
          id="admin-user-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="ユーザー名またはメールで検索"
          className="ns-inp"
        />
        <button type="submit" className="ns-btn-line h-[50px]">
          <Search aria-hidden />検索
        </button>
      </form>

      {update.isError && (
        <p role="alert" className="ns-msg mt-4" data-tone="err">
          <AlertCircle aria-hidden />{update.error instanceof Error ? update.error.message : "更新に失敗しました"}
        </p>
      )}
      {isLoading && <p className={a.lead2}>読み込み中…</p>}
      {isError && (
        <p className="ns-msg mt-4" data-tone="err"><AlertCircle aria-hidden />ユーザー一覧の読み込みに失敗しました</p>
      )}
      {users && users.length === 0 && <p className={`${a.lead2} mt-4`}>該当するユーザーはいません</p>}

      {users && users.length > 0 && (
        <div className={s.utw}>
          <table className={s.utbl}>
            <thead>
              <tr>
                <th>ユーザー</th>
                <th>ロール</th>
                <th>状態</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = me?.id === u.id;
                return (
                  <tr key={u.id}>
                    <td>
                      <b>{u.username}</b>
                      <small>{u.email}</small>
                    </td>
                    <td>
                      <NightSelect
                        aria-label={`${u.username} のロール`}
                        value={u.role}
                        disabled={isSelf || update.isPending}
                        onChange={(e) => update.mutate({ id: u.id, role: e.target.value as AdminUserItem["role"] })}
                      >
                        {(Object.keys(ROLE_LABELS) as AdminUserItem["role"][]).map((r) => (
                          <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                        ))}
                      </NightSelect>
                    </td>
                    <td>
                      <span className={s.stb} data-off={!u.is_active || undefined}>
                        {u.is_active ? "利用中" : "停止中"}
                      </span>
                    </td>
                    <td>
                      {!isSelf && (
                        <button
                          type="button"
                          disabled={update.isPending}
                          onClick={() => {
                            if (u.is_active && !window.confirm(`${u.username} を利用停止にしますか？`)) return;
                            update.mutate({ id: u.id, is_active: !u.is_active });
                          }}
                          className={u.is_active ? a.btnNo : "ns-btn-line"}
                          data-small={!u.is_active || undefined}
                        >
                          {u.is_active ? "利用停止" : "再開"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
