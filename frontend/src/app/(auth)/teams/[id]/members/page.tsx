"use client";

import { useState, use } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Users, UserPlus, Trash2, ChevronRight, ChevronDown, AlertCircle, Loader2, History, Mail, X, CheckCircle2, Settings, ExternalLink } from "lucide-react";
import {
  useTeam, useTeamMembers, useInviteMember, useRemoveMember, useTeamInvitations, useCancelInvitation,
} from "@/features/teams/hooks/use-teams";
import { useTeamAudit } from "@/features/audit/hooks/use-audit";
import { AuditLogTable } from "@/components/audit-log-table";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import { BackLink } from "@/components/back-link";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import type { TeamMember } from "@/types/team";

const ROLES = [
  { value: "captain", label: "キャプテン" },
  { value: "player", label: "プレイヤー" },
  { value: "substitute", label: "補欠" },
  { value: "coach", label: "コーチ" },
  { value: "analyst", label: "アナリスト" },
];

const ROLE_LABEL: Record<string, string> = {
  captain: "キャプテン", player: "プレイヤー", substitute: "補欠",
  coach: "コーチ", analyst: "アナリスト",
};

const addSchema = z.object({
  username: z.string().min(1, "ユーザー名を入力"),
  role: z.enum(["captain", "player", "substitute", "coach", "analyst"] as const),
});

type AddFormValues = z.infer<typeof addSchema>;

export default function TeamMembersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const user = useAuthStore((s) => s.user);
  const { data: team, isLoading: teamLoading } = useTeam(id);
  const { data: members, isLoading: membersLoading } = useTeamMembers(id);
  const addMember = useInviteMember(id);
  const removeMember = useRemoveMember(id);
  const isManager = !!team && (user?.role === "admin" || String(team.owner_id) === String(user?.id));
  const { data: invitations } = useTeamInvitations(id, isManager);
  const cancelInvitation = useCancelInvitation(id);
  const pending = (invitations ?? []).filter((i) => i.status === "pending");

  const [showAddForm, setShowAddForm] = useState(false);
  const [invitedName, setInvitedName] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddFormValues>({
    resolver: zodResolver(addSchema),
    defaultValues: { role: "player" },
  });

  const onAdd = handleSubmit(async (values) => {
    await addMember.mutateAsync({
      username: values.username,
      role: values.role,
    });
    setInvitedName(values.username);
    reset();
    setShowAddForm(false);
  });

  const handleRemove = async (member: TeamMember) => {
    const name = member.display_name || member.username || "このメンバー";
    if (!confirm(`${name} をチームから削除しますか？`)) return;
    if (!member.player_id) return;
    await removeMember.mutateAsync(String(member.player_id));
  };

  if (teamLoading || membersLoading) return (
    <div className="flex h-64 items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
    </div>
  );

  if (!team) return (
    <div className="ns-pad py-16">
      <div className="ns-empty"><AlertCircle aria-hidden /><b>チームが見つかりません</b></div>
    </div>
  );

  const isOwnerOrCaptain = isManager;

  return (
    <>
      <PageHero
        className={a.ac}
        height={290}
        img={PHOTO.venue}
        imgPos="center 45%"
        crumb={
          <div className="min-w-0">
            <BackLink fallback="/teams" />
            <nav aria-label="パンくずリスト" className="ns-crumb">
              <Link href={`/teams/${id}`} className="min-w-0 shrink truncate">{team.name}</Link>
              <ChevronRight aria-hidden />
              <span aria-current="page">チーム管理</span>
            </nav>
          </div>
        }
        eyebrow={<><Users aria-hidden className="h-3.5 w-3.5" />TEAM MEMBERS</>}
        title="メンバー管理"
        sub={`${members?.length ?? 0} 名`}
        actions={isOwnerOrCaptain && (
          <button type="button" onClick={() => setShowAddForm(!showAddForm)} aria-expanded={showAddForm} className="ns-btn ns-btn-sm">
            <UserPlus aria-hidden />
            メンバーを招待
          </button>
        )}
      />

      <div className={cn("ns-pad", a.acc, a.nar)}>
        {/* 管理サブナビ */}
        <nav className={a.snav} aria-label="チーム管理">
          <Link href={`/teams/${id}/members`} aria-current="page"><Users aria-hidden />メンバー管理</Link>
          <Link href={`/teams/${id}/edit`}><Settings aria-hidden />チーム編集</Link>
          <Link href={`/teams/${id}`}><ExternalLink aria-hidden />公開ページ</Link>
        </nav>

        {invitedName && (
          <p role="status" className="ns-msg" data-tone="ok">
            <CheckCircle2 aria-hidden />
            <span className="flex-1">{invitedName} さんに招待を送りました。本人が承認するとメンバーになります</span>
            <button type="button" onClick={() => setInvitedName(null)} className="opacity-70 hover:opacity-100" aria-label="閉じる">
              <X aria-hidden className="h-4 w-4" />
            </button>
          </p>
        )}

        {/* 招待フォーム */}
        {showAddForm && (
          <section className={a.card2}>
            <h2>メンバーを招待</h2>
            <p className={a.lead2}>招待を受け取った本人が承認したときにメンバーになります（招待の期限は 7 日）</p>
            <form onSubmit={onAdd} className="ns-form mt-5">
              {addMember.isError && (
                <p role="alert" className="ns-msg" data-tone="err">
                  <AlertCircle aria-hidden />
                  {addMember.error instanceof Error ? addMember.error.message : "招待に失敗しました"}
                </p>
              )}

              <div className={a.frow2}>
                <div className="ns-fl">
                  <label htmlFor="invite-username">ユーザー名</label>
                  <input id="invite-username" {...register("username")} className="ns-inp" placeholder="player_one" aria-invalid={!!errors.username} />
                  {errors.username && <p className="ns-ferr"><AlertCircle aria-hidden />{errors.username.message}</p>}
                </div>
                <div className="ns-fl">
                  <label htmlFor="invite-role">ロール</label>
                  <span className="ns-selw">
                    <select id="invite-role" {...register("role")}>
                      {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                    <ChevronDown aria-hidden />
                  </span>
                </div>
              </div>

              <div className={a.fbt}>
                <button type="submit" disabled={isSubmitting || addMember.isPending} className="ns-btn ns-btn-sm">
                  {isSubmitting || addMember.isPending ? "招待中..." : "招待する"}
                </button>
                <button type="button" onClick={() => { setShowAddForm(false); addMember.reset(); }} className="ns-btn-line">
                  キャンセル
                </button>
              </div>
            </form>
          </section>
        )}

        {/* 返事待ちの招待（オーナー・管理者） */}
        {isOwnerOrCaptain && pending.length > 0 && (
          <section className={a.card2}>
            <h2><Mail aria-hidden /> 返事待ちの招待</h2>
            <div className="mt-4">
              {pending.map((inv) => {
                const name = inv.invitee_username ?? "（ユーザー）";
                return (
                  <div key={inv.id} className={a.lrow}>
                    <span className={a.mav} aria-hidden>{name.charAt(0).toUpperCase()}</span>
                    <div className={a.inf}>
                      <b className={a.t}>{name}</b>
                      <p>{ROLE_LABEL[inv.role] ?? inv.role} ・ 期限 {new Date(inv.expires_at).toLocaleDateString("ja-JP")}</p>
                    </div>
                    <button
                      type="button"
                      disabled={cancelInvitation.isPending}
                      onClick={() => cancelInvitation.mutate(inv.id)}
                      className="ns-btn-line"
                      data-small
                    >
                      取り消す
                    </button>
                  </div>
                );
              })}
            </div>
            {cancelInvitation.isError && (
              <p role="alert" className="ns-ferr">
                <AlertCircle aria-hidden />
                {cancelInvitation.error instanceof Error ? cancelInvitation.error.message : "取り消しに失敗しました"}
              </p>
            )}
          </section>
        )}

        {/* メンバー一覧 */}
        {!members || members.length === 0 ? (
          <div className="ns-empty">
            <Users aria-hidden />
            <b>メンバーがいません</b>
          </div>
        ) : (
          <section aria-label="メンバー">
            {members.map((member) => (
              <MemberRow
                key={String(member.id)}
                member={member}
                canManage={isOwnerOrCaptain}
                onRemove={() => handleRemove(member)}
                isRemoving={removeMember.isPending}
              />
            ))}
          </section>
        )}

        {/* ログは管理者だけ（ADR-0012）。主催者・チームのオーナー・メンバーには出さない */}
        {user?.role === "admin" && <TeamAuditSection teamId={id} />}
      </div>
    </>
  );
}

