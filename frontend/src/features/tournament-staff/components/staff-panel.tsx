"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, UserCog, UserMinus, UserPlus } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useAuthStore } from "@/store/auth-store";
import a from "@/components/night/acct.module.css";
import o from "@/components/night/org.module.css";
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
    <div className={o.pch}>
      {STAFF_PERMISSIONS.map(({ key, label }) => {
        const on = value.includes(key);
        if (!onToggle) return on ? <span key={key}>{label}</span> : null;
        return (
          <button key={key} type="button" aria-pressed={on} disabled={disabled} onClick={() => onToggle(key)}>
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
    <div className="space-y-[18px]">
      {isOwner && (
        <form className={a.card2}
          onSubmit={(e) => { e.preventDefault(); if (username.trim() && perms.length) invite.mutate(); }}>
          <h2><UserPlus aria-hidden />スタッフを招待</h2>
          <p className={a.lead2}>
            ユーザー名で招待し、本人が承諾すると、選んだ種類の操作ができるようになります。
            大会の削除とスタッフの管理は主催者だけが行えます。
          </p>
          <div className="ns-form mt-5 !gap-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ユーザー名"
                autoComplete="off" aria-label="招待するユーザー名" className="ns-inp sm:flex-1" />
              <button type="submit" disabled={invite.isPending || !username.trim() || perms.length === 0}
                className="ns-btn ns-btn-sm sm:!h-[50px]">
                {invite.isPending ? <Loader2 aria-hidden className="animate-spin" /> : <UserPlus aria-hidden />}
                招待する
              </button>
            </div>
            <PermissionChips value={perms} onToggle={(p) => setPerms((v) => toggled(v, p))} />
            {perms.length === 0 && <p className="ns-msg" data-tone="warn">権限を 1 つ以上選んでください</p>}
            {invite.isError && <p role="alert" className="ns-msg" data-tone="err">{errorText(invite.error, "招待できませんでした")}</p>}
          </div>
        </form>
      )}

      <section className={a.card2}>
        <h2><UserCog aria-hidden />スタッフ</h2>
        {isLoading ? (
          <p className={o.ldg}><Loader2 aria-hidden className="animate-spin" /> 読み込み中...</p>
        ) : !staff || staff.length === 0 ? (
          <p className={a.lead2}>スタッフはまだいません</p>
        ) : (
          <ul className="mt-2">
            {staff.map((s) => {
              const self = s.user_id === me?.id;
              return (
                <li key={s.id} className={o.srow}>
                  <div>
                    <b>@{s.username}</b>
                    <span className={a.stx} data-c={s.status === "accepted" ? "g" : "a"}>
                      {s.status === "accepted" ? "参加中" : "招待中（返事待ち）"}
                    </span>
                    {(isOwner || (self && s.status === "accepted")) && (
                      <button type="button" onClick={() => setLeaving(s)} className={cn(a.btnNo, "ml-auto !h-8 !text-xs")}>
                        <UserMinus aria-hidden />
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
          <p role="alert" className="ns-msg mt-3" data-tone="err">{errorText(update.error ?? remove.error, "変更できませんでした")}</p>
        )}
      </section>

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
