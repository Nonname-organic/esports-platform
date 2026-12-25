"use client";

import type { CSSProperties } from "react";
import { formatDistanceToNow } from "date-fns";
import { ja } from "date-fns/locale";
import {
  Trophy, CheckCircle2, XCircle, Users, Swords, UserPlus, ClipboardCheck, Activity as ActivityIcon,
} from "lucide-react";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import type { Activity, ActivityType } from "@/types/admin";

const ACTIVITY_CONFIG: Record<ActivityType, { icon: React.ElementType; c: string; label: string }> = {
  tournament_created: { icon: Trophy, c: "#A78BFA", label: "大会作成" },
  tournament_completed: { icon: CheckCircle2, c: "#34D399", label: "大会終了" },
  tournament_cancelled: { icon: XCircle, c: "#FB7185", label: "大会中止" },
  team_registered: { icon: Users, c: "#C084FC", label: "チーム登録" },
  match_completed: { icon: Swords, c: "#22D3EE", label: "試合終了" },
  result_submitted: { icon: ClipboardCheck, c: "#FACC15", label: "結果報告" },
  user_joined: { icon: UserPlus, c: "#34D399", label: "ユーザー参加" },
};

interface ActivityItemProps {
  activity: Activity;
}

function ActivityItem({ activity }: ActivityItemProps) {
  const cfg = ACTIVITY_CONFIG[activity.type];
  const timeAgo = (() => {
    try {
      return formatDistanceToNow(new Date(activity.created_at), {
        addSuffix: true,
        locale: ja,
      });
    } catch {
      return "—";
    }
  })();

  return (
    <li style={{ "--c": cfg.c } as CSSProperties}>
      <span className={s.fi}><cfg.icon aria-hidden /></span>
      <div className={s.fx}>
        <b>{activity.title}</b>
        <p>{activity.description}</p>
        <div className={s.fm}>
          <em>{cfg.label}</em>
          <span>{timeAgo}</span>
        </div>
      </div>
    </li>
  );
}

interface ActivityFeedProps {
  activities: Activity[];
}

export function ActivityFeed({ activities }: ActivityFeedProps) {
  return (
    <section className={a.card2}>
      <div className={s.chd}>
        <div>
          <h2><ActivityIcon aria-hidden />最近のアクティビティ</h2>
          <p>{activities.length}件</p>
        </div>
      </div>
      {activities.length === 0 ? (
        <div className={a.emp}><ActivityIcon aria-hidden />アクティビティがありません</div>
      ) : (
        <ul className={s.feed}>
          {activities.map((act) => <ActivityItem key={act.id} activity={act} />)}
        </ul>
      )}
    </section>
  );
}