function TeamAuditSection({ teamId }: { teamId: string }) {
  const { data: items, isLoading } = useTeamAudit(teamId);
  return (
    <section id="log" className={cn(a.card2, "scroll-mt-20")}>
      <h2><History aria-hidden /> ログ</h2>
      <div className="mt-4">
        <AuditLogTable items={items} isLoading={isLoading} />
      </div>
    </section>
  );
}

function MemberRow({
  member, canManage, onRemove, isRemoving,
}: {
  member: TeamMember;
  canManage: boolean;
  onRemove: () => void;
  isRemoving: boolean;
}) {
  const role = (member as any).role ?? "player";

  const name = member.display_name || member.username || "Unknown";

  return (
    <div className={a.lrow} data-member>
      <span className={a.mav}>
        {member.avatar_url ? (
          <img src={member.avatar_url} alt={member.display_name ?? member.username ?? ""} />
        ) : (
          <span aria-hidden>{(member.display_name || member.username || "?").charAt(0).toUpperCase()}</span>
        )}
      </span>

      <div className={a.inf}>
        <b className={a.t}>{name}</b>
        {(member as any).in_game_name && <p>IGN: {(member as any).in_game_name}</p>}
      </div>

      <span className={a.bdgs}>
        {member.consent === "unconfirmed" && (
          <span
            title="RC4 より前に登録された所属です。本人が「設定 → 所属の確認」で確認するまでは本人未確認と表示します"
            className={a.unc}
          >
            本人未確認
          </span>
        )}
        <span className={a.rl2}>{ROLE_LABEL[role] ?? role}</span>
      </span>

      {canManage && (
        <button type="button" onClick={onRemove} disabled={isRemoving} className={a.btnNo} data-icon aria-label={`${name} をチームから削除`}>
          <Trash2 aria-hidden />
        </button>
      )}
    </div>
  );
}
