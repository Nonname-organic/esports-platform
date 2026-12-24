"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, UserMinus, UserPlus } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import { STAFF_PERMISSIONS, staffApi, type StaffMember, type StaffPermission } from "../api/staff-api";

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** 権限のオンオフ。主催者は切り替えられ、スタッフは見るだけ */
function PermissionChips({ value, onToggle, disabled }: {
  value: StaffPermission[];
  onToggle?: (p: StaffPermission) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {STAFF_PERMISSIONS.map(({ key, label }) => {
        const on = value.includes(key);
        if (!onToggle) {
          return on ? (
            <span key={key} className="rounded-md bg-brand-500/10 px-2 py-0.5 text-[11px] font-semibold text-brand-400">{label}</span>
          ) : null;
        }
        return (
          <button key={key} type="button" aria-pressed={on} disabled={disabled} onClick={() => onToggle(key)}
            className={cn(
              "rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors disabled:opacity-50",
              on ? "border-brand-500/50 bg-brand-500/10 text-brand-400" : "border-white/10 text-slate-500 hover:text-white",
            )}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

const toggled = (list: StaffPermission[], p: StaffPermission) =>
  list.includes(p) ? list.filter((x) => x !== p) : [...list, p];

/** 大会の管理画面の「スタッフ」タブ。主催者は招待・権限の変更・外す、スタッフは一覧を見てやめられる */
export function StaffPanel({ tournamentId, isOwner }: { tournamentId: string; isOwner: boolean }) {
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const [username, setUsername] = useState("");
  const [perms, setPerms] = useState<StaffPermission[]>(["matches"]);
  const [leaving, setLeaving] = useState<StaffMember | null>(null);

  const { data: staff, isLoading } = useQuery({
    queryKey: ["tournament-staff", tournamentId],
    queryFn: () => staffApi.list(tournamentId),
    select: (res) => res.data,
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["tournament-staff", tournamentId] });
    qc.invalidateQueries({ queryKey: ["tournament-permissions", tournamentId] });
  };

  const invite = useMutation({
    mutationFn: () => staffApi.invite(tournamentId, { username: username.trim(), permissions: perms }),
    onSuccess: () => { setUsername(""); setPerms(["matches"]); refresh(); },
  });
  const update = useMutation({
    mutationFn: ({ id, permissions }: { id: string; permissions: StaffPermission[] }) =>
      staffApi.updatePermissions(tournamentId, id, permissions),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => staffApi.remove(tournamentId, id),
    onSuccess: () => {
      setLeaving(null);
      refresh();
      qc.invalidateQueries({ queryKey: ["staff", "mine"] });
    },
  });

  return (
    <div className="space-y-4">
      {isOwner && (
        <form className="space-y-3 rounded-xl border border-white/10 bg-slate-900 p-5"
          onSubmit={(e) => { e.preventDefault(); if (username.trim() && perms.length) invite.mutate(); }}>
          <h3 className="text-sm font-bold text-white">スタッフを招待</h3>
          <p className="text-xs text-slate-500">
            ユーザー名で招待し、本人が承諾すると、選んだ種類の操作ができるようになります。
            大会の削除とスタッフの管理は主催者だけが行えます。
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ユーザー名"
              autoComplete="off" aria-label="招待するユーザー名"
              className="flex-1 rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-600 outline-none focus:border-brand-500" />
            <button type="submit" disabled={invite.isPending || !username.trim() || perms.length === 0}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-brand-500 px-4 py-2 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-40 transition-colors">
              {invite.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              招待する
            </button>
          </div>
          <PermissionChips value={perms} onToggle={(p) => setPerms((v) => toggled(v, p))} />
          {perms.length === 0 && <p className="text-xs text-amber-400">権限を 1 つ以上選んでください</p>}
          {invite.isError && <p className="text-xs text-red-400">{errorText(invite.error, "招待できませんでした")}</p>}
        </form>
      )}

      <div className="rounded-xl border border-white/10 bg-slate-900">
        <h3 className="border-b border-white/10 px-5 py-3 text-sm font-bold text-white">スタッフ</h3>
        {isLoading ? (
          <div className="flex items-center gap-2 px-5 py-4 text-xs text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> 読み込み中...
          </div>
        ) : !staff || staff.length === 0 ? (
          <p className="px-5 py-4 text-xs text-slate-500">スタッフはまだいません</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {staff.map((s) => {
              const self = s.user_id === me?.id;
              return (
                <li key={s.id} className="space-y-2 px-5 py-3">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-white">@{s.username}</span>
                    <span className={cn("rounded-md px-2 py-0.5 text-[10px] font-semibold",
                      s.status === "accepted" ? "bg-green-500/10 text-green-400" : "bg-amber-500/10 text-amber-400")}>
                      {s.status === "accepted" ? "参加中" : "招待中（返事待ち）"}
                    </span>
                    {(isOwner || (self && s.status === "accepted")) && (
                      <button type="button" onClick={() => setLeaving(s)}
                        className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-red-500/10 hover:text-red-400 transition-colors">
                        <UserMinus className="h-3.5 w-3.5" />
                        {isOwner ? (s.status === "accepted" ? "外す" : "招待を取り消す") : "スタッフをやめる"}
                      </button>
                    )}
                  </div>
                  <PermissionChips value={s.permissions} disabled={update.isPending}
                    onToggle={isOwner ? (p) => {
                      const next = toggled(s.permissions, p);
                      if (next.length) update.mutate({ id: s.id, permissions: next });
                    } : undefined} />
                </li>
              );
            })}
          </ul>
        )}
        {(update.isError || remove.isError) && (
          <p className="px-5 pb-3 text-xs text-red-400">{errorText(update.error ?? remove.error, "変更できませんでした")}</p>
        )}
      </div>

      <ConfirmDialog
        open={leaving !== null}
        title={leaving && !isOwner ? "大会スタッフをやめますか？" : "このスタッフを外しますか？"}
        description={leaving && <>@{leaving.username} は、この大会の運営の操作ができなくなります。</>}
        notes={["もう一度スタッフになるには、主催者からの招待が必要です"]}
        confirmLabel={leaving && !isOwner ? "やめる" : "外す"}
        tone="danger"
        busy={remove.isPending}
        onConfirm={() => leaving && remove.mutate(leaving.id)}
        onCancel={() => setLeaving(null)}
      />
    </div>
  );
}
