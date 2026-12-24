"use client";

import { Users, Star, AlertCircle } from "lucide-react";
import { useTeamMembers } from "@/features/teams/hooks/use-teams";
import p from "@/components/night/profile.module.css";
import type { TeamMember, TeamRole } from "@/types/team";

const ROLE_LABEL: Record<TeamRole, string> = {
  player: "選手",
  coach: "コーチ",
  analyst: "アナリスト",
  manager: "マネージャー",
  substitute: "補欠",
};

interface PlayersTabProps {
  teamId: string;
}

export function PlayersTab({ teamId }: PlayersTabProps) {
  const { data: members, isLoading, isError } = useTeamMembers(teamId);

  if (isLoading) {
    return (
      <div className={p.roster}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className={p.skel} style={{ height: 220 }} />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="ns-empty" data-error>
        <AlertCircle aria-hidden />
        <b>メンバー情報の読み込みに失敗しました</b>
      </div>
    );
  }

  if (!members || members.length === 0) {
    return (
      <div className="ns-empty">
        <Users aria-hidden />
        <b>メンバーがいません</b>
      </div>
    );
  }

  const active = members.filter((m) => m.is_active);
  const inactive = members.filter((m) => !m.is_active);

  return (
    <>
      <h2 className={p.secl}>アクティブ — {active.length}名</h2>
      <div className={p.roster}>
        {active.map((member) => <MemberCard key={member.id} member={member} />)}
      </div>

      {inactive.length > 0 && (
        <>
          <h2 className={p.secl} style={{ marginTop: 28 }}>旧メンバー — {inactive.length}名</h2>
          <div className={p.roster}>
            {inactive.map((member) => <MemberCard key={member.id} member={member} old />)}
          </div>
        </>
      )}
    </>
  );
}

function MemberCard({ member, old }: { member: TeamMember; old?: boolean }) {
  const name = member.display_name ?? member.username ?? "Unknown";
  return (
    <div className={p.mc} data-old={old || undefined}>
      <span className={p.rl} data-role={member.role}>{ROLE_LABEL[member.role]}</span>
      <span className={p.ma}>
        {member.avatar_url ? (
          <img src={member.avatar_url} alt={member.display_name ?? member.username ?? ""} />
        ) : (
          (member.display_name ?? member.username ?? "?").charAt(0).toUpperCase()
        )}
      </span>
      <p className={p.nm2}>
        {name}
        {member.rating != null && member.rating >= 2000 && <Star aria-label="レーティング 2000 以上" />}
      </p>
      {member.in_game_name && <p className={p.ign}>IGN: <b>{member.in_game_name}</b></p>}
      {member.agent_specialty && member.agent_specialty.length > 0 && (
        <div className={p.tagrow}>
          {member.agent_specialty.slice(0, 3).map((agent) => (
            <span key={agent} className="ns-tg" data-en>{agent}</span>
          ))}
        </div>
      )}
      {member.rating != null && (
        <div className={p.rt2}><p>Rating</p><b>{member.rating.toLocaleString()}</b></div>
      )}
    </div>
  );
}
